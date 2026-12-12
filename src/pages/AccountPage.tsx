import React from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  Moon,
  ShieldCheck,
  ShieldOff,
  Sun,
  UserRound,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';

function fmtDate(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const AccountPage: React.FC = () => {
  const { theme, toggleTheme } = useApp();
  const {
    status,
    source,
    user,
    hasAccess,
    accessActivatedAt,
    accessExpiresAt,
    deviceLabel,
    logout,
  } = useAuth();
  const [searchParams] = useSearchParams();

  const redirectParam = searchParams.get('redirect');
  const loginTarget =
    redirectParam && redirectParam.startsWith('/') && !redirectParam.startsWith('//')
      ? `/login?redirect=${encodeURIComponent(redirectParam)}`
      : '/login?redirect=%2Faccount';

  if (status === 'loading') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[var(--bg-primary)] text-[var(--text-primary)] px-4">
        <div className="flex items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-4 shadow-lg">
          <Loader2 className="w-5 h-5 animate-spin text-[var(--accent-emerald)]" />
          <div className="text-sm font-medium text-[var(--text-secondary)]">
            Проверка аккаунта MathLabENT...
          </div>
        </div>
      </div>
    );
  }

  if (status === 'unauthenticated') {
    return <Navigate to={loginTarget} replace />;
  }

  const accountLabel = user?.email ?? deviceLabel ?? 'Аккаунт MathLabENT';
  const isLegacy = source === 'legacy';

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)] math-grid-bg">
      <header className="border-b border-[var(--border-subtle)] bg-[var(--bg-primary)]/85 backdrop-blur-md">
        <div className="max-w-[1100px] mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#10B981] to-[#06B6D4] flex items-center justify-center text-[#0B0F14] font-extrabold text-sm shadow-sm">
              M
            </div>
            <div className="leading-tight">
              <div className="text-sm font-bold tracking-tight">
                MathLab <span className="text-[var(--accent-emerald)]">ENT</span>
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">Личный кабинет · ЕНТ 2026</div>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
              title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
              aria-label="Переключить тему"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-rose-500/40 text-[var(--text-secondary)] hover:text-rose-400 transition-colors"
              title="Выйти из аккаунта"
              aria-label="Выйти"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 px-4 py-8 sm:py-12">
        <div className="max-w-[900px] mx-auto space-y-5">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[var(--accent-emerald)]/12 border border-[var(--accent-emerald)]/30 flex items-center justify-center text-[var(--accent-emerald)]">
              <UserRound className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">Личный кабинет</h1>
              <p className="text-xs text-[var(--text-secondary)]">
                Аккаунт и статус доступа к материалам MathLabENT
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-lg space-y-4">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[var(--accent-cyan)]" />
                <h2 className="text-sm font-bold">Аккаунт</h2>
              </div>

              <div className="space-y-3 text-sm">
                <div>
                  <div className="text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
                    {isLegacy ? 'Устройство' : 'Email'}
                  </div>
                  <div className="mt-0.5 font-medium break-all">{accountLabel}</div>
                </div>
                <div>
                  <div className="text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
                    Тип входа
                  </div>
                  <div className="mt-0.5 text-[var(--text-secondary)]">
                    {isLegacy
                      ? 'Доступ по устройству (ранняя активация)'
                      : 'Аккаунт MathLabENT (email и пароль)'}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs text-[var(--text-muted)] leading-relaxed">
                Доступ привязан к аккаунту, поэтому открывается на телефоне, планшете и компьютере
                после входа под тем же email.
              </div>
            </section>

            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-lg space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {hasAccess ? (
                    <ShieldCheck className="w-4 h-4 text-[var(--accent-emerald)]" />
                  ) : (
                    <ShieldOff className="w-4 h-4 text-[var(--accent-cyan)]" />
                  )}
                  <h2 className="text-sm font-bold">Доступ к материалам</h2>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-semibold ${
                    hasAccess
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-amber-500/15 text-amber-400'
                  }`}
                >
                  {hasAccess ? 'Активен' : 'Не активирован'}
                </span>
              </div>

              {hasAccess ? (
                <div className="space-y-4">
                  <div className="rounded-xl p-3.5 bg-emerald-500/10 border border-emerald-500/35 text-xs text-emerald-400 flex items-start gap-2.5 leading-relaxed">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Полный доступ к темам, формулам, объяснениям и визуализациям открыт для этого
                      аккаунта.
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                      <div className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5">
                        <CalendarDays className="w-3.5 h-3.5" /> Активирован
                      </div>
                      <div className="mt-1 font-medium text-[var(--text-primary)]">
                        {isLegacy ? 'Ранее' : fmtDate(accessActivatedAt)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                      <div className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5">
                        <CalendarDays className="w-3.5 h-3.5" /> Действует до
                      </div>
                      <div className="mt-1 font-medium text-[var(--text-primary)]">
                        {accessExpiresAt ? fmtDate(accessExpiresAt) : 'Бессрочно'}
                      </div>
                    </div>
                  </div>

                  <Link
                    to="/"
                    className="w-full py-2.5 px-4 rounded-xl bg-[var(--accent-emerald)] hover:opacity-90 text-[#0B0F14] font-semibold text-sm flex items-center justify-center gap-2 transition-opacity"
                  >
                    Перейти к учебным материалам
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              ) : (
                <div className="space-y-4">
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                    Доступ пока не активирован. Приобретите ключ у продавца или активируйте уже
                    имеющийся ключ формата ML-XXXX-XXXX-XXXX.
                  </p>
                  <Link
                    to="/access"
                    className="w-full py-2.5 px-4 rounded-xl bg-[var(--accent-emerald)] hover:opacity-90 text-[#0B0F14] font-semibold text-sm flex items-center justify-center gap-2 transition-opacity"
                  >
                    <KeyRound className="w-4 h-4" />
                    Покупка и активация ключа
                  </Link>
                </div>
              )}
            </section>
          </div>

          <div className="text-center text-xs text-[var(--text-muted)] space-x-3">
            <Link to="/" className="hover:text-[var(--text-secondary)] transition-colors">
              На главную
            </Link>
            <span>·</span>
            <Link to="/access" className="hover:text-[var(--text-secondary)] transition-colors">
              Доступ к платформе
            </Link>
            <span>·</span>
            <button
              type="button"
              onClick={() => void logout()}
              className="hover:text-rose-400 transition-colors"
            >
              Выйти из аккаунта
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
