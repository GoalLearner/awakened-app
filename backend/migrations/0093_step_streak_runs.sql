-- 0093 -- W1635: every 8K Streak keeps its own row. Owner 2026-12-27: "keep their streak there but just crossed out to represent
-- their streak dying but they can be on this list multiple times", "7+ days to stay on the board", "forgetting to open the app will
-- kill a streak", "they keep going to solidify their name on the legacy board forever until their streak is broken".
-- One row per streak of 7 days or more, plus the one going now whatever its length. A streak stands while alive_until (the
-- hunter's own midnight, one day after its last day; epoch ms) is ahead; after that it is crossed out. The board never resets:
-- step_streaks.year stays 2027, the year it began. first_day = the hunter's day when their app first counted for the challenge.
-- Apply: wrangler d1 execute awakened-db --remote --file migrations/0093_step_streak_runs.sql (from backend/), BEFORE the deploy.
ALTER TABLE step_streaks ADD COLUMN first_day TEXT;
CREATE TABLE IF NOT EXISTS step_streak_runs (
  user_id     TEXT    NOT NULL,
  start_day   TEXT    NOT NULL,
  end_day     TEXT    NOT NULL,
  days        INTEGER NOT NULL,
  steps       INTEGER NOT NULL,
  alive_until INTEGER NOT NULL,
  PRIMARY KEY (user_id, start_day),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_step_streak_runs_board ON step_streak_runs (days DESC, steps DESC);
