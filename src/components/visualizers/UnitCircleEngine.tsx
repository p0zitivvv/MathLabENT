import React, { useMemo, useRef, useState } from 'react';
import type { UnitCirclePreset } from '../../types/math';

interface UnitCircleEngineProps {
  preset?: UnitCirclePreset;
}

const KEY_ANGLES = [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330];

const RAD_MAP: Record<number, string> = {
  0: '0',
  30: 'π/6',
  45: 'π/4',
  60: 'π/3',
  90: 'π/2',
  120: '2π/3',
  135: '3π/4',
  150: '5π/6',
  180: 'π',
  210: '7π/6',
  225: '5π/4',
  240: '4π/3',
  270: '3π/2',
  300: '5π/3',
  315: '7π/4',
  330: '11π/6',
  360: '2π',
};

function fmt(n: number): string {
  if (!Number.isFinite(n) || Math.abs(n) > 50) return 'не опред.';
  const r = Math.round(n * 1000) / 1000;
  return r.toFixed(3).replace(/\.?0+$/, '') || '0';
}

export const UnitCircleEngine: React.FC<UnitCircleEngineProps> = ({ preset = 'general' }) => {
  const [deg, setDeg] = useState<number>(30);
  const [mode, setMode] = useState<UnitCirclePreset>(preset);
  const [ineqThreshold, setIneqThreshold] = useState<number>(0.5);
  const [ineqFn, setIneqFn] = useState<'sin' | 'cos'>('sin');
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);

  const rad = (deg * Math.PI) / 180;
  const cosV = Math.cos(rad);
  const sinV = Math.sin(rad);
  const tanV = Math.abs(cosV) < 1e-4 ? NaN : sinV / cosV;
  const cotV = Math.abs(sinV) < 1e-4 ? NaN : cosV / sinV;

  const cx = 160;
  const cy = 160;
  const R = 108;

  const px = cx + R * cosV;
  const py = cy - R * sinV;

  const quadrant = useMemo(() => {
    const norm = ((deg % 360) + 360) % 360;
    if (norm === 0 || norm === 90 || norm === 180 || norm === 270) return 'На оси координат';
    if (norm < 90) return 'I четверть (+, +)';
    if (norm < 180) return 'II четверть (−, +)';
    if (norm < 270) return 'III четверть (−, −)';
    return 'IV четверть (+, −)';
  }, [deg]);

  const updateAngleFromPointer = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 320 - cx;
    const y = cy - ((clientY - rect.top) / rect.height) * 320;
    let angle = (Math.atan2(y, x) * 180) / Math.PI;
    if (angle < 0) angle += 360;
    // Snap softly to key angles within 2.5 deg
    const snap = KEY_ANGLES.find((k) => Math.abs(k - angle) < 2.5);
    setDeg(snap !== undefined ? snap : Math.round(angle));
  };

  const radLabel = useMemo(() => {
    const norm = ((deg % 360) + 360) % 360;
    if (RAD_MAP[norm]) return RAD_MAP[norm];
    return `${fmt(rad)} рад`;
  }, [deg, rad]);

  // Formula connection readout
  const connectionInfo = useMemo(() => {
    if (mode === 'identity') {
      return {
        title: 'Основное тождество',
        text: `cos²(${deg}°) + sin²(${deg}°) = (${fmt(cosV)})² + (${fmt(sinV)})² = ${fmt(
          cosV * cosV + sinV * sinV
        )} = 1`,
      };
    }
    if (mode === 'reduction') {
      const comp = 90 + deg;
      return {
        title: 'Формула приведения: sin(90° + α) = cos α',
        text: `sin(${comp}°) = ${fmt(Math.sin((comp * Math.PI) / 180))} = cos(${deg}°) = ${fmt(cosV)}`,
      };
    }
    if (mode === 'double-angle') {
      const s2 = Math.sin(2 * rad);
      return {
        title: 'Двойной угол: sin(2α) = 2·sin α·cos α',
        text: `sin(${2 * deg}°) = ${fmt(s2)} = 2·(${fmt(sinV)})·(${fmt(cosV)})`,
      };
    }
    if (mode === 'half-angle') {
      const half = deg / 2;
      return {
        title: 'Половинный угол: sin²(α/2) = (1 − cos α)/2',
        text: `sin²(${fmt(half)}°) = ${fmt((1 - cosV) / 2)}`,
      };
    }
    if (mode === 'trig-equation') {
      const m = ineqThreshold;
      const a1 = (Math.asin(m) * 180) / Math.PI;
      const a2 = 180 - a1;
      return {
        title: `Уравнение sin x = ${fmt(m)}`,
        text: `Корни на [0°; 360°): x₁ ≈ ${fmt(a1 < 0 ? a1 + 360 : a1)}°, x₂ ≈ ${fmt(a2)}°`,
      };
    }
    if (mode === 'trig-inequality') {
      const m = ineqThreshold;
      if (ineqFn === 'sin') {
        const a1 = (Math.asin(m) * 180) / Math.PI;
        const a2 = 180 - a1;
        return {
          title: `Неравенство sin x > ${fmt(m)}`,
          text: `Дуга от ${fmt(a1)}° до ${fmt(a2)}° (+ 2πk)`,
        };
      } else {
        const a1 = (Math.acos(m) * 180) / Math.PI;
        return {
          title: `Неравенство cos x > ${fmt(m)}`,
          text: `Дуга от −${fmt(a1)}° до +${fmt(a1)}° (+ 2πk)`,
        };
      }
    }
    return {
      title: 'Точка на единичной окружности',
      text: `M(${fmt(cosV)}; ${fmt(sinV)}) — ${quadrant}`,
    };
  }, [mode, deg, rad, cosV, sinV, quadrant, ineqThreshold, ineqFn]);

  // Compute inequality arc path if trig-inequality or equation
  const arcPath = useMemo(() => {
    if (mode !== 'trig-inequality') return '';
    const m = Math.max(-0.95, Math.min(0.95, ineqThreshold));
    if (ineqFn === 'sin') {
      const a1 = Math.asin(m);
      const a2 = Math.PI - a1;
      const x1 = cx + R * Math.cos(a1);
      const y1 = cy - R * Math.sin(a1);
      const x2 = cx + R * Math.cos(a2);
      const y2 = cy - R * Math.sin(a2);
      const largeArc = a2 - a1 > Math.PI ? 1 : 0;
      return `M ${x1} ${y1} A ${R} ${R} 0 ${largeArc} 0 ${x2} ${y2}`;
    } else {
      const a = Math.acos(m);
      const x1 = cx + R * Math.cos(-a);
      const y1 = cy - R * Math.sin(-a);
      const x2 = cx + R * Math.cos(a);
      const y2 = cy - R * Math.sin(a);
      const largeArc = 2 * a > Math.PI ? 1 : 0;
      return `M ${x1} ${y1} A ${R} ${R} 0 ${largeArc} 0 ${x2} ${y2}`;
    }
  }, [mode, ineqThreshold, ineqFn]);

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--text-primary)]">
          Интерактивная единичная окружность (R = 1)
        </span>
        <select
          value={mode}
          onChange={(e) => setMode(e.target.value as UnitCirclePreset)}
          className="text-xs rounded-lg px-2 py-1 bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
        >
          <option value="general">Определение sin, cos, tg, ctg</option>
          <option value="identity">Основное тождество (sin² + cos² = 1)</option>
          <option value="reduction">Формулы приведения</option>
          <option value="double-angle">Двойной угол (2α)</option>
          <option value="half-angle">Половинный угол (α/2)</option>
          <option value="trig-equation">Тригонометрическое уравнение</option>
          <option value="trig-inequality">Тригонометрическое неравенство</option>
        </select>
      </div>

      <div className="p-3 flex flex-col items-center">
        <svg
          ref={svgRef}
          viewBox="0 0 320 320"
          className="w-full max-w-[310px] h-auto touch-none cursor-pointer select-none"
          onPointerDown={(e) => {
            draggingRef.current = true;
            (e.target as Element).setPointerCapture(e.pointerId);
            updateAngleFromPointer(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (draggingRef.current) updateAngleFromPointer(e.clientX, e.clientY);
          }}
          onPointerUp={() => {
            draggingRef.current = false;
          }}
        >
          {/* Quadrant Labels */}
          <text x="235" y="70" fontSize="11" fill="var(--text-muted)" fontWeight="600">I (+,+)</text>
          <text x="50" y="70" fontSize="11" fill="var(--text-muted)" fontWeight="600">II (−,+)</text>
          <text x="50" y="258" fontSize="11" fill="var(--text-muted)" fontWeight="600">III (−,−)</text>
          <text x="232" y="258" fontSize="11" fill="var(--text-muted)" fontWeight="600">IV (+,−)</text>

          {/* Axes */}
          <line x1="20" y1={cy} x2="300" y2={cy} stroke="var(--border-strong)" strokeWidth="1.4" />
          <line x1={cx} y1="20" x2={cx} y2="300" stroke="var(--border-strong)" strokeWidth="1.4" />
          <text x="294" y={cy - 6} fontSize="11" fill="var(--text-secondary)">cos</text>
          <text x={cx + 6} y="26" fontSize="11" fill="var(--text-secondary)">sin</text>

          {/* Tangent axis x = 1 */}
          <line
            x1={cx + R}
            y1="26"
            x2={cx + R}
            y2="294"
            stroke="rgba(245, 158, 11, 0.3)"
            strokeDasharray="3 3"
            strokeWidth="1.2"
          />
          <text x={cx + R + 4} y="34" fontSize="10" fill="#F59E0B">tg</text>

          {/* Unit Circle */}
          <circle
            cx={cx}
            cy={cy}
            r={R}
            fill="none"
            stroke="var(--text-secondary)"
            strokeWidth="1.6"
          />

          {/* Key angle ticks */}
          {KEY_ANGLES.map((ang) => {
            const r = (ang * Math.PI) / 180;
            const tx = cx + R * Math.cos(r);
            const ty = cy - R * Math.sin(r);
            return <circle key={ang} cx={tx} cy={ty} r="2" fill="var(--text-muted)" />;
          })}

          {/* Inequality arc or equation line */}
          {(mode === 'trig-inequality' || mode === 'trig-equation') && (
            <g>
              {ineqFn === 'sin' || mode === 'trig-equation' ? (
                <line
                  x1="36"
                  y1={cy - R * ineqThreshold}
                  x2="284"
                  y2={cy - R * ineqThreshold}
                  stroke="#FB7185"
                  strokeWidth="1.6"
                  strokeDasharray="4 3"
                />
              ) : (
                <line
                  x1={cx + R * ineqThreshold}
                  y1="36"
                  x2={cx + R * ineqThreshold}
                  y2="284"
                  stroke="#FB7185"
                  strokeWidth="1.6"
                  strokeDasharray="4 3"
                />
              )}
              {mode === 'trig-inequality' && arcPath && (
                <path
                  d={arcPath}
                  fill="none"
                  stroke="#10B981"
                  strokeWidth="5"
                  strokeLinecap="round"
                  opacity="0.85"
                />
              )}
            </g>
          )}

          {/* Double angle secondary radius */}
          {mode === 'double-angle' && (
            <line
              x1={cx}
              y1={cy}
              x2={cx + R * Math.cos(2 * rad)}
              y2={cy - R * Math.sin(2 * rad)}
              stroke="#A855F7"
              strokeWidth="1.8"
              strokeDasharray="4 3"
            />
          )}

          {/* Reduction secondary radius (90 + deg) */}
          {mode === 'reduction' && (
            <line
              x1={cx}
              y1={cy}
              x2={cx + R * Math.cos(rad + Math.PI / 2)}
              y2={cy - R * Math.sin(rad + Math.PI / 2)}
              stroke="#A855F7"
              strokeWidth="1.8"
              strokeDasharray="4 3"
            />
          )}

          {/* Right triangle projections for sin and cos */}
          {/* Cos segment (horizontal) */}
          <line x1={cx} y1={cy} x2={px} y2={cy} stroke="#06B6D4" strokeWidth="3.2" />
          {/* Sin segment (vertical) */}
          <line x1={px} y1={cy} x2={px} y2={py} stroke="#10B981" strokeWidth="3.2" />

          {/* Tangent projection if finite */}
          {Number.isFinite(tanV) && Math.abs(tanV) <= 1.25 && (
            <g>
              <line
                x1={cx}
                y1={cy}
                x2={cx + R}
                y2={cy - R * tanV}
                stroke="rgba(245, 158, 11, 0.55)"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />
              <line
                x1={cx + R}
                y1={cy}
                x2={cx + R}
                y2={cy - R * tanV}
                stroke="#F59E0B"
                strokeWidth="3"
              />
              <circle cx={cx + R} cy={cy - R * tanV} r="3.5" fill="#F59E0B" />
            </g>
          )}

          {/* Angle sector */}
          <path
            d={`M ${cx + 22} ${cy} A 22 22 0 ${deg > 180 ? 1 : 0} 0 ${cx + 22 * cosV} ${
              cy - 22 * sinV
            }`}
            fill="none"
            stroke="#F59E0B"
            strokeWidth="2"
          />

          {/* Radius vector */}
          <line x1={cx} y1={cy} x2={px} y2={py} stroke="var(--text-primary)" strokeWidth="2.4" />

          {/* Draggable point M */}
          <circle cx={px} cy={py} r="7" fill="#10B981" stroke="var(--bg-surface)" strokeWidth="2.2" />
          <text
            x={px + (cosV >= 0 ? 10 : -46)}
            y={py + (sinV >= 0 ? -10 : 16)}
            fontSize="11"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="600"
            fill="var(--text-primary)"
          >
            {deg}°
          </text>
        </svg>

        {/* Controls */}
        <div className="w-full space-y-2.5 pt-2 border-t border-[var(--border-subtle)]">
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-[var(--text-secondary)]">Угол α (вращайте точку или ползунок)</span>
              <span className="font-mono-math font-semibold text-[var(--accent-emerald)]">
                {deg}° = {radLabel}
              </span>
            </div>
            <input
              type="range"
              className="w-full math-slider"
              min={0}
              max={360}
              step={1}
              value={deg}
              onChange={(e) => setDeg(parseInt(e.target.value, 10))}
            />
          </div>

          {(mode === 'trig-equation' || mode === 'trig-inequality') && (
            <div className="flex flex-wrap items-center gap-2">
              {mode === 'trig-inequality' && (
                <button
                  type="button"
                  onClick={() => setIneqFn((f) => (f === 'sin' ? 'cos' : 'sin'))}
                  className="px-2 py-1 rounded text-xs bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
                >
                  Функция: {ineqFn} x
                </button>
              )}
              <div className="flex-1 min-w-[140px]">
                <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                  <span>Уровень m</span>
                  <span className="font-mono-math">{fmt(ineqThreshold)}</span>
                </div>
                <input
                  type="range"
                  className="w-full math-slider"
                  min={-0.9}
                  max={0.9}
                  step={0.1}
                  value={ineqThreshold}
                  onChange={(e) => setIneqThreshold(parseFloat(e.target.value))}
                />
              </div>
            </div>
          )}

          {/* Quick angle chips */}
          <div className="flex flex-wrap gap-1">
            {[0, 30, 45, 60, 90, 120, 135, 150, 180, 270].map((ang) => (
              <button
                key={ang}
                type="button"
                onClick={() => setDeg(ang)}
                className={`px-2 py-0.5 rounded text-[11px] font-mono-math border transition-colors ${
                  deg === ang
                    ? 'bg-[var(--accent-emerald)]/15 border-[var(--accent-emerald)] text-[var(--accent-emerald)]'
                    : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {ang}°
              </button>
            ))}
          </div>

          {/* Values Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="rounded-lg p-2 bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
              <div className="text-[10px] text-[#10B981] font-semibold">sin α</div>
              <div className="text-xs font-mono-math font-semibold text-[var(--text-primary)]">{fmt(sinV)}</div>
            </div>
            <div className="rounded-lg p-2 bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
              <div className="text-[10px] text-[#06B6D4] font-semibold">cos α</div>
              <div className="text-xs font-mono-math font-semibold text-[var(--text-primary)]">{fmt(cosV)}</div>
            </div>
            <div className="rounded-lg p-2 bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
              <div className="text-[10px] text-[#F59E0B] font-semibold">tg α</div>
              <div className="text-xs font-mono-math font-semibold text-[var(--text-primary)]">{fmt(tanV)}</div>
            </div>
            <div className="rounded-lg p-2 bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
              <div className="text-[10px] text-[var(--text-muted)] font-semibold">ctg α</div>
              <div className="text-xs font-mono-math font-semibold text-[var(--text-primary)]">{fmt(cotV)}</div>
            </div>
          </div>

          {/* Connection box */}
          <div className="rounded-lg p-2.5 bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
            <div className="text-[11px] font-semibold text-[var(--accent-cyan)]">
              {connectionInfo.title}
            </div>
            <div className="text-xs font-mono-math text-[var(--text-primary)] mt-0.5">
              {connectionInfo.text}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
