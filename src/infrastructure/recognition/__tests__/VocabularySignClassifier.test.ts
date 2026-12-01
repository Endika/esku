import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { VOCABULARY_SIGNATURE_LENGTH } from '@domain/recognition/services/vocabularySignature';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFrame, buildHand } from '@/test/handFixtures';
import { ModelFileError } from '../modelFiles';
import { AbstentionUndeclaredError, VocabularySignClassifier } from '../VocabularySignClassifier';

const ROOT = join(import.meta.dirname, '..', '..', '..', '..');
const MODELS = join(ROOT, 'public', 'models');

/** PyTorch's own input and output for this exact model, written by `tools/train/train.py`. */
const parity = JSON.parse(
  readFileSync(join(ROOT, 'src', 'test', 'fixtures', 'model-parity.json'), 'utf-8'),
) as { input: number[]; logits: number[] };

const originalFetch = globalThis.fetch;

/** `forward` is private; the parity check has to reach it to compare raw logits. */
type Internals = {
  forward(signature: Float32Array, model: unknown): Float32Array;
  model: unknown;
};

function logitsFor(engine: VocabularySignClassifier, input: number[]): Float32Array {
  const internals = engine as unknown as Internals;
  return internals.forward(Float32Array.from(input), internals.model);
}

/** Serves the real shipped model files off disk — no stand-in weights, no stubbed maths. */
function serveModelFromDisk(): void {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const name = String(input).split('/').pop()!;
    const bytes = readFileSync(join(MODELS, name));
    return {
      ok: true,
      status: 200,
      json: async () => JSON.parse(bytes.toString('utf-8')),
      arrayBuffer: async () =>
        bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    } as Response;
  }) as typeof fetch;
}

function classifier(): VocabularySignClassifier {
  return new VocabularySignClassifier('/models/lse-vocabulary.json', '/models/lse-vocabulary.bin');
}

