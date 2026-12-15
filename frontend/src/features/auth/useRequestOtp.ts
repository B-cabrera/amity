import { api } from '@amity/validation';
import { useMutation } from '@tanstack/react-query';

import { call } from '@/api/client';
import { markCodeSent } from './cooldown';

export const useRequestOtp = () =>
  useMutation({
    mutationFn: async (phoneNumber: string) => {
      await call(api.auth.requestOtp, { phoneNumber });
      markCodeSent(phoneNumber);
    },
  });
