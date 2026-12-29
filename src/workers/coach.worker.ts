/// <reference lib="webworker" />
/** Runs the heavy analysis off the main thread so the table never stutters. */

import { runJob, type Job } from '@/lib/jobs';

self.onmessage = (event: MessageEvent<{ id: number; job: Job }>) => {
  const { id, job } = event.data;
  try {
    self.postMessage({ id, result: runJob(job) });
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
};
