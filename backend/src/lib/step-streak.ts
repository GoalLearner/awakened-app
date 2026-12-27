/**
 * step-streak.ts — W1632: the 2027 challenge, days in a row with 8,000 steps. Pure date + number work (no DB, no clock).
 *
 * Owner 2026-12-27: "How many consecutive days you can walk 8,000 steps", "like the Ironman high scores on osrs", and on a
 * missed day: "you can try again but the streak starts over so you have to climb again".
 */
import { STEP_TOTAL_PER_DAY_CEILING } from './metrics';

export const STREAK_YEAR = 2027;
export const STREAK_GOAL = 8000;
/** A hunter not heard from for this many days carries the skull until the app is opened again (their phone may still know). */
export const STREAK_SILENT_DAYS = 3;

const DAY = 86_400_000;
const T0 = Date.UTC(STREAK_YEAR, 0, 1);
export const STREAK_DAYS = Math.round((Date.UTC(STREAK_YEAR + 1, 0, 1) - T0) / DAY);

/** 'YYYY-MM-DD' → day of the challenge year (Jan 1 = 0; before it is negative), or null when it is no real date. */
export function streakDayIndex(key: unknown): number | null {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  const t = Date.parse(key + 'T00:00:00Z');
  if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== key) return null;
  return Math.round((t - T0) / DAY);
}

export function streakDayKey(index: number): string {
  return new Date(T0 + index * DAY).toISOString().slice(0, 10);
}

/** The stored days and the phone's days together: a day is only ever raised. Days after `today` are dropped. */
export function mergeStreakDays(stored: unknown, sent: unknown, today: number): number[] {
  const out: number[] = [];
  const last = Math.min(today, STREAK_DAYS - 1);
  const old = Array.isArray(stored) ? stored : [];
  for (let i = 0; i <= last; i++) out.push(Number.isFinite(old[i]) && old[i] > 0 ? Math.floor(old[i]) : 0);
  if (sent && typeof sent === 'object' && !Array.isArray(sent)) {
    for (const [key, raw] of Object.entries(sent as Record<string, unknown>)) {
      const i = streakDayIndex(key);
      if (i === null || i < 0 || i > last) continue;
      if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) continue;
      out[i] = Math.max(out[i], Math.min(Math.floor(raw), STEP_TOTAL_PER_DAY_CEILING));
    }
  }
  return out;
}

export interface StreakRun { days: number; steps: number; end: string | null }

/**
 * The longest run and the one going now, counting from day `from`. Today counts once it reaches the goal and never breaks a
 * run before it is over. A new run must BEAT the longest to replace it: a tie leaves the earlier one (and its skull).
 */
export function streakRuns(days: number[], from: number, today: number): { best: StreakRun; cur: StreakRun } {
  let best: StreakRun = { days: 0, steps: 0, end: null };
  let cur: StreakRun = { days: 0, steps: 0, end: null };
  for (let i = Math.max(0, from); i <= Math.min(today, STREAK_DAYS - 1); i++) {
    const s = days[i] || 0;
    if (s >= STREAK_GOAL) {
      cur = { days: cur.days + 1, steps: cur.steps + s, end: streakDayKey(i) };
      if (cur.days > best.days) best = cur;
    } else if (i < today) {
      cur = { days: 0, steps: 0, end: null };
    }
  }
  return { best, cur };
}

/** Does the longest run still stand? Its last day is the hunter's yesterday or today, and we have heard from them lately. */
export function streakAlive(bestEnd: string | null, syncedDay: string, serverDay: string): boolean {
  const end = streakDayIndex(bestEnd), synced = streakDayIndex(syncedDay), now = streakDayIndex(serverDay);
  if (end === null || synced === null || now === null) return false;
  return end >= synced - 1 && synced >= Math.min(now, STREAK_DAYS) - STREAK_SILENT_DAYS;
}
