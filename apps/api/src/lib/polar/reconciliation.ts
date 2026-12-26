import { createLogger } from '#lib/logger.ts';

const RECONCILE_INTERVAL_MS = 900_000;
const logger = createLogger('polar');

export class PolarReconciliation {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<void> | undefined;
  private enabled = false;

  constructor(private readonly reconcile: () => Promise<void>) {}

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
      await this.reconcile();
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
