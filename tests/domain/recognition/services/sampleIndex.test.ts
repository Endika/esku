import { describe, expect, it } from 'vitest';
import { sampleIndex } from '../../../../src/domain/recognition/services/sampleIndex';

describe('sampleIndex', () => {
  it('spreads slots evenly, from the first frame to the last', () => {
    expect([0, 1, 2, 3, 4].map((slot) => sampleIndex(slot, 5, 9))).toEqual([0, 2, 4, 6, 8]);
    expect([0, 1, 2, 3].map((slot) => sampleIndex(slot, 4, 3))).toEqual([0, 1, 1, 2]);
  });
});
