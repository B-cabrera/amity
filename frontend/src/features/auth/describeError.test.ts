import { describe, expect, it } from 'vitest';
import { ApiError } from '@/api/ApiError';
import { describeError } from './describeError';

describe('describeError', () => {
  it("shows the server's message", () => {
    expect(describeError(new ApiError(401, 'That code is invalid or has expired.'))).toBe(
      'That code is invalid or has expired.',
    );
  });

  it('hides the message of unexpected errors', () => {
    expect(describeError(new Error('keychain exploded'))).toBe(
      'Something went wrong. Please try again.',
    );
  });

  it('is empty without an error', () => {
    expect(describeError(null)).toBeNull();
  });
});
