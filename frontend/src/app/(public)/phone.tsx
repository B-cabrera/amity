import { requestOtpSchema } from '@amity/validation';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import { FormScreen } from '@/components/FormScreen';
import { FormMessage } from '@/components/FormMessage';
import { wasCodeSentRecently } from '@/features/auth/cooldown';
import { describeError } from '@/features/auth/describeError';
import { formatUsPhoneInput } from '@/features/auth/phone';
import { SubmitButton } from '@/features/auth/SubmitButton';
import { useRequestOtp } from '@/features/auth/useRequestOtp';
import { SampleDataNote } from '@/sampleData/SampleDataNote';

export default function Phone() {
  const [phone, setPhone] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const requestOtp = useRequestOtp();

  const changePhone = (text: string) => {
    setPhone(formatUsPhoneInput(text));
    setValidationError(null);
    if (requestOtp.isError) requestOtp.reset();
  };

  const submit = () => {
    if (requestOtp.isPending) return;

    const parsed = requestOtpSchema.safeParse({ phoneNumber: phone });
    if (!parsed.success) return setValidationError(parsed.error.issues[0].message);

    const { phoneNumber } = parsed.data;
    const enterCode = () => router.push({ pathname: '/verify', params: { phoneNumber } });

    if (wasCodeSentRecently(phoneNumber)) return enterCode();
    requestOtp.mutate(phoneNumber, { onSuccess: enterCode });
  };

  return (
    <FormScreen
      title="What's your number?"
      description="We'll text you a code to sign up or log in. Message and data rates may apply."
    >
      <View className="gap-2">
        <Label>Phone number</Label>
        <Input
          accessibilityLabel="Phone number"
          className="h-12 text-lg leading-6"
          placeholder="(555) 123-4567"
          value={phone}
          onChangeText={changePhone}
          onSubmitEditing={submit}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          autoFocus
        />
        <FormMessage message={validationError ?? describeError(requestOtp.error)} />
      </View>
      <SubmitButton label="Continue" loading={requestOtp.isPending} onPress={submit} />
      <Button variant="ghost" onPress={() => router.dismissTo('/welcome')}>
        <Text>Back</Text>
      </Button>
      <SampleDataNote />
    </FormScreen>
  );
}
