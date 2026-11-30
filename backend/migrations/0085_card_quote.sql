-- 0085 — W1362: a hunter's quote on their player card (owner 2026-11-30: "An ability to add a quote to your player card ...
-- Creating your own bio"; then "Yes build the rest using those rules"). One row per hunter; text '' = no quote. Every hunter
-- reads it (public-profile-get), so it carries the Community board's protections: the rules' consent, the word filter,
-- reports (the third from established accounts hides it), moderators, mutes and blocks (handlers/card-quote.ts).
-- removed_norm = the last quote that was taken down (the same words cannot go back up); last_hidden_at = when reports last
-- hid one (twice in a week mutes, as on the board). Both tables leave with the account (ON DELETE CASCADE).
-- Apply: wrangler d1 migrations apply awakened-db --remote (from backend/), BEFORE the deploy.
CREATE TABLE IF NOT EXISTS card_quotes (
  user_id        TEXT PRIMARY KEY,
  text           TEXT NOT NULL DEFAULT '',
  updated_at     INTEGER NOT NULL,
  hidden_at      INTEGER,
  hidden_by      TEXT,              -- 'auto' (reports) or the moderator's user id
  removed_norm   TEXT,
  last_hidden_at INTEGER,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
-- A report names the quote it was made against (quote_at = card_quotes.updated_at), so a new quote starts clean and the
-- same hunter may report it again. quote = the words reported, for the moderator.
CREATE TABLE IF NOT EXISTS card_quote_reports (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  target_user_id TEXT NOT NULL,
  quote_at       INTEGER NOT NULL,
  quote          TEXT NOT NULL,
  reporter_id    TEXT NOT NULL,
  reason         TEXT NOT NULL,
  created_at     INTEGER NOT NULL,
  resolved_at    INTEGER,
  resolved_by    TEXT,
  UNIQUE (target_user_id, quote_at, reporter_id),
  FOREIGN KEY (target_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (reporter_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_card_quote_reports_reporter ON card_quote_reports (reporter_id, created_at);
