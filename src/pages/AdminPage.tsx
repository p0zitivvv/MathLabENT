import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  KeyRound,
  Loader2,
  LogOut,
  MonitorSmartphone,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldOff,
  Trash2,
} from 'lucide-react';
import { AccessAdminPanel } from '../components/AccessAdminPanel';

interface KeyRecord {
  id: string;
  keyHint: string;
  status: 'UNUSED' | 'ACTIVATED' | 'REVOKED';
  createdAt: string;
  activatedAt: string | null;
  revokedAt: string | null;
  note: string | null;
  device: {
    id: string;
    label: string;
    createdAt: string;
    lastUsedAt: string;
  } | null;
}

interface GeneratedKey {
  id: string;
  plainKey: string;
  keyHint: string;
  status: string;
  createdAt: string;
  note: string | null;
}

interface SessionRecord {
  id: string;
  createdAt: string;
  expiresAt: string;
  lastSeenAt: string;
  deviceLabel: string;
  keyHint: string;
}

interface StatsData {
  totalKeys: number;
  unusedKeys: number;
  activatedKeys: number;
  revokedKeys: number;
  totalDevices: number;
  activeSessions: number;
}

interface AuditLog {
  id: string;
  action: string;
  target_id: string | null;
  created_at: string;
}

function fmtDate(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

interface ApiPayload {
  ok?: boolean;
  error?: string;
  message?: string;
  authenticated?: boolean;
  needsBootstrap?: boolean;
  username?: string;
}

const API_ERROR_MESSAGES: Record<string, string> = {
  BOOTSTRAP_SECRET_INVALID: 'Неверный секрет инициализации.',
  BOOTSTRAP_DISABLED: 'Инициализация администратора отключена на сервере.',
  ADMIN_ALREADY_EXISTS: 'Администратор уже создан. Войдите с логином и паролем.',
  DATABASE_TABLE_NOT_FOUND: 'База данных не инициализирована. Примените SQL-миграции Supabase.',
  DATABASE_PERMISSION_DENIED:
    'У серверного ключа Supabase нет прав доступа к таблицам. Примените SQL-миграцию 002.',
  DATABASE_MIGRATION_REQUIRED:
    'Не применена миграция базы данных. Примените SQL-миграцию 002.',
  SUPABASE_AUTH_FAILED:
    'Сервер не может подключиться к базе данных. Проверьте SUPABASE_SECRET_KEY на сервере.',
  SUPABASE_UNAVAILABLE: 'База данных временно недоступна. Повторите попытку позже.',
  SERVER_CONFIG_ERROR: 'Сервер настроен не полностью. Обратитесь к администратору.',
  SERVICE_UNAVAILABLE: 'Сервис временно недоступен. Повторите попытку позже.',
  RATE_LIMITED: 'Слишком много попыток. Повторите позже.',
  INVALID_JSON: 'Некорректный запрос.',
  INVALID_CREDENTIALS: 'Неверный логин или пароль.',
  VALIDATION_ERROR: 'Проверьте введённые данные.',
};

async function readJsonSafe(res: Response): Promise<ApiPayload> {
  const text = await res.text();
  if (!text) return {};
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' && parsed !== null ? (parsed as ApiPayload) : {};
  } catch {
    return {};
  }
}

function describeApiError(data: ApiPayload, fallback: string): string {
  if (typeof data.message === 'string' && data.message.trim()) return data.message;
  if (typeof data.error === 'string' && API_ERROR_MESSAGES[data.error]) {
    return API_ERROR_MESSAGES[data.error];
  }
  return fallback;
}

