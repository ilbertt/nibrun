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
  });
  job.start();
  job.start();
  const stopped = job.stop();
  expect(started).toBe(1);
  expect(finished).toBe(0);
  gate.resolve();
  await stopped;
  expect(finished).toBe(1);
});
