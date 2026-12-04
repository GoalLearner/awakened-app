/**
 * Env interface — shape of the runtime environment passed to every
 * Worker handler as the second argument of `fetch(req, env, ctx)`.
 *
 * Cloudflare populates this object at request time from:
 *   - [[d1_databases]] bindings declared in wrangler.toml
 *   - Secrets uploaded via `wrangler secret put NAME`
 *   - [vars] blocks declared in wrangler.toml (non-secret env vars)
 *
 * All handlers + helper modules import this type so the env shape is
 * consistent across the codebase. Adding a new binding/secret means
 * updating this interface alongside wrangler.toml + README.md secrets
 * list.
 */
/**
 * Cloudflare Workers Rate Limiting API binding shape. The
 * @cloudflare/workers-types package doesn't always export this type
 * directly (it's still under the "unsafe" namespace for now), so we
 * declare it locally to satisfy strict mode. Behaviour is documented
 * at https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/
 */
export interface RateLimit {
  /** Returns success: true if the request is within the limit, false if rate-limited. */
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Env {
  /** D1 database binding. Maps to wrangler.toml's [[d1_databases]] block. */
  DB: D1Database;

  /** Realtime PvP (PVP.md §21) — the MatchRoom Durable Object namespace. One DO
   *  instance per match, addressed by idFromName(matchCode); it owns the
   *  authoritative battle + WebSocket sessions. Declared in wrangler.toml
   *  [[durable_objects.bindings]] (binding="MATCH", class_name="MatchRoom"). */
  MATCH: DurableObjectNamespace;

  /** W1434 — the Co-op Tower's CoopRoom Durable Object namespace (docs/COOP_TOWER_SPEC.md §5). One instance per
   *  fight, addressed by idFromName(inviteCode). Declared in wrangler.toml [[durable_objects.bindings]]
   *  (binding="COOP", class_name="CoopRoom"), migration tag "v2-coop". */
  COOP: DurableObjectNamespace;
  /** W1434 — test-only overrides (a [vars] / .dev.vars entry): a round's deadline (default 40 s) and how long both
   *  hunters may be gone before a fight is abandoned (default 5 min). Unset in production. */
  COOP_TURN_MS?: string;
  COOP_ABANDON_MS?: string;

  /** HMAC key for HS256-signing backend session JWTs. 32-byte hex string.
   * Generate via `openssl rand -hex 32`. Set with `wrangler secret put
   * JWT_SIGNING_KEY`. Never log or echo. */
  JWT_SIGNING_KEY: string;

  /** Expected audience claim in Apple identity tokens during verification.
   * Value: "com.goallearner.awakened" (the app's Apple App ID).
   * Set with `wrangler secret put APPLE_BUNDLE_ID`. */
  APPLE_BUNDLE_ID: string;

  /** Apple Developer Team ID. Value: "LK8FVGBQPL". Set with `wrangler secret
   * put APPLE_TEAM_ID`. Reused by APNs push (W603) as the provider-JWT `iss`. */
  APPLE_TEAM_ID: string;

  /** APNs push (W603) — the .p8 auth-key contents (PEM PKCS8) downloaded once
   * from the Apple Developer portal (Keys → APNs). Used by src/lib/apns.ts to
   * ES256-sign the provider JWT. Set with `wrangler secret put APNS_AUTH_KEY`.
   * Optional: if unset, notifyUser() no-ops (push disabled) — never throws. */
  APNS_AUTH_KEY?: string;

  /** APNs push (W603) — the 10-char Key ID of the .p8 above (the JWT header
   * `kid`). Set with `wrangler secret put APNS_KEY_ID`. Optional; see above. */
  APNS_KEY_ID?: string;

  /** Shared secret for the RevenueCat purchase webhook (skin IAP, W297).
   * The EXACT value RevenueCat sends in the Authorization header — set the
   * same string here and in the RevenueCat dashboard (Project → Webhooks →
   * Authorization header). Recommended form: "Bearer <openssl rand -hex 32>".
   * Set with `wrangler secret put REVENUECAT_WEBHOOK_AUTH`. The webhook fails
   * closed if this is unset, so a misconfigured deploy can't grant skins. */
  REVENUECAT_WEBHOOK_AUTH: string;

  /** W637 — RevenueCat PUBLIC SDK key (appl_...) used by the self-healing
   * reconcile endpoint to read GET /v1/subscribers/{id} from RevenueCat's REST
   * API. PUBLIC by design (same value as the client), so it can live in a [vars]
   * block or be omitted entirely — iap-reconcile.ts falls back to a hardcoded
   * constant when unset. NOT a secret; the reconcile is read-only. */
  REVENUECAT_PUBLIC_KEY?: string;

  /** W740 — Sign-in-with-Apple nonce enforcement toggle. When the string 'true',
   * /v1/auth/verify REJECTS a sign-in whose token carries a `nonce` claim that does
   * not match SHA256(rawNonce) from the request body. Any other value (or unset) =
   * LOG-ONLY: a mismatch is console.warn'd but allowed, so the nonce-aware client
   * build can be validated on a real device (the native Apple flow can't be exercised
   * off-device) before enforcement can lock anyone out. Set with `wrangler secret put
   * SIWA_NONCE_ENFORCE` (or a [vars] entry) once TestFlight logs show clean matches.
   * NOT a secret — a plain feature flag. */
  SIWA_NONCE_ENFORCE?: string;

  /** Admin metrics secret — gates GET /v1/admin/retention (per-user retention,
   * owner-requested). NOT a Sign-in-with-Apple route: the caller passes
   * `Authorization: Bearer <this value>`. FAIL CLOSED — if unset, the route 401s,
   * so a misconfigured deploy can't expose retention publicly. Recommended form:
   * "<openssl rand -hex 32>". Set with `wrangler secret put ADMIN_METRICS_SECRET`. */
  ADMIN_METRICS_SECRET: string;

  /** Rate limiters — one per endpoint. Cloudflare's API supports only
   * 10s or 60s periods, so the "12/hour" submit cap from BACKEND.md §8
   * is approximated as 2/minute (≈ 120/hour). Client-side debounce at
   * 5-min intervals keeps legit usage well under both caps. */
  RL_AUTH_VERIFY: RateLimit;
  /** W1075 — POST /v1/auth/refresh on its own bucket (5/min per user). Optional for the
   *  test envs; the handler falls back to RL_FRIENDS_READ when absent. */
  RL_AUTH_REFRESH?: RateLimit;
  RL_LEADERBOARD_SUBMIT: RateLimit;
  RL_LEADERBOARD_TOP: RateLimit;
  RL_ACCOUNT_DELETE: RateLimit;
  /** Cloud Sync v1 (v3 Phase 1w) — guards GET /v1/users/me/state. */
  RL_USER_STATE_GET: RateLimit;
  /** Cloud Sync v1 (v3 Phase 1w) — guards POST /v1/users/me/state. */
  RL_USER_STATE_POST: RateLimit;

  /** Discipline Duels v1 (v3 Phase 1x) — friend/duel reads. */
  RL_FRIENDS_READ: RateLimit;
  /** Discipline Duels v1 — friend writes (request/accept/decline/remove). */
  RL_FRIENDS_WRITE: RateLimit;
  /** v3 Phase 1z.279 — Duels retired. RL_DUELS_READ binding removed.
   *  RL_DUELS_WRITE kept because handleDuelsResolve and
   *  handleVerifiedEventsSubmit still use it for in-flight legacy
   *  settlements and outbox drains. */
  RL_DUELS_WRITE: RateLimit;
  /** Co-op duo bosses (W463) — dedicated write bucket for create / join /
   *  cancel / decline / resolve so a co-op join no longer 429s off the
   *  shared RL_DUELS_WRITE bucket. namespace_id 1019 in wrangler.toml. */
  RL_COOP_WRITE: RateLimit;
  /* W663 — dedicated interactive-PvP write bucket (the friend-Echo summon), so a
   *  live co-op hunt's step-submission drain can't starve it. namespace_id 1024. */
  RL_PVP_WRITE: RateLimit;
  /** 100K Step Club + future accolades (v3 Phase 1z.27) — guards
   *  GET /v1/users/me/accolades. 12/min per user. */
  RL_USER_ACCOLADES_READ: RateLimit;
  /** Weekly Steps Hall of Fame (v3 Phase 1z.36) — guards
   *  GET /v1/leaderboard/hall-of-fame. namespace_id 1012 in wrangler.toml. */
  RL_LEADERBOARD_HOF: RateLimit;
  /** 100K Step Club roster (v3 Phase 1z.52) — guards
   *  GET /v1/leaderboard/step-100k-club. namespace_id 1013 in wrangler.toml. */
  RL_LEADERBOARD_STEP_100K_CLUB: RateLimit;
  /** Friend rank badges MVP (v3 Phase 1z.190) — guards
   *  PUT /v1/users/me/public-profile-summary. namespace_id 1014 in
   *  wrangler.toml. Conservative: 6/min per user, since the client
   *  debounces submits to label-change + daily heartbeat. */
  RL_PUBLIC_PROFILE_WRITE: RateLimit;
  /** Public friend activity events MVP-B (v3 Phase 1z.200) — guards
   *  POST /v1/users/me/public-achievement-events. namespace_id 1015
   *  in wrangler.toml. 12/min per user — batch endpoint accepts up
   *  to 10 events per request, so 12/min covers ~120 events/min of
   *  legit usage while still capping abuse. */
  RL_PUBLIC_EVENTS_WRITE: RateLimit;
  /** Public friend activity events MVP-B (v3 Phase 1z.200) — guards
   *  GET /v1/friends/activity. namespace_id 1016 in wrangler.toml.
   *  30/min per user — matches the existing read budget for the
   *  other friend-adjacent reads (RL_FRIENDS_READ, HoF, 100K Club). */
  RL_PUBLIC_EVENTS_READ: RateLimit;
  /** The Hall of the Awakened (W270) — guards POST
   *  /v1/users/me/hall-of-awakened. namespace_id 1017 in wrangler.toml.
   *  Once-ever per user, so the budget is tiny: 6/min covers retries on
   *  a flaky network without permitting abuse. */
  RL_HALL_WRITE: RateLimit;
  /** The Hall of the Awakened (W270) — guards GET /v1/hall-of-awakened.
   *  namespace_id 1018 in wrangler.toml. 30/min per user — matches the
   *  other friend-adjacent reads. */
  RL_HALL_READ: RateLimit;
  /** Weekly Insights (W723) — guards GET /v1/insights/weekly (members-only
   *  percentile read). namespace_id 1025 in wrangler.toml (W739 — moved off 1024,
   *  which collided with RL_PVP_WRITE). 30/min per user. */
  RL_INSIGHTS_READ: RateLimit;
  /** Per-user retention tracking (owner-requested) — guards
   *  POST /v1/users/me/app-open. namespace_id 1020 in wrangler.toml. 6/min per
   *  user: a fire-and-forget lifecycle ping, deduped per UTC day server-side and
   *  throttled to ~5-min intervals client-side, so 6/min is far above legit usage. */
  RL_APP_OPEN: RateLimit;
  /** Realtime PvP action guard (W585) — guards the HTTP PvP move endpoints
   *  (submit / forfeit / rematch-decline / state) that forward to the MatchRoom
   *  DO. namespace_id 1021 in wrangler.toml. 60/min per user: one action/sec,
   *  far above turn-based play + state polling, so it bounds runaway abuse
   *  without ever throttling a live match. */
  RL_PVP_ACTION: RateLimit;
  /** Push device-token register/unregister (W603) — guards POST/DELETE
   *  /v1/users/me/device-token. namespace_id 1022 in wrangler.toml. 6/min per
   *  user: the client registers once per launch (+ on APNs token rotation), so
   *  6/min is far above legit usage and bounds a misbehaving client. */
  RL_PUSH_WRITE: RateLimit;
  /** W746 — client error ingestion (POST /v1/users/me/client-errors). 6/min per
   *  user: the client caps itself at a handful per session, so 6/min is far above
   *  legit usage while stopping a crash-looping device from flooding D1.
   *  namespace_id 1026 in wrangler.toml. */
  RL_CLIENT_ERRORS: RateLimit;
  /** W907 — Community board: dedicated write bucket (topics, replies, reports,
   *  blocks, moderation) and a read bucket. Never shared with a background drain. */
  RL_BOARD_WRITE: RateLimit;
  RL_BOARD_READ: RateLimit;
  /** W1015 — the Monday recap: 3/min per user (the text is stored once per week anyway). */
  RL_RECAP: RateLimit;
  /** W1015 — DeepSeek key for the Monday recap. Optional: without it the app shows its own rules sentence.
   *  Set with `npx wrangler secret put DEEPSEEK_API_KEY` (from backend/). */
  DEEPSEEK_API_KEY?: string;
  /** W637 — self-healing IAP reconcile (POST /v1/users/me/entitlements/reconcile).
   *  DEDICATED bucket (never shared) because the handler makes an external
   *  RevenueCat REST call; 12/min per user is far above legit usage (called after
   *  a purchase/restore) while bounding a client that spams RevenueCat's API.
   *  namespace_id 1023 in wrangler.toml. */
  RL_IAP_RECONCILE: RateLimit;
}
