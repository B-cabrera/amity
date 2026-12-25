import { api, type SessionResponse } from '@amity/validation';
import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { call, setSessionExpiredHandler } from '@/api/client';
import { clearTokens, getRefreshToken, saveTokens } from '@/api/tokens';
import { forgetPushToken, unregisterPushToken } from '@/features/push/registration';

export type AuthStatus = 'loading' | 'signedIn' | 'signedOut';

type AuthContextValue = {
  status: AuthStatus;
  signIn: (session: SessionResponse) => Promise<void>;
  /**
   * Stops pushes to this device and revokes the session on the server when it can, then always
   * signs out on this device.
   */
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>('loading');

  const endSession = useCallback(async () => {
    await clearTokens();
    forgetPushToken();
    queryClient.clear();
    setStatus('signedOut');
  }, [queryClient]);

  useEffect(() => {
    // a stored refresh token is a session to resume; the first request refreshes an expired access token
    getRefreshToken().then((token) => setStatus(token ? 'signedIn' : 'signedOut'));

    setSessionExpiredHandler(() => void endSession());
    return () => setSessionExpiredHandler(null);
  }, [endSession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      signIn: async (session) => {
        await saveTokens(session);
        queryClient.clear();
        setStatus('signedIn');
      },
      signOut: async () => {
        // while the session still works; a failure never blocks logging out
        await unregisterPushToken();
        await call(api.auth.logOut).catch(() => undefined);
        await endSession();
      },
    }),
    [status, endSession, queryClient],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth() must be used inside <AuthProvider>');
  return auth;
}
