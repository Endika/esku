import { MIN_PROTOTYPES_PER_SIGN } from '@domain/recognition/entities/CustomSign';

export const RECORDING_PROMPT = 'Haz el signo ahora. Para al terminar y se guarda solo.';

export function isNotReloaded(error: unknown): boolean {
  return error instanceof Error && error.name === 'TaughtSignsNotReloadedError';
}

export function isCaptureCancelled(error: unknown): boolean {
  return error instanceof Error && error.name === 'CaptureCancelledError';
}

/** The domain errors carry the reason; showing it beats a generic failure. */
export function saveRejection(error: Error): string | null {
  switch (error.name) {
    case 'EmptySignTextError':
      return 'Escribe la palabra que debe aparecer.';
    case 'NotEnoughExamplesError':
      return `Hacen falta ${MIN_PROTOTYPES_PER_SIGN} tomas en las que se vea la mano.`;
    case 'DuplicateSignTextError':
      return 'Ya le has enseñado un signo con esa palabra.';
    default:
      return null;
  }
}

export interface ChangeOutcome {
  readonly reloaded: boolean;
  readonly listed: boolean;
}

export function savedMessage({ reloaded, listed }: ChangeOutcome): string {
  if (!reloaded) return 'Signo guardado, pero no se reconocerá hasta recargar la app.';
  if (!listed) return 'Signo guardado, pero no se pudo actualizar la lista.';
  return 'Signo guardado. Ya lo reconoce.';
}

export function deletedMessage({ reloaded, listed }: ChangeOutcome): string {
  if (!reloaded) return 'Signo borrado, pero se seguirá reconociendo hasta recargar la app.';
  if (!listed) return 'Signo borrado, pero no se pudo actualizar la lista.';
  return 'Signo borrado.';
}

/** One dot per take, with room for the minimum a sign needs. */
export function takeDots(taken: number): boolean[] {
  const total = Math.max(MIN_PROTOTYPES_PER_SIGN, taken);
  return Array.from({ length: total }, (_, i) => i < taken);
}

export function canSave(taken: number): boolean {
  return taken >= MIN_PROTOTYPES_PER_SIGN;
}

/** After a capture is cancelled: discarding says so itself, stopping the camera would leave the prompt standing. */
export function interruptedMessage(currentStatus: string | null): string | null {
  return currentStatus === RECORDING_PROMPT ? 'Toma interrumpida.' : null;
}
