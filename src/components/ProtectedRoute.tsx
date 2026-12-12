import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { status, hasAccess } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[var(--bg-primary)] text-[var(--text-primary)] px-4">
        <div className="flex items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-4 shadow-lg">
          <Loader2 className="w-5 h-5 animate-spin text-[var(--accent-emerald)]" />
          <div className="text-sm font-medium text-[var(--text-secondary)]">
            Проверка сессии доступа MathLabENT...
          </div>
        </div>
      </div>
    );
  }

  if (status === 'unauthenticated') {
    const target = `${location.pathname}${location.search}`;
    const redirectParam =
      target && target !== '/' ? `?redirect=${encodeURIComponent(target)}` : '';
    return <Navigate to={`/login${redirectParam}`} replace />;
  }

  if (!hasAccess) {
    const target = `${location.pathname}${location.search}`;
    const redirectParam =
      target && target !== '/' ? `?redirect=${encodeURIComponent(target)}` : '';
    return <Navigate to={`/access${redirectParam}`} replace />;
  }

  return <>{children}</>;
};
