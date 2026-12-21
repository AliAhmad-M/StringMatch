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
import { generateAssistantCorpus } from "../tools/gen/corpus.js";
import {
  buildCorpusQuerySet,
  buildPositionQueries,
  makePlantedPattern,
  plantPattern,
} from "../tools/gen/queries.js";
import {
  generateBinary,
  generateDna,
  generateRepetitive,
} from "../tools/gen/synthetic.js";
import { referenceMatch } from "../tools/reference.js";

// Same seed should give identical bytes
test("seeded generators are deterministic", () => {
  const seed = 0x251001;

  assert.deepEqual(generateDna(4096, seed), generateDna(4096, seed));
  assert.deepEqual(generateBinary(4096, seed), generateBinary(4096, seed));
  assert.deepEqual(
    generateRepetitive(4096, seed, "noisy"),
    generateRepetitive(4096, seed, "noisy")
  );
  assert.deepEqual(
    generateAssistantCorpus(8192, seed),
    generateAssistantCorpus(8192, seed)
  );
});

// Check exact output lengths
test("generators match requested byte lengths", () => {
  const seed = 0x251002;
  assert.equal(generateDna(1000, seed).length, 1000);
  assert.equal(generateBinary(1000, seed).length, 1000);
  assert.equal(generateRepetitive(1000, seed, "single").length, 1000);
  assert.equal(generateRepetitive(1000, seed, "ab").length, 1000);
  assert.equal(generateRepetitive(1000, seed, "noisy").length, 1000);
  assert.equal(generateAssistantCorpus(5000, seed).length, 5000);
});

// Planted control-byte patterns should be found at exact offsets
test("all algorithms find exact planted positions across generated texts", () => {
  const seed = 0x251003;
  const plantedPositions = [0, 127, 1024, 4095, 7980];
  const pattern = makePlantedPattern(16, seed);

  const baseTexts = [
    generateDna(8000, seed),
    generateBinary(8000, seed),
    generateRepetitive(8000, seed, "noisy"),
    generateAssistantCorpus(8000, seed),
  ];

  const naivePrepared = prepareNaive(pattern);
  const kmpPrepared = prepareKmp(pattern);
  const rkPrepared = prepareRabinKarp(pattern, 1_000_000_007);

  for (const base of baseTexts) {
    const text = plantPattern(base, pattern, plantedPositions);

    assert.deepEqual(referenceMatch(text, pattern), plantedPositions);
    assert.deepEqual(naiveSearch(text, pattern, naivePrepared), plantedPositions);
    assert.deepEqual(kmpSearch(text, pattern, kmpPrepared), plantedPositions);
    assert.deepEqual(rabinKarpSearch(text, pattern, rkPrepared), plantedPositions);
  }
});

// Check E4 and E7 query builders
test("query helpers build expected corpus and position queries", () => {
  const seed = 0x251004;
  const corpus = generateAssistantCorpus(20_000, seed);

  const queries = buildCorpusQuerySet(corpus, seed);
  assert.ok(queries.length >= 9);

  // Absent query has 0 hits; long copied queries have at least 1
  const absent = queries.find((q) => q.name === "short-absent");
  assert.ok(absent);
  assert.deepEqual(referenceMatch(corpus, absent.pattern), []);

  for (const name of ["long-64", "long-256", "long-1024"]) {
    const q = queries.find((item) => item.name === name);
    assert.ok(q);
    assert.ok(referenceMatch(corpus, q.pattern).length >= 1);
  }

  const posQueries = buildPositionQueries(corpus, 16, seed);
  assert.ok(referenceMatch(corpus, posQueries.early).length >= 1);
  assert.ok(referenceMatch(corpus, posQueries.late).length >= 1);
  assert.ok(referenceMatch(corpus, posQueries.many).length >= 1);
  assert.deepEqual(referenceMatch(corpus, posQueries.none), []);
});
