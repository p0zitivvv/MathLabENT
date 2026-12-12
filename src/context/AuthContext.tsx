import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

export type AuthStatus = 'loading' | 'unauthenticated' | 'authenticated';
export type AuthSource = 'account' | 'legacy' | null;

export interface AuthUser {
  id: string;
  email: string | null;
}

interface AuthState {
  status: AuthStatus;
  source: AuthSource;
  user: AuthUser | null;
  hasAccess: boolean;
  accessActivatedAt: string | null;
  accessExpiresAt: string | null;
  deviceLabel: string | null;
  expiresAt: string | null;
}

interface AuthContextValue extends AuthState {
  refreshSession: () => Promise<boolean>;
  logout: () => Promise<void>;
}

const INITIAL_STATE: AuthState = {
  status: 'loading',
  source: null,
  user: null,
  hasAccess: false,
  accessActivatedAt: null,
  accessExpiresAt: null,
  deviceLabel: null,
  expiresAt: null,
};

const AuthContext = createContext<AuthContextValue | null>(null);

interface AccountSessionResponse {
  authenticated?: boolean;
  source?: string;
  user?: { id?: string; email?: string } | null;
  access?: {
    active?: boolean;
    activatedAt?: string | null;
    expiresAt?: string | null;
  } | null;
  deviceLabel?: string;
}

interface LegacySessionResponse {
  authenticated?: boolean;
  deviceLabel?: string;
  expiresAt?: string;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AuthState>(INITIAL_STATE);

  const refreshSession = useCallback(async (): Promise<boolean> => {
    try {
      const res = await fetch('/api/user/auth/session', {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json' },
      });

      if (res.ok) {
        const data = (await res.json()) as AccountSessionResponse;
        if (data.authenticated) {
          const source: AuthSource = data.source === 'legacy' ? 'legacy' : 'account';
          setState({
            status: 'authenticated',
            source,
            user:
              data.user && data.user.id
                ? { id: data.user.id, email: data.user.email ?? null }
                : null,
            hasAccess: Boolean(data.access?.active),
            accessActivatedAt: data.access?.activatedAt ?? null,
            accessExpiresAt: data.access?.expiresAt ?? null,
            deviceLabel: data.deviceLabel ?? null,
            expiresAt: data.access?.expiresAt ?? null,
          });
          return true;
        }
      }

      const legacyRes = await fetch('/api/auth/session', {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json' },
      });

      if (legacyRes.ok) {
        const legacy = (await legacyRes.json()) as LegacySessionResponse;
        if (legacy.authenticated) {
          setState({
            status: 'authenticated',
            source: 'legacy',
            user: null,
            hasAccess: true,
            accessActivatedAt: null,
            accessExpiresAt: legacy.expiresAt ?? null,
            deviceLabel: legacy.deviceLabel ?? null,
            expiresAt: legacy.expiresAt ?? null,
          });
          return true;
        }
      }

      setState({ ...INITIAL_STATE, status: 'unauthenticated' });
      return false;
    } catch {
      setState({ ...INITIAL_STATE, status: 'unauthenticated' });
      return false;
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const logout = useCallback(async () => {
    try {
      await Promise.allSettled([
        fetch('/api/user/auth/logout', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
        }),
        fetch('/api/auth/logout', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
        }),
      ]);
    } finally {
      setState({ ...INITIAL_STATE, status: 'unauthenticated' });
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        ...state,
        refreshSession,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
