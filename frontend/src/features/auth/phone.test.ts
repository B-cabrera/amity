import { requestOtpSchema } from '@amity/validation';
import { describe, expect, it } from 'vitest';
import { formatUsPhoneInput } from './phone';

describe('formatUsPhoneInput', () => {
  it.each([
    ['', ''],
    ['3', '(3'],
    ['202', '(202'],
    ['2025', '(202) 5'],
    ['202555', '(202) 555'],
    ['2025556', '(202) 555-6'],
    ['2025550123', '(202) 555-0123'],
  ])('formats %j as %j', (typed, shown) => {
    expect(formatUsPhoneInput(typed)).toBe(shown);
  });

  it('reformats what is already formatted', () => {
    expect(formatUsPhoneInput('(202) 555-0123')).toBe('(202) 555-0123');
  });

  it.each(['+12025550123', '12025550123', '+1 (202) 555-0123'])(
    'drops the US country code from %j',
    (pasted) => {
      expect(formatUsPhoneInput(pasted)).toBe('(202) 555-0123');
    },
  );

  it('removes a digit on every backspace', () => {
    let value = formatUsPhoneInput('2025550123');
    let backspaces = 0;

    while (value) {
      value = formatUsPhoneInput(value.slice(0, -1));
      backspaces += 1;
    }

    expect(backspaces).toBe(10);
  });

  it.each(['+44 20 7946 0958', '20255501231'])('leaves %j as typed', (text) => {
    expect(formatUsPhoneInput(text)).toBe(text);
    expect(requestOtpSchema.safeParse({ phoneNumber: text }).success).toBe(false);
  });

  it('produces input that validates to E.164', () => {
    const phoneNumber = formatUsPhoneInput('2025550123');

    expect(requestOtpSchema.parse({ phoneNumber })).toEqual({ phoneNumber: '+12025550123' });
  });
});
