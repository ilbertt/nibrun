import { expect, test } from 'bun:test';
import { PolarReconciliation } from '#lib/polar/reconciliation.ts';

test('duplicate startup cannot overlap a reconciliation and shutdown waits for it', async () => {
  const gate = Promise.withResolvers<void>();
  let started = 0;
  let finished = 0;
  const job = new PolarReconciliation(async () => {
    started++;
    await gate.promise;
    finished++;
    return 0;
  });
  job.start();
  job.start();
  const stopped = job.stop();
  expect(started).toBe(1);
  expect(finished).toBe(0);
  gate.resolve();
  await stopped;
  expect(finished).toBe(1);
  expect(job.lastSuccessSeconds).toBeGreaterThan(0);
});

test('a partial refresh or provider outage does not advance the last successful pass', async () => {
  let failures = 2;
  const job = new PolarReconciliation(() => {
    if (failures < 0) {
      return Promise.reject(new Error('offline'));
    }
    return Promise.resolve(failures);
  });
  job.start();
  await job.stop();
  expect(job.failedCustomers).toBe(2);
  expect(job.lastSuccessSeconds).toBe(0);
  failures = -1;
  job.start();
  await job.stop();
  expect(job.lastSuccessSeconds).toBe(0);
  failures = 0;
  job.start();
  await job.stop();
  expect(job.failedCustomers).toBe(0);
  expect(job.lastSuccessSeconds).toBeGreaterThan(0);
});
