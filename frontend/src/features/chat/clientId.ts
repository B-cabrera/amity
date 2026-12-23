/**
 * A v4 UUID for a send's idempotency key. Uses `crypto.randomUUID` when the runtime has it; Hermes
 * doesn't always, and the key only has to be unique per sender, so Math.random is an acceptable fallback.
 */
export function newClientId(): string {
  const cryptoApi = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();

  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = (Math.random() * 16) | 0;
    return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
}
