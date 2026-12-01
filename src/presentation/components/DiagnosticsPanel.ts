import {
  EMPTY_DIAGNOSTICS,
  type RecognitionDiagnostics,
} from '@domain/recognition/value-objects/RecognitionDiagnostics';
import {
  diagnosticsRows,
  NOTHING_YET,
  rawScoresLabel,
  signatureLines,
} from '@presentation/utils/diagnosticsView';
import { escapeHtml } from '@presentation/utils/escapeHtml';

/**
 * Shows what the pipeline did, so "it writes nothing" becomes a specific failure.
 *
 * Ships in the production build on purpose. The app is tested on a phone against the
 * deployed page, so a dev-only panel would never once be looked at while the bug is
 * reproducing.
 */
export class DiagnosticsPanel {
  private latest: RecognitionDiagnostics = EMPTY_DIAGNOSTICS;

  constructor(private readonly root: HTMLElement) {
    this.render();
  }

  update(diagnostics: RecognitionDiagnostics): void {
    this.latest = diagnostics;
    // Painting a shut panel is work nobody sees, at the frame rate of the camera.
    if (this.details().open) this.paint();
  }

  private render(): void {
    this.root.innerHTML = `
      <details class="card">
        <summary class="card__summary">
          <h2 class="card__title">Diagnóstico</h2>
          <span class="card__note">Por qué no aparece una palabra</span>
        </summary>
        <dl class="diagnostics card__content" id="diag-body"></dl>
      </details>
    `;

    // Opening it must show the latest reading, not wait for the next frame — the panel is
    // also opened with the camera off, when no further update is ever coming.
    this.details().addEventListener('toggle', () => {
      if (this.details().open) this.paint();
    });
  }

  private details(): HTMLDetailsElement {
    return this.root.querySelector<HTMLDetailsElement>('details')!;
  }

  private body(): HTMLElement {
    return this.root.querySelector<HTMLElement>('#diag-body')!;
  }

  private paint(): void {
    const d = this.latest;
    const rows = diagnosticsRows(d);

    this.body().innerHTML = `
      ${rows
        .map(
          ([label, value]) =>
            `<div class="diagnostics__row"><dt>${label}</dt><dd>${value}</dd></div>`,
        )
        .join('')}
      ${
        d.lastFailure
          ? `<div class="diagnostics__row diagnostics__row--wide"><dt>Último error</dt><dd>${escapeHtml(d.lastFailure)}</dd></div>`
          : ''
      }
      <div class="diagnostics__row diagnostics__row--wide">
        <dt>Mejores opciones, sin filtrar</dt>
        <dd>${rawScoresLabel(d.lastRawTop)}</dd>
      </div>
      <div class="diagnostics__row diagnostics__row--wide">
        <dt>Lo que recibió el modelo (esperado entre paréntesis)</dt>
        <dd>${this.describeSignature()}</dd>
      </div>
    `;
  }

  private describeSignature(): string {
    const profile = this.latest.lastSignature;
    if (!profile) return NOTHING_YET;
    return signatureLines(profile)
      .map(({ text, off }) => `<div${off ? ' class="diagnostics__off"' : ''}>${text}</div>`)
      .join('');
  }
}
