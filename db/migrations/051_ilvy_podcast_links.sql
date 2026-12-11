BEGIN;
ALTER TABLE podcast_settings ADD COLUMN IF NOT EXISTS ilvy_initialized_at TIMESTAMPTZ;
ALTER TABLE podcast_episodes ADD COLUMN IF NOT EXISTS ilvy_id TEXT;
ALTER TABLE podcast_episodes ADD COLUMN IF NOT EXISTS apple_url TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS podcast_episodes_ilvy_id_idx ON podcast_episodes(ilvy_id) WHERE ilvy_id IS NOT NULL;
COMMIT;
