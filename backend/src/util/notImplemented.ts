import { StatusCodes } from 'http-status-codes';
import { AmityError } from './AmityError.ts';

/** Placeholder for an endpoint whose contract is defined but whose handler isn't built yet. */
export const notImplemented = () => {
  throw new AmityError(StatusCodes.NOT_IMPLEMENTED, "This isn't ready yet.");
};
