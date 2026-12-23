ALTER TABLE nibrun.profiles
  ADD COLUMN apps_limit_override integer CHECK (apps_limit_override >= 0);

COMMENT ON COLUMN nibrun.profiles.apps_limit_override IS
  'Optional Free app limit. NULL follows the plan; zero blocks app creation on Free.';
