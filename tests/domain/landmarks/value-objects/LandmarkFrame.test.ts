import { describe, expect, it } from 'vitest';
import {
  createHandLandmarks,
  type HandLandmarks,
} from '../../../../src/domain/landmarks/value-objects/Landmark';
import { dominantHand, handOn } from '../../../../src/domain/landmarks/value-objects/LandmarkFrame';

/** A hand whose points fill exactly the box, everything else sitting in its middle. */
function boxHand(x0: number, y0: number, x1: number, y1: number): HandLandmarks {
  const middle = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: 0 };
  const points = Array.from({ length: 21 }, () => middle);
  points[3] = { x: x0, y: y1, z: 0 };
  points[9] = { x: x1, y: y0, z: 0 };
  return createHandLandmarks('right', points);
}

describe('dominantHand', () => {
  it('answers nothing when no hand is visible', () => {
    expect(dominantHand({ timestampMs: 0, hands: [] })).toBeNull();
  });

  it('keeps the first of two hands spanning the same area', () => {
    const first = boxHand(0, 0, 2, 2);
    const second = boxHand(5, 5, 7, 7);

    expect(dominantHand({ timestampMs: 0, hands: [first, second] })).toBe(first);
  });

  it.each([
    ['area, not aspect ratio', boxHand(0, 0, 4, 1), boxHand(0, 0, 3, 3)],
    ['size, wherever the small one sits', boxHand(10, 10, 11, 12), boxHand(0, 0, 4, 1)],
  ])('takes the hand with the larger span: %s', (_name, small, large) => {
    expect(dominantHand({ timestampMs: 0, hands: [small, large] })).toBe(large);
    expect(dominantHand({ timestampMs: 0, hands: [large, small] })).toBe(large);
  });
});

describe('handOn', () => {
  it('finds the hand of the given side, and nothing for a side that is absent', () => {
    const right = boxHand(0, 0, 1, 1);
    const left = { ...boxHand(0, 0, 1, 1), handedness: 'left' as const };
    const frame = { timestampMs: 0, hands: [left, right] };

    expect(handOn(frame, 'right')).toBe(right);
    expect(handOn(frame, 'left')).toBe(left);
    expect(handOn({ timestampMs: 0, hands: [right] }, 'left')).toBeUndefined();
  });
});
