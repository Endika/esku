import { describe, expect, it } from 'vitest';
import { CandidateStabilizer } from '../../../../src/domain/recognition/services/CandidateStabilizer';
import {
  createGloss,
  type SignCandidate,
} from '../../../../src/domain/recognition/value-objects/Gloss';

function candidate(label: string, confidence: number): SignCandidate {
  return { gloss: createGloss(label), confidence, source: 'vocabulary' };
}

describe('CandidateStabilizer', () => {
  it('never emits a candidate below the confidence floor', () => {
    const stabilizer = new CandidateStabilizer(2, 0.6);
    expect(stabilizer.accept(candidate('DOLOR', 0.5))).toBeNull();
    expect(stabilizer.accept(candidate('DOLOR', 0.5))).toBeNull();
    expect(stabilizer.accept(candidate('DOLOR', 0.5))).toBeNull();
  });

  it('accepts a candidate sitting exactly on the confidence floor', () => {
    const stabilizer = new CandidateStabilizer(1, 0.6);
    expect(stabilizer.accept(candidate('DOLOR', 0.6))).not.toBeNull();
  });

  it('resets the streak when the prediction flickers to another sign', () => {
    const stabilizer = new CandidateStabilizer(3, 0.6);
    stabilizer.accept(candidate('DOLOR', 0.9));
    stabilizer.accept(candidate('DOLOR', 0.9));
    stabilizer.accept(candidate('FIEBRE2', 0.9));
    expect(stabilizer.accept(candidate('DOLOR', 0.9))).toBeNull();
  });

  it('does not repeat a held sign every frame', () => {
    const stabilizer = new CandidateStabilizer(2, 0.6);
    stabilizer.accept(candidate('DOLOR', 0.9));
    expect(stabilizer.accept(candidate('DOLOR', 0.9))).not.toBeNull();
    expect(stabilizer.accept(candidate('DOLOR', 0.9))).toBeNull();
    expect(stabilizer.accept(candidate('DOLOR', 0.9))).toBeNull();
  });

  it('allows the same sign again after a release', () => {
    const stabilizer = new CandidateStabilizer(2, 0.6);
    stabilizer.accept(candidate('DOLOR', 0.9));
    stabilizer.accept(candidate('DOLOR', 0.9));
    stabilizer.release();
    stabilizer.accept(candidate('DOLOR', 0.9));
    expect(stabilizer.accept(candidate('DOLOR', 0.9))).not.toBeNull();
  });
});
