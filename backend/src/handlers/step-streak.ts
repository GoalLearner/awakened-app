/**
 * W1632 — the 8K Streak board (owner 2026-12-27; rules in lib/step-streak.ts).
 *
 * POST /v1/leaderboard/streak-8k  { today: 'YYYY-MM-DD', days: { 'YYYY-MM-DD': steps, ... } } → { me }
 * GET  /v1/leaderboard/streak-8k  → { year, goal, rows: [{ rank, alias, days, steps, alive, ... }], me }
 *
 * The phone sends its daily steps (Apple Health only, the days the Steps board already sums) and the server counts, so an old
 * app or a new phone cannot report a streak it did not walk. Days before the hunter joined do not count (the W1197 worry: a
 * stranger's first Apple Health read must not put them on top of the board).
 */
import type { Env } from '../env';
import type { SessionPayload } from '../session-jwt';
import { jsonOk, jsonError } from '../lib/responses';
import { ptDayKey } from '../lib/pact-streak';
import { STREAK_DAYS, STREAK_GOAL, STREAK_YEAR, mergeStreakDays, streakAlive, streakDayIndex, streakRuns } from '../lib/step-streak';

const BOARD_LIMIT = 100;

interface StreakRow { best_days: number; best_steps: number; best_end: string | null; cur_days: number; synced_day: string }
interface BoardRow extends StreakRow {
  alias: string; avatar_id: string | null; card_bg: string | null; card_ink: string | null;
  rank_tier: string | null; prestige: number | null; founder_seq: number | null;
}

async function myRow(env: Env, userId: string, serverDay: string) {
  const r = await env.DB.prepare(
    'SELECT best_days, best_steps, best_end, cur_days, synced_day FROM step_streaks WHERE user_id = ? AND year = ?',
  ).bind(userId, STREAK_YEAR).first<StreakRow>();
  if (!r) return null;
  let rank: number | null = null;
  if (r.best_days > 0) {
    const c = await env.DB.prepare(
      `SELECT COUNT(*) AS n FROM step_streaks s JOIN users u ON u.id = s.user_id
        WHERE s.year = ? AND s.user_id <> ? AND u.apple_sub NOT LIKE 'sim_test_%'
          AND (s.best_days > ? OR (s.best_days = ? AND (s.best_steps > ? OR (s.best_steps = ? AND s.user_id < ?))))`,
    ).bind(STREAK_YEAR, userId, r.best_days, r.best_days, r.best_steps, r.best_steps, userId).first<{ n: number }>();
    rank = Number(c?.n ?? 0) + 1;
  }
  return { rank, days: r.best_days, steps: r.best_steps, current: r.cur_days, alive: r.best_days > 0 && streakAlive(r.best_end, r.synced_day, serverDay) };
}

