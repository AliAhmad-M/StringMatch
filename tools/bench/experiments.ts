import { generateAssistantCorpus } from "../gen/corpus.js";
import { deriveSeed } from "../gen/prng.js";
import { buildCorpusQuerySet, buildPositionQueries, slicePattern } from "../gen/queries.js";
import {
  generateAdversarialRepeatedPrefix,
  generateAllMatch,
  generateBinary,
  generateDna,
  generateRepetitive,
} from "../gen/synthetic.js";
import { DEFAULT_MODULUS, type AlgorithmName, type CellConfig } from "./timing.js";

// Base seed for reproducible runs
export const BENCH_BASE_SEED = 0x000c5251;

const ALL_ALGORITHMS: readonly AlgorithmName[] = ["naive", "kmp", "rabinKarp"];

export type TextType = "dna" | "binary" | "repetitive" | "corpus";
const ALL_TEXT_TYPES: readonly TextType[] = ["dna", "binary", "repetitive", "corpus"];

function generateText(textType: TextType, n: number, seed: number): Uint8Array {
  switch (textType) {
    case "dna":
      return generateDna(n, seed);
    case "binary":
      return generateBinary(n, seed);
    case "repetitive":
      return generateRepetitive(n, seed, "noisy");
    case "corpus":
      return generateAssistantCorpus(n, seed);
  }
}

export interface ExperimentOptions {
  pilot: boolean;
  filter?: ReadonlySet<string>;
}

