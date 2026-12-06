-- Migration 005: fields the Master Product Brief adds to players.
-- bloom_profile: the player's individually generated development profile (early, mid, late).
-- appearance_seed: hand-off value for the separate portrait and appearance system.
-- Both are nullable only so that older rows and tests stay valid. New players always set them.

alter table players
  add column bloom_profile text check (bloom_profile in ('early', 'mid', 'late')),
  add column appearance_seed integer check (appearance_seed >= 0);
