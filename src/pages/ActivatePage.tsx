import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration,
  WebAuthnError,
} from '@simplewebauthn/browser';
import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser';
import {
  AlertCircle,
  CheckCircle2,
  Fingerprint,
  KeyRound,
  Loader2,
  Moon,
  ShieldCheck,
  Sun,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';

type ActivateUiState =
  | 'idle'
  | 'checking_key'
  | 'registering_device'
  | 'verifying_passkey'
  | 'success'
  | 'error';

function defaultDeviceLabel(): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) return 'Android-устройство';
  if (/Macintosh|Mac OS/i.test(ua)) return 'Mac';
  if (/Windows/i.test(ua)) return 'Windows ПК';
  if (/Linux/i.test(ua)) return 'Linux ПК';
  return 'Моё устройство';
}

export const ActivatePage: React.FC = () => {
  const { theme, toggleTheme } = useApp();
  const { status: authStatus, refreshSession } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const redirectTo = useMemo(() => {
    const raw = searchParams.get('redirect');
    if (raw && raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/activate')) {
      return raw;
    }
    return '/';
  }, [searchParams]);

  const [keyInput, setKeyInput] = useState('');
  const [deviceLabel, setDeviceLabel] = useState(defaultDeviceLabel);
  const [uiState, setUiState] = useState<ActivateUiState>('idle');
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const webAuthnSupported = useMemo(() => browserSupportsWebAuthn(), []);

  useEffect(() => {
    if (authStatus === 'authenticated') {
      navigate(redirectTo, { replace: true });
    }
  }, [authStatus, navigate, redirectTo]);

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyInput.trim()) {
      setUiState('error');
      setErrorCode('INVALID_KEY');
      setStatusMessage('Пожалуйста, введите индивидуальный ключ доступа.');
      return;
    }

    if (!webAuthnSupported) {
      setUiState('error');
      setErrorCode('WEBAUTHN_UNSUPPORTED');
      setStatusMessage(
        'Ваш браузер не поддерживает WebAuthn / Passkeys. Откройте MathLabENT в современном браузере (Chrome, Safari, Edge, Firefox) по HTTPS.'
      );
      return;
    }

    setUiState('checking_key');
    setErrorCode(null);
    setStatusMessage('Проверка ключа доступа на сервере...');

    try {
      const actRes = await fetch('/api/auth/activate', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: keyInput.trim() }),
      });

      const actData = (await actRes.json()) as {
        status?: string;
        options?: PublicKeyCredentialCreationOptionsJSON;
        error?: string;
        message?: string;
      };

      if (!actRes.ok || !actData.options) {
        setUiState('error');
        setErrorCode(actData.error ?? 'ACTIVATION_ERROR');
        setStatusMessage(actData.message ?? 'Не удалось проверить ключ доступа.');
        return;
      }

      setUiState('registering_device');
      setStatusMessage(
        'Ключ подтверждён! Подтвердите привязку устройства (Passkey / отпечаток / Face ID / PIN)...'
      );

      let registrationResponse;
      try {
        registrationResponse = await startRegistration({ optionsJSON: actData.options });
      } catch (err) {
        setUiState('error');
        setErrorCode('DEVICE_CONFIRMATION_REQUIRED');
        if (err instanceof WebAuthnError && err.code === 'ERROR_CEREMONY_ABORTED') {
          setStatusMessage(
            'Подтверждение устройства было отменено. Чтобы активировать ключ, завершите регистрацию Passkey.'
          );
        } else {
          setStatusMessage(
            'Не удалось зарегистрировать устройство через Passkey. Проверьте, что на устройстве включена блокировка экрана / биометрия или менеджер паролей.'
          );
        }
        return;
      }

      const regRes = await fetch('/api/auth/register-device', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          registrationResponse,
          deviceLabel: deviceLabel.trim() || defaultDeviceLabel(),
        }),
      });

      const regData = (await regRes.json()) as {
        ok?: boolean;
        error?: string;
        message?: string;
      };

      if (!regRes.ok || !regData.ok) {
        setUiState('error');
        setErrorCode(regData.error ?? 'DEVICE_BIND_FAILED');
        setStatusMessage(regData.message ?? 'Ошибка привязки устройства к ключу.');
        return;
      }

      setUiState('success');
      setStatusMessage('Доступ успешно активирован и закреплён за вашим устройством!');
      await refreshSession();
      setTimeout(() => {
        navigate(redirectTo, { replace: true });
      }, 650);
    } catch {
      setUiState('error');
      setErrorCode('NETWORK_ERROR');
      setStatusMessage('Ошибка соединения с сервером. Проверьте интернет и повторите попытку.');
    }
  };

  const handlePasskeyLogin = async () => {
    if (!webAuthnSupported) {
      setUiState('error');
      setErrorCode('WEBAUTHN_UNSUPPORTED');
      setStatusMessage('Браузер не поддерживает Passkeys.');
      return;
    }

    setUiState('verifying_passkey');
    setErrorCode(null);
    setStatusMessage('Запрос подтверждения сохранённого Passkey...');

    try {
      const optRes = await fetch('/api/auth/login/options', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });

      const optData = (await optRes.json()) as {
        options?: PublicKeyCredentialRequestOptionsJSON;
        error?: string;
        message?: string;
      };

      if (!optRes.ok || !optData.options) {
        setUiState('error');
        setErrorCode(optData.error ?? 'OPTIONS_ERROR');
        setStatusMessage(optData.message ?? 'Не удалось начать проверку устройства.');
        return;
      }

      let authenticationResponse;
      try {
        authenticationResponse = await startAuthentication({ optionsJSON: optData.options });
      } catch {
        setUiState('error');
        setErrorCode('DEVICE_CONFIRMATION_REQUIRED');
        setStatusMessage(
          'Подтверждение Passkey отменено или на этом устройстве ещё нет привязанного ключа.'
        );
        return;
      }

      const verRes = await fetch('/api/auth/login/verify', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ authenticationResponse }),
      });

      const verData = (await verRes.json()) as {
        ok?: boolean;
        error?: string;
        message?: string;
      };

      if (!verRes.ok || !verData.ok) {
        setUiState('error');
        setErrorCode(verData.error ?? 'PASSKEY_FAILED');
        setStatusMessage(verData.message ?? 'Не удалось подтвердить устройство.');
        return;
      }

      setUiState('success');
      setStatusMessage('Устройство подтверждено! Открываем MathLabENT...');
      await refreshSession();
      setTimeout(() => {
        navigate(redirectTo, { replace: true });
      }, 500);
    } catch {
      setUiState('error');
      setErrorCode('NETWORK_ERROR');
      setStatusMessage('Ошибка соединения с сервером.');
    }
  };

  const isBusy =
    uiState === 'checking_key' ||
    uiState === 'registering_device' ||
    uiState === 'verifying_passkey';

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)] math-grid-bg">
      {/* Minimal Top Bar matching MathLabENT */}
      <header className="border-b border-[var(--border-subtle)] bg-[var(--bg-primary)]/85 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#10B981] to-[#06B6D4] flex items-center justify-center text-[#0B0F14] font-extrabold text-sm shadow-sm">
              M
            </div>
            <div className="leading-tight">
              <div className="text-sm font-bold tracking-tight">
                MathLab <span className="text-[var(--accent-emerald)]">ENT</span>
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">
                Защищённый доступ · ЕНТ 2026
              </div>
            </div>
          </div>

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

      {/* Main Activation Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md space-y-4">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8 shadow-xl space-y-6">
            <div className="space-y-2 text-center">
              <div className="mx-auto w-11 h-11 rounded-xl bg-[var(--accent-emerald)]/12 border border-[var(--accent-emerald)]/30 flex items-center justify-center text-[var(--accent-emerald)]">
                <KeyRound className="w-5 h-5" />
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
                MathLab<span className="text-[var(--accent-emerald)]">ENT</span>
              </h1>
              <p className="text-sm text-[var(--text-secondary)]">
                Введите ключ доступа, чтобы продолжить
              </p>
            </div>

            <form onSubmit={handleActivate} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="activation-key"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Индивидуальный ключ доступа
                </label>
                <input
                  id="activation-key"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  value={keyInput}
                  onChange={(e) => setKeyInput(e.target.value.toUpperCase())}
                  disabled={isBusy || uiState === 'success'}
                  placeholder="MLENT-XXXXX-XXXXX-XXXXX-XXXXX"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] text-sm font-mono-math tracking-wider text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-emerald)] disabled:opacity-60"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="device-label"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Название устройства (для вашего удобства)
                </label>
                <input
                  id="device-label"
                  type="text"
                  maxLength={64}
                  value={deviceLabel}
                  onChange={(e) => setDeviceLabel(e.target.value)}
                  disabled={isBusy || uiState === 'success'}
                  placeholder="Например: Ноутбук или iPhone"
                  className="w-full px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-cyan)] disabled:opacity-60"
                />
              </div>

              {/* Status & Error Banner */}
              {statusMessage && (
                <div
                  role="status"
                  className={`rounded-xl p-3 border text-xs flex items-start gap-2.5 leading-relaxed ${
                    uiState === 'success'
                      ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-400'
                      : uiState === 'error'
                      ? 'bg-rose-500/10 border-rose-500/35 text-rose-400'
                      : 'bg-[var(--accent-cyan)]/10 border-[var(--accent-cyan)]/35 text-[var(--accent-cyan)]'
                  }`}
                >
                  {uiState === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : uiState === 'error' ? (
                    errorCode === 'NETWORK_ERROR' ? (
                      <WifiOff className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    )
                  ) : (
                    <Loader2 className="w-4 h-4 shrink-0 mt-0.5 animate-spin" />
                  )}
                  <span>{statusMessage}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isBusy || uiState === 'success'}
                className="w-full py-2.5 px-4 rounded-xl bg-[var(--accent-emerald)] hover:opacity-90 text-[#0B0F14] font-semibold text-sm flex items-center justify-center gap-2 transition-opacity disabled:opacity-50 cursor-pointer"
              >
                {isBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {uiState === 'registering_device'
                      ? 'Подтверждение устройства...'
                      : 'Проверка ключа...'}
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    Активировать доступ
                  </>
                )}
              </button>
            </form>

            {/* Returning User Passkey Login */}
            <div className="pt-5 border-t border-[var(--border-subtle)] space-y-3">
              <div className="text-xs text-center text-[var(--text-secondary)]">
                Уже активировали ключ на этом устройстве и сессия истекла?
              </div>
              <button
                type="button"
                onClick={handlePasskeyLogin}
                disabled={isBusy || uiState === 'success'}
                className="w-full py-2.5 px-4 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:border-[var(--accent-cyan)] text-[var(--text-primary)] font-medium text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Fingerprint className="w-4 h-4 text-[var(--accent-cyan)]" />
                Войти по Passkey без повторного ввода ключа
              </button>
              <p className="text-[11px] text-[var(--text-muted)] text-center leading-relaxed">
                Один ключ привязывается ровно к одному устройству через криптографический Passkey.
                В другом браузере на этом же устройстве вход возможен через синхронизированный Passkey
                (например, iCloud Keychain / Google Password Manager).
              </p>
            </div>
          </div>

          <div className="text-center text-xs text-[var(--text-muted)]">
            <Link to="/admin" className="hover:text-[var(--text-secondary)] transition-colors">
              Панель администратора
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
};
