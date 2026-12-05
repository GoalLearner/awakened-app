-- 0088_coop_gates_presence.sql — W1456 (owner 2026-12-04: Co-op Gates invites that closed in seconds; "players currently
-- online"; "there needs to be a loading screen or something to let the user know that this person is setting up").
--
-- coop_tower_seen.online_at  — the last time this hunter's app asked for its invites. Every app with Co-op Gates asks about
--                               once a minute while it is open, so a recent stamp means "in the app now" (the picker's
--                               Online now). Written at most every 45 seconds per hunter.
-- coop_tower_invites.seen_at    — the invited friend's app received the invite (their invite list, or their card on screen).
-- coop_tower_invites.packing_at — the invited friend tapped JOIN and is packing supplies (the host's screen says so).
-- coop_tower_invites.close_reason — why the row closed: cancelled (the host) | declined (the friend) | expired | ended |
--                               abandoned. Before this, every row only said "closed".
--
-- Apply: wrangler d1 execute awakened-db --remote --file=migrations/0088_coop_gates_presence.sql
ALTER TABLE coop_tower_seen ADD COLUMN online_at INTEGER;
ALTER TABLE coop_tower_invites ADD COLUMN seen_at INTEGER;
ALTER TABLE coop_tower_invites ADD COLUMN packing_at INTEGER;
ALTER TABLE coop_tower_invites ADD COLUMN close_reason TEXT;
