import type { PolarReconciliation } from '#lib/polar/reconciliation.ts';
import type { PolarEventsRepository } from '#repositories/polar-events.repository.ts';

type Source = {
  events: Pick<PolarEventsRepository, 'health'>;
  job: PolarReconciliation | null;
};

export class BillingMetrics {
  private webhookFailures = 0;

  constructor(private readonly source: Source) {}

  webhookFailed() {
    this.webhookFailures++;
  }

  async scrape() {
    const { events, job } = this.source;
    if (!job) {
      return 'nibrun_billing_enabled 0\n';
    }
    const health = await events.health();
    return [
      'nibrun_billing_enabled 1',
      `nibrun_billing_pending_events ${health.pending}`,
      `nibrun_billing_oldest_pending_seconds ${health.oldest_seconds}`,
      `nibrun_billing_past_due ${health.past_due}`,
      `nibrun_billing_paused ${health.paused}`,
      `nibrun_billing_reconcile_last_success_timestamp_seconds ${job.lastSuccessSeconds}`,
      `nibrun_billing_reconcile_failed_customers ${job.failedCustomers}`,
      '# TYPE nibrun_billing_webhook_failures_total counter',
      `nibrun_billing_webhook_failures_total ${this.webhookFailures}`,
      '',
    ].join('\n');
  }
}
