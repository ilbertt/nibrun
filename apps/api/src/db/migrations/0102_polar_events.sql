CREATE TABLE nibrun.polar_events (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  delivery_id text NOT NULL UNIQUE,
  event_type text NOT NULL,
  owner_id text NOT NULL REFERENCES nibrun.profiles (owner_id) ON DELETE CASCADE,
  customer_id uuid NOT NULL,
  processed_at timestamptz,
  created_at timestamptz GENERATED ALWAYS AS (uuid_extract_timestamp(id)) VIRTUAL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON COLUMN nibrun.polar_events.owner_id IS $c$@type import('#lib/api/identifiers.ts').OwnerId$c$;
COMMENT ON COLUMN nibrun.polar_events.created_at IS 'Derived from the uuidv7 id; the moment the row was created. @notNull';

CREATE INDEX pending_polar_events ON nibrun.polar_events (updated_at, id) WHERE processed_at IS NULL;

CREATE TRIGGER set_updated_at BEFORE UPDATE ON nibrun.polar_events
  FOR EACH ROW EXECUTE FUNCTION nibrun.set_updated_at();
