import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PosePoint } from '@domain/landmarks/value-objects/BodyLandmarks';
import type { Landmark } from '@domain/landmarks/value-objects/Landmark';
import type { LandmarkFrame } from '@domain/landmarks/value-objects/LandmarkFrame';
import { describe, expect, it } from 'vitest';
import { buildFrame, buildHand } from '@/test/handFixtures';
import {
  profileSignature,
  VOCABULARY_FRAMES,
  VOCABULARY_SIGNATURE_LENGTH,
  vocabularySignature,
} from '../vocabularySignature';

/** Written by `tools/train/make_parity.py` from the same synthetic input. */
const parity = JSON.parse(
  readFileSync(
    join(import.meta.dirname, '..', '..', '..', '..', 'test', 'fixtures', 'signature-parity.json'),
    'utf-8',
  ),
) as {
  curls: [number, number, number, number, number];
  frames: number;
  handOffsetStep: number;
  signatureLength: number;
  pose: number[][][];
  faceMesh: number[][][];
  signature: number[];
};

function toPoints(rows: number[][]) {
  return rows.map(([x, y, z]) => ({ x: x ?? 0, y: y ?? 0, z: z ?? 0 }));
}

/** Where each part sits inside one frame: two 69-float hands, 5 torso floats, 6 face floats. */
const HAND_FLOATS = 69;
const BLOCKS = {
  rightHand: () => [0, HAND_FLOATS],
  leftHand: () => [HAND_FLOATS, HAND_FLOATS * 2],
  torso: () => [HAND_FLOATS * 2, HAND_FLOATS * 2 + 5],
  face: (frameLength: number) => [HAND_FLOATS * 2 + 5, frameLength],
} as const satisfies Record<string, (frameLength: number) => number[]>;

/** A pose with a real torso and nose and everything else sitting at the origin. */
function bodyPose(): { points: Landmark[] } {
  return { points: bodyPoints() };
}

function bodyPoints(): Landmark[] {
  const points: Landmark[] = [];
  points[PosePoint.nose] = { x: 0.5, y: 0.2, z: -0.1 };
  points[PosePoint.leftShoulder] = { x: 0.6, y: 0.5, z: 0.05 };
  points[PosePoint.rightShoulder] = { x: 0.4, y: 0.5, z: -0.05 };
  return points;
}

function parityFrames(): LandmarkFrame[] {
  return Array.from({ length: parity.frames }, (_, i) => ({
    ...buildFrame(
      i * 33,
      buildHand({ curls: parity.curls, offset: { x: i * parity.handOffsetStep, y: 0 } }),
    ),
    pose: { points: toPoints(parity.pose[i]!) },
    face: { points: toPoints(parity.faceMesh[i]!) },
  }));
}

