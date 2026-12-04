-- 0087 -- W1434: the Co-op Tower (docs/COOP_TOWER_SPEC.md §5). Two live friends, ten floors, one CoopRoom Durable Object
-- per fight. The spec names this file 0086; 0086 was already taken (card_quote_id), so it is 0087.
-- Every row below is written by the CoopRoom on a win, in one guarded batch (coop-room.ts persistWin): the clear row is
-- the guard (INSERT OR IGNORE by the fight's id, `applied` flipped last), so a replayed batch changes nothing.
-- coop_tower_invites is the routes' index of rooms (pending invites for a hunter, one open invite per host, the push
-- limit per pair); the room itself is the authority on the fight.
-- account-delete purges every table here (no ON DELETE CASCADE, as with the other co-op tables).
-- Apply: wrangler d1 migrations apply awakened-db --remote (from backend/), BEFORE the deploy. Local: --local.

-- One row per hunter: the highest floor cleared with anyone, and how many clears in all.
CREATE TABLE IF NOT EXISTS coop_tower_progress (
  user_id    TEXT PRIMARY KEY,
  best_floor INTEGER NOT NULL DEFAULT 0,
  clears     INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

-- One row per won fight. id = the room's fight id; user_lo < user_hi (the pair, sorted). applied = the batch guard.
CREATE TABLE IF NOT EXISTS coop_tower_clears (
  id      TEXT PRIMARY KEY,
  floor   INTEGER NOT NULL,
  user_lo TEXT NOT NULL,
  user_hi TEXT NOT NULL,
  rounds  INTEGER NOT NULL,
  won_at  INTEGER NOT NULL,
  room    TEXT NOT NULL,
  applied INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_coop_tower_clears_pair ON coop_tower_clears (user_lo, user_hi, floor);
CREATE INDEX IF NOT EXISTS idx_coop_tower_clears_hi ON coop_tower_clears (user_hi);
CREATE INDEX IF NOT EXISTS idx_coop_tower_clears_floor ON coop_tower_clears (floor, rounds);

-- One row per pair of friends: Bond (= floors cleared together) and the pair's board line (best floor, fewest rounds on
-- it, when they first got there -- the tie-break).
CREATE TABLE IF NOT EXISTS coop_tower_bonds (
  user_lo     TEXT NOT NULL,
  user_hi     TEXT NOT NULL,
  clears      INTEGER NOT NULL DEFAULT 0,
  best_floor  INTEGER NOT NULL DEFAULT 0,
  best_rounds INTEGER,
  best_at     INTEGER,
  updated_at  INTEGER NOT NULL,
  PRIMARY KEY (user_lo, user_hi)
);
CREATE INDEX IF NOT EXISTS idx_coop_tower_bonds_hi ON coop_tower_bonds (user_hi);
CREATE INDEX IF NOT EXISTS idx_coop_tower_bonds_board ON coop_tower_bonds (best_floor DESC, best_rounds ASC, best_at ASC);

-- First clear of a floor per hunter, once ever (the PK). room = the fight that earned it (what the room reads back to
-- know whether THIS fight paid). souls / xp / title are what the end message carried.
CREATE TABLE IF NOT EXISTS coop_tower_rewards (
  user_id    TEXT NOT NULL,
  floor      INTEGER NOT NULL,
  granted_at INTEGER NOT NULL,
  room       TEXT NOT NULL,
  souls      INTEGER NOT NULL DEFAULT 0,
  xp         INTEGER NOT NULL DEFAULT 0,
  title      TEXT,
  PRIMARY KEY (user_id, floor)
);

-- The routes' index of rooms. status: open (lobby) -> active (both seated) -> closed (ended / cancelled / abandoned).
-- pushed_at: when this invite rang the guest's phone (at most one push per pair per 10 minutes).
CREATE TABLE IF NOT EXISTS coop_tower_invites (
  code       TEXT PRIMARY KEY,
  host_id    TEXT NOT NULL,
  guest_id   TEXT NOT NULL,
  floor      INTEGER NOT NULL,
  status     TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'active', 'closed')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  pushed_at  INTEGER
);
-- one open invite per host, enforced by the database (a double tap cannot race two lobbies into being)
CREATE UNIQUE INDEX IF NOT EXISTS idx_coop_tower_invites_host_open ON coop_tower_invites (host_id) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS idx_coop_tower_invites_guest ON coop_tower_invites (guest_id, status);
CREATE INDEX IF NOT EXISTS idx_coop_tower_invites_host ON coop_tower_invites (host_id, status);
CREATE INDEX IF NOT EXISTS idx_coop_tower_invites_pair_push ON coop_tower_invites (host_id, guest_id, pushed_at);

-- Who has an app with Co-op Gates: stamped when that app asks for its invites or its progress (an older build never
-- calls these routes). An invite goes only to a friend with a row here, so an older build gets no invite it cannot open.
-- seen_at is refreshed at most once a day.
CREATE TABLE IF NOT EXISTS coop_tower_seen (
  user_id TEXT PRIMARY KEY,
  seen_at INTEGER NOT NULL
);

-- W1435 -- Gate kills and their loot: one row per hunter per won fight, written in the same guarded win batch.
-- souls = the kill's souls; loot = what this hunter's seeded roll gave (JSON: [{ kind, id }]), as the end frame carried it.
CREATE TABLE IF NOT EXISTS coop_gate_kills (
  fight_id TEXT NOT NULL,
  user_id  TEXT NOT NULL,
  floor    INTEGER NOT NULL,
  souls    INTEGER NOT NULL DEFAULT 0,
  loot     TEXT NOT NULL DEFAULT '[]',
  at       INTEGER NOT NULL,
  PRIMARY KEY (fight_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_coop_gate_kills_user ON coop_gate_kills (user_id, at);

-- W1435 -- The once-ever drops a hunter has (item: helm | bg | shadow). The primary key gives each one once; the app reads
-- these back (/me) to give again what a lost save dropped.
CREATE TABLE IF NOT EXISTS coop_gate_once (
  user_id  TEXT NOT NULL,
  item     TEXT NOT NULL,
  fight_id TEXT NOT NULL,
  at       INTEGER NOT NULL,
  PRIMARY KEY (user_id, item)
);
