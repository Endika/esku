import { describe, expect, it } from 'vitest';
import {
  DuplicateSignTextError,
  NotEnoughExamplesError,
} from '../../../../src/domain/recognition/entities/CustomSign';

describe('CustomSign errors', () => {
  it.each([
    [new NotEnoughExamplesError(1), 'NotEnoughExamplesError'],
    [new DuplicateSignTextError('hola'), 'DuplicateSignTextError'],
  ])('are told apart by name, which the teach panel switches on', (error, name) => {
    expect(error.name).toBe(name);
  });
});
