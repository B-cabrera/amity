import { ApiError } from '@/api/ApiError';
import { FormMessage } from '@/components/FormMessage';

/** A failed save's message, plus any field messages the server's validation sent back. */
export function SaveError({ error }: { error: Error | null }) {
  if (!error) return null;

  return (
    <>
      <FormMessage message={error.message} />
      {error instanceof ApiError
        ? error.validationErrors.map((message) => <FormMessage key={message} message={message} />)
        : null}
    </>
  );
}
