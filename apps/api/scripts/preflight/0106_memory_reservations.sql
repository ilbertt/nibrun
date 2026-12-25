-- Run before 0106, when the app_memory view does not yet exist.
WITH reservations AS (
  SELECT a.owner_id, GREATEST(saved.memory_mib, deployed.memory_mib) AS reserved_mib
  FROM nibrun.apps a
  JOIN LATERAL (
    SELECT memory_mib FROM nibrun.app_configs
    WHERE app_id = a.id ORDER BY id DESC LIMIT 1
  ) saved ON true
  LEFT JOIN nibrun.latest_app_deployments latest ON latest.app_id = a.id
  LEFT JOIN nibrun.deployments d ON d.id = latest.deployment_id
  LEFT JOIN nibrun.app_configs deployed ON deployed.id = d.config_id
  WHERE a.state IN ('active', 'suspended')
)
SELECT owner_id, sum(GREATEST(reserved_mib - 256, 0)) - COALESCE(b.extra_memory_mib, 0) AS missing_mib
FROM reservations
LEFT JOIN nibrun.polar_benefits b USING (owner_id)
GROUP BY owner_id, b.extra_memory_mib
HAVING sum(GREATEST(reserved_mib - 256, 0)) > COALESCE(b.extra_memory_mib, 0);
