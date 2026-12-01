import type { LandmarkFrame } from '@domain/landmarks/value-objects/LandmarkFrame';
import type { CustomSign } from '@domain/recognition/entities/CustomSign';
import type { ICustomSignRepository } from '@domain/recognition/repositories/ICustomSignRepository';
import type { ISignClassifier } from '@domain/recognition/services/ISignClassifier';
import {
  SIGNATURE_LENGTH,
  similarity,
  windowSignature,
} from '@domain/recognition/services/windowSignature';
import {
  byConfidenceDescending,
  type SignCandidate,
} from '@domain/recognition/value-objects/Gloss';
import { MAX_CANDIDATES } from './limits';

/** Below this a "nearest" prototype is just the least-bad of a bad set. */
const MIN_SIMILARITY = 0.86;

/**
 * Recognises signs the user taught, by nearest prototype.
 *
 * Nearest-prototype rather than fine-tuning a network in the browser: matching needs a
 * handful of examples and no training loop, where gradient descent would need far more of
 * both and a much longer wait on a phone. It is also the only engine that works for a sign
 * language we ship no model for — the user supplies the data.
 *
 * A sign scores as its *best* matching example, not its average. Recordings of one sign vary
 * (a hand higher, a beat slower); averaging would punish a sign for having varied examples,
 * which is exactly the variety that makes it robust.
 */
export class PrototypeSignClassifier implements ISignClassifier {
  // Stryker disable next-line StringLiteral: a label the interface asks for and nothing reads
  readonly id = 'taught-signs';
  readonly granularity = 'window' as const;

  private signs: CustomSign[] = [];

  constructor(private readonly repository: ICustomSignRepository) {}

  isReady(): boolean {
    return this.signs.length > 0;
  }

  async load(): Promise<void> {
    const stored = await this.repository.findAll();

    // A prototype of the wrong length can never match, so it is dropped rather than left in
    // the list looking fine and never firing. This should now be rare: taught signs have
    // their own signature, frozen independently of the trained model, precisely so that
    // improving the model stops invalidating what the user recorded.
    this.signs = stored.filter((sign) =>
      sign.prototypes.every((prototype) => prototype.length === SIGNATURE_LENGTH),
    );
  }

  /** Call after teaching or deleting, so the live engine sees the change immediately. */
  refresh(): Promise<void> {
    return this.load();
  }

  async classify(window: readonly LandmarkFrame[]): Promise<readonly SignCandidate[]> {
    const signature = windowSignature(window);
    return this.signs
      .map((sign) => ({ sign, score: bestMatch(signature, sign) }))
      .filter(similarEnough)
      .map(({ sign, score }) => ({
        gloss: { id: sign.id, conceptId: sign.id, text: sign.text },
        confidence: score,
        source: 'taught' as const,
      }))
      .sort(byConfidenceDescending)
      .slice(0, MAX_CANDIDATES);
  }
}

// Stryker disable next-line EqualityOperator: a continuous similarity is never exactly MIN_SIMILARITY
const similarEnough = ({ score }: { score: number }) => score >= MIN_SIMILARITY;

function bestMatch(signature: Float32Array, sign: CustomSign): number {
  return Math.max(0, ...sign.prototypes.map((prototype) => similarity(signature, prototype)));
}
