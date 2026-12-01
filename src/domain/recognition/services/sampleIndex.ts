/** Evenly spaced picks across a window, always including its first and last frame. */
export function sampleIndex(slot: number, slots: number, length: number): number {
  return Math.round((slot / (slots - 1)) * (length - 1));
}
