import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Eye,
  Lightbulb,
  ListTree,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useCurriculum } from '../context/CurriculumContext';
import { MathTex, RichMathText } from '../components/MathTex';
import { VisualizationHost } from '../components/visualizers/VisualizationHost';
import { FormulaCalculator } from '../components/FormulaCalculator';
import type { SectionId } from '../types/math';

export const TopicPage: React.FC = () => {
  const { topicId } = useParams<{ topicId: string }>();
  const { recordTopicVisit, activeHighlight, setActiveHighlight } = useApp();
  const { sections: SECTIONS, topics: ALL_TOPICS, getTopicById, getTopicsBySection, loading } =
    useCurriculum();

  const topic = useMemo(
    () => (topicId ? getTopicById(topicId) : undefined) ?? ALL_TOPICS[0],
    [topicId, getTopicById, ALL_TOPICS]
  );

  const section = useMemo(
    () => (topic ? SECTIONS.find((s) => s.id === topic.sectionId) : undefined) ?? SECTIONS[0],
    [topic, SECTIONS]
  );

  const [openSection, setOpenSection] = useState<SectionId>(topic?.sectionId ?? 'algebra');
  const [mobileTab, setMobileTab] = useState<'textbook' | 'visual' | 'topics'>('textbook');
  const [calcSyncParams, setCalcSyncParams] = useState<Record<string, number> | undefined>(undefined);

  useEffect(() => {
    if (!topic) return;
    setOpenSection(topic.sectionId);
    setActiveHighlight(null);
    setCalcSyncParams(undefined);
    setMobileTab('textbook');
    recordTopicVisit(topic.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [topic?.id, topic?.sectionId, recordTopicVisit, setActiveHighlight]);

  const currentIdx = topic ? ALL_TOPICS.findIndex((t) => t.id === topic.id) : -1;
  const prevTopic = currentIdx > 0 ? ALL_TOPICS[currentIdx - 1] : null;
  const nextTopic = currentIdx >= 0 && currentIdx < ALL_TOPICS.length - 1 ? ALL_TOPICS[currentIdx + 1] : null;

  const relatedTopics = useMemo(
    () =>
      topic
        ? topic.relatedTopicIds
            .map((id) => getTopicById(id))
            .filter((t): t is NonNullable<typeof t> => Boolean(t))
        : [],
    [topic, getTopicById]
  );

  if (loading || !topic || !section) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 py-16 text-center text-sm text-[var(--text-muted)]">
        Загрузка учебных материалов...
      </div>
    );
  }

  const SidebarTree = (
    <div className="space-y-1.5">
      {SECTIONS.map((sec) => {
        const list = getTopicsBySection(sec.id);
        const isOpen = openSection === sec.id;
        return (
          <div key={sec.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenSection(isOpen ? ('' as SectionId) : sec.id)}
              className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-elevated)] transition-colors"
            >
              <span className="flex items-center gap-2 min-w-0">
                <span className="font-mono-math text-[10px] w-5 h-5 rounded bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--accent-emerald)] shrink-0">
                  {sec.number}
                </span>
                <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                  {sec.shortTitle}
                </span>
              </span>
              {isOpen ? (
                <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
              )}
            </button>
            {isOpen && (
              <div className="px-1.5 pb-2 space-y-0.5 border-t border-[var(--border-subtle)] pt-1.5">
                {list.map((t) => {
                  const active = t.id === topic.id;
                  return (
                    <Link
                      key={t.id}
                      to={`/topic/${t.id}`}
                      onClick={() => setMobileTab('textbook')}
                      className={`block px-2.5 py-1.5 rounded-lg text-xs transition-colors truncate ${
                        active
                          ? 'bg-[var(--accent-emerald)]/15 text-[var(--accent-emerald)] font-semibold'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                      }`}
                    >
                      {sec.number}.{t.order} {t.title}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="max-w-[1440px] mx-auto px-4 py-4 lg:py-6">
      {/* Mobile Tab Switcher */}
      <div className="xl:hidden sticky top-14 z-30 -mx-4 px-4 py-2 mb-4 bg-[var(--bg-primary)]/95 backdrop-blur-md border-b border-[var(--border-subtle)] flex gap-1.5">
        <button
          type="button"
          onClick={() => setMobileTab('textbook')}
          className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 border ${
            mobileTab === 'textbook'
              ? 'bg-[var(--accent-emerald)]/15 border-[var(--accent-emerald)] text-[var(--accent-emerald)]'
              : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          Учебник
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('visual')}
          className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 border ${
            mobileTab === 'visual'
              ? 'bg-[var(--accent-cyan)]/15 border-[var(--accent-cyan)] text-[var(--accent-cyan)]'
              : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
          }`}
        >
          <Eye className="w-3.5 h-3.5" />
          Визуализация
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('topics')}
          className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 border ${
            mobileTab === 'topics'
              ? 'bg-[var(--bg-elevated)] border-[var(--border-strong)] text-[var(--text-primary)]'
              : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
          }`}
        >
          <ListTree className="w-3.5 h-3.5" />
          Темы
        </button>
      </div>

      {/* 3-Column Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Navigation */}
        <aside
          className={`xl:col-span-3 xl:sticky xl:top-20 xl:max-h-[calc(100vh-100px)] xl:overflow-y-auto xl:pr-1 ${
            mobileTab === 'topics' ? 'block' : 'hidden xl:block'
          }`}
        >
          <div className="mb-3 flex items-center justify-between px-1">
            <Link to="/" className="text-xs text-[var(--text-muted)] hover:text-[var(--accent-emerald)] flex items-center gap-1">
              <ArrowLeft className="w-3.5 h-3.5" /> Все разделы
            </Link>
            <span className="text-[11px] font-mono-math text-[var(--text-muted)]">
              {currentIdx + 1} / {ALL_TOPICS.length}
            </span>
          </div>
          {SidebarTree}
        </aside>

        {/* CENTER COLUMN: 10-Part Unified Textbook */}
        <article
          className={`xl:col-span-5 space-y-6 min-w-0 ${
            mobileTab === 'textbook' ? 'block' : 'hidden xl:block'
          }`}
        >
          {/* 1. Название темы и введение */}
          <header className="space-y-2 pb-4 border-b border-[var(--border-subtle)]">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-0.5 rounded-full bg-[var(--accent-emerald)]/12 text-[var(--accent-emerald)] font-medium">
                Раздел {section.number}. {section.title}
              </span>
              <span className="text-[var(--text-muted)] font-mono-math">
                Тема {section.number}.{topic.order}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-primary)]">
              {topic.title}
            </h1>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              {topic.subtitle}
            </p>
          </header>

          {/* 2. Теория */}
          <section className="space-y-3">
            <SectionHeading number="01" title="Теория простыми словами" />
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3 text-sm text-[var(--text-secondary)] leading-relaxed">
              {topic.theory.map((para, idx) => (
                <p key={idx}>
                  <RichMathText text={para} />
                </p>
              ))}
            </div>
          </section>

          {/* 3. Основные формулы */}
          <section className="space-y-3">
            <SectionHeading number="02" title="Основные формулы и их смысл" />
            <div className="space-y-3">
              {topic.formulas.map((fm) => {
                const isHighlighted = Boolean(fm.highlightKey && activeHighlight === fm.highlightKey);
                return (
                  <div
                    key={fm.id}
                    onMouseEnter={() => fm.highlightKey && setActiveHighlight(fm.highlightKey)}
                    onClick={() => fm.highlightKey && setActiveHighlight(fm.highlightKey)}
                    className={`rounded-2xl border p-4 sm:p-5 transition-all ${
                      fm.highlightKey ? 'cursor-pointer' : ''
                    } ${
                      isHighlighted
                        ? 'border-[var(--accent-emerald)] bg-[var(--accent-emerald)]/8 shadow-sm'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-cyan)]">
                        {fm.title}
                      </h3>
                      {fm.highlightKey && (
                        <span className="text-[10px] px-2 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--accent-emerald)] flex items-center gap-1">
                          <Sparkles className="w-3 h-3" /> Подсветить на модели
                        </span>
                      )}
                    </div>
                    <div className="rounded-xl bg-[var(--bg-elevated)]/80 border border-[var(--border-subtle)] px-3 py-2.5 my-2">
                      <MathTex latex={fm.latex} block />
                    </div>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                      <RichMathText text={fm.explanation} />
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 4. Обозначения */}
          <section className="space-y-3">
            <SectionHeading number="03" title="Обозначения переменных" />
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)] overflow-hidden">
              {topic.notations.map((n, i) => (
                <div key={i} className="px-4 py-2.5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono-math text-sm font-semibold px-2 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--accent-emerald)] shrink-0">
                      {n.symbol}
                    </span>
                    <span className="text-xs sm:text-sm text-[var(--text-secondary)]">
                      {n.meaning}
                    </span>
                  </div>
                  {n.unit && (
                    <span className="text-[11px] font-mono-math px-2 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-muted)] shrink-0">
                      {n.unit}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* 5. Встроенный интерактивный калькулятор формулы (если есть) */}
          {topic.calculatorId && (
            <section className="space-y-3">
              <SectionHeading number="04" title="Интерактивный расчёт по формуле" />
              <FormulaCalculator
                calculatorId={topic.calculatorId}
                onValuesChange={(vals) => setCalcSyncParams(vals)}
              />
            </section>
          )}

          {/* 6. Как применять формулу */}
          <section className="space-y-3">
            <SectionHeading
              number={topic.calculatorId ? '05' : '04'}
              title="Как применять формулу (алгоритм)"
            />
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-2.5">
              {topic.algorithm.map((step, i) => (
                <div key={i} className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[var(--accent-emerald)]/15 text-[var(--accent-emerald)] font-mono-math text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {i + 1}
                  </span>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                    <RichMathText text={step} />
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* 7. Разобранный пример */}
          <section className="space-y-3">
            <SectionHeading
              number={topic.calculatorId ? '06' : '05'}
              title="Разобранный пример с решением по шагам"
            />
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
              <div className="p-4 sm:p-5 bg-[var(--bg-elevated)]/60 border-b border-[var(--border-subtle)]">
                <div className="text-[10px] uppercase tracking-wider font-semibold text-[var(--accent-cyan)] mb-1">
                  Задача
                </div>
                <div className="text-sm font-medium text-[var(--text-primary)]">
                  <RichMathText text={topic.example.problem} />
                </div>
              </div>

              <div className="p-4 sm:p-5 space-y-3">
                {topic.example.steps.map((st, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-3.5 space-y-1.5"
                  >
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      Шаг {idx + 1}. {st.title}
                    </div>
                    {st.formula && (
                      <div className="overflow-x-auto py-1">
                        <MathTex latex={st.formula} block />
                      </div>
                    )}
                    <div className="text-xs text-[var(--text-secondary)]">
                      <RichMathText text={st.explanation} />
                    </div>
                  </div>
                ))}

                <div className="rounded-xl p-3.5 bg-[var(--accent-emerald)]/10 border border-[var(--accent-emerald)]/30 flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[var(--accent-emerald)] shrink-0" />
                  <div className="text-sm font-semibold text-[var(--text-primary)]">
                    Ответ: <RichMathText text={topic.example.answer} />
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 8. Важные свойства (ОДЗ, ограничения, единицы измерения) */}
          <section className="space-y-3">
            <SectionHeading
              number={topic.calculatorId ? '07' : '06'}
              title="Важные свойства и ограничения (ОДЗ)"
            />
            <div className="rounded-2xl border border-[var(--accent-cyan)]/25 bg-[var(--accent-cyan)]/5 p-5 space-y-2">
              {topic.properties.map((prop, i) => (
                <div key={i} className="flex items-start gap-2.5 text-xs sm:text-sm text-[var(--text-secondary)]">
                  <Lightbulb className="w-4 h-4 text-[var(--accent-cyan)] shrink-0 mt-0.5" />
                  <span>
                    <RichMathText text={prop} />
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* 9. Типичные ошибки */}
          <section className="space-y-3">
            <SectionHeading
              number={topic.calculatorId ? '08' : '07'}
              title="Типичные ошибки — как не ошибиться на ЕНТ"
            />
            <div className="space-y-2.5">
              {topic.commonMistakes.map((m, i) => (
                <div
                  key={i}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="rounded-xl p-2.5 bg-rose-500/10 border border-rose-500/25">
                      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase text-rose-400 mb-1">
                        <XCircle className="w-3.5 h-3.5" /> Неверно
                      </div>
                      <div className="text-xs overflow-x-auto">
                        <MathTex latex={m.wrong} />
                      </div>
                    </div>
                    <div className="rounded-xl p-2.5 bg-emerald-500/10 border border-emerald-500/25">
                      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase text-emerald-400 mb-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Верно
                      </div>
                      <div className="text-xs overflow-x-auto">
                        <MathTex latex={m.right} />
                      </div>
                    </div>
                  </div>
                  <div className="flex items-start gap-2 text-xs text-[var(--text-secondary)] pt-1">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                    <span>{m.why}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 10. Связанные формулы и темы */}
          {relatedTopics.length > 0 && (
            <section className="space-y-3">
              <SectionHeading
                number={topic.calculatorId ? '09' : '08'}
                title="Связанные темы и формулы"
              />
              <div className="flex flex-wrap gap-2">
                {relatedTopics.map((rt) => (
                  <Link
                    key={rt.id}
                    to={`/topic/${rt.id}`}
                    className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent-emerald)] text-xs font-medium text-[var(--text-primary)] flex items-center gap-1.5 transition-colors"
                  >
                    {rt.title} <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-emerald)]" />
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Previous / Next Topic Bar */}
          <nav className="pt-6 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3">
            {prevTopic ? (
              <Link
                to={`/topic/${prevTopic.id}`}
                className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] p-3 transition-colors"
              >
                <div className="text-[10px] text-[var(--text-muted)] flex items-center gap-1">
                  <ArrowLeft className="w-3 h-3" /> Предыдущая тема
                </div>
                <div className="text-xs font-semibold text-[var(--text-primary)] truncate mt-0.5">
                  {prevTopic.title}
                </div>
              </Link>
            ) : (
              <div className="flex-1" />
            )}

            {nextTopic ? (
              <Link
                to={`/topic/${nextTopic.id}`}
                className="flex-1 text-right rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent-emerald)] p-3 transition-colors"
              >
                <div className="text-[10px] text-[var(--accent-emerald)] flex items-center justify-end gap-1">
                  Следующая тема <ArrowRight className="w-3 h-3" />
                </div>
                <div className="text-xs font-semibold text-[var(--text-primary)] truncate mt-0.5">
                  {nextTopic.title}
                </div>
              </Link>
            ) : (
              <div className="flex-1" />
            )}
          </nav>
        </article>

        {/* RIGHT COLUMN: Sticky Interactive Visualization + Quick Tips */}
        <aside
          className={`xl:col-span-4 xl:sticky xl:top-20 space-y-4 ${
            mobileTab === 'visual' ? 'block' : 'hidden xl:block'
          }`}
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-emerald)]">
                Интерактивная визуализация
              </span>
              <span className="text-[11px] text-[var(--text-muted)] truncate max-w-[200px]">
                {topic.visualization.title}
              </span>
            </div>
            <VisualizationHost config={topic.visualization} externalParams={calcSyncParams} />
          </div>

          {/* Quick Reference Box */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2.5">
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              Быстрые обозначения и подсказки
            </div>
            <div className="space-y-1.5">
              {topic.notations.slice(0, 4).map((n, i) => (
                <div key={i} className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-mono-math font-semibold text-[var(--accent-cyan)] shrink-0">
                    {n.symbol}
                  </span>
                  <span className="text-[var(--text-secondary)] text-right truncate">
                    {n.meaning}
                  </span>
                </div>
              ))}
            </div>
            {topic.properties[0] && (
              <div className="pt-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                <RichMathText text={topic.properties[0]} />
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};

const SectionHeading: React.FC<{ number: string; title: string }> = ({ number, title }) => (
  <div className="flex items-center gap-2.5">
    <span className="font-mono-math text-[11px] font-bold px-2 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--accent-emerald)]">
      {number}
    </span>
    <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">{title}</h2>
  </div>
);
