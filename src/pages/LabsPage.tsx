import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Box, Calculator, Compass, LineChart, Shapes } from 'lucide-react';
import { Stereometry3DEngine } from '../components/visualizers/Stereometry3DEngine';
import { Planimetry2DEngine } from '../components/visualizers/Planimetry2DEngine';
import { FunctionGraphEngine } from '../components/visualizers/FunctionGraphEngine';
import { UnitCircleEngine } from '../components/visualizers/UnitCircleEngine';
import { FormulaCalculator } from '../components/FormulaCalculator';
import { CALCULATOR_PRESETS } from '../data/calculators';
import { useCurriculum } from '../context/CurriculumContext';

export const PlanimetryLabPage: React.FC = () => {
  const { getTopicsBySection } = useCurriculum();
  const topics = getTopicsBySection('planimetry');
  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/" className="text-xs text-[var(--text-muted)] hover:text-[var(--accent-emerald)] flex items-center gap-1 mb-1">
            <ArrowLeft className="w-3.5 h-3.5" /> На главную
          </Link>
          <h1 className="text-2xl font-extrabold text-[var(--text-primary)] flex items-center gap-2">
            <Shapes className="w-6 h-6 text-[var(--accent-emerald)]" />
            Лаборатория планиметрии (2D)
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Выберите любую плоскую фигуру, меняйте её размеры и исследуйте высоты, медианы, биссектрисы и окружности.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <Planimetry2DEngine shape="triangle-any" allowShapeSwitch />
        </div>
        <div className="lg:col-span-5 space-y-4">
          <FormulaCalculator calculatorId="calc-heron" compact />
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Все темы планиметрии (12 фигур)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {topics.map((t) => (
                <Link
                  key={t.id}
                  to={`/topic/${t.id}`}
                  className="px-2.5 py-1.5 rounded-lg text-xs bg-[var(--bg-elevated)] hover:text-[var(--accent-emerald)] flex items-center justify-between gap-1"
                >
                  <span className="truncate">{t.title}</span>
                  <ArrowRight className="w-3 h-3 shrink-0" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const StereometryLabPage: React.FC = () => {
  const { getTopicsBySection } = useCurriculum();
  const topics = getTopicsBySection('stereometry');
  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      <div>
        <Link to="/" className="text-xs text-[var(--text-muted)] hover:text-[var(--accent-emerald)] flex items-center gap-1 mb-1">
          <ArrowLeft className="w-3.5 h-3.5" /> На главную
        </Link>
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)] flex items-center gap-2">
          <Box className="w-6 h-6 text-[var(--accent-cyan)]" />
          Лаборатория стереометрии (3D)
        </h1>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
          Настоящие 3D-модели: переключайте основание (Sосн), боковую (Sбок), полную поверхность (Sполн), объём (V) и развёртки.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <Stereometry3DEngine shape="cylinder" allowShapeSwitch />
        </div>
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Все 9 объёмных тел ЕНТ
            </div>
            <div className="space-y-1">
              {topics.map((t) => (
                <Link
                  key={t.id}
                  to={`/topic/${t.id}`}
                  className="px-3 py-2 rounded-lg text-xs bg-[var(--bg-elevated)] hover:text-[var(--accent-cyan)] flex items-center justify-between gap-2"
                >
                  <span className="font-medium">{t.title}</span>
                  <span className="text-[11px] text-[var(--text-muted)] flex items-center gap-1">
                    Теория + 3D <ArrowRight className="w-3 h-3" />
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const GraphsLabPage: React.FC = () => {
  const { getTopicsBySection } = useCurriculum();
  const topics = getTopicsBySection('functions');
  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      <div>
        <Link to="/" className="text-xs text-[var(--text-muted)] hover:text-[var(--accent-emerald)] flex items-center gap-1 mb-1">
          <ArrowLeft className="w-3.5 h-3.5" /> На главную
        </Link>
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)] flex items-center gap-2">
          <LineChart className="w-6 h-6 text-[var(--accent-emerald)]" />
          Графическая лаборатория функций
        </h1>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
          Выбирайте любой тип функции, двигайте коэффициенты ползунками и исследуйте касательные и площади интегралов.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <FunctionGraphEngine preset="quadratic" allowPresetSwitch />
        </div>
        <div className="lg:col-span-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Учебные темы раздела «Функции и графики»
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {topics.map((t) => (
              <Link
                key={t.id}
                to={`/topic/${t.id}`}
                className="px-2.5 py-1.5 rounded-lg text-xs bg-[var(--bg-elevated)] hover:text-[var(--accent-emerald)] flex items-center justify-between gap-1"
              >
                <span className="truncate">{t.title}</span>
                <ArrowRight className="w-3 h-3 shrink-0" />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export const TrigLabPage: React.FC = () => {
  const { getTopicsBySection } = useCurriculum();
  const topics = getTopicsBySection('trigonometry');
  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      <div>
        <Link to="/" className="text-xs text-[var(--text-muted)] hover:text-[var(--accent-emerald)] flex items-center gap-1 mb-1">
          <ArrowLeft className="w-3.5 h-3.5" /> На главную
        </Link>
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)] flex items-center gap-2">
          <Compass className="w-6 h-6 text-[var(--accent-cyan)]" />
          Тригонометрическая единичная окружность
        </h1>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
          Вращайте точку на окружности и наблюдайте связь формул с координатами sin, cos, tg и ctg.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6">
          <UnitCircleEngine preset="general" />
        </div>
        <div className="lg:col-span-6 space-y-4">
          <FormulaCalculator calculatorId="calc-trig-deg" compact />
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Темы раздела «Тригонометрия»
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {topics.map((t) => (
                <Link
                  key={t.id}
                  to={`/topic/${t.id}`}
                  className="px-2.5 py-1.5 rounded-lg text-xs bg-[var(--bg-elevated)] hover:text-[var(--accent-cyan)] flex items-center justify-between gap-1"
                >
                  <span className="truncate">{t.title}</span>
                  <ArrowRight className="w-3 h-3 shrink-0" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const CalculatorLabPage: React.FC = () => {
  const [selectedId, setSelectedId] = useState(CALCULATOR_PRESETS[0].id);
  const [syncVals, setSyncVals] = useState<Record<string, number> | undefined>(undefined);

  const selected = useMemo(
    () => CALCULATOR_PRESETS.find((c) => c.id === selectedId) ?? CALCULATOR_PRESETS[0],
    [selectedId]
  );

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      <div>
        <Link to="/" className="text-xs text-[var(--text-muted)] hover:text-[var(--accent-emerald)] flex items-center gap-1 mb-1">
          <ArrowLeft className="w-3.5 h-3.5" /> На главную
        </Link>
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)] flex items-center gap-2">
          <Calculator className="w-6 h-6 text-[#F59E0B]" />
          Интерактивный калькулятор формул
        </h1>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
          Введите параметры: калькулятор подставит значения, покажет пошаговые вычисления, проверит ОДЗ и обновит 3D/2D-модель.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Preset Selector */}
        <div className="lg:col-span-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-1.5">
          <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Выберите формулу для расчёта
          </div>
          {CALCULATOR_PRESETS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setSelectedId(c.id);
                setSyncVals(undefined);
              }}
              className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center justify-between gap-2 ${
                selectedId === c.id
                  ? 'bg-[var(--accent-emerald)]/15 text-[var(--accent-emerald)] font-semibold'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span className="truncate">{c.title}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-muted)] shrink-0">
                {c.category}
              </span>
            </button>
          ))}
        </div>

        {/* Calculator + Synced Model */}
        <div className="lg:col-span-8 space-y-5">
          <FormulaCalculator
            calculatorId={selected.id}
            onValuesChange={(v) => setSyncVals(v)}
          />
          {selected.syncShape3D && (
            <Stereometry3DEngine shape={selected.syncShape3D} externalParams={syncVals} />
          )}
          {selected.syncShape2D && <Planimetry2DEngine shape={selected.syncShape2D} />}
        </div>
      </div>
    </div>
  );
};
