import { isRunningInExpoGo } from 'expo';

/**
 * Sample-data mode: a pretend server inside the app answers every API call, so the screens can be
 * looked at without a backend. The flag alone isn't enough: a real build never runs in Expo Go, so
 * the mode stays off there even if the flag is set by mistake.
 */
export const sampleData = process.env.EXPO_PUBLIC_SAMPLE_DATA === 'true' && isRunningInExpoGo();
