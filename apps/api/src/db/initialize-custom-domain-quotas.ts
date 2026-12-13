import type { SQL } from 'bun';

export async function initializeCustomDomainQuotas(sql: SQL): Promise<void> {
  await sql`
    UPDATE nibrun.apps a SET quota_custom_domains_max_count = (
      SELECT count(*)::integer FROM nibrun.app_hostnames h
      WHERE h.app_id = a.id AND h.kind = 'custom'
    )
    WHERE a.quota_custom_domains_max_count IS NULL
  `;
}