describe('vocabularySignature', () => {
  it('matches the Python trainer element for element', () => {
    // The load-bearing test. The app and the trainer build this vector independently, and a
    // disagreement does not throw — the model just predicts noise. Feature layout drift is
    // the single most likely way for recognition to silently rot.
    const signature = vocabularySignature(parityFrames());

    expect(signature).toHaveLength(parity.signatureLength);
    for (let i = 0; i < parity.signature.length; i += 1) {
      expect(signature[i]).toBeCloseTo(parity.signature[i]!, 4);
    }
  });

  it('agrees with the trainer on the vector length', () => {
    expect(VOCABULARY_SIGNATURE_LENGTH).toBe(parity.signatureLength);
  });

  it('returns zeros for an empty window rather than throwing', () => {
    const signature = vocabularySignature([]);
    expect(signature).toHaveLength(VOCABULARY_SIGNATURE_LENGTH);
    expect(signature.every((value) => value === 0)).toBe(true);
  });

  it('degrades to zeros for the body blocks when pose is unavailable', () => {
    // Pose can fail to load while hands keep working, so this must not throw. The hand
    // blocks depend on the body frame for their located coordinates, so they zero out too.
    const frames = [buildFrame(0, buildHand({ curls: [0.9, 0, 0.9, 0.9, 0.9] }))];
    const signature = vocabularySignature(frames);
    expect(signature).toHaveLength(VOCABULARY_SIGNATURE_LENGTH);
    expect(signature.every((value) => value === 0)).toBe(true);
  });

  describe('with a hand on one side only', () => {
    const body = bodyPose();
    const frameWith = (handedness: 'left' | 'right') => [
      { ...buildFrame(0, buildHand({ curls: [0.9, 0, 0.9, 0.9, 0.9], handedness })), pose: body },
    ];

    it.each([
      ['right', 'rightHand', 'leftHand'],
      ['left', 'leftHand', 'rightHand'],
    ] as const)('fills only the %s hand block', (side, filled, empty) => {
      const profile = profileSignature(vocabularySignature(frameWith(side)));

      expect(profile[filled].emptyFrames).toBe(0);
      expect(profile[empty].emptyFrames).toBe(1);
    });

    it('mirrors a left hand into the same space as a right one', () => {
      const right = vocabularySignature(frameWith('right'));
      const left = vocabularySignature(frameWith('left'));

      // Point 5 (index knuckle), x then y, relative to the wrist and in palm widths.
      expect(left[HAND_FLOATS + 15]).toBeCloseTo(-right[15]!, 5);
      expect(left[HAND_FLOATS + 16]).toBeCloseTo(right[16]!, 5);
    });
  });

  describe('when parts of the body are missing', () => {
    const hand = buildHand({ curls: [0.9, 0, 0.9, 0.9, 0.9] });
    const torso = (pose: Landmark[]) =>
      profileSignature(vocabularySignature([{ ...buildFrame(0, hand), pose: { points: pose } }]))
        .torso;

    it('still reads the hands and zeroes the torso when only the nose is missing', () => {
      const withoutNose = bodyPoints();
      delete withoutNose[PosePoint.nose];
      const frames = [{ ...buildFrame(0, hand), pose: { points: withoutNose } }];
      const profile = profileSignature(vocabularySignature(frames));

      expect(profile.rightHand.emptyFrames).toBe(0);
      expect(profile.torso.emptyFrames).toBe(1);
    });

    it.each([
      ['left', PosePoint.leftShoulder],
      ['right', PosePoint.rightShoulder],
    ])('reads nothing from the body when the %s shoulder is missing', (_side, index) => {
      const pose = bodyPoints();
      delete pose[index];

      expect(torso(pose).emptyFrames).toBe(1);
    });

    it('leaves the face empty without a face, or without both cheeks, or a pair of points', () => {
      const face = (...indices: number[]) => {
        const points: Landmark[] = [];
        for (const index of indices) points[index] = { x: index / 1000, y: 0, z: 0 };
        return profileSignature(
          vocabularySignature([{ ...buildFrame(0, hand), pose: bodyPose(), face: { points } }]),
        ).face.emptyFrames;
      };

      expect(face()).toBe(1);
      expect(face(234, 107)).toBe(1);
      expect(face(454, 107)).toBe(1);
      expect(face(234, 454, 107, 159)).toBe(0);
      expect(face(234, 454)).toBe(1);
    });
  });

  describe('profileSignature', () => {
    it('summarises each body part of a well-formed window', () => {
      const profile = profileSignature(vocabularySignature(parityFrames()));

      expect(profile.torso.emptyFrames).toBe(0);
      expect(profile.rightHand.meanMagnitude).toBeGreaterThan(0);
      expect(profile.face.meanMagnitude).toBeGreaterThan(0);
    });

    it('reports the hands as empty when pose is missing, which is what breaks the model', () => {
      // Hand coordinates are expressed relative to the torso, so losing pose does not degrade
      // the hand block — it zeroes it. Invisible on screen, fatal to the prediction.
      const noPose = parityFrames().map(({ pose: _pose, ...frame }) => frame);
      const profile = profileSignature(vocabularySignature(noPose));

      expect(profile.torso.emptyFrames).toBe(1);
      expect(profile.rightHand.emptyFrames).toBe(1);
    });

    it.each(['rightHand', 'leftHand', 'torso', 'face'] as const)(
      'averages the magnitude of the %s over the frames that have it',
      (part) => {
        const frameLength = VOCABULARY_SIGNATURE_LENGTH / VOCABULARY_FRAMES;
        const [from, to] = BLOCKS[part](frameLength) as [number, number];
        const signature = new Float32Array(VOCABULARY_SIGNATURE_LENGTH);
        signature.fill(1, from, to);
        signature.fill(-3, frameLength + from, frameLength + to);

        const block = profileSignature(signature)[part];

        expect(block.emptyFrames).toBeCloseTo(14 / VOCABULARY_FRAMES, 6);
        expect(block.meanMagnitude).toBeCloseTo(2, 6);
      },
    );

    it('reports a block that is never filled as empty with no magnitude', () => {
      const block = profileSignature(new Float32Array(VOCABULARY_SIGNATURE_LENGTH)).face;

      expect(block).toEqual({ emptyFrames: 1, meanMagnitude: 0 });
    });
  });
});
