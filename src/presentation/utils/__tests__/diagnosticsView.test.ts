import type { FrameCost } from '@domain/landmarks/value-objects/FrameCost';
import {
  EMPTY_DIAGNOSTICS,
  type SignatureBlock,
  type SignatureProfile,
} from '@domain/recognition/value-objects/RecognitionDiagnostics';
import {
  diagnosticsRows,
  frameCostLabel,
  NOTHING_YET,
  rawScoresLabel,
  signatureLines,
} from '@presentation/utils/diagnosticsView';
import { describe, expect, it } from 'vitest';

const cost: FrameCost = { samples: 1, handsMs: 10, poseMs: 20, faceMs: 40, faceEvery: 4 };
const row = (rows: [string, string][], label: string) => rows.find(([l]) => l === label)?.[1];

describe('frameCostLabel', () => {
  it('shows a dash before any frame was timed', () => {
    expect(frameCostLabel(null)).toBe('—');
  });

  it('amortises the face pass over the frames it skips', () => {
    expect(frameCostLabel(cost)).toBe('40 ms · manos 10 ms · pose 20 ms · cara 40 ms cada 4');
  });

  it('omits the cadence when the face runs on every frame', () => {
    expect(frameCostLabel({ ...cost, faceEvery: 1 })).toBe(
      '70 ms · manos 10 ms · pose 20 ms · cara 40 ms',
    );
  });

  it('charges no face cost when it never runs', () => {
    expect(frameCostLabel({ ...cost, faceEvery: 0 })).toBe(
      '30 ms · manos 10 ms · pose 20 ms · cara 40 ms',
    );
  });
});

describe('diagnosticsRows', () => {
  it('reads the counters as they are', () => {
    const rows = diagnosticsRows({
      ...EMPTY_DIAGNOSTICS,
      framesSeen: 42,
      framesWithHands: 30,
      pendingFrames: 5,
      windowsClosed: 3,
      windowsTooShort: 1,
      vocabularyInvocations: 8,
      wordsEmitted: 2,
      lettersEmitted: 6,
      framesFailed: 7,
    });

    expect(row(rows, 'Fotogramas')).toBe('42 (30 con mano)');
    expect(row(rows, 'Ventanas cerradas')).toBe('3 (1 descartadas por cortas)');
    expect(row(rows, 'Veces consultado')).toBe('8');
    expect(row(rows, 'Palabras del vocabulario')).toBe('2');
    expect(row(rows, 'Letras deletreadas')).toBe('6');
    expect(row(rows, 'Fotogramas con error')).toBe('7');
  });

  it('tells an idle segmenter from an active one, and a loaded engine from a missing one', () => {
    const idle = diagnosticsRows(EMPTY_DIAGNOSTICS);
    const active = diagnosticsRows({
      ...EMPTY_DIAGNOSTICS,
      segmenterActive: true,
      pendingFrames: 5,
      vocabularyReady: true,
    });

    expect(row(idle, 'Segmentador')).toBe('en reposo');
    expect(row(active, 'Segmentador')).toBe('activo, 5 fotogramas');
    expect(row(idle, 'Motor cargado')).toBe('no');
    expect(row(active, 'Motor cargado')).toBe('sí');
  });

  it('shows the last window length, or a dash when there was none', () => {
    expect(row(diagnosticsRows(EMPTY_DIAGNOSTICS), 'Última ventana')).toBe('—');
    expect(
      row(diagnosticsRows({ ...EMPTY_DIAGNOSTICS, lastWindowFrames: 12 }), 'Última ventana'),
    ).toBe('12 fotogramas');
  });

  it('names who blocked the last window, each veto differently', () => {
    const labels = (['classifier', 'stabilizer', 'duplicate', 'abstention'] as const).map((veto) =>
      row(diagnosticsRows({ ...EMPTY_DIAGNOSTICS, lastVeto: veto }), 'Bloqueado por'),
    );

    expect(new Set(labels).size).toBe(4);
    expect(labels.every((label) => label !== '')).toBe(true);
    expect(row(diagnosticsRows(EMPTY_DIAGNOSTICS), 'Bloqueado por')).toBe('—');
  });

  it('shows the frame cost row', () => {
    expect(
      row(diagnosticsRows({ ...EMPTY_DIAGNOSTICS, frameCost: cost }), 'Coste por fotograma'),
    ).toBe(frameCostLabel(cost));
  });
});

describe('rawScoresLabel', () => {
  it('says nothing yet for an empty list', () => {
    expect(NOTHING_YET).toMatch(/\S/);
    expect(rawScoresLabel([])).toBe(NOTHING_YET);
  });

  it('joins the options with their confidence', () => {
    expect(
      rawScoresLabel([
        { text: 'hola', confidence: 0.5 },
        { text: 'adiós', confidence: 0.123 },
      ]),
    ).toBe('hola 50.0% · adiós 12.3%');
  });
});

describe('signatureLines', () => {
  const healthy = (emptyFrames: number, meanMagnitude: number): SignatureBlock => ({
    emptyFrames,
    meanMagnitude,
  });
  const profile = (overrides: Partial<SignatureProfile> = {}): SignatureProfile => ({
    rightHand: healthy(0.238, 0.73),
    leftHand: healthy(0.377, 0.73),
    torso: healthy(0, 0.51),
    face: healthy(0.002, 0.15),
    ...overrides,
  });

  it('prints one line per body part next to its training reference', () => {
    const lines = signatureLines(profile({ rightHand: healthy(0.5, 1.234) }));

    expect(lines.map((line) => line.text)).toEqual([
      'Mano derecha: 50% vacío (24%) · 1.23 (0.73)',
      'Mano izquierda: 38% vacío (38%) · 0.73 (0.73)',
      'Torso: 0% vacío (0%) · 0.51 (0.51)',
      'Cara: 0% vacío (0%) · 0.15 (0.15)',
    ]);
    expect(lines.map((line) => line.off)).toEqual([false, false, false, false]);
  });

  it('flags each part separately when it drifts, and only past the limit', () => {
    const flagged = (block: Partial<SignatureProfile>) =>
      signatureLines(profile(block)).map((line) => line.off);

    expect(flagged({ rightHand: healthy(0.238 + 0.31, 0.73) })).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect(flagged({ rightHand: healthy(0.238 + 0.29, 0.73) })).toEqual([
      false,
      false,
      false,
      false,
    ]);
    expect(flagged({ leftHand: healthy(0.377, 0.73 * 3.01) })).toEqual([false, true, false, false]);
    expect(flagged({ leftHand: healthy(0.377, 0.73 * 2.99) })).toEqual([
      false,
      false,
      false,
      false,
    ]);
    expect(flagged({ torso: healthy(0.3, 0.51) })).toEqual([false, false, false, false]);
    expect(flagged({ torso: healthy(0.31, 0.51) })).toEqual([false, false, true, false]);
    expect(flagged({ torso: healthy(0, 0.51 * 3) })).toEqual([false, false, false, false]);
    expect(flagged({ torso: healthy(0, 0.51 / 3) })).toEqual([false, false, false, false]);
    expect(flagged({ torso: healthy(0, 0.51 / 3.01) })).toEqual([false, false, true, false]);
    expect(flagged({ torso: healthy(0, 0.51 / 2.99) })).toEqual([false, false, false, false]);
    expect(flagged({ face: healthy(0.002, 0.15 * 3.01) })).toEqual([false, false, false, true]);
  });
});
