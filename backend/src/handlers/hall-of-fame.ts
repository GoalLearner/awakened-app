/**
 * GET /v1/leaderboard/hall-of-fame?metric=step_total&limit=N
 *
 * Authenticated endpoint. Returns the top N all-time weekly step
 * records ever recorded by real users, plus the caller's personal
 * best record (me_best).
 *
 * v3 Phase 1z.36 — Weekly Steps Hall of Fame (the all-time record
 * book for highest verified weekly step totals). Source table:
 * `weekly_step_records` (migration 0009).
 *
 * W1443 — one row per hunter: each hunter's best official week only.
 * Owner 2026-12-03, on one hunter holding #2 and #3: "Thoughts on
 * maxxing out the hall of fame so that no one can just fill out the
 * hall of fame?" → "yes, do the hall of fame change". A new personal
 * record replaces the hunter's row (it moves up); it never adds one.
 * me_best.rank counts hunters, not weeks.
 *
 * Simulated/test users (apple_sub LIKE 'sim_test_%') never appear:
 * the write path in leaderboard-submit excludes them, so the table
 * itself contains no sim rows. Defense-in-depth: this reader also
 * does NOT merge anything from simulated-leaderboard.js.
 *
 * v1 supports `metric=step_total` only. Streak metrics
 * (sleep_streak, bedtime_streak) are running counts that carry
 * across weeks — they don't have a meaningful "weekly best ever"
 * shape so they're rejected with 400 INVALID_METRIC.
 *
 * Response shape:
 *   {
 *     metric: "step_total",
 *     records: [
 *       { rank: 1, alias: "Richie", steps: 104821,
 *         week_start: "2026-05-17", week_end: "2026-05-23" },
 *       ...
 *     ],
 *     me_best: { rank: 7, steps: 88420,
 *                week_start: "2026-05-17",
 *                week_end: "2026-05-23" } | null
 *   }
 *
 * Ordering: `steps DESC`, ties broken by older `week_start ASC`
 * (oldest record wins the tie — first-to-the-summit semantic).
 *
 * Rate limit: RL_LEADERBOARD_HOF (wrangler.toml namespace_id 1012).
 */
import type { Env } from '../env';
import type { SessionPayload } from '../session-jwt';
import { jsonOk, jsonError } from '../lib/responses';
import { fameWeekOk } from '../lib/fame-days';   // W1197 — two days in the app that week, or the week waits

const SUPPORTED_METRICS = new Set(['step_total']);
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

interface RecordRow {
  alias: string;
  steps: number;
  week_start: string;
  // W704 — avatar crest filename off public_profile_summary (null = never synced).
  avatar_id: string | null;
  // W706 — member card background
  card_bg: string | null;
  card_ink: string | null;   // W1146 — the name's ink
  // W713 — rank-tier crest ring + number colour, prestige ✦, Founder mark (consistency
  // with the main Steps board; these boards previously showed a default violet ring).
  rank_tier: string | null;
  prestige: number | null;
  founder_seq: number | null;
}

interface MyBestRow {
  steps: number;
  week_start: string;
}

interface RankRow {
  rank: number;
}

/**
 * Returns Saturday-UTC YYYY-MM-DD given the Sunday-UTC week_start
 * key. Pure date math; no Date object needed beyond construction.
 * 'YYYY-MM-DD' is lexicographically ordered so the read query's
 * ASC tiebreaker on week_start is correct.
 */
