-- Review each per-app allowance before replacing it with an account-wide benefit.
SELECT a.owner_id, a.id AS app_id, a.quota_custom_domains_max_count AS legacy_limit
FROM nibrun.apps a
LEFT JOIN nibrun.polar_benefits b USING (owner_id)
WHERE a.state IN ('active', 'suspended')
  AND a.quota_custom_domains_max_count > COALESCE(b.extra_custom_domains, 0)
ORDER BY a.owner_id, a.id;
