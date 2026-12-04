/**
 * hall-of-fame.itest.test.ts — W1443: the Steps Hall of Fame is one row per hunter, run as REAL SQL on an
 * in-memory SQLite database behind a small D1-shaped adapter (the same one fame-posts.itest.test.ts uses).
 *
 * Owner 2026-12-03, on one hunter holding #2 and #3: "Thoughts on maxxing out the hall of fame so that no one
 * can just fill out the hall of fame?" → "yes, do the hall of fame change".
 */
import { describe, expect, it, beforeEach } from 'vitest';
import Database from 'better-sqlite3';
import type { Env } from '../env';
import { handleLeaderboardHallOfFame } from './hall-of-fame';

let db: Database.Database;
function env(): Env {
  const prep = (sql: string) => {
    let args: unknown[] = [];
    const params = () => (/\?\d/.test(sql) ? [Object.fromEntries(args.map((v, i) => [String(i + 1), v]))] : args);
    const api = {
      bind: (...a: unknown[]) => { args = a; return api; },
      first: async () => (db.prepare(sql).get(...(params() as never[])) as unknown) ?? null,
      all: async () => ({ results: db.prepare(sql).all(...(params() as never[])), success: true, meta: {} }),
      run: async () => { const r = db.prepare(sql).run(...(params() as never[])); return { success: true, meta: { changes: r.changes } }; },
    };
    return api;
  };
  return { DB: { prepare: prep }, RL_LEADERBOARD_HOF: { limit: async () => ({ success: true }) } } as unknown as Env;
}

beforeEach(() => {
  db = new Database(':memory:');
  db.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY, alias TEXT, apple_sub TEXT NOT NULL DEFAULT 'real');
    CREATE TABLE app_open_counts (user_id TEXT NOT NULL, day_pt TEXT NOT NULL, opens INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, day_pt));
    CREATE TABLE weekly_step_records (user_id TEXT NOT NULL, week_start TEXT NOT NULL, steps INTEGER NOT NULL);
    CREATE TABLE leaderboard_snapshots (user_id TEXT NOT NULL, metric TEXT NOT NULL, current_value INTEGER NOT NULL, week_start TEXT);
    CREATE TABLE public_profile_summary (user_id TEXT PRIMARY KEY, avatar_id TEXT, card_bg TEXT, card_ink TEXT,
      rank_tier TEXT, prestige_level INTEGER, founder_seq INTEGER);
  `);
  // ren and james each have several big weeks (the board used to show them again and again)
  [['ren', 'ricin'], ['anthony', 'Anthony'], ['enzo', 'Enzo'], ['james', 'James'], ['sam', 'Sam']]
    .forEach(([id, alias]) => db.prepare('INSERT INTO users (id, alias) VALUES (?, ?)').run(id, alias));
  ([
    ['ren', '2026-05-10', 125563], ['anthony', '2026-06-11', 123093], ['enzo', '2026-07-12', 120313],
    ['james', '2026-08-13', 113647], ['james', '2026-05-14', 101560], ['ren', '2026-06-15', 101259],
    ['james', '2026-07-16', 99303], ['ren', '2026-08-17', 99094], ['sam', '2026-05-18', 97965],
  ] as Array<[string, string, number]>).forEach(([u, w, s]) =>
    db.prepare('INSERT INTO weekly_step_records (user_id, week_start, steps) VALUES (?, ?, ?)').run(u, w, s));
});

type Body = { records: Array<{ rank: number; alias: string; steps: number; week_start: string }>; me_best: { rank: number; steps: number; week_start: string } | null };
async function hall(userId: string, qs = '?metric=step_total'): Promise<Body> {
  const res = await handleLeaderboardHallOfFame(new Request('https://x/v1/leaderboard/hall-of-fame' + qs), env(), { userId } as never);
  expect(res.status).toBe(200);
  return (await res.json()) as Body;
}

describe('W1443 — one row per hunter in the Steps Hall of Fame', () => {
  it('each hunter appears once, at their best week, ranked 1..N', async () => {
    const b = await hall('sam');
    expect(b.records.map((r) => [r.rank, r.alias, r.steps])).toEqual([
      [1, 'ricin', 125563], [2, 'Anthony', 123093], [3, 'Enzo', 120313], [4, 'James', 113647], [5, 'Sam', 97965],
    ]);
  });

  it('your best is your own best week, ranked among hunters (not weeks)', async () => {
    const b = await hall('sam');
    expect(b.me_best).toEqual({ rank: 5, steps: 97965, week_start: '2026-05-18', week_end: '2026-05-24' });   // was #9 counting weeks
  });

  it('a new personal record replaces the hunter\'s row and moves them up; it never adds a row', async () => {
    db.prepare("INSERT INTO weekly_step_records (user_id, week_start, steps) VALUES ('james', '2026-09-06', 124000)").run();
    const b = await hall('james');
    expect(b.records.map((r) => [r.alias, r.steps])).toEqual([
      ['ricin', 125563], ['James', 124000], ['Anthony', 123093], ['Enzo', 120313], ['Sam', 97965],
    ]);
    expect(b.me_best?.rank).toBe(2);
  });

  it('a week that is not official (one day in the app) does not count; the hunter keeps their best official week', async () => {
    db.prepare("INSERT INTO weekly_step_records (user_id, week_start, steps) VALUES ('enzo', '2026-11-15', 150000)").run();
    db.prepare("INSERT INTO app_open_counts (user_id, day_pt, opens) VALUES ('enzo', '2026-11-16', 1)").run();
    let b = await hall('enzo');
    expect(b.records.find((r) => r.alias === 'Enzo')).toMatchObject({ rank: 3, steps: 120313 });
    db.prepare("INSERT INTO app_open_counts (user_id, day_pt, opens) VALUES ('enzo', '2026-11-17', 1)").run();
    b = await hall('enzo');
    expect(b.records[0]).toMatchObject({ rank: 1, alias: 'Enzo', steps: 150000 });
    expect(b.records.filter((r) => r.alias === 'Enzo')).toHaveLength(1);
  });

  it('the limit counts hunters', async () => {
    const b = await hall('sam', '?metric=step_total&limit=3');
    expect(b.records.map((r) => r.alias)).toEqual(['ricin', 'Anthony', 'Enzo']);
  });
});
