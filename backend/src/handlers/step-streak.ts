/**
 * W1632/W1635 — the 8K Streak board (owner 2026-12-27; rules in lib/step-streak.ts).
 *
 * POST /v1/leaderboard/streak-8k  { today, days: { 'YYYY-MM-DD': steps, ... }, saved?: ['YYYY-MM-DD', ...], first?, tz? } → { me }
 * GET  /v1/leaderboard/streak-8k  → { year, goal, rows: [{ rank, alias, days, steps, alive, ... }], me }
 *
 * The phone sends its daily steps (Apple Health only, the days the Steps board already sums) and the server counts, so an old
 * app or a new phone cannot report a streak it did not walk. Days before the hunter joined do not count (the W1197 worry: a
 * stranger's first Apple Health read must not put them on top of the board). Build 825 sends no `saved`: only today and yesterday count then.
 */
import type { Env } from '../env';
import type { SessionPayload } from '../session-jwt';
import { jsonOk, jsonError } from '../lib/responses';
import { ptDayKey } from '../lib/pact-streak';
import { STREAK_GOAL, STREAK_KEEP_DAYS, STREAK_YEAR, mergeStreakDays, streakAliveUntil, streakDayIndex, streakRuns } from '../lib/step-streak';

const BOARD_LIMIT = 100;
const MAX_DAYS_SENT = 400;

interface RunRow { days: number; steps: number; end_day: string; alive_until: number }
interface BoardRow extends RunRow {
  alias: string; avatar_id: string | null; card_bg: string | null; card_ink: string | null;
  rank_tier: string | null; prestige: number | null; founder_seq: number | null;
}

/** `days`/`steps`/`alive` = the longest streak ever; `current`/`currentSteps`/`end`/`rank` = the one going now. */
async function myRow(env: Env, userId: string, now: number) {
  const r = await env.DB.prepare('SELECT best_days, best_steps, best_end FROM step_streaks WHERE user_id = ? AND year = ?')
    .bind(userId, STREAK_YEAR).first<{ best_days: number; best_steps: number; best_end: string | null }>();
  if (!r) return null;
  const run = await env.DB.prepare('SELECT days, steps, end_day, alive_until FROM step_streak_runs WHERE user_id = ? AND alive_until > ? ORDER BY end_day DESC LIMIT 1')
    .bind(userId, now).first<RunRow>();
  let rank: number | null = null;
  if (run) {
    const c = await env.DB.prepare(
      `SELECT COUNT(*) AS n FROM step_streak_runs s JOIN users u ON u.id = s.user_id
        WHERE (s.days >= ? OR s.alive_until > ?) AND u.apple_sub NOT LIKE 'sim_test_%'
          AND (s.days > ? OR (s.days = ? AND (s.steps > ? OR (s.steps = ? AND s.user_id < ?))))`,
    ).bind(STREAK_KEEP_DAYS, now, run.days, run.days, run.steps, run.steps, userId).first<{ n: number }>();
    rank = Number(c?.n ?? 0) + 1;
  }
  return {
    rank, days: r.best_days, steps: r.best_steps, alive: !!run && run.end_day === r.best_end,
    current: run?.days ?? 0, currentSteps: run?.steps ?? 0, end: run?.end_day ?? null,
  };
}

