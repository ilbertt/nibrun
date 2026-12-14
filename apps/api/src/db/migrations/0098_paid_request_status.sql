ALTER TABLE nibrun.paid_requests
  ADD COLUMN request_status text NOT NULL DEFAULT 'waiting',
  ADD COLUMN request_status_changed_at timestamptz NOT NULL DEFAULT now(),
  ADD CONSTRAINT paid_requests_status_check CHECK (
    request_status IN ('waiting', 'replied', 'confirmed', 'rejected')
  );

COMMENT ON COLUMN nibrun.paid_requests.request_status IS
  'Admin-managed follow-up status. Resubmissions do not reset it.';
COMMENT ON COLUMN nibrun.paid_requests.request_status_changed_at IS
  'When the current status was first set, even if the request was last updated later.';

CREATE FUNCTION nibrun.set_paid_request_status_changed_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.request_status_changed_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER set_request_status_changed_at
  BEFORE UPDATE OF request_status ON nibrun.paid_requests
  FOR EACH ROW
  WHEN (OLD.request_status IS DISTINCT FROM NEW.request_status)
  EXECUTE FUNCTION nibrun.set_paid_request_status_changed_at();
