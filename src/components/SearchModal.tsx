import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X, ArrowRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useCurriculum } from '../context/CurriculumContext';

export const SearchModal: React.FC = () => {
  const { searchOpen, setSearchOpen } = useApp();
  const { topics, sections, searchTopics } = useCurriculum();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => inputRef.current?.focus(), 40);
    } else {
      setQuery('');
    }
  }, [searchOpen]);

  const results = useMemo(() => {
    if (!query.trim()) {
      return [
        topics.find((t) => t.id === 'stereometry-cylinder'),
        topics.find((t) => t.id === 'trigonometry-unit-circle'),
        topics.find((t) => t.id === 'planimetry-triangle-any'),
        topics.find((t) => t.id === 'functions-quadratic'),
        topics.find((t) => t.id === 'algebra-fsu'),
        topics.find((t) => t.id === 'inequalities-irrational'),
      ].filter((x): x is NonNullable<typeof x> => Boolean(x));
    }
    return searchTopics(query).slice(0, 14);
  }, [query, topics, searchTopics]);

  if (!searchOpen) return null;

  const getSectionTitle = (sectionId: string) =>
    sections.find((s) => s.id === sectionId)?.shortTitle ?? sectionId;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start justify-center pt-16 sm:pt-24 px-4"
      onClick={() => setSearchOpen(false)}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[var(--border-subtle)]">
          <Search className="w-4 h-4 text-[var(--accent-emerald)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск по темам, формулам, теоремам (например: пирамида, Виет, синус)..."
            className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setSearchOpen(false)}
            className="p-1 rounded-lg hover:bg-[var(--bg-elevated)] text-[var(--text-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[380px] overflow-y-auto p-2 space-y-1">
          <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {query.trim() ? `Найдено тем: ${results.length}` : 'Популярные темы'}
          </div>

          {results.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-[var(--text-muted)]">
              Ничего не найдено по запросу «{query}». Попробуйте другое ключевое слово.
            </div>
          ) : (
            results.map((topic) => (
              <button
                key={topic.id}
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  navigate(`/topic/${topic.id}`);
                }}
                className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-[var(--bg-elevated)] flex items-center justify-between gap-3 transition-colors group"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] px-2 py-0.5 rounded bg-[var(--accent-emerald)]/12 text-[var(--accent-emerald)] font-medium shrink-0">
                      {getSectionTitle(topic.sectionId)}
                    </span>
                    <span className="text-sm font-medium text-[var(--text-primary)] truncate">
                      {topic.title}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                    {topic.subtitle}
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--accent-emerald)] shrink-0" />
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
