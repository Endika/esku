import { describe, expect, it } from 'vitest';
import { CameraUnavailableError } from '../../../../src/domain/landmarks/services/ILandmarkSource';

describe('CameraUnavailableError', () => {
  it('names itself, because callers tell it apart by name', () => {
    expect(new CameraUnavailableError().name).toBe('CameraUnavailableError');
  });
});
