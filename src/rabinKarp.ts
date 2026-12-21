import type { MatchCounters, RabinKarpPrepared } from "./types.js";

export const RABIN_KARP_BASE = 256;

// Prepare the pattern hash and base multiplier
export function prepareRabinKarp(
  pattern: Uint8Array,
  modulus: number
): RabinKarpPrepared {
  if (!Number.isInteger(modulus) || modulus < 2) {
    throw new RangeError("Rabin-Karp modulus must be an integer greater than 1");
  }

  const m = pattern.length; // Length of pattern to match
  let patternHash = 0;
  let highOrder = 1;        // base^(m - 1) % modulus

  if (m > 0) {
    for (let i = 0; i < m; i++) {
      patternHash = (RABIN_KARP_BASE * patternHash + pattern[i]) % modulus;
    }
    for (let i = 0; i < m - 1; i++) {
      highOrder = (RABIN_KARP_BASE * highOrder) % modulus;
    }
  }

  return { modulus, patternHash, highOrder };
}

// Hash the first window of a byte array
function initialHash(values: Uint8Array, length: number, modulus: number): number {
  let hash = 0;
  for (let i = 0; i < length; i++) {
    hash = (RABIN_KARP_BASE * hash + values[i]) % modulus;
  }
  return hash;
}

// Rabin-Karp string matching algorithm
export function rabinKarpSearch(
  text: Uint8Array,
  pattern: Uint8Array,
  prepared: RabinKarpPrepared
): number[] {
  const positions: number[] = [];
  const m = pattern.length;
  const n = text.length;
  const modulus = prepared.modulus;

  if (m === 0 || m > n) {
    return positions;
  }

  let textHash = initialHash(text, m, modulus);
  for (let start = 0; start <= n - m; start++) {
    // Check the actual bytes when hashes match
    if (textHash === prepared.patternHash) {
      let offset = 0;
      while (offset < m && text[start + offset] === pattern[offset]) {
        offset++;
      }
      if (offset === m) {
        positions.push(start);
      }
    }

    // Roll the hash forward to the next window
    if (start < n - m) {
      textHash =
        (RABIN_KARP_BASE * (textHash - text[start] * prepared.highOrder) +
          text[start + m]) %
        modulus;
      // Fix negative remainder
      if (textHash < 0) {
        textHash += modulus;
      }
    }
  }

  return positions;
}

// Rabin-Karp string matching algorithm
// Also counts byte comparisons, hash comparisons, and spurious hits
export function rabinKarpSearchCounted(
  text: Uint8Array,
  pattern: Uint8Array,
  prepared: RabinKarpPrepared
): { positions: number[]; counters: MatchCounters } {
  const positions: number[] = [];
  const counters: MatchCounters = {
    byteComparisons: 0,
    hashComparisons: 0,
    spuriousHits: 0,
  };
  const m = pattern.length;
  const n = text.length;
  const modulus = prepared.modulus;

  if (m === 0 || m > n) {
    return { positions, counters };
  }

  let textHash = initialHash(text, m, modulus);
  for (let start = 0; start <= n - m; start++) {
    if (textHash === prepared.patternHash) {
      counters.hashComparisons++;
      let offset = 0;
      let matched = true;
      while (offset < m) {
        counters.byteComparisons++;
        if (text[start + offset] !== pattern[offset]) {
          matched = false;
          counters.spuriousHits++;
          break;
        }
        offset++;
      }
      if (matched) {
        positions.push(start);
      }
    }

    if (start < n - m) {
      textHash =
        (RABIN_KARP_BASE * (textHash - text[start] * prepared.highOrder) +
          text[start + m]) %
        modulus;
      if (textHash < 0) {
        textHash += modulus;
      }
    }
  }

  return { positions, counters };
}
