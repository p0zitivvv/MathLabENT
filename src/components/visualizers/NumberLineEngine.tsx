import React, { useMemo, useState } from 'react';
import type { NumberLinePreset } from '../../types/math';

interface NumberLineEngineProps {
  preset: NumberLinePreset;
}

function fmt(n: number): string {
  const r = Math.round(n * 100) / 100;
  return Number.isInteger(r) ? String(r) : r.toFixed(2);
}

export const NumberLineEngine: React.FC<NumberLineEngineProps> = ({ preset }) => {
  const [a, setA] = useState(1);
  const [b, setB] = useState(3);
  const [c, setC] = useState(-2);
  const [strict, setStrict] = useState(true);
  const [signDir, setSignDir] = useState<'gt' | 'lt'>('gt'); // > or <

  const data = useMemo(() => {
    const minX = -6;
    const maxX = 6;
    type PointMark = { x: number; filled: boolean; label: string; isOdz?: boolean };
    type IntervalSeg = { from: number; to: number; sign?: '+' | '−'; active: boolean };
    let expression = '';
    let odzNote = 'x ∈ (−∞; +∞)';
    let answer = '';
    let points: PointMark[] = [];
    let segments: IntervalSeg[] = [];
    let odzRange: [number, number] | null = null;

    if (preset === 'linear-ineq') {
      const k = a === 0 ? 1 : a;
      const root = -c / k;
      const sym = signDir === 'gt' ? (strict ? '>' : '≥') : strict ? '<' : '≤';
      expression = `${fmt(k)}x ${c >= 0 ? '+' : '−'} ${fmt(Math.abs(c))} ${sym} 0`;
      const isRight = (signDir === 'gt' && k > 0) || (signDir === 'lt' && k < 0);
      points = [{ x: root, filled: !strict, label: fmt(root) }];
      segments = [
        { from: minX, to: root, sign: k > 0 ? '−' : '+', active: !isRight },
        { from: root, to: maxX, sign: k > 0 ? '+' : '−', active: isRight },
      ];
      const br = strict ? '(' : '[';
      const brR = strict ? ')' : ']';
      answer = isRight ? `x ∈ ${br}${fmt(root)}; +∞)` : `x ∈ (−∞; ${fmt(root)}${brR}`;
    } else if (preset === 'quadratic-ineq') {
      const r1 = Math.min(c, b);
      const r2 = Math.max(c, b);
      const lead = a >= 0 ? 1 : -1;
      const sym = signDir === 'gt' ? (strict ? '>' : '≥') : strict ? '<' : '≤';
      expression = `${lead < 0 ? '−' : ''}(x − (${fmt(r1)}))(x − (${fmt(r2)})) ${sym} 0`;
      const wantPlus = signDir === 'gt';
      const sLeft: '+' | '−' = lead > 0 ? '+' : '−';
      const sMid: '+' | '−' = lead > 0 ? '−' : '+';
      const sRight: '+' | '−' = lead > 0 ? '+' : '−';
      if (Math.abs(r1 - r2) < 0.05) {
        points = [{ x: r1, filled: !strict, label: fmt(r1) }];
        const active = (sLeft === '+' && wantPlus) || (sLeft === '−' && !wantPlus);
        segments = [
          { from: minX, to: r1, sign: sLeft, active },
          { from: r1, to: maxX, sign: sRight, active },
        ];
        answer = active
          ? strict
            ? `x ∈ (−∞; ${fmt(r1)}) ∪ (${fmt(r1)}; +∞)`
            : 'x ∈ (−∞; +∞)'
          : strict
          ? 'Нет решений (∅)'
          : `x = ${fmt(r1)}`;
      } else {
        points = [
          { x: r1, filled: !strict, label: fmt(r1) },
          { x: r2, filled: !strict, label: fmt(r2) },
        ];
        const actOut = (sLeft === '+' && wantPlus) || (sLeft === '−' && !wantPlus);
        const actMid = (sMid === '+' && wantPlus) || (sMid === '−' && !wantPlus);
        segments = [
          { from: minX, to: r1, sign: sLeft, active: actOut },
          { from: r1, to: r2, sign: sMid, active: actMid },
          { from: r2, to: maxX, sign: sRight, active: actOut },
        ];
        const bl = strict ? '(' : '[';
        const br = strict ? ')' : ']';
        answer = actMid
          ? `x ∈ ${bl}${fmt(r1)}; ${fmt(r2)}${br}`
          : `x ∈ (−∞; ${fmt(r1)}${br} ∪ ${bl}${fmt(r2)}; +∞)`;
      }
    } else if (preset === 'interval-method' || preset === 'rational-ineq') {
      const r1 = Math.min(-2, c);
      const r2 = 0.5;
      const r3 = Math.max(2, b);
      const sorted = [r1, r2, r3].sort((x, y) => x - y);
      const sym = signDir === 'gt' ? (strict ? '>' : '≥') : strict ? '<' : '≤';
      if (preset === 'rational-ineq') {
        expression = `(x − ${fmt(sorted[0])})(x − ${fmt(sorted[2])}) / (x − ${fmt(sorted[1])}) ${sym} 0`;
        odzNote = `ОДЗ: x ≠ ${fmt(sorted[1])} (знаменатель выколот всегда!)`;
      } else {
        expression = `(x − ${fmt(sorted[0])})(x − ${fmt(sorted[1])})(x − ${fmt(sorted[2])}) ${sym} 0`;
      }
      points = sorted.map((x, idx) => ({
        x,
        filled: preset === 'rational-ineq' && idx === 1 ? false : !strict,
        label: fmt(x),
      }));
      const wantPlus = signDir === 'gt';
      // 4 intervals: signs from left to right: -, +, -, +
      const signs: ('−' | '+')[] = ['−', '+', '−', '+'];
      const bounds = [minX, ...sorted, maxX];
      segments = signs.map((s, i) => ({
        from: bounds[i],
        to: bounds[i + 1],
        sign: s,
        active: (s === '+' && wantPlus) || (s === '−' && !wantPlus),
      }));
      const parts: string[] = [];
      segments.forEach((seg, i) => {
        if (!seg.active) return;
        const leftOpen = i === 0 ? '(' : points[i - 1].filled ? '[' : '(';
        const rightOpen = i === segments.length - 1 ? ')' : points[i].filled ? ']' : ')';
        const lStr = i === 0 ? '−∞' : fmt(seg.from);
        const rStr = i === segments.length - 1 ? '+∞' : fmt(seg.to);
        parts.push(`${leftOpen}${lStr}; ${rStr}${rightOpen}`);
      });
      answer = `x ∈ ${parts.join(' ∪ ')}`;
    } else if (preset === 'irrational-ineq') {
      // sqrt(x - c) > b (or < b), with b >= 0
      const shift = Math.max(-4, Math.min(2, c));
      const rhs = Math.max(0.5, Math.min(2.5, Math.abs(b)));
      const bound = shift + rhs * rhs;
      const sym = signDir === 'gt' ? (strict ? '>' : '≥') : strict ? '<' : '≤';
      expression = `√(x ${shift >= 0 ? '−' : '+'} ${fmt(Math.abs(shift))}) ${sym} ${fmt(rhs)}`;
      odzNote = `ОДЗ: x ≥ ${fmt(shift)} (подкоренное выражение ≥ 0)`;
      odzRange = [shift, maxX];
      if (signDir === 'gt') {
        points = [
          { x: shift, filled: true, label: `${fmt(shift)} (ОДЗ)`, isOdz: true },
          { x: bound, filled: !strict, label: fmt(bound) },
        ];
        segments = [
          { from: shift, to: bound, active: false },
          { from: bound, to: maxX, active: true },
        ];
        answer = bound <= maxX ? `x ∈ ${strict ? '(' : '['}${fmt(bound)}; +∞)` : `x ∈ (${fmt(bound)}; +∞)`;
      } else {
        points = [
          { x: shift, filled: true, label: fmt(shift) },
          { x: bound, filled: !strict, label: fmt(bound) },
        ];
        segments = [{ from: shift, to: bound, active: true }];
        answer = `x ∈ [${fmt(shift)}; ${fmt(bound)}${strict ? ')' : ']'}`;
      }
    } else if (preset === 'modulus-ineq') {
      const center = c;
      const radius = Math.max(0.5, Math.abs(b));
      const left = center - radius;
      const right = center + radius;
      const sym = signDir === 'gt' ? (strict ? '>' : '≥') : strict ? '<' : '≤';
      expression = `|x ${center >= 0 ? '−' : '+'} ${fmt(Math.abs(center))}| ${sym} ${fmt(radius)}`;
      odzNote = `Геометрический смысл: расстояние от x до ${fmt(center)}`;
      points = [
        { x: left, filled: !strict, label: fmt(left) },
        { x: right, filled: !strict, label: fmt(right) },
      ];
      const inside = signDir === 'lt';
      segments = [
        { from: minX, to: left, active: !inside },
        { from: left, to: right, active: inside },
        { from: right, to: maxX, active: !inside },
      ];
      const bl = strict ? '(' : '[';
      const br = strict ? ')' : ']';
      answer = inside
        ? `x ∈ ${bl}${fmt(left)}; ${fmt(right)}${br}`
        : `x ∈ (−∞; ${fmt(left)}${br} ∪ ${bl}${fmt(right)}; +∞)`;
    } else if (preset === 'exponential-ineq') {
      // a^x > a^k or (0.5)^x > (0.5)^k
      const base = a >= 0 ? 2 : 0.5;
      const k = Math.max(-3, Math.min(3, c));
      const sym = signDir === 'gt' ? (strict ? '>' : '≥') : strict ? '<' : '≤';
      expression = `${base === 0.5 ? '(1/2)' : '2'}ˣ ${sym} ${base === 0.5 ? '(1/2)' : '2'}^(${fmt(k)})`;
      odzNote = base > 1 ? 'Основание > 1: знак сохраняется' : '0 < основание < 1: знак МЕНЯЕТСЯ на противоположный!';
      const wantRight = (base > 1 && signDir === 'gt') || (base < 1 && signDir === 'lt');
      points = [{ x: k, filled: !strict, label: fmt(k) }];
      segments = [
        { from: minX, to: k, active: !wantRight },
        { from: k, to: maxX, active: wantRight },
      ];
      answer = wantRight
        ? `x ∈ ${strict ? '(' : '['}${fmt(k)}; +∞)`
        : `x ∈ (−∞; ${fmt(k)}${strict ? ')' : ']'}`;
    } else if (preset === 'logarithmic-ineq') {
      const base = a >= 0 ? 2 : 0.5;
      const k = Math.max(-1, Math.min(2, c));
      const bound = Math.pow(base, k);
      const sym = signDir === 'gt' ? (strict ? '>' : '≥') : strict ? '<' : '≤';
      expression = `log_${base === 0.5 ? '0.5' : '2'}(x) ${sym} ${fmt(k)}`;
      odzNote = `ОДЗ: x > 0. ${base > 1 ? 'Основание > 1: знак сохраняется' : '0 < основание < 1: знак МЕНЯЕТСЯ!'}`;
      odzRange = [0, maxX];
      const wantRight = (base > 1 && signDir === 'gt') || (base < 1 && signDir === 'lt');
      points = [
        { x: 0, filled: false, label: '0 (ОДЗ)', isOdz: true },
        { x: bound, filled: !strict, label: fmt(bound) },
      ];
      if (wantRight) {
        segments = [
          { from: 0, to: bound, active: false },
          { from: bound, to: maxX, active: true },
        ];
        answer = `x ∈ ${strict ? '(' : '['}${fmt(bound)}; +∞)`;
      } else {
        segments = [{ from: 0, to: bound, active: true }];
        answer = `x ∈ (0; ${fmt(bound)}${strict ? ')' : ']'}`;
      }
    }

    return { expression, odzNote, answer, points, segments, odzRange, minX, maxX };
  }, [preset, a, b, c, strict, signDir]);

  const toSvgX = (x: number) => {
    const clamped = Math.max(-6.4, Math.min(6.4, x));
    return 30 + ((clamped + 6) / 12) * 340;
  };

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--text-primary)]">
          Числовая прямая и интервалы
        </span>
        <span className="text-xs font-mono-math text-[var(--accent-cyan)]">{data.expression}</span>
      </div>

      <div className="p-4 space-y-3">
        <svg viewBox="0 0 400 130" className="w-full h-auto block select-none">
          {/* Main axis */}
          <line x1="15" y1="72" x2="385" y2="72" stroke="var(--text-secondary)" strokeWidth="2" />
          <polygon points="385,72 377,68 377,76" fill="var(--text-secondary)" />
          <text x="382" y="90" fill="var(--text-muted)" fontSize="11" fontFamily="Inter">
            x
          </text>

          {/* ODZ Range bar */}
          {data.odzRange && (
            <line
              x1={toSvgX(data.odzRange[0])}
              y1="56"
              x2={toSvgX(data.odzRange[1])}
              y2="56"
              stroke="#06B6D4"
              strokeWidth="3"
              strokeDasharray="4 3"
            />
          )}

          {/* Active interval fills + sign arcs */}
          {data.segments.map((seg, idx) => {
            const x1 = seg.from <= -6 ? 20 : toSvgX(seg.from);
            const x2 = seg.to >= 6 ? 378 : toSvgX(seg.to);
            const mid = (x1 + x2) / 2;
            return (
              <g key={idx}>
                {seg.active && (
                  <g>
                    <rect
                      x={x1}
                      y="64"
                      width={Math.max(4, x2 - x1)}
                      height="16"
                      rx="3"
                      fill="rgba(16, 185, 129, 0.28)"
                    />
                    <line
                      x1={x1}
                      y1="72"
                      x2={x2}
                      y2="72"
                      stroke="#10B981"
                      strokeWidth="4"
                    />
                  </g>
                )}
                {seg.sign && x2 - x1 > 18 && (
                  <g>
                    <path
                      d={`M ${x1 + 3} 70 Q ${mid} 38 ${x2 - 3} 70`}
                      fill="none"
                      stroke={seg.active ? '#10B981' : 'var(--border-strong)'}
                      strokeWidth="1.5"
                    />
                    <circle
                      cx={mid}
                      cy="45"
                      r="10"
                      fill={seg.sign === '+' ? 'rgba(16,185,129,0.2)' : 'rgba(244,63,94,0.2)'}
                    />
                    <text
                      x={mid}
                      y="49"
                      textAnchor="middle"
                      fontSize="12"
                      fontWeight="700"
                      fill={seg.sign === '+' ? '#10B981' : '#FB7185'}
                    >
                      {seg.sign}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Critical points */}
          {data.points.map((pt, idx) => {
            const sx = toSvgX(pt.x);
            return (
              <g key={idx}>
                <circle
                  cx={sx}
                  cy="72"
                  r="5.5"
                  fill={pt.filled ? (pt.isOdz ? '#06B6D4' : '#10B981') : 'var(--bg-surface)'}
                  stroke={pt.isOdz ? '#06B6D4' : '#10B981'}
                  strokeWidth="2.5"
                />
                <text
                  x={sx}
                  y={idx % 2 === 0 ? 96 : 112}
                  textAnchor="middle"
                  fontSize="11"
                  fontFamily="JetBrains Mono, monospace"
                  fill="var(--text-primary)"
                >
                  {pt.label}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSignDir((d) => (d === 'gt' ? 'lt' : 'gt'))}
            className="px-2.5 py-1 rounded-lg text-xs font-medium bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent-emerald)] text-[var(--text-primary)]"
          >
            Знак: {signDir === 'gt' ? (strict ? '>' : '≥') : strict ? '<' : '≤'}
          </button>
          <button
            type="button"
            onClick={() => setStrict((s) => !s)}
            className="px-2.5 py-1 rounded-lg text-xs font-medium bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent-cyan)] text-[var(--text-primary)]"
          >
            Точки: {strict ? 'Выколотые (○)' : 'Закрашенные (●)'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
              <span>Параметр a</span>
              <span className="font-mono-math text-[var(--accent-emerald)]">{fmt(a)}</span>
            </div>
            <input
              type="range"
              className="w-full math-slider"
              min={-2}
              max={2}
              step={0.5}
              value={a}
              onChange={(e) => setA(parseFloat(e.target.value))}
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
              <span>Граница b</span>
              <span className="font-mono-math text-[var(--accent-emerald)]">{fmt(b)}</span>
            </div>
            <input
              type="range"
              className="w-full math-slider"
              min={-3}
              max={4}
              step={0.5}
              value={b}
              onChange={(e) => setB(parseFloat(e.target.value))}
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
              <span>Сдвиг c</span>
              <span className="font-mono-math text-[var(--accent-emerald)]">{fmt(c)}</span>
            </div>
            <input
              type="range"
              className="w-full math-slider"
              min={-4}
              max={3}
              step={0.5}
              value={c}
              onChange={(e) => setC(parseFloat(e.target.value))}
            />
          </div>
        </div>

        <div className="rounded-lg p-2.5 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-1">
          <div className="text-[11px] text-[var(--accent-cyan)]">{odzNoteOr(data.odzNote)}</div>
          <div className="text-xs font-mono-math font-semibold text-[var(--accent-emerald)]">
            Ответ: {data.answer}
          </div>
        </div>
      </div>
    </div>
  );
};

function odzNoteOr(s: string) {
  return s;
}
