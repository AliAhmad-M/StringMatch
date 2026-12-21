// Seeded 32-bit PRNG
export interface Prng {
  nextUint32(): number;
  nextFloat(): number;
  nextInt(max: number): number;
  pick<T>(items: readonly T[]): T;
}

export function createPrng(seed: number): Prng {
  let state = seed >>> 0;

  function nextUint32(): number {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  }

  function nextFloat(): number {
    return nextUint32() / 0x100000000;
  }

  function nextInt(max: number): number {
    if (!Number.isInteger(max) || max <= 0) {
      throw new RangeError("max must be a positive integer");
    }
    return nextUint32() % max;
  }

  function pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new RangeError("cannot pick from an empty array");
    }
    return items[nextInt(items.length)];
  }

  return { nextUint32, nextFloat, nextInt, pick };
}

// Derive a per-dataset seed from a base seed and label
export function deriveSeed(baseSeed: number, label: string): number {
  let hash = (baseSeed ^ 0x811c9dc5) >>> 0;
  for (let i = 0; i < label.length; i++) {
    hash ^= label.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}
