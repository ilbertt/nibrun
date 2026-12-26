DROP VIEW nibrun.app_quotas;

CREATE OR REPLACE FUNCTION nibrun.add_profile() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
BEGIN
  INSERT INTO nibrun.profiles (owner_id, app_lifetime_seconds)
    VALUES (NEW.id, CASE WHEN NEW."isAnonymous" THEN 900 END)
    ON CONFLICT (owner_id) DO NOTHING;
  RETURN NEW;
END;
$$;

ALTER TABLE nibrun.profiles DROP COLUMN quota_apps_max_count;

CREATE FUNCTION nibrun.excess_apps(target_owner text, app_limit integer)
  RETURNS TABLE (app_id uuid, state text)
  LANGUAGE sql STABLE
  AS $$
    SELECT a.id, a.state FROM nibrun.apps a
    WHERE a.owner_id = target_owner AND a.state IN ('active', 'suspended')
    ORDER BY a.created_at, a.id OFFSET app_limit
  $$;
