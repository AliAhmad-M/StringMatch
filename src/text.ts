const encoder = new TextEncoder();

// Convert a string to an unsigned 8 bit integer array
export function encodeUtf8(value: string): Uint8Array {
  return encoder.encode(value);
}

// Find which message a byte offset belongs to using binary search
export function offsetToMessage(messageStarts: readonly number[], position: number): number {
  let low = 0;
  let high = messageStarts.length;

  while (low < high) {
    const middle = low + Math.floor((high - low) / 2);
    if (messageStarts[middle] <= position) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }

  // Last message starting at or before the offset
  return low - 1;
}
