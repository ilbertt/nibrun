-- A smaller draft does not release the memory still pinned by a deployment.
CREATE VIEW nibrun.app_memory AS
  SELECT a.id AS app_id, a.owner_id, a.state, saved.memory_mib AS saved_mib,
         deployed.memory_mib AS deployed_mib,
         GREATEST(saved.memory_mib, deployed.memory_mib) AS reserved_mib
  FROM nibrun.apps a
  JOIN LATERAL (
    SELECT memory_mib FROM nibrun.app_configs
    WHERE app_id = a.id ORDER BY id DESC LIMIT 1
  ) saved ON true
  LEFT JOIN nibrun.latest_app_deployments latest ON latest.app_id = a.id
  LEFT JOIN nibrun.deployments d ON d.id = latest.deployment_id
  LEFT JOIN nibrun.app_configs deployed ON deployed.id = d.config_id
  WHERE a.state IN ('active', 'suspended');

COMMENT ON COLUMN nibrun.app_memory.reserved_mib IS 'At least the saved configuration is present. @notNull';
COMMENT ON COLUMN nibrun.app_memory.saved_mib IS 'Only apps with a saved configuration. @notNull';
COMMENT ON COLUMN nibrun.app_memory.app_id IS 'Every reservation belongs to an app. @notNull';

DO $$
BEGIN
  IF EXISTS (
    SELECT m.owner_id FROM nibrun.app_memory m
    LEFT JOIN nibrun.polar_benefits b USING (owner_id)
    GROUP BY m.owner_id, b.extra_memory_mib
    HAVING sum(GREATEST(m.reserved_mib - 256, 0)) > COALESCE(b.extra_memory_mib, 0)
  ) THEN
    RAISE EXCEPTION 'Migrate existing extra memory to Polar before enabling RAM allocation';
  END IF;
END;
$$;
