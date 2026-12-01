import { createHandLandmarks, HandPoint } from '@domain/landmarks/value-objects/Landmark';
import { describe, expect, it } from 'vitest';
import { buildFrame, buildHand } from '@/test/handFixtures';
import {
  DEFAULT_SEGMENTER_OPTIONS,
  SignSegmenter,
} from '../../../../src/domain/recognition/services/SignSegmenter';

/** `buildHand`'s knuckle span, the unit every motion measurement is expressed in. */
const PALM_WIDTH = 0.2203;

/**
 * The same physical sign, sampled at a given frame rate.
 *
 * `rates` are palm widths per *second* — a property of the signer, not of the camera. The
 * frame count follows from `fps`, which is exactly the confound being tested: a 1.5 s sign
 * is 30 frames at 20 fps and 12 at 8 fps, and the segmenter must not care.
 */
function signAt(fps: number, durationMs: number, rates: readonly number[]) {
  const step = 1000 / fps;
  const frames = Math.round(durationMs / step);
  let x = 0;
  return Array.from({ length: frames }, (_, i) => {
    const rate = rates[Math.min(Math.floor((i / frames) * rates.length), rates.length - 1)]!;
    x += (rate * PALM_WIDTH) / fps;
    return buildFrame(i * step, buildHand({ offset: { x, y: 0 } }));
  });
}

/**
 * The scripted frames below are 33 ms apart, so these are the old frame-count settings at
 * that spacing: motion 0.08 per frame is 2.42 per second, a 6-frame floor is 198 ms, and a
 * 20-frame cap is 660 ms. Kept equivalent on purpose — the point of the conversion was to
 * change the units, not the tuning.
 */
const OPTIONS = {
  motionRate: 2.42,
  decelerationDrop: 0.45,
  decelerationHoldMs: 33,
  minSignMs: 198,
  minMs: 130,
  minFrames: 4,
  maxMs: 660,
};

/** Feeds frames and collects every window the segmenter closes. */
function run(segmenter: SignSegmenter, frames: ReturnType<typeof buildFrame>[]) {
  const closed: readonly unknown[][] = [];
  const out: (readonly unknown[])[] = [...closed];
  frames.forEach((frame) => {
    const window = segmenter.push(frame);
    if (window) out.push(window);
  });
  return out;
}

function movingFrames(count: number, startAt = 0, step = 0.05) {
  return Array.from({ length: count }, (_, i) =>
    buildFrame((startAt + i) * 33, buildHand({ offset: { x: i * step, y: 0 } })),
  );
}

function stillFrames(count: number, startAt = 0, atX = 0) {
  return Array.from({ length: count }, (_, i) =>
    buildFrame((startAt + i) * 33, buildHand({ offset: { x: atX, y: 0 } })),
  );
}

