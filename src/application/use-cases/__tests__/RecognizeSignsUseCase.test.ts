import type { ILandmarkSource, LandmarkListener } from '@domain/landmarks/services/ILandmarkSource';
import type { FrameCost } from '@domain/landmarks/value-objects/FrameCost';
import type { LandmarkFrame } from '@domain/landmarks/value-objects/LandmarkFrame';
import type { ISignClassifier } from '@domain/recognition/services/ISignClassifier';
import { createGloss, type SignCandidate } from '@domain/recognition/value-objects/Gloss';
import type { SignatureProfile } from '@domain/recognition/value-objects/RecognitionDiagnostics';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFrame, buildHand } from '@/test/handFixtures';
import {
  CaptureCancelledError,
  type RecognitionUpdate,
  RecognizeSignsUseCase,
} from '../RecognizeSignsUseCase';

/** Drives frames by hand instead of waiting on a camera. */
class ScriptedSource implements ILandmarkSource {
  private listener: LandmarkListener | null = null;
  cost: FrameCost | null = null;

  frameCost(): FrameCost | null {
    return this.cost;
  }

  async start(listener: LandmarkListener): Promise<void> {
    this.listener = listener;
  }
  stop(): void {
    this.listener = null;
  }
  isRunning(): boolean {
    return this.listener !== null;
  }
  push(frame: LandmarkFrame): void {
    this.listener?.(frame);
  }
}

function profile(meanMagnitude: number): SignatureProfile {
  const block = { emptyFrames: 0, meanMagnitude };
  return { rightHand: block, leftHand: block, torso: block, face: block };
}

/**
 * The vocabulary engine, counting how often it is actually consulted.
 *
 * `confidence` is what it answers with, and `lastScores` mirrors the real engine: the raw
 * softmax survives even when the engine's own floor leaves `classify` empty.
 */
class CountingWindowClassifier implements ISignClassifier {
  readonly id = 'window';
  readonly granularity = 'window' as const;
  calls = 0;
  confidence = 0.9;
  /** Below this the real engine returns nothing at all, keeping only the raw score. */
  floor = 0.3;
  /** The model's own "nobody is signing" class winning: empty, but not a near miss. */
  abstain = false;
  lastAbstained = false;
  lastScores: readonly { text: string; confidence: number }[] = [];
  readonly lastSignatureProfile = profile(2);
  blocking = false;
  ready = true;
  private release: (() => void) | null = null;

  isReady(): boolean {
    return this.ready;
  }
  async load(): Promise<void> {}

  async classify(): Promise<readonly SignCandidate[]> {
    this.calls += 1;
    if (this.blocking) {
      await new Promise<void>((resolve) => {
        this.release = resolve;
      });
    }
    this.lastAbstained = this.abstain;
    if (this.abstain) {
      this.lastScores = [{ text: 'sin signo', confidence: this.confidence }];
      return [];
    }
    this.lastScores = [{ text: 'dolor', confidence: this.confidence }];
    if (this.confidence < this.floor) return [];
    return [{ gloss: createGloss('DOLOR'), confidence: this.confidence, source: 'vocabulary' }];
  }

  finish(): void {
    this.release?.();
    this.release = null;
  }
}

/** A vocabulary engine that throws while `broken`, the way a bad tensor or a lost GPU does. */
class BreakableWindowClassifier extends CountingWindowClassifier {
  broken = true;

  override async classify(): Promise<readonly SignCandidate[]> {
    if (this.broken) {
      this.calls += 1;
      throw new Error('tensor dolor.weight is missing');
    }
    return super.classify();
  }
}

/** A window engine that answers and nothing more, like the taught-signs engine. */
class PlainWindowClassifier implements ISignClassifier {
  readonly id = 'plain';
  readonly granularity = 'window' as const;

  constructor(
    private readonly word: string,
    private readonly confidence: number,
  ) {}

  isReady(): boolean {
    return true;
  }
  async load(): Promise<void> {}
  async classify(): Promise<readonly SignCandidate[]> {
    return [{ gloss: createGloss(this.word), confidence: this.confidence, source: 'taught' }];
  }
}

/**
 * The alphabet engine: a letter on every frame with a hand, and a record of being reset.
 *
 * Its diagnostics are decoys. They describe a window, so the panel must never read them off a
 * frame engine, whatever they say.
 */
