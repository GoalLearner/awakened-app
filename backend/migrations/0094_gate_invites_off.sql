-- 0094_gate_invites_off.sql — W1692 (owner 2026-12-29: "Co-op gates should be not only with friends but with whoever is
-- online and CAPABLE at full total power"): a hunter who is not a friend may invite another who is in the app now, when their
-- power together is enough for the gate. This is the invited hunter's own switch (Settings > Community).
--
-- coop_tower_seen.invites_off — 1: only friends may invite this hunter, and nobody else sees them in the picker.
--
-- Apply BEFORE the worker is deployed (without the column the server offers no other hunters and refuses such invites):
--   wrangler d1 execute awakened-db --remote --file=migrations/0094_gate_invites_off.sql
ALTER TABLE coop_tower_seen ADD COLUMN invites_off INTEGER NOT NULL DEFAULT 0;
