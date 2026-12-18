import { describe, expect, it } from 'vitest';
import { birthdateFromIso, birthdateToIso, formatBirthdateInput } from './birthdate';

describe('formatBirthdateInput', () => {
  it.each([
    ['', ''],
    ['1', '1'],
    ['12', '12'],
    ['123', '12/3'],
    ['1231', '12/31'],
    ['12311', '12/31/1'],
    ['12311995', '12/31/1995'],
  ])('lays out the partial input %j as %j', (input, expected) => {
    expect(formatBirthdateInput(input)).toBe(expected);
  });

  it('is stable when its own output is fed back in, so typing and deleting both work', () => {
    expect(formatBirthdateInput('12/31/19')).toBe('12/31/19');
    expect(formatBirthdateInput('12/')).toBe('12');
    expect(formatBirthdateInput('12/3')).toBe('12/3');
  });

  it('ignores non-digits and anything past eight digits', () => {
    expect(formatBirthdateInput('1a2-3b1.1995')).toBe('12/31/1995');
    expect(formatBirthdateInput('123119951234')).toBe('12/31/1995');
  });
});

describe('birthdateToIso', () => {
  it('converts a complete date to ISO', () => {
    expect(birthdateToIso('06/01/1995')).toBe('1995-06-01');
    expect(birthdateToIso('12/31/2000')).toBe('2000-12-31');
  });

  it('accepts a leap day only in a leap year', () => {
    expect(birthdateToIso('02/29/2000')).toBe('2000-02-29');
    expect(birthdateToIso('02/29/2001')).toBeNull();
    expect(birthdateToIso('02/29/1900')).toBeNull();
  });

  it.each(['02/30/1995', '04/31/1995', '13/01/1995', '00/10/1995', '01/00/1995', '01/32/1995'])(
    'rejects the impossible date %s',
    (input) => {
      expect(birthdateToIso(input)).toBeNull();
    },
  );

  it.each(['', '1', '06/01', '06/01/199', '06/01/19955', '6/1/1995', '06-01-1995', 'ab/cd/efgh'])(
    'rejects the partial or malformed input %j',
    (input) => {
      expect(birthdateToIso(input)).toBeNull();
    },
  );

  it('keeps years below 100 as written instead of mapping them to 19xx', () => {
    expect(birthdateToIso('06/01/0095')).toBe('0095-06-01');
  });
});

describe('birthdateFromIso', () => {
  it('shows an ISO date as MM/DD/YYYY', () => {
    expect(birthdateFromIso('1995-06-01')).toBe('06/01/1995');
  });

  it('round-trips with birthdateToIso', () => {
    for (const iso of ['1995-06-01', '2000-02-29', '1980-12-31']) {
      expect(birthdateToIso(birthdateFromIso(iso))).toBe(iso);
    }
    expect(birthdateFromIso(birthdateToIso('07/04/1990')!)).toBe('07/04/1990');
  });

  it('round-trips typing digit by digit', () => {
    const typed = [...'07041990'].reduce((text, digit) => formatBirthdateInput(text + digit), '');
    expect(typed).toBe('07/04/1990');
    expect(birthdateToIso(typed)).toBe('1990-07-04');
  });
});
