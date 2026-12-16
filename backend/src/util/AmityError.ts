import { StatusCodes } from 'http-status-codes';
import type { ErrorCode } from '@amity/validation';

/** Its message is shown to the user; any other error becomes a generic 500. */
export class AmityError extends Error {
  constructor(
    public readonly status: StatusCodes,
    message: string,
    public readonly code?: ErrorCode,
  ) {
    super(message);
    this.name = 'AmityError';
  }
}
