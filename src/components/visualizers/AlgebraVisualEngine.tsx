import React, { useState } from 'react';
import type { AlgebraVisualPreset } from '../../types/math';

interface AlgebraVisualEngineProps {
  preset: AlgebraVisualPreset;
}

function fmt(n: number): string {
  const r = Math.round(n * 100) / 100;
  return Number.isInteger(r) ? String(r) : r.toFixed(2);
}

export const AlgebraVisualEngine: React.FC<AlgebraVisualEngineProps> = ({ preset }) => {
  const [a, setA] = useState(4);
  const [b, setB] = useState(2);

  const safeA = Math.max(1, a);
  const safeB = Math.max(0.5, Math.min(b, safeA - 0.5));

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between">
        <span className="text-xs font-semibold text-[var(--text-primary)]">
          Наглядная алгебраическая модель
        </span>
        <span className="text-[11px] font-mono-math text-[var(--accent-emerald)]">
          a = {fmt(a)}, b = {fmt(b)}
        </span>
      </div>

      <div className="p-4 space-y-3">
        {(preset === 'square-sum' || preset === 'factoring-area' || preset === 'cube-sum') && (
          <div className="space-y-2">
            <svg viewBox="0 0 260 220" className="w-full max-w-[260px] mx-auto h-auto block">
              {(() => {
                const total = a + b;
                const s = 170 / Math.max(total, 1);
                const wA = a * s;
                const wB = b * s;
                const ox = 45;
                const oy = 25;
                return (
                  <g>
                    {/* a^2 */}
                    <rect x={ox} y={oy} width={wA} height={wA} fill="rgba(16,185,129,0.28)" stroke="#10B981" strokeWidth="1.8" />
                    <text x={ox + wA / 2} y={oy + wA / 2 + 4} textAnchor="middle" fontSize="11" fontWeight="600" fill="#10B981">
                      a²={fmt(a * a)}
                    </text>

                    {/* ab top right */}
                    <rect x={ox + wA} y={oy} width={wB} height={wA} fill="rgba(6,182,212,0.25)" stroke="#06B6D4" strokeWidth="1.8" />
                    <text x={ox + wA + wB / 2} y={oy + wA / 2 + 4} textAnchor="middle" fontSize="10" fill="#06B6D4">
                      ab
                    </text>

                    {/* ab bottom left */}
                    <rect x={ox} y={oy + wA} width={wA} height={wB} fill="rgba(6,182,212,0.25)" stroke="#06B6D4" strokeWidth="1.8" />
                    <text x={ox + wA / 2} y={oy + wA + wB / 2 + 4} textAnchor="middle" fontSize="10" fill="#06B6D4">
                      ab
                    </text>

                    {/* b^2 */}
                    <rect x={ox + wA} y={oy + wA} width={wB} height={wB} fill="rgba(245,158,11,0.28)" stroke="#F59E0B" strokeWidth="1.8" />
                    <text x={ox + wA + wB / 2} y={oy + wA + wB / 2 + 3} textAnchor="middle" fontSize="10" fill="#F59E0B">
                      b²
                    </text>

                    {/* Side labels */}
                    <text x={ox + wA / 2} y={oy - 6} textAnchor="middle" fontSize="11" fill="var(--text-secondary)">a={fmt(a)}</text>
                    <text x={ox + wA + wB / 2} y={oy - 6} textAnchor="middle" fontSize="11" fill="var(--text-secondary)">b={fmt(b)}</text>
                  </g>
                );
              })()}
            </svg>
            <div className="rounded-lg p-2.5 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-mono-math text-center">
              ({fmt(a)} + {fmt(b)})² = {fmt(a * a)} + 2·{fmt(a * b)} + {fmt(b * b)} ={' '}
              <span className="text-[var(--accent-emerald)] font-bold">{fmt((a + b) * (a + b))}</span>
            </div>
          </div>
        )}

        {preset === 'diff-squares' && (
          <div className="space-y-2">
            <svg viewBox="0 0 260 210" className="w-full max-w-[250px] mx-auto h-auto block">
              {(() => {
                const s = 160 / safeA;
                const wA = safeA * s;
                const wB = safeB * s;
                const ox = 50;
                const oy = 20;
                return (
                  <g>
                    <rect x={ox} y={oy} width={wA} height={wA} fill="rgba(16,185,129,0.26)" stroke="#10B981" strokeWidth="2" />
                    <rect
                      x={ox + wA - wB}
                      y={oy}
                      width={wB}
                      height={wB}
                      fill="var(--bg-surface)"
                      stroke="#FB7185"
                      strokeWidth="1.8"
                      strokeDasharray="4 3"
                    />
                    <text x={ox + wA - wB / 2} y={oy + wB / 2 + 4} textAnchor="middle" fontSize="10" fill="#FB7185">
                      −b²
                    </text>
                    <text x={ox + wA / 2 - 12} y={oy + wA / 2 + 12} textAnchor="middle" fontSize="11" fontWeight="600" fill="#10B981">
                      a² − b² = {fmt(safeA * safeA - safeB * safeB)}
                    </text>
                  </g>
                );
              })()}
            </svg>
            <div className="rounded-lg p-2.5 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-mono-math text-center">
              {fmt(safeA)}² − {fmt(safeB)}² = ({fmt(safeA)} − {fmt(safeB)})({fmt(safeA)} + {fmt(safeB)}) ={' '}
              <span className="text-[var(--accent-emerald)] font-bold">
                {fmt(safeA - safeB)} · {fmt(safeA + safeB)} = {fmt(safeA * safeA - safeB * safeB)}
              </span>
            </div>
          </div>
        )}

        {(preset === 'powers-growth' || preset === 'roots-scale') && (
          <div className="space-y-2">
            <div className="space-y-1.5">
              {[1, 2, 3, 4].map((n) => {
                const val = preset === 'powers-growth' ? Math.pow(a, n) : Math.pow(a, 1 / n);
                const maxBar = preset === 'powers-growth' ? Math.pow(5, 4) : 5;
                const pct = Math.min(100, Math.max(4, (val / maxBar) * 100));
                return (
                  <div key={n} className="space-y-0.5">
                    <div className="flex justify-between text-xs font-mono-math">
                      <span className="text-[var(--text-secondary)]">
                        {preset === 'powers-growth' ? `${fmt(a)}^${n}` : `ⁿ√${fmt(a)} (n=${n})`}
                      </span>
                      <span className="text-[var(--accent-emerald)] font-semibold">{fmt(val)}</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#10B981] to-[#06B6D4] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {(preset === 'modulus-distance' || preset === 'fraction-parts') && (
          <div className="space-y-2">
            {preset === 'modulus-distance' ? (
              <>
                <svg viewBox="0 0 320 90" className="w-full h-auto block">
                  <line x1="20" y1="50" x2="300" y2="50" stroke="var(--text-secondary)" strokeWidth="2" />
                  {[-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5].map((tick) => {
                    const x = 160 + tick * 24;
                    return (
                      <g key={tick}>
                        <line x1={x} y1="45" x2={x} y2="55" stroke="var(--text-muted)" />
                        <text x={x} y="70" textAnchor="middle" fontSize="10" fill="var(--text-muted)">
                          {tick}
                        </text>
                      </g>
                    );
                  })}
                  {(() => {
                    const x1 = 160 + (a - 3) * 24;
                    const x2 = 160 + (b - 3) * 24;
                    return (
                      <g>
                        <line x1={x1} y1="50" x2={x2} y2="50" stroke="#10B981" strokeWidth="4" />
                        <circle cx={x1} cy="50" r="5" fill="#10B981" />
                        <circle cx={x2} cy="50" r="5" fill="#06B6D4" />
                        <text x={(x1 + x2) / 2} y="30" textAnchor="middle" fontSize="11" fontWeight="600" fill="#F59E0B">
                          |x − y| = {fmt(Math.abs(a - b))}
                        </text>
                      </g>
                    );
                  })()}
                </svg>
                <div className="text-xs text-center text-[var(--text-secondary)]">
                  Модуль разности <span className="font-mono-math text-[var(--text-primary)]">|x − y|</span> — это всегда неотрицательное расстояние между точками.
                </div>
              </>
            ) : (
              <div className="space-y-2">
                <div className="text-xs text-[var(--text-secondary)]">
                  Наглядное сложение дробей при общем знаменателе:
                </div>
                <div className="grid grid-cols-6 gap-1">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div
                      key={idx}
                      className={`h-8 rounded border flex items-center justify-center text-xs font-mono-math ${
                        idx < Math.min(6, Math.round(a))
                          ? 'bg-[#10B981]/25 border-[#10B981] text-[#10B981]'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                      }`}
                    >
                      1/6
                    </div>
                  ))}
                </div>
                <div className="text-xs font-mono-math text-center text-[var(--accent-cyan)]">
                  Выделено {Math.min(6, Math.round(a))}/6 части целого
                </div>
              </div>
            )}
          </div>
        )}

        {/* Sliders */}
        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[var(--border-subtle)]">
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-[var(--text-secondary)]">Величина a</span>
              <span className="font-mono-math text-[var(--accent-emerald)]">{fmt(a)}</span>
            </div>
            <input
              type="range"
              className="w-full math-slider"
              min={1}
              max={5}
              step={0.5}
              value={a}
              onChange={(e) => setA(parseFloat(e.target.value))}
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-[var(--text-secondary)]">Величина b</span>
              <span className="font-mono-math text-[var(--accent-cyan)]">{fmt(b)}</span>
            </div>
            <input
              type="range"
              className="w-full math-slider"
              min={0.5}
              max={4}
              step={0.5}
              value={b}
              onChange={(e) => setB(parseFloat(e.target.value))}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
