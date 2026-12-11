-- Late joiners see active notices (owner decision 2026-12-11). The live-audience filter excludes
-- staff-only notices with NOT (audience->'staffOnly' = true); a notice saved without the key would
-- compare as NULL and be hidden from everyone. New notices always store the key (notice-audience.ts);
-- this backfills older rows (e.g. demo seed). Idempotent; only adds a key that is missing.
UPDATE "notices"
SET "audience" = "audience" || '{"staffOnly": false}'::jsonb
WHERE jsonb_typeof("audience"::jsonb) = 'object'
  AND NOT ("audience"::jsonb ? 'staffOnly');
