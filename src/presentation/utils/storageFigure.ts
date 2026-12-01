import { formatBytes } from '@infrastructure/storage/EngineCacheStorage';

export interface StorageReport {
  readonly cachedBytes: number;
  readonly entries: number;
  readonly hasRuntime: boolean;
}

export interface StorageFigure {
  readonly figure: string;
  readonly warning: string | null;
}

export function storageFigure(report: StorageReport): StorageFigure {
  if (report.entries === 0) return { figure: 'Nada guardado todavía', warning: null };
  return {
    figure: `${formatBytes(report.cachedBytes)} en el dispositivo`,
    // Weights without the runtime that executes them: online this is invisible, offline it
    // is the difference between working and not.
    warning: report.hasRuntime
      ? null
      : 'Faltan los ficheros del motor. Sin conexión no funcionará hasta descargarlo.',
  };
}
