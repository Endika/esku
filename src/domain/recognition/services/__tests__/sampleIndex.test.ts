import { describe, expect, it } from 'vitest';
import { sampleIndex } from '../sampleIndex';

describe('sampleIndex', () => {
  it('takes the only frame for every slot of a one-frame window', () => {
    expect([0, 3, 7].map((slot) => sampleIndex(slot, 8, 1))).toEqual([0, 0, 0]);
  });

  it('spreads slots evenly, from the first frame to the last', () => {
    expect([0, 1, 2, 3, 4].map((slot) => sampleIndex(slot, 5, 9))).toEqual([0, 2, 4, 6, 8]);
    expect([0, 1, 2, 3].map((slot) => sampleIndex(slot, 4, 3))).toEqual([0, 1, 1, 2]);
  });
});
