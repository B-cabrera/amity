import { api, type VerifyOtpRequest } from '@amity/validation';
import { useMutation } from '@tanstack/react-query';

import { call } from '@/api/client';
import { useAuth } from '@/auth/AuthProvider';

export function useVerifyOtp() {
  const { signIn } = useAuth();

  return useMutation({
    // signing in is part of the mutation so the screen stays busy, and shows an error if saving fails
    mutationFn: async (request: VerifyOtpRequest) =>
      signIn(await call(api.auth.verifyOtp, request)),
  });
}
