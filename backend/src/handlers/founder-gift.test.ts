/** W1694 (owner 2026-12-29: friends he knows become Founders for life) — POST /v1/founders/gift and /remove, on real SQL. */
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import Database from 'better-sqlite3';
import type { Env } from '../env';
import { handleFounderGift } from './founder-gift';
import { readEntitlements } from './iap-entitlements';
import { MEMBERS_START_MS, memberIds, membershipLive } from '../lib/membership';
import { maybeGrantFounderMark } from '../lib/founder-mark';

let db: Database.Database;
const env = (allow = true) => ({
  RL_BOARD_WRITE: { limit: async () => ({ success: allow }) },
  DB: { prepare: (sql: string) => {
    let a: unknown[] = [];
    const numbered = /\?1/.test(sql), q = sql.replace(/\?1/g, '?');   // a numbered placeholder is the same value again
    const v = () => (numbered ? Array(q.split('?').length - 1).fill(a[0]) : a) as never[];
    const api: any = { bind: (...x: unknown[]) => { a = x; return api; }, first: async () => db.prepare(q).get(...v()) ?? null,
      all: async () => ({ results: db.prepare(q).all(...v()) }), run: async () => { const r = db.prepare(q).run(...v()); return { meta: { changes: r.changes } }; } };
    return api;
  } },
}) as unknown as Env;
const call = async (who: string, alias: unknown, remove = false, e = env()) => {
  const r = await handleFounderGift(new Request('https://x/v1/founders/gift', { method: 'POST', body: JSON.stringify({ alias }) }), e, { userId: who, alias: who } as never, remove);
  return { status: r.status, ...((await r.json()) as any) };
};
const marks = () => db.prepare('SELECT user_id, seq FROM founder_marks ORDER BY seq').all();
const earned = (n: number) => { for (let i = 1; i <= n; i++) db.prepare('INSERT INTO founder_marks (user_id, seq) VALUES (?, ?)').run('e' + i, i); };

beforeEach(() => {
  db = new Database(':memory:');
  db.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, alias TEXT, created_at INTEGER);
    CREATE TABLE board_moderators (user_id TEXT PRIMARY KEY, role TEXT);
    CREATE TABLE founder_marks (user_id TEXT NOT NULL PRIMARY KEY, seq INTEGER NOT NULL UNIQUE, granted_at TEXT DEFAULT (datetime('now')));
    CREATE TABLE public_profile_summary (user_id TEXT PRIMARY KEY, founder_seq INTEGER, bosses_slain_total INTEGER);
    CREATE TABLE premium_subscriptions (user_id TEXT, product_id TEXT, expires_at_ms INTEGER);
    CREATE TABLE skin_entitlements (user_id TEXT, skin_id TEXT, product_id TEXT, acquired_at TEXT);
    CREATE TABLE app_opens (user_id TEXT, date_utc TEXT);
    INSERT INTO users VALUES ('own', 'Richie', 1), ('mod', 'Mod', 1), ('fr', 'Close Friend', 1), ('fr2', 'Second', 1), ('t1', 'Twin', 1), ('t2', 'T win', 1);
    INSERT INTO board_moderators VALUES ('own', 'owner'), ('mod', 'mod');
    INSERT INTO public_profile_summary VALUES ('fr', NULL, 0), ('fr2', NULL, 0);`);
});

describe('W1694 — a Founder for life, as the owner’s gift', () => {
  it('the friend is a member for life at once, and the mark is on their card', async () => {
    expect(await call('own', 'close friend')).toMatchObject({ status: 200, ok: true, alias: 'Close Friend', founder_seq: 1001 });
    expect(await call('own', 'Second')).toMatchObject({ founder_seq: 1002 });
    expect(await readEntitlements(env(), 'fr')).toMatchObject({ member: true, founder_seq: 1001, premium: false });
    expect((await memberIds(env())).has('fr')).toBe(true);
    expect(db.prepare("SELECT founder_seq AS s FROM public_profile_summary WHERE user_id = 'fr'").get()).toEqual({ s: 1001 });
  });
  it('twice gives one mark; a hunter who earned theirs keeps their own number', async () => {
    await call('own', 'Close Friend');
    expect(await call('own', 'Close Friend')).toMatchObject({ founder_seq: 1001 });
    db.prepare("INSERT INTO founder_marks (user_id, seq) VALUES ('fr2', 7)").run();
    expect(await call('own', 'Second')).toMatchObject({ founder_seq: 7 });
    expect(marks()).toEqual([{ user_id: 'fr2', seq: 7 }, { user_id: 'fr', seq: 1001 }]);
  });
  it('gifts take none of the 50 spots and do not start membership early', async () => {
    vi.useFakeTimers({ now: MEMBERS_START_MS - 86_400_000, toFake: ['Date'] });   // the spots close when membership starts
    onTestFinished(() => { vi.useRealTimers(); });
    earned(49);
    await call('own', 'Close Friend'); await call('own', 'Second');
    const before = MEMBERS_START_MS - 1e9;
    expect(await membershipLive(env(), before, true)).toBe(false);
    db.exec("INSERT INTO users VALUES ('new', 'New', 1); INSERT INTO public_profile_summary VALUES ('new', NULL, 60);");
    for (let i = 1; i <= 7; i++) db.prepare("INSERT INTO app_opens VALUES ('new', ?)").run('2026-12-0' + i);
    expect(await maybeGrantFounderMark(env(), 'new')).toBe(50);   // the 50th spot was still free, and its number is 50, not 1003
    expect(await membershipLive(env(), before, true)).toBe(true);
  });
  it('taking it back ends it; an earned mark can not be taken', async () => {
    await call('own', 'Close Friend');
    db.prepare("INSERT INTO founder_marks (user_id, seq) VALUES ('fr2', 7)").run();
    db.prepare("UPDATE public_profile_summary SET founder_seq = 7 WHERE user_id = 'fr2'").run();
    expect(await call('own', 'Close Friend', true)).toMatchObject({ status: 200, removed: true });
    expect(await call('own', 'Second', true)).toMatchObject({ status: 200, removed: false });
    expect(marks()).toEqual([{ user_id: 'fr2', seq: 7 }]);
    expect(db.prepare('SELECT user_id AS u, founder_seq AS s FROM public_profile_summary ORDER BY u').all()).toEqual([{ u: 'fr', s: null }, { u: 'fr2', s: 7 }]);
  });
  it('only the owner: a moderator, the friend and a made-up id get nothing, either way', async () => {
    for (const who of ['mod', 'fr', 'nobody']) for (const remove of [false, true]) expect(await call(who, 'Close Friend', remove)).toMatchObject({ status: 403, error: 'NOT_OWNER' });
    expect(marks()).toEqual([]);
  });
  it('no name, an unknown name and a name two hunters share give nothing; the rate limit holds', async () => {
    expect((await call('own', '')).status).toBe(400);
    expect((await call('own', 5)).status).toBe(400);
    expect((await call('own', 'Ghost')).status).toBe(404);
    expect((await call('own', 'twin')).error).toBe('TWO_HUNTERS');
    expect((await call('own', 'Second', false, env(false))).status).toBe(429);
    expect(marks()).toEqual([]);
  });
});
