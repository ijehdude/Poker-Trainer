import { analyze, type Analysis, type AnalyzeInput } from '@/engine/analyze';
import { buildChart, type ChartMove, type ChartRequest } from '@/engine/charts';
import { type Drill, type DrillCategory, makeDrill } from '@/engine/drills';

export type Job =
  | { type: 'analyze'; input: AnalyzeInput }
  | { type: 'drill'; category: DrillCategory; seed: number }
  | { type: 'chart'; request: ChartRequest };

export interface JobResult {
  analyze: Analysis;
  drill: Drill;
  chart: ChartMove[];
}

export function runJob<J extends Job>(job: J): JobResult[J['type']] {
  const run = (): JobResult[Job['type']] => {
    switch (job.type) {
      case 'analyze':
        return analyze(job.input);
      case 'drill':
        return makeDrill(job.category, job.seed);
      case 'chart':
        return buildChart(job.request);
    }
  };
  return run() as JobResult[J['type']];
}
