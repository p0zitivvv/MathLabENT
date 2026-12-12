import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Box,
  Calculator,
  Compass,
  LineChart,
  LogOut,
  Moon,
  Search,
  Shapes,
  Sun,
  Menu,
  X,
  UserRound,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';

export const Navbar: React.FC = () => {
  const { theme, toggleTheme, setSearchOpen } = useApp();
  const { status: authStatus, user, deviceLabel, logout } = useAuth();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  const navLinks = [
    { to: '/lab/planimetry', label: 'Планиметрия 2D', icon: Shapes },
    { to: '/lab/stereometry', label: 'Стереометрия 3D', icon: Box },
    { to: '/lab/graphs', label: 'Графики', icon: LineChart },
    { to: '/lab/trigonometry', label: 'Окружность', icon: Compass },
    { to: '/calculator', label: 'Калькулятор', icon: Calculator },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-primary)]/85 backdrop-blur-md">
      <div className="max-w-[1440px] mx-auto px-4 h-14 flex items-center justify-between gap-3">
        <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#10B981] to-[#06B6D4] flex items-center justify-center text-[#0B0F14] font-extrabold text-sm shadow-sm">
            M
          </div>
          <div className="leading-tight">
            <div className="text-sm font-bold tracking-tight text-[var(--text-primary)] group-hover:text-[var(--accent-emerald)] transition-colors">
              MathLab <span className="text-[var(--accent-emerald)]">ENT</span>
            </div>
            <div className="text-[10px] text-[var(--text-muted)] hidden sm:block">
              Визуальная лаборатория · ЕНТ 2026
            </div>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-1">
          {navLinks.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
                  active
                    ? 'bg-[var(--accent-emerald)]/15 text-[var(--accent-emerald)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] text-xs text-[var(--text-secondary)] transition-colors"
          >
            <Search className="w-3.5 h-3.5 text-[var(--accent-emerald)]" />
            <span className="hidden sm:inline">Поиск формул и тем...</span>
            <span className="sm:hidden">Поиск</span>
            <kbd className="hidden md:inline-block px-1.5 py-0.5 text-[10px] rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] font-mono-math">
              Ctrl K
            </kbd>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
            aria-label="Переключить тему"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {authStatus === 'authenticated' && (
            <>
              {(user?.email || deviceLabel) && (
                <span
                  className="hidden md:inline max-w-[180px] truncate text-[11px] text-[var(--text-muted)]"
                  title={user?.email ?? deviceLabel ?? undefined}
                >
                  {user?.email ?? deviceLabel}
                </span>
              )}
              <Link
                to="/account"
                className="p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent-emerald)] text-[var(--text-secondary)] hover:text-[var(--accent-emerald)] transition-colors"
                title="Личный кабинет"
                aria-label="Личный кабинет"
              >
                <UserRound className="w-4 h-4" />
              </Link>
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
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
            aria-label="Меню"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 space-y-1">
          {navLinks.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium ${
                  active
                    ? 'bg-[var(--accent-emerald)]/15 text-[var(--accent-emerald)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </Link>
            );
          })}
          <Link
            to="/account"
            onClick={() => setMobileMenuOpen(false)}
            className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium ${
              location.pathname === '/account'
                ? 'bg-[var(--accent-emerald)]/15 text-[var(--accent-emerald)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
            }`}
          >
            <UserRound className="w-4 h-4" />
            Личный кабинет
          </Link>
        </div>
      )}
    </header>
  );
};
