import { DominantHandTracker } from '@domain/landmarks/services/dominantHandTracker';
import { normalizeHand } from '@domain/landmarks/services/normalizeHand';
import type { LandmarkFrame } from '@domain/landmarks/value-objects/LandmarkFrame';
import type { ISignClassifier } from '@domain/recognition/services/ISignClassifier';
import type { SignCandidate } from '@domain/recognition/value-objects/Gloss';
import type { RawScore } from '@domain/recognition/value-objects/RecognitionDiagnostics';
import { affine, type GruDirection, gruStep, type Matrix, matrix, softmax } from './gru';
import { MAX_CANDIDATES } from './limits';
import { fetchModel, requireTensor, sliceTensors } from './modelFiles';

/** What `lsefs_train.py --export` writes beside the weights. */
export interface AlphabetManifest {
  readonly hidden: number;
  readonly layers: number;
  readonly inputs: number;
  readonly classes: number;
  readonly blank: number;
  readonly letters: readonly string[];
  readonly order: readonly string[];
  readonly shapes: Readonly<Record<string, readonly number[]>>;
}

/**
 * Letters the reader should not trust, for either of two reasons.
 *
 * **Measured weak**, recall on LSE-FS-UVigo's held-out signers: Y 17%, J 32%, V 43%, Z 44%.
 * **Too rare to judge**, and so not vouched for: K appears 3 times in the test split, Ñ 8,
 * W 10 — those percentages would be one or two words either way.
 *
 * Both cases come from the same place, the training set: K appears 16 times in 18,887
 * characters, W 23, Ñ 28, Y 45. The rest of the alphabet runs 74-98%.
 *
 * This is a *measurement of the shipped weights*, not a property of the handshapes. Retrain
 * and re-derive it from block 7 of `tools/bench/alphabet.bench.ts` rather than copying it
 * forward — the previous weights had Q and X in this list and they are now 55% and 79%.
 */
// Stryker disable StringLiteral,ArrayDeclaration: data shown to the user, no logic reads it
export const WEAK_LETTERS = ['j', 'k', 'ñ', 'v', 'w', 'y', 'z'];
// Stryker restore StringLiteral,ArrayDeclaration

export class AlphabetLayoutMismatchError extends Error {
  constructor(declared: number, expected: number) {
    // Stryker disable next-line StringLiteral: wording
    super(`The alphabet model expects ${declared} inputs per frame, the app builds ${expected}`);
    this.name = 'AlphabetLayoutMismatchError';
  }
}

interface Network {
  readonly manifest: AlphabetManifest;
  readonly layers: readonly GruDirection[];
  readonly head: Matrix;
  readonly bias: Float32Array;
  state: Float32Array[];
}

/** 21 normalised points, and deliberately not the wrist's position: a letter is a letter anywhere. */
const FRAME_INPUTS = 63;

/**
 * Reads fingerspelled letters with a GRU trained on real continuous fingerspelling.
 *
 * Replaces a hand-written handshape table that, measured against LSE-FS-UVigo, wrote 17% of the
 * letters and spelled none of 456 words. Two things the table could not do and this can:
 *
 * - **Say "no letter here".** Trained with CTC, whose blank class is exactly that. A geometric
 *   table can only rank letters by similarity, so a hand mid-transition between two letters
 *   scores badly everywhere and is indistinguishable from a hand the table simply does not know.
 * - **Use what came before.** A GRU carries hidden state, so this is an automaton rather than a
 *   pure function of one frame — which is why `reset()` exists and why the caller must use it
 *   when a session starts or the hand leaves frame. State carried across a pause describes a
 *   past that is no longer there.
 *
 * The forward pass shares `gruStep` with the vocabulary engine rather than reimplementing it.
 */
export class CtcAlphabetClassifier implements ISignClassifier {
  // Stryker disable next-line StringLiteral: a label the interface asks for and nothing reads
  readonly id = 'lse-alphabet-ctc';
  readonly granularity = 'frame' as const;

  #network: Network | null = null;
  readonly #hand = new DominantHandTracker();
  #scores: readonly RawScore[] = [];

