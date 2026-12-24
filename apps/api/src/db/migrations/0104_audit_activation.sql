CREATE INDEX always_on_by_owner ON nibrun.apps (owner_id, id)
  WHERE activation = 'always' AND state IN ('active', 'suspended');

CREATE TRIGGER record_activation_operation AFTER UPDATE OF activation ON nibrun.apps
  FOR EACH ROW WHEN (
    OLD.activation IS DISTINCT FROM NEW.activation
    AND nibrun.operation_client() IS NOT NULL
  )
  EXECUTE FUNCTION nibrun.record_app_operation();
