-- 0086 -- W1362: the quote on a player card is one of the app's own quotes (owner 2026-11-30: "Instead of putting your own
-- quotes...the users can only select from the list of quotes that are here"). Its id rides the profile heartbeat like the
-- other card looks; NULL = none. 0085's free-text tables never held a row and are dropped.
-- Apply: wrangler d1 migrations apply awakened-db --remote (from backend/), BEFORE the deploy.
ALTER TABLE public_profile_summary ADD COLUMN card_quote TEXT;
DROP TABLE IF EXISTS card_quote_reports;
DROP TABLE IF EXISTS card_quotes;
