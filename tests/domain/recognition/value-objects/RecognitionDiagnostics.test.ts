import { describe, expect, it } from 'vitest';
import { EMPTY_DIAGNOSTICS } from '../../../../src/domain/recognition/value-objects/RecognitionDiagnostics';

describe('EMPTY_DIAGNOSTICS', () => {
  it('starts with no segmenter running, no vocabulary and nothing guessed', () => {
    expect(EMPTY_DIAGNOSTICS).toMatchObject({
      segmenterActive: false,
      vocabularyReady: false,
      lastRawTop: [],
    });
  });
});
