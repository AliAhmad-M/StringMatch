import assert from "node:assert/strict";
import test from "node:test";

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
} from "../src/index.js";

// Convert a string to UTF-8 bytes
function bytes(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

// Counted variants should return the exact same positions as the plain ones
test("counted and plain variants return identical positions", () => {
  const text = bytes("aaaaa");
  const pattern = bytes("aa");

  const naivePrepared = prepareNaive(pattern);
  assert.deepEqual(
    naiveSearchCounted(text, pattern, naivePrepared).positions,
    naiveSearch(text, pattern, naivePrepared)
  );

  const kmpPrepared = prepareKmp(pattern);
  assert.deepEqual(
    kmpSearchCounted(text, pattern, kmpPrepared).positions,
    kmpSearch(text, pattern, kmpPrepared)
  );

  const rkPrepared = prepareRabinKarp(pattern, 2);
  assert.deepEqual(
    rabinKarpSearchCounted(text, pattern, rkPrepared).positions,
    rabinKarpSearch(text, pattern, rkPrepared)
  );
});

// Check byte comparison counts worked out by hand
test("naive and KMP counters have hand-checkable values", () => {
  const text = bytes("aaaa");
  const pattern = bytes("aa");

  const naive = naiveSearchCounted(text, pattern, prepareNaive(pattern));
  assert.deepEqual(naive.positions, [0, 1, 2]);
  assert.equal(naive.counters.byteComparisons, 6);

  const kmp = kmpSearchCounted(text, pattern, prepareKmp(pattern));
  assert.deepEqual(kmp.positions, [0, 1, 2]);
  assert.equal(kmp.counters.byteComparisons, 4);
});

// With a large modulus all hash hits here are real matches
test("Rabin-Karp counts hash hits and verifies true matches", () => {
  const text = bytes("aaaa");
  const pattern = bytes("aa");
  const prepared = prepareRabinKarp(pattern, 1_000_000_007);
  const result = rabinKarpSearchCounted(text, pattern, prepared);

  assert.deepEqual(result.positions, [0, 1, 2]);
  assert.equal(result.counters.hashComparisons, 3);
  assert.equal(result.counters.byteComparisons, 6);
  assert.equal(result.counters.spuriousHits, 0);
});

// Modulus 2 forces collisions, which should be caught and counted as spurious hits
test("Rabin-Karp tiny modulus reports spurious hits without wrong matches", () => {
  const text = bytes("abca");
  const pattern = bytes("aa");
  const prepared = prepareRabinKarp(pattern, 2);
  const result = rabinKarpSearchCounted(text, pattern, prepared);

  assert.deepEqual(result.positions, []);
  assert.equal(result.counters.hashComparisons, 2);
  assert.equal(result.counters.byteComparisons, 2);
  assert.equal(result.counters.spuriousHits, 2);
});

// Check parity and counter invariants across a mix of edge cases
test("counted and plain variants agree across varied cases", () => {
  const cases: Array<[string, string]> = [
    ["", "a"],
    ["a", ""],
    ["bbbb", "ab"],
    ["aaab", "aab"],
    ["aabaabaa", "aabaa"],
    ["abababa", "aba"],
    ["aaaaaaaaab", "aaaab"],
  ];

  for (const [textValue, patternValue] of cases) {
    const text = bytes(textValue);
    const pattern = bytes(patternValue);

    const naivePrepared = prepareNaive(pattern);
    assert.deepEqual(
      naiveSearchCounted(text, pattern, naivePrepared).positions,
      naiveSearch(text, pattern, naivePrepared)
    );

    const kmpPrepared = prepareKmp(pattern);
    const kmpCounted = kmpSearchCounted(text, pattern, kmpPrepared);
    assert.deepEqual(kmpCounted.positions, kmpSearch(text, pattern, kmpPrepared));
    assert.ok(kmpCounted.counters.byteComparisons <= 2 * text.length);

    for (const modulus of [2, 13, 1_000_000_007]) {
      const rkPrepared = prepareRabinKarp(pattern, modulus);
      const rkCounted = rabinKarpSearchCounted(text, pattern, rkPrepared);
      assert.deepEqual(
        rkCounted.positions,
        rabinKarpSearch(text, pattern, rkPrepared)
      );
      assert.equal(
        rkCounted.counters.hashComparisons,
        rkCounted.positions.length + rkCounted.counters.spuriousHits
      );
    }
  }
});

// Check naive counts for immediate mismatches and partial-match failures
test("naive counters match immediate and partial mismatch cases", () => {
  const noMatch = naiveSearchCounted(bytes("bbbb"), bytes("ab"));
  assert.deepEqual(noMatch.positions, []);
  assert.equal(noMatch.counters.byteComparisons, 3);

  const partial = naiveSearchCounted(bytes("aaab"), bytes("aab"));
  assert.deepEqual(partial.positions, [1]);
  assert.equal(partial.counters.byteComparisons, 6);
});

// Check KMP count when a mismatch falls back through the failure table
test("KMP counters match fallback case", () => {
  const text = bytes("aaab");
  const pattern = bytes("aab");
  const kmp = kmpSearchCounted(text, pattern, prepareKmp(pattern));
  assert.deepEqual(kmp.positions, [1]);
  assert.equal(kmp.counters.byteComparisons, 5);
});
