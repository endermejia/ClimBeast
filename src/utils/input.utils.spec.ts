import { describe, expect, it } from 'vitest';

import {
  extractInputValue,
  inputValueOrUndefined,
  stringifyUserName,
} from './input.utils';

describe('inputValueOrUndefined', () => {
  it('devuelve el valor cuando la input ya está enlazada', () => {
    expect(inputValueOrUndefined(() => 'slug')).toBe('slug');
  });

  it('devuelve undefined cuando la input required no está enlazada (NG0950)', () => {
    const unsetInput = (): string => {
      throw Object.assign(new Error('required input'), { code: -950 });
    };

    expect(inputValueOrUndefined(unsetInput)).toBeUndefined();
  });

  it('re-lanza cualquier otro error', () => {
    expect(() =>
      inputValueOrUndefined(() => {
        throw new Error('boom');
      }),
    ).toThrow('boom');
  });
});

describe('extractInputValue', () => {
  it('extracts target value from input event and falls back to empty string', () => {
    expect(
      extractInputValue({ target: { value: 'hello' } } as unknown as Event),
    ).toBe('hello');
    expect(extractInputValue({ target: null } as unknown as Event)).toBe('');
  });
});

describe('stringifyUserName', () => {
  it('returns user name or empty string when missing', () => {
    expect(stringifyUserName({ name: 'Ana' })).toBe('Ana');
    expect(stringifyUserName({ name: null })).toBe('');
    expect(stringifyUserName({})).toBe('');
  });
});
