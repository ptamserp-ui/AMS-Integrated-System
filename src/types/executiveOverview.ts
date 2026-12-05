import type { ModuleNavId } from './index';

export interface ExecutiveMetric {
  module: ModuleNavId;
  label: string;
  description: string;
  kind: 'period' | 'current';
  value: number | null;
  undated: number;
}

export interface ExecutiveSummary {
  from: string;
  to: string;
  generatedAt: string;
  revision: number;
  metrics: ExecutiveMetric[];
}
