'use client';

/** Promise-based access to the coach worker, with an in-page fallback. */

import type { Analysis, AnalyzeInput } from '@/engine/analyze';
import type { ChartMove, ChartRequest } from '@/engine/charts';
import type { Drill, DrillCategory } from '@/engine/drills';
import { type Job, type JobResult, runJob } from './jobs';

interface Waiting {
  job: Job;
  resolve: (value: never) => void;
  reject: (error: Error) => void;
}

let worker: Worker | null = null;
let broken = false;
let nextId = 0;
const waiting = new Map<number, Waiting>();

function settleLocally({ job, resolve, reject }: Waiting): void {
  try {
    resolve(runJob(job) as never);
  } catch (error) {
    reject(error as Error);
  }
}

function getWorker(): Worker | null {
  if (worker || broken) return worker;
  try {
    worker = new Worker(new URL('../workers/coach.worker.ts', import.meta.url));
    worker.onmessage = (event: MessageEvent<{ id: number; result?: unknown; error?: string }>) => {
      const { id, result, error } = event.data;
      const entry = waiting.get(id);
      waiting.delete(id);
      if (error) entry?.reject(new Error(error));
      else entry?.resolve(result as never);
    };
    worker.onerror = () => {
      // The worker could not start or died: finish its work here instead.
      broken = true;
      worker?.terminate();
      worker = null;
      const unfinished = [...waiting.values()];
      waiting.clear();
      unfinished.forEach(settleLocally);
    };
  } catch {
    broken = true;
  }
  return worker;
}

function run<J extends Job>(job: J): Promise<JobResult[J['type']]> {
  return new Promise((resolve, reject) => {
    const entry: Waiting = { job, resolve: resolve as Waiting['resolve'], reject };
    const target = getWorker();
    if (!target) return settleLocally(entry);
    const id = nextId++;
    waiting.set(id, entry);
    target.postMessage({ id, job });
  });
}

const charts = new Map<string, Promise<ChartMove[]>>();

export const engine = {
  analyze: (input: AnalyzeInput): Promise<Analysis> => run({ type: 'analyze', input }),
  drill: (category: DrillCategory): Promise<Drill> =>
    run({ type: 'drill', category, seed: Math.floor(Math.random() * 2 ** 31) }),
  chart(request: ChartRequest): Promise<ChartMove[]> {
    const key = JSON.stringify(request);
    let chart = charts.get(key);
    if (!chart) charts.set(key, (chart = run({ type: 'chart', request })));
    return chart;
  },
};
