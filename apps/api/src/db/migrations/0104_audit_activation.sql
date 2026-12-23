CREATE TRIGGER record_activation_operation AFTER UPDATE OF activation ON nibrun.apps
  FOR EACH ROW WHEN (
    OLD.activation IS DISTINCT FROM NEW.activation
    AND nibrun.operation_client() IS NOT NULL
  )
  EXECUTE FUNCTION nibrun.record_app_operation();