describe('VocabularySignClassifier', () => {
  beforeEach(serveModelFromDisk);
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('is not ready before the weights are loaded', () => {
    expect(classifier().isReady()).toBe(false);
  });

  it('stays silent before loading rather than throwing', async () => {
    const engine = classifier();
    const frames = [buildFrame(0, buildHand({ curls: [0.9, 0, 0.9, 0.9, 0.9] }))];
    expect(await engine.classify(frames)).toEqual([]);
  });

  it('loads the shipped weights', async () => {
    const engine = classifier();
    await engine.load();
    expect(engine.isReady()).toBe(true);
    expect(engine.accuracy?.top1).toBeGreaterThan(0.5);
  });

  it('reproduces PyTorch logits for the same input', async () => {
    // The load-bearing test. A hand-written GRU that is subtly wrong — reset gate applied to
    // the wrong term, gates read in the wrong order, a transposed weight — still runs and
    // still returns plausible numbers. Only this catches that.
    const engine = classifier();
    await engine.load();

    const logits = logitsFor(engine, parity.input);

    expect(logits).toHaveLength(parity.logits.length);
    for (let i = 0; i < parity.logits.length; i += 1) {
      // float32 accumulation ordering differs between numpy and JS; 1e-3 is well inside the
      // margin that would hide a structural mistake.
      expect(logits[i]).toBeCloseTo(parity.logits[i]!, 3);
    }
  });

  it('agrees with PyTorch on which concept wins', async () => {
    const engine = classifier();
    await engine.load();
    const expected = parity.logits.indexOf(Math.max(...parity.logits));

    const logits = logitsFor(engine, parity.input);
    const actual = logits.indexOf(Math.max(...logits));

    expect(actual).toBe(expected);
  });

  it('has nothing to say before it has read anything', () => {
    const engine = classifier();

    expect(engine.lastScores).toEqual([]);
    expect(engine.lastAbstained).toBe(false);
    expect(engine.lastSignatureProfile).toBeNull();
    expect(engine.accuracy).toBeNull();
  });

  it('fetches the model once however often it is asked to load', async () => {
    const engine = classifier();
    await engine.load();
    const fetch = vi.spyOn(globalThis, 'fetch');
    await engine.load();

    expect(fetch).not.toHaveBeenCalled();
  });

  it('ignores an empty window', async () => {
    const engine = classifier();
    await engine.load();
    expect(await engine.classify([])).toEqual([]);
  });

  it('tags what it recognises as vocabulary, so it reads as a word not a letter', async () => {
    const engine = classifier();
    await engine.load();
    const frames = Array.from({ length: 12 }, (_, i) =>
      buildFrame(
        i * 33,
        buildHand({ curls: [0.5, 0.2, 0.4, 0.6, 0.3], offset: { x: i * 0.01, y: 0 } }),
      ),
    );
    for (const candidate of await engine.classify(frames)) {
      expect(candidate.source).toBe('vocabulary');
    }
    expect(engine.lastSignatureProfile).not.toBeNull();
    expect(engine.lastScores).toHaveLength(3);
  });
  describe('the abstention class', () => {
    const CONCEPTS = ['DOLOR', 'CABEZA', '__NADA__'];

    /**
     * A three-concept model whose posteriors are dictated exactly.
     *
     * Every tensor is zero except `head.3.bias`, and a GRU with zero weights pools to zeros, so
     * the logits *are* that bias: pass `Math.log(p)` and the softmax comes back as `p`. Real
     * arithmetic end to end with a chosen output — nothing about `forward` is stubbed out.
     */
    function serveModel(
      probabilities: readonly number[],
      abstentionConcept: string | null,
      concepts: readonly string[] = CONCEPTS,
    ): void {
      const hidden = 1;
      const frames = 16;
      const gates = 3 * hidden;
      const width = VOCABULARY_SIGNATURE_LENGTH / frames;
      const shapes: Record<string, number[]> = {
        'norm.weight': [width],
        'norm.bias': [width],
      };
      for (const layer of [0, 1]) {
        const inputs = layer === 0 ? width : 2 * hidden;
        for (const suffix of ['', '_reverse']) {
          shapes[`gru.weight_ih_l${layer}${suffix}`] = [gates, inputs];
          shapes[`gru.weight_hh_l${layer}${suffix}`] = [gates, hidden];
          shapes[`gru.bias_ih_l${layer}${suffix}`] = [gates];
          shapes[`gru.bias_hh_l${layer}${suffix}`] = [gates];
        }
      }
      shapes['head.0.weight'] = [2 * hidden, 2 * hidden];
      shapes['head.0.bias'] = [2 * hidden];
      shapes['head.3.weight'] = [concepts.length, 2 * hidden];
      shapes['head.3.bias'] = [concepts.length];

      const order = Object.keys(shapes);
      const total = order.reduce(
        (sum, name) => sum + (shapes[name] ?? []).reduce((a, b) => a * b, 1),
        0,
      );
      const blob = new Float32Array(total);
      blob.set(
        probabilities.map((p) => Math.log(p)),
        total - concepts.length,
      );

      const manifest = {
        concepts,
        abstentionConcept,
        signatureLength: VOCABULARY_SIGNATURE_LENGTH,
        frames,
        hidden,
        layers: 2,
        order,
        shapes,
        testTop1: 0.7,
        testTop3: 0.86,
      };

      globalThis.fetch = (async (input: RequestInfo | URL) =>
        String(input).endsWith('.json')
          ? ({ ok: true, status: 200, json: async () => manifest } as Response)
          : ({
              ok: true,
              status: 200,
              arrayBuffer: async () => blob.buffer,
            } as Response)) as typeof fetch;
    }

    const oneWindow = () => [buildFrame(0, buildHand({ curls: [0.5, 0.2, 0.4, 0.6, 0.3] }))];

    it('says nothing at all when the model says nobody is signing', async () => {
      serveModel([0.03, 0.02, 0.95], '__NADA__');
      const engine = classifier();
      await engine.load();

      expect(await engine.classify(oneWindow())).toEqual([]);
      expect(engine.lastAbstained).toBe(true);
    });

    it('still says nothing when the runner-up would have cleared its floor', async () => {
      // Abstention, not filtering. Measured on held-out signers the two policies scored
      // identically — 38.1% recall, 10.9% of pause windows written — because under an
      // abstention no real concept ever cleared the floor. Identical is not interchangeable:
      // if the model answers "nobody is signing" at 0.52, writing the 0.46 runner-up
      // contradicts the answer it just gave.
      serveModel([0.46, 0.02, 0.52], '__NADA__');
      const engine = classifier();
      await engine.load();

      expect(await engine.classify(oneWindow())).toEqual([]);
    });

    it('never offers the abstention as a word, even ranked under a real sign', async () => {
      serveModel([0.5, 0.01, 0.49], '__NADA__');
      const engine = classifier();
      await engine.load();

      const candidates = await engine.classify(oneWindow());
      const offered = candidates.map((candidate) => candidate.gloss.id);

      expect(offered).not.toContain('__NADA__');
      expect(offered).toEqual(['DOLOR']);
      expect(engine.lastAbstained).toBe(false);
    });

    it('keeps the abstention in the diagnostics, where it is the whole story', async () => {
      serveModel([0.03, 0.02, 0.95], '__NADA__');
      const engine = classifier();
      await engine.load();
      await engine.classify(oneWindow());

      expect(engine.lastScores[0]?.text).toBe('sin signo');
      expect(engine.lastScores[0]?.confidence).toBeCloseTo(0.95, 2);
    });

    it('refuses a model carrying a reserved concept it does not declare', async () => {
      // This is how `__nada__` reached transcripts: the class arrived with the co-articulated
      // retrain and nothing on this side knew it was not a word.
      serveModel([0.03, 0.02, 0.95], null, ['DOLOR', 'CABEZA', '__PAUSA']);

      const load = classifier().load();

      await expect(load).rejects.toBeInstanceOf(AbstentionUndeclaredError);
      await expect(load).rejects.toMatchObject({ name: 'AbstentionUndeclaredError' });
    });

    it('leaves out whatever is under its own floor', async () => {
      serveModel([0.7, 0.2, 0.1], '__NADA__');
      const engine = classifier();
      await engine.load();

      const candidates = await engine.classify(oneWindow());

      expect(candidates.map((candidate) => candidate.gloss.id)).toEqual(['DOLOR']);
    });

    it('shows the three best in the diagnostics, however many concepts there are', async () => {
      serveModel([0.4, 0.3, 0.2, 0.06, 0.04], '__NADA__', [
        'DOLOR',
        'CABEZA',
        'FIEBRE',
        'TOS',
        '__NADA__',
      ]);
      const engine = classifier();
      await engine.load();
      await engine.classify(oneWindow());

      expect(engine.lastScores.map((score) => score.text)).toEqual(['dolor', 'cabeza', 'fiebre']);
    });
  });

  describe('a damaged model', () => {
    type Manifest = { order: string[]; shapes: Record<string, number[]> };
    const shipped = (): { manifest: Manifest; weights: ArrayBuffer } => {
      const bytes = readFileSync(join(MODELS, 'lse-vocabulary.bin'));
      return {
        manifest: JSON.parse(readFileSync(join(MODELS, 'lse-vocabulary.json'), 'utf-8')),
        weights: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      };
    };

    function serve(manifest: unknown, weights: ArrayBuffer | null): void {
      globalThis.fetch = (async (input: RequestInfo | URL) => {
        if (String(input).endsWith('.json')) {
          return { ok: true, status: 200, json: async () => manifest } as Response;
        }
        return weights
          ? ({ ok: true, status: 200, arrayBuffer: async () => weights } as Response)
          : ({ ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(8) } as Response);
      }) as typeof fetch;
    }

    it('refuses a model built for another signature layout', async () => {
      const { manifest, weights } = shipped();
      serve({ ...manifest, signatureLength: 10 }, weights);

      await expect(classifier().load()).rejects.toMatchObject({
        name: 'SignatureLayoutMismatchError',
      });
    });

    it('refuses weights cut short, as a half-finished download leaves them', async () => {
      const { manifest, weights } = shipped();
      serve(manifest, weights.slice(0, weights.byteLength - 4096));

      const engine = classifier();
      await expect(engine.load()).rejects.toThrow(ModelFileError);
      expect(engine.isReady()).toBe(false);
    });

    it('refuses weights the server could not find', async () => {
      serve(shipped().manifest, null);

      await expect(classifier().load()).rejects.toThrow(/HTTP 404/);
    });

    it('refuses a manifest that lists a tensor without its shape', async () => {
      const { manifest, weights } = shipped();
      const { 'head.3.bias': _dropped, ...shapes } = manifest.shapes;
      serve({ ...manifest, shapes }, weights);

      await expect(classifier().load()).rejects.toThrow(/head\.3\.bias/);
    });

    it('refuses weights missing a tensor the network reads', async () => {
      const { manifest, weights } = shipped();
      const last = manifest.order.at(-1)!;
      const size = manifest.shapes[last]!.reduce((a, b) => a * b, 1);
      serve(
        { ...manifest, order: manifest.order.slice(0, -1) },
        weights.slice(0, weights.byteLength - size * 4),
      );

      await expect(classifier().load()).rejects.toThrow(ModelFileError);
    });
  });
});
