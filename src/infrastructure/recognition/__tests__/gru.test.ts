import { describe, expect, it } from 'vitest';
import {
  affine,
  type GruDirection,
  gruPass,
  gruStep,
  layerNorm,
  matrix,
  meanOverTime,
  relu,
  softmax,
} from '../gru';

/**
 * The fingerspelling engine reads one live frame at a time and cannot wait for a sequence to
 * end, so it drives the GRU a step at a time and carries the hidden state itself. That only
 * stays honest if stepping and passing are the *same* arithmetic — a second GRU written
 * alongside the first would drift apart the moment either was touched, which is the porting
 * failure this repository has already made twice.
 */

const HIDDEN = 4;
const INPUTS = 3;

/** Deterministic pseudo-weights: readable, and nothing here depends on their values. */
function fill(count: number, seed: number): Float32Array {
  const out = new Float32Array(count);
  for (let i = 0; i < count; i += 1) out[i] = Math.sin((i + 1) * seed) * 0.5;
  return out;
}

const direction: GruDirection = {
  weightIh: matrix(3 * HIDDEN, INPUTS, fill(3 * HIDDEN * INPUTS, 1.1)),
  weightHh: matrix(3 * HIDDEN, HIDDEN, fill(3 * HIDDEN * HIDDEN, 2.3)),
  biasIh: fill(3 * HIDDEN, 0.7),
  biasHh: fill(3 * HIDDEN, 1.9),
};

const sequence = [fill(INPUTS, 3.1), fill(INPUTS, 4.7), fill(INPUTS, 5.3), fill(INPUTS, 6.1)];

describe('gruStep', () => {
  it('reproduces gruPass exactly when chained over the same sequence', () => {
    const passed = gruPass(sequence, direction, HIDDEN, false);

    let state = new Float32Array(HIDDEN);
    const stepped = sequence.map((frame) => {
      state = gruStep(frame, state, direction, HIDDEN);
      return state;
    });

    expect(stepped).toHaveLength(passed.length);
    stepped.forEach((out, step) => {
      out.forEach((value, i) => {
        expect(value).toBeCloseTo(passed[step]![i]!, 10);
      });
    });
  });

  it('carries state, so the same frame twice does not give the same output', () => {
    // What makes the streaming engine an automaton rather than a pure function, and the
    // reason it needs an explicit reset when the hand leaves frame.
    const first = gruStep(sequence[0]!, new Float32Array(HIDDEN), direction, HIDDEN);
    const second = gruStep(sequence[0]!, first, direction, HIDDEN);

    expect([...second]).not.toEqual([...first]);
  });

  it('starts from zero state the way gruPass does', () => {
    const [first] = gruPass([sequence[0]!], direction, HIDDEN, false);
    const stepped = gruStep(sequence[0]!, new Float32Array(HIDDEN), direction, HIDDEN);

    stepped.forEach((value, i) => {
      expect(value).toBeCloseTo(first![i]!, 10);
    });
  });
});

describe('gruPass', () => {
  it('lines the reverse outputs up with the input steps, not with the order they were computed in', () => {
    const [lastOutput] = gruPass(sequence, direction, HIDDEN, true).slice(-1);
    const fromZero = gruStep(sequence.at(-1)!, new Float32Array(HIDDEN), direction, HIDDEN);

    expect([...lastOutput!]).toEqual([...fromZero]);
  });
});

describe('the arithmetic around the GRU', () => {
  const close = (actual: Float32Array, expected: number[]) => {
    expect(actual).toHaveLength(expected.length);
    expected.forEach((value, i) => {
      expect(actual[i]).toBeCloseTo(value, 5);
    });
  };

  it('affine multiplies the rows and adds the bias', () => {
    const w = matrix(2, 3, Float32Array.from([1, 2, 3, 4, 5, 6]));
    const x = Float32Array.from([1, 0, -1]);

    close(affine(w, x), [-2, -2]);
    close(affine(w, x, Float32Array.from([10, 20])), [8, 18]);
  });

  it('layerNorm centres and scales by the population variance', () => {
    const ones = Float32Array.from([1, 1]);

    close(layerNorm(Float32Array.from([1, 3]), ones, Float32Array.from([0, 0]), 0), [-1, 1]);
    close(
      layerNorm(Float32Array.from([1, 3]), Float32Array.from([2, 3]), Float32Array.from([1, 1]), 0),
      [-1, 4],
    );
  });

  it('relu zeroes the negatives only', () => {
    close(relu(Float32Array.from([-2, 0, 3])), [0, 0, 3]);
  });

  it('meanOverTime averages each position over the steps, and an empty sequence has no width', () => {
    close(meanOverTime([Float32Array.from([1, 4]), Float32Array.from([3, 8])]), [2, 6]);
    expect(meanOverTime([])).toHaveLength(0);
  });

  it('softmax gives probabilities, and survives logits that would underflow unshifted', () => {
    close(softmax(Float32Array.from([0, 0])), [0.5, 0.5]);
    close(softmax(Float32Array.from([-1000, -1001])), [0.7310586, 0.2689414]);
    close(softmax(Float32Array.from([0, 1000])), [0, 1]);
  });
});
