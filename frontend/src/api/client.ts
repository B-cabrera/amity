import { api, type BodyOf, type Endpoint, type ResponseOf } from '@amity/validation';
import { ApiError, SESSION_EXPIRED_MESSAGE, send, toApiError } from './ApiError';
import { API_BASE_URL } from './config';
import { clearTokens, getAccessToken, getRefreshToken, saveTokens } from './tokens';

type BodyArgs<E extends Endpoint> = BodyOf<E> extends undefined ? [] : [body: BodyOf<E>];

let onSessionExpired: (() => void) | null = null;

export function setSessionExpiredHandler(handler: (() => void) | null) {
  onSessionExpired = handler;
}

/**
 * Protected requests send the access token. When it has expired (401), the session is refreshed
 * once and the request is retried once.
 */
export async function call<E extends Endpoint>(
  endpoint: E,
  ...[body]: BodyArgs<E>
): Promise<ResponseOf<E>> {
  const attempt = async () => {
    const accessToken = endpoint.protected ? await getAccessToken() : null;
    const response = await send(`${API_BASE_URL}${endpoint.path}`, {
      method: endpoint.method,
      headers: buildHeaders(accessToken),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { response, sentToken: accessToken };
  };

  const first = await attempt();
  let response = first.response;

  if (endpoint.protected && response.status === 401) {
    // another request may have refreshed after this one was sent; then the new token is enough
    if ((await getAccessToken()) === first.sentToken) await refreshSessionOnce();
    ({ response } = await attempt());
  }

  if (!response.ok) throw await toApiError(response);
  if (response.status === 204) return undefined as ResponseOf<E>;

  return (await response.json()) as ResponseOf<E>;
}

function buildHeaders(accessToken: string | null) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  return headers;
}

let refreshInFlight: Promise<void> | null = null;

/** Supabase rotates the refresh token on every use, so concurrent 401s share one refresh. */
function refreshSessionOnce() {
  refreshInFlight ??= refreshSession().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

async function refreshSession() {
  const refreshToken = await getRefreshToken();
  if (!refreshToken) return expireSession();

  const response = await send(`${API_BASE_URL}${api.auth.refreshSession.path}`, {
    method: api.auth.refreshSession.method,
    headers: buildHeaders(null),
    body: JSON.stringify({ refreshToken }),
  });

  // only 401 means the session is over; anything else keeps the tokens so a retry can work
  if (response.status === 401) return expireSession();
  if (!response.ok) throw await toApiError(response);

  await saveTokens((await response.json()) as ResponseOf<typeof api.auth.refreshSession>);
}

async function expireSession(): Promise<never> {
  await clearTokens();
  onSessionExpired?.();
  throw new ApiError(401, SESSION_EXPIRED_MESSAGE);
}
