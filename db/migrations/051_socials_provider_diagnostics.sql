BEGIN;

CREATE TABLE IF NOT EXISTS socials_provider_diagnostics (
  id BIGSERIAL PRIMARY KEY,
  fixture_key TEXT NOT NULL REFERENCES matchday_fixtures(fixture_key) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('fotmob', 'sofascore')),
  endpoint TEXT NOT NULL,
  http_status INTEGER,
  duration_ms INTEGER NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('success', 'timeout', 'blocked', 'http_error', 'parser_error', 'not_found', 'error')),
  error_message TEXT,
  response_summary JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(response_summary) = 'object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS socials_provider_diagnostics_fixture_idx
  ON socials_provider_diagnostics(fixture_key, created_at DESC);

COMMIT;
