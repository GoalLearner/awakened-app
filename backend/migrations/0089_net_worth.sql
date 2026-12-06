-- 0089 -- W1458: NET WORTH on the player card, in place of ULTRA-RARE DROPS (owner 2026-12-06). The phone sums the account's
-- souls value (souls, gear at shop price, upgrade souls, Mega-Rares, Co-op supplies) and sends it on the profile heartbeat;
-- NULL = never published (the card shows a dash).
-- Apply: wrangler d1 migrations apply awakened-db --remote (from backend/), BEFORE the deploy (the profile GET reads it).
ALTER TABLE public_profile_summary ADD COLUMN net_worth INTEGER;
