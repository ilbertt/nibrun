CREATE TABLE nibrun.account_creations (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  owner_id text NOT NULL UNIQUE REFERENCES auth."user" (id) ON DELETE CASCADE,
  created_at timestamptz GENERATED ALWAYS AS (uuid_extract_timestamp(id)) VIRTUAL
);

COMMENT ON COLUMN nibrun.account_creations.created_at IS
  'Derived from the uuidv7 id; the moment the row was created. @notNull';

CREATE FUNCTION nibrun.record_account_creation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."isAnonymous" IS NOT TRUE AND (TG_OP = 'INSERT' OR OLD."isAnonymous" IS TRUE) THEN
    INSERT INTO nibrun.account_creations (owner_id) VALUES (NEW.id)
    ON CONFLICT (owner_id) DO NOTHING;
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER record_account_creation AFTER INSERT OR UPDATE OF "isAnonymous" ON auth."user"
  FOR EACH ROW EXECUTE FUNCTION nibrun.record_account_creation();
