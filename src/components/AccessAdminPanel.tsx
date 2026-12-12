import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  History,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldOff,
  UserRound,
} from 'lucide-react';

interface AccessKeyRecord {
  id: string;
  keyHint: string;
  status: 'unused' | 'activated' | 'revoked';
  createdAt: string;
  activatedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  note: string | null;
  access: {
    status: string;
    activatedAt: string | null;
    expiresAt: string | null;
  } | null;
  account: {
    id: string;
    email: string | null;
  } | null;
}

interface GeneratedAccessKey {
  id: string;
  plainKey: string;
  keyHint: string;
  status: string;
  createdAt: string;
  expiresAt: string | null;
  note: string | null;
}

interface AccessStats {
  totalKeys: number;
  unusedKeys: number;
  activatedKeys: number;
  revokedKeys: number;
}

interface AccessLog {
  id: string;
  action: string;
  createdAt: string;
  keyHint: string | null;
  userEmail: string | null;
}

interface LoadResponse {
  keys?: AccessKeyRecord[];
  logs?: AccessLog[];
  stats?: AccessStats;
  error?: string;
  message?: string;
}

interface GenerateResponse {
  keys?: GeneratedAccessKey[];
  error?: string;
  message?: string;
}

type StatusFilter = 'all' | 'unused' | 'activated' | 'revoked';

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

function statusLabel(value: string): string {
  if (value === 'all') return 'Все';
  if (value === 'unused') return 'Свободен';
  if (value === 'activated') return 'Активирован';
  if (value === 'revoked') return 'Отозван';
  if (value === 'active') return 'Активен';
  if (value === 'expired') return 'Истёк';
  return value;
}

