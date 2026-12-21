import type { MatchCounters } from "./types.js";

// Build the KMP failure table
export function prepareKmp(pattern: Uint8Array): Uint32Array {
  const m = pattern.length;
  const table = new Uint32Array(m);

  if (m === 0) {
    return table;
  }

  let prefixLength = 0;
  let i = 1;
  while (i < m) {
    if (pattern[i] === pattern[prefixLength]) {
      prefixLength++;
      table[i] = prefixLength;
      i++;
    } else if (prefixLength > 0) {
      // Fall back to the previous longest prefix
      prefixLength = table[prefixLength - 1];
    } else {
      table[i] = 0;
      i++;
    }
  }

  return table;
}

// KMP string matching algorithm
export function kmpSearch(
  text: Uint8Array,
  pattern: Uint8Array,
  prepared: Uint32Array
): number[] {
  const positions: number[] = [];
  const m = pattern.length;
  if (m === 0 || m > text.length) {
    return positions;
  }

  let matched = 0; // Number of characters matched so far
  for (let i = 0; i < text.length; i++) {
    // Go back using the failure table
    while (matched > 0 && text[i] !== pattern[matched]) {
      matched = prepared[matched - 1];
    }
    if (text[i] === pattern[matched]) {
      matched++;
    }
    if (matched === m) {
      positions.push(i - m + 1);
      // Keep the longest prefix
      matched = prepared[m - 1];
    }
  }

  return positions;
}

// KMP string matching algorithm
// Also counts total byte comparisons
export function kmpSearchCounted(
  text: Uint8Array,
  pattern: Uint8Array,
  prepared: Uint32Array
): { positions: number[]; counters: MatchCounters } {
  const positions: number[] = [];
  const counters: MatchCounters = {
    byteComparisons: 0,
    hashComparisons: 0,
    spuriousHits: 0,
  };
  const m = pattern.length;
  if (m === 0 || m > text.length) {
    return { positions, counters };
  }

  let matched = 0;
  for (let i = 0; i < text.length; i++) {
    while (matched > 0) {
      counters.byteComparisons++;
      if (text[i] !== pattern[matched]) {
        matched = prepared[matched - 1];
      } else {
        break;
      }
    }

    if (matched === 0) {
      counters.byteComparisons++;
      if (text[i] !== pattern[0]) {
        continue;
      }
    }

    matched++;
    if (matched === m) {
      positions.push(i - m + 1);
      matched = prepared[m - 1];
    }
  }

  return { positions, counters };
}