export async function handleStreak8kPost(request: Request, env: Env, session: SessionPayload): Promise<Response> {
  const rl = await env.RL_LEADERBOARD_HOF.limit({ key: 'streak8k:' + session.userId });
  if (!rl.success) return jsonError(429, 'RATE_LIMITED', 'Too many streak updates. Slow down.');
  let body: { today?: unknown; days?: unknown };
  try { body = (await request.json()) as typeof body; } catch { return jsonError(400, 'INVALID_BODY', 'Request body must be valid JSON.'); }
  const today = streakDayIndex(body?.today);
  const days = body?.days;
  if (today === null || !days || typeof days !== 'object' || Array.isArray(days) || Object.keys(days).length > STREAK_DAYS + 1) {
    return jsonError(400, 'INVALID_BODY', 'today and days are required.');
  }
  const now = Date.now();
  // the hunter's own calendar day: never more than a day from the server's (any time zone), so no day can be claimed early
  const utc = streakDayIndex(new Date(now).toISOString().slice(0, 10)) as number;
  if (Math.abs(today - utc) > 1) return jsonError(400, 'INVALID_VALUE', 'today is not a current date.');
  if (today < 0) return jsonOk({ me: null });          // before January 1
  const serverDay = ptDayKey(now);
  if (today >= STREAK_DAYS + 1) return jsonOk({ me: await myRow(env, session.userId, serverDay) });   // the year is over

  const user = await env.DB.prepare('SELECT created_at FROM users WHERE id = ?').bind(session.userId).first<{ created_at: number }>();
  if (!user) return jsonError(404, 'NOT_FOUND', 'No such hunter.');
  const joined = streakDayIndex(ptDayKey(Number(user.created_at))) ?? 0;
  const prev = await env.DB.prepare('SELECT days_json, synced_day FROM step_streaks WHERE user_id = ? AND year = ?')
    .bind(session.userId, STREAK_YEAR).first<{ days_json: string; synced_day: string }>();
  let stored: unknown = [];
  try { stored = prev ? JSON.parse(prev.days_json) : []; } catch { stored = []; }
  // a flight west can put the phone a day behind the last sync: that later day stands
  const day = Math.max(today, prev ? (streakDayIndex(prev.synced_day) ?? 0) : 0);
  const merged = mergeStreakDays(stored, days, day);
  const { best, cur } = streakRuns(merged, joined, day);
  const dayKey = day === today ? (body.today as string) : (prev as { synced_day: string }).synced_day;
  await env.DB.prepare(
    `INSERT INTO step_streaks (user_id, year, days_json, best_days, best_steps, best_end, cur_days, synced_day, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, year) DO UPDATE SET days_json = excluded.days_json, best_days = excluded.best_days,
       best_steps = excluded.best_steps, best_end = excluded.best_end, cur_days = excluded.cur_days,
       synced_day = excluded.synced_day, updated_at = excluded.updated_at`,
  ).bind(session.userId, STREAK_YEAR, JSON.stringify(merged), best.days, best.steps, best.end, cur.days, dayKey, now).run();
  return jsonOk({ me: await myRow(env, session.userId, serverDay) });
}

export async function handleStreak8kGet(_request: Request, env: Env, session: SessionPayload): Promise<Response> {
  const rl = await env.RL_LEADERBOARD_HOF.limit({ key: 'streak8k:' + session.userId });
  if (!rl.success) return jsonError(429, 'RATE_LIMITED', 'Too many streak requests. Slow down.');
  const serverDay = ptDayKey(Date.now());
  const top = await env.DB.prepare(
    `SELECT u.alias AS alias, s.best_days, s.best_steps, s.best_end, s.cur_days, s.synced_day,
            pps.avatar_id AS avatar_id, pps.card_bg AS card_bg, pps.card_ink AS card_ink,
            pps.rank_tier AS rank_tier, pps.prestige_level AS prestige, pps.founder_seq AS founder_seq
       FROM step_streaks s JOIN users u ON u.id = s.user_id
       LEFT JOIN public_profile_summary pps ON pps.user_id = s.user_id
      WHERE s.year = ? AND s.best_days > 0 AND u.apple_sub NOT LIKE 'sim_test_%'
      ORDER BY s.best_days DESC, s.best_steps DESC, s.user_id ASC
      LIMIT ?`,
  ).bind(STREAK_YEAR, BOARD_LIMIT).all<BoardRow>();
  const rows = (top.results ?? []).map((r, i) => ({
    rank: i + 1, alias: r.alias, days: r.best_days, steps: r.best_steps, alive: streakAlive(r.best_end, r.synced_day, serverDay),
    avatar_id: r.avatar_id ?? null, card_bg: r.card_bg ?? null, card_ink: r.card_ink ?? null,
    rankTier: r.rank_tier ?? null, prestige: r.prestige ?? 0, founderSeq: r.founder_seq ?? 0,
  }));
  return jsonOk({ year: STREAK_YEAR, goal: STREAK_GOAL, rows, me: await myRow(env, session.userId, serverDay) });
}
