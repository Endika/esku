import { describe, expect, it } from 'vitest';
import {
  ARM_CONNECTIONS,
  isVisible,
  MIN_POSE_VISIBILITY,
  neckSegment,
  PosePoint,
  TORSO_CONNECTIONS,
} from '../../../../src/domain/landmarks/value-objects/BodyLandmarks';
import type { Landmark } from '../../../../src/domain/landmarks/value-objects/Landmark';

/** A pose where everything is confidently seen unless overridden. */
function buildPose(overrides: Record<number, Partial<Landmark>> = {}): Landmark[] {
  return Array.from({ length: 33 }, (_, i) => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.95,
    ...overrides[i],
  }));
}

describe('isVisible', () => {
  it('accepts a landmark seen at exactly the threshold', () => {
    expect(isVisible({ x: 0, y: 0, z: 0, visibility: MIN_POSE_VISIBILITY })).toBe(true);
  });

  it('rejects a missing landmark', () => {
    expect(isVisible(undefined)).toBe(false);
  });
});

describe('neckSegment', () => {
  it('ends 60% of the way from the shoulders to the nose, in all three axes', () => {
    const pose = buildPose({
      [PosePoint.leftShoulder]: { x: 0.4, y: 0.6, z: 0.1 },
      [PosePoint.rightShoulder]: { x: 0.6, y: 0.6, z: 0.3 },
      [PosePoint.nose]: { x: 0.9, y: 0.2, z: -0.5 },
    });
    const [centre, chin] = neckSegment(pose)!;

    expect(centre.z).toBeCloseTo(0.2, 6);
    expect(chin.x).toBeCloseTo(0.74, 6);
    expect(chin.y).toBeCloseTo(0.36, 6);
    expect(chin.z).toBeCloseTo(-0.22, 6);
  });

  it('declines when a shoulder is not really visible', () => {
    const pose = buildPose({ [PosePoint.rightShoulder]: { visibility: 0.1 } });
    expect(neckSegment(pose)).toBeNull();
  });
});

describe('connections', () => {
  it.each([
    ['torso', TORSO_CONNECTIONS],
    ['arms', ARM_CONNECTIONS],
  ])('draw four distinct %s bones between real pose points', (_part, bones) => {
    const known = Object.values(PosePoint);

    expect(bones).toHaveLength(4);
    expect(bones.every((bone) => bone.length === 2)).toBe(true);
    expect(new Set(bones.map((bone) => bone.join('-'))).size).toBe(4);
    expect(bones.flat().every((index) => known.includes(index as never))).toBe(true);
  });
});
