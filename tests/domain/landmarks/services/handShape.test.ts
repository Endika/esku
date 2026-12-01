import { describe, expect, it } from 'vitest';
import { buildHand } from '@/test/handFixtures';
import {
  describeHandShape,
  distance,
  palmWidth,
} from '../../../../src/domain/landmarks/services/handShape';
import {
  createHandLandmarks,
  HandPoint,
} from '../../../../src/domain/landmarks/value-objects/Landmark';

describe('describeHandShape', () => {
  it('measures curl as the turn at the middle joint, 0 straight to 1 folded', () => {
    const { curl } = describeHandShape(buildHand({ curls: [0, 0.5, 1, 0.25, 0.75] }));

    [0, 0.5, 1, 0.25, 0.75].forEach((expected, finger) => {
      expect(curl[finger]).toBeCloseTo(expected, 5);
    });
  });

  it('expresses spread and thumb gaps in palm widths', () => {
    const shape = describeHandShape(buildHand());

    expect(shape.spread[0]).toBeCloseTo(0.375, 5);
    expect(shape.spread[1]).toBeCloseTo(0.375, 5);
    expect(shape.spread[2]).toBeCloseTo(0.25, 5);
    expect(shape.thumbIndexGap).toBeCloseTo(Math.hypot(0.06, 0.1) / 0.16, 5);
    expect(shape.thumbAcrossPalm).toBeCloseTo(Math.hypot(0.22, 0.06) / 0.16, 5);
  });

  it('reads a collapsed hand as straight rather than dividing by zero', () => {
    const points = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
    const shape = describeHandShape(createHandLandmarks('right', points));

    expect(shape.curl).toEqual([0, 0, 0, 0, 0]);
    expect(Number.isFinite(shape.thumbIndexGap)).toBe(true);
  });
});

describe('distance and palmWidth', () => {
  it('measure in all three dimensions', () => {
    expect(distance({ x: 0, y: 0, z: 0.1 }, { x: 0.16, y: 0, z: 0.3 })).toBeCloseTo(
      Math.hypot(0.16, 0.2),
      6,
    );

    const hand = buildHand();
    const points = hand.points.map((point, i) =>
      i === HandPoint.pinkyMcp
        ? { ...point, z: 0.3 }
        : { ...point, z: i === HandPoint.indexMcp ? 0.1 : 0 },
    );
    expect(palmWidth(createHandLandmarks('right', points))).toBeCloseTo(Math.hypot(0.16, 0.2), 6);
  });
});