function weekEndFromStart(weekStart: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(weekStart);
  if (!m) return weekStart;
  const ms = Date.UTC(
    parseInt(m[1], 10),
    parseInt(m[2], 10) - 1,
    parseInt(m[3], 10),
  ) + 6 * 24 * 60 * 60 * 1000;
  const d = new Date(ms);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export async function handleLeaderboardHallOfFame(
  request: Request,
  env: Env,
  session: SessionPayload,
): Promise<Response> {
  const rl = await env.RL_LEADERBOARD_HOF.limit({ key: session.userId });
  if (!rl.success) {
    return jsonError(429, 'RATE_LIMITED', 'Too many Hall of Fame requests. Slow down.');
  }

  const url = new URL(request.url);
  const metricParam = url.searchParams.get('metric');
  const limitParam = url.searchParams.get('limit');

  if (!metricParam || !SUPPORTED_METRICS.has(metricParam)) {
    return jsonError(
      400,
      'INVALID_METRIC',
      'Query param "metric" must be one of: step_total. (v1: step_total only.)',
    );
  }
  const metric = metricParam;

  let limit = DEFAULT_LIMIT;
  if (limitParam !== null) {
    const parsed = parseInt(limitParam, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      limit = Math.min(parsed, MAX_LIMIT);
    }
  }

  // v3 Phase 1z.41 -- fallback union from leaderboard_snapshots.
  //
  // The 1z.36 deploy created weekly_step_records empty. Real users
  // with existing valid step_total snapshots (week_start IS NOT NULL,
  // post-1z.33 submits) wouldn't appear in Hall of Fame until they
  // submitted again, even though their week is legitimate. Visible
  // Hall of Fame on launch day looked like just simulated filler.
  //
  // Fix: UNION the authoritative weekly_step_records table with
  // eligible leaderboard_snapshots rows that AREN'T already in it.
  // Once a user submits post-1z.36 their wsr row supersedes the
  // ls fallback for the same (user, week) via NOT EXISTS.
  //
  // Eligibility for the snapshot fallback:
  //   - metric = 'step_total'
  //   - week_start IS NOT NULL   (excludes pre-1z.33 stale rows --
  //     they can't be attributed to any specific week, so they
  //     would be misleading historical records)
  //   - users.apple_sub NOT LIKE 'sim_test_%'   (excludes sim test
  //     users; defense in depth -- they shouldn't have submitted
  //     via the production path anyway, but mirror the same filter
  //     used at write time in leaderboard-submit)
  //   - NOT EXISTS in weekly_step_records for the same
  //     (user_id, week_start)   (dedupe -- prefer wsr's MAX(stored,
  //     new) semantic over ls's current_value LAST-write semantic)
  //
  // Top-N global query. JOIN users so alias edits flow through.
  // Tie-breaker: older week wins (week_start ASC) -- first-to-the-
  // summit semantic.
  //
  // W1443 -- one row per hunter: `best` keeps each hunter's highest
  // official week (rn = 1, same steps DESC / week_start ASC order),
  // so nobody can fill the board with their own weeks.
  const topResult = await env.DB.prepare(
    `WITH merged AS (
       SELECT user_id, week_start, steps
         FROM weekly_step_records
       UNION ALL
       SELECT ls.user_id, ls.week_start, ls.current_value AS steps
         FROM leaderboard_snapshots ls
         JOIN users u ON u.id = ls.user_id
         WHERE ls.metric = 'step_total'
           AND ls.week_start IS NOT NULL
           AND u.apple_sub NOT LIKE 'sim_test_%'
           AND NOT EXISTS (
             SELECT 1 FROM weekly_step_records w
             WHERE w.user_id = ls.user_id AND w.week_start = ls.week_start
           )
     ),
     best AS (
       SELECT m.user_id, m.week_start, m.steps,
              ROW_NUMBER() OVER (PARTITION BY m.user_id ORDER BY m.steps DESC, m.week_start ASC) AS rn
       FROM merged m
       WHERE ${fameWeekOk('m.user_id', 'm.week_start')}
     )
     SELECT u.alias AS alias, b.steps AS steps, b.week_start AS week_start,
            pps.avatar_id AS avatar_id, pps.card_bg AS card_bg, pps.card_ink AS card_ink,
            pps.rank_tier AS rank_tier, pps.prestige_level AS prestige, pps.founder_seq AS founder_seq
     FROM best b
     JOIN users u ON u.id = b.user_id
     LEFT JOIN public_profile_summary pps ON pps.user_id = b.user_id
     WHERE b.rn = 1
     ORDER BY b.steps DESC, b.week_start ASC
     LIMIT ?`,
  )
    .bind(limit)
    .all<RecordRow>();

  const records = (topResult.results ?? []).map((row, i) => ({
    rank: i + 1,
    alias: row.alias,
    steps: row.steps,
    week_start: row.week_start,
    week_end: weekEndFromStart(row.week_start),
    avatar_id: row.avatar_id ?? null,   // W704 — row crest
    card_bg: row.card_bg ?? null,   // W706 — member card background
    card_ink: row.card_ink ?? null,   // W1146 — the name's ink
    rankTier: row.rank_tier ?? null,       // W713 — tier-colored crest ring + number
    prestige: row.prestige ?? 0,
    founderSeq: row.founder_seq ?? 0,
  }));

  // Caller's personal best record across all weeks. Two cheap
  // queries: (1) pick the row with the highest steps for this user,
  // (2) count rows with strictly higher steps to compute rank in the
  // global ranking. Ties: a strict > rank with ASC week_start
  // tiebreaker means our row gets the rank position of the FIRST
  // record at our exact value -- consistent with the records[] order.
  //
  // v3 Phase 1z.41 -- the me_best query also unions
  // leaderboard_snapshots so a user whose only step_total row is
  // still in the legacy table (pre-1z.36 submit, but post-1z.33
  // week_start tagging) appears as their own best. Same dedupe
  // rules as the top-N query.
  const myBestRow = await env.DB.prepare(
    `WITH my_rows AS (
       SELECT user_id, week_start, steps
         FROM weekly_step_records
         WHERE user_id = ?
       UNION ALL
       SELECT ls.user_id, ls.week_start, ls.current_value AS steps
         FROM leaderboard_snapshots ls
         WHERE ls.user_id = ?
           AND ls.metric = 'step_total'
           AND ls.week_start IS NOT NULL
           AND NOT EXISTS (
             SELECT 1 FROM weekly_step_records w
             WHERE w.user_id = ? AND w.week_start = ls.week_start
           )
     )
     SELECT week_start, steps FROM my_rows
     WHERE ${fameWeekOk('my_rows.user_id', 'my_rows.week_start')}
     ORDER BY steps DESC, week_start ASC
     LIMIT 1`,
  )
    .bind(session.userId, session.userId, session.userId)
    .first<MyBestRow>();

  let me_best: {
    rank: number;
    steps: number;
    week_start: string;
    week_end: string;
  } | null = null;
  if (myBestRow) {
    // Rank = count of HUNTERS with an official week strictly higher
    // than ours, plus 1 (W1443: one row per hunter, so a hunter with
    // three bigger weeks counts once). None of our own weeks beat our
    // best, so we never count ourselves.
    // Same convention as leaderboard-top.ts. Ties at our exact value
    // get our row's actual position (the older-week tiebreaker
    // determines which record at that value is "rank N" -- but for
    // the user themselves, COUNT(*) WHERE steps > ours produces a
    // stable, defensible number that matches the records[] ordering.
    //
    // v3 Phase 1z.41 -- count is computed against the same merged
    // set (weekly_step_records UNION eligible leaderboard_snapshots
    // fallback) so the rank matches the top-N ordering. Without
    // this, a user whose best is in the ls fallback could see their
    // me_best.rank computed against only the wsr rows above them.
    const rankResult = await env.DB.prepare(
      `WITH merged AS (
         SELECT user_id, week_start, steps FROM weekly_step_records
         UNION ALL
         SELECT ls.user_id, ls.week_start, ls.current_value AS steps
           FROM leaderboard_snapshots ls
           JOIN users u ON u.id = ls.user_id
           WHERE ls.metric = 'step_total'
             AND ls.week_start IS NOT NULL
             AND u.apple_sub NOT LIKE 'sim_test_%'
             AND NOT EXISTS (
               SELECT 1 FROM weekly_step_records w
               WHERE w.user_id = ls.user_id AND w.week_start = ls.week_start
             )
       )
       SELECT COUNT(DISTINCT merged.user_id) + 1 AS rank
       FROM merged
       WHERE steps > ? AND ${fameWeekOk('merged.user_id', 'merged.week_start')}`,
    )
      .bind(myBestRow.steps)
      .first<RankRow>();
    me_best = {
      rank: rankResult?.rank ?? -1,
      steps: myBestRow.steps,
      week_start: myBestRow.week_start,
      week_end: weekEndFromStart(myBestRow.week_start),
    };
  }

  return jsonOk({ metric, records, me_best });
}
