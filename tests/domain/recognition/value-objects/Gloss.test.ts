import { describe, expect, it } from 'vitest';
import { conceptIdOf, createGloss } from '../../../../src/domain/recognition/value-objects/Gloss';

describe('conceptIdOf', () => {
  it.each([
    ['trims what the markers leave behind', 'AZUCAR (2M)', 'AZUCAR'],
    ['strips a multi-digit variant number', 'AZUCAR12', 'AZUCAR'],
    ['keeps digits that are not a trailing variant number', 'A1B', 'A1B'],
  ])('%s', (_name, label, concept) => {
    expect(conceptIdOf(label)).toBe(concept);
  });
});

describe('createGloss', () => {
  it('renders a compound gloss as readable Spanish', () => {
    expect(createGloss('CORAZON^INFARTO').text).toBe('corazon infarto');
  });

  it('collapses stray separators into single spaces', () => {
    expect(createGloss('DOLOR--CABEZA').text).toBe('dolor cabeza');
    expect(createGloss('-CASA').text).toBe('casa');
  });
});