class LetterClassifier implements ISignClassifier {
  readonly id = 'letters';
  readonly granularity = 'frame' as const;
  readonly lastScores = [{ text: 'decoy', confidence: 1 }];
  readonly lastAbstained = true;
  readonly lastSignatureProfile = profile(99);
  calls = 0;
  resets = 0;
  /** What it reads on a frame with a hand; null is the model saying "no letter here". */
  answer: string | null = 'A';
  broken = false;
  /** Holds every answer back until this settles. */
  hold: Promise<void> | null = null;

  isReady(): boolean {
    return true;
  }
  async load(): Promise<void> {}
  reset(): void {
    this.resets += 1;
  }

  async classify(window: readonly LandmarkFrame[]): Promise<readonly SignCandidate[]> {
    this.calls += 1;
    await this.hold;
    if (this.broken) throw new Error('alphabet is down');
    const frame = window.at(-1);
    if (!frame || frame.hands.length === 0 || this.answer === null) return [];
    return [{ gloss: createGloss(this.answer), confidence: 0.9, source: 'alphabet' }];
  }
}

const FRAME_MS = 33;

function movingFrames(count: number, from = 0) {
  return Array.from({ length: count }, (_, i) =>
    buildFrame((from + i) * FRAME_MS, buildHand({ offset: { x: (from + i) * 0.06, y: 0 } })),
  );
}

/**
 * One complete sign: moving, then held still long enough to read as a boundary.
 *
 * The frame count is chosen for *duration* — 40 frames at 33 ms is 1.3 s, past the
 * segmenter's `minSignMs`. Timestamps have to be real and continuous: these frames used to
 * be stamped 0 and the segmenter counted frames, so the lie was invisible. It is not any
 * more, and a collapsed timestamp span now silently means "no sign happened".
 */
function scriptedSign(moving = 40, still = 6) {
  const heldAt = (moving - 1) * 0.06;
  return [
    ...movingFrames(moving),
    ...Array.from({ length: still }, (_, i) =>
      buildFrame((moving + i) * FRAME_MS, buildHand({ offset: { x: heldAt, y: 0 } })),
    ),
  ];
}

