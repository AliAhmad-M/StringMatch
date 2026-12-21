import assert from "node:assert/strict";
import test from "node:test";

import {
  kmpSearch,
  naiveSearch,
  prepareKmp,
  prepareNaive,
  prepareRabinKarp,
  rabinKarpSearch,
} from "../src/index.js";
import { referenceMatch } from "../tools/reference.js";

// Convert a string to unsigned 8-bit integer array
function bytes(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

// Small cases verified by hand
const handChecked: Array<[string, string, number[]]> = [
  ["aaaaa", "aa", [0, 1, 2, 3]],
  ["abababa", "aba", [0, 2, 4]],
  ["mississippi", "issi", [1, 4]],
  ["abcabcabc", "abc", [0, 3, 6]],
  ["abracadabra", "abra", [0, 7]],
  ["xxxxabc", "abc", [4]],
  ["abc", "abc", [0]],
  ["a", "a", [0]],
  ["aaaa", "aaaa", [0]],
  ["abc", "abcd", []],
  ["abc", "d", []],
];

// Run every algorithm on the hand-checked table
test("all algorithms pass hand-checked cases", () => {
  for (const [textValue, patternValue, expected] of handChecked) {
    const text = bytes(textValue);
    const pattern = bytes(patternValue);
    const kmpPrepared = prepareKmp(pattern);
    const rkPrepared = prepareRabinKarp(pattern, 1_000_000_007);

    assert.deepEqual(naiveSearch(text, pattern, prepareNaive(pattern)), expected);
    assert.deepEqual(kmpSearch(text, pattern, kmpPrepared), expected);
    assert.deepEqual(rabinKarpSearch(text, pattern, rkPrepared), expected);
  }
});

// Check multi-byte UTF-8 offsets and empty/single-byte edges
test("all algorithms handle UTF-8 byte offsets and boundary cases", () => {
  const utf8Text = new TextEncoder().encode("a\u00e9b\u00e9");
  const utf8Pattern = new TextEncoder().encode("\u00e9");

  for (const [text, pattern] of [
    [utf8Text, utf8Pattern],
    [bytes(""), bytes("a")],
    [bytes("a"), bytes("")],
    [bytes("a"), bytes("a")],
    [new Uint8Array([0, 255, 0]), new Uint8Array([255])],
  ] as Array<[Uint8Array, Uint8Array]>) {
    const kmpPrepared = prepareKmp(pattern);
    const rkPrepared = prepareRabinKarp(pattern, 101);
    const expected = referenceMatch(text, pattern);

    assert.deepEqual(naiveSearch(text, pattern, prepareNaive(pattern)), expected);
    assert.deepEqual(kmpSearch(text, pattern, kmpPrepared), expected);
    assert.deepEqual(rabinKarpSearch(text, pattern, rkPrepared), expected);
  }

  const expectedUtf8 = [1, 4];
  assert.deepEqual(
    kmpSearch(utf8Text, utf8Pattern, prepareKmp(utf8Pattern)),
    expectedUtf8
  );
});

// Edge lengths, repeated text, and extreme byte values
test("all algorithms handle extended boundary and worst-case inputs", () => {
  const cases: Array<[Uint8Array, Uint8Array, number[]]> = [
    // m = n match and mismatch
    [bytes("abcdef"), bytes("abcdef"), [0]],
    [bytes("abcdef"), bytes("abcdeg"), []],
    // m = n + 1
    [bytes("abc"), bytes("abcd"), []],
    // m = 1 at start, middle, end
    [bytes("xabx"), bytes("x"), [0, 3]],
    // match at 0 and n - m
    [bytes("ab----ab"), bytes("ab"), [0, 6]],
    // repeated single byte
    [bytes("a".repeat(20)), bytes("a".repeat(5)), Array.from({ length: 16 }, (_, i) => i)],
    // repeated-prefix mismatch
    [bytes(`${"a".repeat(50)}b`), bytes(`${"a".repeat(9)}b`), [41]],
    // bytes 0 and 255 in pattern
    [new Uint8Array([1, 0, 255, 0, 255, 2]), new Uint8Array([0, 255]), [1, 3]],
  ];

  for (const [text, pattern, expected] of cases) {
    const kmpPrepared = prepareKmp(pattern);
    const rkPrepared = prepareRabinKarp(pattern, 1_000_000_007);

    assert.deepEqual(referenceMatch(text, pattern), expected);
    assert.deepEqual(naiveSearch(text, pattern, prepareNaive(pattern)), expected);
    assert.deepEqual(kmpSearch(text, pattern, kmpPrepared), expected);
    assert.deepEqual(rabinKarpSearch(text, pattern, rkPrepared), expected);
  }
});

// Check the KMP failure table directly on a few tricky patterns
test("prepareKmp builds expected failure tables", () => {
  const cases: Array<[string, number[]]> = [
    ["", []],
    ["a", [0]],
    ["aaaa", [0, 1, 2, 3]],
    ["ababab", [0, 0, 1, 2, 3, 4]],
    ["aabaabaaa", [0, 1, 0, 1, 2, 3, 4, 5, 2]],
    ["abcd", [0, 0, 0, 0]],
  ];

  for (const [patternValue, expected] of cases) {
    assert.deepEqual(Array.from(prepareKmp(bytes(patternValue))), expected);
  }
});

// Make sure KMP keeps overlaps after a match and survives multiple fallbacks
test("KMP preserves overlaps and handles multi-step fallbacks", () => {
  const text = bytes("aabaabaa");
  const pattern = bytes("aabaa");
  assert.deepEqual(kmpSearch(text, pattern, prepareKmp(pattern)), [0, 3]);

  const fallbackText = bytes("aabaabaaa");
  const fallbackPattern = bytes("aabaabaa");
  assert.deepEqual(
    kmpSearch(fallbackText, fallbackPattern, prepareKmp(fallbackPattern)),
    [0]
  );
});

// Reject invalid modulus values early
test("Rabin-Karp validates modulus", () => {
  const pattern = bytes("ab");
  for (const modulus of [0, 1, -5, 3.5, Number.NaN]) {
    assert.throws(() => prepareRabinKarp(pattern, modulus), RangeError);
  }
});

// Cover negative rolling hashes and large pattern precision
test("Rabin-Karp handles negative rolling hash and large patterns", () => {
  // High leading byte followed by smaller window forces negative intermediate subtraction
  const negText = new Uint8Array([255, 255, 0, 1, 2, 3]);
  const negPattern = new Uint8Array([1, 2]);
  const negExpected = referenceMatch(negText, negPattern);
  assert.deepEqual(
    rabinKarpSearch(negText, negPattern, prepareRabinKarp(negPattern, 101)),
    negExpected
  );

  // Large m = 1024 with benchmark modulus stays within exact integer precision
  const longText = new Uint8Array(2048);
  for (let i = 0; i < longText.length; i++) {
    longText[i] = (i * 37 + 13) & 0xff;
  }
  const longPattern = longText.slice(512, 512 + 1024);
  const longPrepared = prepareRabinKarp(longPattern, 1_000_000_007);
  assert.deepEqual(
    rabinKarpSearch(longText, longPattern, longPrepared),
    referenceMatch(longText, longPattern)
  );
});

// Simple seeded PRNG so differential tests are reproducible
function seededGenerator(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return state >>> 0;
  };
}