  constructor(
    private readonly manifestUrl = 'models/lse-alphabet.json',
    private readonly weightsUrl = 'models/lse-alphabet.bin',
  ) {}

  isReady(): boolean {
    return this.#network !== null;
  }

  async load(): Promise<void> {
    if (this.#network) return;
    const [manifest, blob] = await fetchModel<AlphabetManifest>(this.manifestUrl, this.weightsUrl);
    await this.loadFrom(manifest, blob);
  }

  /** Split out so tests and the parity fixture can drive it without a network. */
  async loadFrom(manifest: AlphabetManifest, blob: ArrayBuffer): Promise<void> {
    // Fail loudly rather than predict noise: a layout drift between trainer and app does not
    // throw on its own, it just returns confident nonsense.
    if (manifest.inputs !== FRAME_INPUTS) {
      throw new AlphabetLayoutMismatchError(manifest.inputs, FRAME_INPUTS);
    }

    const tensors = sliceTensors(manifest.order, manifest.shapes, blob);
    const get = (name: string) => requireTensor(tensors, name);

    const gates = 3 * manifest.hidden;
    const layers = Array.from({ length: manifest.layers }, (_, layer) => {
      const inputs = layer === 0 ? manifest.inputs : manifest.hidden;
      return {
        weightIh: matrix(gates, inputs, get(`gru.weight_ih_l${layer}`)),
        weightHh: matrix(gates, manifest.hidden, get(`gru.weight_hh_l${layer}`)),
        biasIh: get(`gru.bias_ih_l${layer}`),
        biasHh: get(`gru.bias_hh_l${layer}`),
      };
    });
    this.#network = {
      manifest,
      layers,
      head: matrix(manifest.classes, manifest.hidden, get('head.weight')),
      bias: get('head.bias'),
      // Stryker disable next-line ArrayDeclaration: replaced by the reset() just below
      state: [],
    };
    this.reset();
  }

  /** Clear the hidden state. Call on a new session, and when the hand leaves frame. */
  reset(): void {
    const network = this.#network;
    if (network) {
      network.state = network.layers.map(() => new Float32Array(network.manifest.hidden));
    }
    this.#scores = [];
    // The hand history goes too: which hand was signing before a pause says nothing about
    // which is signing after it, and a stale score would pick the wrong one for several frames.
    this.#hand.reset();
  }

  get lastScores(): readonly RawScore[] {
    return this.#scores;
  }

  async classify(window: readonly LandmarkFrame[]): Promise<readonly SignCandidate[]> {
    const network = this.#network;
    if (!network) return [];
    const { manifest, layers, head, bias, state } = network;

    const frame = window.at(-1);
    const hand = frame ? this.#hand.pick(frame) : null;
    if (!hand) {
      // Not a shape to classify. Stepping the GRU on zeros would advance the automaton on
      // nothing, letting a pause change what the next real frame is read as.
      this.#scores = [];
      return [];
    }

    let signal = new Float32Array(FRAME_INPUTS);
    normalizeHand(hand).forEach((point, i) => {
      signal[i * 3] = point.x;
      signal[i * 3 + 1] = point.y;
      signal[i * 3 + 2] = point.z;
    });

    layers.forEach((layer, i) => {
      signal = gruStep(signal, state[i]!, layer, manifest.hidden);
      state[i] = signal;
    });

    const probabilities = softmax(affine(head, signal, bias));
    this.#scores = Array.from(probabilities, (confidence, i) => ({
      text: i === manifest.blank ? 'blank' : (manifest.letters[i - 1] ?? '?'),
      confidence,
    })).sort((a, b) => b.confidence - a.confidence);

    // Blank winning is an answer, not an absence of one: the model is saying this frame is
    // between letters. Offering the runner-up here would throw away the one thing a trained
    // abstention buys over a handshape table.
    // Stryker disable next-line OptionalChaining: a manifest with no classes has no scores to read
    if (this.#scores[0]?.text === 'blank') return [];

    return this.#scores
      .filter((score) => score.text !== 'blank')
      .slice(0, MAX_CANDIDATES)
      .map((score) => ({
        gloss: { id: score.text, conceptId: score.text, text: score.text },
        confidence: score.confidence,
        source: 'alphabet' as const,
      }));
  }
}
