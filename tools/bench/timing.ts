import {
  kmpSearch,
  kmpSearchCounted,
  naiveSearch,
  naiveSearchCounted,
  prepareKmp,
  prepareNaive,
  prepareRabinKarp,
  rabinKarpSearch,
  rabinKarpSearchCounted,
  type MatchCounters,
} from "../../src/index.js";

export type AlgorithmName = "naive" | "kmp" | "rabinKarp";

export const DEFAULT_MODULUS = 1_000_000_007;

export interface CellConfig {
  experiment: string;
  textType: string;
  scenario: string;
  text: Uint8Array;
  pattern: Uint8Array;
  algorithms: readonly AlgorithmName[];
  modulus: number;
  seed: number;
  warmups: number;
  repetitions: number;
}

export interface SummaryRow {
  experiment: string;
  algorithm: AlgorithmName;
  textType: string;
  n: number;
  m: number;
  scenario: string;
  modulus: number;
  seed: number;
  prepMs: number;
  searchMs: number;
  matches: number;
  byteComparisons: number;
  hashComparisons: number;
  spuriousHits: number;
  extraBytes: number;
  searchCv: number;
}

export interface SampleRow {
  experiment: string;
  algorithm: AlgorithmName;
  textType: string;
  n: number;
  m: number;
  scenario: string;
  modulus: number;
  seed: number;
  rep: number;
  prepMs: number;
  searchMs: number;
  matches: number;
}

export interface CellMeasurement {
  summaries: SummaryRow[];
  samples: SampleRow[];
  sinkTotal: number;
}

// Extra memory used beyond T, P, and the result array
export function extraBytesFor(algorithm: AlgorithmName, m: number): number {
  if (algorithm === "kmp") {
    return m * Uint32Array.BYTES_PER_ELEMENT;
  }
  if (algorithm === "rabinKarp") {
    return 24; // modulus, patternHash, highOrder
  }
  return 0;
}

function maybeGc(): void {
  const gcFn = (globalThis as { gc?: () => void }).gc;
  if (typeof gcFn === "function") {
    gcFn();
  }
}

function nowNs(): bigint {
  return process.hrtime.bigint();
}

function nsToMs(ns: bigint): number {
  return Number(ns) / 1e6;
}

export function median(values: readonly number[]): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid];
  }
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

// Coefficient of variation = stddev / mean
export function coefficientOfVariation(values: readonly number[]): number {
  if (values.length < 2) {
    return 0;
  }
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  if (mean === 0) {
    return 0;
  }
  let varianceSum = 0;
  for (const v of values) {
    const diff = v - mean;
    varianceSum += diff * diff;
  }
  const stddev = Math.sqrt(varianceSum / values.length);
  return stddev / mean;
}

function runTimedOnce(
  algorithm: AlgorithmName,
  text: Uint8Array,
  pattern: Uint8Array,
  modulus: number
): { prepMs: number; searchMs: number; matches: number } {
  if (algorithm === "naive") {
    const t0 = nowNs();
    const prepared = prepareNaive(pattern);
    const t1 = nowNs();
    const positions = naiveSearch(text, pattern, prepared);
    const t2 = nowNs();
    return { prepMs: nsToMs(t1 - t0), searchMs: nsToMs(t2 - t1), matches: positions.length };
  }

  if (algorithm === "kmp") {
    const t0 = nowNs();
    const prepared = prepareKmp(pattern);
    const t1 = nowNs();
    const positions = kmpSearch(text, pattern, prepared);
    const t2 = nowNs();
    return { prepMs: nsToMs(t1 - t0), searchMs: nsToMs(t2 - t1), matches: positions.length };
  }

  const t0 = nowNs();
  const prepared = prepareRabinKarp(pattern, modulus);
  const t1 = nowNs();
  const positions = rabinKarpSearch(text, pattern, prepared);
  const t2 = nowNs();
  return { prepMs: nsToMs(t1 - t0), searchMs: nsToMs(t2 - t1), matches: positions.length };
}

