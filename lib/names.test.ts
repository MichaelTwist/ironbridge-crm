import { describe, expect, it } from 'vitest';
import { splitName } from './names';

describe('splitName', () => {
  it('splits first name from the rest', () => {
    expect(splitName('  Mary  Ann   de Souza ')).toEqual({
      first_name: 'Mary',
      last_name: 'Ann de Souza',
    });
  });
  it('copes with a single name', () => {
    expect(splitName('Cher')).toEqual({ first_name: 'Cher', last_name: '(not given)' });
  });
});
