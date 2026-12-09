import React, { useMemo, useRef, useState } from 'react';
import type { VectorPreset } from '../../types/math';

interface VectorPlaneEngineProps {
  preset: VectorPreset;
}

function fmt(n: number): string {
  const r = Math.round(n * 100) / 100;
  return Number.isInteger(r) ? String(r) : r.toFixed(2);
}

export const VectorPlaneEngine: React.FC<VectorPlaneEngineProps> = ({ preset }) => {
  const [pA, setPA] = useState({ x: 1, y: 2 });
  const [pB, setPB] = useState({ x: 4, y: -1 });
  const dragging = useRef<'A' | 'B' | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const isVectorMode =
    preset === 'vector-ops' ||
    preset === 'vector-length' ||
    preset === 'dot-product' ||
    preset === 'collinear' ||
    preset === 'perpendicular';

  const W = 320;
  const H = 260;
  const cx = W / 2;
  const cy = H / 2;
  const scale = 24;

  const toPx = (x: number, y: number) => ({ x: cx + x * scale, y: cy - y * scale });

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging.current || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * W;
    const my = ((e.clientY - rect.top) / rect.height) * H;
    const x = Math.max(-5, Math.min(5, Math.round(((mx - cx) / scale) * 2) / 2));
    const y = Math.max(-4, Math.min(4, Math.round(((cy - my) / scale) * 2) / 2));
    if (dragging.current === 'A') setPA({ x, y });
    else setPB({ x, y });
  };

  const metrics = useMemo(() => {
    const dx = pB.x - pA.x;
    const dy = pB.y - pA.y;
    const dist = Math.hypot(dx, dy);
    const mid = { x: (pA.x + pB.x) / 2, y: (pA.y + pB.y) / 2 };
    const lenA = Math.hypot(pA.x, pA.y);
    const lenB = Math.hypot(pB.x, pB.y);
    const dot = pA.x * pB.x + pA.y * pB.y;
    const cross = pA.x * pB.y - pA.y * pB.x;
    const cosPhi = lenA > 0 && lenB > 0 ? dot / (lenA * lenB) : 0;
    const angleDeg =
      lenA > 0 && lenB > 0
        ? (Math.acos(Math.max(-1, Math.min(1, cosPhi))) * 180) / Math.PI
        : 0;
    return { dx, dy, dist, mid, lenA, lenB, dot, cross, angleDeg };
  }, [pA, pB]);

  const Apx = toPx(pA.x, pA.y);
  const Bpx = toPx(pB.x, pB.y);
  const Mpx = toPx(metrics.mid.x, metrics.mid.y);
  const SumPx = toPx(pA.x + pB.x, pA.y + pB.y);

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between">
        <span className="text-xs font-semibold text-[var(--text-primary)]">
          {isVectorMode ? 'Интерактивная векторная плоскость' : 'Координатная плоскость'}
        </span>
        <span className="text-[11px] text-[var(--text-muted)]">Перетаскивайте точки A и B</span>
      </div>

      <div className="p-3 space-y-3">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto block select-none touch-none rounded-lg border border-[var(--border-subtle)]"
          onPointerMove={handlePointerMove}
          onPointerUp={() => {
            dragging.current = null;
          }}
        >
          {/* Grid */}
          {[-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5].map((gx) => (
            <line
              key={`gx-${gx}`}
              x1={cx + gx * scale}
              y1={0}
              x2={cx + gx * scale}
              y2={H}
              stroke={gx === 0 ? 'var(--border-strong)' : 'var(--grid-line)'}
              strokeWidth={gx === 0 ? 1.5 : 1}
            />
          ))}
          {[-4, -3, -2, -1, 0, 1, 2, 3, 4].map((gy) => (
            <line
              key={`gy-${gy}`}
              x1={0}
              y1={cy - gy * scale}
              x2={W}
              y2={cy - gy * scale}
              stroke={gy === 0 ? 'var(--border-strong)' : 'var(--grid-line)'}
              strokeWidth={gy === 0 ? 1.5 : 1}
            />
          ))}

          <defs>
            <marker id="arr-emerald" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0,1 L7,4 L0,7 Z" fill="#10B981" />
            </marker>
            <marker id="arr-cyan" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0,1 L7,4 L0,7 Z" fill="#06B6D4" />
            </marker>
            <marker id="arr-amber" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0,1 L7,4 L0,7 Z" fill="#F59E0B" />
            </marker>
          </defs>

          {!isVectorMode ? (
            <g>
              {/* Right triangle helper for distance */}
              <line x1={Apx.x} y1={Apx.y} x2={Bpx.x} y2={Apx.y} stroke="var(--text-muted)" strokeDasharray="3 3" />
              <line x1={Bpx.x} y1={Apx.y} x2={Bpx.x} y2={Bpx.y} stroke="var(--text-muted)" strokeDasharray="3 3" />
              <line x1={Apx.x} y1={Apx.y} x2={Bpx.x} y2={Bpx.y} stroke="#10B981" strokeWidth="2.5" />
              <circle cx={Mpx.x} cy={Mpx.y} r="4.5" fill="#F59E0B" />
              <text x={Mpx.x + 6} y={Mpx.y - 6} fontSize="10" fill="#F59E0B" fontWeight="600">
                M({fmt(metrics.mid.x)}; {fmt(metrics.mid.y)})
              </text>
            </g>
          ) : (
            <g>
              {/* Parallelogram sum vector if vector-ops */}
              {preset === 'vector-ops' && (
                <g>
                  <line x1={Apx.x} y1={Apx.y} x2={SumPx.x} y2={SumPx.y} stroke="var(--text-muted)" strokeDasharray="3 3" />
                  <line x1={Bpx.x} y1={Bpx.y} x2={SumPx.x} y2={SumPx.y} stroke="var(--text-muted)" strokeDasharray="3 3" />
                  <line x1={cx} y1={cy} x2={SumPx.x} y2={SumPx.y} stroke="#F59E0B" strokeWidth="2" markerEnd="url(#arr-amber)" />
                </g>
              )}
              <line x1={cx} y1={cy} x2={Apx.x} y2={Apx.y} stroke="#10B981" strokeWidth="2.6" markerEnd="url(#arr-emerald)" />
              <line x1={cx} y1={cy} x2={Bpx.x} y2={Bpx.y} stroke="#06B6D4" strokeWidth="2.6" markerEnd="url(#arr-cyan)" />
            </g>
          )}

          {/* Draggable handles */}
          <g
            className="cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => {
              dragging.current = 'A';
              (e.target as Element).setPointerCapture(e.pointerId);
            }}
          >
            <circle cx={Apx.x} cy={Apx.y} r="7" fill="#10B981" stroke="var(--bg-surface)" strokeWidth="2" />
            <text x={Apx.x + 8} y={Apx.y - 8} fontSize="11" fontWeight="600" fill="#10B981">
              {isVectorMode ? `a(${fmt(pA.x)}; ${fmt(pA.y)})` : `A(${fmt(pA.x)}; ${fmt(pA.y)})`}
            </text>
          </g>

          <g
            className="cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => {
              dragging.current = 'B';
              (e.target as Element).setPointerCapture(e.pointerId);
            }}
          >
            <circle cx={Bpx.x} cy={Bpx.y} r="7" fill="#06B6D4" stroke="var(--bg-surface)" strokeWidth="2" />
            <text x={Bpx.x + 8} y={Bpx.y + 14} fontSize="11" fontWeight="600" fill="#06B6D4">
              {isVectorMode ? `b(${fmt(pB.x)}; ${fmt(pB.y)})` : `B(${fmt(pB.x)}; ${fmt(pB.y)})`}
            </text>
          </g>
        </svg>

        {/* Live Calculations */}
        <div className="grid grid-cols-2 gap-2">
          {!isVectorMode ? (
            <>
              <div className="rounded-lg p-2 bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                <div className="text-[10px] text-[var(--text-muted)]">Расстояние AB</div>
                <div className="text-xs font-mono-math font-semibold text-[var(--accent-emerald)]">
                  √({fmt(metrics.dx)}² + {fmt(metrics.dy)}²) = {fmt(metrics.dist)}
                </div>
              </div>
              <div className="rounded-lg p-2 bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                <div className="text-[10px] text-[var(--text-muted)]">Середина M</div>
                <div className="text-xs font-mono-math font-semibold text-[#F59E0B]">
                  ({fmt(metrics.mid.x)}; {fmt(metrics.mid.y)})
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="rounded-lg p-2 bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                <div className="text-[10px] text-[var(--text-muted)]">Длины |a| и |b|</div>
                <div className="text-xs font-mono-math font-semibold text-[var(--text-primary)]">
                  {fmt(metrics.lenA)} и {fmt(metrics.lenB)}
                </div>
              </div>
              <div className="rounded-lg p-2 bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                <div className="text-[10px] text-[var(--text-muted)]">Скалярное произв. a·b</div>
                <div className="text-xs font-mono-math font-semibold text-[var(--accent-emerald)]">
                  {fmt(metrics.dot)} (∠ {fmt(metrics.angleDeg)}°)
                </div>
              </div>
              <div className="rounded-lg p-2 bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                <div className="text-[10px] text-[var(--text-muted)]">Коллинеарность</div>
                <div className="text-xs font-mono-math text-[var(--text-primary)]">
                  {Math.abs(metrics.cross) < 0.05 ? 'Да (x₁y₂ − x₂y₁ = 0)' : 'Нет'}
                </div>
              </div>
              <div className="rounded-lg p-2 bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                <div className="text-[10px] text-[var(--text-muted)]">Перпендикулярность</div>
                <div className="text-xs font-mono-math text-[var(--text-primary)]">
                  {Math.abs(metrics.dot) < 0.05 ? 'Да (a · b = 0)' : 'Нет'}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Quick presets for collinear / perpendicular */}
        {isVectorMode && (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                setPA({ x: 2, y: 1 });
                setPB({ x: 4, y: 2 });
              }}
              className="px-2 py-1 rounded text-[11px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent-emerald)]"
            >
              Пример коллинеарных
            </button>
            <button
              type="button"
              onClick={() => {
                setPA({ x: 3, y: 2 });
                setPB({ x: -2, y: 3 });
              }}
              className="px-2 py-1 rounded text-[11px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent-cyan)]"
            >
              Пример перпендикулярных
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