export async function handleStreak8kPost(request: Request, env: Env, session: SessionPayload): Promise<Response> {
  const rl = await env.RL_LEADERBOARD_HOF.limit({ key: 'streak8k:' + session.userId });
  if (!rl.success) return jsonError(429, 'RATE_LIMITED', 'Too many streak updates. Slow down.');
  let body: { today?: unknown; days?: unknown; saved?: unknown; first?: unknown; tz?: unknown };
  try { body = (await request.json()) as typeof body; } catch { return jsonError(400, 'INVALID_BODY', 'Request body must be valid JSON.'); }
  const today = streakDayIndex(body?.today);
  const days = body?.days;
  if (today === null || !days || typeof days !== 'object' || Array.isArray(days) || Object.keys(days).length > MAX_DAYS_SENT ||
      (Array.isArray(body.saved) && body.saved.length > MAX_DAYS_SENT)) {
    return jsonError(400, 'INVALID_BODY', 'today and days are required.');
  }
  const now = Date.now();
  // the hunter's own calendar day: never more than a day from the server's (any time zone), so no day can be claimed early
  const utc = streakDayIndex(new Date(now).toISOString().slice(0, 10)) as number;
  if (Math.abs(today - utc) > 1) return jsonError(400, 'INVALID_VALUE', 'today is not a current date.');
  if (today < 0) return jsonOk({ me: null });          // before January 1

  const user = await env.DB.prepare('SELECT created_at FROM users WHERE id = ?').bind(session.userId).first<{ created_at: number }>();
  if (!user) return jsonError(404, 'NOT_FOUND', 'No such hunter.');
  const joined = streakDayIndex(ptDayKey(Number(user.created_at))) ?? 0;
  const prev = await env.DB.prepare('SELECT days_json, synced_day, first_day FROM step_streaks WHERE user_id = ? AND year = ?')
    .bind(session.userId, STREAK_YEAR).first<{ days_json: string; synced_day: string; first_day: string | null }>();
  let stored: unknown = [];
  try { stored = prev ? JSON.parse(prev.days_json) : []; } catch { stored = []; }
  // the first open: what this account already has stands; a phone that could not reach us then says which day it was
  const said = streakDayIndex(body.first);
  const first = streakDayIndex(prev?.first_day) ?? Math.max(0, Math.min(today, said ?? today));
  // a flight west can put the phone a day behind the last sync: that later day stands
  const day = Math.max(today, prev ? (streakDayIndex(prev.synced_day) ?? 0) : 0);
  const saved = Array.isArray(body.saved) ? body.saved.concat(body.today) : [body.today];
  const merged = mergeStreakDays(stored, days, day, saved, first);
  const { runs, best, cur } = streakRuns(merged, joined, day);
  const tz = typeof body.tz === 'number' && Number.isFinite(body.tz) ? Math.max(-720, Math.min(840, Math.round(body.tz))) : -480;
  const dayKey = day === today ? (body.today as string) : (prev as { synced_day: string }).synced_day;
  const firstKey = prev?.first_day ?? new Date(Date.UTC(STREAK_YEAR, 0, 1 + first)).toISOString().slice(0, 10);
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO step_streaks (user_id, year, days_json, best_days, best_steps, best_end, cur_days, synced_day, first_day, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, year) DO UPDATE SET days_json = excluded.days_json, best_days = excluded.best_days,
         best_steps = excluded.best_steps, best_end = excluded.best_end, cur_days = excluded.cur_days,
         synced_day = excluded.synced_day, first_day = excluded.first_day, updated_at = excluded.updated_at`,
    ).bind(session.userId, STREAK_YEAR, JSON.stringify(merged), best?.days ?? 0, best?.steps ?? 0, best?.end ?? null, cur?.days ?? 0, dayKey, firstKey, now),
    env.DB.prepare('DELETE FROM step_streak_runs WHERE user_id = ?').bind(session.userId),
    ...runs.filter((r) => r.days >= STREAK_KEEP_DAYS || r === cur).map((r) =>
      env.DB.prepare('INSERT INTO step_streak_runs (user_id, start_day, end_day, days, steps, alive_until) VALUES (?, ?, ?, ?, ?, ?)')
        // an ended streak ended at that midnight, wherever the phone is now
        .bind(session.userId, r.start, r.end, r.days, r.steps, r === cur ? streakAliveUntil(r.end, tz) : Math.min(now, streakAliveUntil(r.end, tz)))),
  ]);
  return jsonOk({ me: await myRow(env, session.userId, now) });
}

export async function handleStreak8kGet(_request: Request, env: Env, session: SessionPayload): Promise<Response> {
  const rl = await env.RL_LEADERBOARD_HOF.limit({ key: 'streak8k:' + session.userId });
  if (!rl.success) return jsonError(429, 'RATE_LIMITED', 'Too many streak requests. Slow down.');
  const now = Date.now();
  const top = await env.DB.prepare(
    `SELECT u.alias AS alias, s.days, s.steps, s.end_day, s.alive_until,
            pps.avatar_id AS avatar_id, pps.card_bg AS card_bg, pps.card_ink AS card_ink,
            pps.rank_tier AS rank_tier, pps.prestige_level AS prestige, pps.founder_seq AS founder_seq
       FROM step_streak_runs s JOIN users u ON u.id = s.user_id
       LEFT JOIN public_profile_summary pps ON pps.user_id = s.user_id
      WHERE (s.days >= ? OR s.alive_until > ?) AND u.apple_sub NOT LIKE 'sim_test_%'
      ORDER BY s.days DESC, s.steps DESC, s.user_id ASC, s.start_day ASC
      LIMIT ?`,
  ).bind(STREAK_KEEP_DAYS, now, BOARD_LIMIT).all<BoardRow>();
  const rows = (top.results ?? []).map((r, i) => ({
    rank: i + 1, alias: r.alias, days: r.days, steps: r.steps, alive: r.alive_until > now,
    avatar_id: r.avatar_id ?? null, card_bg: r.card_bg ?? null, card_ink: r.card_ink ?? null,
    rankTier: r.rank_tier ?? null, prestige: r.prestige ?? 0, founderSeq: r.founder_seq ?? 0,
  }));
  return jsonOk({ year: STREAK_YEAR, goal: STREAK_GOAL, rows, me: await myRow(env, session.userId, now) });
}
