import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  KeyRound,
  Loader2,
  LogOut,
  MessageCircle,
  Moon,
  ShieldCheck,
  ShoppingBag,
  Sun,
} from 'lucide-react';
import { ACCESS_CONTACT } from '../config/access';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';

interface ActivateApiResponse {
  ok?: boolean;
  error?: string;
  message?: string;
  access?: { active?: boolean; expiresAt?: string | null };
}

const PENDING_KEY_STORAGE = 'mathlab_pending_access_key';

const ERROR_MESSAGES: Record<string, string> = {
  INVALID_KEY: 'Ключ не найден. Проверьте правильность ввода.',
  LEGACY_KEY:
    'Это legacy-ключ устройства. Он активируется на странице /activate, а не в аккаунте.',
  KEY_ALREADY_ACTIVATED: 'Этот ключ уже был активирован ранее.',
  KEY_REVOKED: 'Этот ключ отозван и не может быть активирован.',
  KEY_EXPIRED: 'Срок действия этого ключа истёк.',
  ACCESS_NOT_FOUND: 'Доступ не найден. Активируйте ключ доступа.',
  UNAUTHORIZED: 'Войдите в аккаунт, чтобы активировать ключ.',
  DATABASE_ERROR: 'Сервис временно недоступен. Повторите попытку позже.',
  RATE_LIMITED: 'Слишком много попыток активации. Подождите несколько минут.',
  FORBIDDEN_ORIGIN: 'Запрос отклонён. Обновите страницу и повторите попытку.',
};

async function readJsonSafe(res: Response): Promise<ActivateApiResponse> {
  const text = await res.text();
  if (!text) return {};
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' && parsed !== null ? (parsed as ActivateApiResponse) : {};
  } catch {
    return {};
  }
}

function describeError(data: ActivateApiResponse, fallback: string): string {
  if (typeof data.message === 'string' && data.message.trim()) return data.message;
  if (typeof data.error === 'string' && ERROR_MESSAGES[data.error]) {
    return ERROR_MESSAGES[data.error];
  }
  return fallback;
}

function InstagramIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.2" cy="6.8" r="0.7" fill="currentColor" stroke="none" />
    </svg>
  );
}

function TelegramIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="m9.04 15.47-.3 4.31c.42 0 .6-.18.83-.39l2-1.9 4.14 3.03c.76.42 1.3.2 1.5-.7l2.72-12.75c.25-1.11-.4-1.55-1.13-1.28L2.6 10.36c-1.14.44-1.12 1.08-.2 1.36l4.27 1.33 9.91-6.25c.47-.3.9-.14.55.16L9.04 15.47Z" />
    </svg>
  );
}

function readPendingAccessKey(): string | null {
  try {
    const value = sessionStorage.getItem(PENDING_KEY_STORAGE);
    if (value) sessionStorage.removeItem(PENDING_KEY_STORAGE);
    return value;
  } catch {
    return null;
  }
}

function savePendingAccessKey(value: string): void {
  try {
    sessionStorage.setItem(PENDING_KEY_STORAGE, value);
  } catch {
    return;
  }
}

