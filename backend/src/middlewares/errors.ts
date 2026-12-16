import { ErrorRequestHandler, RequestHandler } from 'express';
import { StatusCodes } from 'http-status-codes';
import type { ErrorResponse } from '@amity/validation';
import { AmityError } from '../util/AmityError.ts';
import { getLogger } from '../logger.ts';

const LOGGER = getLogger('errors.ts');

export const notFound: RequestHandler = (req, res) => {
  const body: ErrorResponse = { message: 'Not found.' };
  res.status(StatusCodes.NOT_FOUND).json(body);
};

// body-parser marks errors caused by the request (malformed or oversized JSON) with `expose`
const isRejectedRequestBody = (error: unknown): error is { status: number } =>
  typeof error === 'object' &&
  error !== null &&
  'expose' in error &&
  error.expose === true &&
  'status' in error &&
  typeof error.status === 'number';

export const handleErrors: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof AmityError) {
    const body: ErrorResponse = { message: error.message, code: error.code };
    res.status(error.status).json(body);
    return;
  }

  if (isRejectedRequestBody(error)) {
    const body: ErrorResponse = { message: 'Invalid request body.' };
    res.status(error.status).json(body);
    return;
  }

  LOGGER.error(`${req.method} ${req.path} failed: ${error?.stack ?? error}`);
  const body: ErrorResponse = { message: 'Something went wrong.' };
  res.status(StatusCodes.INTERNAL_SERVER_ERROR).json(body);
};
