import { RequestHandler } from 'express';
import { StatusCodes } from 'http-status-codes';
import type { ZodType } from 'zod';
import type { ErrorResponse } from '@amity/validation';

export const validateBody =
  (schema: ZodType): RequestHandler =>
  (req, res, next) => {
    const result = schema.safeParse(req.body ?? {});

    if (!result.success) {
      const body: ErrorResponse = {
        message: 'Invalid request.',
        validationErrors: [...new Set(result.error.issues.map((issue) => issue.message))],
      };
      res.status(StatusCodes.BAD_REQUEST).json(body);
      return;
    }

    req.body = result.data;
    next();
  };
