CREATE TABLE nibrun.first_deployment_activations (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  owner_id text NOT NULL UNIQUE REFERENCES nibrun.account_creations (owner_id) ON DELETE CASCADE,
  deployment_id uuid NOT NULL,
  created_at timestamptz GENERATED ALWAYS AS (uuid_extract_timestamp(id)) VIRTUAL
);

COMMENT ON COLUMN nibrun.first_deployment_activations.created_at IS
  'Derived from the uuidv7 id; when the control plane recorded the running transition. @notNull';
COMMENT ON COLUMN nibrun.first_deployment_activations.deployment_id IS
  'Retained if the deployment is purged.';

CREATE FUNCTION nibrun.record_first_deployment_activation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO nibrun.first_deployment_activations (owner_id, deployment_id)
  SELECT signup.owner_id, NEW.id
  FROM nibrun.apps AS app
  JOIN nibrun.account_creations AS signup ON signup.owner_id = app.owner_id
  WHERE app.id = NEW.app_id
    AND NOT EXISTS (
      SELECT 1 FROM nibrun.deployments AS prior
      WHERE prior.app_id = NEW.app_id AND prior.id <> NEW.id AND prior.activated_at IS NOT NULL
    )
  ON CONFLICT (owner_id) DO NOTHING;
  RETURN NULL;
END;
$$;

CREATE TRIGGER record_first_deployment_activation AFTER UPDATE OF instance_state ON nibrun.deployments
  FOR EACH ROW
  -- An on-request deployment can be routable while its instance has yet to boot.
  WHEN (OLD.instance_state IS DISTINCT FROM 'running'
    AND NEW.instance_state = 'running' AND NEW.state = 'running')
  EXECUTE FUNCTION nibrun.record_first_deployment_activation();