describe('SignSegmenter', () => {
  it('closes a window once movement is followed by stillness', () => {
    const segmenter = new SignSegmenter(OPTIONS);
    const frames = [...movingFrames(8), ...stillFrames(4, 8, 0.35)];
    expect(run(segmenter, frames)).toHaveLength(1);
  });

  it('separates two signs into two windows', () => {
    const segmenter = new SignSegmenter(OPTIONS);
    const frames = [
      ...movingFrames(8),
      ...stillFrames(4, 8, 0.35),
      ...movingFrames(8, 12).map((f, i) =>
        buildFrame(f.timestampMs, buildHand({ offset: { x: 0.35 + i * 0.05, y: 0 } })),
      ),
      ...stillFrames(4, 20, 0.7),
    ];
    expect(run(segmenter, frames)).toHaveLength(2);
  });

  it('ignores an empty stream', () => {
    const segmenter = new SignSegmenter(OPTIONS);
    expect(run(segmenter, [buildFrame(0, null), buildFrame(33, null)])).toHaveLength(0);
  });

  describe('frame rate', () => {
    // Why this block exists: every threshold was swept against SWL-LSE, which is 20.00 fps
    // in all 300 recordings. The live pipeline runs three MediaPipe models per frame and
    // reaches whatever the device allows. Measured in a real browser, the app saw 23 frames
    // in 16 s, discarded all six windows as too short, and never once asked the vocabulary
    // engine — while the identical build recognised "Dolor" at 68% when the same video was
    // slowed to give the pipeline the dataset's spatial sampling density.
    const SIGN_MS = 1500;
    // Brisk, then decelerating to a third of peak — a boundary any rule should believe.
    const RATES = [3, 3, 3, 3, 1];

    it('gives the same sign a window of the same duration at any frame rate', () => {
      const at = (fps: number) => {
        const segmenter = new SignSegmenter(DEFAULT_SEGMENTER_OPTIONS);
        const [window] = run(segmenter, signAt(fps, SIGN_MS, RATES));
        const frames = window as readonly { timestampMs: number }[] | undefined;
        if (!frames?.length) return 0;
        return frames.at(-1)!.timestampMs - frames[0]!.timestampMs;
      };

      // Frame counts differ by 2.5x; the wall-clock span of the window must not.
      expect(at(8)).toBeGreaterThan(0);
      expect(at(20)).toBeGreaterThan(0);
      expect(Math.abs(at(8) - at(20))).toBeLessThan(300);
    });
  });

  describe('thresholds', () => {
    // A hand whose palm is exactly 0.5 wide and whose points all travel together, sampled
    // every 250 ms, so a step of `rate / 8` is a speed of exactly `rate` palm widths per
    // second and a threshold can be hit on the nose instead of approximately.
    const STEP_MS = 250;
    const EXACT = {
      motionRate: 1,
      decelerationDrop: 0.5,
      decelerationHoldMs: 250,
      minSignMs: 1000,
      minMs: 500,
      minFrames: 3,
      maxMs: 100_000,
    };

    function rigidHand(x: number) {
      const points = Array.from({ length: 21 }, () => ({ x, y: 0, z: 0 }));
      points[HandPoint.pinkyMcp] = { x: x + 0.5, y: 0, z: 0 };
      return createHandLandmarks('right', points);
    }

    /** Frame `i` is `rates[i]` palm widths per second further along than frame `i - 1`. */
    function atRates(rates: readonly number[]) {
      let x = 0;
      return rates.map((rate, i) => {
        x += rate / 8;
        return { timestampMs: i * STEP_MS, hands: [rigidHand(x)] };
      });
    }

    /** The index of the frame whose arrival closed a window, or null if none did. */
    function closedAt(options: Partial<typeof EXACT>, rates: readonly number[]): number | null {
      const segmenter = new SignSegmenter({ ...EXACT, ...options });
      const index = atRates(rates).findIndex((frame) => segmenter.push(frame));
      return index === -1 ? null : index;
    }

    it('counts only movement strictly faster than motionRate as signing', () => {
      const exactly = new SignSegmenter(EXACT);
      for (const frame of atRates([0, 1, 1, 1])) exactly.push(frame);
      const faster = new SignSegmenter(EXACT);
      for (const frame of atRates([0, 1.125])) faster.push(frame);

      expect(exactly.isActive).toBe(false);
      expect(faster.isActive).toBe(true);
    });

    it('reads two frames with the same timestamp as no movement rather than infinite speed', () => {
      const segmenter = new SignSegmenter(EXACT);
      segmenter.push({ timestampMs: 0, hands: [rigidHand(0)] });
      segmenter.push({ timestampMs: 0, hands: [rigidHand(5)] });

      expect(segmenter.isActive).toBe(false);
    });

    it('keeps only the last minMs of an idle stretch, so the next sign is not truncated', () => {
      const segmenter = new SignSegmenter(EXACT);
      for (const frame of atRates(Array(8).fill(0))) segmenter.push(frame);

      expect(segmenter.pendingFrames).toBe(3);
    });

    it('forgets an idle stretch when the hand leaves, without calling it a discarded sign', () => {
      const segmenter = new SignSegmenter(EXACT);
      for (const frame of atRates([0, 0, 0])) segmenter.push(frame);
      segmenter.push({ timestampMs: 750, hands: [] });

      expect(segmenter.pendingFrames).toBe(0);
      expect(segmenter.discardedShortWindows).toBe(0);
    });

    it.each([
      ['not a frame sooner', { minSignMs: 1000 }, [0, 2, 2, 0.5, 0.5], 4],
      ['not when it only slows to the drop line', {}, [0, 2, 2, 2, 1, 1, 1], null],
      [
        'only once it has lasted decelerationHoldMs',
        { decelerationHoldMs: 500 },
        [0, 2, 2, 2, 0.5, 0.5],
        5,
      ],
      ['never later than maxMs, nor sooner', { maxMs: 1000 }, [0, 2, 2, 2, 2, 2], 4],
    ])('closes a window: %s', (_name, options, rates, expected) => {
      expect(closedAt(options, rates)).toBe(expected);
    });

    describe('when the hand leaves mid-sign', () => {
      const signing = atRates([0, 2, 2, 2]);

      it.each([
        ['spanning exactly minMs, with exactly minFrames', { minMs: 750, minFrames: 4 }, true],
        ['shorter than minMs', { minMs: 751, minFrames: 4 }, false],
        ['sampled less than minFrames', { minMs: 750, minFrames: 5 }, false],
      ])('keeps a window %s: %s', (_name, options, kept) => {
        const segmenter = new SignSegmenter({ ...EXACT, ...options });
        for (const frame of signing) segmenter.push(frame);
        const window = segmenter.push({ timestampMs: 1000, hands: [] });

        expect(window !== null).toBe(kept);
        expect(segmenter.discardedShortWindows).toBe(kept ? 0 : 1);
        expect(segmenter.isActive).toBe(false);
        expect(segmenter.pendingFrames).toBe(0);
      });
    });
  });
});
