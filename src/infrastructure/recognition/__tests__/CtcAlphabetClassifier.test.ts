import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFrame, buildHand } from '@/test/handFixtures';
import type { AlphabetManifest } from '../CtcAlphabetClassifier';
import { AlphabetLayoutMismatchError, CtcAlphabetClassifier } from '../CtcAlphabetClassifier';

/**
 * The difference that matters against the handshape table: this engine is an automaton, not a
 * pure function of the last frame. A GRU carries hidden state, so the same hand can mean
 * different things depending on what came before — which is the whole reason it can tell a
 * held letter from a transition, and the whole reason it must be reset when the hand leaves.
 */

const HIDDEN = 4;
const INPUTS = 63;
const LETTERS = ['a', 'b', 'c'];
const CLASSES = LETTERS.length + 1;

function fill(count: number, seed: number): Float32Array {
  const out = new Float32Array(count);
  for (let i = 0; i < count; i += 1) out[i] = Math.sin((i + 1) * seed) * 0.4;
  return out;
}

const manifest: AlphabetManifest = {
  hidden: HIDDEN,
  layers: 1,
  inputs: INPUTS,
  classes: CLASSES,
  blank: 0,
  letters: LETTERS,
  order: [
    'gru.weight_ih_l0',
    'gru.weight_hh_l0',
    'gru.bias_ih_l0',
    'gru.bias_hh_l0',
    'head.weight',
    'head.bias',
  ],
  shapes: {
    'gru.weight_ih_l0': [3 * HIDDEN, INPUTS],
    'gru.weight_hh_l0': [3 * HIDDEN, HIDDEN],
    'gru.bias_ih_l0': [3 * HIDDEN],
    'gru.bias_hh_l0': [3 * HIDDEN],
    'head.weight': [CLASSES, HIDDEN],
    'head.bias': [CLASSES],
  },
};

function weights(): ArrayBuffer {
  const total = manifest.order.reduce(
    (sum, name) => sum + manifest.shapes[name]!.reduce((a, b) => a * b, 1),
    0,
  );
  return fill(total, 1.7).buffer as ArrayBuffer;
}

/**
 * A model whose posteriors are dictated: every weight is zero but the head's bias, so the
 * logits are that bias and `Math.log(p)` comes back out of the softmax as `p`. Blank first,
 * then one class per letter.
 */
function dictated(probabilities: readonly number[]): {
  manifest: AlphabetManifest;
  blob: ArrayBuffer;
} {
  const classes = probabilities.length;
  const shapes = {
    'gru.weight_ih_l0': [3, INPUTS],
    'gru.weight_hh_l0': [3, 1],
    'gru.bias_ih_l0': [3],
    'gru.bias_hh_l0': [3],
    'head.weight': [classes, 1],
    'head.bias': [classes],
  };
  const order = Object.keys(shapes);
  const total = 3 * INPUTS + 3 + 3 + 3 + classes + classes;
  const floats = new Float32Array(total);
  floats.set(
    probabilities.map((p) => Math.log(p)),
    total - classes,
  );
  const letters = ['a', 'b', 'c', 'd', 'e'].slice(0, classes - 1);
  return {
    manifest: { hidden: 1, layers: 1, inputs: INPUTS, classes, blank: 0, letters, order, shapes },
    blob: floats.buffer as ArrayBuffer,
  };
}