// Compare all three algorithms against the reference on 3,000 random cases
test("seeded randomized differential cases agree with the reference", () => {
  const random = seededGenerator(0x0251);
  const alphabetSizes = [2, 3, 4, 256];
  const moduli = [2, 3, 13, 101, 1_000_000_007];

  for (let caseIndex = 0; caseIndex < 3000; caseIndex++) {
    const alphabetSize = alphabetSizes[caseIndex % alphabetSizes.length];
    const textLength = random() % 61;
    const text = new Uint8Array(textLength);
    for (let i = 0; i < textLength; i++) {
      text[i] = (random() % alphabetSize) & 0xff;
    }

    // Half the time cut the pattern from the text so matches are common
    let pattern: Uint8Array;
    const patternLength = textLength === 0 ? 0 : random() % 61;
    if (textLength > 0 && patternLength > 0 && random() % 2 === 0) {
      const start = random() % textLength;
      const length = Math.min(patternLength, textLength - start);
      pattern = text.slice(start, start + length);
    } else {
      pattern = new Uint8Array(patternLength);
      for (let i = 0; i < patternLength; i++) {
        pattern[i] = (random() % alphabetSize) & 0xff;
      }
    }

    const expected = referenceMatch(text, pattern);
    const actualNaive = naiveSearch(text, pattern, prepareNaive(pattern));
    const actualKmp = kmpSearch(text, pattern, prepareKmp(pattern));

    assert.deepEqual(actualNaive, expected, `seed=0x251t case=${caseIndex}`);
    assert.deepEqual(actualKmp, expected, `seed=0x251t case=${caseIndex}`);

    // Test Rabin-Karp with tiny moduli to force lots of collisions
    for (const modulus of moduli) {
      const prepared = prepareRabinKarp(pattern, modulus);
      const actual = rabinKarpSearch(text, pattern, prepared);
      assert.deepEqual(
        actual,
        expected,
        `seed=0x251t case=${caseIndex} modulus=${modulus}`
      );
    }
  }
});
