import { StatusCodes } from 'http-status-codes';

/** Its message is shown to the user; any other error becomes a generic 500. */
export class AmityError extends Error {
  constructor(
    public readonly status: StatusCodes,
    message: string,
  ) {
    super(message);
    this.name = 'AmityError';
  }
}
