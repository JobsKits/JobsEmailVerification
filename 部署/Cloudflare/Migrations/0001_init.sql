-- All timestamps are epoch seconds. No raw mailbox, link, OTP or session is stored.
CREATE TABLE challenges (
  id TEXT PRIMARY KEY,
  app TEXT NOT NULL,
  purpose TEXT NOT NULL,
  address_tag TEXT NOT NULL,
  throttle_tag TEXT NOT NULL,
  method TEXT NOT NULL CHECK(method IN ('code','link','both')),
  idem TEXT NOT NULL,
  code_tag TEXT,
  link_tag TEXT,
  state TEXT NOT NULL CHECK(state IN ('sending','pending','verified','consumed','locked','failed','superseded')),
  attempts INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  verified INTEGER,
  consumed INTEGER,
  UNIQUE(app, idem)
);
CREATE INDEX inbox ON challenges(app, throttle_tag, created);
CREATE INDEX recent ON challenges(created);
CREATE INDEX global_inbox ON challenges(throttle_tag, created);

CREATE TABLE sessions (tag TEXT PRIMARY KEY, expires INTEGER NOT NULL);
CREATE TABLE throttles (bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE events (
  seq INTEGER PRIMARY KEY,
  at INTEGER NOT NULL,
  app TEXT,
  channel TEXT,
  type TEXT NOT NULL,
  result TEXT NOT NULL,
  request_id TEXT
);
CREATE INDEX event_time ON events(at);
CREATE TABLE routing (
  singleton INTEGER PRIMARY KEY CHECK(singleton = 1),
  revision INTEGER NOT NULL,
  preferred TEXT NOT NULL,
  automatic INTEGER NOT NULL CHECK(automatic IN (0,1))
);
CREATE TABLE channels (
  id TEXT PRIMARY KEY,
  enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
  daily_limit INTEGER NOT NULL CHECK(daily_limit BETWEEN 1 AND 100000),
  used INTEGER NOT NULL DEFAULT 0,
  usage_day INTEGER NOT NULL DEFAULT 0,
  blocked_until INTEGER NOT NULL DEFAULT 0,
  last_result TEXT
);
INSERT INTO routing(singleton, revision, preferred, automatic) VALUES (1, 1, 'gmail', 1);
INSERT INTO channels(id, enabled, daily_limit) VALUES ('gmail', 1, 100), ('brevo', 1, 300), ('resend', 1, 100);
