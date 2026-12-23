CREATE VIEW nibrun.excess_apps AS
  SELECT p.owner_id, excess.id AS app_id, excess.state
  FROM nibrun.profiles p
  CROSS JOIN LATERAL (
    SELECT a.id, a.state FROM nibrun.apps a
    WHERE a.owner_id = p.owner_id AND a.state IN ('active', 'suspended')
    ORDER BY a.created_at, a.id OFFSET p.quota_apps_max_count
  ) excess;

COMMENT ON VIEW nibrun.excess_apps IS
  'Apps beyond the stored Free quota. Only enforce when the owner has no current paid plan.';
