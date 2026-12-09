import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import type { FunctionGraphPreset } from '../../types/math';
import { useApp } from '../../context/AppContext';

interface FunctionGraphEngineProps {
  preset: FunctionGraphPreset;
  allowPresetSwitch?: boolean;
}

interface SliderDef {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
}

interface PresetSpec {
  name: string;
  sliders: SliderDef[];
  trigGrid?: boolean;
}

const PRESET_SPECS: Record<FunctionGraphPreset, PresetSpec> = {
  linear: {
    name: 'Линейная: y = kx + b',
    sliders: [
      { key: 'k', label: 'k (угловой коэфф.)', min: -4, max: 4, step: 0.25, defaultValue: 1.5 },
      { key: 'b', label: 'b (сдвиг по Y)', min: -5, max: 5, step: 0.5, defaultValue: 1 },
    ],
  },
  quadratic: {
    name: 'Квадратичная: y = ax² + bx + c',
    sliders: [
      { key: 'a', label: 'a', min: -3, max: 3, step: 0.25, defaultValue: 1 },
      { key: 'b', label: 'b', min: -6, max: 6, step: 0.5, defaultValue: -2 },
      { key: 'c', label: 'c', min: -5, max: 5, step: 0.5, defaultValue: -3 },
    ],
  },
  inverse: {
    name: 'Обратная пропорциональность: y = k / x',
    sliders: [{ key: 'k', label: 'k', min: -6, max: 6, step: 0.5, defaultValue: 2 }],
  },
  power: {
    name: 'Степенная: y = a · xⁿ',
    sliders: [
      { key: 'a', label: 'a', min: -2, max: 2, step: 0.25, defaultValue: 1 },
      { key: 'n', label: 'n (степень)', min: -2, max: 4, step: 1, defaultValue: 3 },
    ],
  },
  root: {
    name: 'Корневая: y = a√(x − h) + k',
    sliders: [
      { key: 'a', label: 'a', min: -2.5, max: 2.5, step: 0.25, defaultValue: 1.5 },
      { key: 'h', label: 'h (сдвиг X)', min: -4, max: 4, step: 0.5, defaultValue: 0 },
      { key: 'k', label: 'k (сдвиг Y)', min: -4, max: 4, step: 0.5, defaultValue: 0 },
    ],
  },
  exponential: {
    name: 'Показательная: y = aˣ',
    sliders: [
      { key: 'a', label: 'a (основание > 0)', min: 0.2, max: 4, step: 0.1, defaultValue: 2 },
    ],
  },
  logarithmic: {
    name: 'Логарифмическая: y = logₐ(x)',
    sliders: [
      { key: 'a', label: 'a (основание > 0, a≠1)', min: 0.2, max: 4, step: 0.1, defaultValue: 2 },
    ],
  },
  sine: {
    name: 'Синусоида: y = A·sin(Bx + C) + D',
    trigGrid: true,
    sliders: [
      { key: 'A', label: 'A (амплитуда)', min: 0.5, max: 3, step: 0.25, defaultValue: 1.5 },
      { key: 'B', label: 'B (частота)', min: 0.5, max: 3, step: 0.5, defaultValue: 1 },
      { key: 'C', label: 'C (сдвиг фазы)', min: -3.14, max: 3.14, step: 0.39, defaultValue: 0 },
      { key: 'D', label: 'D (сдвиг по Y)', min: -2, max: 2, step: 0.5, defaultValue: 0 },
    ],
  },
  cosine: {
    name: 'Косинусоида: y = A·cos(Bx + C) + D',
    trigGrid: true,
    sliders: [
      { key: 'A', label: 'A (амплитуда)', min: 0.5, max: 3, step: 0.25, defaultValue: 1.5 },
      { key: 'B', label: 'B (частота)', min: 0.5, max: 3, step: 0.5, defaultValue: 1 },
      { key: 'C', label: 'C (сдвиг фазы)', min: -3.14, max: 3.14, step: 0.39, defaultValue: 0 },
      { key: 'D', label: 'D (сдвиг по Y)', min: -2, max: 2, step: 0.5, defaultValue: 0 },
    ],
  },
  tangent: {
    name: 'Тангенсоида: y = A·tg(Bx)',
    trigGrid: true,
    sliders: [
      { key: 'A', label: 'A (масштаб)', min: 0.5, max: 2.5, step: 0.25, defaultValue: 1 },
      { key: 'B', label: 'B (частота)', min: 0.5, max: 2, step: 0.5, defaultValue: 1 },
    ],
  },
  cotangent: {
    name: 'Котангенсоида: y = A·ctg(Bx)',
    trigGrid: true,
    sliders: [
      { key: 'A', label: 'A (масштаб)', min: 0.5, max: 2.5, step: 0.25, defaultValue: 1 },
      { key: 'B', label: 'B (частота)', min: 0.5, max: 2, step: 0.5, defaultValue: 1 },
    ],
  },
  modulus: {
    name: 'Функция с модулем: y = a|x − h| + k',
    sliders: [
      { key: 'a', label: 'a', min: -3, max: 3, step: 0.5, defaultValue: 1 },
      { key: 'h', label: 'h (вершина X)', min: -4, max: 4, step: 0.5, defaultValue: 1 },
      { key: 'k', label: 'k (вершина Y)', min: -4, max: 4, step: 0.5, defaultValue: -2 },
    ],
  },
  'exp-log-symmetry': {
    name: 'Симметрия y = aˣ и y = logₐ(x) отн. y = x',
    sliders: [
      { key: 'a', label: 'Основание a', min: 0.3, max: 3.5, step: 0.1, defaultValue: 2 },
      { key: 'p', label: 'Точка p', min: -1.5, max: 2, step: 0.25, defaultValue: 1 },
    ],
  },
  'derivative-tangent': {
    name: 'Касательная и производная f′(x₀)',
    sliders: [
      { key: 'fn', label: 'Функция (1: x², 2: 0.5x³−1.5x, 3: sin x)', min: 1, max: 3, step: 1, defaultValue: 1 },
      { key: 'x0', label: 'Точка касания x₀', min: -3, max: 3, step: 0.1, defaultValue: 1 },
    ],
  },
  'integral-area': {
    name: 'Площадь криволинейной трапеции ∫f(x)dx',
    sliders: [
      { key: 'fn', label: 'Функция (1: 0.4x²+0.5, 2: 4−0.5x², 3: sin x+1.5)', min: 1, max: 3, step: 1, defaultValue: 1 },
      { key: 'a', label: 'Нижний предел a', min: -3, max: 2, step: 0.25, defaultValue: -1 },
      { key: 'b', label: 'Верхний предел b', min: -2, max: 3.5, step: 0.25, defaultValue: 2 },
    ],
  },
  'limit-approach': {
    name: 'Предел функции при x → a',
    sliders: [
      { key: 'a', label: 'Точка a', min: -2, max: 2, step: 0.5, defaultValue: 1 },
      { key: 'dx', label: 'Отклонение Δx', min: -1.5, max: 1.5, step: 0.05, defaultValue: 0.6 },
    ],
  },
  'extrema-analysis': {
    name: 'Исследование y = ax³ + bx',
    sliders: [
      { key: 'a', label: 'a', min: -1, max: 1, step: 0.1, defaultValue: 0.3 },
      { key: 'b', label: 'b', min: -4, max: 4, step: 0.5, defaultValue: -2 },
    ],
  },
  'equation-intersection': {
    name: 'Графическое решение: f(x) = kx + b',
    sliders: [
      { key: 'k', label: 'k (наклон прямой)', min: -2, max: 2, step: 0.25, defaultValue: 0.5 },
      { key: 'b', label: 'b (сдвиг прямой)', min: -3, max: 4, step: 0.25, defaultValue: 1.5 },
    ],
  },
  'vieta-parabola': {
    name: 'Теорема Виета: y = x² + px + q',
    sliders: [
      { key: 'x1', label: 'Корень x₁', min: -4, max: 4, step: 0.5, defaultValue: -1 },
      { key: 'x2', label: 'Корень x₂', min: -4, max: 4, step: 0.5, defaultValue: 3 },
    ],
  },
};

