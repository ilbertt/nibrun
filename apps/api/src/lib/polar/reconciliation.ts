import { createLogger } from '#lib/logger.ts';

const RECONCILE_INTERVAL_MS = 900_000;
const MS_PER_SECOND = 1000;
const logger = createLogger('polar');

export class PolarReconciliation {
  lastSuccessSeconds = 0;
  failedCustomers = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<void> | undefined;
  private enabled = false;

  constructor(private readonly reconcile: () => Promise<number>) {}

  start() {
    if (this.enabled || this.running) {
      return;
    }
    this.enabled = true;
    this.running = this.run();
  }

  async stop() {
    this.enabled = false;
    clearTimeout(this.timer);
    await this.running;
  }

  private async run() {
    try {
      this.failedCustomers = await this.reconcile();
      if (this.failedCustomers === 0) {
        this.lastSuccessSeconds = Math.floor(Date.now() / MS_PER_SECOND);
      }
    } catch {
      logger.error('Polar subscription reconciliation failed; retrying on the next pass.');
    } finally {
      this.running = undefined;
      if (this.enabled) {
        this.timer = setTimeout(() => {
          this.running = this.run();
        }, RECONCILE_INTERVAL_MS);
      }
    }
  }
}
