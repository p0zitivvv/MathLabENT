import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BookOpen,
  Box,
  Calculator,
  Clock,
  Compass,
  LineChart,
  Search,
  Shapes,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useCurriculum } from '../context/CurriculumContext';
import type { SectionId } from '../types/math';

export const HomePage: React.FC = () => {
  const { recentTopicIds } = useApp();
  const { sections: SECTIONS, topics: ALL_TOPICS, getTopicById, getTopicsBySection, searchTopics } =
    useCurriculum();
  const [query, setQuery] = useState('');
  const [expandedSection, setExpandedSection] = useState<SectionId | null>('stereometry');

  const recentTopics = useMemo(
    () =>
      recentTopicIds
        .map((id) => getTopicById(id))
        .filter((t): t is NonNullable<typeof t> => Boolean(t)),
    [recentTopicIds, getTopicById]
  );

  const searchResults = useMemo(() => {
    if (!query.trim()) return [];
    return searchTopics(query).slice(0, 10);
  }, [query, searchTopics]);

  const featuredLabs = [
    {
      to: '/lab/stereometry',
      title: 'Стереометрия 3D',
      desc: 'Вращайте куб, пирамиду, цилиндр, конус, шар. Сравнивайте Sосн, Sбок, Sполн и развёртки.',
      icon: Box,
      accent: '#06B6D4',
      tag: '9 3D-моделей',
    },
    {
      to: '/lab/planimetry',
      title: 'Планиметрия 2D',
      desc: 'Интерактивные чертежи треугольников, четырёхугольников, круга, сектора и сегмента.',
      icon: Shapes,
      accent: '#10B981',
      tag: '12 фигур',
    },
    {
      to: '/lab/graphs',
      title: 'Графики функций',
      desc: 'Параметры в реальном времени: парабола, синусоида, касательная и интеграл.',
      icon: LineChart,
      accent: '#10B981',
      tag: '19 графиков',
    },
    {
      to: '/lab/trigonometry',
      title: 'Единичная окружность',
      desc: 'Вращайте угол и наблюдайте sin, cos, tg, ctg, формулы приведения и дуги неравенств.',
      icon: Compass,
      accent: '#06B6D4',
      tag: 'Интерактив',
    },
    {
      to: '/calculator',
      title: 'Калькулятор формул',
      desc: 'Пошаговая подстановка чисел, проверка ОДЗ и автоматический пересчёт единиц.',
      icon: Calculator,
      accent: '#F59E0B',
      tag: '12 модулей',
    },
  ];

  return (
    <div className="max-w-[1440px] mx-auto px-4 py-6 lg:py-8">
      <div className="flex flex-col lg:flex-row gap-8">
        {/* Left Sidebar Navigation (Desktop) */}
        <aside className="hidden lg:block w-64 shrink-0">
          <div className="sticky top-20 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-3">
            <div className="px-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Навигация по разделам
            </div>
            <div className="space-y-1 max-h-[calc(100vh-140px)] overflow-y-auto pr-1">
              {SECTIONS.map((sec) => {
                const topics = getTopicsBySection(sec.id);
                const firstTopic = topics[0];
                return (
                  <Link
                    key={sec.id}
                    to={firstTopic ? `/topic/${firstTopic.id}` : '/'}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors group"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <span className="font-mono-math text-[10px] w-5 h-5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-muted)] group-hover:text-[var(--accent-emerald)]">
                        {sec.number}
                      </span>
                      <span className="truncate font-medium">{sec.shortTitle}</span>
                    </span>
                    <span className="text-[10px] text-[var(--text-muted)] shrink-0">
                      {topics.length}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 min-w-0 space-y-10">
          {/* Hero */}
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="relative rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] math-grid-bg p-6 sm:p-8 overflow-hidden"
          >
            <div className="max-w-2xl space-y-4">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[var(--accent-emerald)]/12 border border-[var(--accent-emerald)]/25 text-[11px] font-medium text-[var(--accent-emerald)]">
                <BookOpen className="w-3.5 h-3.5" />
                Интерактивный учебник и 2D/3D-энциклопедия · ЕНТ 2026
              </div>

              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--text-primary)]">
                MathLab <span className="text-[var(--accent-emerald)]">ENT</span>
              </h1>

              <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
                Не зазубривайте формулы вслепую — понимайте, как они работают. Исследуйте{' '}
                <strong className="text-[var(--text-primary)] font-semibold">{ALL_TOPICS.length} темы</strong>{' '}
                по всем 10 разделам ЕНТ: живые графики, единичная окружность, 2D-чертежи, настоящие 3D-модели с развёртками и пошаговые калькуляторы.
              </p>

              {/* Inline Search */}
              <div className="relative pt-1">
                <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-primary)] focus-within:border-[var(--accent-emerald)] transition-colors">
                  <Search className="w-4 h-4 text-[var(--accent-emerald)] shrink-0" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Найти формулу или тему (например: теорема Виета, конус, логарифм, Герон)..."
                    className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                  />
                </div>

                {searchResults.length > 0 && (
                  <div className="mt-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl divide-y divide-[var(--border-subtle)] overflow-hidden">
                    {searchResults.map((t) => (
                      <Link
                        key={t.id}
                        to={`/topic/${t.id}`}
                        className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-[var(--bg-elevated)] transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                            {t.title}
                          </div>
                          <div className="text-xs text-[var(--text-muted)] truncate">
                            {t.subtitle}
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[var(--accent-emerald)] shrink-0" />
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </motion.section>

          {/* Interactive Labs Quick Access */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Интерактивные лаборатории
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
              {featuredLabs.map((lab) => {
                const Icon = lab.icon;
                return (
                  <Link
                    key={lab.to}
                    to={lab.to}
                    className="group rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent-emerald)]/50 p-4 flex flex-col justify-between gap-3 transition-all hover:-translate-y-0.5"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div
                          className="w-9 h-9 rounded-lg flex items-center justify-center border border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
                          style={{ color: lab.accent }}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className="text-[10px] font-mono-math px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                          {lab.tag}
                        </span>
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-emerald)] transition-colors">
                          {lab.title}
                        </h3>
                        <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                          {lab.desc}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 text-xs font-medium text-[var(--accent-emerald)]">
                      Открыть <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>

          {/* Recently Opened Topics */}
          {recentTopics.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <Clock className="w-4 h-4 text-[var(--accent-cyan)]" />
                Недавно открытые темы
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                {recentTopics.slice(0, 4).map((topic) => {
                  const sec = SECTIONS.find((s) => s.id === topic.sectionId);
                  return (
                    <Link
                      key={topic.id}
                      to={`/topic/${topic.id}`}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent-cyan)]/50 p-3.5 space-y-1.5 transition-colors group"
                    >
                      <div className="text-[10px] font-medium text-[var(--accent-cyan)]">
                        {sec?.shortTitle}
                      </div>
                      <div className="text-sm font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-cyan)] transition-colors truncate">
                        {topic.title}
                      </div>
                      <div className="text-xs text-[var(--text-muted)] line-clamp-2">
                        {topic.subtitle}
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          {/* Full 10-Section Curriculum Catalog */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Каталог всех 10 разделов программы ЕНТ
              </h2>
              <span className="text-xs text-[var(--text-muted)] font-mono-math">
                Всего тем: {ALL_TOPICS.length}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {SECTIONS.map((sec) => {
                const topics = getTopicsBySection(sec.id);
                const isOpen = expandedSection === sec.id;
                return (
                  <div
                    key={sec.id}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden flex flex-col"
                  >
                    <div className="p-4 sm:p-5 space-y-3 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div
                            className="w-9 h-9 rounded-xl font-mono-math font-bold text-sm flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: `${sec.accentColor}1A`,
                              color: sec.accentColor,
                              border: `1px solid ${sec.accentColor}40`,
                            }}
                          >
                            {sec.number}
                          </div>
                          <div>
                            <h3 className="text-base font-bold text-[var(--text-primary)]">
                              {sec.title}
                            </h3>
                            <span className="text-[11px] font-mono-math text-[var(--text-muted)]">
                              {topics.length} тем с визуализацией
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setExpandedSection(isOpen ? null : sec.id)}
                          className="p-1.5 rounded-lg hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                          title={isOpen ? 'Свернуть список' : 'Показать все темы'}
                        >
                          {isOpen ? (
                            <ChevronDown className="w-4 h-4" />
                          ) : (
                            <ChevronRight className="w-4 h-4" />
                          )}
                        </button>
                      </div>

                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        {sec.description}
                      </p>

                      {/* Preview chips or full topic list */}
                      {isOpen ? (
                        <div className="pt-2 space-y-1 border-t border-[var(--border-subtle)]">
                          {topics.map((t) => (
                            <Link
                              key={t.id}
                              to={`/topic/${t.id}`}
                              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] transition-colors group"
                            >
                              <span className="truncate">
                                <span className="font-mono-math text-[var(--text-muted)] mr-1.5">
                                  {sec.number}.{t.order}
                                </span>
                                {t.title}
                              </span>
                              <ArrowRight className="w-3.5 h-3.5 text-[var(--text-muted)] group-hover:text-[var(--accent-emerald)] shrink-0" />
                            </Link>
                          ))}
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {topics.slice(0, 4).map((t) => (
                            <Link
                              key={t.id}
                              to={`/topic/${t.id}`}
                              className="px-2.5 py-1 rounded-lg text-[11px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent-emerald)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                            >
                              {t.title}
                            </Link>
                          ))}
                          {topics.length > 4 && (
                            <button
                              type="button"
                              onClick={() => setExpandedSection(sec.id)}
                              className="px-2.5 py-1 rounded-lg text-[11px] text-[var(--accent-emerald)] hover:underline"
                            >
                              + ещё {topics.length - 4}
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="px-4 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 flex justify-between items-center">
                      <Link
                        to={`/topic/${topics[0]?.id ?? ''}`}
                        className="text-xs font-medium text-[var(--accent-emerald)] hover:underline flex items-center gap-1"
                      >
                        Начать раздел <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => setExpandedSection(isOpen ? null : sec.id)}
                        className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        {isOpen ? 'Скрыть темы' : 'Все темы'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </main>
      </div>
    </div>
  );
};
