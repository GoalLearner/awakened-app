/** W1632/W1635 — the 8K Streak board, run as real SQL (the migration files themselves) on an in-memory SQLite database. */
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
  return { DB: { prepare: prep, batch: async (l: Array<{ run: () => Promise<unknown> }>) => { db.exec('BEGIN'); try { for (const q of l) await q.run(); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } return []; } }, RL_LEADERBOARD_HOF: { limit: async () => ({ success: true }) } } as unknown as Env;
}
const at = (iso: string) => vi.setSystemTime(new Date(iso));
const key = (i: number) => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10);
const walk = (steps: number[], from = 0) => Object.fromEntries(steps.map((s, i) => [key(from + i), s]));
type Me = { rank: number | null; days: number; steps: number; current: number; currentSteps: number; end: string | null; alive: boolean } | null;
/** `extra.saved`: the days the phone saved in time. Left out = every day in `days` was. `null` = build 825, which does not say. */
async function post(userId: string, today: string, days: unknown, extra: { saved?: string[] | null; first?: string; tz?: number } = {}): Promise<{ status: number; me: Me }> {
  const saved = extra.saved === undefined ? Object.keys((days as object) || {}) : extra.saved;
  const res = await handleStreak8kPost(new Request('https://x/', { method: 'POST', body: JSON.stringify({ today, days, first: extra.first, tz: extra.tz, ...(saved ? { saved } : {}) }) }), env(), { userId } as never);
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
  db.exec(readFileSync(new URL('../../migrations/0093_step_streak_runs.sql', import.meta.url), 'utf8'));
  const add = (id: string, joined: string, sub = 'real') => db.prepare('INSERT INTO users VALUES (?, ?, ?, ?)').run(id, id.toUpperCase(), sub, Date.parse(joined));
  add('ann', '2026-05-01T20:00:00Z'); add('bo', '2026-05-01T20:00:00Z'); add('cy', '2026-05-01T20:00:00Z');
  add('new', '2027-01-04T20:00:00Z'); add('sim', '2026-05-01T20:00:00Z', 'sim_test_a');
});
afterEach(() => { vi.useRealTimers(); });

const n = (days: number, steps = 9000) => Array.from({ length: days }, () => steps);

