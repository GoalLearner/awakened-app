/** W1692 (owner 2026-12-29: "add that everyone's activity ONLY to me") — GET /v1/friends/activity?scope=all, on real SQL. */
import { beforeEach, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import type { Env } from '../env';
import { handleFriendsActivityGet } from './public-achievement-events';

let db: Database.Database;
const NOW = 1_800_000_000_000, DAY = 86_400_000;
const env = (allow = true) => ({
  RL_PUBLIC_EVENTS_READ: { limit: async () => ({ success: allow }) },
  DB: { prepare: (sql: string) => { let a: unknown[] = []; const api: any = {
    bind: (...x: unknown[]) => { a = x; return api; },
    first: async () => db.prepare(sql).get(...(a as never[])) ?? null, all: async () => ({ results: db.prepare(sql).all(...(a as never[])) }) }; return api; } },
}) as unknown as Env;
const ask = async (userId: string, q = `scope=all&from=${NOW - 2 * DAY}&to=${NOW}`, e = env()) => {
  const r = await handleFriendsActivityGet(new Request('https://x/v1/friends/activity?' + q), e, { userId, alias: userId });
  return { status: r.status, ...(await r.json() as any) };
};
const ev = (id: string, uid: string, at: number, type = 'boss_kill') => db.prepare('INSERT INTO public_achievement_events VALUES (?,?,?,?,?,?,?,?,?)').run(id, uid, type, 'k', 'defeated The Steel Wolf', 1, 'E', at, 'c' + id);

beforeEach(() => {
  db = new Database(':memory:');
  db.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, alias TEXT, apple_sub TEXT, created_at INTEGER);
    CREATE TABLE board_moderators (user_id TEXT PRIMARY KEY, role TEXT);
    CREATE TABLE public_profile_summary (user_id TEXT PRIMARY KEY, rank_label TEXT);
    CREATE TABLE leaderboard_snapshots (user_id TEXT, metric TEXT, best_value INTEGER);
    CREATE TABLE public_achievement_events (id TEXT, user_id TEXT, event_type TEXT, event_key TEXT, event_label TEXT, event_value INTEGER, rarity TEXT, server_created_at INTEGER, client_event_id TEXT);
    INSERT INTO users VALUES ('own', 'Richie', 'a', 100), ('mod', 'Mod', 'b', 200), ('st', 'Stranger', 'c', 300), ('sim', 'Sim', 'sim_test_1', 400);
    INSERT INTO board_moderators VALUES ('own', 'owner'), ('mod', 'mod');`);
  ev('1', 'st', NOW - 1000); ev('2', 'own', NOW - 2000); ev('3', 'sim', NOW - 3000); ev('4', 'st', NOW - 5 * DAY);
});

describe('W1692 the Everyone feed', () => {
  it('the owner sees every hunter, newest first, no ids, no test accounts, and hears of older days', async () => {
    const r = await ask('own');
    expect(r).toMatchObject({ status: 200, ok: true, more: true });
    expect(r.events.map((e: any) => e.alias)).toEqual(['Stranger', 'Richie']);
    expect(r.joined).toMatchObject({ richie: 100, stranger: 300 }); expect(r.joined.mod).toBeUndefined();   // W1693 — only who is in the window
    for (const e of r.events) { expect(e.user_id).toBeUndefined(); expect(e.stranger).toBeUndefined(); }
  });
  it('nobody else: a moderator, a hunter, a made-up id', async () => {
    for (const u of ['mod', 'st', 'nobody']) { const r = await ask(u); expect(r.status).toBe(403); expect(r.events).toBeUndefined(); expect(r.joined).toBeUndefined(); }
  });
  it('an older window, and its end', async () => {
    const r = await ask('own', `scope=all&from=${NOW - 6 * DAY}&to=${NOW - 4 * DAY}`);
    expect(r.events.length).toBe(1); expect(r.more).toBe(false);
  });
  it('a bad or too wide window is refused; the rate limit holds', async () => {
    for (const q of ['scope=all', `scope=all&from=5&to=5`, `scope=all&from=${NOW - 9 * DAY}&to=${NOW}`, 'scope=all&from=x&to=y']) expect((await ask('own', q)).status).toBe(400);
    expect((await ask('own', undefined, env(false))).status).toBe(429);
  });
});
