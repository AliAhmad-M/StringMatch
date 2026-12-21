import { Buffer } from "node:buffer";

// Reference matcher
export function referenceMatch(text: Uint8Array, pattern: Uint8Array): number[] {
  if (pattern.length === 0) {
    return [];
  }

  const textBuffer = Buffer.from(text);
  const patternBuffer = Buffer.from(pattern);
  const positions: number[] = [];
  let start = 0;

  while (start <= textBuffer.length - patternBuffer.length) {
    const position = textBuffer.indexOf(patternBuffer, start);
    if (position === -1) {
      break;
    }

    positions.push(position);
    start = position + 1;
  }

  return positions;
}