export const AdminPage: React.FC = () => {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [adminSection, setAdminSection] = useState<'legacy' | 'access'>('access');
  const [needsBootstrap, setNeedsBootstrap] = useState(false);
  const [adminUsername, setAdminUsername] = useState<string | null>(null);

  // Login / Bootstrap form
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [bootstrapSecret, setBootstrapSecret] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Dashboard data
  const [stats, setStats] = useState<StatsData | null>(null);
  const [keys, setKeys] = useState<KeyRecord[]>([]);
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UNUSED' | 'ACTIVATED' | 'REVOKED'>('ALL');
  const [loadingData, setLoadingData] = useState(false);

  // Generation
  const [genCount, setGenCount] = useState(1);
  const [genNote, setGenNote] = useState('');
  const [genBusy, setGenBusy] = useState(false);
  const [newlyGenerated, setNewlyGenerated] = useState<GeneratedKey[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const checkAdminAuth = useCallback(async () => {
    setCheckingAuth(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/admin/auth', { credentials: 'include' });
      const data = await readJsonSafe(res);
      if (!res.ok) {
        setAuthenticated(false);
        setNeedsBootstrap(false);
        setAdminUsername(null);
        setAuthError(
          describeApiError(data, 'Не удалось проверить состояние администратора.')
        );
        return;
      }
      setAuthenticated(Boolean(data.authenticated));
      setNeedsBootstrap(Boolean(data.needsBootstrap));
      setAdminUsername(data.username ?? null);
    } catch {
      setAuthenticated(false);
      setNeedsBootstrap(false);
      setAdminUsername(null);
      setAuthError('Ошибка соединения с сервером.');
    } finally {
      setCheckingAuth(false);
    }
  }, []);

  const loadDashboard = useCallback(async () => {
    setLoadingData(true);
    try {
      const [keysRes, statsRes] = await Promise.all([
        fetch('/api/admin/keys', { credentials: 'include' }),
        fetch('/api/admin/stats', { credentials: 'include' }),
      ]);
      if (keysRes.status === 401 || statsRes.status === 401) {
        setAuthenticated(false);
        return;
      }
      const keysData = (await keysRes.json()) as { keys?: KeyRecord[] };
      const statsData = (await statsRes.json()) as {
        stats?: StatsData;
        sessions?: SessionRecord[];
        auditLogs?: AuditLog[];
      };
      setKeys(keysData.keys ?? []);
      setStats(statsData.stats ?? null);
      setSessions(statsData.sessions ?? []);
      setAuditLogs(statsData.auditLogs ?? []);
    } finally {
      setLoadingData(false);
    }
  }, []);

  const handleAccessUnauthorized = useCallback(() => {
    setAuthenticated(false);
    setAdminUsername(null);
    setNewlyGenerated([]);
    setAdminSection('access');
  }, []);

  useEffect(() => {
    void checkAdminAuth();
  }, [checkAdminAuth]);

  useEffect(() => {
    if (authenticated) {
      void loadDashboard();
    }
  }, [authenticated, loadDashboard]);

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/auth', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: needsBootstrap ? 'bootstrap' : 'login',
          username,
          password,
          bootstrapSecret: needsBootstrap ? bootstrapSecret : undefined,
        }),
      });
      const data = await readJsonSafe(res);
      if (!res.ok || !data.ok) {
        setAuthError(describeApiError(data, 'Ошибка входа.'));
        if (data.error === 'ADMIN_ALREADY_EXISTS') {
          setNeedsBootstrap(false);
        }
        return;
      }
      setAuthenticated(true);
      setNeedsBootstrap(false);
      setAdminUsername(data.username ?? username);
      setPassword('');
      setBootstrapSecret('');
    } catch {
      setAuthError('Ошибка соединения с сервером.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/admin/auth', { method: 'DELETE', credentials: 'include' });
    setAuthenticated(false);
    setAdminUsername(null);
    setNewlyGenerated([]);
  };

  const handleGenerateKeys = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenBusy(true);
    setActionMsg(null);
    try {
      const res = await fetch('/api/admin/keys', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ count: genCount, note: genNote.trim() || undefined }),
      });
      const data = (await res.json()) as { keys?: GeneratedKey[]; message?: string };
      if (!res.ok || !data.keys) {
        setActionMsg(data.message ?? 'Не удалось создать ключи.');
        return;
      }
      setNewlyGenerated(data.keys);
      setGenNote('');
      await loadDashboard();
    } finally {
      setGenBusy(false);
    }
  };

  const copyText = async (text: string, id: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const handleRevokeKey = async (keyId: string) => {
    const res = await fetch('/api/admin/keys/revoke', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keyId }),
    });
    if (res.ok) {
      setActionMsg('Ключ отозван, связанные сессии завершены.');
      await loadDashboard();
    }
  };

  const handleResetDevice = async (keyId: string) => {
    const res = await fetch('/api/admin/devices/reset', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keyId }),
    });
    if (res.ok) {
      setActionMsg('Привязка устройства сброшена. Ключ снова свободен (UNUSED).');
      await loadDashboard();
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    const res = await fetch('/api/admin/stats', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'revoke_session', sessionId }),
    });
    if (res.ok) {
      setActionMsg('Пользовательская сессия завершена.');
      await loadDashboard();
    }
  };

  const filteredKeys = useMemo(
    () => (statusFilter === 'ALL' ? keys : keys.filter((k) => k.status === statusFilter)),
    [keys, statusFilter]
  );

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-primary)] text-[var(--text-secondary)]">
        <Loader2 className="w-5 h-5 animate-spin text-[var(--accent-emerald)] mr-2" />
        Загрузка панели администратора...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[var(--bg-primary)] text-[var(--text-primary)] px-4 math-grid-bg">
        <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8 shadow-xl space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[var(--accent-emerald)]/15 border border-[var(--accent-emerald)]/30 flex items-center justify-center text-[var(--accent-emerald)]">
                <Shield className="w-4 h-4" />
              </div>
              <div>
                <h1 className="text-base font-bold">
                  {needsBootstrap ? 'Инициализация администратора' : 'Вход администратора'}
                </h1>
                <p className="text-xs text-[var(--text-muted)]">MathLabENT 2026</p>
              </div>
            </div>
            <Link to="/" className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]">
              На сайт
            </Link>
          </div>

          <form onSubmit={handleAdminSubmit} className="space-y-3.5">
            {needsBootstrap && (
              <div className="space-y-1">
                <label className="text-xs text-[var(--text-secondary)]">
                  Секретный код инициализации
                </label>
                <input
                  type="password"
                  value={bootstrapSecret}
                  onChange={(e) => setBootstrapSecret(e.target.value)}
                  required
                  maxLength={256}
                  autoComplete="off"
                  placeholder="Секрет из переменных окружения"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] text-sm focus:outline-none focus:border-[var(--accent-emerald)]"
                />
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs text-[var(--text-secondary)]">Логин администратора</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                minLength={3}
                maxLength={64}
                autoComplete="username"
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] text-sm focus:outline-none focus:border-[var(--accent-emerald)]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-[var(--text-secondary)]">
                Пароль {needsBootstrap ? '(минимум 10 символов)' : ''}
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={needsBootstrap ? 10 : undefined}
                maxLength={256}
                autoComplete={needsBootstrap ? 'new-password' : 'current-password'}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] text-sm focus:outline-none focus:border-[var(--accent-emerald)]"
              />
            </div>

            {authError && (
              <div className="rounded-xl p-2.5 bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={authBusy}
              className="w-full py-2.5 rounded-xl bg-[var(--accent-emerald)] text-[#0B0F14] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {authBusy && <Loader2 className="w-4 h-4 animate-spin" />}
              {needsBootstrap ? 'Создать первого администратора' : 'Войти в панель'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="max-w-[1440px] mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="text-xs text-[var(--text-muted)] hover:text-[var(--accent-emerald)] flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> На сайт
            </Link>
            <span className="text-sm font-bold flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-[var(--accent-emerald)]" />
              Панель управления MathLabENT
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-mono-math text-[var(--text-secondary)] hidden sm:inline">
              {adminUsername}
            </span>
            <button
              type="button"
              onClick={() => void loadDashboard()}
              className="p-2 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
              title="Обновить данные"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] hover:border-rose-500/40 text-xs text-[var(--text-secondary)] hover:text-rose-400 flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" /> Выйти
            </button>
          </div>
        </div>
      </header>

      <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="max-w-[1440px] mx-auto px-4 flex gap-1 py-2 overflow-x-auto">
          {(
            [
              { id: 'access', label: 'Пользователи и доступы' },
              { id: 'legacy', label: 'Legacy: ключи устройств' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setAdminSection(tab.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                adminSection === tab.id
                  ? 'bg-[var(--accent-emerald)]/15 text-[var(--accent-emerald)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <main className="max-w-[1440px] mx-auto px-4 py-6 space-y-6">
        {adminSection === 'access' ? (
          <AccessAdminPanel onUnauthorized={handleAccessUnauthorized} />
        ) : (
          <>
        <div className="rounded-xl px-4 py-3 bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
          Это legacy-ключи формата{' '}
          <span className="font-mono-math">MLENT-XXXXX-XXXXX-XXXXX-XXXXX</span> для старой
          страницы <span className="font-mono-math">/activate</span>. Для аккаунтов и страницы{' '}
          <span className="font-mono-math">/access</span> используйте вкладку
          «Пользователи и доступы» — только ключи{' '}
          <span className="font-mono-math">ML-XXXX-XXXX-XXXX</span>.
        </div>

        {/* Stats Row */}
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <StatCard label="Всего ключей" value={stats.totalKeys} />
            <StatCard label="Свободных (UNUSED)" value={stats.unusedKeys} accent="#10B981" />
            <StatCard label="Активированных" value={stats.activatedKeys} accent="#06B6D4" />
            <StatCard label="Отозванных" value={stats.revokedKeys} accent="#FB7185" />
            <StatCard label="Устройств" value={stats.totalDevices} accent="#F59E0B" />
            <StatCard label="Активных сессий" value={stats.activeSessions} />
          </div>
        )}

        {actionMsg && (
          <div className="rounded-xl px-4 py-2.5 bg-[var(--accent-emerald)]/10 border border-[var(--accent-emerald)]/30 text-xs text-[var(--accent-emerald)]">
            {actionMsg}
          </div>
        )}

        {/* Key Generator */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[var(--accent-emerald)]" />
            <h2 className="text-sm font-bold">Legacy-генерация ключей устройств (MLENT)</h2>
          </div>

          <form onSubmit={handleGenerateKeys} className="flex flex-wrap items-end gap-3">
            <div className="space-y-1 w-32">
              <label className="text-xs text-[var(--text-secondary)]">Количество (1–50)</label>
              <input
                type="number"
                min={1}
                max={50}
                value={genCount}
                onChange={(e) => setGenCount(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] text-sm font-mono-math"
              />
            </div>

            <div className="space-y-1 flex-1 min-w-[200px]">
              <label className="text-xs text-[var(--text-secondary)]">
                Заметка (необязательно, напр. группа / ученик)
              </label>
              <input
                type="text"
                maxLength={80}
                value={genNote}
                onChange={(e) => setGenNote(e.target.value)}
                placeholder="Например: Группа 11А — май"
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={genBusy}
              className="px-4 py-2 rounded-xl bg-[var(--accent-emerald)] text-[#0B0F14] font-semibold text-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {genBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Сгенерировать
            </button>
          </form>

          {newlyGenerated.length > 0 && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/8 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-amber-400">
                  Сохраните ключи сейчас! В базе хранится только необратимый хеш — повторно увидеть открытый ключ невозможно.
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void copyText(
                      newlyGenerated.map((k) => k.plainKey).join('\n'),
                      'all-keys'
                    )
                  }
                  className="px-3 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-strong)] text-xs font-medium flex items-center gap-1.5"
                >
                  {copiedId === 'all-keys' ? (
                    <Check className="w-3.5 h-3.5 text-[var(--accent-emerald)]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  Скопировать все ({newlyGenerated.length})
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {newlyGenerated.map((k) => (
                  <div
                    key={k.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                  >
                    <span className="font-mono-math text-xs text-[var(--accent-emerald)] select-all truncate">
                      {k.plainKey}
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyText(k.plainKey, k.id)}
                      className="p-1.5 rounded hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] shrink-0"
                      title="Копировать ключ"
                    >
                      {copiedId === k.id ? (
                        <Check className="w-3.5 h-3.5 text-[var(--accent-emerald)]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Keys Table */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="p-4 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-bold">Ключи активации и привязанные устройства</h2>
            <div className="flex flex-wrap gap-1.5">
              {(['ALL', 'UNUSED', 'ACTIVATED', 'REVOKED'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-lg text-xs border ${
                    statusFilter === st
                      ? 'bg-[var(--accent-emerald)]/15 border-[var(--accent-emerald)] text-[var(--accent-emerald)] font-semibold'
                      : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {st === 'ALL' ? 'Все' : st}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-elevated)] text-[var(--text-muted)] uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-2.5">Ключ (маска)</th>
                  <th className="px-4 py-2.5">Статус</th>
                  <th className="px-4 py-2.5">Создан</th>
                  <th className="px-4 py-2.5">Активирован</th>
                  <th className="px-4 py-2.5">Устройство</th>
                  <th className="px-4 py-2.5">Заметка</th>
                  <th className="px-4 py-2.5 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filteredKeys.map((k) => (
                  <tr key={k.id} className="hover:bg-[var(--bg-elevated)]/40">
                    <td className="px-4 py-2.5 font-mono-math text-[var(--text-primary)]">
                      {k.keyHint}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          k.status === 'UNUSED'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : k.status === 'ACTIVATED'
                            ? 'bg-cyan-500/15 text-cyan-400'
                            : 'bg-rose-500/15 text-rose-400'
                        }`}
                      >
                        {k.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-[var(--text-secondary)]">{fmtDate(k.createdAt)}</td>
                    <td className="px-4 py-2.5 text-[var(--text-secondary)]">{fmtDate(k.activatedAt)}</td>
                    <td className="px-4 py-2.5">
                      {k.device ? (
                        <div className="flex items-center gap-1.5 text-[var(--text-primary)]">
                          <MonitorSmartphone className="w-3.5 h-3.5 text-[var(--accent-cyan)]" />
                          <span>{k.device.label}</span>
                        </div>
                      ) : (
                        <span className="text-[var(--text-muted)]">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-[var(--text-muted)]">{k.note ?? '—'}</td>
                    <td className="px-4 py-2.5 text-right space-x-1.5 whitespace-nowrap">
                      {k.status === 'ACTIVATED' && (
                        <button
                          type="button"
                          onClick={() => void handleResetDevice(k.id)}
                          className="px-2 py-1 rounded border border-[var(--border-strong)] hover:border-[var(--accent-cyan)] text-[11px] inline-flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" /> Сбросить устройство
                        </button>
                      )}
                      {k.status !== 'REVOKED' && (
                        <button
                          type="button"
                          onClick={() => void handleRevokeKey(k.id)}
                          className="px-2 py-1 rounded border border-rose-500/35 hover:bg-rose-500/15 text-rose-400 text-[11px] inline-flex items-center gap-1"
                        >
                          <ShieldOff className="w-3 h-3" /> Отозвать
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {filteredKeys.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-[var(--text-muted)]">
                      Ключи не найдены.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Active Sessions & Audit Logs */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="p-4 border-b border-[var(--border-subtle)]">
              <h2 className="text-sm font-bold">Активные сессии пользователей ({sessions.length})</h2>
            </div>
            <div className="divide-y divide-[var(--border-subtle)] max-h-80 overflow-y-auto">
              {sessions.map((s) => (
                <div key={s.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-medium text-[var(--text-primary)]">{s.deviceLabel}</div>
                    <div className="text-[11px] text-[var(--text-muted)] font-mono-math">
                      {s.keyHint} · активен {fmtDate(s.lastSeenAt)} · до {fmtDate(s.expiresAt)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRevokeSession(s.id)}
                    className="px-2.5 py-1 rounded-lg border border-rose-500/30 text-rose-400 hover:bg-rose-500/15 text-[11px] flex items-center gap-1 shrink-0"
                  >
                    <Trash2 className="w-3 h-3" /> Завершить
                  </button>
                </div>
              ))}
              {sessions.length === 0 && (
                <div className="p-6 text-center text-xs text-[var(--text-muted)]">
                  Нет активных сессий.
                </div>
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="p-4 border-b border-[var(--border-subtle)]">
              <h2 className="text-sm font-bold">Журнал действий администратора</h2>
            </div>
            <div className="divide-y divide-[var(--border-subtle)] max-h-80 overflow-y-auto">
              {auditLogs.map((log) => (
                <div key={log.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                  <span className="font-mono-math font-medium text-[var(--accent-cyan)]">
                    {log.action}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">{fmtDate(log.created_at)}</span>
                </div>
              ))}
              {auditLogs.length === 0 && (
                <div className="p-6 text-center text-xs text-[var(--text-muted)]">
                  Журнал пока пуст.
                </div>
              )}
            </div>
          </section>
        </div>
        </>
        )}
      </main>
    </div>
  );
};

const StatCard: React.FC<{ label: string; value: number; accent?: string }> = ({
  label,
  value,
  accent,
}) => (
  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
    <div className="text-[11px] text-[var(--text-muted)]">{label}</div>
    <div
      className="text-2xl font-extrabold font-mono-math mt-1"
      style={{ color: accent ?? 'var(--text-primary)' }}
    >
      {value}
    </div>
  </div>
);
