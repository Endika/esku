import { HAND_FEATURE_LENGTH, toFeatureVector } from '@domain/landmarks/services/normalizeHand';
import { describe, expect, it } from 'vitest';
import { buildFrame, buildHand } from '@/test/handFixtures';
import {
  SIGNATURE_FRAMES,
  SIGNATURE_LENGTH,
  similarity,
  windowSignature,
} from '../../../../src/domain/recognition/services/windowSignature';

type Curls = [number, number, number, number, number];

/** A held handshape, repeated for `frames` — a static sign. */
function hold(curls: Curls, frames: number, handedness: 'left' | 'right' = 'right') {
  return Array.from({ length: frames }, (_, i) =>
    buildFrame(i * 33, buildHand({ curls, handedness })),
  );
}

/**
 * A handshape travelling a fixed distance, sampled at `frames` points.
 *
 * The span is fixed and the frame count varies, so this really is one sign performed at
 * different speeds. An earlier version moved a fixed step *per frame*, which meant more
 * frames also meant a longer path — a different sign, not a slower one.
 */
function travel(curls: Curls, frames: number, span = 0.24) {
  return Array.from({ length: frames }, (_, i) =>
    buildFrame(i * 33, buildHand({ curls, offset: { x: (i / (frames - 1)) * span, y: 0 } })),
  );
}

const FIST: Curls = [0.9, 0.9, 0.9, 0.9, 0.9];
const OPEN: Curls = [0, 0, 0, 0, 0];
const POINT: Curls = [0.9, 0, 0.9, 0.9, 0.9];

describe('windowSignature', () => {
  it('returns a zero signature for an empty window rather than throwing', () => {
    const signature = windowSignature([]);
    expect(signature).toHaveLength(SIGNATURE_LENGTH);
    expect(signature.every((value) => value === 0)).toBe(true);
  });

  it('matches the same sign performed at different speeds', () => {
    // The whole point of resampling: duration must not be what distinguishes two signs.
    const fast = windowSignature(travel(POINT, 6));
    const slow = windowSignature(travel(POINT, 30));
    expect(similarity(fast, slow)).toBeGreaterThan(0.95);
  });

  it('separates two genuinely different handshapes by a wide margin', () => {
    // Asserting a real number, not just an ordering: an earlier cosine metric ranked these
    // "correctly" while scoring them 0.965, which no threshold could have used.
    const fist = windowSignature(hold(FIST, 12));
    const open = windowSignature(hold(OPEN, 12));
    expect(similarity(fist, open)).toBeLessThan(0.3);
  });

  it('keeps the closest distinct pair below the recognition threshold', () => {
    // A fist and an index point share four curled fingers, so they are the hardest pair on
    // this fixture set. If even they scored above 0.86 the classifier would be guessing.
    const fist = windowSignature(hold(FIST, 12));
    const point = windowSignature(hold(POINT, 12));
    expect(similarity(fist, point)).toBeLessThan(0.86);
  });

  it('still ignores handshape scale, so distance from the camera does not matter', () => {
    const near = windowSignature(hold(POINT, 12));
    const same = windowSignature(hold(POINT, 20));
    expect(similarity(near, same)).toBeGreaterThan(0.99);
  });

  it('writes the right hand then the left, per frame, and nothing for an absent hand', () => {
    // A right-handed sign and its left-handed twin must not collide, or a two-handed sign
    // could never be told apart from a one-handed one.
    const right = buildHand({ curls: POINT, handedness: 'right' });
    const left = buildHand({ curls: FIST, handedness: 'left' });
    const frame = HAND_FEATURE_LENGTH * 2;
    const zeros = new Float32Array(HAND_FEATURE_LENGTH);

    const rightOnly = windowSignature([buildFrame(0, right)]);
    const leftOnly = windowSignature([buildFrame(0, left)]);
    const both = windowSignature([{ timestampMs: 0, hands: [left, right] }]);

    for (let slot = 0; slot < SIGNATURE_FRAMES; slot += 1) {
      const at = (hand: 0 | 1, signature: Float32Array) =>
        signature
          .subarray(slot * frame + hand * HAND_FEATURE_LENGTH)
          .subarray(0, HAND_FEATURE_LENGTH);
      expect(at(0, rightOnly)).toEqual(toFeatureVector(right));
      expect(at(1, rightOnly)).toEqual(zeros);
      expect(at(0, leftOnly)).toEqual(zeros);
      expect(at(1, leftOnly)).toEqual(toFeatureVector(left));
      expect(at(0, both)).toEqual(toFeatureVector(right));
      expect(at(1, both)).toEqual(toFeatureVector(left));
    }
  });
});

describe('similarity', () => {
  it('scores zero against a signature where nothing was tracked', () => {
    const seen = windowSignature(hold(OPEN, 5));
    const nothing = new Float32Array(SIGNATURE_LENGTH);

    expect(similarity(nothing, seen)).toBe(0);
    expect(similarity(seen, nothing)).toBe(0);
  });

  it('refuses to compare signatures of different lengths', () => {
    expect(similarity(new Float32Array(4).fill(1), new Float32Array(8).fill(1))).toBe(0);
  });
});