export const AccessPage: React.FC = () => {
  const { theme, toggleTheme } = useApp();
  const { status, source, user, hasAccess, deviceLabel, refreshSession, logout } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const redirectTo = useMemo(() => {
    const raw = searchParams.get('redirect');
    if (raw && raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/access')) {
      return raw;
    }
    return '/';
  }, [searchParams]);

  const [keyInput, setKeyInput] = useState<string>(() => readPendingAccessKey() ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (status === 'authenticated' && hasAccess && !successMessage) {
      navigate(redirectTo, { replace: true });
    }
  }, [status, hasAccess, successMessage, navigate, redirectTo]);

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (status !== 'authenticated') {
      if (keyInput.trim()) savePendingAccessKey(keyInput.trim());
      navigate(`/login?redirect=${encodeURIComponent('/access')}`, { replace: false });
      return;
    }

    if (!keyInput.trim()) {
      setError('Введите ключ доступа.');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/user/access/activate', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: keyInput.trim() }),
      });

      const data = await readJsonSafe(res);

      if (res.status === 401) {
        if (keyInput.trim()) savePendingAccessKey(keyInput.trim());
        navigate(`/login?redirect=${encodeURIComponent('/access')}`, { replace: false });
        return;
      }

      if (!res.ok || !data.ok) {
        setError(describeError(data, 'Не удалось активировать ключ.'));
        return;
      }

      setSuccessMessage('Доступ успешно активирован! Открываем учебные материалы...');
      await refreshSession();
      setTimeout(() => {
        navigate(redirectTo, { replace: true });
      }, 700);
    } catch {
      setError('Ошибка соединения с сервером. Проверьте интернет и повторите попытку.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)] math-grid-bg">
      <header className="border-b border-[var(--border-subtle)] bg-[var(--bg-primary)]/85 backdrop-blur-md">
        <div className="max-w-[1200px] mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#10B981] to-[#06B6D4] flex items-center justify-center text-[#0B0F14] font-extrabold text-sm shadow-sm">
              M
            </div>
            <div className="leading-tight">
              <div className="text-sm font-bold tracking-tight">
                MathLab <span className="text-[var(--accent-emerald)]">ENT</span>
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">Доступ к платформе · ЕНТ 2026</div>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            {status === 'authenticated' && (
              <>
                {(user?.email || deviceLabel) && (
                  <span className="hidden sm:inline max-w-[200px] truncate text-[11px] text-[var(--text-muted)]">
                    {user?.email ?? deviceLabel}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-rose-500/40 text-[var(--text-secondary)] hover:text-rose-400 transition-colors"
                  title="Выйти из аккаунта"
                  aria-label="Выйти"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            )}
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
        </div>
      </header>

      <main className="flex-1 px-4 py-8 sm:py-12">
        <div className="max-w-[1100px] mx-auto space-y-8">
          <div className="text-center space-y-3 max-w-3xl mx-auto">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-[var(--accent-emerald)]/12 border border-[var(--accent-emerald)]/30 flex items-center justify-center text-[var(--accent-emerald)]">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
              Открой полный доступ к MathLab<span className="text-[var(--accent-emerald)]">ENT</span>
            </h1>
            <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
              Получи доступ ко всем темам, подробным объяснениям, формулам и наглядным учебным
              материалам платформы MathLabENT.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-lg space-y-5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[var(--accent-cyan)]/12 border border-[var(--accent-cyan)]/30 flex items-center justify-center text-[var(--accent-cyan)]">
                  <ShoppingBag className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold">Приобретение доступа</h2>
                  <p className="text-[11px] text-[var(--text-muted)]">Персональный ключ для аккаунта</p>
                </div>
              </div>

              <div className="space-y-3 text-sm text-[var(--text-secondary)] leading-relaxed">
                <p>
                  Полный доступ открывает все темы, формулы, пошаговые объяснения, 2D/3D-визуализации
                  и интерактивные тренажёры платформы.
                </p>
                {ACCESS_CONTACT.priceText && (
                  <p className="text-[var(--text-primary)] font-medium">{ACCESS_CONTACT.priceText}</p>
                )}
                <p className="text-xs text-[var(--text-muted)]">
                  После приобретения вы получите ключ формата ML-XXXX-XXXX-XXXX. Ключ активируется
                  один раз и закрепляется за вашим аккаунтом.
                </p>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[var(--accent-emerald)]/12 border border-[var(--accent-emerald)]/30 flex items-center justify-center text-[var(--accent-emerald)] shrink-0">
                    <MessageCircle className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-[var(--text-primary)]">
                      Связаться с продавцом
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Ответим в Instagram или Telegram
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {ACCESS_CONTACT.instagramUrl && (
                    <a
                      href={ACCESS_CONTACT.instagramUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="group flex items-center gap-3 min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 py-2.5 transition-colors hover:border-[var(--accent-rose)]/50 hover:bg-[var(--accent-rose)]/5"
                    >
                      <span className="w-8 h-8 rounded-lg bg-[var(--accent-rose)]/12 border border-[var(--accent-rose)]/30 flex items-center justify-center text-[var(--accent-rose)] shrink-0">
                        <InstagramIcon className="w-4 h-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[11px] text-[var(--text-muted)]">Instagram</span>
                        <span className="block text-xs font-medium text-[var(--text-primary)] truncate">
                          @alim_qwx
                        </span>
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5 ml-auto shrink-0 text-[var(--text-muted)] group-hover:text-[var(--accent-rose)] transition-colors" />
                    </a>
                  )}

                  {ACCESS_CONTACT.telegramUrl && (
                    <a
                      href={ACCESS_CONTACT.telegramUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="group flex items-center gap-3 min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 py-2.5 transition-colors hover:border-[var(--accent-cyan)]/50 hover:bg-[var(--accent-cyan)]/5"
                    >
                      <span className="w-8 h-8 rounded-lg bg-[var(--accent-cyan)]/12 border border-[var(--accent-cyan)]/30 flex items-center justify-center text-[var(--accent-cyan)] shrink-0">
                        <TelegramIcon className="w-4 h-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[11px] text-[var(--text-muted)]">Telegram</span>
                        <span className="block text-xs font-medium text-[var(--text-primary)] truncate">
                          @l0wkeyboy
                        </span>
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5 ml-auto shrink-0 text-[var(--text-muted)] group-hover:text-[var(--accent-cyan)] transition-colors" />
                    </a>
                  )}
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-lg space-y-5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[var(--accent-emerald)]/12 border border-[var(--accent-emerald)]/30 flex items-center justify-center text-[var(--accent-emerald)]">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold">Активация ключа</h2>
                  <p className="text-[11px] text-[var(--text-muted)]">Один ключ — один аккаунт</p>
                </div>
              </div>

              {status === 'loading' ? (
                <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)] py-6 justify-center">
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-emerald)]" />
                  Проверка сессии...
                </div>
              ) : hasAccess ? (
                <div className="space-y-4">
                  <div className="rounded-xl p-3 bg-emerald-500/10 border border-emerald-500/35 text-xs text-emerald-400 flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>Доступ к MathLabENT уже активен для этого аккаунта.</span>
                  </div>
                  <Link
                    to={redirectTo}
                    className="w-full py-2.5 px-4 rounded-xl bg-[var(--accent-emerald)] hover:opacity-90 text-[#0B0F14] font-semibold text-sm flex items-center justify-center gap-2 transition-opacity"
                  >
                    Перейти к материалам
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              ) : (
                <div className="space-y-4">
                  {status !== 'authenticated' && (
                    <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                      <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                        Введите ключ, затем войдите или зарегистрируйтесь — ключ привяжется к
                        аккаунту, и доступ сохранится на всех устройствах.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <Link
                          to={`/login?redirect=${encodeURIComponent('/access')}`}
                          onClick={() => {
                            if (keyInput.trim()) savePendingAccessKey(keyInput.trim());
                          }}
                          className="py-2.5 px-4 rounded-xl bg-[var(--accent-emerald)] hover:opacity-90 text-[#0B0F14] font-semibold text-sm flex items-center justify-center gap-2 transition-opacity"
                        >
                          Войти
                          <ArrowRight className="w-4 h-4" />
                        </Link>
                        <Link
                          to={`/register?redirect=${encodeURIComponent('/access')}`}
                          onClick={() => {
                            if (keyInput.trim()) savePendingAccessKey(keyInput.trim());
                          }}
                          className="py-2.5 px-4 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:border-[var(--accent-emerald)] text-[var(--text-primary)] font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                        >
                          Регистрация
                        </Link>
                      </div>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Уже активировали ключ ранее? Просто войдите в аккаунт — доступ сохраняется.
                      </p>
                    </div>
                  )}

                  {status === 'authenticated' && (
                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
                      Вы вошли как{' '}
                      <span className="font-medium text-[var(--text-primary)]">
                        {user?.email ?? deviceLabel ?? 'пользователь MathLabENT'}
                      </span>
                      {source === 'legacy' ? ' (доступ по устройству)' : ''}
                    </div>
                  )}

                  <form onSubmit={handleActivate} className="space-y-4">
                  <div className="space-y-1.5">
                    <label htmlFor="access-key" className="block text-xs font-medium text-[var(--text-secondary)]">
                      Ключ доступа
                    </label>
                    <input
                      id="access-key"
                      type="text"
                      autoComplete="off"
                      spellCheck={false}
                      maxLength={24}
                      value={keyInput}
                      onChange={(e) => setKeyInput(e.target.value.toUpperCase())}
                      disabled={busy}
                      placeholder="ML-XXXX-XXXX-XXXX"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] text-sm font-mono-math tracking-wider text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-emerald)] disabled:opacity-60"
                    />
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Введите ключ без лишних пробелов. Регистр букв не важен.
                    </p>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="rounded-xl p-3 bg-rose-500/10 border border-rose-500/35 text-xs text-rose-400 flex items-start gap-2.5 leading-relaxed"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  {successMessage && (
                    <div
                      role="status"
                      className="rounded-xl p-3 bg-emerald-500/10 border border-emerald-500/35 text-xs text-emerald-400 flex items-start gap-2.5 leading-relaxed"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{successMessage}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busy || Boolean(successMessage)}
                    className="w-full py-2.5 px-4 rounded-xl bg-[var(--accent-emerald)] hover:opacity-90 text-[#0B0F14] font-semibold text-sm flex items-center justify-center gap-2 transition-opacity disabled:opacity-50 cursor-pointer"
                  >
                    {busy ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Проверка ключа...
                      </>
                    ) : (
                      <>
                        <KeyRound className="w-4 h-4" />
                        Активировать ключ
                      </>
                    )}
                  </button>
                  </form>
                </div>
              )}
            </section>
          </div>

          <div className="text-center text-xs text-[var(--text-muted)] space-x-3">
            <Link to="/" className="hover:text-[var(--text-secondary)] transition-colors">
              На главную
            </Link>
            <span>·</span>
            <Link to="/account" className="hover:text-[var(--text-secondary)] transition-colors">
              Личный кабинет
            </Link>
            <span>·</span>
            <Link to="/admin" className="hover:text-[var(--text-secondary)] transition-colors">
              Панель администратора
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
};
