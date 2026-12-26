CREATE TABLE nibrun.polar_benefits (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  owner_id text NOT NULL UNIQUE REFERENCES nibrun.profiles (owner_id) ON DELETE CASCADE,
  polar_customer_id uuid NOT NULL UNIQUE,
  extra_apps integer NOT NULL CHECK (extra_apps >= 0),
  extra_always_on integer NOT NULL CHECK (extra_always_on >= 0),
  extra_memory_mib integer NOT NULL CHECK (extra_memory_mib >= 0),
  extra_custom_domains integer NOT NULL CHECK (extra_custom_domains >= 0),
  observed_at timestamptz NOT NULL CHECK (isfinite(observed_at)),
  created_at timestamptz GENERATED ALWAYS AS (uuid_extract_timestamp(id)) VIRTUAL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE nibrun.polar_benefits IS
  'Last confirmed Polar benefit totals. Keep zero snapshots to reject stale deliveries after revocation.';
COMMENT ON COLUMN nibrun.polar_benefits.owner_id IS $c$@type import('#lib/api/identifiers.ts').OwnerId$c$;
COMMENT ON COLUMN nibrun.polar_benefits.created_at IS 'Derived from the uuidv7 id; the moment the row was created. @notNull';

CREATE TRIGGER set_updated_at BEFORE UPDATE ON nibrun.polar_benefits
  FOR EACH ROW EXECUTE FUNCTION nibrun.set_updated_at();