function fmt(n: number): string {
  if (!Number.isFinite(n)) return '—';
  const r = Math.round(n * 100) / 100;
  return Number.isInteger(r) ? String(r) : r.toFixed(2);
}

function simpsonIntegral(f: (x: number) => number, a: number, b: number, steps = 120): number {
  if (Math.abs(b - a) < 1e-6) return 0;
  const n = steps % 2 === 0 ? steps : steps + 1;
  const h = (b - a) / n;
  let sum = f(a) + f(b);
  for (let i = 1; i < n; i++) {
    const x = a + i * h;
    sum += (i % 2 === 0 ? 2 : 4) * f(x);
  }
  return (sum * h) / 3;
}

export const FunctionGraphEngine: React.FC<FunctionGraphEngineProps> = ({
  preset: initialPreset,
  allowPresetSwitch = false,
}) => {
  const { theme } = useApp();
  const [preset, setPreset] = useState<FunctionGraphPreset>(initialPreset);
  const spec = PRESET_SPECS[preset];

  useEffect(() => {
    setPreset(initialPreset);
  }, [initialPreset]);

  const [params, setParams] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    PRESET_SPECS[initialPreset].sliders.forEach((s) => {
      init[s.key] = s.defaultValue;
    });
    return init;
  });

  useEffect(() => {
    const next: Record<string, number> = {};
    PRESET_SPECS[preset].sliders.forEach((s) => {
      next[s.key] = s.defaultValue;
    });
    setParams(next);
  }, [preset]);

  const [scale, setScale] = useState<number>(36); // px per math unit
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });

  const resetView = () => {
    setScale(36);
    setOffset({ x: 0, y: 0 });
  };

  // Compute safe base values
  const getVal = (k: string, def = 1) => (params[k] !== undefined ? params[k] : def);

  const mathAnalysis = useMemo(() => {
    const info: { label: string; value: string }[] = [];
    if (preset === 'linear') {
      const k = getVal('k', 1.5);
      const b = getVal('b', 1);
      info.push({ label: 'D(y)', value: '(-∞; +∞)' });
      info.push({ label: 'E(y)', value: k === 0 ? `{${fmt(b)}}` : '(-∞; +∞)' });
      info.push({
        label: 'Характер',
        value: k > 0 ? 'Возрастает' : k < 0 ? 'Убывает' : 'Постоянная',
      });
      if (k !== 0) info.push({ label: 'Нуль функции', value: `x = ${fmt(-b / k)}` });
    } else if (preset === 'quadratic') {
      const a = getVal('a', 1);
      const b = getVal('b', -2);
      const c = getVal('c', -3);
      if (Math.abs(a) < 0.01) {
        info.push({ label: 'Внимание', value: 'При a=0 вырождается в прямую' });
      } else {
        const xv = -b / (2 * a);
        const yv = a * xv * xv + b * xv + c;
        const D = b * b - 4 * a * c;
        info.push({ label: 'Вершина', value: `(${fmt(xv)}; ${fmt(yv)})` });
        info.push({ label: 'D(y)', value: '(-∞; +∞)' });
        info.push({
          label: 'E(y)',
          value: a > 0 ? `[${fmt(yv)}; +∞)` : `(-∞; ${fmt(yv)}]`,
        });
        if (D > 0) {
          const r1 = (-b - Math.sqrt(D)) / (2 * a);
          const r2 = (-b + Math.sqrt(D)) / (2 * a);
          info.push({ label: 'Корни', value: `${fmt(Math.min(r1, r2))}; ${fmt(Math.max(r1, r2))}` });
        } else if (Math.abs(D) < 1e-6) {
          info.push({ label: 'Корень', value: fmt(xv) });
        } else {
          info.push({ label: 'Корни', value: 'Нет действительных' });
        }
      }
    } else if (preset === 'inverse') {
      const k = getVal('k', 2);
      info.push({ label: 'D(y)', value: '(-∞; 0) ∪ (0; +∞)' });
      info.push({ label: 'E(y)', value: k === 0 ? '{0}' : '(-∞; 0) ∪ (0; +∞)' });
      info.push({ label: 'Асимптоты', value: 'x = 0, y = 0' });
    } else if (preset === 'exponential') {
      const a = Math.abs(getVal('a', 2) - 1) < 0.05 ? 1.1 : getVal('a', 2);
      info.push({ label: 'D(y)', value: '(-∞; +∞)' });
      info.push({ label: 'E(y)', value: '(0; +∞)' });
      info.push({ label: 'Точка', value: '(0; 1)' });
      info.push({ label: 'Монотонность', value: a > 1 ? 'Возрастает' : 'Убывает' });
    } else if (preset === 'logarithmic') {
      const a = Math.abs(getVal('a', 2) - 1) < 0.05 ? 1.1 : getVal('a', 2);
      info.push({ label: 'D(y)', value: '(0; +∞)' });
      info.push({ label: 'E(y)', value: '(-∞; +∞)' });
      info.push({ label: 'Точка', value: '(1; 0)' });
      info.push({ label: 'Монотонность', value: a > 1 ? 'Возрастает' : 'Убывает' });
    } else if (preset === 'sine' || preset === 'cosine') {
      const A = getVal('A', 1.5);
      const B = getVal('B', 1);
      const D = getVal('D', 0);
      info.push({ label: 'Амплитуда', value: fmt(Math.abs(A)) });
      info.push({ label: 'Период T', value: `${fmt((2 * Math.PI) / Math.abs(B))} (2π/${fmt(B)})` });
      info.push({ label: 'E(y)', value: `[${fmt(D - Math.abs(A))}; ${fmt(D + Math.abs(A))}]` });
    } else if (preset === 'derivative-tangent') {
      const fn = Math.round(getVal('fn', 1));
      const x0 = getVal('x0', 1);
      const f = (x: number) =>
        fn === 1 ? x * x : fn === 2 ? 0.5 * x * x * x - 1.5 * x : Math.sin(x);
      const df = (x: number) =>
        fn === 1 ? 2 * x : fn === 2 ? 1.5 * x * x - 1.5 : Math.cos(x);
      const y0 = f(x0);
      const k = df(x0);
      const deg = (Math.atan(k) * 180) / Math.PI;
      info.push({ label: 'f(x₀)', value: fmt(y0) });
      info.push({ label: 'f′(x₀) = k', value: fmt(k) });
      info.push({ label: 'Угол наклона α', value: `${fmt(deg)}°` });
    } else if (preset === 'integral-area') {
      const fn = Math.round(getVal('fn', 1));
      const a = getVal('a', -1);
      const b = getVal('b', 2);
      const f = (x: number) =>
        fn === 1 ? 0.4 * x * x + 0.5 : fn === 2 ? 4 - 0.5 * x * x : Math.sin(x) + 1.5;
      const val = simpsonIntegral(f, a, b);
      info.push({ label: 'Пределы', value: `[${fmt(Math.min(a, b))}; ${fmt(Math.max(a, b))}]` });
      info.push({ label: '∫ f(x) dx', value: fmt(val) });
      info.push({ label: 'Площадь S', value: `${fmt(Math.abs(val))} кв. ед.` });
    } else if (preset === 'vieta-parabola') {
      const x1 = getVal('x1', -1);
      const x2 = getVal('x2', 3);
      const p = -(x1 + x2);
      const q = x1 * x2;
      info.push({ label: 'Уравнение', value: `x² ${p >= 0 ? '+' : '−'} ${fmt(Math.abs(p))}x ${q >= 0 ? '+' : '−'} ${fmt(Math.abs(q))} = 0` });
      info.push({ label: 'x₁ + x₂ = −p', value: fmt(x1 + x2) });
      info.push({ label: 'x₁ · x₂ = q', value: fmt(x1 * x2) });
    } else if (preset === 'exp-log-symmetry') {
      const a = Math.abs(getVal('a', 2) - 1) < 0.08 ? 1.2 : getVal('a', 2);
      const p = getVal('p', 1);
      const ap = Math.pow(a, p);
      info.push({ label: 'На y = aˣ', value: `(${fmt(p)}; ${fmt(ap)})` });
      info.push({ label: 'На y = logₐx', value: `(${fmt(ap)}; ${fmt(p)})` });
      info.push({ label: 'Ось симметрии', value: 'y = x' });
    } else if (preset === 'root') {
      const h = getVal('h', 0);
      const a = getVal('a', 1.5);
      const k = getVal('k', 0);
      info.push({ label: 'D(y)', value: `[${fmt(h)}; +∞)` });
      info.push({ label: 'E(y)', value: a >= 0 ? `[${fmt(k)}; +∞)` : `(-∞; ${fmt(k)}]` });
      info.push({ label: 'Начало', value: `(${fmt(h)}; ${fmt(k)})` });
    } else if (preset === 'modulus') {
      const h = getVal('h', 1);
      const k = getVal('k', -2);
      const a = getVal('a', 1);
      info.push({ label: 'Вершина', value: `(${fmt(h)}; ${fmt(k)})` });
      info.push({ label: 'E(y)', value: a >= 0 ? `[${fmt(k)}; +∞)` : `(-∞; ${fmt(k)}]` });
    }
    return info;
  }, [preset, params]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const isDark = theme === 'dark';
    const bg = isDark ? '#0D131B' : '#FFFFFF';
    const gridCol = isDark ? 'rgba(148, 163, 184, 0.1)' : 'rgba(15, 23, 42, 0.08)';
    const subGridCol = isDark ? 'rgba(148, 163, 184, 0.04)' : 'rgba(15, 23, 42, 0.03)';
    const axisCol = isDark ? 'rgba(248, 250, 252, 0.45)' : 'rgba(15, 23, 42, 0.5)';
    const textCol = isDark ? '#94A3B8' : '#64748B';
    const primaryCol = '#10B981';
    const secondaryCol = '#06B6D4';
    const highlightCol = '#F59E0B';

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const cx = width / 2 + offset.x;
    const cy = height / 2 + offset.y;
    const toScreenX = (x: number) => cx + x * scale;
    const toScreenY = (y: number) => cy - y * scale;
    const toMathX = (px: number) => (px - cx) / scale;
    const toMathY = (py: number) => (cy - py) / scale;

    const xMin = toMathX(0);
    const xMax = toMathX(width);
    const yMin = toMathY(height);
    const yMax = toMathY(0);

    // Grid spacing
    const stepX = spec.trigGrid ? Math.PI / 2 : 1;
    const stepY = 1;

    // Draw subgrid
    ctx.strokeStyle = subGridCol;
    ctx.lineWidth = 1;
    const subStep = stepX / 2;
    for (let x = Math.floor(xMin / subStep) * subStep; x <= xMax; x += subStep) {
      const sx = toScreenX(x);
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, height);
      ctx.stroke();
    }
    for (let y = Math.floor(yMin / 0.5) * 0.5; y <= yMax; y += 0.5) {
      const sy = toScreenY(y);
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(width, sy);
      ctx.stroke();
    }

    // Major grid & labels
    ctx.strokeStyle = gridCol;
    ctx.fillStyle = textCol;
    ctx.font = '11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    for (let i = Math.floor(xMin / stepX); i <= Math.ceil(xMax / stepX); i++) {
      const x = i * stepX;
      const sx = toScreenX(x);
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, height);
      ctx.stroke();

      if (i !== 0 && sx > 16 && sx < width - 16) {
        let label = String(i);
        if (spec.trigGrid) {
          if (i === 1) label = 'π/2';
          else if (i === -1) label = '-π/2';
          else if (i === 2) label = 'π';
          else if (i === -2) label = '-π';
          else if (i % 2 === 0) label = `${i / 2}π`;
          else label = `${i}π/2`;
        }
        const labelY = Math.min(Math.max(cy + 6, 6), height - 18);
        ctx.fillText(label, sx, labelY);
      }
    }

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let j = Math.floor(yMin / stepY); j <= Math.ceil(yMax / stepY); j++) {
      const sy = toScreenY(j);
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(width, sy);
      ctx.stroke();
      if (j !== 0 && sy > 12 && sy < height - 12) {
        const labelX = Math.min(Math.max(cx - 6, 24), width - 8);
        ctx.fillText(String(j), labelX, sy);
      }
    }

    // Coordinate Axes
    ctx.strokeStyle = axisCol;
    ctx.lineWidth = 1.5;
    if (cy >= 0 && cy <= height) {
      ctx.beginPath();
      ctx.moveTo(0, cy);
      ctx.lineTo(width, cy);
      ctx.stroke();
      ctx.fillStyle = axisCol;
      ctx.font = '600 12px Inter, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('x', width - 8, cy - 14);
    }
    if (cx >= 0 && cx <= width) {
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, height);
      ctx.stroke();
      ctx.fillStyle = axisCol;
      ctx.font = '600 12px Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('y', cx + 8, 12);
    }

    // Origin O
    if (cx >= 12 && cx <= width - 12 && cy >= 12 && cy <= height - 12) {
      ctx.fillStyle = textCol;
      ctx.font = '11px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText('0', cx - 5, cy + 5);
    }

    const plotCurve = (
      fn: (x: number) => number,
      color: string,
      lineWidth = 2.5,
      dashed = false,
      jumpThreshold = 15
    ) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      if (dashed) ctx.setLineDash([6, 5]);
      ctx.beginPath();
      let started = false;
      let prevY = 0;
      const samples = width * 2;
      for (let i = 0; i <= samples; i++) {
        const px = (i / samples) * width;
        const x = toMathX(px);
        const y = fn(x);
        if (!Number.isFinite(y) || Math.abs(y) > 80) {
          started = false;
          continue;
        }
        const py = toScreenY(y);
        if (!started || Math.abs(y - prevY) > jumpThreshold) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
        prevY = y;
      }
      ctx.stroke();
      ctx.restore();
    };

    const drawPoint = (x: number, y: number, color: string, label?: string, hollow = false) => {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const sx = toScreenX(x);
      const sy = toScreenY(y);
      ctx.save();
      ctx.beginPath();
      ctx.arc(sx, sy, 5, 0, Math.PI * 2);
      if (hollow) {
        ctx.fillStyle = bg;
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.2;
        ctx.stroke();
      } else {
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = bg;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      if (label) {
        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.fillStyle = color;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText(label, sx + 7, sy - 5);
      }
      ctx.restore();
    };

    // Draw specific preset
    if (preset === 'linear') {
      const k = getVal('k', 1.5);
      const b = getVal('b', 1);
      plotCurve((x) => k * x + b, primaryCol);
      drawPoint(0, b, secondaryCol, `(0; ${fmt(b)})`);
      if (Math.abs(k) > 0.01) drawPoint(-b / k, 0, highlightCol, `(${fmt(-b / k)}; 0)`);
    } else if (preset === 'quadratic') {
      const a = getVal('a', 1);
      const b = getVal('b', -2);
      const c = getVal('c', -3);
      plotCurve((x) => a * x * x + b * x + c, primaryCol);
      if (Math.abs(a) >= 0.01) {
        const xv = -b / (2 * a);
        const yv = a * xv * xv + b * xv + c;
        // axis of symmetry
        ctx.save();
        ctx.strokeStyle = secondaryCol;
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(toScreenX(xv), 0);
        ctx.lineTo(toScreenX(xv), height);
        ctx.stroke();
        ctx.restore();
        drawPoint(xv, yv, highlightCol, `V(${fmt(xv)}; ${fmt(yv)})`);
        drawPoint(0, c, secondaryCol, `(0; ${fmt(c)})`);
        const D = b * b - 4 * a * c;
        if (D > 0) {
          drawPoint((-b - Math.sqrt(D)) / (2 * a), 0, primaryCol);
          drawPoint((-b + Math.sqrt(D)) / (2 * a), 0, primaryCol);
        }
      }
    } else if (preset === 'inverse') {
      const k = getVal('k', 2);
      plotCurve((x) => (Math.abs(x) < 0.02 ? NaN : k / x), primaryCol, 2.5, false, 8);
      if (k !== 0) {
        const s = Math.sqrt(Math.abs(k));
        drawPoint(s, k / s, secondaryCol);
        drawPoint(-s, -k / s, secondaryCol);
      }
    } else if (preset === 'power') {
      const a = getVal('a', 1);
      const n = Math.round(getVal('n', 3));
      plotCurve((x) => (n < 0 && Math.abs(x) < 0.02 ? NaN : a * Math.pow(x, n)), primaryCol, 2.5, false, 10);
      if (n >= 0) drawPoint(0, 0, secondaryCol, '(0; 0)');
      drawPoint(1, a, highlightCol, `(1; ${fmt(a)})`);
    } else if (preset === 'root') {
      const a = getVal('a', 1.5);
      const h = getVal('h', 0);
      const k = getVal('k', 0);
      plotCurve((x) => (x < h ? NaN : a * Math.sqrt(x - h) + k), primaryCol);
      drawPoint(h, k, highlightCol, `(${fmt(h)}; ${fmt(k)})`);
    } else if (preset === 'exponential') {
      const rawA = getVal('a', 2);
      const a = Math.abs(rawA - 1) < 0.05 ? 1.1 : rawA;
      plotCurve((x) => Math.pow(a, x), primaryCol);
      drawPoint(0, 1, highlightCol, '(0; 1)');
      drawPoint(1, a, secondaryCol, `(1; ${fmt(a)})`);
    } else if (preset === 'logarithmic') {
      const rawA = getVal('a', 2);
      const a = Math.abs(rawA - 1) < 0.05 ? 1.1 : rawA;
      plotCurve((x) => (x <= 0.005 ? NaN : Math.log(x) / Math.log(a)), primaryCol);
      drawPoint(1, 0, highlightCol, '(1; 0)');
      drawPoint(a, 1, secondaryCol, `(${fmt(a)}; 1)`);
    } else if (preset === 'sine') {
      const A = getVal('A', 1.5);
      const B = getVal('B', 1);
      const C = getVal('C', 0);
      const D = getVal('D', 0);
      plotCurve((x) => A * Math.sin(B * x + C) + D, primaryCol);
      drawPoint(-C / B, D, highlightCol);
    } else if (preset === 'cosine') {
      const A = getVal('A', 1.5);
      const B = getVal('B', 1);
      const C = getVal('C', 0);
      const D = getVal('D', 0);
      plotCurve((x) => A * Math.cos(B * x + C) + D, primaryCol);
      drawPoint(-C / B, A + D, highlightCol);
    } else if (preset === 'tangent') {
      const A = getVal('A', 1);
      const B = getVal('B', 1);
      // asymptotes
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.35)';
      ctx.setLineDash([4, 4]);
      for (let k = -5; k <= 5; k++) {
        const ax = (Math.PI / 2 + k * Math.PI) / B;
        ctx.beginPath();
        ctx.moveTo(toScreenX(ax), 0);
        ctx.lineTo(toScreenX(ax), height);
        ctx.stroke();
      }
      ctx.restore();
      plotCurve((x) => {
        const c = Math.cos(B * x);
        return Math.abs(c) < 0.04 ? NaN : A * Math.tan(B * x);
      }, primaryCol, 2.4, false, 8);
    } else if (preset === 'cotangent') {
      const A = getVal('A', 1);
      const B = getVal('B', 1);
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.35)';
      ctx.setLineDash([4, 4]);
      for (let k = -5; k <= 5; k++) {
        const ax = (k * Math.PI) / B;
        ctx.beginPath();
        ctx.moveTo(toScreenX(ax), 0);
        ctx.lineTo(toScreenX(ax), height);
        ctx.stroke();
      }
      ctx.restore();
      plotCurve((x) => {
        const s = Math.sin(B * x);
        return Math.abs(s) < 0.04 ? NaN : (A * Math.cos(B * x)) / s;
      }, primaryCol, 2.4, false, 8);
    } else if (preset === 'modulus') {
      const a = getVal('a', 1);
      const h = getVal('h', 1);
      const k = getVal('k', -2);
      plotCurve((x) => a * Math.abs(x - h) + k, primaryCol);
      drawPoint(h, k, highlightCol, `(${fmt(h)}; ${fmt(k)})`);
    } else if (preset === 'exp-log-symmetry') {
      const rawA = getVal('a', 2);
      const a = Math.abs(rawA - 1) < 0.08 ? 1.2 : rawA;
      const p = getVal('p', 1);
      const ap = Math.pow(a, p);
      plotCurve((x) => x, textCol, 1.4, true);
      plotCurve((x) => Math.pow(a, x), primaryCol, 2.5);
      plotCurve((x) => (x <= 0.005 ? NaN : Math.log(x) / Math.log(a)), secondaryCol, 2.5);
      // segment connecting symmetric points
      ctx.save();
      ctx.strokeStyle = highlightCol;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(toScreenX(p), toScreenY(ap));
      ctx.lineTo(toScreenX(ap), toScreenY(p));
      ctx.stroke();
      ctx.restore();
      drawPoint(p, ap, primaryCol, `(${fmt(p)}; ${fmt(ap)})`);
      drawPoint(ap, p, secondaryCol, `(${fmt(ap)}; ${fmt(p)})`);
    } else if (preset === 'derivative-tangent') {
      const fnIdx = Math.round(getVal('fn', 1));
      const x0 = getVal('x0', 1);
      const f = (x: number) =>
        fnIdx === 1 ? x * x : fnIdx === 2 ? 0.5 * x * x * x - 1.5 * x : Math.sin(x);
      const df = (x: number) =>
        fnIdx === 1 ? 2 * x : fnIdx === 2 ? 1.5 * x * x - 1.5 : Math.cos(x);
      const y0 = f(x0);
      const k = df(x0);
      plotCurve(f, primaryCol, 2.6);
      plotCurve((x) => y0 + k * (x - x0), highlightCol, 2);
      // Slope triangle dx = 1, dy = k
      ctx.save();
      ctx.strokeStyle = secondaryCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(toScreenX(x0), toScreenY(y0));
      ctx.lineTo(toScreenX(x0 + 1), toScreenY(y0));
      ctx.lineTo(toScreenX(x0 + 1), toScreenY(y0 + k));
      ctx.stroke();
      ctx.fillStyle = secondaryCol;
      ctx.font = '11px "JetBrains Mono", monospace';
      ctx.fillText('Δx=1', toScreenX(x0 + 0.5), toScreenY(y0) + 12);
      ctx.fillText(`Δy=${fmt(k)}`, toScreenX(x0 + 1.08), toScreenY(y0 + k / 2));
      ctx.restore();
      drawPoint(x0, y0, highlightCol, `(${fmt(x0)}; ${fmt(y0)})`);
    } else if (preset === 'integral-area') {
      const fnIdx = Math.round(getVal('fn', 1));
      const rawA = getVal('a', -1);
      const rawB = getVal('b', 2);
      const a = Math.min(rawA, rawB);
      const b = Math.max(rawA, rawB);
      const f = (x: number) =>
        fnIdx === 1 ? 0.4 * x * x + 0.5 : fnIdx === 2 ? 4 - 0.5 * x * x : Math.sin(x) + 1.5;

      // Shaded area
      ctx.save();
      ctx.fillStyle = isDark ? 'rgba(16, 185, 129, 0.25)' : 'rgba(5, 150, 105, 0.2)';
      ctx.beginPath();
      ctx.moveTo(toScreenX(a), toScreenY(0));
      const steps = 120;
      for (let i = 0; i <= steps; i++) {
        const x = a + ((b - a) * i) / steps;
        ctx.lineTo(toScreenX(x), toScreenY(f(x)));
      }
      ctx.lineTo(toScreenX(b), toScreenY(0));
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = secondaryCol;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(toScreenX(a), toScreenY(0));
      ctx.lineTo(toScreenX(a), toScreenY(f(a)));
      ctx.moveTo(toScreenX(b), toScreenY(0));
      ctx.lineTo(toScreenX(b), toScreenY(f(b)));
      ctx.stroke();
      ctx.restore();

      plotCurve(f, primaryCol, 2.6);
      drawPoint(a, 0, secondaryCol, `a=${fmt(a)}`);
      drawPoint(b, 0, secondaryCol, `b=${fmt(b)}`);
    } else if (preset === 'limit-approach') {
      const a = getVal('a', 1);
      const dx = getVal('dx', 0.6);
      const xCur = a + (Math.abs(dx) < 0.03 ? 0.03 : dx);
      const f = (x: number) => x + a; // (x^2 - a^2)/(x - a) = x + a for x != a
      plotCurve(f, primaryCol, 2.6);
      drawPoint(a, 2 * a, highlightCol, `L = ${fmt(2 * a)}`, true);
      drawPoint(xCur, f(xCur), secondaryCol, `x=${fmt(xCur)}`);
    } else if (preset === 'extrema-analysis') {
      const a = getVal('a', 0.3);
      const b = getVal('b', -2);
      const f = (x: number) => a * x * x * x + b * x;
      plotCurve(f, primaryCol, 2.6);
      if (a !== 0 && -b / (3 * a) > 0) {
        const xc = Math.sqrt(-b / (3 * a));
        drawPoint(-xc, f(-xc), highlightCol, `extr (${fmt(-xc)}; ${fmt(f(-xc))})`);
        drawPoint(xc, f(xc), secondaryCol, `extr (${fmt(xc)}; ${fmt(f(xc))})`);
      }
      drawPoint(0, 0, primaryCol, 'перегиб (0;0)');
    } else if (preset === 'equation-intersection') {
      const k = getVal('k', 0.5);
      const b = getVal('b', 1.5);
      plotCurve((x) => 0.4 * x * x - 1, primaryCol, 2.6);
      plotCurve((x) => k * x + b, secondaryCol, 2.3);
      // 0.4 x^2 - k x - (1 + b) = 0
      const A = 0.4;
      const B = -k;
      const C = -(1 + b);
      const D = B * B - 4 * A * C;
      if (D >= 0) {
        const r1 = (-B - Math.sqrt(D)) / (2 * A);
        const r2 = (-B + Math.sqrt(D)) / (2 * A);
        drawPoint(r1, k * r1 + b, highlightCol, `x₁=${fmt(r1)}`);
        if (D > 1e-4) drawPoint(r2, k * r2 + b, highlightCol, `x₂=${fmt(r2)}`);
      }
    } else if (preset === 'vieta-parabola') {
      const x1 = getVal('x1', -1);
      const x2 = getVal('x2', 3);
      plotCurve((x) => (x - x1) * (x - x2), primaryCol, 2.6);
      drawPoint(x1, 0, highlightCol, `x₁=${fmt(x1)}`);
      drawPoint(x2, 0, highlightCol, `x₂=${fmt(x2)}`);
      const xv = (x1 + x2) / 2;
      drawPoint(xv, (xv - x1) * (xv - x2), secondaryCol, `V(${fmt(xv)}; ${fmt((xv - x1) * (xv - x2))})`);
    }
  }, [preset, params, scale, offset, theme, spec.trigGrid]);

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
        <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
          {spec.name}
        </div>
        <div className="flex items-center gap-1">
          {allowPresetSwitch && (
            <select
              value={preset}
              onChange={(e) => setPreset(e.target.value as FunctionGraphPreset)}
              className="text-xs rounded-lg px-2 py-1 bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] mr-1"
            >
              {Object.entries(PRESET_SPECS).map(([key, item]) => (
                <option key={key} value={key}>
                  {item.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(s * 1.2, 120))}
            className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
            title="Приблизить"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(s / 1.2, 14))}
            className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
            title="Отдалить"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={resetView}
            className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
            title="Сбросить вид"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="relative w-full h-[290px] sm:h-[320px] select-none cursor-grab active:cursor-grabbing">
        <canvas
          ref={canvasRef}
          className="w-full h-full block"
          onPointerDown={(e) => {
            dragRef.current = { active: true, x: e.clientX, y: e.clientY };
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!dragRef.current.active) return;
            const dx = e.clientX - dragRef.current.x;
            const dy = e.clientY - dragRef.current.y;
            dragRef.current = { active: true, x: e.clientX, y: e.clientY };
            setOffset((o) => ({ x: o.x + dx, y: o.y + dy }));
          }}
          onPointerUp={() => {
            dragRef.current.active = false;
          }}
          onWheel={(e) => {
            e.preventDefault();
            const factor = e.deltaY < 0 ? 1.1 : 0.9;
            setScale((s) => Math.min(Math.max(s * factor, 14), 120));
          }}
        />
        <div className="absolute bottom-2 right-2 text-[10px] px-2 py-0.5 rounded bg-[var(--bg-surface)]/80 border border-[var(--border-subtle)] text-[var(--text-muted)] pointer-events-none">
          Перетаскивайте график • Колёсико — масштаб
        </div>
      </div>

      {/* Interactive sliders */}
      <div className="p-3.5 border-t border-[var(--border-subtle)] space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {spec.sliders.map((slider) => {
            const val = getVal(slider.key, slider.defaultValue);
            return (
              <div key={slider.key} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-[var(--text-secondary)]">{slider.label}</span>
                  <span className="font-mono-math font-semibold text-[var(--accent-emerald)]">
                    {fmt(val)}
                  </span>
                </div>
                <input
                  type="range"
                  className="w-full math-slider"
                  min={slider.min}
                  max={slider.max}
                  step={slider.step}
                  value={val}
                  onChange={(e) =>
                    setParams((prev) => ({ ...prev, [slider.key]: parseFloat(e.target.value) }))
                  }
                />
              </div>
            );
          })}
        </div>

        {/* Properties Summary */}
        {mathAnalysis.length > 0 && (
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--border-subtle)]">
            {mathAnalysis.map((item) => (
              <div
                key={item.label}
                className="rounded-lg px-2.5 py-1.5 bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
              >
                <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  {item.label}
                </div>
                <div className="text-xs font-mono-math font-medium text-[var(--text-primary)] truncate">
                  {item.value}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
