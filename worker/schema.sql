-- Только подключённые на сайте аккаунты. Теги других игроков не хранятся.
CREATE TABLE IF NOT EXISTS tracked (tag TEXT PRIMARY KEY, key_hash TEXT NOT NULL, added INTEGER NOT NULL, seen INTEGER NOT NULL, polled INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS battles (tag TEXT NOT NULL, t INTEGER NOT NULL, map INTEGER NOT NULL, rank INTEGER NOT NULL, me INTEGER NOT NULL, allies TEXT NOT NULL, foes TEXT NOT NULL, won INTEGER NOT NULL, w INTEGER NOT NULL, l INTEGER NOT NULL, perf TEXT, bans TEXT, PRIMARY KEY (tag, t));
CREATE INDEX IF NOT EXISTS tracked_polled ON tracked (polled);
