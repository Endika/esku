import { describe, expect, it } from 'vitest';
import {
  createHandLandmarks,
  HAND_CONNECTIONS,
  HAND_LANDMARK_COUNT,
  pointAt,
} from '../../../../src/domain/landmarks/value-objects/Landmark';

const point = { x: 0, y: 0, z: 0 };

describe('createHandLandmarks', () => {
  it.each([20, 22])('refuses a hand of %i points', (count) => {
    expect(() => createHandLandmarks('left', Array(count).fill(point))).toThrow(
      expect.objectContaining({ name: 'InvalidHandLandmarksError' }),
    );
  });
});

describe('pointAt', () => {
  it('refuses to read a point a malformed hand does not have', () => {
    expect(() => pointAt({ handedness: 'right', points: [] }, 0)).toThrow(
      expect.objectContaining({ name: 'InvalidHandLandmarksError' }),
    );
  });
});

describe('HAND_CONNECTIONS', () => {
  it('is 21 distinct bones that join every landmark into one hand', () => {
    expect(HAND_CONNECTIONS.every((bone) => bone.length === 2)).toBe(true);
    expect(new Set(HAND_CONNECTIONS.map((bone) => [...bone].sort().join('-'))).size).toBe(21);

    const reached = new Set([0]);
    for (let pass = 0; pass < HAND_LANDMARK_COUNT; pass += 1) {
      for (const [a, b] of HAND_CONNECTIONS) {
        if (reached.has(a) || reached.has(b)) {
          reached.add(a);
          reached.add(b);
        }
      }
    }
    expect(reached.size).toBe(HAND_LANDMARK_COUNT);
  });
});
