CREATE INDEX always_on_by_owner ON nibrun.apps (owner_id, id)
  WHERE activation = 'always' AND state IN ('active', 'suspended');

CREATE OR REPLACE TRIGGER record_app_operation AFTER INSERT OR UPDATE OF name, state, activation ON nibrun.apps
  FOR EACH ROW WHEN (nibrun.operation_client() IS NOT NULL)
  EXECUTE FUNCTION nibrun.record_app_operation();
