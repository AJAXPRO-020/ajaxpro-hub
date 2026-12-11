BEGIN;

CREATE TABLE IF NOT EXISTS podcast_settings (
  singleton BOOLEAN PRIMARY KEY DEFAULT true CHECK (singleton), enabled BOOLEAN NOT NULL DEFAULT false, feed_url TEXT NOT NULL,
  channel_name TEXT NOT NULL DEFAULT 'AjaxPro Podcasts', template JSONB NOT NULL DEFAULT '{"announcement":"Nieuwe aflevering"}'::jsonb,
  last_checked_at TIMESTAMPTZ, last_status TEXT NOT NULL DEFAULT 'never' CHECK (last_status IN ('never','ok','waiting','error')), last_error TEXT, initialized_at TIMESTAMPTZ, updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO podcast_settings(feed_url) VALUES('https://www.omnycontent.com/d/playlist/0ca3211d-8be3-4c1c-9920-b2b5002dd803/75262cbd-76de-4ff8-9339-b50a00dfe525/be0790ce-6003-4e3f-afae-b50a00dfe52e/podcast.rss') ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS podcast_episodes (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, guid TEXT NOT NULL UNIQUE, podcast_type TEXT NOT NULL CHECK (podcast_type IN ('cafe','matchday','unknown')), title TEXT NOT NULL, description TEXT, published_at TIMESTAMPTZ, image_url TEXT, omny_url TEXT NOT NULL, spotify_id TEXT, spotify_url TEXT, spotify_status TEXT NOT NULL DEFAULT 'waiting' CHECK (spotify_status IN ('waiting','matched','not_found','error')), publication_status TEXT NOT NULL DEFAULT 'historical' CHECK (publication_status IN ('historical','pending','sent','failed','skipped')), error TEXT, first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), published_at_discord TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS podcast_episodes_status_idx ON podcast_episodes(publication_status, spotify_status, published_at DESC);
COMMIT;
