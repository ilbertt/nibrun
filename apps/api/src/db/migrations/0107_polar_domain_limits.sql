DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM nibrun.apps a
    LEFT JOIN nibrun.polar_benefits b USING (owner_id)
    WHERE a.state IN ('active', 'suspended')
      AND a.quota_custom_domains_max_count > COALESCE(b.extra_custom_domains, 0)
  ) THEN
    RAISE EXCEPTION 'Review legacy domain allowances and migrate them to Polar first';
  END IF;
END;
$$;

-- Rebind the three dependent views before dropping the legacy column.
ALTER VIEW nibrun.live_apps RENAME TO live_apps_before_polar;

CREATE VIEW nibrun.live_apps AS
  SELECT id, owner_id, slug, state, created_at, updated_at, activation, idle_timeout_ms,
         data_initialized_at, name, volume_storage_migration_state,
         volume_storage_migration_message, volume_storage_migration_started_at
  FROM nibrun.apps
  WHERE state <> 'deleted';

CREATE OR REPLACE VIEW nibrun.cached_binaries AS
  SELECT ar.source_digest, ar.digest, ar.size_bytes, ar.object_key, ar.original_file_name
  FROM nibrun.artifacts ar
  JOIN nibrun.deployments d ON d.artifact_id = ar.id
  JOIN nibrun.live_apps a ON a.id = ar.app_id
  WHERE ar.source_digest IS NOT NULL AND ar.digest IS NOT NULL AND d.activated_at IS NOT NULL;

CREATE OR REPLACE VIEW nibrun.expirable_apps AS
  SELECT a.id AS app_id, a.owner_id
  FROM nibrun.live_apps a
  JOIN nibrun.app_deadlines d ON d.app_id = a.id
  WHERE a.state <> 'deleting' AND d.expires_at <= now();

CREATE OR REPLACE VIEW nibrun.valid_github_deployment_grants AS
  SELECT g.*
  FROM nibrun.github_deployment_grants g
  JOIN nibrun.live_apps a ON a.id = g.app_id AND a.owner_id = g.owner_id
  JOIN nibrun.github_trusted_deployment_workflows w
    ON w.id = g.workflow_id AND w.app_id = g.app_id
    AND w.current_revision = g.workflow_revision AND w.deleted_at IS NULL
  WHERE g.expires_at > statement_timestamp();

DROP VIEW nibrun.live_apps_before_polar;
ALTER TABLE nibrun.apps DROP COLUMN quota_custom_domains_max_count;
