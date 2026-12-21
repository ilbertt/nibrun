CREATE TABLE nibrun.subscriptions (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  owner_id text NOT NULL UNIQUE REFERENCES nibrun.profiles (owner_id) ON DELETE CASCADE,
  polar_customer_id uuid NOT NULL UNIQUE,
  polar_subscription_id uuid NOT NULL UNIQUE,
  plan_id text NOT NULL CHECK (plan_id IN ('hobby', 'pro')),
  status text NOT NULL CHECK (status IN (
    'incomplete', 'incomplete_expired', 'trialing', 'active', 'past_due',
    'canceled', 'unpaid', 'paused', 'trial_ended'
  )),
  units integer NOT NULL CHECK (units > 0),
  current_period_end timestamptz NOT NULL CHECK (isfinite(current_period_end)),
  cancel_at_period_end boolean NOT NULL,
  ends_at timestamptz CHECK (isfinite(ends_at)),
  observed_at timestamptz NOT NULL CHECK (isfinite(observed_at)),
  created_at timestamptz GENERATED ALWAYS AS (uuid_extract_timestamp(id)) VIRTUAL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE nibrun.subscriptions IS 'Latest billing snapshot per owner, not a payment history.';
COMMENT ON COLUMN nibrun.subscriptions.owner_id IS $c$@type import('#lib/api/identifiers.ts').OwnerId$c$;
COMMENT ON COLUMN nibrun.subscriptions.plan_id IS $c$@type import('@repo/global-constants').PaidPlanId$c$;
COMMENT ON COLUMN nibrun.subscriptions.observed_at IS 'Time the snapshot was observed at source, not its delivery time.';
COMMENT ON COLUMN nibrun.subscriptions.created_at IS 'Derived from the uuidv7 id; the moment the row was created. @notNull';

CREATE TRIGGER set_updated_at BEFORE UPDATE ON nibrun.subscriptions
  FOR EACH ROW EXECUTE FUNCTION nibrun.set_updated_at();
