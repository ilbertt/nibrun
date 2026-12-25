-- Run manually after Polar reconciliation, before deploying 0105.
-- Review non-default grants even if a temporary paid subscription covers them.
SELECT p.owner_id, 'blocked' AS reason
FROM nibrun.profiles p
WHERE p.quota_apps_max_count = 0
UNION ALL
SELECT p.owner_id, 'apps'
FROM nibrun.profiles p
LEFT JOIN nibrun.polar_benefits b USING (owner_id)
WHERE p.quota_apps_max_count > 1 + COALESCE(b.extra_apps, 0)
UNION ALL
SELECT a.owner_id, 'always-on'
FROM nibrun.apps a
LEFT JOIN nibrun.polar_benefits b USING (owner_id)
LEFT JOIN nibrun.subscriptions s ON s.owner_id = a.owner_id
  AND s.status IN ('active', 'trialing') AND s.current_period_end > now()
  AND (s.ends_at IS NULL OR s.ends_at > now())
WHERE a.activation = 'always' AND a.state IN ('active', 'suspended')
GROUP BY a.owner_id, b.extra_always_on, s.plan_id
HAVING count(*) > COALESCE(b.extra_always_on, 0) +
  CASE s.plan_id WHEN 'hobby' THEN 1 WHEN 'pro' THEN 5 ELSE 0 END
ORDER BY owner_id, reason;
