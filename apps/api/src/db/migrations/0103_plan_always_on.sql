ALTER TABLE nibrun.apps
  ADD COLUMN plan_always_on_since timestamptz,
  ADD CONSTRAINT plan_always_on_activation CHECK (
    plan_always_on_since IS NULL OR (activation = 'always' AND isfinite(plan_always_on_since))
  );

COMMENT ON COLUMN nibrun.apps.plan_always_on_since IS
  'An always-on app without a reservation is an operator grant, not a plan slot.';

CREATE INDEX plan_always_on_by_owner ON nibrun.apps (owner_id, plan_always_on_since, id)
  WHERE plan_always_on_since IS NOT NULL AND state IN ('active', 'suspended');
