/**
 * GET /v1/leaderboard/top?metric=X&limit=N
 *
 * Authenticated endpoint. Returns the top N entries for a metric +
 * the calling user's own rank/value.
 *
 * Response shape:
 *   {
 *     metric: "step_total",
 *     top: [
 *       { rank: 1, alias: "HunterShadow", current_value: 14820 },
 *       ...
 *     ],
 *     me: { rank: 42, current_value: 5300 } | null
 *   }
 *
 * me is null when the calling user hasn't submitted this metric yet.
 *
 * BACKEND.md §8.
 */
import type { Env } from '../env';
import type { SessionPayload } from '../session-jwt';
import { jsonOk, jsonError } from '../lib/responses';
import { isValidMetric, isWeeklyMetric, type Metric } from '../lib/metrics';
import { getAccoladeWeekStart, isFinalStandingsHold, priorWeekStart } from '../lib/accolade-week';
import { FAME_MERGED_FOR_WEEK } from '../lib/week-board';   // W1198 — a FINISHED week counts two days in the app

const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 500;

interface TopRow {
  alias: string;
  current_value: number;
  // W257 — equipped Arena title ID (nullable; cosmetic chip on the client)
  arena_title: string | null;
  card_title_ink: string | null;   // W1316 — the title's colour (an ink id; null = its tier colour)
  // W388 — lifetime boss kills (from public_profile_summary; the client shows a
  // crimson "100" stamp at >= 100). Nullable: LEFT JOIN, no pps row yet → null.
  bosses_slain: number | null;
  // W453 — Prestige star count + tier (for the "S+ ✦N" flex on the board).
  prestige: number | null;
  rank_tier: string | null;
  // W656 — free Founder marker number (prestige only; null = not a Founder).
  founder_seq: number | null;
  // W704 — synced avatar/skin filename for the row's crest (null = no pps row /
  // never synced; the client falls back to a default portrait).
  avatar_id: string | null;
  // W706 — member card background
  card_bg: string | null;
  card_ink: string | null;   // W1146 — the ink the name is written in (null = ivory)
  card_aura: string | null;   // W1467 — the worn aura (null = none)
  // W844 (Train 4, E3) — the W276 parked cross-link, built now that real
  // climbers hold the summit: the eternal Hall of the Awakened ordinal
  // (1 = first ever to clear floor 100). Null for everyone unsummited; the
  // client renders it as the prestige line on the Highest Floor board.
  hall_ordinal: number | null;
}

interface MyRow {
  current_value: number;
}

interface RankRow {
  rank: number;
}

// W1120 — a finished week in the live board's row shape, off the durable merge
// (the snapshots are being overwritten by the new week's submits).
async function readFinalStandings(env: Env, week: string, userId: string, limit: number) {
  const topResult = await env.DB.prepare(
    `${FAME_MERGED_FOR_WEEK}
     SELECT u.alias AS alias, m.steps AS current_value,
            pps.arena_title AS arena_title, pps.card_title_ink AS card_title_ink,
            pps.bosses_slain_total AS bosses_slain,
            pps.prestige_level AS prestige, pps.rank_tier AS rank_tier,
            pps.founder_seq AS founder_seq,
            pps.avatar_id AS avatar_id,
            pps.card_bg AS card_bg,
            pps.card_ink AS card_ink,
            pps.card_aura AS card_aura,
            hoa.ordinal AS hall_ordinal
       FROM merged m
       JOIN users u ON u.id = m.user_id
       LEFT JOIN public_profile_summary pps ON pps.user_id = m.user_id
       LEFT JOIN hall_of_awakened hoa ON hoa.user_id = m.user_id
      ORDER BY m.steps DESC, u.alias ASC
      LIMIT ?2`,
  )
    .bind(week, limit)
    .all<TopRow>();

  const meRow = await env.DB.prepare(
    `${FAME_MERGED_FOR_WEEK}
     SELECT (SELECT steps FROM merged WHERE user_id = ?2)                                          AS steps,
            (SELECT COUNT(*) FROM merged WHERE steps > (SELECT steps FROM merged WHERE user_id = ?2)) AS above`,
  )
    .bind(week, userId)
    .first<{ steps: number | null; above: number | null }>();

  return {
    final: true,
    week,
    top: (topResult.results ?? []).map((row, i) => ({
      rank: i + 1,
      alias: row.alias,
      current_value: row.current_value,
      arena_title: row.arena_title ?? null,
      card_title_ink: row.card_title_ink ?? null,   // W1316
      bosses_slain: row.bosses_slain ?? null,
      prestige: row.prestige ?? 0,
      rankTier: row.rank_tier ?? null,
      founderSeq: row.founder_seq ?? null,
      avatar_id: row.avatar_id ?? null,
      card_bg: row.card_bg ?? null,
      card_ink: row.card_ink ?? null,   // W1146
      card_aura: row.card_aura ?? null,   // W1467 — the top three wear their own aura on the board
      hall_ordinal: row.hall_ordinal ?? null,
    })),
    me: meRow && meRow.steps ? { rank: (meRow.above ?? 0) + 1, current_value: meRow.steps } : null,
  };
}