describe('CtcAlphabetClassifier', () => {
  let classifier: CtcAlphabetClassifier;

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  beforeEach(async () => {
    classifier = new CtcAlphabetClassifier();
    await classifier.loadFrom(manifest, weights());
  });

  const hand = () => buildFrame(0, buildHand({ curls: [0, 0, 0.9, 0.9, 0.9] }));

  it('is not ready until its weights are loaded', () => {
    expect(new CtcAlphabetClassifier().isReady()).toBe(false);
    expect(classifier.isReady()).toBe(true);
  });

  it('answers nothing when there is no hand, and does not advance state', async () => {
    // A frame with no hand is not a shape to classify. Feeding zeros through the GRU instead
    // would move the state on nothing, which is how a pause would come to mean something.
    expect(await classifier.classify([buildFrame(0, null)])).toEqual([]);
    expect(classifier.lastScores).toEqual([]);
  });

  it('carries state between frames, so the same hand twice answers differently', async () => {
    const first = await classifier.classify([hand()]);
    const second = await classifier.classify([hand()]);

    expect(first[0]?.confidence).not.toBeCloseTo(second[0]?.confidence ?? -1, 12);
  });

  it('returns to the start when reset, which a new session and a lost hand both need', async () => {
    const first = await classifier.classify([hand()]);
    await classifier.classify([hand()]);
    classifier.reset();
    const afterReset = await classifier.classify([hand()]);

    expect(afterReset[0]?.gloss.text).toBe(first[0]?.gloss.text);
    expect(afterReset[0]?.confidence).toBeCloseTo(first[0]?.confidence ?? -1, 12);
  });

  it('exposes every class through lastScores, blank included', async () => {
    // The window into the floor that the table engine only grew once someone tried to measure
    // it. Blank is in here on purpose: "the model abstained" and "the model was unsure" are
    // different diagnoses.
    await classifier.classify([hand()]);

    expect(classifier.lastScores).toHaveLength(CLASSES);
    expect(classifier.lastScores.map((s) => s.text)).toContain('blank');
  });

  it('never offers blank as a candidate, because blank is not a letter', async () => {
    await classifier.classify([hand()]);
    const candidates = await classifier.classify([hand()]);

    expect(candidates.map((c) => c.gloss.text)).not.toContain('blank');
  });

  it('reads probabilities that sum to one across the classes', async () => {
    await classifier.classify([hand()]);
    const total = classifier.lastScores.reduce((sum, s) => sum + s.confidence, 0);

    expect(total).toBeCloseTo(1, 6);
  });

  it('has nothing to say before it is loaded, and can still be reset', async () => {
    const fresh = new CtcAlphabetClassifier();

    expect(fresh.lastScores).toEqual([]);
    expect(() => fresh.reset()).not.toThrow();
    expect(await fresh.classify([hand()])).toEqual([]);
  });

  it('forgets what it last saw when reset', async () => {
    await classifier.classify([hand()]);
    classifier.reset();

    expect(classifier.lastScores).toEqual([]);
  });

  it('forgets which hand was signing when reset', async () => {
    const left = buildHand({ curls: [0.9, 0.9, 0, 0, 0], handedness: 'left' });
    const right = buildHand({ curls: [0, 0, 0.9, 0.9, 0.9], handedness: 'right' });
    const moved = buildHand({
      curls: [0.9, 0.9, 0, 0, 0],
      handedness: 'left',
      offset: { x: 0.1, y: 0 },
    });
    const both = (secondHand: typeof left) => ({ timestampMs: 0, hands: [right, secondHand] });

    await classifier.classify([both(left)]);
    await classifier.classify([both(moved)]);
    classifier.reset();
    await classifier.classify([both(moved)]);

    const alone = new CtcAlphabetClassifier();
    await alone.loadFrom(manifest, weights());
    await alone.classify([buildFrame(0, right)]);
    expect(classifier.lastScores).toEqual(alone.lastScores);
  });

  it('loads from the shipped locations, once', async () => {
    const asked: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      asked.push(url);
      return {
        ok: true,
        json: async () => manifest,
        arrayBuffer: async () => weights(),
      };
    });
    const fresh = new CtcAlphabetClassifier();

    await fresh.load();
    await fresh.load();

    expect(asked.sort()).toEqual(['models/lse-alphabet.bin', 'models/lse-alphabet.json']);
    expect(fresh.isReady()).toBe(true);
  });

  it('refuses a model built for another frame layout', async () => {
    const fresh = new CtcAlphabetClassifier();
    const load = fresh.loadFrom({ ...manifest, inputs: INPUTS + 3 }, weights());

    await expect(load).rejects.toBeInstanceOf(AlphabetLayoutMismatchError);
    await expect(load).rejects.toMatchObject({ name: 'AlphabetLayoutMismatchError' });
  });

  describe('what it offers', () => {
    async function read(probabilities: readonly number[], letters?: string[]) {
      const { manifest: dictatedManifest, blob } = dictated(probabilities);
      const fresh = new CtcAlphabetClassifier();
      await fresh.loadFrom(letters ? { ...dictatedManifest, letters } : dictatedManifest, blob);
      return fresh.classify([hand()]);
    }

    it('offers the three most likely letters, best first, as alphabet glosses', async () => {
      // Blank is third here: it is not offered, and it does not use up a place either.
      const candidates = await read([0.15, 0.4, 0.2, 0.1, 0.09, 0.06]);

      expect(candidates.map((c) => c.gloss)).toEqual([
        { id: 'a', conceptId: 'a', text: 'a' },
        { id: 'b', conceptId: 'b', text: 'b' },
        { id: 'c', conceptId: 'c', text: 'c' },
      ]);
      expect(candidates.map((c) => c.source)).toEqual(['alphabet', 'alphabet', 'alphabet']);
      expect(candidates[0]?.confidence).toBeCloseTo(0.4, 5);
    });

    it('labels a class the manifest does not name with a question mark', async () => {
      const candidates = await read([0.1, 0.6, 0.3], ['a']);

      expect(candidates.map((c) => c.gloss.text)).toEqual(['a', '?']);
    });

    it('offers no letter at all when blank is the likeliest, not the runner-up', async () => {
      expect(await read([0.5, 0.4, 0.05, 0.03, 0.01, 0.01])).toEqual([]);
    });
  });

  it('refuses weights shorter than the manifest describes', async () => {
    const fresh = new CtcAlphabetClassifier();
    await expect(fresh.loadFrom(manifest, weights().slice(0, 64))).rejects.toMatchObject({
      name: 'ModelFileError',
    });
    expect(fresh.isReady()).toBe(false);
  });

  it('refuses a manifest that lists a tensor without its shape', async () => {
    const { 'head.bias': _dropped, ...shapes } = manifest.shapes;
    const fresh = new CtcAlphabetClassifier();
    await expect(fresh.loadFrom({ ...manifest, shapes }, weights())).rejects.toThrow(/head\.bias/);
  });
});
