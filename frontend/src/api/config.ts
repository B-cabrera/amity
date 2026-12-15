import { API_PREFIX } from '@amity/validation';

// Expo only inlines EXPO_PUBLIC_* vars that are read as process.env.NAME directly
const apiUrl = process.env.EXPO_PUBLIC_API_URL;

if (!apiUrl) {
  throw new Error('EXPO_PUBLIC_API_URL is not set. Copy frontend/.env.example to frontend/.env.');
}

export const API_BASE_URL = `${apiUrl.replace(/\/+$/, '')}${API_PREFIX}`;
