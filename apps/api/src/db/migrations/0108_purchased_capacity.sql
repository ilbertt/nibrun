ALTER TABLE nibrun.subscriptions
  ADD COLUMN purchased_always_on integer NOT NULL DEFAULT 0 CHECK (purchased_always_on >= 0),
  ADD COLUMN purchased_memory_mib integer NOT NULL DEFAULT 0
    CHECK (purchased_memory_mib >= 0 AND purchased_memory_mib % 256 = 0),
  DROP CONSTRAINT subscriptions_plan_id_check,
  ADD CONSTRAINT subscriptions_plan_id_check CHECK (
    plan_id IN ('hobby', 'pro') OR
    (plan_id = 'free' AND (purchased_always_on > 0 OR purchased_memory_mib > 0))
  );

COMMENT ON COLUMN nibrun.subscriptions.plan_id IS $c$@type import('@repo/global-constants').PlanId$c$;
