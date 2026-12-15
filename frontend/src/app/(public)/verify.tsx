import { requestOtpSchema, verifyOtpSchema } from '@amity/validation';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ApiError } from '@/api/ApiError';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import { AuthScreen } from '@/features/auth/AuthScreen';
import { CODE_LENGTH, sanitizeCode } from '@/features/auth/code';
import { resendAvailableAt } from '@/features/auth/cooldown';
import { ErrorMessage } from '@/features/auth/ErrorMessage';
import { describeError } from '@/features/auth/describeError';
import { formatUsPhoneInput } from '@/features/auth/phone';
import { SubmitButton } from '@/features/auth/SubmitButton';
import { useCooldown } from '@/features/auth/useCooldown';
import { useRequestOtp } from '@/features/auth/useRequestOtp';
import { useVerifyOtp } from '@/features/auth/useVerifyOtp';

export default function Verify() {
  const params = useLocalSearchParams<{ phoneNumber: string }>();
  const parsed = requestOtpSchema.safeParse(params);

  // reachable by deep link, so the number can be missing or junk
  if (!parsed.success) return <Redirect href="/phone" />;

  return <CodeForm phoneNumber={parsed.data.phoneNumber} />;
}

function CodeForm({ phoneNumber }: { phoneNumber: string }) {
  const [code, setCode] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const verifyOtp = useVerifyOtp();
  const resendOtp = useRequestOtp();
  const cooldown = useCooldown(resendAvailableAt(phoneNumber));

  // stays busy after success until the root layout swaps this screen out
  const verifying = verifyOtp.isPending || verifyOtp.isSuccess;

  const submit = (value: string) => {
    if (verifying) return;

    const parsed = verifyOtpSchema.safeParse({ phoneNumber, code: value });
    if (!parsed.success) return setValidationError(parsed.error.issues[0].message);

    resendOtp.reset();
    verifyOtp.mutate(parsed.data, {
      // a rejected code is cleared so the next one can be typed or autofilled straight away
      onError: (error) => {
        if (error instanceof ApiError && error.status === 401) setCode('');
      },
    });
  };

  const changeCode = (text: string) => {
    const next = sanitizeCode(text);
    if (verifying || next === code) return;

    setCode(next);
    setValidationError(null);
    verifyOtp.reset();
    if (next.length === CODE_LENGTH) submit(next);
  };

  const resend = () => {
    setCode('');
    setValidationError(null);
    verifyOtp.reset();
    resendOtp.mutate(phoneNumber, {
      onSuccess: () => cooldown.restart(resendAvailableAt(phoneNumber)),
    });
  };

  return (
    <AuthScreen
      title="Enter your code"
      description={`We texted a 6-digit code to ${formatUsPhoneInput(phoneNumber)}.`}
    >
      <View className="gap-2">
        <Label>Verification code</Label>
        <Input
          accessibilityLabel="Verification code"
          className="h-14 text-center text-2xl leading-7 tracking-[8px]"
          value={code}
          onChangeText={changeCode}
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          autoFocus
        />
        <ErrorMessage
          message={validationError ?? describeError(verifyOtp.error ?? resendOtp.error)}
        />
        {resendOtp.isSuccess ? (
          <Text accessibilityLiveRegion="polite" className="text-sm text-muted-foreground">
            New code sent.
          </Text>
        ) : null}
      </View>
      <SubmitButton label="Verify" loading={verifying} onPress={() => submit(code)} />
      <Button
        variant="outline"
        onPress={resend}
        disabled={verifying || resendOtp.isPending || cooldown.secondsLeft > 0}
      >
        <Text>
          {cooldown.secondsLeft > 0 ? `Resend code in ${cooldown.secondsLeft}s` : 'Resend code'}
        </Text>
      </Button>
      <Button variant="ghost" onPress={() => router.dismissTo('/phone')} disabled={verifying}>
        <Text>Change number</Text>
      </Button>
    </AuthScreen>
  );
}
