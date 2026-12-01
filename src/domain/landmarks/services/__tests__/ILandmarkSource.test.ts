import { describe, expect, it } from 'vitest';
import { CameraUnavailableError } from '../ILandmarkSource';

describe('CameraUnavailableError', () => {
  it('names itself, because callers tell it apart by name', () => {
    expect(new CameraUnavailableError().name).toBe('CameraUnavailableError');
  });
});
