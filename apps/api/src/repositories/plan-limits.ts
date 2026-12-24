import type { TypedSQL } from '@ilbertt/bun-sqlgen';
import type { Queries } from '#db/queries.gen.ts';
import type { OwnerId } from '#lib/api/identifiers.ts';

type OwnerTransaction = { tx: TypedSQL<Queries>; ownerId: OwnerId };

export async function lockProfile({ tx, ownerId }: OwnerTransaction) {
  const [locked] = await tx.LockProfileForAdmission`
    SELECT p.owner_id FROM nibrun.profiles p
    WHERE p.owner_id = ${ownerId} FOR UPDATE
  `;
  if (!locked) {
    throw new Error('The owner has no profile.');
  }
}
