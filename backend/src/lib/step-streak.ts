/**
 * step-streak.ts — W1632/W1635: the 8K Streak, days in a row with 8,000 steps. Pure date + number work (no DB, no clock).
 *
 * Owner 2026-12-27: "How many consecutive days you can walk 8,000 steps", "like the Ironman high scores on osrs", "you can try
 * again but the streak starts over so you have to climb again". The rules he settled the same day:
 *   - a day counts when its 8,000 steps are in the app by the end of the NEXT day on the hunter's own clock (W1713, his word
 *     2027-01-01: "build the one-day cushion"; it was that same midnight); a whole day without the app still ends a streak; the
 *     phone says which days it saved in time, so our server being down never ends one;
 *   - a hunter who opens the app by January 10 has every day from January 1 through January 10 counted from Apple Health, whenever
 *     the phone sends it (owner 2027-01-01: "I thought it would count it for the first 10 days?");
 *   - every streak has its own row; an ended one stays, crossed out, from 7 days up;
 *   - there is no last day: the board never resets.
 */
import { STEP_TOTAL_PER_DAY_CEILING } from './metrics';

/** The year the board began: its id in step_streaks. */
export const STREAK_YEAR = 2027;
export const STREAK_GOAL = 8000;
/** An ended streak shorter than this leaves the board. */
export const STREAK_KEEP_DAYS = 7;
/** January 10 (index 9): first open by then, and every day through then counts even if it was not saved in time. */
export const STREAK_GRACE_INDEX = 9;

const DAY = 86_400_000;
const T0 = Date.UTC(STREAK_YEAR, 0, 1);

/** 'YYYY-MM-DD' → day of the challenge (Jan 1, 2027 = 0; before it is negative), or null when it is no real date. */
export function streakDayIndex(key: unknown): number | null {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  const t = Date.parse(key + 'T00:00:00Z');
  if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== key) return null;
  return Math.round((t - T0) / DAY);
}

export function streakDayKey(index: number): string {
  return new Date(T0 + index * DAY).toISOString().slice(0, 10);
}

/**
 * The stored days and the phone's days together; a day is only ever raised. A past day is taken when the phone saved it in time
 * (`saved`), when it is yesterday (the one-day cushion), when it is one of the first ten and the first open was made by January 10, or when it already counts here (a later walk adds its steps).
 */
export function mergeStreakDays(stored: unknown, sent: unknown, today: number, saved: unknown, firstDay: number): number[] {
  const out: number[] = [];
  const old = Array.isArray(stored) ? stored : [];
  for (let i = 0; i <= today; i++) out.push(Number.isFinite(old[i]) && old[i] > 0 ? Math.floor(old[i]) : 0);
  const kept = new Set((Array.isArray(saved) ? saved : []).map(streakDayIndex));
  if (sent && typeof sent === 'object' && !Array.isArray(sent)) {
    for (const [key, raw] of Object.entries(sent as Record<string, unknown>)) {
      const i = streakDayIndex(key);
      if (i === null || i < 0 || i > today) continue;
      if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) continue;
      const inTime = i >= today - 1 || kept.has(i) || out[i] >= STREAK_GOAL || (firstDay <= STREAK_GRACE_INDEX && i <= STREAK_GRACE_INDEX);
      if (inTime) out[i] = Math.max(out[i], Math.min(Math.floor(raw), STEP_TOTAL_PER_DAY_CEILING));
    }
  }
  return out;
}

export interface StreakRun { days: number; steps: number; start: string; end: string }

/** Every streak from day `from` on, oldest first. Today counts once it reaches the goal and never ends a streak before it is over. */
export function streakRuns(days: number[], from: number, today: number): { runs: StreakRun[]; best: StreakRun | null; cur: StreakRun | null } {
  const runs: StreakRun[] = [];
  let cur: StreakRun | null = null;
  for (let i = Math.max(0, from); i <= today; i++) {
    const s = days[i] || 0;
    if (s >= STREAK_GOAL) {
      if (cur) { cur.days++; cur.steps += s; cur.end = streakDayKey(i); }
      else { cur = { days: 1, steps: s, start: streakDayKey(i), end: streakDayKey(i) }; runs.push(cur); }
    } else if (i < today) cur = null;
  }
  let best: StreakRun | null = null;
  for (const r of runs) if (!best || r.days > best.days || (r.days === best.days && r.steps > best.steps)) best = r;
  return { runs, best, cur };
}

/** When a streak whose last day is `end` is over: the day after it can still be saved on the day after that, so the midnight that closes that one, on the hunter's clock (`tz` = minutes ahead of UTC). */
export function streakAliveUntil(end: string, tz: number): number {
  return T0 + ((streakDayIndex(end) as number) + 3) * DAY - tz * 60_000;
}
