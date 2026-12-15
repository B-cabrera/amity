import { Router, type RequestHandler } from 'express';
import type { Endpoint, ErrorResponse, ParsedBodyOf, ResponseOf } from '@amity/validation';
import { guardProtectedRoutes } from '../middlewares/auth.guard.ts';
import { validateBody } from '../middlewares/validate.ts';

export type Handler<E extends Endpoint> = RequestHandler<
  Record<string, string>,
  ResponseOf<E> | ErrorResponse,
  ParsedBodyOf<E>
>;

export function mount<E extends Endpoint>(router: Router, endpoint: E, handler: Handler<E>) {
  const middlewares: RequestHandler[] = [];
  if (endpoint.protected) middlewares.push(guardProtectedRoutes);
  if (endpoint.body) middlewares.push(validateBody(endpoint.body));

  const method = endpoint.method.toLowerCase() as Lowercase<E['method']>;
  router[method](endpoint.path, ...middlewares, handler as RequestHandler);
}
