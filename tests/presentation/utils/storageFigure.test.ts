import { storageFigure } from '@presentation/utils/storageFigure';
import { describe, expect, it } from 'vitest';

describe('storageFigure', () => {
  it('says nothing is stored when there are no entries', () => {
    expect(storageFigure({ cachedBytes: 0, entries: 0, hasRuntime: false })).toEqual({
      figure: 'Nada guardado todavía',
      warning: null,
    });
  });

  it('shows the size, with no warning when the runtime is stored too', () => {
    const shown = storageFigure({ cachedBytes: 2 * 1024 * 1024, entries: 3, hasRuntime: true });

    expect(shown.figure).toMatch(/^2.* en el dispositivo$/);
    expect(shown.warning).toBeNull();
  });

  it('warns that offline use fails when weights are stored without their runtime', () => {
    const shown = storageFigure({ cachedBytes: 1024, entries: 1, hasRuntime: false });

    expect(shown.warning).toMatch(/Faltan los ficheros del motor/);
  });
});
