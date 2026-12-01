import type { FrameCost } from '@domain/landmarks/value-objects/FrameCost';
import type {
  RecognitionDiagnostics,
  SignatureBlock,
  SignatureProfile,
  WindowVeto,
} from '@domain/recognition/value-objects/RecognitionDiagnostics';

export const NOTHING_YET = 'todavía nada';

/**
 * The same statistics over SWL-LSE's test split — `tools/train`, 598 recordings.
 *
 * Medians, not means. The mean of a hand block is 3.37 and its median 0.73: three of the
 * sixty-nine floats are the wrist relative to the torso, and on the 0.01% of frames where
 * MediaPipe collapses shoulder width to nearly zero that division reaches six figures. A
 * mean reference flagged a perfectly healthy vector as broken by a factor of three.
 */
const EXPECTED = {
  rightHand: { label: 'Mano derecha', empty: 0.238, magnitude: 0.73 },
  leftHand: { label: 'Mano izquierda', empty: 0.377, magnitude: 0.73 },
  torso: { label: 'Torso', empty: 0.0, magnitude: 0.51 },
  face: { label: 'Cara', empty: 0.002, magnitude: 0.15 },
} as const;

const VETO_LABELS: Record<WindowVeto, string> = {
  classifier: 'el modelo: ninguna opción llegó a su mínimo',
  stabilizer: 'el estabilizador: el modelo respondió pero se quedó corto',
  duplicate: 'repetido: mismo signo que el anterior',
  abstention: 'el modelo: nadie está signando',
};

export function frameCostLabel(cost: FrameCost | null): string {
  if (!cost) return '—';
  const share = (ms: number) => `${ms.toFixed(0)} ms`;
  // The face detector runs on its own clock, so its cost is amortised over `faceEvery` frames
  // before adding it to the total. Reporting the raw pass would overstate what a frame pays.
  const amortised = cost.faceEvery > 0 ? cost.faceMs / cost.faceEvery : 0;
  const total = cost.handsMs + cost.poseMs + amortised;
  const face =
    cost.faceEvery > 1
      ? `cara ${share(cost.faceMs)} cada ${cost.faceEvery.toFixed(0)}`
      : `cara ${share(cost.faceMs)}`;
  return `${share(total)} · manos ${share(cost.handsMs)} · pose ${share(cost.poseMs)} · ${face}`;
}

/** The three rival diagnoses, in the order you have to rule them out. */
export function diagnosticsRows(d: RecognitionDiagnostics): [string, string][] {
  return [
    ['Fotogramas', `${d.framesSeen} (${d.framesWithHands} con mano)`],
    ['Coste por fotograma', frameCostLabel(d.frameCost)],
    ['Segmentador', d.segmenterActive ? `activo, ${d.pendingFrames} fotogramas` : 'en reposo'],
    ['Ventanas cerradas', `${d.windowsClosed} (${d.windowsTooShort} descartadas por cortas)`],
    ['Última ventana', d.lastWindowFrames ? `${d.lastWindowFrames} fotogramas` : '—'],
    ['Motor cargado', d.vocabularyReady ? 'sí' : 'no'],
    ['Veces consultado', `${d.vocabularyInvocations}`],
    ['Palabras del vocabulario', `${d.wordsEmitted}`],
    ['Letras deletreadas', `${d.lettersEmitted}`],
    ['Bloqueado por', d.lastVeto ? VETO_LABELS[d.lastVeto] : '—'],
    ['Fotogramas con error', `${d.framesFailed}`],
  ];
}

export function rawScoresLabel(scores: RecognitionDiagnostics['lastRawTop']): string {
  if (scores.length === 0) return NOTHING_YET;
  return scores.map((score) => `${score.text} ${(score.confidence * 100).toFixed(1)}%`).join(' · ');
}

export interface SignatureLine {
  readonly text: string;
  /** An order of magnitude away from training is the signal, so it is flagged. */
  readonly off: boolean;
}

function signatureLine(key: keyof typeof EXPECTED, block: SignatureBlock): SignatureLine {
  const reference = EXPECTED[key];
  const empty = `${(block.emptyFrames * 100).toFixed(0)}% vacío (${(reference.empty * 100).toFixed(0)}%)`;
  const size = `${block.meanMagnitude.toFixed(2)} (${reference.magnitude.toFixed(2)})`;
  const off =
    block.emptyFrames - reference.empty > 0.3 ||
    block.meanMagnitude > reference.magnitude * 3 ||
    block.meanMagnitude < reference.magnitude / 3;
  return { text: `${reference.label}: ${empty} · ${size}`, off };
}

/** Live feature magnitudes next to the training reference, one line per body part. */
export function signatureLines(profile: SignatureProfile): SignatureLine[] {
  return [
    signatureLine('rightHand', profile.rightHand),
    signatureLine('leftHand', profile.leftHand),
    signatureLine('torso', profile.torso),
    signatureLine('face', profile.face),
  ];
}
