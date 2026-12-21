BEGIN;
SET LOCAL lock_timeout='3s';
DO $$ BEGIN
 IF (SELECT count(*) FROM users)<>1 OR NOT EXISTS(SELECT FROM profiles WHERE owner=1) THEN
 RAISE EXCEPTION 'V3 requires a dedicated single-owner database';
 END IF;
END $$;
CREATE TABLE IF NOT EXISTS radar_control(
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 enabled boolean NOT NULL DEFAULT false, ai boolean NOT NULL DEFAULT false,
 heartbeat timestamptz, revision integer NOT NULL DEFAULT 1
);
INSERT INTO radar_control DEFAULT VALUES ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS radar_queue(
 id serial PRIMARY KEY, source integer REFERENCES sources(id) ON DELETE CASCADE,
 slot timestamptz NOT NULL, state text NOT NULL DEFAULT 'queued',
 attempt int NOT NULL DEFAULT 0, lease timestamptz, result jsonb, UNIQUE(source,slot)
);
CREATE UNIQUE INDEX IF NOT EXISTS radar_active ON radar_queue(source) WHERE state IN ('queued','running','paused');
CREATE TABLE IF NOT EXISTS radar_fit(
 opportunity int PRIMARY KEY REFERENCES opportunities(id) ON DELETE CASCADE,
 revision int NOT NULL, fit jsonb NOT NULL, checked timestamptz DEFAULT now(), analysis jsonb
);
CREATE INDEX IF NOT EXISTS radar_evidence ON evidence(opportunity,id DESC);
CREATE INDEX IF NOT EXISTS radar_board ON opportunities(company,url);
CREATE TABLE IF NOT EXISTS radar_usage(
 id serial PRIMARY KEY, provider text NOT NULL, started timestamptz DEFAULT now(),
 tokens int, status text DEFAULT 'reserved', remaining text
);
ALTER TABLE radar_usage ADD COLUMN IF NOT EXISTS opportunity integer;
CREATE UNIQUE INDEX IF NOT EXISTS radar_minute ON radar_usage(date_trunc('minute',started at time zone 'UTC'));
CREATE INDEX IF NOT EXISTS radar_slots ON radar_queue(slot);
CREATE INDEX IF NOT EXISTS radar_calls ON radar_usage(started);
CREATE TABLE IF NOT EXISTS radar_tenders(
 notice text PRIMARY KEY,buyer text NOT NULL,country text,title text NOT NULL,
 deadline date NOT NULL,published date NOT NULL,site text,excerpt text NOT NULL,checked timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE radar_tenders ADD COLUMN IF NOT EXISTS analysis jsonb;
ALTER TABLE radar_tenders ADD COLUMN IF NOT EXISTS note text;
ALTER TABLE radar_tenders ADD COLUMN IF NOT EXISTS due date;
ALTER TABLE radar_usage ADD COLUMN IF NOT EXISTS notice text;
CREATE UNIQUE INDEX IF NOT EXISTS radar_ted_slot ON radar_queue(slot) WHERE source IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS radar_ted_active ON radar_queue((1)) WHERE source IS NULL AND state IN ('queued','running','paused');
ALTER TABLE radar_usage ADD COLUMN IF NOT EXISTS failure text;
COMMIT;
