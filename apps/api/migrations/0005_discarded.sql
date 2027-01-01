-- Proposals a user doesn't want to see again.
CREATE TABLE discarded (
  -- Email, lower case
  owner TEXT NOT NULL,
  id TEXT NOT NULL,
  -- Discarded as JSON
  data TEXT NOT NULL,
  -- ISO timestamp
  created_at TEXT NOT NULL,
  PRIMARY KEY (owner, id)
);