export async function handleLeaderboardTop(
  request: Request,
  env: Env,
  session: SessionPayload,
): Promise<Response> {
  const rl = await env.RL_LEADERBOARD_TOP.limit({ key: session.userId });
  if (!rl.success) {
    return jsonError(429, 'RATE_LIMITED', 'Too many leaderboard requests. Slow down.');
  }

  const url = new URL(request.url);
  const metricParam = url.searchParams.get('metric');
  const limitParam = url.searchParams.get('limit');

  if (!isValidMetric(metricParam)) {
    return jsonError(
      400,
      'INVALID_METRIC',
      'Query param "metric" must be one of: step_total, sleep_streak, bedtime_streak, workout_streak.',
    );
  }
  const metric: Metric = metricParam;

  let limit = DEFAULT_LIMIT;
  // (W1223 FLOOR_TIE_ORDER, FLOOR_PIN, FLOOR_ORD, FLOOR_NO_ORD are module constants, below the handler.)
  if (limitParam !== null) {
    const parsed = parseInt(limitParam, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      limit = Math.min(parsed, MAX_LIMIT);
    }
  }

  // W1120 — Sunday morning the Steps board rests on last week's final standings
  // (owner 2026-10-31). Every client gets this, old builds included. An empty
  // finished week falls through to the live board.
  if (metric === 'step_total' && isFinalStandingsHold()) {
    const finished = await readFinalStandings(env, priorWeekStart(getAccoladeWeekStart()), session.userId, limit);
    if (finished.top.length > 0) return jsonOk({ metric, ...finished });
  }

  // v3 Phase 1z.33 -- weekly scoping. For weekly metrics, all reads
  // filter on the current Sunday-UTC week key so prior-week snapshots
  // don't leak into the ranking. Non-weekly metrics keep their
  // historical query path (no week filter).
  const weekly = isWeeklyMetric(metric);
  const currentWeek: string | null = weekly ? getAccoladeWeekStart() : null;

  // Top-N query. Uses idx_leaderboard_metric_week_value (weekly path)
  // or idx_leaderboard_metric_value (non-weekly) for index-only range
  // scan; no full-table sort.
  // W844 (Train 4, E3) — the W276 cross-link, un-parked: hall_of_awakened
  // joins onto every row so summiteers' Highest Floor entries carry their
  // eternal ordinal ("THE 2ND TO AWAKEN"). LEFT JOIN — null for the
  // unsummited, and the tiny table (one row per finisher, ever) makes the
  // join cost negligible on every metric.
  const topResult = weekly
    ? await env.DB.prepare(
        `SELECT u.alias AS alias, ls.current_value AS current_value,
                pps.arena_title AS arena_title, pps.card_title_ink AS card_title_ink,
                pps.bosses_slain_total AS bosses_slain,
                pps.prestige_level AS prestige, pps.rank_tier AS rank_tier,
                pps.founder_seq AS founder_seq,
                pps.avatar_id AS avatar_id,
                pps.card_bg AS card_bg,
                pps.card_ink AS card_ink,
                pps.card_aura AS card_aura,
                hoa.ordinal AS hall_ordinal
         FROM leaderboard_snapshots ls
         JOIN users u ON u.id = ls.user_id
         LEFT JOIN public_profile_summary pps ON pps.user_id = ls.user_id
         LEFT JOIN hall_of_awakened hoa ON hoa.user_id = ls.user_id
         WHERE ls.metric = ? AND ls.week_start = ?
         ORDER BY ls.current_value DESC
         LIMIT ?`,
      )
        .bind(metric, currentWeek, limit)
        .all<TopRow>()
    : await env.DB.prepare(
        `SELECT u.alias AS alias, ls.current_value AS current_value,
                pps.arena_title AS arena_title, pps.card_title_ink AS card_title_ink,
                pps.bosses_slain_total AS bosses_slain,
                pps.prestige_level AS prestige, pps.rank_tier AS rank_tier,
                pps.founder_seq AS founder_seq,
                pps.avatar_id AS avatar_id,
                pps.card_bg AS card_bg,
                pps.card_ink AS card_ink,
                pps.card_aura AS card_aura,
                hoa.ordinal AS hall_ordinal
         FROM leaderboard_snapshots ls
         JOIN users u ON u.id = ls.user_id
         LEFT JOIN public_profile_summary pps ON pps.user_id = ls.user_id
         LEFT JOIN hall_of_awakened hoa ON hoa.user_id = ls.user_id
         WHERE ls.metric = ?
         ORDER BY ls.current_value DESC${metric === 'floor_best' ? FLOOR_TIE_ORDER : ''}
         LIMIT ?`,
      )
        .bind(metric, limit)
        .all<TopRow>();

  const top = (topResult.results ?? []).map((row, i) => ({
    rank: i + 1,
    alias: row.alias,
    current_value: row.current_value,
    // W257 — null/undefined → client renders no chip (back/forward compatible)
    arena_title: row.arena_title ?? null,
    card_title_ink: row.card_title_ink ?? null,   // W1316
    // W388 — lifetime boss kills (null when the hunter has no pps row yet)
    bosses_slain: row.bosses_slain ?? null,
    // W453 — Prestige stars + tier (0 / null when no pps row or below S+)
    prestige: row.prestige ?? 0,
    rankTier: row.rank_tier ?? null,
    founderSeq: row.founder_seq ?? null,   // W656 — Founder # for the row's crest
    // W704 — avatar crest filename (snake_case per the board-row convention set by
    // friends-leaderboard/rank-band). null → client renders its default portrait.
    avatar_id: row.avatar_id ?? null,
    card_bg: row.card_bg ?? null,   // W706 — member card background
    card_ink: row.card_ink ?? null,   // W1146 — the name's ink
    card_aura: row.card_aura ?? null,   // W1467 — the top three wear their own aura on the board
    // W844 (E3) — eternal Hall ordinal; null for unsummited hunters, and
    // old clients simply ignore the extra field (forward compatible).
    hall_ordinal: row.hall_ordinal ?? null,
  }));

  // Caller's row (if they've submitted this metric). For weekly metrics,
  // we additionally require the row's week_start to match the current
  // week -- otherwise the user is treated as "not yet ranked this week".
  const myRow = weekly
    ? await env.DB.prepare(
        `SELECT current_value FROM leaderboard_snapshots
         WHERE user_id = ? AND metric = ? AND week_start = ?`,
      )
        .bind(session.userId, metric, currentWeek)
        .first<MyRow>()
    : await env.DB.prepare(
        'SELECT current_value FROM leaderboard_snapshots WHERE user_id = ? AND metric = ?',
      )
        .bind(session.userId, metric)
        .first<MyRow>();

  let me: { rank: number; current_value: number } | null = null;
  if (myRow && metric === 'floor_best') {
    // W1223 — the caller's place under the same tie order as the list: everyone strictly higher, and
    // on the caller's floor everyone the tie order puts first.
    const key = await env.DB.prepare(
      `SELECT ${FLOOR_PIN} AS pin, ${FLOOR_ORD} AS ord, u.alias AS alias
         FROM users u
         LEFT JOIN public_profile_summary pps ON pps.user_id = u.id
         LEFT JOIN hall_of_awakened hoa ON hoa.user_id = u.id
        WHERE u.id = ?`,
    ).bind(session.userId).first<{ pin: number; ord: number; alias: string }>();
    const pin = Number(key?.pin ?? 0), ord = Number(key?.ord ?? FLOOR_NO_ORD), alias = String(key?.alias ?? '');
    const r = await env.DB.prepare(
      `SELECT COUNT(*) + 1 AS rank
         FROM leaderboard_snapshots ls
         JOIN users u ON u.id = ls.user_id
         LEFT JOIN public_profile_summary pps ON pps.user_id = ls.user_id
         LEFT JOIN hall_of_awakened hoa ON hoa.user_id = ls.user_id
        WHERE ls.metric = 'floor_best' AND ls.user_id <> ?1
          AND (ls.current_value > ?2
            OR (ls.current_value = ?2 AND (${FLOOR_PIN} > ?3
              OR (${FLOOR_PIN} = ?3 AND (${FLOOR_ORD} < ?4
                OR (${FLOOR_ORD} = ?4 AND u.alias < ?5)))))) `,
    ).bind(session.userId, myRow.current_value, pin, ord, alias).first<RankRow>();
    me = { rank: r?.rank ?? -1, current_value: myRow.current_value };
  } else if (myRow) {
    // Rank = count of rows with strictly higher current_value + 1.
    // Ties get the same rank as the first of the tie group. The same
    // weekly filter applies so the rank is computed against the same
    // population as `top`.
    const rankResult = weekly
      ? await env.DB.prepare(
          `SELECT COUNT(*) + 1 AS rank
           FROM leaderboard_snapshots
           WHERE metric = ? AND week_start = ? AND current_value > ?`,
        )
          .bind(metric, currentWeek, myRow.current_value)
          .first<RankRow>()
      : await env.DB.prepare(
          `SELECT COUNT(*) + 1 AS rank
           FROM leaderboard_snapshots
           WHERE metric = ? AND current_value > ?`,
        )
          .bind(metric, myRow.current_value)
          .first<RankRow>();
    me = {
      rank: rankResult?.rank ?? -1,
      current_value: myRow.current_value,
    };
  }

  return jsonOk({ metric, top, me });
}

/** W1223 (owner 2026-11-16, the Highest Floor board with two hunters on floor 100: "Keep me at the top
 *  but everyone else that gets to floor 100 goes by time...so anyone that gets floor 100 after us goes
 *  after rendiesel.") — ties on a floor break: Founder #1 first (the owner's account; founder_seq is
 *  assigned by the server, never by a phone), then the Hall of the Awakened's order (who cleared floor
 *  100 first; RenDIESEL is #1, 2026-06-28), then the name, so the order never shuffles between reads.
 *  A higher floor still ranks above, owner or not. */
const FLOOR_NO_ORD = 1000000000;
const FLOOR_PIN = 'COALESCE(pps.founder_seq = 1, 0)';
const FLOOR_ORD = 'COALESCE(hoa.ordinal, ' + FLOOR_NO_ORD + ')';
const FLOOR_TIE_ORDER = ', ' + FLOOR_PIN + ' DESC, ' + FLOOR_ORD + ' ASC, u.alias ASC';
