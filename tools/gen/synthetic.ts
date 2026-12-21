import { createPrng } from "./prng.js";

const DNA_ALPHABET = new Uint8Array([65, 67, 71, 84]); // A, C, G, T
const BINARY_ALPHABET = new Uint8Array([48, 49]);     // '0', '1'
const REPETITIVE_UNIT = new TextEncoder().encode("aaaaaaaabaaaaaaa");

// Random DNA like bytes (A, C, G, T)
export function generateDna(length: number, seed: number): Uint8Array {
  const rng = createPrng(seed);
  const out = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    out[i] = DNA_ALPHABET[rng.nextUint32() & 3];
  }
  return out;
}

// Random binary bytes
export function generateBinary(length: number, seed: number): Uint8Array {
  const rng = createPrng(seed);
  const out = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    out[i] = BINARY_ALPHABET[rng.nextUint32() & 1];
  }
  return out;
}

export type RepetitiveVariant = "single" | "ab" | "noisy";

// Repetitive text
export function generateRepetitive(
  length: number,
  seed: number,
  variant: RepetitiveVariant = "noisy"
): Uint8Array {
  const out = new Uint8Array(length);

  if (variant === "single") {
    out.fill(97); // 'a'
    return out;
  }

  if (variant === "ab") {
    for (let i = 0; i < length; i++) {
      out[i] = (i & 1) === 0 ? 97 : 98; // 'a', 'b'
    }
    return out;
  }

  const rng = createPrng(seed);
  const unitLen = REPETITIVE_UNIT.length;
  for (let i = 0; i < length; i++) {
    let byte = REPETITIVE_UNIT[i % unitLen];
    // Flip around 1% of bytes
    if (rng.nextInt(100) === 0) {
      byte = byte === 97 ? 99 : 97; // 'c' or 'a'
    }
    out[i] = byte;
  }
  return out;
}

// Worst case repeated input with all 'a' text and 'a'...(m-1) + 'b' pattern
export function generateAdversarialRepeatedPrefix(
  n: number,
  m: number
): { text: Uint8Array; pattern: Uint8Array } {
  const text = new Uint8Array(n);
  text.fill(97); // 'a'

  const pattern = new Uint8Array(m);
  if (m > 0) {
    pattern.fill(97);
    pattern[m - 1] = 98; // 'b'
  }

  return { text, pattern };
}

// All match input with repeated 'a' for both text and pattern
export function generateAllMatch(
  n: number,
  m: number
): { text: Uint8Array; pattern: Uint8Array } {
  const text = new Uint8Array(n);
  text.fill(97);

  const pattern = new Uint8Array(m);
  pattern.fill(97);

  return { text, pattern };
}
