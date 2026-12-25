-- Only the initial row uses the deployment password. Routine deployments never rewrite it.
CREATE TABLE admin_credential (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  salt TEXT NOT NULL,
  digest TEXT,
  CHECK ((salt = '' AND digest IS NULL) OR (length(salt) = 43 AND length(digest) = 64))
);
INSERT INTO admin_credential(singleton, salt, digest) VALUES (1, '', NULL);

CREATE TABLE admin_recovery (
  id TEXT PRIMARY KEY,
  code_tag TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  expires INTEGER NOT NULL
);
CREATE INDEX admin_recovery_expiry ON admin_recovery(expires);
