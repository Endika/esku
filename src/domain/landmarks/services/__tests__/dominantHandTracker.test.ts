import { describe, expect, it } from 'vitest';
import { buildFrame, buildHand } from '@/test/handFixtures';
import type { HandLandmarks } from '../../value-objects/Landmark';
import { DominantHandTracker } from '../dominantHandTracker';

/**
 * Which hand is the signing one, when two are visible.
 *
 * `dominantHand` answers with the larger bounding box, and on this corpus that is nearly a
 * coin toss: audited against LSE-FS-UVigo's own `handness` labels it takes the wrong hand in
 * 23.7% of two-hand frames. The cost is far worse than it sounds because the alphabet engine
 * carries hidden state — a wrong hand does not lose one frame, it poisons the GRU's state and
 * the frames after it. Swapping this rule alone cut character error 46% relative.
 *
 * Motion is the signal, accumulated rather than instantaneous, and deliberately not "prefer
 * the right hand": this corpus is 199/200 right-dominant so that prior would score 99% here
 * and fail every left-handed signer — the exact bug this repository already shipped once.
 */

const CLOSED = [0.9, 0.9, 0.9, 0.9, 0.9] as const;
const OPEN = [0, 0, 0, 0, 0] as const;

/** The wider hand, for when the area rule and the motion rule disagree. */
function still(x = 0.4) {
  return buildHand({ curls: OPEN, offset: { x, y: 0.2 }, handedness: 'right' });
}

function mover(step: number, axis: 'x' | 'y' = 'x', side: 'left' | 'right' = 'left') {
  return buildHand({
    curls: CLOSED,
    offset: { x: axis === 'x' ? step * 0.05 : 0, y: axis === 'y' ? step * 0.05 : 0 },
    handedness: side,
  });
}

function feed(
  tracker: DominantHandTracker,
  steps: number,
  frame: (step: number) => HandLandmarks[],
) {
  let picked: HandLandmarks | null = null;
  for (let step = 0; step < steps; step += 1) {
    picked = tracker.pick({ timestampMs: step * 40, hands: frame(step) });
  }
  return picked;
}

describe('DominantHandTracker', () => {
  it('takes the only hand there is, whichever it is', () => {
    const left = mover(0);

    expect(new DominantHandTracker().pick(buildFrame(0, left))).toBe(left);
  });

  it('answers nothing when no hand is visible', () => {
    expect(new DominantHandTracker().pick(buildFrame(0, null))).toBeNull();
  });

  it.each([
    ['x', 'moving first'],
    ['y', 'moving first'],
    ['x', 'moving last'],
  ] as const)('picks the hand that moves along %s, not the bigger one (%s)', (axis, order) => {
    const picked = feed(new DominantHandTracker(), 6, (step) =>
      order === 'moving first' ? [mover(step, axis), still()] : [still(), mover(step, axis)],
    );

    expect(picked?.handedness).toBe('left');
  });

  it('falls back to the bigger hand while nothing has moved', () => {
    const picked = new DominantHandTracker().pick({
      timestampMs: 0,
      hands: [mover(0), still()],
    });

    expect(picked?.handedness).toBe('right');
  });

  it('keeps the first of two hands that moved equally', () => {
    const picked = feed(new DominantHandTracker(), 4, (step) => [
      mover(step, 'x', 'left'),
      mover(step, 'x', 'right'),
    ]);

    expect(picked?.handedness).toBe('left');
  });

  it('forgets, so the hand that stops moving stops being chosen', () => {
    // The decay is the point: a signer who swaps hands mid-sequence must be followed, not
    // remembered. Without it this would latch onto whichever moved first.
    const tracker = new DominantHandTracker();
    const at = (x: number, side: 'left' | 'right') =>
      buildHand({ curls: CLOSED, offset: { x, y: 0 }, handedness: side });
    feed(tracker, 6, (step) => [at(step * 0.1, 'right'), at(0.4, 'left')]);
    const picked = feed(tracker, 24, (step) => [at(0.5, 'right'), at(0.4 + step * 0.02, 'left')]);

    expect(picked?.handedness).toBe('left');
  });

  it('starts over when reset, because a new session shares no history', () => {
    const tracker = new DominantHandTracker();
    feed(tracker, 6, (step) => [mover(step), still()]);
    tracker.reset();

    // The moving hand reappears far from where it was: any remembered position would count
    // as a jump, and any remembered score would still favour it. Neither may survive.
    const picked = tracker.pick({ timestampMs: 0, hands: [mover(20), still()] });

    expect(picked?.handedness).toBe('right');
  });
});
