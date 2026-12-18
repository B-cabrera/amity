import { BIO_MAX, FIRST_NAME_MAX, GENDER_SELF_DESCRIBED_MAX, MIN_AGE } from '@amity/validation';
import { describe, expect, it } from 'vitest';
import { validateProfileDetails } from './profileDetails';

const valid = {
  firstName: 'Ana',
  birthdate: '06/01/1995',
  gender: 'woman',
  genderSelfDescribed: '',
  bio: '',
} as const;

const mmddyyyy = (date: Date) =>
  `${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}/${date.getFullYear()}`;

describe('validateProfileDetails', () => {
  it('trims values, converts the birthday to ISO and leaves empty optional fields out', () => {
    expect(validateProfileDetails({ ...valid, firstName: '  Ana ', bio: '   ' })).toEqual({
      success: true,
      data: { firstName: 'Ana', birthdate: '1995-06-01', gender: 'woman' },
    });
    expect(
      validateProfileDetails({
        ...valid,
        firstName: "D'Arcy",
        gender: 'nonbinary',
        genderSelfDescribed: ' genderfluid ',
        bio: ' Hiking ',
      }),
    ).toEqual({
      success: true,
      data: {
        firstName: "D'Arcy",
        birthdate: '1995-06-01',
        gender: 'nonbinary',
        genderSelfDescribed: 'genderfluid',
        bio: 'Hiking',
      },
    });
  });

  it('requires a first name, a birthday and a gender', () => {
    expect(
      validateProfileDetails({ ...valid, firstName: '  ', birthdate: '', gender: null }),
    ).toEqual({
      success: false,
      errors: {
        firstName: 'First name is required.',
        birthdate: 'Enter your birthday.',
        gender: 'Choose a gender.',
      },
    });
  });

  it.each(['06/01', '02/30/1995', '13/01/1995'])(
    'asks for a real birthday, not %j',
    (birthdate) => {
      expect(validateProfileDetails({ ...valid, birthdate })).toEqual({
        success: false,
        errors: { birthdate: 'Enter your birthday.' },
      });
    },
  );

  it('turns away under-18s and implausible ages with the schema’s messages', () => {
    const today = new Date();
    const seventeen = new Date(today.getFullYear() - (MIN_AGE - 1), today.getMonth(), 15);
    expect(validateProfileDetails({ ...valid, birthdate: mmddyyyy(seventeen) })).toEqual({
      success: false,
      errors: { birthdate: `You must be ${MIN_AGE} or older to use Amity.` },
    });
    expect(validateProfileDetails({ ...valid, birthdate: '01/01/1900' })).toEqual({
      success: false,
      errors: { birthdate: 'Check your birthday and try again.' },
    });
  });

  it("shows the schema's messages for each text field", () => {
    const result = validateProfileDetails({
      ...valid,
      firstName: 'x'.repeat(FIRST_NAME_MAX + 1),
      genderSelfDescribed: 'x'.repeat(GENDER_SELF_DESCRIBED_MAX + 1),
      bio: 'x'.repeat(BIO_MAX + 1),
    });
    expect(result).toEqual({
      success: false,
      errors: {
        firstName: `First name must be ${FIRST_NAME_MAX} characters or fewer.`,
        genderSelfDescribed: `Keep it to ${GENDER_SELF_DESCRIBED_MAX} characters.`,
        bio: `Bio must be ${BIO_MAX} characters or fewer.`,
      },
    });
  });

  it('rejects digits in a first name', () => {
    expect(validateProfileDetails({ ...valid, firstName: 'Ana2' }).success).toBe(false);
  });
});
