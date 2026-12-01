import { describe, expect, it } from 'vitest';
import {
  HAND_FEATURE_LENGTH,
  normalizeHand,
  toFeatureVector,
} from '../../../../src/domain/landmarks/services/normalizeHand';
import {
  createHandLandmarks,
  type Handedness,
  type HandLandmarks,
} from '../../../../src/domain/landmarks/value-objects/Landmark';

function handOf(handedness: Handedness): HandLandmarks {
  const points = Array.from({ length: 21 }, (_, i) => ({
    x: 0.3 + 0.01 * i + (i === 17 ? 0.1 : 0),
    y: 0.9 - 0.02 * i,
    z: 0.05 - 0.01 * (i % 5),
  }));
  return createHandLandmarks(handedness, points);
}

describe('normalizeHand', () => {
  it('centres on the wrist and scales to unit palm width', () => {
    const hand = handOf('right');
    const wrist = hand.points[0]!;
    const scale = Math.hypot(
      hand.points[5]!.x - hand.points[17]!.x,
      hand.points[5]!.y - hand.points[17]!.y,
      hand.points[5]!.z - hand.points[17]!.z,
    );

    normalizeHand(hand).forEach((point, i) => {
      const raw = hand.points[i]!;
      expect(point.x).toBeCloseTo((raw.x - wrist.x) / scale, 6);
      expect(point.y).toBeCloseTo((raw.y - wrist.y) / scale, 6);
      expect(point.z).toBeCloseTo((raw.z - wrist.z) / scale, 6);
    });
  });

  it('mirrors a left hand onto the right-hand space', () => {
    const right = normalizeHand(handOf('right'));
    const left = normalizeHand(handOf('left'));

    left.forEach((point, i) => {
      expect(point.x).toBeCloseTo(-right[i]!.x, 6);
      expect(point.y).toBeCloseTo(right[i]!.y, 6);
    });
  });
});

describe('toFeatureVector', () => {
  it('lays out the normalised points, then the wrist as the camera saw it', () => {
    const hand = handOf('left');
    const expected = [
      ...normalizeHand(hand).flatMap((point) => [point.x, point.y, point.z]),
      hand.points[0]!.x,
      hand.points[0]!.y,
      hand.points[0]!.z,
    ];

    expect(HAND_FEATURE_LENGTH).toBe(66);
    expect(toFeatureVector(hand)).toEqual(Float32Array.from(expected));
  });
});
