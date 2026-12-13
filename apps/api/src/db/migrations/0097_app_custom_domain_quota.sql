ALTER TABLE nibrun.apps
  ADD COLUMN quota_custom_domains_max_count integer
    CHECK (quota_custom_domains_max_count >= 0);

-- Only pre-upgrade rows start NULL. Startup initializes them before accepting requests.
ALTER TABLE nibrun.apps
  ALTER COLUMN quota_custom_domains_max_count SET DEFAULT 0,
  ADD CONSTRAINT apps_custom_domain_quota_initialized
    CHECK (quota_custom_domains_max_count IS NOT NULL) NOT VALID;

CREATE OR REPLACE VIEW nibrun.live_apps AS
  SELECT id, owner_id, slug, state, created_at, updated_at, activation, idle_timeout_ms,
         data_initialized_at, name, volume_storage_migration_state,
         volume_storage_migration_message, volume_storage_migration_started_at, quota_custom_domains_max_count
  FROM nibrun.apps
  WHERE state <> 'deleted';
