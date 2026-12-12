import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowRight, Loader2, Lock, Mail, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';

type AuthMode = 'login' | 'register';

interface AuthApiResponse {
  ok?: boolean;
  error?: string;
  message?: string;
  user?: { id?: string; email?: string };
  access?: { active?: boolean; expiresAt?: string | null };
}

const ERROR_MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: 'Неверный email или пароль.',
  VALIDATION_ERROR: 'Проверьте введённые данные.',
  EMAIL_ALREADY_REGISTERED: 'Аккаунт с таким email уже существует. Войдите в аккаунт.',
  RATE_LIMITED: 'Слишком много попыток. Подождите немного и повторите.',
  AUTH_NOT_CONFIGURED: 'Вход временно недоступен. Обратитесь к администратору.',
  AUTH_UNAVAILABLE: 'Сервис входа временно недоступен. Повторите попытку позже.',
  DATABASE_ERROR: 'Сервис временно недоступен. Повторите попытку позже.',
  AUTH_ERROR: 'Не удалось войти автоматически. Попробуйте войти вручную.',
  FORBIDDEN_ORIGIN: 'Запрос отклонён. Обновите страницу и повторите попытку.',
};

async function readJsonSafe(res: Response): Promise<AuthApiResponse> {
  const text = await res.text();
  if (!text) return {};
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' && parsed !== null ? (parsed as AuthApiResponse) : {};
  } catch {
    return {};
  }
}

function describeError(data: AuthApiResponse, fallback: string): string {
  if (typeof data.message === 'string' && data.message.trim()) return data.message;
  if (typeof data.error === 'string' && ERROR_MESSAGES[data.error]) {
    return ERROR_MESSAGES[data.error];
  }
  return fallback;
}

const AccountAuthPage: React.FC<{ mode: AuthMode }> = ({ mode }) => {
  const { theme, toggleTheme } = useApp();
  const { status, hasAccess, refreshSession } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const redirectTo = useMemo(() => {
    const raw = searchParams.get('redirect');
    if (
      raw &&
      raw.startsWith('/') &&
      !raw.startsWith('//') &&
      !raw.startsWith('/login') &&
      !raw.startsWith('/register')
    ) {
      return raw;
    }
    return '/';
  }, [searchParams]);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isRegister = mode === 'register';

  useEffect(() => {
    if (status === 'authenticated') {
      navigate(hasAccess ? redirectTo : '/access', { replace: true });
    }
  }, [status, hasAccess, navigate, redirectTo]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError('Введите email и пароль.');
      return;
    }
    if (isRegister) {
      if (password !== passwordConfirm) {
        setError('Пароли не совпадают.');
        return;
      }
      if (!acceptedTerms) {
        setError('Необходимо принять условия использования.');
        return;
      }
    }

    setBusy(true);
    try {
      const res = await fetch(isRegister ? '/api/user/auth/register' : '/api/user/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isRegister
            ? {
                email: email.trim().toLowerCase(),
                password,
                passwordConfirm,
                acceptedTerms,
              }
            : { email: email.trim().toLowerCase(), password }
        ),
      });

      const data = await readJsonSafe(res);
      if (!res.ok || !data.ok) {
        setError(describeError(data, isRegister ? 'Не удалось создать аккаунт.' : 'Не удалось войти.'));
        return;
      }

      await refreshSession();
      navigate(data.access?.active ? redirectTo : '/access', { replace: true });
    } catch {
      setError('Ошибка соединения с сервером. Проверьте интернет и повторите попытку.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)] math-grid-bg">
      <header className="border-b border-[var(--border-subtle)] bg-[var(--bg-primary)]/85 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-4 h-14 flex items-center justify-between">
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

          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
            aria-label="Переключить тему"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md space-y-4">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8 shadow-xl space-y-6">
            <div className="space-y-2 text-center">
              <div className="mx-auto w-11 h-11 rounded-xl bg-[var(--accent-emerald)]/12 border border-[var(--accent-emerald)]/30 flex items-center justify-center text-[var(--accent-emerald)]">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight">
                {isRegister ? 'Создайте аккаунт' : 'Вход в аккаунт'}
              </h1>
              <p className="text-sm text-[var(--text-secondary)]">
                {isRegister
                  ? 'Email и пароль для доступа к MathLabENT на любом устройстве'
                  : 'Войдите, чтобы открыть свои учебные материалы'}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="account-email" className="block text-xs font-medium text-[var(--text-secondary)]">
                  Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="account-email"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={254}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={busy}
                    placeholder="you@example.com"
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-emerald)] disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="account-password" className="block text-xs font-medium text-[var(--text-secondary)]">
                  Пароль
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="account-password"
                    type="password"
                    autoComplete={isRegister ? 'new-password' : 'current-password'}
                    required
                    minLength={isRegister ? 8 : undefined}
                    maxLength={128}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={busy}
                    placeholder={isRegister ? 'Минимум 8 символов' : 'Ваш пароль'}
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-emerald)] disabled:opacity-60"
                  />
                </div>
              </div>

              {isRegister && (
                <>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="account-password-confirm"
                      className="block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Повторите пароль
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="account-password-confirm"
                        type="password"
                        autoComplete="new-password"
                        required
                        minLength={8}
                        maxLength={128}
                        value={passwordConfirm}
                        onChange={(e) => setPasswordConfirm(e.target.value)}
                        disabled={busy}
                        placeholder="Повторите пароль"
                        className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-emerald)] disabled:opacity-60"
                      />
                    </div>
                  </div>

                  <label className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)] leading-relaxed cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acceptedTerms}
                      onChange={(e) => setAcceptedTerms(e.target.checked)}
                      disabled={busy}
                      className="mt-0.5 w-4 h-4 rounded border-[var(--border-strong)] accent-[var(--accent-emerald)]"
                    />
                    <span>
                      Я принимаю условия использования платформы MathLabENT и согласен на обработку
                      данных аккаунта.
                    </span>
                  </label>
                </>
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-xl p-3 bg-rose-500/10 border border-rose-500/35 text-xs text-rose-400 flex items-start gap-2.5 leading-relaxed"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={busy || status === 'loading'}
                className="w-full py-2.5 px-4 rounded-xl bg-[var(--accent-emerald)] hover:opacity-90 text-[#0B0F14] font-semibold text-sm flex items-center justify-center gap-2 transition-opacity disabled:opacity-50 cursor-pointer"
              >
                {busy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {isRegister ? 'Создание аккаунта...' : 'Вход...'}
                  </>
                ) : (
                  <>
                    {isRegister ? 'Зарегистрироваться' : 'Войти'}
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            <div className="pt-5 border-t border-[var(--border-subtle)] space-y-3 text-center">
              <p className="text-xs text-[var(--text-secondary)]">
                {isRegister ? 'Уже есть аккаунт?' : 'Ещё нет аккаунта?'}{' '}
                <Link
                  to={`${isRegister ? '/login' : '/register'}${
                    searchParams.get('redirect')
                      ? `?redirect=${encodeURIComponent(searchParams.get('redirect') ?? '')}`
                      : ''
                  }`}
                  className="text-[var(--accent-emerald)] font-semibold hover:underline"
                >
                  {isRegister ? 'Войти' : 'Зарегистрироваться'}
                </Link>
              </p>
              <Link
                to="/access"
                className="inline-block text-xs text-[var(--text-muted)] hover:text-[var(--text-secondary)] transition-colors"
              >
                У меня есть ключ доступа
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export const LoginPage: React.FC = () => <AccountAuthPage mode="login" />;
export const RegisterPage: React.FC = () => <AccountAuthPage mode="register" />;
