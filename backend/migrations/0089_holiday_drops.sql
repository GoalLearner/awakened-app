-- 0089 — The Holiday Gate (Christmas 2026). Two bosses every hunter gets each day (The Sleigh Wraith, 5,000 steps;
-- The Chimney Warden, 4 flights). Each kill gives one of four exclusive items the hunter doesn't own yet (his skin,
-- her skin, the Silent Night card background, the Yuletide ink); a hunter with all four gets souls instead.
-- One claim per hunter, boss and day; the items are owned forever. Skins also get a skin_entitlements row
-- (store 'earned', source 'holiday_2026') so other hunters see them.
CREATE TABLE IF NOT EXISTS holiday_kills (
  user_id  TEXT NOT NULL,
  boss_id  TEXT NOT NULL,
  day      TEXT NOT NULL,            -- the hunter's local day, YYYY-MM-DD
  item     TEXT,                     -- 'his' | 'hers' | 'bg' | 'ink', null when the set was already complete
  souls    INTEGER NOT NULL DEFAULT 0,
  at       INTEGER NOT NULL,
  PRIMARY KEY (user_id, boss_id, day)
);

CREATE TABLE IF NOT EXISTS holiday_owned (
  user_id  TEXT NOT NULL,
  item     TEXT NOT NULL,
  at       INTEGER NOT NULL,
  PRIMARY KEY (user_id, item)
);
