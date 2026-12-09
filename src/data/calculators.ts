import type { CalculatorPreset } from '../types/math';

function f(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return '—';
  const factor = Math.pow(10, digits);
  const r = Math.round(n * factor) / factor;
  return Number.isInteger(r) ? String(r) : r.toFixed(digits).replace(/\.?0+$/, '');
}

export const CALCULATOR_PRESETS: CalculatorPreset[] = [
  {
    id: 'calc-cylinder',
    title: 'Цилиндр: площади и объём',
    category: 'Стереометрия',
    formulaLatex: 'S_{\\text{осн}} = \\pi r^2,\\quad S_{\\text{бок}} = 2\\pi r h,\\quad V = \\pi r^2 h',
    description: 'Вычисляет площадь основания, боковую, полную поверхность и объём цилиндра по радиусу и высоте.',
    syncShape3D: 'cylinder',
    inputs: [
      { key: 'r', label: 'Радиус основания', symbol: 'r', unit: 'см', min: 0.5, max: 20, step: 0.5, defaultValue: 3 },
      { key: 'h', label: 'Высота цилиндра', symbol: 'h', unit: 'см', min: 0.5, max: 30, step: 0.5, defaultValue: 5 },
    ],
    compute: ({ r, h }) => {
      if (r <= 0 || h <= 0) {
        return { steps: [], resultLatex: '', summary: '', error: 'Радиус и высота должны быть строго положительными (> 0).' };
      }
      const sBase = Math.PI * r * r;
      const sLat = 2 * Math.PI * r * h;
      const sTot = 2 * sBase + sLat;
      const vol = sBase * h;
      return {
        steps: [
          {
            label: '1. Площадь одного основания',
            latex: `S_{\\text{осн}} = \\pi \\cdot ${f(r)}^2 = ${f(r * r)}\\pi \\approx ${f(sBase)}\\text{ см}^2`,
          },
          {
            label: '2. Боковая поверхность',
            latex: `S_{\\text{бок}} = 2\\pi \\cdot ${f(r)} \\cdot ${f(h)} = ${f(2 * r * h)}\\pi \\approx ${f(sLat)}\\text{ см}^2`,
          },
          {
            label: '3. Полная поверхность (2 основания + боковая)',
            latex: `S_{\\text{полн}} = 2\\cdot ${f(sBase)} + ${f(sLat)} = ${f(2 * r * r + 2 * r * h)}\\pi \\approx ${f(sTot)}\\text{ см}^2`,
          },
          {
            label: '4. Объём цилиндра',
            latex: `V = \\pi \\cdot ${f(r)}^2 \\cdot ${f(h)} = ${f(r * r * h)}\\pi \\approx ${f(vol)}\\text{ см}^3`,
          },
        ],
        resultLatex: `V = ${f(r * r * h)}\\pi \\approx ${f(vol)}\\text{ см}^3,\\quad S_{\\text{полн}} \\approx ${f(sTot)}\\text{ см}^2`,
        summary: `V ≈ ${f(vol)} см³ | Sполн ≈ ${f(sTot)} см²`,
      };
    },
  },
  {
    id: 'calc-cone',
    title: 'Конус: образующая, площадь и объём',
    category: 'Стереометрия',
    formulaLatex: 'l = \\sqrt{r^2 + h^2},\\quad S_{\\text{бок}} = \\pi r l,\\quad V = \\frac{1}{3}\\pi r^2 h',
    description: 'Находит образующую l по теореме Пифагора, площади поверхностей и объём конуса.',
    syncShape3D: 'cone',
    inputs: [
      { key: 'r', label: 'Радиус основания', symbol: 'r', unit: 'см', min: 0.5, max: 20, step: 0.5, defaultValue: 3 },
      { key: 'h', label: 'Высота конуса', symbol: 'h', unit: 'см', min: 0.5, max: 30, step: 0.5, defaultValue: 4 },
    ],
    compute: ({ r, h }) => {
      if (r <= 0 || h <= 0) {
        return { steps: [], resultLatex: '', summary: '', error: 'Радиус и высота должны быть > 0.' };
      }
      const l = Math.hypot(r, h);
      const sBase = Math.PI * r * r;
      const sLat = Math.PI * r * l;
      const sTot = sBase + sLat;
      const vol = (1 / 3) * sBase * h;
      return {
        steps: [
          { label: '1. Образующая конуса', latex: `l = \\sqrt{${f(r)}^2 + ${f(h)}^2} = \\sqrt{${f(r * r + h * h)}} \\approx ${f(l)}\\text{ см}` },
          { label: '2. Площадь основания', latex: `S_{\\text{осн}} = \\pi \\cdot ${f(r)}^2 \\approx ${f(sBase)}\\text{ см}^2` },
          { label: '3. Боковая и полная поверхность', latex: `S_{\\text{бок}} = \\pi \\cdot ${f(r)} \\cdot ${f(l)} \\approx ${f(sLat)}\\text{ см}^2,\\quad S_{\\text{полн}} \\approx ${f(sTot)}\\text{ см}^2` },
          { label: '4. Объём конуса', latex: `V = \\frac{1}{3}\\pi \\cdot ${f(r)}^2 \\cdot ${f(h)} \\approx ${f(vol)}\\text{ см}^3` },
        ],
        resultLatex: `V \\approx ${f(vol)}\\text{ см}^3,\\quad S_{\\text{полн}} \\approx ${f(sTot)}\\text{ см}^2`,
        summary: `l ≈ ${f(l)} см | V ≈ ${f(vol)} см³`,
      };
    },
  },
  {
    id: 'calc-cube',
    title: 'Куб: диагонали, площади и объём',
    category: 'Стереометрия',
    formulaLatex: 'S_{\\text{полн}} = 6a^2,\\quad V = a^3,\\quad d_{\\text{простр}} = a\\sqrt{3}',
    description: 'Полный расчёт параметров куба по длине ребра a.',
    syncShape3D: 'cube',
    inputs: [
      { key: 'a', label: 'Длина ребра', symbol: 'a', unit: 'см', min: 0.5, max: 25, step: 0.5, defaultValue: 4 },
    ],
    compute: ({ a }) => {
      if (a <= 0) return { steps: [], resultLatex: '', summary: '', error: 'Ребро a должно быть > 0.' };
      const sBase = a * a;
      const sLat = 4 * a * a;
      const sTot = 6 * a * a;
      const vol = a * a * a;
      const dFace = a * Math.SQRT2;
      const dSpace = a * Math.sqrt(3);
      return {
        steps: [
          { label: '1. Площадь одной грани (основания)', latex: `S_{\\text{осн}} = ${f(a)}^2 = ${f(sBase)}\\text{ см}^2` },
          { label: '2. Боковая и полная поверхность', latex: `S_{\\text{бок}} = 4\\cdot ${f(sBase)} = ${f(sLat)}\\text{ см}^2,\\quad S_{\\text{полн}} = 6\\cdot ${f(sBase)} = ${f(sTot)}\\text{ см}^2` },
          { label: '3. Объём куба', latex: `V = ${f(a)}^3 = ${f(vol)}\\text{ см}^3` },
          { label: '4. Диагональ грани и пространственная диагональ', latex: `d_{\\text{гр}} = ${f(a)}\\sqrt{2} \\approx ${f(dFace)}\\text{ см},\\quad d = ${f(a)}\\sqrt{3} \\approx ${f(dSpace)}\\text{ см}` },
        ],
        resultLatex: `V = ${f(vol)}\\text{ см}^3,\\quad S_{\\text{полн}} = ${f(sTot)}\\text{ см}^2`,
        summary: `V = ${f(vol)} см³ | Sполн = ${f(sTot)} см²`,
      };
    },
  },
  {
    id: 'calc-parallelepiped',
    title: 'Прямоугольный параллелепипед',
    category: 'Стереометрия',
    formulaLatex: 'S_{\\text{бок}} = 2h(a+b),\\quad S_{\\text{полн}} = 2(ab+ah+bh),\\quad V = abh',
    description: 'Вычисляет площади, объём и диагональ параллелепипеда.',
    syncShape3D: 'parallelepiped',
    inputs: [
      { key: 'a', label: 'Длина', symbol: 'a', unit: 'см', min: 0.5, max: 25, step: 0.5, defaultValue: 5 },
      { key: 'b', label: 'Ширина', symbol: 'b', unit: 'см', min: 0.5, max: 25, step: 0.5, defaultValue: 3 },
      { key: 'h', label: 'Высота', symbol: 'h', unit: 'см', min: 0.5, max: 25, step: 0.5, defaultValue: 4 },
    ],
    compute: ({ a, b, h }) => {
      if (a <= 0 || b <= 0 || h <= 0) return { steps: [], resultLatex: '', summary: '', error: 'Все измерения должны быть > 0.' };
      const sBase = a * b;
      const sLat = 2 * h * (a + b);
      const sTot = 2 * (a * b + a * h + b * h);
      const vol = a * b * h;
      const diag = Math.hypot(a, b, h);
      return {
        steps: [
          { label: '1. Площадь основания', latex: `S_{\\text{осн}} = ${f(a)} \\cdot ${f(b)} = ${f(sBase)}\\text{ см}^2` },
          { label: '2. Боковая поверхность', latex: `S_{\\text{бок}} = 2 \\cdot ${f(h)}(${f(a)} + ${f(b)}) = ${f(sLat)}\\text{ см}^2` },
          { label: '3. Полная поверхность', latex: `S_{\\text{полн}} = 2(${f(sBase)} + ${f(a * h)} + ${f(b * h)}) = ${f(sTot)}\\text{ см}^2` },
          { label: '4. Объём и диагональ', latex: `V = ${f(vol)}\\text{ см}^3,\\quad d = \\sqrt{${f(a)}^2+${f(b)}^2+${f(h)}^2} \\approx ${f(diag)}\\text{ см}` },
        ],
        resultLatex: `V = ${f(vol)}\\text{ см}^3,\\quad S_{\\text{полн}} = ${f(sTot)}\\text{ см}^2`,
        summary: `V = ${f(vol)} см³ | d ≈ ${f(diag)} см`,
      };
    },
  },
  {
    id: 'calc-pyramid',
    title: 'Правильная 4-угольная пирамида',
    category: 'Стереометрия',
    formulaLatex: 'S_{\\text{бок}} = \\frac{1}{2}P_{\\text{осн}}l,\\quad V = \\frac{1}{3}S_{\\text{осн}}h',
    description: 'Находит апофему l, боковую поверхность и объём правильной квадратной пирамиды.',
    syncShape3D: 'pyramid',
    inputs: [
      { key: 'a', label: 'Сторона квадрата в основании', symbol: 'a', unit: 'см', min: 1, max: 20, step: 0.5, defaultValue: 6 },
      { key: 'h', label: 'Высота пирамиды', symbol: 'h', unit: 'см', min: 1, max: 25, step: 0.5, defaultValue: 4 },
    ],
    compute: ({ a, h }) => {
      if (a <= 0 || h <= 0) return { steps: [], resultLatex: '', summary: '', error: 'Сторона и высота должны быть > 0.' };
      const sBase = a * a;
      const rIn = a / 2;
      const l = Math.hypot(h, rIn);
      const P = 4 * a;
      const sLat = 0.5 * P * l;
      const sTot = sBase + sLat;
      const vol = (1 / 3) * sBase * h;
      return {
        steps: [
          { label: '1. Площадь и периметр основания', latex: `S_{\\text{осн}} = ${f(a)}^2 = ${f(sBase)}\\text{ см}^2,\\quad P_{\\text{осн}} = 4\\cdot ${f(a)} = ${f(P)}\\text{ см}` },
          { label: '2. Апофема (из прямоугольного Δ с катетами h и a/2)', latex: `l = \\sqrt{${f(h)}^2 + (${f(rIn)})^2} \\approx ${f(l)}\\text{ см}` },
          { label: '3. Боковая и полная поверхность', latex: `S_{\\text{бок}} = \\frac{1}{2}\\cdot ${f(P)}\\cdot ${f(l)} \\approx ${f(sLat)}\\text{ см}^2,\\quad S_{\\text{полн}} \\approx ${f(sTot)}\\text{ см}^2` },
          { label: '4. Объём пирамиды', latex: `V = \\frac{1}{3}\\cdot ${f(sBase)}\\cdot ${f(h)} \\approx ${f(vol)}\\text{ см}^3` },
        ],
        resultLatex: `V \\approx ${f(vol)}\\text{ см}^3,\\quad S_{\\text{полн}} \\approx ${f(sTot)}\\text{ см}^2`,
        summary: `l ≈ ${f(l)} см | V ≈ ${f(vol)} см³`,
      };
    },
  },
  {
    id: 'calc-sphere',
    title: 'Шар и сфера',
    category: 'Стереометрия',
    formulaLatex: 'S = 4\\pi r^2,\\quad V = \\frac{4}{3}\\pi r^3',
    description: 'Площадь сферической поверхности и объём шара по радиусу r.',
    syncShape3D: 'sphere',
    inputs: [
      { key: 'r', label: 'Радиус шара', symbol: 'r', unit: 'см', min: 0.5, max: 20, step: 0.5, defaultValue: 3 },
    ],
    compute: ({ r }) => {
      if (r <= 0) return { steps: [], resultLatex: '', summary: '', error: 'Радиус r должен быть > 0.' };
      const S = 4 * Math.PI * r * r;
      const V = (4 / 3) * Math.PI * r * r * r;
      return {
        steps: [
          { label: '1. Площадь поверхности сферы', latex: `S = 4\\pi \\cdot ${f(r)}^2 = ${f(4 * r * r)}\\pi \\approx ${f(S)}\\text{ см}^2` },
          { label: '2. Объём шара', latex: `V = \\frac{4}{3}\\pi \\cdot ${f(r)}^3 = ${f((4 * r * r * r) / 3)}\\pi \\approx ${f(V)}\\text{ см}^3` },
        ],
        resultLatex: `S \\approx ${f(S)}\\text{ см}^2,\\quad V \\approx ${f(V)}\\text{ см}^3`,
        summary: `S ≈ ${f(S)} см² | V ≈ ${f(V)} см³`,
      };
    },
  },
  {
    id: 'calc-frustum-cone',
    title: 'Усечённый конус',
    category: 'Стереометрия',
    formulaLatex: 'S_{\\text{бок}} = \\pi(R+r)l,\\quad V = \\frac{1}{3}\\pi h(R^2+Rr+r^2)',
    description: 'Вычисляет образующую, площади оснований, боковую поверхность и объём усечённого конуса.',
    syncShape3D: 'frustum-cone',
    inputs: [
      { key: 'R', label: 'Нижний радиус', symbol: 'R', unit: 'см', min: 1, max: 20, step: 0.5, defaultValue: 5 },
      { key: 'r2', label: 'Верхний радиус', symbol: 'r', unit: 'см', min: 0.5, max: 18, step: 0.5, defaultValue: 2 },
      { key: 'h', label: 'Высота', symbol: 'h', unit: 'см', min: 1, max: 25, step: 0.5, defaultValue: 4 },
    ],
    compute: ({ R, r2, h }) => {
      if (R <= 0 || r2 <= 0 || h <= 0) return { steps: [], resultLatex: '', summary: '', error: 'Все параметры должны быть > 0.' };
      if (r2 >= R) return { steps: [], resultLatex: '', summary: '', error: 'Для наглядности выберите нижний радиус R больше верхнего r.' };
      const l = Math.hypot(h, R - r2);
      const sLat = Math.PI * (R + r2) * l;
      const sTot = sLat + Math.PI * (R * R + r2 * r2);
      const vol = (Math.PI * h * (R * R + R * r2 + r2 * r2)) / 3;
      return {
        steps: [
          { label: '1. Образующая', latex: `l = \\sqrt{${f(h)}^2 + (${f(R)} - ${f(r2)})^2} \\approx ${f(l)}\\text{ см}` },
          { label: '2. Боковая и полная поверхность', latex: `S_{\\text{бок}} = \\pi(${f(R)}+${f(r2)})\\cdot ${f(l)} \\approx ${f(sLat)}\\text{ см}^2,\\quad S_{\\text{полн}} \\approx ${f(sTot)}\\text{ см}^2` },
          { label: '3. Объём', latex: `V = \\frac{1}{3}\\pi\\cdot ${f(h)}(${f(R)}^2+${f(R)}\\cdot${f(r2)}+${f(r2)}^2) \\approx ${f(vol)}\\text{ см}^3` },
        ],
        resultLatex: `V \\approx ${f(vol)}\\text{ см}^3,\\quad S_{\\text{полн}} \\approx ${f(sTot)}\\text{ см}^2`,
        summary: `l ≈ ${f(l)} см | V ≈ ${f(vol)} см³`,
      };
    },
  },
  {
    id: 'calc-heron',
    title: 'Треугольник: формула Герона и радиусы',
    category: 'Планиметрия',
    formulaLatex: 'S = \\sqrt{p(p-a)(p-b)(p-c)},\\quad p = \\frac{a+b+c}{2}',
    description: 'Находит площадь, периметр, высоту h_c, радиусы вписанной (r) и описанной (R) окружностей.',
    syncShape2D: 'triangle-any',
    inputs: [
      { key: 'a', label: 'Сторона a', symbol: 'a', unit: 'см', min: 1, max: 30, step: 0.5, defaultValue: 5 },
      { key: 'b', label: 'Сторона b', symbol: 'b', unit: 'см', min: 1, max: 30, step: 0.5, defaultValue: 6 },
      { key: 'c', label: 'Сторона c', symbol: 'c', unit: 'см', min: 1, max: 30, step: 0.5, defaultValue: 7 },
    ],
    compute: ({ a, b, c }) => {
      if (a + b <= c || a + c <= b || b + c <= a) {
        return {
          steps: [],
          resultLatex: '',
          summary: '',
          error: 'Нарушено неравенство треугольника: сумма любых двух сторон должна быть больше третьей!',
        };
      }
      const p = (a + b + c) / 2;
      const S = Math.sqrt(p * (p - a) * (p - b) * (p - c));
      const rIn = S / p;
      const rOut = (a * b * c) / (4 * S);
      const hc = (2 * S) / c;
      return {
        steps: [
          { label: '1. Полупериметр p', latex: `p = \\frac{${f(a)} + ${f(b)} + ${f(c)}}{2} = ${f(p)}\\text{ см}` },
          { label: '2. Площадь по формуле Герона', latex: `S = \\sqrt{${f(p)}(${f(p - a)})(${f(p - b)})(${f(p - c)})} \\approx ${f(S)}\\text{ см}^2` },
          { label: '3. Высота к стороне c', latex: `h_c = \\frac{2S}{c} = \\frac{2\\cdot ${f(S)}}{${f(c)}} \\approx ${f(hc)}\\text{ см}` },
          { label: '4. Радиусы вписанной и описанной окружностей', latex: `r = \\frac{S}{p} \\approx ${f(rIn)}\\text{ см},\\quad R = \\frac{abc}{4S} \\approx ${f(rOut)}\\text{ см}` },
        ],
        resultLatex: `S \\approx ${f(S)}\\text{ см}^2,\\quad r \\approx ${f(rIn)}\\text{ см},\\quad R \\approx ${f(rOut)}\\text{ см}`,
        summary: `S ≈ ${f(S)} см² | r ≈ ${f(rIn)} | R ≈ ${f(rOut)}`,
      };
    },
  },
  {
    id: 'calc-quadratic',
    title: 'Квадратное уравнение: дискриминант и корни',
    category: 'Уравнения',
    formulaLatex: 'ax^2 + bx + c = 0,\\quad D = b^2 - 4ac,\\quad x_{1,2} = \\frac{-b \\pm \\sqrt{D}}{2a}',
    description: 'Пошагово вычисляет дискриминант, корни, а также сумму и произведение по теореме Виета.',
    inputs: [
      { key: 'a', label: 'Коэффициент a (a ≠ 0)', symbol: 'a', min: -10, max: 10, step: 0.5, defaultValue: 1 },
      { key: 'b', label: 'Коэффициент b', symbol: 'b', min: -20, max: 20, step: 0.5, defaultValue: -5 },
      { key: 'c', label: 'Свободный член c', symbol: 'c', min: -20, max: 20, step: 0.5, defaultValue: 6 },
    ],
    compute: ({ a, b, c }) => {
      if (Math.abs(a) < 1e-6) {
        return { steps: [], resultLatex: '', summary: '', error: 'При a = 0 уравнение становится линейным (bx + c = 0), а не квадратным.' };
      }
      const D = b * b - 4 * a * c;
      const steps = [
        { label: '1. Вычисляем дискриминант D', latex: `D = (${f(b)})^2 - 4\\cdot (${f(a)})\\cdot (${f(c)}) = ${f(D)}` },
      ];
      if (D < 0) {
        steps.push({ label: '2. Анализ знака D', latex: `D < 0 \\implies \\text{действительных корней нет}` });
        return { steps, resultLatex: 'x \\in \\varnothing', summary: 'D < 0 (нет действительных корней)' };
      }
      if (Math.abs(D) < 1e-8) {
        const x = -b / (2 * a);
        steps.push({ label: '2. Единственный корень (D = 0)', latex: `x = \\frac{-(${f(b)})}{2\\cdot (${f(a)})} = ${f(x)}` });
        return { steps, resultLatex: `x = ${f(x)}`, summary: `x = ${f(x)}` };
      }
      const sq = Math.sqrt(D);
      const x1 = (-b - sq) / (2 * a);
      const x2 = (-b + sq) / (2 * a);
      steps.push({ label: '2. Находим корни', latex: `x_1 = \\frac{${f(-b)} - ${f(sq)}}{${f(2 * a)}} = ${f(x1)},\\quad x_2 = \\frac{${f(-b)} + ${f(sq)}}{${f(2 * a)}} = ${f(x2)}` });
      steps.push({ label: '3. Проверка по теореме Виета', latex: `x_1 + x_2 = ${f(x1 + x2)} = -\\frac{b}{a},\\quad x_1 \\cdot x_2 = ${f(x1 * x2)} = \\frac{c}{a}` });
      return {
        steps,
        resultLatex: `x_1 = ${f(x1)},\\quad x_2 = ${f(x2)}`,
        summary: `x₁ = ${f(x1)}, x₂ = ${f(x2)}`,
      };
    },
  },
  {
    id: 'calc-trig-deg',
    title: 'Тригонометрия: радианы и значения функций',
    category: 'Тригонометрия',
    formulaLatex: '\\alpha_{\\text{рад}} = \\frac{\\alpha^\\circ \\cdot \\pi}{180^\\circ},\\quad \\sin^2\\alpha + \\cos^2\\alpha = 1',
    description: 'Переводит градусы в радианы и вычисляет sin, cos, tg, ctg.',
    inputs: [
      { key: 'deg', label: 'Угол в градусах', symbol: 'α', unit: '°', min: -360, max: 360, step: 5, defaultValue: 60 },
    ],
    compute: ({ deg }) => {
      const rad = (deg * Math.PI) / 180;
      const s = Math.sin(rad);
      const c = Math.cos(rad);
      const t = Math.abs(c) < 1e-6 ? NaN : s / c;
      const ct = Math.abs(s) < 1e-6 ? NaN : c / s;
      return {
        steps: [
          { label: '1. Перевод в радианы', latex: `\\alpha = \\frac{${f(deg)}^\\circ \\cdot \\pi}{180^\\circ} \\approx ${f(rad, 4)}\\text{ рад}` },
          { label: '2. Синус и косинус', latex: `\\sin(${f(deg)}^\\circ) \\approx ${f(s, 4)},\\quad \\cos(${f(deg)}^\\circ) \\approx ${f(c, 4)}` },
          {
            label: '3. Тангенс и котангенс',
            latex: `\\operatorname{tg} = ${Number.isFinite(t) ? f(t, 4) : '\\text{не опред.}'},\\quad \\operatorname{ctg} = ${Number.isFinite(ct) ? f(ct, 4) : '\\text{не опред.}'}`,
          },
        ],
        resultLatex: `\\sin \\approx ${f(s, 3)},\\quad \\cos \\approx ${f(c, 3)}`,
        summary: `${f(rad, 3)} рад | sin≈${f(s, 3)} | cos≈${f(c, 3)}`,
      };
    },
  },
  {
    id: 'calc-log',
    title: 'Логарифм и переход к новому основанию',
    category: 'Алгебра',
    formulaLatex: '\\log_a b = \\frac{\\ln b}{\\ln a}',
    description: 'Вычисляет логарифм с проверкой всех ограничений ОДЗ (a > 0, a ≠ 1, b > 0).',
    inputs: [
      { key: 'a', label: 'Основание логарифма', symbol: 'a', min: 0.2, max: 20, step: 0.5, defaultValue: 2 },
      { key: 'b', label: 'Аргумент (подлогарифм.)', symbol: 'b', min: 0.2, max: 128, step: 0.5, defaultValue: 8 },
    ],
    compute: ({ a, b }) => {
      if (a <= 0 || Math.abs(a - 1) < 1e-6 || b <= 0) {
        return { steps: [], resultLatex: '', summary: '', error: 'Нарушена ОДЗ логарифма: требуется a > 0, a ≠ 1 и b > 0.' };
      }
      const val = Math.log(b) / Math.log(a);
      return {
        steps: [
          { label: '1. Проверка ОДЗ', latex: `a = ${f(a)} > 0, a \\neq 1;\\quad b = ${f(b)} > 0 \\;\\checkmark` },
          { label: '2. Формула перехода к натуральному логарифму', latex: `\\log_{${f(a)}}(${f(b)}) = \\frac{\\ln ${f(b)}}{\\ln ${f(a)}} = \\frac{${f(Math.log(b), 4)}}{${f(Math.log(a), 4)}}` },
          { label: '3. Проверка по определению', latex: `${f(a)}^{${f(val, 4)}} = ${f(b)}` },
        ],
        resultLatex: `\\log_{${f(a)}}(${f(b)}) \\approx ${f(val, 4)}`,
        summary: `log ≈ ${f(val, 4)}`,
      };
    },
  },
  {
    id: 'calc-integral',
    title: 'Определённый интеграл ∫ kx² dx',
    category: 'Анализ',
    formulaLatex: '\\int_a^b kx^2\\,dx = \\left.\\frac{kx^3}{3}\\right|_a^b = \\frac{k(b^3 - a^3)}{3}',
    description: 'Применяет формулу Ньютона–Лейбница для вычисления площади под параболой y = kx².',
    inputs: [
      { key: 'k', label: 'Коэффициент k', symbol: 'k', min: 0.5, max: 5, step: 0.5, defaultValue: 1 },
      { key: 'a', label: 'Нижний предел a', symbol: 'a', min: -5, max: 5, step: 0.5, defaultValue: 0 },
      { key: 'b', label: 'Верхний предел b', symbol: 'b', min: -5, max: 6, step: 0.5, defaultValue: 3 },
    ],
    compute: ({ k, a, b }) => {
      const Fa = (k * Math.pow(a, 3)) / 3;
      const Fb = (k * Math.pow(b, 3)) / 3;
      const res = Fb - Fa;
      return {
        steps: [
          { label: '1. Находим первообразную F(x)', latex: `F(x) = \\frac{${f(k)}x^3}{3}` },
          { label: '2. Вычисляем на границах', latex: `F(${f(b)}) = ${f(Fb)},\\quad F(${f(a)}) = ${f(Fa)}` },
          { label: '3. Формула Ньютона–Лейбница', latex: `F(b) - F(a) = ${f(Fb)} - (${f(Fa)}) = ${f(res)}` },
        ],
        resultLatex: `\\int_{${f(a)}}^{${f(b)}} ${f(k)}x^2\\,dx = ${f(res)}\\text{ кв. ед.}`,
        summary: `∫ = ${f(res)} кв. ед.`,
      };
    },
  },
];
