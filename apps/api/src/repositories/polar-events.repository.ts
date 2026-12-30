import type { Queries } from '#db/queries.gen.ts';
import type { OwnerId } from '#lib/api/identifiers.ts';
import { Repository } from '#repositories/repository.ts';

export type PolarDelivery = {
  deliveryId: string;
  eventType: string;
  ownerId: OwnerId;
  customerId: string;
};

type RefreshWindow = Pick<PolarDelivery, 'ownerId' | 'customerId'> & { before: string };

export abstract class PolarEventsRepositoryContract {
  abstract cutoff(): Promise<string>;
  abstract pending(before: string): Promise<Queries['PendingPolarCustomers'][]>;
  abstract record(delivery: PolarDelivery): Promise<boolean>;
  abstract complete(delivery: Pick<PolarDelivery, 'deliveryId' | 'ownerId'>): Promise<void>;
  abstract completeThrough(input: RefreshWindow): Promise<void>;
}

export class PolarEventsRepository extends Repository implements PolarEventsRepositoryContract {
  async health() {
    const [health] = await this.sql.PolarBillingHealth`
      /* @notNull pending */
      /* @notNull oldest_seconds */
      /* @notNull past_due */
      /* @notNull paused */
      SELECT count(*)::int AS pending,
             COALESCE(extract(epoch FROM now() - min(updated_at)), 0)::int AS oldest_seconds,
             (SELECT count(*)::int FROM nibrun.subscriptions WHERE status = 'past_due') AS past_due,
             (SELECT count(*)::int FROM nibrun.subscriptions WHERE status = 'paused') AS paused
      FROM nibrun.polar_events WHERE processed_at IS NULL
    `;
    if (!health) {
      throw new Error('Missing Polar billing health.');
    }
    return health;
  }

  pending(before: string) {
    return this.sql.PendingPolarCustomers`
      SELECT DISTINCT owner_id, customer_id FROM nibrun.polar_events
      WHERE processed_at IS NULL AND updated_at < ${before}::timestamptz
    `;
  }

  async cutoff() {
    // Keep Postgres microseconds: a JS Date can round the cutoff down to the last delivery.
    const [row] = await this.sql.PolarEventCutoff`
      /* @notNull cutoff */
      SELECT clock_timestamp()::text AS cutoff
    `;
    if (!row) {
      throw new Error('Missing Polar reconciliation cutoff.');
    }
    return row.cutoff;
  }

  async completeThrough({ ownerId, customerId, before }: RefreshWindow) {
    await this.sql.CompleteReconciledPolarEvents`
      UPDATE nibrun.polar_events SET processed_at = now()
      WHERE owner_id = ${ownerId} AND customer_id = ${customerId}
        AND processed_at IS NULL AND updated_at < ${before}::timestamptz
    `;
  }

  async complete({ deliveryId, ownerId }: Pick<PolarDelivery, 'deliveryId' | 'ownerId'>) {
    await this.sql.CompletePolarEvent`
      UPDATE nibrun.polar_events SET processed_at = now()
      WHERE owner_id = ${ownerId} AND delivery_id = ${deliveryId} AND processed_at IS NULL
    `;
  }

  async record({ deliveryId, eventType, ownerId, customerId }: PolarDelivery) {
    const [row] = await this.sql.RecordPolarEvent`
      INSERT INTO nibrun.polar_events (delivery_id, event_type, owner_id, customer_id)
      VALUES (${deliveryId}, ${eventType}, ${ownerId}, ${customerId})
      ON CONFLICT (delivery_id) DO NOTHING
      RETURNING id
    `;
    return row !== undefined;
  }
}
