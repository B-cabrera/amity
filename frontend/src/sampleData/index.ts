import type { Transport } from '@/api/ApiError';
import { API_BASE_URL } from '@/api/config';
import { createSampleServer } from './server';

export const sampleServer = createSampleServer();

/** Long enough for loading states to show. */
const LATENCY_MS = 300;

/** Stands in for `fetch`: nothing leaves the phone. */
export const sampleTransport: Transport = async (url, init) => {
  await new Promise((resolve) => setTimeout(resolve, LATENCY_MS));
  const { status, body } = sampleServer.handle(
    init.method ?? 'GET',
    url.slice(API_BASE_URL.length),
    init.body as string | undefined,
  );
  return new Response(body === undefined ? null : JSON.stringify(body), { status });
};
