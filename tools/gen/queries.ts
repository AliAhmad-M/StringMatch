import { referenceMatch } from "../reference.js";
import { createPrng } from "./prng.js";

const encoder = new TextEncoder();

export interface NamedQuery {
  name: string;
  pattern: Uint8Array;
}

// Pattern made of control bytes that won't appear in normal text (0x01-0x08) 
export function makePlantedPattern(length: number, seed: number): Uint8Array {
  const rng = createPrng(seed);
  const pattern = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    pattern[i] = 1 + rng.nextInt(8);
  }
  return pattern;
}

// Copy text and overwrite pattern at known offsets
export function plantPattern(
  text: Uint8Array,
  pattern: Uint8Array,
  positions: readonly number[]
): Uint8Array {
  const copy = new Uint8Array(text);
  const m = pattern.length;
  for (const pos of positions) {
    if (pos < 0 || pos + m > copy.length) {
      throw new RangeError(`planted position ${pos} is out of bounds for length ${copy.length}`);
    }
    copy.set(pattern, pos);
  }
  return copy;
}

// Slice a pattern out of text at a given offset
export function slicePattern(text: Uint8Array, length: number, offset: number): Uint8Array {
  if (length <= 0 || offset < 0 || offset + length > text.length) {
    throw new RangeError(`cannot slice length ${length} at offset ${offset} from text of length ${text.length}`);
  }
  return new Uint8Array(text.subarray(offset, offset + length));
}

// Interactive query set for E7
export function buildCorpusQuerySet(corpus: Uint8Array, seed: number): NamedQuery[] {
  const rng = createPrng(seed);
  const queries: NamedQuery[] = [
    { name: "short-common", pattern: encoder.encode("message") },
    { name: "short-rare", pattern: encoder.encode("sentinel") },
    { name: "short-absent", pattern: encoder.encode("zxqvbn") },
    { name: "phrase-2w", pattern: encoder.encode("matching entries") },
    { name: "phrase-3w", pattern: encoder.encode("check the logs") },
    { name: "timestamp-prefix", pattern: encoder.encode("[2026-10-14 09:") },
  ];

  // Long queries taken straight from the corpus
  for (const len of [64, 256, 1024]) {
    if (corpus.length >= len) {
      const offset = rng.nextInt(corpus.length - len + 1);
      queries.push({
        name: `long-${len}`,
        pattern: slicePattern(corpus, len, offset),
      });
    }
  }

  return queries;
}

// Early, late, frequent, and absent queries for E4
export function buildPositionQueries(
  text: Uint8Array,
  m: number,
  seed: number
): { early: Uint8Array; late: Uint8Array; many: Uint8Array; none: Uint8Array } {
  const n = text.length;
  const rng = createPrng(seed);

  // Early match near the start
  const earlyOffset = Math.min(Math.max(0, Math.floor(n * 0.01)), n - m);
  const early = slicePattern(text, m, earlyOffset);

  // Late match whose first hit is in the second half
  let late = slicePattern(text, m, Math.max(0, n - m));
  for (let attempt = 0; attempt < 25; attempt++) {
    const startMin = Math.floor(n * 0.9);
    const span = Math.max(1, n - m - startMin + 1);
    const candidateOffset = startMin + rng.nextInt(span);
    const candidate = slicePattern(text, m, candidateOffset);
    const hits = referenceMatch(text, candidate);
    if (hits.length > 0 && hits[0] >= Math.floor(n * 0.5)) {
      late = candidate;
      break;
    }
  }

  // Frequent pattern
  let many: Uint8Array = new Uint8Array(encoder.encode("[2026-10-14 09:1").subarray(0, m));
  if (many.length < m || referenceMatch(text, many).length < 10) {
    let best = slicePattern(text, m, 0);
    let bestCount = referenceMatch(text, best).length;
    for (let i = 0; i < 15; i++) {
      const candidate = slicePattern(text, m, rng.nextInt(n - m + 1));
      const count = referenceMatch(text, candidate).length;
      if (count > bestCount) {
        best = candidate;
        bestCount = count;
      }
    }
    many = best;
  }

  // Absent pattern using unused control bytes
  const none = makePlantedPattern(m, seed ^ 0x9e3779b9);

  return { early, late, many, none };
}