// Build benchmark cells
export function buildExperimentCells(options: ExperimentOptions): CellConfig[] {
  const { pilot, filter } = options;
  const want = (id: string): boolean => !filter || filter.size === 0 || filter.has(id);

  const fastReps = pilot ? 7 : 15;
  const slowReps = pilot ? 3 : 5;
  const warmups = pilot ? 2 : 3;

  const cells: CellConfig[] = [];

  const textCache = new Map<string, Uint8Array>();
  function getText(textType: TextType, n: number, seed: number): Uint8Array {
    const key = `${textType}:${n}:${seed}`;
    let buf = textCache.get(key);
    if (!buf) {
      buf = generateText(textType, n, seed);
      textCache.set(key, buf);
    }
    return buf;
  }

  // E1, scaling with text length n
  if (want("E1")) {
    const sizes = pilot
      ? [1_000, 10_000, 100_000]
      : [1_000, 10_000, 100_000, 1_000_000, 10_000_000];
    const m = 16;

    for (const textType of ALL_TEXT_TYPES) {
      for (const n of sizes) {
        const seed = deriveSeed(BENCH_BASE_SEED, `E1:${textType}:${n}`);
        const text = getText(textType, n, seed);
        const pattern = slicePattern(text, m, Math.floor(n * 0.4));
        cells.push({
          experiment: "E1",
          textType,
          scenario: "present-mid",
          text,
          pattern,
          algorithms: ALL_ALGORITHMS,
          modulus: DEFAULT_MODULUS,
          seed,
          warmups,
          repetitions: n >= 10_000_000 ? slowReps : fastReps,
        });
      }
    }
  }

  // E2, scaling with pattern length m
  if (want("E2")) {
    const n = pilot ? 100_000 : 1_000_000;
    const lengths = [4, 16, 64, 256, 1024];

    for (const textType of ALL_TEXT_TYPES) {
      const seed = deriveSeed(BENCH_BASE_SEED, `E2:${textType}:${n}`);
      const text = getText(textType, n, seed);
      for (const m of lengths) {
        const pattern = slicePattern(text, m, Math.floor(n * 0.35));
        cells.push({
          experiment: "E2",
          textType,
          scenario: "present-mid",
          text,
          pattern,
          algorithms: ALL_ALGORITHMS,
          modulus: DEFAULT_MODULUS,
          seed,
          warmups,
          repetitions: fastReps,
        });
      }
    }
  }

  // E3, alphabet size comparison
  if (want("E3")) {
    const n = pilot ? 100_000 : 1_000_000;
    for (const textType of ALL_TEXT_TYPES) {
      const seed = deriveSeed(BENCH_BASE_SEED, `E3:${textType}:${n}`);
      const text = getText(textType, n, seed);
      for (const m of [16, 64]) {
        const pattern = slicePattern(text, m, Math.floor(n * 0.5));
        cells.push({
          experiment: "E3",
          textType,
          scenario: "alphabet",
          text,
          pattern,
          algorithms: ALL_ALGORITHMS,
          modulus: DEFAULT_MODULUS,
          seed,
          warmups,
          repetitions: fastReps,
        });
      }
    }
  }

  // E4, match position
  if (want("E4")) {
    const n = pilot ? 100_000 : 1_000_000;
    const m = 16;
    const seed = deriveSeed(BENCH_BASE_SEED, `E4:corpus:${n}`);
    const text = getText("corpus", n, seed);
    const posQueries = buildPositionQueries(text, m, seed);

    for (const [scenario, pattern] of Object.entries(posQueries)) {
      cells.push({
        experiment: "E4",
        textType: "corpus",
        scenario,
        text,
        pattern,
        algorithms: ALL_ALGORITHMS,
        modulus: DEFAULT_MODULUS,
        seed,
        warmups,
        repetitions: fastReps,
      });
    }
  }

  // E5, adversarial inputs
  if (want("E5")) {
    const sizes = pilot ? [10_000, 50_000] : [10_000, 100_000, 1_000_000];
    const lengths = pilot ? [16, 64, 256] : [16, 64, 256, 1024];

    for (const n of sizes) {
      for (const m of lengths) {
        const seed = deriveSeed(BENCH_BASE_SEED, `E5:adv:${n}:${m}`);
        const { text, pattern } = generateAdversarialRepeatedPrefix(n, m);
        // Skip Naive past 10^8 comparisons
        const capNaive = n * m > 100_000_000;
        const algorithms: readonly AlgorithmName[] = capNaive
          ? ["kmp", "rabinKarp"]
          : ALL_ALGORITHMS;
        const reps = n * m >= 20_000_000 ? slowReps : fastReps;

        cells.push({
          experiment: "E5",
          textType: "adversarial",
          scenario: capNaive ? "repeated-prefix-naive-capped" : "repeated-prefix",
          text,
          pattern,
          algorithms,
          modulus: DEFAULT_MODULUS,
          seed,
          warmups: reps === slowReps ? 1 : warmups,
          repetitions: reps,
        });
      }
    }

    // All match case
    const allMatchN = pilot ? 10_000 : 100_000;
    const allMatchM = 64;
    const allMatchSeed = deriveSeed(BENCH_BASE_SEED, `E5:all-match:${allMatchN}:${allMatchM}`);
    const allMatch = generateAllMatch(allMatchN, allMatchM);
    cells.push({
      experiment: "E5",
      textType: "adversarial",
      scenario: "all-match",
      text: allMatch.text,
      pattern: allMatch.pattern,
      algorithms: ALL_ALGORITHMS,
      modulus: DEFAULT_MODULUS,
      seed: allMatchSeed,
      warmups,
      repetitions: slowReps,
    });
  }

  // E6, hash collisions across moduli
  if (want("E6")) {
    const n = pilot ? 100_000 : 1_000_000;
    const m = 16;
    const seed = deriveSeed(BENCH_BASE_SEED, `E6:corpus:${n}`);
    const text = getText("corpus", n, seed);
    const pattern = slicePattern(text, m, Math.floor(n * 0.45));
    const moduli = [13, 101, 1009, 65521, DEFAULT_MODULUS];

    for (const modulus of moduli) {
      cells.push({
        experiment: "E6",
        textType: "corpus",
        scenario: `mod-${modulus}`,
        text,
        pattern,
        algorithms: modulus === DEFAULT_MODULUS ? ALL_ALGORITHMS : ["rabinKarp"],
        modulus,
        seed,
        warmups,
        repetitions: fastReps,
      });
    }
  }

  // E7, short interactive queries on corpus
  if (want("E7")) {
    const sizes = pilot ? [100_000] : [100_000, 1_000_000];
    for (const n of sizes) {
      const seed = deriveSeed(BENCH_BASE_SEED, `E7:corpus:${n}`);
      const text = getText("corpus", n, seed);
      const queries = buildCorpusQuerySet(text, seed);

      for (const query of queries) {
        cells.push({
          experiment: "E7",
          textType: "corpus",
          scenario: query.name,
          text,
          pattern: query.pattern,
          algorithms: ALL_ALGORITHMS,
          modulus: DEFAULT_MODULUS,
          seed,
          warmups,
          repetitions: fastReps,
        });
      }
    }
  }

  // E8, long / repetitive logs
  if (want("E8")) {
    const n = pilot ? 200_000 : 10_000_000;
    for (const textType of ["repetitive", "corpus"] as const) {
      const seed = deriveSeed(BENCH_BASE_SEED, `E8:${textType}:${n}`);
      const text = getText(textType, n, seed);
      for (const m of [32, 256]) {
        const pattern = slicePattern(text, m, Math.floor(n * 0.6));
        cells.push({
          experiment: "E8",
          textType,
          scenario: `log-m${m}`,
          text,
          pattern,
          algorithms: ALL_ALGORITHMS,
          modulus: DEFAULT_MODULUS,
          seed,
          warmups: 2,
          repetitions: slowReps,
        });
      }
    }
  }

  return cells;
}
