-- Account-level preference. Existing and new accounts each receive the tour once.
ALTER TABLE users ADD COLUMN has_completed_tutorial INTEGER NOT NULL DEFAULT 0
  CHECK (has_completed_tutorial IN (0, 1));
