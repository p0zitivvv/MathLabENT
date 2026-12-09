export type SectionId =
  | 'algebra'
  | 'equations'
  | 'inequalities'
  | 'functions'
  | 'trigonometry'
  | 'logarithms'
  | 'planimetry'
  | 'stereometry'
  | 'vectors'
  | 'calculus';

export interface SectionMeta {
  id: SectionId;
  number: number;
  title: string;
  shortTitle: string;
  description: string;
  accentColor: string;
  badge: string;
}

export interface FormulaItem {
  id: string;
  title: string;
  latex: string;
  explanation: string;
  highlightKey?: string;
}

export interface NotationItem {
  symbol: string;
  meaning: string;
  unit?: string;
}

export interface WorkedStep {
  title: string;
  formula?: string;
  explanation: string;
}

export interface CommonMistake {
  wrong: string;
  right: string;
  why: string;
}

export type FunctionGraphPreset =
  | 'linear'
  | 'quadratic'
  | 'inverse'
  | 'power'
  | 'root'
  | 'exponential'
  | 'logarithmic'
  | 'sine'
  | 'cosine'
  | 'tangent'
  | 'cotangent'
  | 'modulus'
  | 'exp-log-symmetry'
  | 'derivative-tangent'
  | 'integral-area'
  | 'limit-approach'
  | 'extrema-analysis'
  | 'equation-intersection'
  | 'vieta-parabola';

export type NumberLinePreset =
  | 'linear-ineq'
  | 'quadratic-ineq'
  | 'interval-method'
  | 'rational-ineq'
  | 'irrational-ineq'
  | 'modulus-ineq'
  | 'exponential-ineq'
  | 'logarithmic-ineq';

export type UnitCirclePreset =
  | 'general'
  | 'identity'
  | 'reduction'
  | 'addition'
  | 'double-angle'
  | 'half-angle'
  | 'sum-to-product'
  | 'trig-equation'
  | 'trig-inequality';

export type PlanimetryShape =
  | 'triangle-any'
  | 'triangle-isosceles'
  | 'triangle-equilateral'
  | 'triangle-right'
  | 'square'
  | 'rectangle'
  | 'rhombus'
  | 'parallelogram'
  | 'trapezoid'
  | 'circle'
  | 'sector'
  | 'segment';

export type StereometryShape =
  | 'cube'
  | 'parallelepiped'
  | 'prism'
  | 'pyramid'
  | 'cylinder'
  | 'cone'
  | 'sphere'
  | 'frustum-pyramid'
  | 'frustum-cone';

export type VectorPreset =
  | 'plane-points'
  | 'distance'
  | 'midpoint'
  | 'vector-ops'
  | 'vector-length'
  | 'dot-product'
  | 'collinear'
  | 'perpendicular';

export type AlgebraVisualPreset =
  | 'square-sum'
  | 'diff-squares'
  | 'cube-sum'
  | 'powers-growth'
  | 'roots-scale'
  | 'modulus-distance'
  | 'fraction-parts'
  | 'factoring-area';

export type VisualizationConfig =
  | {
      type: 'function-graph';
      preset: FunctionGraphPreset;
      title: string;
      caption: string;
    }
  | {
      type: 'number-line';
      preset: NumberLinePreset;
      title: string;
      caption: string;
    }
  | {
      type: 'unit-circle';
      preset: UnitCirclePreset;
      title: string;
      caption: string;
    }
  | {
      type: 'planimetry-2d';
      shape: PlanimetryShape;
      title: string;
      caption: string;
    }
  | {
      type: 'stereometry-3d';
      shape: StereometryShape;
      title: string;
      caption: string;
    }
  | {
      type: 'vector-plane';
      preset: VectorPreset;
      title: string;
      caption: string;
    }
  | {
      type: 'algebra-visual';
      preset: AlgebraVisualPreset;
      title: string;
      caption: string;
    };

export interface Topic {
  id: string;
  sectionId: SectionId;
  order: number;
  title: string;
  subtitle: string;
  theory: string[];
  formulas: FormulaItem[];
  notations: NotationItem[];
  visualization: VisualizationConfig;
  algorithm: string[];
  example: {
    problem: string;
    steps: WorkedStep[];
    answer: string;
  };
  properties: string[];
  commonMistakes: CommonMistake[];
  relatedTopicIds: string[];
  calculatorId?: string;
}

export interface CalcInputDef {
  key: string;
  label: string;
  symbol: string;
  unit?: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
}

export interface CalcStepResult {
  label: string;
  latex: string;
}

export interface CalcOutput {
  steps: CalcStepResult[];
  resultLatex: string;
  summary: string;
  error?: string;
}

export interface CalculatorPreset {
  id: string;
  title: string;
  category:
    | 'Стереометрия'
    | 'Планиметрия'
    | 'Алгебра'
    | 'Тригонометрия'
    | 'Уравнения'
    | 'Анализ';
  formulaLatex: string;
  description: string;
  inputs: CalcInputDef[];
  compute: (values: Record<string, number>) => CalcOutput;
  syncShape3D?: StereometryShape;
  syncShape2D?: PlanimetryShape;
}
