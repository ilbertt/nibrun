-- Refuse cutover before legacy limits and always-on apps have been reviewed.
-- The constants here describe the historical Free, Hobby and Pro plans at cutover.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM nibrun.profiles p
    LEFT JOIN nibrun.polar_benefits b USING (owner_id)
    WHERE p.quota_apps_max_count = 0 OR p.quota_apps_max_count > 1 + COALESCE(b.extra_apps, 0)
  ) THEN
    RAISE EXCEPTION 'Resolve legacy app blocks and migrate additional app capacity to Polar first';
  END IF;
  IF EXISTS (
    SELECT a.owner_id FROM nibrun.apps a
    LEFT JOIN nibrun.polar_benefits b USING (owner_id)
    LEFT JOIN nibrun.subscriptions s ON s.owner_id = a.owner_id
      AND s.status IN ('active', 'trialing') AND s.current_period_end > now()
      AND (s.ends_at IS NULL OR s.ends_at > now())
    WHERE a.activation = 'always' AND a.state IN ('active', 'suspended')
    GROUP BY a.owner_id, b.extra_always_on, s.plan_id
    HAVING count(*) > COALESCE(b.extra_always_on, 0) +
      CASE s.plan_id WHEN 'hobby' THEN 1 WHEN 'pro' THEN 5 ELSE 0 END
  ) THEN
    RAISE EXCEPTION 'Review always-on capacity in Polar first';
  END IF;
END;
$$;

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
