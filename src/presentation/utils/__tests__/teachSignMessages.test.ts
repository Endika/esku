import { MIN_PROTOTYPES_PER_SIGN } from '@domain/recognition/entities/CustomSign';
import {
  canSave,
  deletedMessage,
  interruptedMessage,
  isCaptureCancelled,
  isNotReloaded,
  RECORDING_PROMPT,
  savedMessage,
  saveRejection,
  takeDots,
} from '@presentation/utils/teachSignMessages';
import { describe, expect, it } from 'vitest';

const named = (name: string): Error => Object.assign(new Error('x'), { name });

describe('teachSignMessages', () => {
  it('recognises the two flow errors by name, and only on real errors', () => {
    expect(isNotReloaded(named('TaughtSignsNotReloadedError'))).toBe(true);
    expect(isNotReloaded(named('Other'))).toBe(false);
    expect(isNotReloaded({ name: 'TaughtSignsNotReloadedError' })).toBe(false);
    expect(isCaptureCancelled(named('CaptureCancelledError'))).toBe(true);
    expect(isCaptureCancelled(named('Other'))).toBe(false);
    expect(isCaptureCancelled({ name: 'CaptureCancelledError' })).toBe(false);
  });

  it('gives each domain rejection its own reason and everything else none', () => {
    expect(saveRejection(named('EmptySignTextError'))).toBe(
      'Escribe la palabra que debe aparecer.',
    );
    expect(saveRejection(named('NotEnoughExamplesError'))).toContain(
      `${MIN_PROTOTYPES_PER_SIGN} tomas`,
    );
    expect(saveRejection(named('DuplicateSignTextError'))).toBe(
      'Ya le has enseñado un signo con esa palabra.',
    );
    expect(saveRejection(named('Other'))).toBeNull();
  });

  it('puts a missed reload before a missed list refresh, and each apart from success', () => {
    expect(savedMessage({ reloaded: true, listed: true })).toBe('Signo guardado. Ya lo reconoce.');
    expect(savedMessage({ reloaded: true, listed: false })).toBe(
      'Signo guardado, pero no se pudo actualizar la lista.',
    );
    expect(savedMessage({ reloaded: false, listed: true })).toBe(
      'Signo guardado, pero no se reconocerá hasta recargar la app.',
    );
    expect(savedMessage({ reloaded: false, listed: false })).toBe(
      savedMessage({ reloaded: false, listed: true }),
    );
    expect(deletedMessage({ reloaded: true, listed: true })).toBe('Signo borrado.');
    expect(deletedMessage({ reloaded: true, listed: false })).toBe(
      'Signo borrado, pero no se pudo actualizar la lista.',
    );
    expect(deletedMessage({ reloaded: false, listed: true })).toBe(
      'Signo borrado, pero se seguirá reconociendo hasta recargar la app.',
    );
  });

  it('shows at least the takes a sign needs, filled up to those taken', () => {
    expect(takeDots(0)).toEqual(Array(MIN_PROTOTYPES_PER_SIGN).fill(false));
    expect(takeDots(MIN_PROTOTYPES_PER_SIGN + 1)).toEqual(
      Array(MIN_PROTOTYPES_PER_SIGN + 1).fill(true),
    );
    expect(takeDots(1)[0]).toBe(true);
    expect(takeDots(1)[1]).toBe(false);
  });

  it('lets a sign be saved from the minimum number of takes', () => {
    expect(canSave(MIN_PROTOTYPES_PER_SIGN - 1)).toBe(false);
    expect(canSave(MIN_PROTOTYPES_PER_SIGN)).toBe(true);
  });

  it('reports an interruption only while the recording prompt is still standing', () => {
    expect(RECORDING_PROMPT).toMatch(/\S/);
    expect(interruptedMessage(RECORDING_PROMPT)).toBe('Toma interrumpida.');
    expect(interruptedMessage('Tomas descartadas.')).toBeNull();
    expect(interruptedMessage(null)).toBeNull();
  });
});
