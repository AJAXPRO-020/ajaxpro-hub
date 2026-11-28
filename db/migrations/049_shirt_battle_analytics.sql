CREATE TABLE IF NOT EXISTS shirt_battle_analytics_events (
  id BIGSERIAL PRIMARY KEY,
  event_name TEXT NOT NULL CHECK (event_name IN ('visit', 'homepage_click', 'battle_start', 'battle_complete', 'share')),
  path TEXT NOT NULL DEFAULT '/shirts',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS shirt_battle_analytics_events_name_created_idx
  ON shirt_battle_analytics_events (event_name, created_at DESC);
