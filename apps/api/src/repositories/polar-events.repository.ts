import type { OwnerId } from '#lib/api/identifiers.ts';
import { Repository } from '#repositories/repository.ts';

export type PolarDelivery = {
  deliveryId: string;
  eventType: string;
  ownerId: OwnerId;
  customerId: string;
};

export abstract class PolarEventsRepositoryContract {
  abstract record(delivery: PolarDelivery): Promise<boolean>;
}

export class PolarEventsRepository extends Repository implements PolarEventsRepositoryContract {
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
