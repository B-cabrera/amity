import type { ErrorCode, ErrorResponse } from '@amity/validation';

export const NETWORK_ERROR_STATUS = 0;
export const SESSION_EXPIRED_MESSAGE = 'Your session expired. Please log in again.';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly validationErrors: string[] = [],
    readonly code?: ErrorCode,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const FALLBACK_MESSAGES: Record<number, string> = {
  401: SESSION_EXPIRED_MESSAGE,
  404: "We couldn't find that.",
  429: 'Too many attempts. Please try again later.',
};

export type Transport = (url: string, init: RequestInit) => Promise<Response>;

let transport: Transport = (url, init) => fetch(url, init);

/** Answers requests with something other than the network; only for sample-data mode. */
export function setTransport(next: Transport) {
  transport = next;
}

export async function send(url: string, init: RequestInit) {
  try {
    return await transport(url, init);
  } catch {
    throw new ApiError(NETWORK_ERROR_STATUS, "Can't reach Amity. Check your connection.");
  }
}

export async function toApiError(response: Response): Promise<ApiError> {
  const body = await readJsonOrNull(response);

  if (isErrorResponse(body)) {
    return new ApiError(response.status, body.message, body.validationErrors, body.code);
  }

  return new ApiError(
    response.status,
    FALLBACK_MESSAGES[response.status] ?? 'Something went wrong. Please try again.',
  );
}

export const isTransient = (error: unknown) =>
  error instanceof ApiError &&
  (error.status === NETWORK_ERROR_STATUS || error.status === 429 || error.status >= 500);

async function readJsonOrNull(response: Response): Promise<unknown> {
  try {
    return JSON.parse(await response.text());
  } catch {
    return null;
  }
}

function isErrorResponse(body: unknown): body is ErrorResponse {
  return (
    typeof body === 'object' &&
    body !== null &&
    typeof (body as { message?: unknown }).message === 'string'
  );
}