const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const styles =
    status === 'unused'
      ? 'bg-emerald-500/15 text-emerald-400'
      : status === 'activated' || status === 'active'
      ? 'bg-cyan-500/15 text-cyan-400'
      : 'bg-rose-500/15 text-rose-400';
  return (
    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${styles}`}>
      {statusLabel(status)}
    </span>
  );
};

export const AccessAdminPanel: React.FC<{ onUnauthorized?: () => void }> = ({
  onUnauthorized,
}) => {
  const [stats, setStats] = useState<AccessStats | null>(null);
  const [keys, setKeys] = useState<AccessKeyRecord[]>([]);
  const [logs, setLogs] = useState<AccessLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');

  const [genCount, setGenCount] = useState(1);
  const [genNote, setGenNote] = useState('');
  const [genDays, setGenDays] = useState('');
  const [genBusy, setGenBusy] = useState(false);
  const [newlyGenerated, setNewlyGenerated] = useState<GeneratedAccessKey[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (appliedSearch.trim()) params.set('search', appliedSearch.trim());
      const res = await fetch(`/api/admin/access-keys?${params.toString()}`, {
        credentials: 'include',
        headers: { Accept: 'application/json' },
      });
      if (res.status === 401) {
        onUnauthorized?.();
        return;
      }
      const data = (await res.json()) as LoadResponse;
      if (!res.ok) {
        setError(data.message ?? 'Не удалось загрузить данные управления доступом.');
        return;
      }
      setStats(data.stats ?? null);
      setKeys(data.keys ?? []);
      setLogs(data.logs ?? []);
    } catch {
      setError('Ошибка соединения с сервером.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, appliedSearch, onUnauthorized]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenBusy(true);
    setError(null);
    setActionMsg(null);
    try {
      const days = Number(genDays);
      const res = await fetch('/api/admin/access-keys', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          count: genCount,
          note: genNote.trim() || undefined,
          validityDays: Number.isFinite(days) && days > 0 ? days : undefined,
        }),
      });
      if (res.status === 401) {
        onUnauthorized?.();
        return;
      }
      const data = (await res.json()) as GenerateResponse;
      if (!res.ok || !data.keys) {
        setError(data.message ?? 'Не удалось сгенерировать ключи.');
        return;
      }
      setNewlyGenerated(data.keys);
      setGenNote('');
      setGenDays('');
      setActionMsg(`Создано ключей: ${data.keys.length}. Скопируйте их сейчас — позже они недоступны.`);
      await loadData();
    } catch {
      setError('Ошибка соединения с сервером.');
    } finally {
      setGenBusy(false);
    }
  };

  const copyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      setError('Не удалось скопировать в буфер обмена.');
    }
  };

  const handleRevoke = async (keyId: string, keyHint: string) => {
    if (!window.confirm(`Отозвать ключ ${keyHint}? Доступ по нему будет прекращён.`)) return;
    setActionMsg(null);
    setError(null);
    try {
      const res = await fetch('/api/admin/access-keys/revoke', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keyId }),
      });
      if (res.status === 401) {
        onUnauthorized?.();
        return;
      }
      if (!res.ok) {
        const data = (await res.json()) as { message?: string };
        setError(data.message ?? 'Не удалось отозвать ключ.');
        return;
      }
      setActionMsg(`Ключ ${keyHint} отозван. Связанный доступ аннулирован.`);
      await loadData();
    } catch {
      setError('Ошибка соединения с сервером.');
    }
  };

  const filteredKeys = keys;

  return (
    <div className="space-y-6">
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard label="Всего ключей" value={stats.totalKeys} />
          <StatCard label="Свободных" value={stats.unusedKeys} accent="#10B981" />
          <StatCard label="Активированных" value={stats.activatedKeys} accent="#06B6D4" />
          <StatCard label="Отозванных" value={stats.revokedKeys} accent="#FB7185" />
        </div>
      )}

      {error && (
        <div className="rounded-xl px-4 py-3 bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {actionMsg && (
        <div className="rounded-xl px-4 py-2.5 bg-[var(--accent-emerald)]/10 border border-[var(--accent-emerald)]/30 text-xs text-[var(--accent-emerald)]">
          {actionMsg}
        </div>
      )}

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[var(--accent-emerald)]" />
            <h2 className="text-sm font-bold">Генерация ключей доступа ML-XXXX-XXXX-XXXX</h2>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] text-xs text-[var(--text-secondary)] flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Обновить
          </button>
        </div>

        <form onSubmit={handleGenerate} className="flex flex-wrap items-end gap-3">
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

          <div className="space-y-1 w-40">
            <label className="text-xs text-[var(--text-secondary)]">Срок, дней</label>
            <input
              type="number"
              min={1}
              max={3650}
              value={genDays}
              onChange={(e) => setGenDays(e.target.value)}
              placeholder="Бессрочно"
              className="w-full px-3 py-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] text-sm"
            />
          </div>

          <div className="space-y-1 flex-1 min-w-[200px]">
            <label className="text-xs text-[var(--text-secondary)]">
              Заметка (необязательно, например группа или ученик)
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
                Сохраните ключи сейчас. В базе хранится только необратимый хеш.
              </div>
              <button
                type="button"
                onClick={() =>
                  void copyText(newlyGenerated.map((k) => k.plainKey).join('\n'), 'all-new-keys')
                }
                className="px-3 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-strong)] text-xs font-medium flex items-center gap-1.5"
              >
                {copiedId === 'all-new-keys' ? (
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

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="p-4 border-b border-[var(--border-subtle)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-bold">Ключи доступа и аккаунты</h2>
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'unused', 'activated', 'revoked'] as const).map((st) => (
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
                  {statusLabel(st)}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleSearch} className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Поиск по маске ключа, email или заметке"
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] text-xs"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:border-[var(--accent-emerald)] text-xs font-medium"
            >
              Найти
            </button>
            {appliedSearch && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setAppliedSearch('');
                }}
                className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] text-xs text-[var(--text-muted)]"
              >
                Сбросить
              </button>
            )}
          </form>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-elevated)] text-[var(--text-muted)] uppercase text-[10px]">
              <tr>
                <th className="px-4 py-2.5">Ключ</th>
                <th className="px-4 py-2.5">Статус</th>
                <th className="px-4 py-2.5">Создан</th>
                <th className="px-4 py-2.5">Активирован</th>
                <th className="px-4 py-2.5">Срок действия</th>
                <th className="px-4 py-2.5">Аккаунт</th>
                <th className="px-4 py-2.5">Заметка</th>
                <th className="px-4 py-2.5 text-right">Действия</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filteredKeys.map((k) => (
                <tr key={k.id} className="hover:bg-[var(--bg-elevated)]/40">
                  <td className="px-4 py-2.5 font-mono-math text-[var(--text-primary)]">{k.keyHint}</td>
                  <td className="px-4 py-2.5">
                    <StatusBadge status={k.status} />
                  </td>
                  <td className="px-4 py-2.5 text-[var(--text-secondary)]">{fmtDate(k.createdAt)}</td>
                  <td className="px-4 py-2.5 text-[var(--text-secondary)]">{fmtDate(k.activatedAt)}</td>
                  <td className="px-4 py-2.5 text-[var(--text-secondary)]">
                    {k.expiresAt ? fmtDate(k.expiresAt) : 'Бессрочно'}
                  </td>
                  <td className="px-4 py-2.5">
                    {k.account?.email ? (
                      <div className="flex items-center gap-1.5 text-[var(--text-primary)]">
                        <UserRound className="w-3.5 h-3.5 text-[var(--accent-cyan)]" />
                        <span className="break-all">{k.account.email}</span>
                      </div>
                    ) : (
                      <span className="text-[var(--text-muted)]">—</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-[var(--text-muted)] max-w-[160px] truncate">
                    {k.note ?? '—'}
                  </td>
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    {k.status !== 'revoked' && (
                      <button
                        type="button"
                        onClick={() => void handleRevoke(k.id, k.keyHint)}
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
                  <td colSpan={8} className="px-4 py-8 text-center text-[var(--text-muted)]">
                    {loading ? 'Загрузка ключей...' : 'Ключи не найдены.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="p-4 border-b border-[var(--border-subtle)] flex items-center gap-2">
          <History className="w-4 h-4 text-[var(--accent-cyan)]" />
          <h2 className="text-sm font-bold">История активаций и отзывов</h2>
        </div>
        <div className="divide-y divide-[var(--border-subtle)] max-h-80 overflow-y-auto">
          {logs.map((log) => (
            <div key={log.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span
                  className={`font-mono-math font-medium ${
                    log.action === 'revoked' ? 'text-rose-400' : 'text-[var(--accent-emerald)]'
                  }`}
                >
                  {log.action === 'revoked' ? 'ОТОЗВАН' : 'АКТИВИРОВАН'}
                </span>
                <span className="text-[var(--text-secondary)]">{log.keyHint ?? '—'}</span>
                {log.userEmail && (
                  <span className="text-[var(--text-muted)] break-all">{log.userEmail}</span>
                )}
              </div>
              <span className="text-[11px] text-[var(--text-muted)]">{fmtDate(log.createdAt)}</span>
            </div>
          ))}
          {logs.length === 0 && (
            <div className="p-6 text-center text-xs text-[var(--text-muted)]">
              История активаций пока пуста.
            </div>
          )}
        </div>
      </section>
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
