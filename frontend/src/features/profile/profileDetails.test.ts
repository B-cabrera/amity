import { BIO_MAX, FIRST_NAME_MAX } from '@amity/validation';
import { describe, expect, it } from 'vitest';
import { validateProfileDetails } from './profileDetails';

describe('validateProfileDetails', () => {
  it('trims values and leaves an empty bio out', () => {
    expect(validateProfileDetails({ firstName: '  Ana ', bio: '   ' })).toEqual({
      success: true,
      data: { firstName: 'Ana' },
    });
    expect(validateProfileDetails({ firstName: "D'Arcy", bio: ' Hiking ' })).toEqual({
      success: true,
      data: { firstName: "D'Arcy", bio: 'Hiking' },
    });
  });

  it('requires a first name', () => {
    expect(validateProfileDetails({ firstName: '  ', bio: '' })).toEqual({
      success: false,
      errors: { firstName: 'First name is required.' },
    });
  });

  it("shows the schema's messages for each field", () => {
    const result = validateProfileDetails({
      firstName: 'x'.repeat(FIRST_NAME_MAX + 1),
      bio: 'x'.repeat(BIO_MAX + 1),
    });
    expect(result).toEqual({
      success: false,
      errors: {
        firstName: `First name must be ${FIRST_NAME_MAX} characters or fewer.`,
        bio: `Bio must be ${BIO_MAX} characters or fewer.`,
      },
    });
  });

  it('rejects digits in a first name', () => {
    const result = validateProfileDetails({ firstName: 'Ana2', bio: '' });
    expect(result.success).toBe(false);
  });
});