function runCountedOnce(
  algorithm: AlgorithmName,
  text: Uint8Array,
  pattern: Uint8Array,
  modulus: number
): { matches: number; counters: MatchCounters } {
  if (algorithm === "naive") {
    const res = naiveSearchCounted(text, pattern, prepareNaive(pattern));
    return { matches: res.positions.length, counters: res.counters };
  }
  if (algorithm === "kmp") {
    const res = kmpSearchCounted(text, pattern, prepareKmp(pattern));
    return { matches: res.positions.length, counters: res.counters };
  }
  const res = rabinKarpSearchCounted(text, pattern, prepareRabinKarp(pattern, modulus));
  return { matches: res.positions.length, counters: res.counters };
}

// Warm up, run interleaved timings, then collect counters separately
export function measureCell(config: CellConfig): CellMeasurement {
  const { text, pattern, algorithms, modulus, warmups, repetitions } = config;
  let sinkTotal = 0;

  // Warm-up
  for (let w = 0; w < warmups; w++) {
    for (const algorithm of algorithms) {
      const res = runTimedOnce(algorithm, text, pattern, modulus);
      sinkTotal += res.matches;
    }
  }

  const prepSamples = new Map<AlgorithmName, number[]>();
  const searchSamples = new Map<AlgorithmName, number[]>();
  const matchCounts = new Map<AlgorithmName, number>();
  for (const algorithm of algorithms) {
    prepSamples.set(algorithm, []);
    searchSamples.set(algorithm, []);
  }

  const samples: SampleRow[] = [];

  // Alternate algorithms each repitition
  for (let rep = 0; rep < repetitions; rep++) {
    for (let i = 0; i < algorithms.length; i++) {
      const algorithm = algorithms[(i + rep) % algorithms.length];
      maybeGc();
      const res = runTimedOnce(algorithm, text, pattern, modulus);
      sinkTotal += res.matches;

      prepSamples.get(algorithm)!.push(res.prepMs);
      searchSamples.get(algorithm)!.push(res.searchMs);
      matchCounts.set(algorithm, res.matches);

      samples.push({
        experiment: config.experiment,
        algorithm,
        textType: config.textType,
        n: text.length,
        m: pattern.length,
        scenario: config.scenario,
        modulus: algorithm === "rabinKarp" ? modulus : 0,
        seed: config.seed,
        rep,
        prepMs: res.prepMs,
        searchMs: res.searchMs,
        matches: res.matches,
      });
    }
  }

  // Count comparisons in a separate untimed pass
  const summaries: SummaryRow[] = [];
  for (const algorithm of algorithms) {
    const counted = runCountedOnce(algorithm, text, pattern, modulus);
    const timedMatches = matchCounts.get(algorithm) ?? 0;
    if (counted.matches !== timedMatches) {
      throw new Error(
        `Match count mismatch for ${algorithm} in ${config.experiment}/${config.scenario}: timed=${timedMatches}, counted=${counted.matches}`
      );
    }

    const prepList = prepSamples.get(algorithm)!;
    const searchList = searchSamples.get(algorithm)!;
    summaries.push({
      experiment: config.experiment,
      algorithm,
      textType: config.textType,
      n: text.length,
      m: pattern.length,
      scenario: config.scenario,
      modulus: algorithm === "rabinKarp" ? modulus : 0,
      seed: config.seed,
      prepMs: median(prepList),
      searchMs: median(searchList),
      matches: counted.matches,
      byteComparisons: counted.counters.byteComparisons,
      hashComparisons: counted.counters.hashComparisons,
      spuriousHits: counted.counters.spuriousHits,
      extraBytes: extraBytesFor(algorithm, pattern.length),
      searchCv: coefficientOfVariation(searchList),
    });
  }

  return { summaries, samples, sinkTotal };
}
