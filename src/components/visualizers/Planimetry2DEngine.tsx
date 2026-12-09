import React, { useMemo, useState } from 'react';
import type { PlanimetryShape } from '../../types/math';
import { useApp } from '../../context/AppContext';

interface Planimetry2DEngineProps {
  shape: PlanimetryShape;
  allowShapeSwitch?: boolean;
}

const SHAPE_NAMES: Record<PlanimetryShape, string> = {
  'triangle-any': 'Произвольный треугольник',
  'triangle-isosceles': 'Равнобедренный треугольник',
  'triangle-equilateral': 'Равносторонний треугольник',
  'triangle-right': 'Прямоугольный треугольник',
  square: 'Квадрат',
  rectangle: 'Прямоугольник',
  rhombus: 'Ромб',
  parallelogram: 'Параллелограмм',
  trapezoid: 'Трапеция',
  circle: 'Окружность и круг',
  sector: 'Хорда, дуга и сектор',
  segment: 'Сегмент круга',
};

function fmt(n: number): string {
  if (!Number.isFinite(n)) return '—';
  const r = Math.round(n * 100) / 100;
  return Number.isInteger(r) ? String(r) : r.toFixed(2);
}

export const Planimetry2DEngine: React.FC<Planimetry2DEngineProps> = ({
  shape: initialShape,
  allowShapeSwitch = false,
}) => {
  const { activeHighlight, setActiveHighlight } = useApp();
  const [shape, setShape] = useState<PlanimetryShape>(initialShape);

  React.useEffect(() => {
    setShape(initialShape);
  }, [initialShape]);

  // Shared numeric parameters
  const [p1, setP1] = useState(6); // a / r
  const [p2, setP2] = useState(5); // b / h
  const [p3, setP3] = useState(5.5); // c / angle / d2
  const [showExtra, setShowExtra] = useState({
    height: true,
    median: false,
    bisector: false,
    inscribed: false,
    circumscribed: false,
    diagonals: true,
  });

  // Sync shape defaults smoothly
  React.useEffect(() => {
    if (shape === 'triangle-any') {
      setP1(7);
      setP2(5.5);
      setP3(6);
    } else if (shape === 'triangle-isosceles') {
      setP1(6); // lateral a
      setP2(5); // base b
    } else if (shape === 'triangle-equilateral') {
      setP1(6);
    } else if (shape === 'triangle-right') {
      setP1(4); // leg a
      setP2(5.5); // leg b
    } else if (shape === 'square') {
      setP1(5);
    } else if (shape === 'rectangle') {
      setP1(7);
      setP2(4);
    } else if (shape === 'rhombus') {
      setP1(5); // side
      setP2(60); // angle deg
    } else if (shape === 'parallelogram') {
      setP1(7);
      setP2(4.5);
      setP3(60); // angle deg
    } else if (shape === 'trapezoid') {
      setP1(8); // bottom base a
      setP2(4); // top base b
      setP3(4); // height h
    } else if (shape === 'circle') {
      setP1(4.5); // radius
    } else if (shape === 'sector' || shape === 'segment') {
      setP1(5); // radius
      setP2(80); // angle deg
    }
  }, [shape]);

  const hl = activeHighlight;
  const isHL = (key: string) => hl === key;

  // Compute SVG geometry + metrics
  const view = useMemo(() => {
    const W = 340;
    const H = 250;
    const cx = W / 2;
    const cy = H / 2;

    if (
      shape === 'triangle-any' ||
      shape === 'triangle-isosceles' ||
      shape === 'triangle-equilateral' ||
      shape === 'triangle-right'
    ) {
      let a = p1;
      let b = p2;
      let c = p3;
      if (shape === 'triangle-isosceles') {
        a = p1;
        b = p1;
        c = Math.min(p2, 2 * p1 - 0.5);
      } else if (shape === 'triangle-equilateral') {
        a = p1;
        b = p1;
        c = p1;
      } else if (shape === 'triangle-right') {
        a = p1;
        b = p2;
        c = Math.hypot(a, b);
      } else {
        // Ensure triangle inequality for c (base)
        const minC = Math.abs(a - b) + 0.4;
        const maxC = a + b - 0.4;
        c = Math.max(minC, Math.min(maxC, c));
      }

      // Place base c along bottom: A=(0,0), B=(c,0), C=(xC, yC)
      // b = AC, a = BC
      const xC = (b * b + c * c - a * a) / (2 * c);
      const yC = Math.sqrt(Math.max(0.01, b * b - xC * xC));
      const pSemi = (a + b + c) / 2;
      const area = Math.sqrt(Math.max(0, pSemi * (pSemi - a) * (pSemi - b) * (pSemi - c)));
      const hC = (2 * area) / c;
      const rIn = area / pSemi;
      const rOut = (a * b * c) / (4 * area);

      // Angles in degrees
      const angA = (Math.acos(Math.max(-1, Math.min(1, (b * b + c * c - a * a) / (2 * b * c)))) * 180) / Math.PI;
      const angB = (Math.acos(Math.max(-1, Math.min(1, (a * a + c * c - b * b) / (2 * a * c)))) * 180) / Math.PI;
      const angC = 180 - angA - angB;

      // Incenter and Circumcenter in local coords
      const xIn = (a * 0 + b * c + c * xC) / (a + b + c);
      const yIn = (a * 0 + b * 0 + c * yC) / (a + b + c);

      // Circumcenter of (0,0), (c,0), (xC, yC)
      const xCirc = c / 2;
      const yCirc = (xC * xC + yC * yC - c * xC) / (2 * yC);

      // Fit to SVG
      const minX = Math.min(0, xC, xCirc - rOut);
      const maxX = Math.max(c, xC, xCirc + rOut);
      const minY = Math.min(0, yCirc - rOut);
      const maxY = Math.max(yC, yCirc + rOut);
      const span = Math.max(maxX - minX, maxY - minY, 2);
      const scale = Math.min(190 / Math.max(c, xC - Math.min(0, xC), 1), 145 / Math.max(yC, 1));
      const drawOx = cx - ((Math.min(0, xC) + Math.max(c, xC)) / 2) * scale;
      const drawOy = cy + (yC / 2) * scale + 12;

      const pt = (x: number, y: number) => ({ x: drawOx + x * scale, y: drawOy - y * scale });
      const A = pt(0, 0);
      const B = pt(c, 0);
      const C = pt(xC, yC);
      const Hpt = pt(xC, 0);
      const Mpt = pt(c / 2, 0);
      // Bisector from C to AB divides c in ratio b:a -> xL = c * b / (a + b)
      const xL = (c * b) / (a + b);
      const Lpt = pt(xL, 0);
      const InCenter = pt(xIn, yIn);
      const CircCenter = pt(xCirc, yCirc);
      const medianLen = 0.5 * Math.sqrt(Math.max(0, 2 * a * a + 2 * b * b - c * c));
      const bisectorLen = Math.sqrt(Math.max(0, a * b * (1 - (c * c) / ((a + b) * (a + b)))));

      void span;

      return {
        kind: 'triangle' as const,
        A,
        B,
        C,
        Hpt,
        Mpt,
        Lpt,
        InCenter,
        CircCenter,
        rInPx: rIn * scale,
        rOutPx: rOut * scale,
        isRight: shape === 'triangle-right',
        labels: { a, b, c, area, perim: a + b + c, hC, rIn, rOut, angA, angB, angC, medianLen, bisectorLen },
      };
    }

    if (shape === 'square' || shape === 'rectangle') {
      const a = p1;
      const b = shape === 'square' ? p1 : p2;
      const scale = Math.min(220 / Math.max(a, 1), 150 / Math.max(b, 1));
      const w = a * scale;
      const h = b * scale;
      const x0 = cx - w / 2;
      const y0 = cy - h / 2;
      const d = Math.hypot(a, b);
      return {
        kind: 'quad-rect' as const,
        x0,
        y0,
        w,
        h,
        a,
        b,
        d,
        area: a * b,
        perim: 2 * (a + b),
        isSquare: shape === 'square',
      };
    }

    if (shape === 'rhombus' || shape === 'parallelogram') {
      const a = p1;
      const b = shape === 'rhombus' ? p1 : p2;
      const deg = shape === 'rhombus' ? p2 : p3;
      const rad = (deg * Math.PI) / 180;
      const hVal = b * Math.sin(rad);
      const dx = b * Math.cos(rad);
      const totalW = a + Math.abs(dx);
      const scale = Math.min(230 / Math.max(totalW, 1), 150 / Math.max(hVal, 1));
      const basePx = a * scale;
      const dxPx = dx * scale;
      const hPx = hVal * scale;
      const startX = cx - (basePx + dxPx) / 2;
      const bottomY = cy + hPx / 2;
      const A = { x: startX, y: bottomY };
      const B = { x: startX + basePx, y: bottomY };
      const C = { x: startX + basePx + dxPx, y: bottomY - hPx };
      const D = { x: startX + dxPx, y: bottomY - hPx };
      const Hpt = { x: D.x, y: bottomY };
      const area = a * hVal;
      const d1 = Math.sqrt(a * a + b * b + 2 * a * b * Math.cos(rad));
      const d2 = Math.sqrt(a * a + b * b - 2 * a * b * Math.cos(rad));
      return {
        kind: 'quad-poly' as const,
        A,
        B,
        C,
        D,
        Hpt,
        a,
        b,
        hVal,
        deg,
        area,
        perim: 2 * (a + b),
        d1,
        d2,
        isRhombus: shape === 'rhombus',
      };
    }

    if (shape === 'trapezoid') {
      const a = p1;
      const b = p2;
      const hVal = p3;
      const maxBase = Math.max(a, b);
      const scale = Math.min(230 / Math.max(maxBase, 1), 150 / Math.max(hVal, 1));
      const wA = a * scale;
      const wB = b * scale;
      const hPx = hVal * scale;
      const bottomY = cy + hPx / 2;
      const topY = cy - hPx / 2;
      const A = { x: cx - wA / 2, y: bottomY };
      const B = { x: cx + wA / 2, y: bottomY };
      const C = { x: cx + wB / 2 + 12, y: topY };
      const D = { x: cx - wB / 2 + 12, y: topY };
      const Hpt = { x: D.x, y: bottomY };
      const M1 = { x: (A.x + D.x) / 2, y: (A.y + D.y) / 2 };
      const M2 = { x: (B.x + C.x) / 2, y: (B.y + C.y) / 2 };
      const midline = (a + b) / 2;
      const area = midline * hVal;
      const leg1 = Math.hypot(D.x - A.x, hPx) / scale;
      const leg2 = Math.hypot(C.x - B.x, hPx) / scale;
      return {
        kind: 'trapezoid' as const,
        A,
        B,
        C,
        D,
        Hpt,
        M1,
        M2,
        a,
        b,
        hVal,
        midline,
        area,
        perim: a + b + leg1 + leg2,
      };
    }

    // Circle, sector, segment
    const r = p1;
    const angDeg = shape === 'circle' ? 360 : p2;
    const angRad = (angDeg * Math.PI) / 180;
    const rPx = Math.min(88, Math.max(45, r * 14));
    const x1 = cx + rPx;
    const y1 = cy;
    const x2 = cx + rPx * Math.cos(angRad);
    const y2 = cy - rPx * Math.sin(angRad);
    const largeArc = angDeg > 180 ? 1 : 0;
    const arcLen = r * angRad;
    const sectorArea = 0.5 * r * r * angRad;
    const triArea = 0.5 * r * r * Math.sin(angRad);
    const segmentArea = sectorArea - triArea;
    const chord = 2 * r * Math.sin(angRad / 2);

    return {
      kind: 'round' as const,
      cx,
      cy,
      rPx,
      x1,
      y1,
      x2,
      y2,
      largeArc,
      r,
      angDeg,
      circ: 2 * Math.PI * r,
      circleArea: Math.PI * r * r,
      arcLen,
      sectorArea,
      segmentArea,
      chord,
    };
  }, [shape, p1, p2, p3]);

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--text-primary)]">
          {SHAPE_NAMES[shape]}
        </span>
        {allowShapeSwitch && (
          <select
            value={shape}
            onChange={(e) => setShape(e.target.value as PlanimetryShape)}
            className="text-xs rounded-lg px-2 py-1 bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
          >
            {Object.entries(SHAPE_NAMES).map(([k, name]) => (
              <option key={k} value={k}>
                {name}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="p-3">
        <svg viewBox="0 0 340 250" className="w-full h-auto block select-none">
          {view.kind === 'triangle' && (
            <g>
              {/* Circumscribed circle */}
              {(showExtra.circumscribed || isHL('circumscribed')) && (
                <circle
                  cx={view.CircCenter.x}
                  cy={view.CircCenter.y}
                  r={view.rOutPx}
                  fill="none"
                  stroke="#06B6D4"
                  strokeWidth={isHL('circumscribed') ? 2.5 : 1.5}
                  strokeDasharray="4 3"
                />
              )}
              {/* Inscribed circle */}
              {(showExtra.inscribed || isHL('inscribed')) && (
                <circle
                  cx={view.InCenter.x}
                  cy={view.InCenter.y}
                  r={view.rInPx}
                  fill={isHL('inscribed') ? 'rgba(16,185,129,0.12)' : 'none'}
                  stroke="#10B981"
                  strokeWidth={isHL('inscribed') ? 2.5 : 1.5}
                />
              )}
              {/* Triangle fill */}
              <polygon
                points={`${view.A.x},${view.A.y} ${view.B.x},${view.B.y} ${view.C.x},${view.C.y}`}
                fill={isHL('area') ? 'rgba(16, 185, 129, 0.25)' : 'rgba(6, 182, 212, 0.08)'}
                stroke={isHL('perimeter') ? '#F59E0B' : 'var(--text-primary)'}
                strokeWidth={isHL('perimeter') ? 3 : 2.2}
                strokeLinejoin="round"
              />
              {/* Right angle mark */}
              {view.isRight && (
                <path
                  d={`M ${view.A.x + 12} ${view.A.y} L ${view.A.x + 12} ${view.A.y - 12} L ${view.A.x} ${
                    view.A.y - 12
                  }`}
                  fill="none"
                  stroke="#F59E0B"
                  strokeWidth="1.8"
                />
              )}
              {/* Height */}
              {(showExtra.height || isHL('height')) && !view.isRight && (
                <g>
                  <line
                    x1={view.C.x}
                    y1={view.C.y}
                    x2={view.Hpt.x}
                    y2={view.Hpt.y}
                    stroke="#F59E0B"
                    strokeWidth={isHL('height') ? 3 : 1.8}
                    strokeDasharray="4 3"
                  />
                  <text
                    x={view.Hpt.x + 4}
                    y={(view.C.y + view.Hpt.y) / 2}
                    fontSize="11"
                    fill="#F59E0B"
                    fontWeight="600"
                  >
                    h
                  </text>
                </g>
              )}
              {/* Median */}
              {(showExtra.median || isHL('median')) && (
                <g>
                  <line
                    x1={view.C.x}
                    y1={view.C.y}
                    x2={view.Mpt.x}
                    y2={view.Mpt.y}
                    stroke="#06B6D4"
                    strokeWidth={isHL('median') ? 3 : 1.8}
                  />
                  <circle cx={view.Mpt.x} cy={view.Mpt.y} r="3" fill="#06B6D4" />
                  <text
                    x={(view.C.x + view.Mpt.x) / 2 + 5}
                    y={(view.C.y + view.Mpt.y) / 2}
                    fontSize="11"
                    fill="#06B6D4"
                    fontWeight="600"
                  >
                    m
                  </text>
                </g>
              )}
              {/* Bisector */}
              {(showExtra.bisector || isHL('bisector')) && (
                <g>
                  <line
                    x1={view.C.x}
                    y1={view.C.y}
                    x2={view.Lpt.x}
                    y2={view.Lpt.y}
                    stroke="#A855F7"
                    strokeWidth={isHL('bisector') ? 3 : 1.8}
                  />
                  <text
                    x={(view.C.x + view.Lpt.x) / 2 - 12}
                    y={(view.C.y + view.Lpt.y) / 2}
                    fontSize="11"
                    fill="#A855F7"
                    fontWeight="600"
                  >
                    l
                  </text>
                </g>
              )}
              {/* Side labels */}
              <text
                x={(view.A.x + view.B.x) / 2}
                y={view.A.y + 15}
                textAnchor="middle"
                fontSize="11"
                fill="var(--text-primary)"
              >
                c = {fmt(view.labels.c)}
              </text>
              <text
                x={(view.A.x + view.C.x) / 2 - 14}
                y={(view.A.y + view.C.y) / 2}
                textAnchor="end"
                fontSize="11"
                fill="var(--text-primary)"
              >
                b = {fmt(view.labels.b)}
              </text>
              <text
                x={(view.B.x + view.C.x) / 2 + 10}
                y={(view.B.y + view.C.y) / 2}
                textAnchor="start"
                fontSize="11"
                fill="var(--text-primary)"
              >
                a = {fmt(view.labels.a)}
              </text>
              {/* Vertex dots */}
              {[
                { p: view.A, t: 'A' },
                { p: view.B, t: 'B' },
                { p: view.C, t: 'C' },
              ].map((v) => (
                <circle key={v.t} cx={v.p.x} cy={v.p.y} r="3.5" fill="#10B981" />
              ))}
            </g>
          )}

          {view.kind === 'quad-rect' && (
            <g>
              <rect
                x={view.x0}
                y={view.y0}
                width={view.w}
                height={view.h}
                fill={isHL('area') ? 'rgba(16, 185, 129, 0.25)' : 'rgba(6, 182, 212, 0.08)'}
                stroke={isHL('perimeter') ? '#F59E0B' : 'var(--text-primary)'}
                strokeWidth={isHL('perimeter') ? 3 : 2.2}
              />
              {(showExtra.diagonals || isHL('diagonal')) && (
                <g>
                  <line
                    x1={view.x0}
                    y1={view.y0 + view.h}
                    x2={view.x0 + view.w}
                    y2={view.y0}
                    stroke="#F59E0B"
                    strokeWidth={isHL('diagonal') ? 3 : 1.8}
                    strokeDasharray="5 3"
                  />
                  <text
                    x={view.x0 + view.w / 2 + 8}
                    y={view.y0 + view.h / 2 - 4}
                    fontSize="11"
                    fill="#F59E0B"
                    fontWeight="600"
                  >
                    d = {fmt(view.d)}
                  </text>
                </g>
              )}
              <text x={view.x0 + view.w / 2} y={view.y0 + view.h + 16} textAnchor="middle" fontSize="11" fill="var(--text-primary)">
                a = {fmt(view.a)}
              </text>
              {!view.isSquare && (
                <text x={view.x0 - 8} y={view.y0 + view.h / 2} textAnchor="end" fontSize="11" fill="var(--text-primary)">
                  b = {fmt(view.b)}
                </text>
              )}
            </g>
          )}

          {view.kind === 'quad-poly' && (
            <g>
              <polygon
                points={`${view.A.x},${view.A.y} ${view.B.x},${view.B.y} ${view.C.x},${view.C.y} ${view.D.x},${view.D.y}`}
                fill={isHL('area') ? 'rgba(16, 185, 129, 0.25)' : 'rgba(6, 182, 212, 0.08)'}
                stroke={isHL('perimeter') ? '#F59E0B' : 'var(--text-primary)'}
                strokeWidth={isHL('perimeter') ? 3 : 2.2}
              />
              {(showExtra.diagonals || isHL('diagonal')) && (
                <g>
                  <line x1={view.A.x} y1={view.A.y} x2={view.C.x} y2={view.C.y} stroke="#06B6D4" strokeWidth="1.6" strokeDasharray="4 3" />
                  <line x1={view.B.x} y1={view.B.y} x2={view.D.x} y2={view.D.y} stroke="#A855F7" strokeWidth="1.6" strokeDasharray="4 3" />
                </g>
              )}
              {(showExtra.height || isHL('height')) && (
                <g>
                  <line x1={view.D.x} y1={view.D.y} x2={view.Hpt.x} y2={view.Hpt.y} stroke="#F59E0B" strokeWidth="2" />
                  <text x={view.D.x + 5} y={(view.D.y + view.Hpt.y) / 2} fontSize="11" fill="#F59E0B" fontWeight="600">
                    h
                  </text>
                </g>
              )}
              <text x={(view.A.x + view.B.x) / 2} y={view.A.y + 15} textAnchor="middle" fontSize="11" fill="var(--text-primary)">
                a = {fmt(view.a)}
              </text>
              <text x={(view.A.x + view.D.x) / 2 - 8} y={(view.A.y + view.D.y) / 2} textAnchor="end" fontSize="11" fill="var(--text-primary)">
                {view.isRhombus ? `α=${fmt(view.deg)}°` : `b=${fmt(view.b)}`}
              </text>
            </g>
          )}

          {view.kind === 'trapezoid' && (
            <g>
              <polygon
                points={`${view.A.x},${view.A.y} ${view.B.x},${view.B.y} ${view.C.x},${view.C.y} ${view.D.x},${view.D.y}`}
                fill={isHL('area') ? 'rgba(16, 185, 129, 0.25)' : 'rgba(6, 182, 212, 0.08)'}
                stroke={isHL('perimeter') ? '#F59E0B' : 'var(--text-primary)'}
                strokeWidth={isHL('perimeter') ? 3 : 2.2}
              />
              {/* Midline */}
              <line
                x1={view.M1.x}
                y1={view.M1.y}
                x2={view.M2.x}
                y2={view.M2.y}
                stroke="#06B6D4"
                strokeWidth={isHL('midline') ? 3 : 2}
                strokeDasharray="5 3"
              />
              <text x={(view.M1.x + view.M2.x) / 2 + 10} y={view.M1.y - 5} fontSize="10" fill="#06B6D4" fontWeight="600">
                m = {fmt(view.midline)}
              </text>
              {/* Height */}
              <line x1={view.D.x} y1={view.D.y} x2={view.Hpt.x} y2={view.Hpt.y} stroke="#F59E0B" strokeWidth="2" />
              <text x={view.D.x + 5} y={(view.D.y + view.Hpt.y) / 2 + 12} fontSize="11" fill="#F59E0B" fontWeight="600">
                h = {fmt(view.hVal)}
              </text>
              <text x={(view.A.x + view.B.x) / 2} y={view.A.y + 15} textAnchor="middle" fontSize="11" fill="var(--text-primary)">
                a = {fmt(view.a)}
              </text>
              <text x={(view.D.x + view.C.x) / 2} y={view.D.y - 7} textAnchor="middle" fontSize="11" fill="var(--text-primary)">
                b = {fmt(view.b)}
              </text>
            </g>
          )}

          {view.kind === 'round' && (
            <g>
              {/* Base circle */}
              <circle
                cx={view.cx}
                cy={view.cy}
                r={view.rPx}
                fill={shape === 'circle' && isHL('area') ? 'rgba(16,185,129,0.22)' : 'rgba(6,182,212,0.06)'}
                stroke={shape === 'circle' && isHL('perimeter') ? '#F59E0B' : 'var(--text-secondary)'}
                strokeWidth={shape === 'circle' && isHL('perimeter') ? 3 : 1.6}
              />
              {shape === 'circle' && (
                <g>
                  <line x1={view.cx} y1={view.cy} x2={view.cx + view.rPx} y2={view.cy} stroke="#10B981" strokeWidth="2.5" />
                  <line x1={view.cx - view.rPx} y1={view.cy} x2={view.cx} y2={view.cy} stroke="#06B6D4" strokeWidth="1.8" strokeDasharray="4 3" />
                  <text x={view.cx + view.rPx / 2} y={view.cy - 6} textAnchor="middle" fontSize="11" fill="#10B981" fontWeight="600">
                    r = {fmt(view.r)}
                  </text>
                </g>
              )}
              {shape === 'sector' && (
                <g>
                  <path
                    d={`M ${view.cx} ${view.cy} L ${view.x1} ${view.y1} A ${view.rPx} ${view.rPx} 0 ${view.largeArc} 0 ${view.x2} ${view.y2} Z`}
                    fill="rgba(16, 185, 129, 0.28)"
                    stroke="#10B981"
                    strokeWidth="2.2"
                  />
                  <path
                    d={`M ${view.x1} ${view.y1} A ${view.rPx} ${view.rPx} 0 ${view.largeArc} 0 ${view.x2} ${view.y2}`}
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth="3.5"
                  />
                  <line x1={view.x1} y1={view.y1} x2={view.x2} y2={view.y2} stroke="#06B6D4" strokeWidth="1.6" strokeDasharray="4 3" />
                </g>
              )}
              {shape === 'segment' && (
                <g>
                  <path
                    d={`M ${view.x1} ${view.y1} A ${view.rPx} ${view.rPx} 0 ${view.largeArc} 0 ${view.x2} ${view.y2} Z`}
                    fill="rgba(16, 185, 129, 0.35)"
                    stroke="#10B981"
                    strokeWidth="2.2"
                  />
                  <line x1={view.cx} y1={view.cy} x2={view.x1} y2={view.y1} stroke="var(--text-muted)" strokeDasharray="3 3" />
                  <line x1={view.cx} y1={view.cy} x2={view.x2} y2={view.y2} stroke="var(--text-muted)" strokeDasharray="3 3" />
                </g>
              )}
              <circle cx={view.cx} cy={view.cy} r="3.5" fill="var(--text-primary)" />
            </g>
          )}
        </svg>

        {/* Interactive element toggles for triangles & quads */}
        {view.kind === 'triangle' && (
          <div className="flex flex-wrap gap-1.5 mb-3">
            {[
              { key: 'height', label: 'Высота h' },
              { key: 'median', label: 'Медиана m' },
              { key: 'bisector', label: 'Биссектриса l' },
              { key: 'inscribed', label: 'Впис. окр. r' },
              { key: 'circumscribed', label: 'Опис. окр. R' },
            ].map((item) => {
              const active = showExtra[item.key as keyof typeof showExtra];
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setShowExtra((s) => ({ ...s, [item.key]: !s[item.key as keyof typeof s] }));
                    setActiveHighlight(active ? null : item.key);
                  }}
                  className={`px-2 py-1 rounded-md text-[11px] border transition-colors ${
                    active
                      ? 'bg-[var(--accent-emerald)]/15 border-[var(--accent-emerald)] text-[var(--accent-emerald)]'
                      : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Parameter sliders */}
        <div className="space-y-2 border-t border-[var(--border-subtle)] pt-2.5">
          {shape === 'triangle-any' && (
            <div className="grid grid-cols-3 gap-2">
              <SliderBox label="a" value={p1} min={3} max={10} step={0.5} onChange={setP1} />
              <SliderBox label="b" value={p2} min={3} max={10} step={0.5} onChange={setP2} />
              <SliderBox label="c" value={p3} min={3} max={10} step={0.5} onChange={setP3} />
            </div>
          )}
          {shape === 'triangle-isosceles' && (
            <div className="grid grid-cols-2 gap-2">
              <SliderBox label="Боковая a" value={p1} min={3} max={10} step={0.5} onChange={setP1} />
              <SliderBox label="Основание c" value={p2} min={2} max={10} step={0.5} onChange={setP2} />
            </div>
          )}
          {shape === 'triangle-equilateral' && (
            <SliderBox label="Сторона a" value={p1} min={2} max={12} step={0.5} onChange={setP1} />
          )}
          {shape === 'triangle-right' && (
            <div className="grid grid-cols-2 gap-2">
              <SliderBox label="Катет a" value={p1} min={2} max={10} step={0.5} onChange={setP1} />
              <SliderBox label="Катет b" value={p2} min={2} max={10} step={0.5} onChange={setP2} />
            </div>
          )}
          {shape === 'square' && (
            <SliderBox label="Сторона a" value={p1} min={2} max={12} step={0.5} onChange={setP1} />
          )}
          {shape === 'rectangle' && (
            <div className="grid grid-cols-2 gap-2">
              <SliderBox label="Длина a" value={p1} min={2} max={12} step={0.5} onChange={setP1} />
              <SliderBox label="Ширина b" value={p2} min={2} max={10} step={0.5} onChange={setP2} />
            </div>
          )}
          {shape === 'rhombus' && (
            <div className="grid grid-cols-2 gap-2">
              <SliderBox label="Сторона a" value={p1} min={2} max={10} step={0.5} onChange={setP1} />
              <SliderBox label="Угол α (°)" value={p2} min={25} max={85} step={5} onChange={setP2} />
            </div>
          )}
          {shape === 'parallelogram' && (
            <div className="grid grid-cols-3 gap-2">
              <SliderBox label="a" value={p1} min={3} max={12} step={0.5} onChange={setP1} />
              <SliderBox label="b" value={p2} min={2} max={9} step={0.5} onChange={setP2} />
              <SliderBox label="α (°)" value={p3} min={30} max={85} step={5} onChange={setP3} />
            </div>
          )}
          {shape === 'trapezoid' && (
            <div className="grid grid-cols-3 gap-2">
              <SliderBox label="Осн. a" value={p1} min={4} max={12} step={0.5} onChange={setP1} />
              <SliderBox label="Осн. b" value={p2} min={2} max={9} step={0.5} onChange={setP2} />
              <SliderBox label="Высота h" value={p3} min={2} max={8} step={0.5} onChange={setP3} />
            </div>
          )}
          {shape === 'circle' && (
            <SliderBox label="Радиус r" value={p1} min={1} max={10} step={0.5} onChange={setP1} />
          )}
          {(shape === 'sector' || shape === 'segment') && (
            <div className="grid grid-cols-2 gap-2">
              <SliderBox label="Радиус r" value={p1} min={2} max={10} step={0.5} onChange={setP1} />
              <SliderBox label="Угол α (°)" value={p2} min={20} max={240} step={5} onChange={setP2} />
            </div>
          )}
        </div>

        {/* Live computed metrics */}
        <div className="grid grid-cols-2 gap-2 mt-3 pt-2.5 border-t border-[var(--border-subtle)]">
          {view.kind === 'triangle' && (
            <>
              <Metric title="Площадь S" value={`${fmt(view.labels.area)} см²`} />
              <Metric title="Периметр P" value={`${fmt(view.labels.perim)} см`} />
              <Metric title="Высота h_c" value={`${fmt(view.labels.hC)} см`} />
              <Metric title="Радиусы r / R" value={`${fmt(view.labels.rIn)} / ${fmt(view.labels.rOut)} см`} />
            </>
          )}
          {view.kind === 'quad-rect' && (
            <>
              <Metric title="Площадь S" value={`${fmt(view.area)} см²`} />
              <Metric title="Периметр P" value={`${fmt(view.perim)} см`} />
              <Metric title="Диагональ d" value={`${fmt(view.d)} см`} />
            </>
          )}
          {view.kind === 'quad-poly' && (
            <>
              <Metric title="Площадь S" value={`${fmt(view.area)} см²`} />
              <Metric title="Периметр P" value={`${fmt(view.perim)} см`} />
              <Metric title="Высота h" value={`${fmt(view.hVal)} см`} />
              <Metric title="Диагонали d₁, d₂" value={`${fmt(view.d1)} / ${fmt(view.d2)} см`} />
            </>
          )}
          {view.kind === 'trapezoid' && (
            <>
              <Metric title="Площадь S" value={`${fmt(view.area)} см²`} />
              <Metric title="Средняя линия m" value={`${fmt(view.midline)} см`} />
              <Metric title="Периметр P" value={`${fmt(view.perim)} см`} />
            </>
          )}
          {view.kind === 'round' && (
            <>
              {shape === 'circle' ? (
                <>
                  <Metric title="Длина окружности C" value={`${fmt(view.circ)} см`} />
                  <Metric title="Площадь круга S" value={`${fmt(view.circleArea)} см²`} />
                  <Metric title="Диаметр d" value={`${fmt(2 * view.r)} см`} />
                </>
              ) : shape === 'sector' ? (
                <>
                  <Metric title="Длина дуги l" value={`${fmt(view.arcLen)} см`} />
                  <Metric title="Площадь сектора" value={`${fmt(view.sectorArea)} см²`} />
                  <Metric title="Хорда c" value={`${fmt(view.chord)} см`} />
                </>
              ) : (
                <>
                  <Metric title="Площадь сегмента" value={`${fmt(view.segmentArea)} см²`} />
                  <Metric title="Площадь сектора" value={`${fmt(view.sectorArea)} см²`} />
                  <Metric title="Хорда c" value={`${fmt(view.chord)} см`} />
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

const SliderBox: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step, onChange }) => (
  <div className="space-y-1">
    <div className="flex justify-between text-[11px]">
      <span className="text-[var(--text-secondary)]">{label}</span>
      <span className="font-mono-math font-semibold text-[var(--accent-emerald)]">{fmt(value)}</span>
    </div>
    <input
      type="range"
      className="w-full math-slider"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
    />
  </div>
);

const Metric: React.FC<{ title: string; value: string }> = ({ title, value }) => (
  <div className="rounded-lg px-2.5 py-1.5 bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
    <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">{title}</div>
    <div className="text-xs font-mono-math font-medium text-[var(--text-primary)]">{value}</div>
  </div>
);
