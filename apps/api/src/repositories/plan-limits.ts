import type { TypedSQL } from '@ilbertt/bun-sqlgen';
import type { Queries } from '#db/queries.gen.ts';
import type { OwnerId } from '#lib/api/identifiers.ts';

type OwnerTransaction = { tx: TypedSQL<Queries>; ownerId: OwnerId };

export function alwaysOnApps({ tx, ownerId }: OwnerTransaction) {
  return tx.SelectAlwaysOnApps`
    SELECT id FROM nibrun.apps WHERE owner_id = ${ownerId} AND activation = 'always'
      AND state IN ('active', 'suspended')
    ORDER BY created_at, id
  `;
}

export async function lockExistingProfile({ tx, ownerId }: OwnerTransaction) {
  const [locked] = await tx.LockProfileForAdmission`
    SELECT p.owner_id FROM nibrun.profiles p
    WHERE p.owner_id = ${ownerId} FOR UPDATE
  `;
  return locked !== undefined;
}

export async function lockProfile(input: OwnerTransaction) {
  if (!(await lockExistingProfile(input))) {
    throw new Error('The owner has no profile.');
  }
}
