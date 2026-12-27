/** W1632 — the 8K Streak board, run as real SQL (the migration file itself) on an in-memory SQLite database. */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Database from 'better-sqlite3';
import type { Env } from '../env';
import { handleStreak8kGet, handleStreak8kPost } from './step-streak';

let db: Database.Database;
function env(): Env {
  const prep = (sql: string) => {
    let args: unknown[] = [];
    const api = {
      bind: (...a: unknown[]) => { args = a; return api; },
      first: async () => (db.prepare(sql).get(...(args as never[])) as unknown) ?? null,
      all: async () => ({ results: db.prepare(sql).all(...(args as never[])), success: true, meta: {} }),
      run: async () => { db.prepare(sql).run(...(args as never[])); return { success: true, meta: {} }; },
    };
    return api;
  };
  return { DB: { prepare: prep }, RL_LEADERBOARD_HOF: { limit: async () => ({ success: true }) } } as unknown as Env;
}
const at = (iso: string) => vi.setSystemTime(new Date(iso));
const key = (i: number) => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10);
const walk = (steps: number[], from = 0) => Object.fromEntries(steps.map((s, i) => [key(from + i), s]));
type Me = { rank: number | null; days: number; steps: number; current: number; alive: boolean } | null;
async function post(userId: string, today: string, days: unknown): Promise<{ status: number; me: Me }> {
  const res = await handleStreak8kPost(new Request('https://x/', { method: 'POST', body: JSON.stringify({ today, days }) }), env(), { userId } as never);
  return { status: res.status, me: ((await res.json()) as { me: Me }).me };
}
async function board(userId: string) {
  const res = await handleStreak8kGet(new Request('https://x/'), env(), { userId } as never);
  return (await res.json()) as { rows: Array<{ rank: number; alias: string; days: number; steps: number; alive: boolean }>; me: Me };
}

