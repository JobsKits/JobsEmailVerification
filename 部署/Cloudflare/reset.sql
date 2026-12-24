DELETE FROM challenges;
DELETE FROM sessions;
DELETE FROM throttles;
DELETE FROM events;
DELETE FROM channels;
DELETE FROM routing;
INSERT INTO routing(singleton, revision, preferred, automatic) VALUES (1, 1, 'gmail', 1);
INSERT INTO channels(id, enabled, daily_limit) VALUES ('gmail', 1, 100), ('brevo', 1, 300), ('resend', 1, 100);
