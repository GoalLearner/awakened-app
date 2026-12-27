-- 0092 -- W1632: the 8K Streak board. Owner 2026-12-27: "Steps challenge for 2027: How many consecutive days you can walk 8,000
-- steps in the high scores", "like the Ironman high scores on osrs", "you can try again but the streak starts over".
-- One row per hunter per year. days_json = the year's daily steps by day index (Jan 1 = 0), each day only ever raised, so a new
-- phone that knows fewer days can never shorten a streak. best_* = the longest run (the row the board shows); it still stands
-- while best_end is the hunter's latest day, and carries the skull after that. synced_day = the hunter's own calendar day at the
-- last sync.
-- Apply: wrangler d1 execute awakened-db --remote --file migrations/0092_step_streaks.sql (from backend/), BEFORE the deploy.
CREATE TABLE IF NOT EXISTS step_streaks (
  user_id    TEXT    NOT NULL,
  year       INTEGER NOT NULL,
  days_json  TEXT    NOT NULL,
  best_days  INTEGER NOT NULL DEFAULT 0,
  best_steps INTEGER NOT NULL DEFAULT 0,
  best_end   TEXT,
  cur_days   INTEGER NOT NULL DEFAULT 0,
  synced_day TEXT    NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, year),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_step_streaks_board ON step_streaks (year, best_days DESC, best_steps DESC);
