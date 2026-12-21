// Counters
export interface MatchCounters {
  byteComparisons: number;
  hashComparisons: number;
  spuriousHits: number;
}

// No preparation needed for naive
export type NaivePrepared = null;

// Pattern hash and base multiplier
export interface RabinKarpPrepared {
  modulus: number;
  patternHash: number;
  highOrder: number; // base^(m - 1) % modulus
}
