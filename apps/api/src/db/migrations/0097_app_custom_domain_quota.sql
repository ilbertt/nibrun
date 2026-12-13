ALTER TABLE nibrun.apps
  ADD COLUMN quota_custom_domains_max_count integer NOT NULL DEFAULT 0
    CHECK (quota_custom_domains_max_count >= 0);

CREATE OR REPLACE VIEW nibrun.live_apps AS
  SELECT id, owner_id, slug, state, created_at, updated_at, activation, idle_timeout_ms,
         data_initialized_at, name, volume_storage_migration_state,
         volume_storage_migration_message, volume_storage_migration_started_at, quota_custom_domains_max_count
  FROM nibrun.apps
  WHERE state <> 'deleted';
