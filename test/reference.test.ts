import assert from "node:assert/strict";
import test from "node:test";

import { referenceMatch } from "../tools/reference.js";

// Convert a string to UTF-8 bytes
function bytes(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

// Check the reference matcher against known inputs before trusting it in other tests
test("reference matcher passes hand-checked cases", () => {
  const cases: Array<[string, string, number[]]> = [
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

  for (const [text, pattern, expected] of cases) {
    assert.deepEqual(
      referenceMatch(bytes(text), bytes(pattern)),
      expected,
      `T=${JSON.stringify(text)}, P=${JSON.stringify(pattern)}`
    );
  }
});

// Make sure offsets are byte positions, not character positions
test("reference matcher handles UTF-8 as byte offsets", () => {
  const text = new TextEncoder().encode("a\u00e9b\u00e9");
  const pattern = new TextEncoder().encode("\u00e9");

  assert.deepEqual(referenceMatch(text, pattern), [1, 4]);
});
