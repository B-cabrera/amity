import { api } from '@amity/validation';
import { useMutation } from '@tanstack/react-query';

import { call } from '@/api/client';

export const useRequestOtp = () =>
  useMutation({ mutationFn: (phoneNumber: string) => call(api.auth.requestOtp, { phoneNumber }) });
