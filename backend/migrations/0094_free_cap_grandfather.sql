-- 0094 -- W1676: the free climb ends at D I (1,199 XP). Hunters already past it when the cap goes live keep climbing free
-- for life, as Founders and the 31 grandfather_founder accounts already do: a far-off Premium horizon, no store purchase.
-- Run ONCE, on launch day, with the owner's word:
--   wrangler d1 execute awakened-db --remote --file migrations/0094_free_cap_grandfather.sql   (from backend/)
INSERT OR IGNORE INTO premium_subscriptions (user_id, product_id, expires_at_ms, last_event_ms, store)
SELECT p.user_id, 'grandfather_d1', 4102444800000, 0, 'grandfather'
  FROM public_profile_summary p
  JOIN users u ON u.id = p.user_id
 WHERE p.rank_tier IN ('C', 'B', 'A', 'S', 'S+')
   AND p.user_id NOT IN (SELECT user_id FROM founder_marks);