describe('W1635 — the 8K Streak', () => {
  it('counts the run; today counts once it reaches 8,000 and never ends a run before it is over', async () => {
    at('2027-01-05T20:00:00Z');
    expect((await post('ann', '2027-01-05', walk([8000, 9000, 12000, 8001, 300]))).me).toMatchObject({ rank: 1, days: 4, steps: 37001, current: 4, end: '2027-01-04', alive: true });
    expect((await post('ann', '2027-01-05', walk([8000, 9000, 12000, 8001, 8000]))).me).toMatchObject({ current: 5, currentSteps: 45001, end: '2027-01-05', alive: true });
  });

  it('every streak has its own row: the ended one stays crossed out, the next one climbs under it, then over it', async () => {
    at('2027-01-20T20:00:00Z');
    expect((await post('ann', '2027-01-20', walk([...n(12), 200, ...n(7, 8100)]))).me).toMatchObject({ rank: 2, days: 12, current: 7, currentSteps: 56700 });
    expect((await board('ann')).rows.map((r) => [r.rank, r.alias, r.days, r.alive])).toEqual([[1, 'ANN', 12, false], [2, 'ANN', 7, true]]);
    at('2027-01-26T20:00:00Z');
    await post('ann', '2027-01-26', walk(n(6, 8100), 20));
    expect((await board('ann')).rows.map((r) => [r.rank, r.days, r.alive])).toEqual([[1, 13, true], [2, 12, false]]);   // the old one stays crossed out
    at('2027-01-28T20:00:00Z');
    await post('ann', '2027-01-28', walk([100, 9000], 26));
    expect((await board('ann')).rows.map((r) => [r.days, r.alive])).toEqual([[13, false], [12, false], [1, true]]);
  });

  it('an ended streak needs 7 days to stay; a live one shows from day 1; nobody is on the board with 0', async () => {
    at('2027-01-16T20:00:00Z');
    await post('ann', '2027-01-16', walk([...n(6), 0, ...n(7), 0, 300]));
    await post('bo', '2027-01-16', walk([500], 15));
    await post('cy', '2027-01-16', walk([8000], 15));
    const b = await board('bo');
    expect(b.rows.map((r) => [r.alias, r.days, r.alive])).toEqual([['ANN', 7, false], ['CY', 1, true]]);
    expect(b.me).toMatchObject({ rank: null, current: 0, days: 0 });
  });

  it('the one-day cushion: yesterday still counts if the app is opened today; a whole day without the app ends it', async () => {
    at('2027-01-15T20:00:00Z');
    await post('ann', '2027-01-15', walk([9000], 14));
    at('2027-01-17T07:59:00Z');   // the last minute of the 16th in San Diego: walked, not opened. Nothing is crossed out before it is lost
    expect((await board('ann')).rows.map((r) => [r.days, r.alive])).toEqual([[1, true]]);
    at('2027-01-17T08:10:00Z');   // ten minutes after midnight
    expect((await board('ann')).rows.map((r) => [r.days, r.alive])).toEqual([[1, true]]);
    expect((await post('ann', '2027-01-17', walk([9000, 15000, 200], 14), { saved: ['2027-01-15'] })).me).toMatchObject({ current: 2, end: '2027-01-16', alive: true });
    at('2027-01-17T20:00:00Z');
    await post('ann', '2027-01-17', walk([9000, 15000, 9000], 14), { saved: ['2027-01-15', '2027-01-17'] });
    at('2027-01-20T20:00:00Z');   // walked on the 18th and 19th, no app at all on the 19th: the 18th is lost, the 19th is yesterday
    expect((await post('ann', '2027-01-20', walk([9000, 15000, 9000, 9500, 9600, 9700], 14), { saved: ['2027-01-15', '2027-01-17', '2027-01-20'] })).me).toMatchObject({ days: 3, current: 2, end: '2027-01-20' });
    // a day opened at 5,000 and finished later counts the next day; yesterday really under 8,000 ends it
    at('2027-01-21T20:00:00Z');
    await post('ann', '2027-01-21', walk([5000], 20));
    at('2027-01-22T20:00:00Z');
    expect((await post('ann', '2027-01-22', walk([11000, 100], 20), { saved: [] })).me).toMatchObject({ current: 3, end: '2027-01-21' });
    at('2027-01-23T20:00:00Z');
    expect((await post('ann', '2027-01-23', walk([7999, 100], 21), { saved: [] })).me).toMatchObject({ current: 0 });
    expect(JSON.parse((db.prepare('SELECT days_json AS d FROM step_streaks').get() as { d: string }).d).slice(14)).toEqual([9000, 15000, 9000, 0, 9600, 9700, 11000, 7999, 100]);
  });

  it('a day saved on the phone while our server was down still counts when it arrives', async () => {
    at('2027-01-12T20:00:00Z');
    await post('ann', '2027-01-12', walk([9000], 11));
    at('2027-01-15T20:00:00Z');
    expect((await board('ann')).rows).toEqual([]);   // one day, not heard from: gone for now
    expect((await post('ann', '2027-01-15', walk(n(4), 11), { saved: ['2027-01-13', '2027-01-14', '2027-01-15'] })).me).toMatchObject({ current: 4, alive: true });
  });

  it('through January 10 the first open counts the days before it; after that, and from build 825, only that day and the one before', async () => {
    at('2027-01-10T20:00:00Z');
    expect((await post('ann', '2027-01-10', walk(n(10)), { saved: [], first: '2027-01-10' })).me).toMatchObject({ current: 10 });
    at('2027-01-11T20:00:00Z');
    expect((await post('bo', '2027-01-11', walk(n(11)), { saved: [], first: '2027-01-11' })).me).toMatchObject({ current: 2 });
    expect((await post('cy', '2027-01-11', walk(n(11)), { saved: null })).me).toMatchObject({ current: 2 });
    // a first open by the 10th does not cover the days after it
    at('2027-01-13T20:00:00Z');
    expect((await post('ann', '2027-01-13', walk(n(13)), { saved: ['2027-01-13'], first: '2027-01-13' })).me).toMatchObject({ days: 10, current: 2, alive: false });
  });

  it('through January 10 a day finished after the last open still counts, however late; from January 11 only by the next day', async () => {
    // opened at 5,129 on the 1st, walked on to 9,172, next opened ten minutes after midnight
    at('2027-01-01T09:00:00Z');
    expect((await post('ann', '2027-01-01', walk([5129]), { saved: [], first: '2027-01-01', tz: 660 })).me).toMatchObject({ current: 0, rank: null });
    at('2027-01-02T06:27:00Z');
    expect((await post('ann', '2027-01-02', walk([9172, 4578]), { saved: [], first: '2027-01-01', tz: 660 })).me).toMatchObject({ rank: 1, current: 1, currentSteps: 9172, end: '2027-01-01', alive: true });
    expect((await board('ann')).rows.map((r) => [r.alias, r.days, r.steps, r.alive])).toEqual([['ANN', 1, 9172, true]]);
    // a day really under 8,000 still ends it
    at('2027-01-03T06:27:00Z');
    expect((await post('ann', '2027-01-03', walk([9172, 7999, 100]), { saved: [], tz: 660 })).me).toMatchObject({ current: 0, days: 1 });
    // the 10th is the last day that is forgiven, even when the phone says so on the 11th; the 11th itself is not
    at('2027-01-10T20:00:00Z');
    await post('bo', '2027-01-10', walk([9000, 300], 8), { saved: ['2027-01-09'], first: '2027-01-09' });
    at('2027-01-11T20:00:00Z');
    expect((await post('bo', '2027-01-11', walk([9000, 9100, 200], 8), { saved: ['2027-01-09'] })).me).toMatchObject({ current: 2, end: '2027-01-10' });
    at('2027-01-13T20:00:00Z');
    expect((await post('bo', '2027-01-13', walk([9000, 9100, 9000, 9000, 200], 8), { saved: ['2027-01-09'] })).me).toMatchObject({ current: 1, end: '2027-01-12', days: 2 });
  });

  it('a new phone that knows fewer days, or lower numbers, never shortens a streak', async () => {
    at('2027-01-05T20:00:00Z');
    await post('ann', '2027-01-05', walk(n(5)));
    expect((await post('ann', '2027-01-05', { '2027-01-05': 120 })).me).toMatchObject({ days: 5, steps: 45000, current: 5, alive: true });
  });

  it('days before the hunter joined do not count; neither do days before January 1 or after today', async () => {
    at('2027-01-06T20:00:00Z');
    expect((await post('new', '2027-01-06', { ...walk(n(8)), '2026-12-31': 9000 })).me).toMatchObject({ days: 3, steps: 27000 });
  });

  it('before January 1 nothing is stored; a date that is not today is refused', async () => {
    at('2026-12-30T20:00:00Z');
    expect(await post('ann', '2026-12-30', { '2026-12-30': 9000 })).toEqual({ status: 200, me: null });
    expect((await post('ann', '2027-01-20', walk([9000]))).status).toBe(400);
    expect((await post('ann', 'nope', {})).status).toBe(400);
    expect((await post('ann', '2026-12-30', null)).status).toBe(400);
    expect((db.prepare('SELECT COUNT(*) AS n FROM step_streaks').get() as { n: number }).n).toBe(0);
  });

  it('most days first, then most steps; test accounts never show; your rank matches your row', async () => {
    at('2027-01-04T20:00:00Z');
    await post('ann', '2027-01-04', walk(n(4, 8500)));
    await post('bo', '2027-01-04', walk(n(4)));
    await post('cy', '2027-01-04', walk([...n(3, 20000), 200]));
    await post('sim', '2027-01-04', walk(n(4, 90000)));
    const b = await board('cy');
    expect(b.rows.map((r) => [r.rank, r.alias, r.days, r.alive])).toEqual([[1, 'BO', 4, true], [2, 'ANN', 4, true], [3, 'CY', 3, true]]);
    expect(b.me).toMatchObject({ rank: 3, current: 3 });
  });

  it("the skull falls at the hunter's own midnight, once the day after can no longer be saved", async () => {
    at('2027-01-08T20:00:00Z');                                                   // 5 AM on the 9th in Tokyo
    await post('ann', '2027-01-09', walk(n(9)), { tz: 540 });                     // last day: the 9th; the 10th can be saved through the 11th
    at('2027-01-10T20:00:00Z');
    await post('bo', '2027-01-10', walk(n(9)), { tz: -480 });                     // San Diego: the 11th ends at 8:00 UTC on the 12th
    const row = async (a: string) => (await board('ann')).rows.find((r) => r.alias === a)!;
    at('2027-01-11T14:59:00Z'); expect((await row('ANN')).alive).toBe(true);
    at('2027-01-11T15:01:00Z'); expect(await row('ANN')).toMatchObject({ days: 9, alive: false });
    expect((await board('ann')).me).toMatchObject({ current: 0, rank: null, days: 9 });
    at('2027-01-12T07:59:00Z'); expect((await row('BO')).alive).toBe(true);
    at('2027-01-12T08:01:00Z'); expect((await row('BO')).alive).toBe(false);
  });

  it('there is no last day: a streak runs on through New Year 2028', async () => {
    at('2027-12-31T20:00:00Z');
    await post('ann', '2027-12-31', walk(n(365)));
    at('2028-01-02T20:00:00Z');
    expect((await post('ann', '2028-01-02', walk(n(2), 365))).me).toMatchObject({ rank: 1, days: 367, current: 367, end: '2028-01-02', alive: true });
    db.prepare('DELETE FROM users WHERE id = ?').run('ann');
    expect((await board('bo')).rows).toEqual([]);   // a deleted account leaves the board
  });

  it('no day counts for more than the Steps board would allow, and bad numbers are ignored', async () => {
    at('2027-01-03T20:00:00Z');
    expect((await post('ann', '2027-01-03', { '2027-01-01': 9e9, '2027-01-02': 'x', '2027-01-03': -5 })).me).toMatchObject({ days: 1, steps: 100000, current: 0, alive: false });
  });
});
