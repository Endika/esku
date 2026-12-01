import { describeHandShape } from '@domain/landmarks/services/handShape';
import { describe, expect, it } from 'vitest';
import { buildFrame, buildHand } from '@/test/handFixtures';
import { HandshapeAlphabetClassifier } from '../HandshapeAlphabetClassifier';
import type { HandshapeTemplate } from '../packs/lseAlphabet';

type Curls = [number, number, number, number, number];

const classifier = new HandshapeAlphabetClassifier();

async function readLetter(curls: Curls): Promise<string | null> {
  const hand = buildHand({ curls });
  const candidates = await classifier.classify([buildFrame(0, hand)]);
  return candidates[0]?.gloss.text ?? null;
}

async function readAll(curls: Curls): Promise<string[]> {
  const hand = buildHand({ curls });
  const candidates = await classifier.classify([buildFrame(0, hand)]);
  return candidates.map((candidate) => candidate.gloss.text);
}

describe('HandshapeAlphabetClassifier', () => {
  it('reads each letter from its handshape', async () => {
    const shapes: [string, Curls][] = [
      ['l', [0, 0, 0.9, 0.9, 0.9]],
      ['y', [0, 0.9, 0.9, 0.9, 0]],
      ['i', [0.9, 0.9, 0.9, 0.9, 0]],
      ['w', [0.9, 0, 0, 0, 0.9]],
      ['b', [0.9, 0, 0, 0, 0]],
      ['d', [0.4, 0, 0.85, 0.85, 0.85]],
    ];

    for (const [letter, curls] of shapes) {
      expect(await readLetter(curls), letter).toBe(letter);
    }
  });

  it('declines rather than guess when a defining feature is wrong', async () => {
    // Index out but thumb clenched into a fist: neither D (thumb against middle) nor L
    // (thumb extended). Averaging would have picked L on its three matching curled fingers.
    expect(await readAll([0.9, 0, 0.9, 0.9, 0.9])).toEqual([]);
  });

  it('declines on a plain fist, where A, E and S are genuinely ambiguous', async () => {
    expect(await readAll([0.9, 0.95, 0.95, 0.95, 0.95])).toEqual([]);
  });

  describe('lastScores', () => {
    // The engine's own floor is invisible from outside: a shape that scored 0.71 everywhere
    // and a frame with no hand both come back as an empty array, and they need opposite
    // fixes — a looser table against a stricter one. This is the same window into a floor
    // that the vocabulary engine already offers, and measuring the alphabet against a real
    // fingerspelling corpus needs it to tell "the table is wrong" from "the table is strict".

    it('sees the scores the confidence floor threw away', async () => {
      const fist = buildHand({ curls: [0.9, 0.95, 0.95, 0.95, 0.95] });
      expect(await classifier.classify([buildFrame(0, fist)])).toEqual([]);

      expect(classifier.lastScores.length).toBeGreaterThan(0);
      expect(classifier.lastScores[0]!.confidence).toBeLessThan(0.72);
    });

    it('orders them best first, so the top one is the score that missed the floor', async () => {
      const fist = buildHand({ curls: [0.9, 0.95, 0.95, 0.95, 0.95] });
      await classifier.classify([buildFrame(0, fist)]);

      const scores = classifier.lastScores.map((raw) => raw.confidence);
      expect(scores).toEqual([...scores].sort((a, b) => b - a));
    });

    it('starts empty', () => {
      expect(new HandshapeAlphabetClassifier().lastScores).toEqual([]);
    });

    it('empties rather than going stale when no hand is visible', async () => {
      const hand = buildHand({ curls: [0, 0, 0.9, 0.9, 0.9] });
      await classifier.classify([buildFrame(0, hand)]);
      await classifier.classify([buildFrame(0, null)]);

      // Leaving the previous frame's scores in place would count a hand that was not there.
      expect(classifier.lastScores).toEqual([]);
    });
  });

  it('returns nothing when no hand is visible', async () => {
    expect(await classifier.classify([buildFrame(0, null)])).toEqual([]);
  });

  it('returns nothing for an empty window', async () => {
    expect(await classifier.classify([])).toEqual([]);
  });

  it('reads the same letter from a left hand', async () => {
    // The features are mirror-invariant, so handedness must not change the answer.
    const left = buildHand({ curls: [0, 0.9, 0.9, 0.9, 0], handedness: 'left' });
    const candidates = await classifier.classify([buildFrame(0, left)]);
    expect(candidates[0]?.gloss.text).toBe('y');
  });

  it('is unaffected by where the hand sits in frame', async () => {
    const moved = buildHand({ curls: [0, 0, 0.9, 0.9, 0.9], offset: { x: 0.2, y: -0.3 } });
    const candidates = await classifier.classify([buildFrame(0, moved)]);
    expect(candidates[0]?.gloss.text).toBe('l');
  });

  it('is always ready, having nothing to load', () => {
    expect(classifier.isReady()).toBe(true);
  });

  it('never offers more than three candidates', async () => {
    const four = ['p', 'q', 'r', 's'].map((letter) => ({
      letter,
      curl: [null, null, null, null, 0],
    }));

    const candidates = await new HandshapeAlphabetClassifier(four).classify([
      buildFrame(0, buildHand({ curls: [0, 0, 0, 0, 0] })),
    ]);

    expect(candidates.map((c) => c.gloss.text)).toEqual(['p', 'q', 'r']);
  });

  describe('a template scores only what it constrains', () => {
    const hand = buildHand({ curls: [0.2, 0.6, 0.1, 0.8, 0.3] });
    const shape = describeHandShape(hand);
    const onlyThumb = [shape.curl[0] ?? 0, null, null, null, null];

    async function scoreOf(template: Omit<HandshapeTemplate, 'letter'>): Promise<number> {
      const engine = new HandshapeAlphabetClassifier([{ letter: 'x', ...template }]);
      await engine.classify([buildFrame(0, hand)]);
      return engine.lastScores[0]?.confidence ?? Number.NaN;
    }

    it('counts a feature that matches as a perfect one, and ignores null targets', async () => {
      expect(await scoreOf({ curl: onlyThumb })).toBeCloseTo(1, 6);
      expect(
        await scoreOf({ curl: onlyThumb, spread: [shape.spread[0] ?? 0, null, null] }),
      ).toBeCloseTo(1, 6);
    });

    it.each([
      ['a curl', { curl: [(shape.curl[0] ?? 0) + 0.225, null, null, null, null] }],
      ['a spread', { curl: onlyThumb, spread: [(shape.spread[0] ?? 0) + 0.25, null, null] }],
      ['the thumb-index gap', { curl: onlyThumb, thumbIndexGap: shape.thumbIndexGap + 0.3 }],
      [
        'the thumb across the palm',
        { curl: onlyThumb, thumbAcrossPalm: shape.thumbAcrossPalm + 0.3 },
      ],
    ])('weighs %s against its own tolerance', async (_feature, template) => {
      const expected = _feature === 'a curl' ? 0.5 : 0.75;

      expect(await scoreOf(template as Omit<HandshapeTemplate, 'letter'>)).toBeCloseTo(expected, 6);
    });

    it('scores nothing for a template that asks for nothing', async () => {
      expect(await scoreOf({ curl: [null, null, null, null, null] })).toBe(0);
    });
  });

  it('tags what it reads as alphabet, so the transcript spells rather than spaces', async () => {
    const hand = buildHand({ curls: [0, 0, 0.9, 0.9, 0.9] });
    const [top] = await classifier.classify([buildFrame(0, hand)]);
    expect(top?.source).toBe('alphabet');
  });
});
