import type { TypedSQL } from '@ilbertt/bun-sqlgen';
import { DEFAULT_INSTANCE_RESOURCES } from '@repo/api-constants';
import type { AppId } from '@repo/protocol';
import type { Queries } from '#db/queries.gen.ts';
import type { OwnerId } from '#lib/api/identifiers.ts';
import { ConflictError } from '#lib/errors.ts';

const BASE = DEFAULT_INSTANCE_RESOURCES.memoryMib;
type Pool = { tx: TypedSQL<Queries>; ownerId: OwnerId; extraMemoryMib: number };

function reservations({ tx, ownerId }: Pool) {
  return tx.SelectMemoryReservations`
    /* @notNull reserved_mib */
    SELECT app_id, saved_mib, reserved_mib, state FROM nibrun.app_memory
    WHERE owner_id = ${ownerId} AND reserved_mib > ${BASE}
    ORDER BY app_id
  `;
}

export async function requireMemory(input: Pool & { appId: AppId; memoryMib: number }) {
  const rows = await reservations(input);
  const current = rows.find((row) => row.app_id === input.appId);
  if (input.memoryMib <= (current?.saved_mib ?? BASE)) {
    return;
  }
  let used = 0;
  for (const row of rows) {
    if (row.app_id !== input.appId) {
      used += row.reserved_mib - BASE;
    }
  }
  if (used + input.memoryMib - BASE > input.extraMemoryMib) {
    throw new ConflictError('Not enough additional memory available on this account.');
  }
}

export async function excessMemoryApps(input: Pool) {
  let remaining = input.extraMemoryMib;
  const excess = [];
  for (const row of await reservations(input)) {
    const extra = row.reserved_mib - BASE;
    if (extra <= remaining) {
      remaining -= extra;
    } else {
      excess.push(row);
    }
  }
  return excess;
}
