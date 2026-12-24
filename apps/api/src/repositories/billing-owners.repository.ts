import type { OwnerId } from '#lib/api/identifiers.ts';
import { Repository } from '#repositories/repository.ts';

export abstract class BillingOwnersRepositoryContract {
  abstract resolve(input: { externalId: string; customerId: string }): Promise<OwnerId | null>;
}

export class BillingOwnersRepository extends Repository implements BillingOwnersRepositoryContract {
  async resolve({ externalId, customerId }: { externalId: string; customerId: string }) {
    const [owner] = await this.sql.SelectBillingOwner`
      SELECT p.owner_id
      FROM nibrun.profiles p
      JOIN auth."user" u ON u.id = p.owner_id
      LEFT JOIN nibrun.subscriptions s ON s.owner_id = p.owner_id
      LEFT JOIN nibrun.polar_benefits b ON b.owner_id = p.owner_id
      WHERE p.owner_id = ${externalId} AND u."isAnonymous" IS NOT TRUE
        AND (s.id IS NULL OR s.polar_customer_id = ${customerId})
        AND (b.id IS NULL OR b.polar_customer_id = ${customerId})
    `;
    return owner?.owner_id ?? null;
  }
}
