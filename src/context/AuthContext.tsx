import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

export type AuthStatus = 'loading' | 'unauthenticated' | 'authenticated';

interface AuthState {
  status: AuthStatus;
  deviceLabel: string | null;
  expiresAt: string | null;
}

interface AuthContextValue extends AuthState {
  refreshSession: () => Promise<boolean>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AuthState>({
    status: 'loading',
    deviceLabel: null,
    expiresAt: null,
  });

  const refreshSession = useCallback(async (): Promise<boolean> => {
    try {
      const res = await fetch('/api/auth/session', {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json' },
      });

      if (!res.ok) {
        setState({ status: 'unauthenticated', deviceLabel: null, expiresAt: null });
        return false;
      }

      const data = (await res.json()) as {
        authenticated?: boolean;
        deviceLabel?: string;
        expiresAt?: string;
      };

      if (data.authenticated) {
        setState({
          status: 'authenticated',
          deviceLabel: data.deviceLabel ?? null,
          expiresAt: data.expiresAt ?? null,
        });
        return true;
      }

      setState({ status: 'unauthenticated', deviceLabel: null, expiresAt: null });
      return false;
    } catch {
      setState({ status: 'unauthenticated', deviceLabel: null, expiresAt: null });
      return false;
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const logout = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
    } finally {
      setState({ status: 'unauthenticated', deviceLabel: null, expiresAt: null });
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