beforeEach(() => {
  vi.useFakeTimers();
  db = new Database(':memory:');
  db.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, alias TEXT, apple_sub TEXT NOT NULL DEFAULT 'real', created_at INTEGER NOT NULL);
    CREATE TABLE public_profile_summary (user_id TEXT PRIMARY KEY, avatar_id TEXT, card_bg TEXT, card_ink TEXT, rank_tier TEXT, prestige_level INTEGER, founder_seq INTEGER);`);
  db.exec(readFileSync(new URL('../../migrations/0092_step_streaks.sql', import.meta.url), 'utf8'));
  const add = (id: string, joined: string, sub = 'real') => db.prepare('INSERT INTO users VALUES (?, ?, ?, ?)').run(id, id.toUpperCase(), sub, Date.parse(joined));
  add('ann', '2026-05-01T20:00:00Z'); add('bo', '2026-05-01T20:00:00Z'); add('cy', '2026-05-01T20:00:00Z');
  add('new', '2027-01-04T20:00:00Z'); add('sim', '2026-05-01T20:00:00Z', 'sim_test_a');
});
afterEach(() => { vi.useRealTimers(); });

describe('W1632 — days in a row with 8,000 steps', () => {
  it('counts the run; today counts once it reaches 8,000 and never ends a run before it is over', async () => {
    at('2027-01-05T20:00:00Z');
    expect((await post('ann', '2027-01-05', walk([8000, 9000, 12000, 8001, 300]))).me).toEqual({ rank: 1, days: 4, steps: 37001, current: 4, alive: true });
    expect((await post('ann', '2027-01-05', walk([8000, 9000, 12000, 8001, 8000]))).me).toMatchObject({ days: 5, steps: 45001, alive: true });
  });

  it('a missed day: the run starts over, the longest stays with a skull, and only beating it takes the skull away', async () => {
    at('2027-01-05T20:00:00Z');
    expect((await post('ann', '2027-01-05', walk([9000, 9000, 9000, 7999, 100]))).me).toMatchObject({ days: 3, current: 0, alive: false });
    at('2027-01-07T20:00:00Z');
    expect((await post('ann', '2027-01-07', walk([9000, 9000, 9000], 4))).me).toMatchObject({ days: 3, current: 3, alive: false });   // a tie is not enough
    at('2027-01-08T20:00:00Z');
    expect((await post('ann', '2027-01-08', walk([8500], 7))).me).toMatchObject({ days: 4, steps: 35500, current: 4, alive: true });
  });

  it('a new phone that knows fewer days, or lower numbers, never shortens a streak', async () => {
    at('2027-01-05T20:00:00Z');
    await post('ann', '2027-01-05', walk([9000, 9000, 9000, 9000, 9000]));
    expect((await post('ann', '2027-01-05', { '2027-01-05': 120 })).me).toMatchObject({ days: 5, steps: 45000, alive: true });
  });

  it('days before the hunter joined do not count; neither do days before January 1 or after today', async () => {
    at('2027-01-06T20:00:00Z');
    expect((await post('new', '2027-01-06', { ...walk([9000, 9000, 9000, 9000, 9000, 9000, 9000, 9000]), '2026-12-31': 9000 })).me).toMatchObject({ days: 3, steps: 27000 });
  });

  it('before January 1 nothing is stored; a date that is not today is refused', async () => {
    at('2026-12-30T20:00:00Z');
    expect(await post('ann', '2026-12-30', { '2026-12-30': 9000 })).toEqual({ status: 200, me: null });
    expect((await post('ann', '2027-01-20', walk([9000]))).status).toBe(400);
    expect((await post('ann', 'nope', {})).status).toBe(400);
    expect((await post('ann', '2026-12-30', null)).status).toBe(400);
    expect((db.prepare('SELECT COUNT(*) AS n FROM step_streaks').get() as { n: number }).n).toBe(0);
  });

  it('the board: most days first, then most steps; skulls keep their place; test accounts never show; your rank matches', async () => {
    at('2027-01-04T20:00:00Z');
    await post('ann', '2027-01-04', walk([9000, 9000, 9000, 100]));
    await post('bo', '2027-01-04', walk([9000, 9000, 9000, 9000]));
    await post('cy', '2027-01-04', walk([20000, 20000, 20000, 200]));
    await post('sim', '2027-01-04', walk([90000, 90000, 90000, 90000]));
    at('2027-01-05T20:00:00Z');
    await post('ann', '2027-01-05', walk([9000], 4));        // January 4 stayed at 100: a missed day
    await post('cy', '2027-01-05', walk([9000, 100], 3));
    const b = await board('ann');
    expect(b.rows.map((r) => [r.rank, r.alias, r.days, r.alive])).toEqual([[1, 'CY', 4, true], [2, 'BO', 4, true], [3, 'ANN', 3, false]]);
    expect(b.me).toEqual({ rank: 3, days: 3, steps: 27000, current: 1, alive: false });
  });

  it('three quiet days are fine, a fourth shows the skull, and opening the app again brings the streak back', async () => {
    at('2027-01-04T20:00:00Z');
    await post('bo', '2027-01-04', walk([9000, 9000, 9000, 9000]));
    at('2027-01-07T20:00:00Z');
    expect((await board('bo')).rows[0].alive).toBe(true);
    at('2027-01-08T20:00:00Z');
    expect((await board('bo')).rows[0].alive).toBe(false);
    await post('bo', '2027-01-08', walk([9000, 9000, 9000, 9000], 4));
    expect((await board('bo')).me).toMatchObject({ days: 8, alive: true });
  });

  it('no day counts for more than the Steps board would allow, and bad numbers are ignored', async () => {
    at('2027-01-03T20:00:00Z');
    const r = await post('ann', '2027-01-03', { '2027-01-01': 9e9, '2027-01-02': 'x', '2027-01-03': -5 });
    expect(r.me).toMatchObject({ days: 1, steps: 100000, current: 0, alive: false });
  });
});
