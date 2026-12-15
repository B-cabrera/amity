import { describe, expect, it } from 'vitest';
import { sanitizeCode } from './code';

describe('sanitizeCode', () => {
  it.each([
    ['', ''],
    ['12', '12'],
    ['123456', '123456'],
    ['123 456', '123456'],
    ['123-456', '123456'],
    ['1234567', '123456'],
    ['abc', ''],
  ])('turns %j into %j', (text, code) => {
    expect(sanitizeCode(text)).toBe(code);
  });
});
