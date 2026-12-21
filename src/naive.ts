import type { MatchCounters, NaivePrepared } from "./types.js";

// No preparation needed for naive
export function prepareNaive(_pattern: Uint8Array): NaivePrepared {
  return null;
}

// Naive string matching algorithm
export function naiveSearch(
  text: Uint8Array,
  pattern: Uint8Array,
  _prepared: NaivePrepared = null
): number[] {
  const positions: number[] = [];
  const m = pattern.length; // Length of pattern to search
  const n = text.length;    // Total length of input text

  if (m === 0 || m > n) {
    return positions;
  }

  // Search for every matching instance of the pattern in text
  for (let start = 0; start <= n - m; start++) {
    let offset = 0;
    while (offset < m && text[start + offset] === pattern[offset]) {
      offset++;
    }
    if (offset === m) {
      positions.push(start);
    }
  }

  return positions;
}

// Naive string matching algorithm
// Also counts total byte comparisons
export function naiveSearchCounted(
  text: Uint8Array,
  pattern: Uint8Array,
  _prepared: NaivePrepared = null
): { positions: number[]; counters: MatchCounters } {
  const positions: number[] = [];
  const counters: MatchCounters = {
    byteComparisons: 0,
    hashComparisons: 0,
    spuriousHits: 0,
  };
  const m = pattern.length;
  const n = text.length;

  if (m === 0 || m > n) {
    return { positions, counters };
  }

  for (let start = 0; start <= n - m; start++) {
    let offset = 0;
    while (offset < m) {
      counters.byteComparisons++;
      if (text[start + offset] !== pattern[offset]) {
        break;
      }
      offset++;
    }
    if (offset === m) {
      positions.push(start);
    }
  }

  return { positions, counters };
}
