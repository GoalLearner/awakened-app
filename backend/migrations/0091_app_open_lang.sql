-- 0091 -- W1615: the language the app was shown in, on the app-open ping beside the build (0046). Owner 2026-12-26: "Yes build a
-- language tracker so we can see what language is being used on the accounts". One of en / es / fr / de / ja; the day row keeps
-- the latest one reported. NULL = a build from before W1615.
-- Apply: wrangler d1 execute awakened-db --remote --file migrations/0091_app_open_lang.sql (from backend/; d1_migrations stops at
-- 0087, so `migrations apply` would fail on 0088), BEFORE the deploy (the ping writes it).
-- Read: each account's latest language, counted:
--   SELECT lang, COUNT(*) AS accounts FROM (
--     SELECT user_id, lang, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY date_utc DESC) AS r FROM app_opens WHERE lang IS NOT NULL
--   ) WHERE r = 1 GROUP BY lang ORDER BY accounts DESC;
ALTER TABLE app_opens ADD COLUMN lang TEXT;
