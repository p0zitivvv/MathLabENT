import React from 'react';
import type { VisualizationConfig } from '../../types/math';
import { FunctionGraphEngine } from './FunctionGraphEngine';
import { NumberLineEngine } from './NumberLineEngine';
import { UnitCircleEngine } from './UnitCircleEngine';
import { Planimetry2DEngine } from './Planimetry2DEngine';
import { Stereometry3DEngine } from './Stereometry3DEngine';
import { VectorPlaneEngine } from './VectorPlaneEngine';
import { AlgebraVisualEngine } from './AlgebraVisualEngine';

interface VisualizationHostProps {
  config: VisualizationConfig;
  externalParams?: Record<string, number>;
}

export const VisualizationHost: React.FC<VisualizationHostProps> = ({ config, externalParams }) => {
  return (
    <div className="space-y-2">
      {config.type === 'function-graph' && <FunctionGraphEngine preset={config.preset} />}
      {config.type === 'number-line' && <NumberLineEngine preset={config.preset} />}
      {config.type === 'unit-circle' && <UnitCircleEngine preset={config.preset} />}
      {config.type === 'planimetry-2d' && <Planimetry2DEngine shape={config.shape} />}
      {config.type === 'stereometry-3d' && (
        <Stereometry3DEngine shape={config.shape} externalParams={externalParams} />
      )}
      {config.type === 'vector-plane' && <VectorPlaneEngine preset={config.preset} />}
      {config.type === 'algebra-visual' && <AlgebraVisualEngine preset={config.preset} />}
      <p className="text-xs text-[var(--text-muted)] px-1">{config.caption}</p>
    </div>
  );
};
