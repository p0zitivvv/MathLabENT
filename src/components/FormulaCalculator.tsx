import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, AlertCircle } from 'lucide-react';
import { CALCULATOR_PRESETS } from '../data/calculators';
import { MathTex } from './MathTex';

interface FormulaCalculatorProps {
  calculatorId: string;
  onValuesChange?: (values: Record<string, number>) => void;
  compact?: boolean;
}

export const FormulaCalculator: React.FC<FormulaCalculatorProps> = ({
  calculatorId,
  onValuesChange,
  compact = false,
}) => {
  const preset = useMemo(
    () => CALCULATOR_PRESETS.find((c) => c.id === calculatorId) ?? CALCULATOR_PRESETS[0],
    [calculatorId]
  );

  const [values, setValues] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    preset.inputs.forEach((inp) => {
      init[inp.key] = inp.defaultValue;
    });
    return init;
  });

  useEffect(() => {
    const init: Record<string, number> = {};
    preset.inputs.forEach((inp) => {
      init[inp.key] = inp.defaultValue;
    });
    setValues(init);
    onValuesChange?.(init);
  }, [preset]);

  const handleChange = (key: string, num: number) => {
    const safeNum = Number.isFinite(num) ? num : 0;
    const next = { ...values, [key]: safeNum };
    setValues(next);
    onValuesChange?.(next);
  };

  const output = useMemo(() => preset.compute(values), [preset, values]);

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Calculator className="w-4 h-4 text-[var(--accent-cyan)]" />
          <span className="text-xs font-semibold text-[var(--text-primary)]">
            Калькулятор формулы: {preset.title}
          </span>
        </div>
        <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--accent-emerald)]/10 text-[var(--accent-emerald)] font-medium">
          {preset.category}
        </span>
      </div>

      <div className={compact ? 'p-3.5 space-y-3' : 'p-5 space-y-4'}>
        <div className="rounded-lg p-3 bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
          <MathTex latex={preset.formulaLatex} block />
        </div>

        {/* Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {preset.inputs.map((inp) => {
            const val = values[inp.key] ?? inp.defaultValue;
            return (
              <div
                key={inp.key}
                className="rounded-lg p-2.5 bg-[var(--bg-elevated)]/60 border border-[var(--border-subtle)] space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs text-[var(--text-secondary)]">
                    {inp.label}{' '}
                    <span className="font-mono-math font-semibold text-[var(--text-primary)]">
                      ({inp.symbol})
                    </span>
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      step={inp.step}
                      value={val}
                      onChange={(e) => handleChange(inp.key, parseFloat(e.target.value))}
                      className="w-16 px-1.5 py-0.5 text-right text-xs font-mono-math rounded bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[var(--accent-emerald)] focus:outline-none focus:border-[var(--accent-emerald)]"
                    />
                    {inp.unit && (
                      <span className="text-[11px] text-[var(--text-muted)]">{inp.unit}</span>
                    )}
                  </div>
                </div>
                <input
                  type="range"
                  className="w-full math-slider"
                  min={inp.min}
                  max={inp.max}
                  step={inp.step}
                  value={Math.min(inp.max, Math.max(inp.min, val))}
                  onChange={(e) => handleChange(inp.key, parseFloat(e.target.value))}
                />
              </div>
            );
          })}
        </div>

        {/* Step-by-step output */}
        {output.error ? (
          <div className="rounded-lg p-3 bg-rose-500/10 border border-rose-500/30 flex items-start gap-2 text-xs text-rose-400">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{output.error}</span>
          </div>
        ) : (
          <div className="space-y-2">
            {output.steps.map((step, i) => (
              <div
                key={i}
                className="rounded-lg px-3 py-2 bg-[var(--bg-elevated)]/70 border border-[var(--border-subtle)]"
              >
                <div className="text-[11px] font-medium text-[var(--text-secondary)] mb-0.5">
                  {step.label}
                </div>
                <div className="text-xs overflow-x-auto">
                  <MathTex latex={step.latex} />
                </div>
              </div>
            ))}
            <div className="rounded-lg px-3.5 py-2.5 bg-[var(--accent-emerald)]/10 border border-[var(--accent-emerald)]/35">
              <div className="text-[10px] uppercase tracking-wider font-semibold text-[var(--accent-emerald)] mb-1">
                Итоговый результат
              </div>
              <div className="text-sm overflow-x-auto">
                <MathTex latex={output.resultLatex} />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