/** A second sign, well after the first, so the segmenter reads it as its own. */
function laterSign() {
  return scriptedSign().map((frame) => ({ ...frame, timestampMs: frame.timestampMs + 5000 }));
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

const handFrame = (timestampMs: number) => buildFrame(timestampMs, buildHand());
const emptyFrame = (timestampMs: number) => buildFrame(timestampMs, null);

describe('RecognizeSignsUseCase', () => {
  let source: ScriptedSource;
  let vocabulary: CountingWindowClassifier;
  let recognize: RecognizeSignsUseCase;
  let consoleError: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    source = new ScriptedSource();
    vocabulary = new CountingWindowClassifier();
    recognize = new RecognizeSignsUseCase(source, [vocabulary]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** Starts a session and keeps the latest update, the way the panel would. */
  async function startListening() {
    const seen: RecognitionUpdate[] = [];
    await recognize.start((update) => seen.push(update));
    return { latest: () => seen.at(-1)!, all: seen };
  }

  it('does not lose a sign that finishes while the previous one is still being read', async () => {
    // A window closes on exactly one frame, and that frame arriving mid-classification used
    // to hit `if (busy) return` and be discarded outright — the whole sign lost silently.
    await recognize.start(() => {});

    vocabulary.blocking = true;
    for (const frame of scriptedSign()) source.push(frame);
    await tick();
    expect(vocabulary.calls).toBe(1);

    for (const frame of laterSign()) source.push(frame);
    vocabulary.blocking = false;
    vocabulary.finish();
    await tick();
    source.push(buildFrame(9000, buildHand()));
    await tick();

    expect(vocabulary.calls).toBe(2);
  });

  it('transcribes a recognised sign as a word, and the same word again when it is signed again', async () => {
    await recognize.start(() => {});
    for (const frame of scriptedSign()) source.push(frame);
    await tick();
    for (const frame of laterSign()) source.push(frame);
    await tick();

    expect(recognize.current.toText().toLowerCase()).toBe('dolor dolor');
  });

  it('reads the best of several window engines first, whatever order they are listed in', async () => {
    recognize = new RecognizeSignsUseCase(source, [
      new PlainWindowClassifier('OTRO', 0.5),
      vocabulary,
    ]);
    await recognize.start(() => {});
    for (const frame of scriptedSign()) source.push(frame);
    await tick();

    expect(recognize.current.toText().toLowerCase()).toBe('dolor');
  });

  describe('diagnostics', () => {
    /** Runs one complete sign and returns what the panel would be showing afterwards. */
    async function signOnce() {
      const { latest } = await startListening();
      for (const frame of scriptedSign()) source.push(frame);
      await tick();
      return latest().diagnostics;
    }

    it('counts frames and the windows thrown away, and separates a window never closing from an engine never asked', async () => {
      // The app draws a correct skeleton and writes nothing in both cases. Offline metrics
      // cannot tell them apart, which is how three previous diagnoses went wrong.
      const { latest } = await startListening();
      for (const frame of movingFrames(3)) source.push(frame);
      await tick();

      expect(latest().diagnostics).toMatchObject({
        framesSeen: 3,
        framesWithHands: 3,
        windowsClosed: 0,
        vocabularyInvocations: 0,
        segmenterActive: true,
        pendingFrames: 3,
        windowsTooShort: 0,
      });

      source.push(emptyFrame(200));
      await tick();

      expect(latest().diagnostics).toMatchObject({
        framesSeen: 4,
        framesWithHands: 3,
        windowsClosed: 0,
        windowsTooShort: 1,
        segmenterActive: false,
      });
    });

    it('reports the engine being asked, and what it answered', async () => {
      const diagnostics = await signOnce();

      expect(diagnostics.windowsClosed).toBe(1);
      expect(diagnostics.vocabularyInvocations).toBe(1);
      expect(diagnostics.lastWindowFrames).toBeGreaterThan(0);
      expect(diagnostics.wordsEmitted).toBe(1);
      expect(diagnostics.lettersEmitted).toBe(0);
      expect(diagnostics.lastVeto).toBeNull();
      expect(diagnostics.vocabularyReady).toBe(true);
      expect(diagnostics.lastRawTop).toEqual([{ text: 'dolor', confidence: 0.9 }]);
      expect(diagnostics.lastSignature).toEqual(profile(2));
      expect(diagnostics.frameCost).toBeNull();
    });

    it('does not ask an engine that is not ready, and says so', async () => {
      vocabulary.ready = false;
      const diagnostics = await signOnce();

      expect(vocabulary.calls).toBe(0);
      expect(diagnostics.vocabularyReady).toBe(false);
    });

    it('copes with a camera that cannot say what a frame costs', async () => {
      const bare: ILandmarkSource = {
        start: (listener) => source.start(listener),
        stop: () => source.stop(),
        isRunning: () => source.isRunning(),
      };
      recognize = new RecognizeSignsUseCase(bare, [vocabulary]);

      expect((await signOnce()).frameCost).toBeNull();
    });

    it('passes on what the camera says a frame costs', async () => {
      source.cost = { handsMs: 4, poseMs: 5, faceMs: 6, faceEvery: 3, samples: 30 };
      const { latest } = await startListening();
      source.push(handFrame(0));
      await tick();

      expect(latest().diagnostics.frameCost).toEqual(source.cost);
    });

    it('blames the engine floor when nothing reached it', async () => {
      vocabulary.confidence = 0.2;
      const diagnostics = await signOnce();

      expect(diagnostics.vocabularyInvocations).toBe(1);
      expect(diagnostics.wordsEmitted).toBe(0);
      expect(diagnostics.lastVeto).toBe('classifier');
      // The number the panel exists to show: without it, 0.2 and "never classified" look the
      // same from outside, and they need opposite fixes.
      expect(diagnostics.lastRawTop[0]?.confidence).toBeCloseTo(0.2);
    });

    it('writes nothing when the model abstains, and says so instead of blaming its floor', async () => {
      // The abstention is an answer, not a near miss, and the shipped model has had one all
      // along: 131 of 1,477 words on held-out signers came out as the literal `__nada__`.
      // Blaming `classifier` here would send anyone reading the panel after a threshold that
      // was never involved.
      vocabulary.abstain = true;
      const diagnostics = await signOnce();

      expect(diagnostics.vocabularyInvocations).toBe(1);
      expect(diagnostics.wordsEmitted).toBe(0);
      expect(diagnostics.lastVeto).toBe('abstention');
    });

    it('calls it an abstention when any window engine abstained, not only when all did', async () => {
      const abstaining = new CountingWindowClassifier();
      abstaining.abstain = true;
      vocabulary.confidence = 0.2;
      recognize = new RecognizeSignsUseCase(source, [abstaining, vocabulary]);

      expect((await signOnce()).lastVeto).toBe('abstention');
    });

    it('blames the stabiliser when the engine answered and the higher floor rejected it', async () => {
      // Two floors, and the higher one decides: 0.30 in the engine, 0.45 here. A sign landing
      // between them is recognised and then silently dropped.
      vocabulary.confidence = 0.35;
      const diagnostics = await signOnce();

      expect(diagnostics.wordsEmitted).toBe(0);
      expect(diagnostics.lastVeto).toBe('stabilizer');
      expect(diagnostics.lastRawTop[0]?.confidence).toBeCloseTo(0.35);
    });

    // The two below pin the window floor at 0.45. It came down from 0.60 once the model's own
    // abstention stopped being written as a word: over half the words this app wrote into
    // pauses were the `__NADA__` class itself, so honouring it took pause babble from 30.0%
    // to 13.3% and paid for a lower gate. 0.45 buys 37.3% → 44.2% of signs written correctly
    // on continuous signing, all four seeds gaining, at 19.9% babble. Pinned because nothing
    // else in the suite would notice it drifting, in either direction.
    it('drops a sign just under the window floor', async () => {
      vocabulary.confidence = 0.44;
      const diagnostics = await signOnce();

      expect(diagnostics.wordsEmitted).toBe(0);
      expect(diagnostics.lastVeto).toBe('stabilizer');
    });

    it('writes a sign that lands exactly on it', async () => {
      vocabulary.confidence = 0.45;
      const diagnostics = await signOnce();

      expect(diagnostics.wordsEmitted).toBe(1);
      expect(diagnostics.lastVeto).toBeNull();
    });

    it('starts a new session from zero rather than carrying the last one over', async () => {
      await signOnce();
      for (const frame of movingFrames(3, 300)) source.push(frame);
      source.push(emptyFrame(12_000));
      recognize.stop();

      const { latest } = await startListening();
      source.push(handFrame(0));
      await tick();

      expect(latest().diagnostics).toMatchObject({
        framesSeen: 1,
        framesWithHands: 1,
        windowsClosed: 0,
        windowsTooShort: 0,
        lastWindowFrames: 0,
        vocabularyInvocations: 0,
        lastRawTop: [],
        lastVeto: null,
        wordsEmitted: 0,
        lettersEmitted: 0,
        lastSignature: null,
        framesFailed: 0,
        lastFailure: null,
      });
    });
  });

  describe('when an engine throws', () => {
    let breakable: BreakableWindowClassifier;
    let updates: RecognitionUpdate[];

    beforeEach(async () => {
      breakable = new BreakableWindowClassifier();
      recognize = new RecognizeSignsUseCase(source, [breakable]);
      updates = [];
      await recognize.start((update) => updates.push(update));
      for (const frame of scriptedSign()) source.push(frame);
      await tick();
    });

    it('says so to the listener, and to the console, instead of going quiet', () => {
      const last = updates.at(-1)!;

      expect(last.failing).toBe(true);
      expect(last.candidates).toEqual([]);
      expect(last.diagnostics.framesFailed).toBe(1);
      expect(last.diagnostics.lastFailure).toMatch(/dolor.weight/);
      expect(consoleError).toHaveBeenCalledOnce();
    });

    it('keeps reading, and clears the failure once a sign goes through', async () => {
      breakable.broken = false;
      for (const frame of laterSign()) source.push(frame);
      await tick();

      const last = updates.at(-1)!;
      expect(last.failing).toBe(false);
      expect(last.diagnostics.lastFailure).toBeNull();
      expect(last.diagnostics.framesFailed).toBe(1);
      expect(recognize.current.toText().toLowerCase()).toContain('dolor');
    });
  });

  describe('capturing a sign to teach', () => {
    it('rejects the pending capture when it is cancelled, so the caller is not left waiting', async () => {
      await recognize.start(() => {});
      const capture = recognize.captureWindow();
      expect(recognize.isCapturing).toBe(true);

      recognize.cancelCapture();

      await expect(capture).rejects.toBeInstanceOf(CaptureCancelledError);
      await expect(capture).rejects.toMatchObject({ name: 'CaptureCancelledError' });
      expect(recognize.isCapturing).toBe(false);
    });

    it('rejects the pending capture when the camera stops', async () => {
      await recognize.start(() => {});
      const capture = recognize.captureWindow();

      recognize.stop();

      await expect(capture).rejects.toBeInstanceOf(CaptureCancelledError);
    });

    it('rejects the capture it replaces, so only one is ever waiting', async () => {
      await recognize.start(() => {});
      const first = recognize.captureWindow();
      recognize.captureWindow();

      await expect(first).rejects.toBeInstanceOf(CaptureCancelledError);
    });

    it('hands over the next completed sign and transcribes nothing meanwhile', async () => {
      const { all } = await startListening();
      const capture = recognize.captureWindow();

      for (const frame of scriptedSign()) source.push(frame);

      expect((await capture).length).toBeGreaterThan(0);
      expect(vocabulary.calls).toBe(0);
      expect(recognize.current.toText()).toBe('');
      expect(all.every((update) => update.candidates.length === 0)).toBe(true);
    });
  });

  it('drops the queued sign on stop, so it cannot surface in the next session', async () => {
    await recognize.start(() => {});
    vocabulary.blocking = true;
    for (const frame of scriptedSign()) source.push(frame);
    await tick();
    for (const frame of laterSign()) source.push(frame);

    recognize.stop();
    vocabulary.blocking = false;
    vocabulary.finish();
    await recognize.start(() => {});
    source.push(buildFrame(9000, buildHand()));
    await tick();

    expect(vocabulary.calls).toBe(1);
  });

  describe('editing the transcript', () => {
    it.each(['undo', 'clear'] as const)(
      'tells the listener at once after %s, with nothing on camera',
      async (edit) => {
        const { latest } = await startListening();
        for (const frame of scriptedSign()) source.push(frame);
        await tick();

        recognize[edit]();

        expect(latest().transcript.toText()).toBe('');
        expect(latest().candidates).toEqual([]);
        expect(latest().frame).toEqual({ timestampMs: 0, hands: [] });
      },
    );

    it('does not need anyone listening', () => {
      expect(() => recognize.clear()).not.toThrow();
    });
  });

  describe('spelling', () => {
    let letters: LetterClassifier;
    let clock: number;

    const nextMs = () => {
      clock += 33;
      return clock;
    };
    const hold = async () => {
      source.push(handFrame(nextMs()));
      await tick();
    };

    beforeEach(() => {
      clock = 0;
      letters = new LetterClassifier();
      recognize = new RecognizeSignsUseCase(source, [letters, vocabulary]);
    });

    it('writes no letters while reading words, and never asks the alphabet', async () => {
      const { latest } = await startListening();
      for (const frame of scriptedSign()) source.push(frame);
      await tick();

      expect(letters.calls).toBe(0);
      expect(recognize.current.toText()).toBe('Dolor');
      expect(latest().diagnostics).toMatchObject({ wordsEmitted: 1, lettersEmitted: 0 });
    });

    it('takes the diagnostics from the window engines alone, whatever else is listed', async () => {
      recognize = new RecognizeSignsUseCase(source, [
        letters,
        new PlainWindowClassifier('OTRO', 0.5),
        vocabulary,
      ]);
      const { latest } = await startListening();
      for (const frame of scriptedSign()) source.push(frame);
      await tick();

      expect(latest().diagnostics).toMatchObject({
        vocabularyReady: true,
        lastRawTop: [{ text: 'dolor', confidence: 0.9 }],
        lastSignature: profile(2),
      });
    });

    it('copes with window engines that keep no diagnostics', async () => {
      recognize = new RecognizeSignsUseCase(source, [new PlainWindowClassifier('OTRO', 0.9)]);
      const { latest } = await startListening();
      for (const frame of scriptedSign()) source.push(frame);
      await tick();

      expect(recognize.current.toText()).toBe('Otro');
      expect(latest().diagnostics).toMatchObject({
        lastRawTop: [],
        lastSignature: null,
        framesFailed: 0,
      });
    });

    it('does not read a frame engine as the vocabulary being ready or abstaining', async () => {
      recognize = new RecognizeSignsUseCase(source, [letters]);
      const { latest } = await startListening();
      for (const frame of scriptedSign()) source.push(frame);
      await tick();

      expect(latest().diagnostics.vocabularyReady).toBe(false);

      recognize = new RecognizeSignsUseCase(source, [letters, vocabulary]);
      vocabulary.confidence = 0.2;
      const second = await startListening();
      for (const frame of laterSign()) source.push(frame);
      await tick();

      expect(second.latest().diagnostics.lastVeto).toBe('classifier');
    });

    it('writes letters and no words while spelling', async () => {
      const { latest } = await startListening();
      recognize.setSpelling(true);
      expect(recognize.isSpelling).toBe(true);
      for (const frame of scriptedSign()) {
        source.push(frame);
        await tick();
      }

      expect(vocabulary.calls).toBe(0);
      expect(recognize.current.toText()).toBe('A');
      expect(latest().diagnostics).toMatchObject({ lettersEmitted: 1, wordsEmitted: 0 });
    });

    it('starts the alphabet afresh each time spelling is switched on, and only then', async () => {
      recognize.setSpelling(true);
      recognize.setSpelling(true);
      recognize.setSpelling(false);
      recognize.setSpelling(true);

      expect(letters.resets).toBe(3);
    });

    it.each([
      ['spelling starts', () => recognize.setSpelling(true)],
      ['the camera stops', () => recognize.stop()],
    ])('drops a sign half-read by the vocabulary when %s', async (_event, interrupt) => {
      await recognize.start(() => {});
      const [moving, still] = [scriptedSign().slice(0, 40), scriptedSign().slice(40)];
      for (const frame of moving) source.push(frame);
      interrupt();
      recognize.setSpelling(false);
      await recognize.start(() => {});
      for (const frame of still) source.push(frame);
      await tick();

      expect(vocabulary.calls).toBe(0);
    });

    describe('a letter that is held', () => {
      beforeEach(async () => {
        await recognize.start(() => {});
        recognize.setSpelling(true);
      });

      it('is written once however long it is held', async () => {
        await hold();
        await hold();
        await hold();

        expect(recognize.current.toText()).toBe('A');
      });

      it('is written again once the model says there is no letter between', async () => {
        await hold();
        letters.answer = null;
        await hold();
        letters.answer = 'A';
        await hold();

        expect(recognize.current.toText()).toBe('Aa');
      });

      it('is written again once the hand has left, even if the engine was busy when it did', async () => {
        await hold();
        let release = () => {};
        letters.hold = new Promise<void>((resolve) => {
          release = resolve;
        });
        source.push(handFrame(nextMs()));
        source.push(emptyFrame(nextMs()));
        letters.hold = null;
        release();
        await tick();

        expect(recognize.current.toText()).toBe('Aa');
      });

      it.each(['undo', 'clear'] as const)('is written again after %s', async (edit) => {
        await hold();
        recognize[edit]();
        await hold();

        expect(recognize.current.toText()).toBe('A');
      });

      it('is written again after the camera is stopped and started', async () => {
        await hold();
        recognize.stop();
        expect(source.isRunning()).toBe(false);
        await recognize.start(() => {});
        await hold();

        expect(recognize.current.toText()).toBe('Aa');
      });

      it('is written again after spelling is switched off and on', async () => {
        await hold();
        recognize.setSpelling(false);
        recognize.setSpelling(true);
        await hold();

        expect(recognize.current.toText()).toBe('Aa');
      });
    });

    it('logs a run of failing frames once, counts every one, and recovers', async () => {
      const { latest } = await startListening();
      recognize.setSpelling(true);
      letters.broken = true;
      await hold();
      await hold();
      await hold();

      expect(consoleError).toHaveBeenCalledOnce();
      expect(latest().diagnostics).toMatchObject({
        framesFailed: 3,
        lastFailure: 'alphabet is down',
      });
      expect(latest().failing).toBe(true);

      letters.broken = false;
      await hold();

      expect(latest().failing).toBe(false);
    });
  });
});
