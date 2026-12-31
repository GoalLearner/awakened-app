/**
 * coop-tower.test.ts — W1434: the Co-op Tower's routes and its CoopRoom, on REAL SQL (an in-memory SQLite database built
 * from migration 0087 + the tables the gates read) and the REAL room class (a fake Durable Object state: storage + alarm,
 * no sockets). The gates: an accepted friend, no block either way, Gate 1 the only gate, one open invite per host, only the
 * invitee joins; the round: a stale round, an illegal move, a bad target, a lock is final, the partner sees a pick only
 * as "picked" until it is locked; the AI at the deadline and for an away hunter; both gone -> abandoned; rewards once.
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Database from 'better-sqlite3';
const mem = vi.hoisted(() => ({ live: false }));   // the Gate's own rules first; W1699 turns membership on
vi.mock('../lib/membership', async (orig) => ({ ...(await orig<typeof import('../lib/membership')>()), membershipLive: async () => mem.live }));
import type { Env } from '../env';
import type { SessionPayload } from '../session-jwt';
import {
  handleCoopTowerInvite, handleCoopTowerJoin, handleCoopTowerState, handleCoopTowerPick, handleCoopTowerLock,
  handleCoopTowerLeave, handleCoopTowerInvites, handleCoopTowerMe, handleCoopTowerBoard, coopCombatant,
  handleCoopTowerGuest, handleCoopTowerPrefs, gatePairMin, ONLINE_MS, RECENT_DAYS,
} from '../handlers/coop-tower';
import { CoopRoom, type CoopRoomState } from './coop-room';
import { persistWin, coopTowerReward, rollGateLoot, coopGateOwned, GATE_LOOT } from './coop-tower-db';
import { coopStart, coopAutoMove, coopResolveRound, coopSanitize, coopPower } from './coop-core.js';

let db: Database.Database;
const ok = { limit: async () => ({ success: true }) };
type Box = { room: CoopRoom; store: Map<string, unknown>; alarm: number | null };
let rooms: Map<string, Box>;
let E: Env;

function d1() {
  const prep = (sql: string) => {
    let args: unknown[] = [];
    const api: any = {
      sql, get args() { return args; },
      bind: (...a: unknown[]) => { args = a; return api; },
      first: async () => (db.prepare(sql).get(...(args as never[])) as unknown) ?? null,
      all: async () => ({ results: db.prepare(sql).all(...(args as never[])), success: true, meta: {} }),
      run: async () => { const r = db.prepare(sql).run(...(args as never[])); return { success: true, meta: { changes: r.changes } }; },
    };
    return api;
  };
  // D1's batch is one transaction: all or nothing
  const batch = async (stmts: any[]) => db.transaction(() => stmts.map((s) => {
    const r = db.prepare(s.sql).run(...(s.args as never[]));
    return { success: true, meta: { changes: r.changes } };
  }))();
  return { prepare: prep, batch };
}
function fakeState(box: Box) {
  return {
    storage: {
      get: async (k: string) => (box.store.has(k) ? structuredClone(box.store.get(k)) : undefined),
      put: async (k: string, v: unknown) => { box.store.set(k, structuredClone(v)); },
      setAlarm: async (t: number) => { box.alarm = t; },
      deleteAlarm: async () => { box.alarm = null; },
      getAlarm: async () => box.alarm,
    },
    acceptWebSocket: () => {}, getWebSockets: () => [], getTags: () => [],
  } as unknown as DurableObjectState;
}
function makeEnv(): Env {
  rooms = new Map();
  const env: any = {
    DB: d1(), RL_PVP_WRITE: ok, RL_PVP_ACTION: ok, RL_HALL_READ: ok, COOP_TURN_MS: '10000',
    COOP: {
      idFromName: (n: string) => n,
      get: (id: string) => ({
        fetch: (req: Request) => {
          let box = rooms.get(id);
          if (!box) { box = { store: new Map(), alarm: null } as unknown as Box; box.room = new CoopRoom(fakeState(box), env); rooms.set(id, box); }
          return box.room.fetch(req);
        },
      }),
    },
  };
  return env as Env;
}
const S = (userId: string, alias: string): SessionPayload => ({ userId, alias });
const host = S('ric', 'Richie'), guest = S('jul', 'Julius'), other = S('ren', 'RenDIESEL'), stranger = S('zed', 'Zed');
// Maxed hunters with every shadow (Gate 1 is a fixed boss; W1446 halved it, so they win it nearly every time)
const BUILD = { name: 'Hunter', weaponId: 'nightfall_blade', weaponName: 'Nightfall', exeMax: true, shadows: 29, shadowPct: 54.3, stats: { STR: 122, VIT: 168, INT: 75, FOCUS: 143, WILL: 129, WLT: 20 } };
const BUILD2 = { name: 'Ally', weaponId: 'duskforge_greatblade', weaponName: 'Duskforge', exeMax: true, shadows: 29, shadowPct: 54.3, stats: { STR: 117, VIT: 167, INT: 72, FOCUS: 140, WILL: 126, WLT: 20 } };
const post = (path: string, body: unknown) => new Request('https://api.test' + path, { method: 'POST', body: JSON.stringify(body) });
const get = (path: string) => new Request('https://api.test' + path);
const ctx = () => { const p: Promise<unknown>[] = []; return { waitUntil: (x: Promise<unknown>) => { p.push(x); }, passThroughOnException: () => {}, p } as unknown as ExecutionContext; };
const J = async (r: Response) => ({ status: r.status, ...(await r.json() as any) });

const invite = async (s: SessionPayload, friend: string, floor = 1, combatant: unknown = BUILD) => J(await handleCoopTowerInvite(post('/v1/coop-tower/invite', { friend, floor, combatant }), E, s, ctx()));
const join = async (s: SessionPayload, code: string, combatant: unknown = BUILD2) => J(await handleCoopTowerJoin(post('/v1/coop-tower/join', { code, combatant }), E, s));
const state = async (s: SessionPayload, code: string) => J(await handleCoopTowerState(get('/v1/coop-tower/state?code=' + code), E, s));
const pick = async (s: SessionPayload, code: string, round: number, moveId: string, target?: string) => J(await handleCoopTowerPick(post('/v1/coop-tower/pick', { code, round, moveId, target }), E, s));
const lock = async (s: SessionPayload, code: string, round: number) => J(await handleCoopTowerLock(post('/v1/coop-tower/lock', { code, round }), E, s));
const leave = async (s: SessionPayload, code: string) => J(await handleCoopTowerLeave(post('/v1/coop-tower/leave', { code }), E, s));
const roomOf = (code: string) => rooms.get(code)!;
const stored = (code: string) => roomOf(code).store.get('room') as CoopRoomState;
const count = (sql: string, ...a: unknown[]) => (db.prepare(sql).get(...(a as never[])) as { n: number }).n;

beforeEach(() => {
  db = new Database(':memory:');
  db.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, alias TEXT, apple_sub TEXT, token_version INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE friends (id TEXT PRIMARY KEY, requester_user_id TEXT, recipient_user_id TEXT, status TEXT);
    CREATE TABLE board_blocks (blocker_id TEXT, blocked_id TEXT, created_at INTEGER, PRIMARY KEY (blocker_id, blocked_id));`);
  db.exec(readFileSync(new URL('../../migrations/0087_coop_tower.sql', import.meta.url), 'utf8'));
  db.exec(readFileSync(new URL('../../migrations/0088_coop_gates_presence.sql', import.meta.url), 'utf8'));
  db.exec(readFileSync(new URL('../../migrations/0094_gate_invites_off.sql', import.meta.url), 'utf8'));
  db.exec('CREATE TABLE public_profile_summary (user_id TEXT PRIMARY KEY, rank_tier TEXT, power INTEGER, combatant_json TEXT)');
  db.exec('CREATE TABLE app_opens (user_id TEXT NOT NULL, date_utc TEXT NOT NULL, opened_at INTEGER, build TEXT, PRIMARY KEY (user_id, date_utc))');
  for (const s of [host, guest, other, stranger]) db.prepare('INSERT INTO users (id, alias) VALUES (?, ?)').run(s.userId, s.alias);
  for (const s of [host, guest, other, stranger]) db.prepare('INSERT INTO coop_tower_seen (user_id, seen_at) VALUES (?, 1)').run(s.userId);   // their apps have Co-op Gates
  db.prepare("INSERT INTO friends VALUES ('f1', 'ric', 'jul', 'accepted')").run();
  db.prepare("INSERT INTO friends VALUES ('f2', 'ren', 'ric', 'accepted')").run();
  db.prepare("INSERT INTO friends VALUES ('f3', 'ric', 'zed', 'pending')").run();
  E = makeEnv();
});
afterEach(() => { vi.useRealTimers(); });

describe('W1699 — once membership has started, a Gate takes two members', () => {
  beforeEach(() => {
    mem.live = true;
    db.exec('CREATE TABLE founder_marks (user_id TEXT PRIMARY KEY, seq INTEGER); CREATE TABLE skin_entitlements (user_id TEXT, skin_id TEXT, acquired_at TEXT); CREATE TABLE premium_subscriptions (product_id TEXT, user_id TEXT PRIMARY KEY, expires_at_ms INTEGER)');
  });
  afterEach(() => { mem.live = false; });
  it('a free host, a free friend and a lapsed guest are refused; a Founder and a paid member go in', async () => {
    expect(await invite(host, 'jul')).toMatchObject({ status: 403, error: 'MEMBERS_ONLY' });
    db.prepare("INSERT INTO founder_marks VALUES ('ric', 1)").run();
    expect(await invite(host, 'jul')).toMatchObject({ status: 403, error: 'ALLY_NOT_MEMBER' });
    db.prepare("INSERT INTO premium_subscriptions (user_id, expires_at_ms) VALUES ('jul', ?)").run(Date.now() + 86_400_000);
    const r = await invite(host, 'jul');
    expect(r).toMatchObject({ status: 200, ok: true });
    db.prepare("UPDATE premium_subscriptions SET expires_at_ms = ? WHERE user_id = 'jul'").run(Date.now() - 1000);
    expect(await join(guest, r.code)).toMatchObject({ status: 403, error: 'MEMBERS_ONLY' });
    db.prepare("UPDATE premium_subscriptions SET expires_at_ms = ? WHERE user_id = 'jul'").run(Date.now() + 86_400_000);
    expect(await join(guest, r.code)).toMatchObject({ status: 200, ok: true });
  });
});

describe('invite gates', () => {
  it('a hunter who is no friend and not in the app now is refused (a pending request is no friendship)', async () => {
    expect(await invite(host, 'zed')).toMatchObject({ status: 409, error: 'OFFLINE', ok: false, code: 'OFFLINE' });
    expect(await invite(host, 'nobody')).toMatchObject({ status: 404, error: 'NOT_FOUND' });
    expect(await invite(host, 'ric')).toMatchObject({ status: 400, error: 'SELF' });
    const r = await invite(host, 'jul');
    expect(r).toMatchObject({ status: 200, ok: true, floor: 1 });
    expect(r.code).toMatch(/^[A-Z2-9]{6}$/);
    expect(r.view).toMatchObject({ phase: 'lobby', you: 0, floor: 1 });
  });
  it('an older build (it never asked for its invites or progress) gets no invite and no push; once it updates, it does', async () => {
    db.prepare("INSERT INTO users (id, alias) VALUES ('old', 'OldPhone')").run();
    db.prepare("INSERT INTO friends VALUES ('f4', 'old', 'ric', 'accepted')").run();
    expect(await invite(host, 'old')).toMatchObject({ status: 409, error: 'NEEDS_UPDATE', ok: false, code: 'NEEDS_UPDATE' });
    expect(count("SELECT COUNT(*) AS n FROM coop_tower_invites WHERE guest_id = 'old'")).toBe(0);
    const me = async () => (await J(await handleCoopTowerMe(get('/x'), E, host))).ready.slice().sort();
    expect(await me()).toEqual(['jul', 'ren']);   // accepted friends with Co-op Gates (not the pending zed, not old)
    await J(await handleCoopTowerInvites(get('/x'), E, S('old', 'OldPhone')));   // the new build asks for its invites
    expect(await me()).toEqual(['jul', 'old', 'ren']);
    const r = await invite(host, 'old');
    expect(r).toMatchObject({ status: 200, ok: true, pushed: true });
  });
  it('the app stamps itself at most once a day (a poll every 20 s writes nothing new)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const t0 = 1_800_000_000_000;
    vi.setSystemTime(t0);
    await J(await handleCoopTowerMe(get('/x'), E, S('new', 'New')));
    const at = () => (db.prepare("SELECT seen_at FROM coop_tower_seen WHERE user_id = 'new'").get() as { seen_at: number }).seen_at;
    expect(at()).toBe(t0);
    vi.setSystemTime(t0 + 3600_000);
    await J(await handleCoopTowerInvites(get('/x'), E, S('new', 'New')));
    expect(at()).toBe(t0);
    vi.setSystemTime(t0 + 25 * 3600_000);
    await J(await handleCoopTowerInvites(get('/x'), E, S('new', 'New')));
    expect(at()).toBe(t0 + 25 * 3600_000);
  });
  it('by user id (the app) or by alias', async () => {
    expect((await invite(host, 'Julius')).ok).toBe(true);
  });
  it('no board block either way', async () => {
    db.prepare("INSERT INTO board_blocks VALUES ('jul', 'ric', 0)").run();
    expect(await invite(host, 'jul')).toMatchObject({ status: 403, error: 'BLOCKED' });
    db.exec('DELETE FROM board_blocks');
    db.prepare("INSERT INTO board_blocks VALUES ('ric', 'jul', 0)").run();
    expect(await invite(host, 'jul')).toMatchObject({ status: 403, error: 'BLOCKED' });
  });
  it('one gate: Gate 1 is open to any pair; there is no Gate 2', async () => {
    expect(await invite(host, 'jul', 2)).toMatchObject({ status: 400, error: 'BAD_FLOOR' });
    expect(await invite(host, 'jul', 11)).toMatchObject({ status: 400, error: 'BAD_FLOOR' });
    expect(await invite(host, 'jul', 1.5)).toMatchObject({ status: 400, error: 'BAD_FLOOR' });
    expect((await invite(host, 'jul', 1)).ok).toBe(true);   // neither has cleared anything
  });
  it('the build: an object, cleaned by the co-op clamps (300 a stat, 1,500 in all, own-key weapon)', async () => {
    expect(await invite(host, 'jul', 1, null)).toMatchObject({ status: 400, error: 'BAD_COMBATANT' });
    expect(await invite(host, 'jul', 1, { stats: [1, 2] })).toMatchObject({ status: 400, error: 'BAD_COMBATANT' });
    const c = coopCombatant({ name: 'x', weaponId: 'constructor', stats: { STR: 900, VIT: 900, INT: 900, FOCUS: 900, WILL: 900, WLT: 900 } })!;
    expect(c.weaponId).toBe('unarmed');
    expect(Math.max(...Object.values(c.stats))).toBeLessThanOrEqual(300);
    expect(Object.values(c.stats).reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(1500);
    expect(c).toEqual(coopSanitize({ name: 'x', weaponId: 'constructor', stats: { STR: 900, VIT: 900, INT: 900, FOCUS: 900, WILL: 900, WLT: 900 } }));
    expect(coopCombatant(BUILD)!.stats).toEqual(BUILD.stats);   // a maxed hunter keeps every point
  });
  it('one open invite per host; a cancelled lobby frees it; a friend seated in a fight is BUSY', async () => {
    const a = await invite(host, 'jul');
    expect(await invite(host, 'ren')).toMatchObject({ status: 409, error: 'ALREADY_IN_ROOM', open: a.code });
    expect((await leave(host, a.code)).view).toMatchObject({ phase: 'cancelled', reason: 'cancelled' });
    expect(db.prepare('SELECT status FROM coop_tower_invites WHERE code = ?').get(a.code)).toEqual({ status: 'closed' });
    const b = await invite(host, 'jul');
    expect(b.ok).toBe(true);
    expect((await join(guest, b.code)).ok).toBe(true);
    expect(await invite(other, 'ric')).toMatchObject({ status: 409, error: 'BUSY' });
  });
  it('the push: one per pair per 10 minutes (either direction)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_800_000_000_000);
    const a = await invite(host, 'jul');
    expect(a.pushed).toBe(true);
    await leave(host, a.code);
    expect((await J(await handleCoopTowerInvite(post('/x', { friend: 'ric', floor: 1, combatant: BUILD }), E, guest, ctx()))).pushed).toBe(false);
    vi.setSystemTime(1_800_000_000_000 + 11 * 60_000);
    await leave(guest, (db.prepare("SELECT code FROM coop_tower_invites WHERE host_id = 'jul'").get() as { code: string }).code);
    expect((await invite(host, 'jul')).pushed).toBe(true);
  });
  it('the invited friend sees it in /invites; the host sees nothing to answer', async () => {
    const a = await invite(host, 'jul', 1);
    const mine = await J(await handleCoopTowerInvites(get('/x'), E, guest));
    expect(mine.invites).toEqual([{ code: a.code, floor: 1, fromAlias: 'Richie', from: { alias: 'Richie' }, createdAt: expect.any(Number) }]);
    const h = await J(await handleCoopTowerInvites(get('/x'), E, host));
    expect(h.invites).toEqual([]);
    expect(h.mine).toMatchObject({ code: a.code, toAlias: 'Julius' });
  });
});

// W1456 — owner 2026-12-04: invites closed before the friend could answer; "players currently online"; "there needs to be a
// loading screen or something to let the user know that this person is setting up".
describe('W1456 the waiting host sees how far the friend has got; why an invite closed; who is online', () => {
  const guestSays = async (s: SessionPayload, code: string, status: string) => J(await handleCoopTowerGuest(post('/v1/coop-tower/guest', { code, status }), E, s));
  const col = (code: string) => db.prepare('SELECT status, seen_at, packing_at, close_reason FROM coop_tower_invites WHERE code = ?').get(code) as any;
  it('delivered (their app fetched it) -> seen (card on screen) -> packing (JOIN) -> unpacked (backed out); the host view says each', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const t0 = 1_800_000_000_000;
    vi.setSystemTime(t0);
    const a = await invite(host, 'jul');
    expect(a.view.invite).toEqual({ createdAt: t0, expiresAt: t0 + 15 * 60_000, deliveredAt: null, seenAt: null, packingAt: null });
    vi.setSystemTime(t0 + 2_000);
    await J(await handleCoopTowerInvites(get('/x'), E, guest));
    expect((await state(host, a.code)).view.invite).toMatchObject({ deliveredAt: t0 + 2_000, seenAt: null, packingAt: null });
    expect(col(a.code).seen_at).toBe(t0 + 2_000);
    vi.setSystemTime(t0 + 5_000);
    await J(await handleCoopTowerInvites(get('/x'), E, guest));   // a second poll stamps nothing new
    expect((await state(host, a.code)).view.invite.deliveredAt).toBe(t0 + 2_000);
    expect(await guestSays(guest, a.code, 'seen')).toMatchObject({ status: 200, ok: true, phase: 'lobby', hostAlias: 'Richie', expiresAt: t0 + 15 * 60_000 });
    expect((await state(host, a.code)).view.invite).toMatchObject({ seenAt: t0 + 5_000, packingAt: null });
    vi.setSystemTime(t0 + 9_000);
    await guestSays(guest, a.code, 'packing');
    expect((await state(host, a.code)).view.invite.packingAt).toBe(t0 + 9_000);
    expect(col(a.code).packing_at).toBe(t0 + 9_000);
    await guestSays(guest, a.code, 'unpacked');
    expect((await state(host, a.code)).view.invite.packingAt).toBe(null);
    expect((await join(guest, a.code)).ok).toBe(true);
    expect((await guestSays(guest, a.code, 'packing')).phase).toBe('active');   // nothing to report once the fight is on
  });
  it('only the invited friend reports; a bad status or code is refused', async () => {
    const a = await invite(host, 'jul');
    expect(await guestSays(host, a.code, 'seen')).toMatchObject({ status: 403, error: 'NOT_PARTICIPANT' });
    expect(await guestSays(other, a.code, 'seen')).toMatchObject({ status: 403, error: 'NOT_PARTICIPANT' });
    expect(await guestSays(guest, a.code, 'joined')).toMatchObject({ status: 400, error: 'BAD_STATUS' });
    expect(await guestSays(guest, 'ZZZZZZ', 'seen')).toMatchObject({ status: 404, error: 'NO_ROOM' });
    expect((await state(host, a.code)).view.invite.seenAt).toBe(null);
  });
  it('a friend who taps JOIN after the host cancelled is told so (before packing), and why', async () => {
    const a = await invite(host, 'jul');
    await leave(host, a.code);
    expect(await guestSays(guest, a.code, 'packing')).toMatchObject({ ok: true, phase: 'cancelled', reason: 'cancelled', hostAlias: 'Richie' });
    expect(col(a.code).packing_at).toBe(null);
  });
  it('every closed row says why: cancelled (host) | declined (friend) | expired | ended', async () => {
    const a = await invite(host, 'jul');
    await leave(host, a.code);
    expect(col(a.code)).toMatchObject({ status: 'closed', close_reason: 'cancelled' });
    const b = await invite(host, 'jul');
    await leave(guest, b.code);
    expect(col(b.code)).toMatchObject({ status: 'closed', close_reason: 'declined' });
    vi.useFakeTimers({ toFake: ['Date'] });
    let t = 1_800_000_000_000; vi.setSystemTime(t);
    const c = await invite(host, 'jul');
    vi.setSystemTime(t += 15 * 60_000 + 1_000);
    await roomOf(c.code).room.alarm();
    expect(col(c.code)).toMatchObject({ status: 'closed', close_reason: 'expired' });
  });
  it('/me: online = friends whose app asked in the last 150 s; recent = friends who opened the app in 30 days', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const t0 = 1_800_000_000_000;
    vi.setSystemTime(t0);
    await J(await handleCoopTowerInvites(get('/x'), E, guest));   // Julius's app is open
    const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
    db.prepare('INSERT INTO app_opens (user_id, date_utc, opened_at) VALUES (?, ?, ?)').run('jul', day(t0), Math.floor(t0 / 1000));
    db.prepare('INSERT INTO app_opens (user_id, date_utc, opened_at) VALUES (?, ?, ?)').run('ren', day(t0 - (RECENT_DAYS + 3) * 86_400_000), 1);
    vi.setSystemTime(t0 + 60_000);
    const me = await J(await handleCoopTowerMe(get('/x'), E, host));
    expect(me.online).toEqual(['jul']);
    expect(me.recent).toEqual(['jul']);   // RenDIESEL last opened the app 33 days ago; zed is not a friend
    expect(me.ready.slice().sort()).toEqual(['jul', 'ren']);
    vi.setSystemTime(t0 + ONLINE_MS + 1_000);
    expect((await J(await handleCoopTowerMe(get('/x'), E, host))).online).toEqual([]);
    // RenDIESEL opens a Co-op Gates build today: recent again
    vi.setSystemTime(t0 + 2 * 86_400_000);
    await J(await handleCoopTowerInvites(get('/x'), E, other));
    const me2 = await J(await handleCoopTowerMe(get('/x'), E, host));
    expect(me2.online).toEqual(['ren']);
    expect(me2.recent.slice().sort()).toEqual(['jul', 'ren']);
  });
  it('the online stamp is written at most every 45 s per hunter', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const t0 = 1_800_000_000_000;
    vi.setSystemTime(t0);
    const at = () => (db.prepare("SELECT online_at FROM coop_tower_seen WHERE user_id = 'jul'").get() as { online_at: number }).online_at;
    await J(await handleCoopTowerInvites(get('/x'), E, guest));
    expect(at()).toBe(t0);
    vi.setSystemTime(t0 + 30_000);
    await J(await handleCoopTowerInvites(get('/x'), E, guest));
    expect(at()).toBe(t0);
    vi.setSystemTime(t0 + 46_000);
    await J(await handleCoopTowerInvites(get('/x'), E, guest));
    expect(at()).toBe(t0 + 46_000);
  });
});

// W1692 (owner 2026-12-29): "strangers can play with other strangers as long as both powers add up to be capable to defeat the
// co-op gate ... an E-Rank trying to invite an S-Rank shouldn't be a thing"
describe('W1692 hunters who are not friends', () => {
  const E_BUILD = { name: 'New', weaponId: 'unarmed', weaponName: 'Bare Fists', stats: { STR: 6, VIT: 6, INT: 4, FOCUS: 4, WILL: 3, WLT: 1 } };
  const build = (uid: string, b: unknown, tier = 'S') => db.prepare('INSERT OR REPLACE INTO public_profile_summary (user_id, rank_tier, power, combatant_json) VALUES (?, ?, ?, ?)').run(uid, tier, Math.round(coopPower(b) * 10), JSON.stringify(b));
  const on = (uid: string, ago = 0) => db.prepare('UPDATE coop_tower_seen SET online_at = ? WHERE user_id = ?').run(Date.now() - ago, uid);
  const me = async (s: SessionPayload) => J(await handleCoopTowerMe(get('/x'), E, s));
  const prefs = async (s: SessionPayload, body: unknown) => J(await handleCoopTowerPrefs(post('/v1/coop-tower/prefs', body), E, s));
  beforeEach(() => { build('ric', BUILD); build('zed', BUILD2, 'A'); build('jul', BUILD2, 'B'); on('zed'); });

  it('strong enough together, in the app now: listed by alias (no id), invited, joined', async () => {
    const m = await me(host);
    expect(m.hunters).toEqual([{ alias: 'Zed', tier: 'A', power: Math.round(coopPower(BUILD2) * 10) }]);
    expect(JSON.stringify(m.hunters)).not.toContain('zed');
    expect(m.myPower).toBe(Math.round(coopPower(BUILD) * 10));
    expect(m.friendPower).toEqual({ jul: Math.round(coopPower(BUILD2) * 10) });   // friends' power, never a stranger's id
    expect(m.floors[0].pairMin).toBe(gatePairMin(1));
    const r = await invite(host, 'Zed');
    expect(r).toMatchObject({ status: 200, ok: true, pushed: true });
    const inv = (await J(await handleCoopTowerInvites(get('/x'), E, stranger))).invites[0];
    expect(inv).toMatchObject({ code: r.code, fromAlias: 'Richie', stranger: true, fromTier: 'S', fromPower: Math.round(coopPower(BUILD) * 10) });
    expect(await join(stranger, r.code)).toMatchObject({ status: 200, ok: true });
  });
  it('a friend\'s invite says nothing about strangers', async () => {
    await invite(host, 'jul');
    expect((await J(await handleCoopTowerInvites(get('/x'), E, guest))).invites[0].stranger).toBeUndefined();
  });
  it('too weak together: not listed, refused, both ways round; the sent build counts, not a claim', async () => {
    build('ric', E_BUILD, 'E');
    expect((await me(host)).hunters).toEqual([]);
    expect(await invite(host, 'zed', 1, E_BUILD)).toMatchObject({ status: 403, code: 'TOO_WEAK' });
    build('ric', BUILD); build('zed', E_BUILD, 'E');
    expect((await me(host)).hunters).toEqual([]);
    expect(await invite(host, 'zed')).toMatchObject({ status: 403, code: 'TOO_WEAK' });
    expect(await invite(host, 'jul', 1, E_BUILD)).toMatchObject({ status: 200 });   // friends are never held to it
  });
  it('gone from the app: not listed; refused once the picker is old', async () => {
    on('zed', ONLINE_MS + 1000);
    expect((await me(host)).hunters).toEqual([]);
    on('zed', 6 * 60_000);
    expect(await invite(host, 'zed')).toMatchObject({ status: 409, code: 'OFFLINE' });
  });
  it('a block either way hides and refuses', async () => {
    db.prepare("INSERT INTO board_blocks VALUES ('zed', 'ric', 1)").run();
    expect((await me(host)).hunters).toEqual([]);
    expect(await invite(host, 'zed')).toMatchObject({ status: 403, code: 'BLOCKED' });
    expect((await me(stranger)).hunters).toEqual([]);
  });
  it('the switch: off hides them and refuses; friends still may; on again brings them back', async () => {
    expect((await me(stranger)).invitesOn).toBe(true);
    expect(await prefs(stranger, { invites: 'no' })).toMatchObject({ status: 400 });
    expect(await prefs(stranger, { invites: false })).toMatchObject({ ok: true, invitesOn: false });
    expect((await me(stranger)).invitesOn).toBe(false);
    expect((await me(host)).hunters).toEqual([]);
    expect(await invite(host, 'zed')).toMatchObject({ status: 403, code: 'NOT_FRIENDS' });
    await prefs(guest, { invites: false });
    expect(await invite(host, 'jul')).toMatchObject({ status: 200 });
    await prefs(stranger, { invites: true });
    expect((await me(host)).hunters.length).toBe(1);
  });
  it('Not now rests that host for half an hour; one push from strangers in ten minutes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_800_000_000_000); on('zed');
    const a = await invite(host, 'zed');
    expect(a.pushed).toBe(true);
    await leave(stranger, a.code);
    expect(await invite(host, 'zed')).toMatchObject({ status: 409, code: 'DECLINED' });
    build('ann', BUILD); db.prepare("INSERT INTO users (id, alias) VALUES ('ann', 'Ann')").run();
    expect(await invite(S('ann', 'Ann'), 'zed')).toMatchObject({ status: 200, pushed: false });
    vi.setSystemTime(1_800_000_000_000 + 31 * 60_000); on('zed');
    expect(await invite(host, 'zed')).toMatchObject({ status: 200 });
  });
  it('a test account is never offered; a hunter in a fight is not either', async () => {
    db.prepare("UPDATE users SET apple_sub = 'sim_test_9' WHERE id = 'zed'").run();
    expect((await me(host)).hunters).toEqual([]);
    db.prepare("UPDATE users SET apple_sub = 'x' WHERE id = 'zed'").run();
    db.prepare("INSERT INTO coop_tower_invites (code, host_id, guest_id, floor, status, created_at, updated_at) VALUES ('AAAAAA', 'zed', 'ren', 1, 'active', ?, ?)").run(Date.now(), Date.now());
    expect((await me(host)).hunters).toEqual([]);
    expect(await invite(host, 'zed')).toMatchObject({ status: 409, code: 'BUSY' });
  });
  it('before the migration: friends only, as it was', async () => {
    db.exec('ALTER TABLE coop_tower_seen DROP COLUMN invites_off');
    const m = await me(host);
    expect(m.ok).toBe(true); expect(m.hunters).toBeUndefined(); expect(m.invitesOn).toBeUndefined();
    expect(await invite(host, 'zed')).toMatchObject({ status: 403, code: 'NOT_FRIENDS' });
    expect(await invite(host, 'jul')).toMatchObject({ status: 200 });
  });
});

describe('join: only the invited friend', () => {
  it('a non-friend, a friend who was not invited, the host, an unknown code', async () => {
    const a = await invite(host, 'jul');
    expect(await join(stranger, a.code)).toMatchObject({ status: 403, error: 'ROOM_FULL' });   // W1692 — the invite is the permission, and it is not theirs
    expect(await join(other, a.code)).toMatchObject({ status: 403, error: 'ROOM_FULL' });
    expect(await join(host, a.code)).toMatchObject({ status: 409, error: 'ALREADY_IN_ROOM' });
    expect(await join(guest, 'ZZZZZZ')).toMatchObject({ status: 404, error: 'NO_ROOM' });
    const r = await join(guest, a.code);
    expect(r).toMatchObject({ ok: true, code: a.code });
    expect(r.view).toMatchObject({ phase: 'active', you: 1, round: 1, floor: 1 });
    expect(r.view.moves.length).toBeGreaterThan(0);
    expect(r.view.hunters.map((h: any) => h.alias)).toEqual(['Richie', 'Julius']);
    expect(db.prepare('SELECT status FROM coop_tower_invites WHERE code = ?').get(a.code)).toEqual({ status: 'active' });
    expect((await join(guest, a.code)).ok).toBe(true);   // idempotent
  });
  it('a declined invite (the friend says no) cannot be joined', async () => {
    const a = await invite(host, 'jul');
    expect((await leave(guest, a.code)).view).toMatchObject({ phase: 'cancelled', reason: 'declined' });
    expect(await join(guest, a.code)).toMatchObject({ ok: false, code: 'EXPIRED' });
  });
  it('the room itself refuses anyone but the invitee (defense in depth)', async () => {
    const a = await invite(host, 'jul');
    const r = await roomOf(a.code).room.doJoin('ren', 'RenDIESEL', { combatant: BUILD2 });
    expect(r).toMatchObject({ ok: false, code: 'ROOM_FULL' });
  });
});

async function started() {
  const a = await invite(host, 'jul');
  await join(guest, a.code);
  return a.code as string;
}
const firstAttack = (v: any) => v.moves.find((m: any) => m.kind === 'attack' || m.kind === 'curse' || m.kind === 'struggle');

describe('the round', () => {
  it('a stale round, an illegal move, a bad target, Link Strike before the meter is full', async () => {
    const code = await started();
    const v = (await state(host, code)).view;
    const atk = firstAttack(v);
    expect(await pick(host, code, 2, atk.id)).toMatchObject({ ok: false, code: 'STALE_ROUND', round: 1 });
    expect(await pick(host, code, 0, atk.id)).toMatchObject({ ok: false, code: 'STALE_ROUND' });
    expect(await pick(host, code, 1, 'nope')).toMatchObject({ ok: false, code: 'ILLEGAL_MOVE' });
    expect(await pick(host, code, 1, 'link')).toMatchObject({ ok: false, code: 'ILLEGAL_MOVE' });
    expect(await pick(host, code, 1, atk.id, 'f9')).toMatchObject({ ok: false, code: 'BAD_TARGET' });
    expect(await lock(host, code, 1)).toMatchObject({ ok: false, code: 'NO_PICK' });
    expect(await pick(stranger, code, 1, atk.id)).toMatchObject({ ok: false, code: 'NOT_PARTICIPANT' });
    expect((await pick(host, code, 1, atk.id, 'f0')).ok).toBe(true);
  });
  it('the partner sees "picked" at once and the move only once it is locked; a lock is final', async () => {
    const code = await started();
    const v = (await state(host, code)).view;
    const [a, b] = v.moves.filter((m: any) => m.kind !== 'cover' && m.kind !== 'link');
    await pick(host, code, 1, a.id);
    let p = (await state(guest, code)).view.partner;
    expect(p).toMatchObject({ picked: true, locked: false, connected: true });
    expect(p.moveId).toBeUndefined();
    await pick(host, code, 1, b.id);   // changeable until locked
    expect((await state(host, code)).view.mine).toEqual({ moveId: b.id, locked: false });
    expect((await lock(host, code, 1)).ok).toBe(true);
    p = (await state(guest, code)).view.partner;
    expect(p).toMatchObject({ picked: true, locked: true, moveId: b.id, name: b.name });
    expect(await pick(host, code, 1, a.id)).toMatchObject({ ok: false, code: 'LOCKED' });
    expect((await lock(host, code, 1)).ok).toBe(true);   // the same lock again
    expect(stored(code).round).toBe(1);   // the guest has not locked: the round waits
  });
  it('W1457 one guard at a time: a guard pick shows at once; the second guard is refused (PARTNER_GUARDS); a switch frees it', async () => {
    const code = await started();
    expect((await pick(host, code, 1, 'cover')).ok).toBe(true);
    const p = (await state(guest, code)).view.partner;
    expect(p).toMatchObject({ picked: true, locked: false, guard: 'cover' });
    expect(p.moveId).toBeUndefined();
    expect(await pick(guest, code, 1, 'hold')).toMatchObject({ ok: false, code: 'PARTNER_GUARDS', round: 1 });
    expect(await pick(guest, code, 1, 'cover')).toMatchObject({ ok: false, code: 'PARTNER_GUARDS' });
    const v = (await state(host, code)).view;
    await pick(host, code, 1, firstAttack(v).id);   // the host changes their mind
    expect((await state(guest, code)).view.partner.guard).toBeUndefined();
    expect((await pick(guest, code, 1, 'hold')).ok).toBe(true);
  });
  it('both lock -> the round resolves; the next view is round 2 with fresh picks and a fresh deadline', async () => {
    const code = await started();
    const v = (await state(host, code)).view;
    await pick(host, code, 1, firstAttack(v).id);
    await pick(guest, code, 1, firstAttack((await state(guest, code)).view).id);
    await lock(host, code, 1);
    const r = await lock(guest, code, 1);
    expect(r.view).toMatchObject({ round: 2, phase: 'active', mine: null });
    expect(r.view.partner).toMatchObject({ picked: false, locked: false });
    expect(r.view.deadlineMs).toBeGreaterThan(Date.now());
    expect(stored(code).history.length).toBe(1);
    expect(stored(code).auto).toEqual([false, false]);
  });
  it('the deadline: a missing pick is the AI\'s, a picked-but-unlocked move stands', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    let t = 1_800_000_000_000; vi.setSystemTime(t);
    const code = await started();
    const v = (await state(host, code)).view;
    const atk = firstAttack(v);
    await pick(host, code, 1, atk.id);   // the host picks, never locks; the guest does nothing
    vi.setSystemTime(t += 10_500);
    await roomOf(code).room.alarm();
    const m = stored(code);
    expect(m.round).toBe(2);
    expect(m.history[0][0]).toMatchObject({ moveId: atk.id });
    expect(m.auto).toEqual([false, true]);
  });
  it('an away hunter (walked off) is played by the AI at once; a return takes the seat back; both gone -> abandoned', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    let t = 1_800_000_000_000; vi.setSystemTime(t);
    const code = await started();
    await leave(guest, code);
    expect(stored(code).left).toEqual([false, true]);
    const v = (await state(host, code)).view;
    expect(v.partner.connected).toBe(false);
    await pick(host, code, 1, firstAttack(v).id);
    const r = await lock(host, code, 1);
    expect(r.view.round).toBe(2);            // no 10 s wait: the AI played the guest's seat
    expect(stored(code).auto).toEqual([false, true]);
    expect((await state(guest, code)).view.hunters[1].connected).toBe(true);   // back
    expect(stored(code).left).toEqual([false, false]);
    // both go quiet: the round timer pauses, 5 minutes later the fight is abandoned (no rewards)
    vi.setSystemTime(t += 25_000);
    await roomOf(code).room.alarm();
    expect(stored(code).phase).toBe('active');
    expect(stored(code).round).toBe(2);
    vi.setSystemTime(t += 5 * 60_000);
    await roomOf(code).room.alarm();
    expect(stored(code)).toMatchObject({ phase: 'abandoned', persisted: true });
    expect(count('SELECT COUNT(*) AS n FROM coop_tower_clears')).toBe(0);
    expect(db.prepare('SELECT status FROM coop_tower_invites WHERE code = ?').get(code)).toEqual({ status: 'closed' });
  });
  it('both leave a running fight -> abandoned at once', async () => {
    const code = await started();
    await leave(host, code);
    await leave(guest, code);
    expect(stored(code).phase).toBe('abandoned');
  });
});

describe('rewards: written once', () => {
  it('the batch is guarded: the same fight twice changes nothing; a rematch pays nothing but adds Bond', async () => {
    const args = { fightId: 'fight-a', code: 'AAAAAA', floor: 1, rounds: 14, users: ['jul', 'ric'] as [string, string], now: 1000 };
    const r1 = await persistWin(E, args);
    // W1435: 1,500 souls every kill, the first clear's XP once, each hunter's own seeded loot and kill count
    expect(r1.rewards[0]).toEqual({ first: true, souls: 1500, xp: 60, tier: 'A', kills: 1, loot: rollGateLoot(1, 'fight-a', 'jul', new Set()) });
    expect(r1.rewards[1]).toEqual({ first: true, souls: 1500, xp: 60, tier: 'A', kills: 1, loot: rollGateLoot(1, 'fight-a', 'ric', new Set()) });
    expect(r1.bond).toBe(1);
    const r2 = await persistWin(E, args);   // replaying the end
    expect(r2).toEqual(r1);
    expect(count('SELECT COUNT(*) AS n FROM coop_tower_rewards')).toBe(2);
    expect(count('SELECT COUNT(*) AS n FROM coop_tower_clears')).toBe(1);
    expect(db.prepare('SELECT clears, best_floor, best_rounds FROM coop_tower_bonds').get()).toEqual({ clears: 1, best_floor: 1, best_rounds: 14 });
    expect(db.prepare("SELECT best_floor, clears FROM coop_tower_progress WHERE user_id = 'ric'").get()).toEqual({ best_floor: 1, clears: 1 });
    const r3 = await persistWin(E, { ...args, fightId: 'fight-b', rounds: 11, now: 2000 });   // a rematch, faster
    expect(r3.rewards.map((r) => ({ ...r, loot: [] }))).toEqual([{ first: false, souls: 1500, xp: 0, tier: 'A', kills: 2, loot: [] }, { first: false, souls: 1500, xp: 0, tier: 'A', kills: 2, loot: [] }]);
    expect(r3.bond).toBe(2);
    expect(count('SELECT COUNT(*) AS n FROM coop_tower_rewards')).toBe(2);
    expect(count('SELECT COUNT(*) AS n FROM coop_gate_kills')).toBe(4);   // a kill row per hunter per win; the replay added none
    expect(db.prepare('SELECT clears, best_floor, best_rounds, best_at FROM coop_tower_bonds').get()).toEqual({ clears: 2, best_floor: 1, best_rounds: 11, best_at: 2000 });
    await persistWin(E, { ...args, fightId: 'fight-c', rounds: 18, now: 3000 });   // a slower kill never worsens the line; every kill counts
    expect(db.prepare('SELECT best_floor, best_rounds FROM coop_tower_bonds').get()).toEqual({ best_floor: 1, best_rounds: 11 });
    expect(db.prepare("SELECT best_floor, clears FROM coop_tower_progress WHERE user_id = 'jul'").get()).toEqual({ best_floor: 1, clears: 3 });
  });
  it('Gate 1 pays the A-tier XP (never shown) and no title; a new hunter in a rematch pair is paid alone', async () => {
    expect(coopTowerReward(1)).toEqual({ first: true, souls: 1500, xp: 60, tier: 'A', kills: 0, loot: [] });
    await persistWin(E, { fightId: 'x1', code: 'X', floor: 1, rounds: 9, users: ['ric', 'jul'] });
    const r = await persistWin(E, { fightId: 'x2', code: 'Y', floor: 1, rounds: 9, users: ['ren', 'ric'] });
    expect(r.rewards[0].first).toBe(true);
    expect(r.rewards[1].first).toBe(false);
  });

  // A seed both AIs win floor 1 with (the room plays both seats at every deadline, as a pair that never picks).
  function winningSeed(bond: number): number {
    const H = [coopSanitize(BUILD), coopSanitize(BUILD2)] as any;
    for (let seed = 1; seed < 500; seed++) {
      const s = coopStart(1, H, seed, { bond });
      let n = 0;
      while (!s.done && n++ < 45) coopResolveRound(s, [0, 1].map((i) => (s.hunters[i].alive ? coopAutoMove(s, i as 0 | 1, { partner: null }) : null)) as any);
      if (s.won) return seed;
    }
    throw new Error('no winning seed');
  }
  async function playOut(code: string, seed: number) {
    const box = roomOf(code);
    const m = stored(code); m.seed = seed; box.store.set('room', m);
    let t = Date.now();
    for (let i = 0; i < 60 && stored(code).phase === 'active'; i++) {
      await state(host, code);            // the host is here (HTTP), so the deadline resolves rather than pauses
      vi.setSystemTime(t += 10_500);
      await box.room.alarm();
    }
    return stored(code);
  }
  it('through the room: a win pays both once and writes the board; a second win on the floor pays nothing; /me and /board read it', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_800_000_000_000);
    const c1 = await started();
    const m1 = await playOut(c1, winningSeed(0));
    expect(m1).toMatchObject({ phase: 'ended', reason: 'won', persisted: true, bondAfter: 1 });
    expect(m1.rewards).toEqual([0, 1].map(() => expect.objectContaining({ first: true, souls: 1500, xp: 60, tier: 'A', kills: 1 })));
    const end = (await state(guest, c1));
    expect(end.end).toMatchObject({ won: true, floor: 1, rewards: { first: true, souls: 1500, xp: 60, tier: 'A', kills: 1, loot: m1.rewards![1].loot }, bond: { level: 1, gained: 1 } });
    expect(end.view.phase).toBe('ended');
    expect(db.prepare('SELECT status FROM coop_tower_invites WHERE code = ?').get(c1)).toEqual({ status: 'closed' });

    const c2 = await started();
    const m2 = await playOut(c2, winningSeed(1));
    expect(m2).toMatchObject({ phase: 'ended', reason: 'won', bondAfter: 2 });
    expect(m2.rewards).toEqual([0, 1].map(() => expect.objectContaining({ first: false, souls: 1500, xp: 0, tier: 'A', kills: 2 })));
    expect(count('SELECT COUNT(*) AS n FROM coop_tower_rewards')).toBe(2);
    expect(count('SELECT COUNT(*) AS n FROM coop_tower_clears')).toBe(2);

    const me = await J(await handleCoopTowerMe(get('/x'), E, host));
    expect(me).toMatchObject({ ok: true, bestFloor: 1, clears: 2, cleared: [1], active: null, loot: GATE_LOOT[1] });
    expect(me.owned).toEqual(await coopGateOwned(E, 'ric'));   // what the app gives back if a lost save dropped it
    expect(me.bonds).toEqual([{ alias: 'Julius', level: 2, bestFloor: 1, bestRounds: expect.any(Number) }]);
    expect(me.floors[0]).toMatchObject({ floor: 1, recPower: 8300, recPowerRaw: 830 });   // Gate 1 is fixed (W1446: half size; W1496: x1.5; W1563: 15% weaker)
    const board = await J(await handleCoopTowerBoard(get('/x'), E, other));
    expect(board.pairs).toEqual([{ rank: 1, aliases: ['Julius', 'Richie'], bestFloor: 1, rounds: expect.any(Number), me: false }]);
    expect(JSON.stringify(board)).not.toMatch(/"ric"|"jul"/);   // aliases only
    // a clear opens nothing new: there is no Gate 2, and Gate 1 can be fought again
    expect(await invite(host, 'jul', 2)).toMatchObject({ status: 400, error: 'BAD_FLOOR' });
    expect((await invite(host, 'jul', 1)).ok).toBe(true);
  }, 30_000);
});

// W1435 — Gate 1's loot: the seeded roll, the odds, the once-ever drops written once and never given twice.
describe('Gate 1 loot', () => {
  const none = new Set<string>();
  // the first fight id (f-0, f-1, ...) whose roll for this hunter gives this kind
  const fightWith = (uid: string, kind: string, from = 0) => { for (let i = from; i < 5000; i++) if (rollGateLoot(1, 'f-' + i, uid, none).some((x) => x.kind === kind)) return 'f-' + i; throw new Error('none'); };
  it('the roll is seeded: the same fight and hunter roll the same; the two hunters roll their own', () => {
    for (let i = 0; i < 50; i++) expect(rollGateLoot(1, 'fx-' + i, 'ric', none)).toEqual(rollGateLoot(1, 'fx-' + i, 'ric', none));
    const a = Array.from({ length: 200 }, (_, i) => JSON.stringify(rollGateLoot(1, 'fy-' + i, 'ric', none)));
    const b = Array.from({ length: 200 }, (_, i) => JSON.stringify(rollGateLoot(1, 'fy-' + i, 'jul', none)));
    expect(a).not.toEqual(b);
  });
  it('the odds match the table: shadow 1 in 4, helm 1 in 20, background 1 in 50, a relic 1 in 4 (each of five alike)', () => {
    const N = 60000, n: Record<string, number> = { shadow: 0, helm: 0, bg: 0, relic: 0 }, per: Record<string, number> = {};
    for (let i = 0; i < N; i++) for (const x of rollGateLoot(1, 'odds-' + i, 'u' + (i % 7), none)) { n[x.kind]++; if (x.kind === 'relic') per[x.id] = (per[x.id] || 0) + 1; }
    const near = (k: string, oneIn: number) => expect(Math.abs(n[k] / N - 1 / oneIn)).toBeLessThan(0.15 / oneIn);
    near('shadow', 4); near('helm', 20); near('bg', 50); near('relic', 4);
    expect(Object.keys(per).sort()).toEqual([...GATE_LOOT[1].relic.ids].sort());
    for (const id of GATE_LOOT[1].relic.ids) expect(Math.abs(per[id] / N - 1 / 20)).toBeLessThan(0.2 / 20);
  });
  it('an owned once-ever drop is never rolled again; relics always can be', () => {
    const f = fightWith('ric', 'helm');
    expect(rollGateLoot(1, f, 'ric', none).some((x) => x.kind === 'helm')).toBe(true);
    expect(rollGateLoot(1, f, 'ric', new Set(['helm'])).some((x) => x.kind === 'helm')).toBe(false);
    const g = fightWith('ric', 'relic');
    expect(rollGateLoot(1, g, 'ric', new Set(['helm', 'bg', 'shadow'])).filter((x) => x.kind === 'relic')).toEqual(rollGateLoot(1, g, 'ric', none).filter((x) => x.kind === 'relic'));
  });
  it('the win writes a kill row per hunter and the once-ever rows; a replay pays the same; the next shadow roll gives nothing', async () => {
    const f1 = fightWith('ric', 'shadow');
    const r1 = await persistWin(E, { fightId: f1, code: 'S1', floor: 1, rounds: 12, users: ['ric', 'jul'], now: 1000 });
    expect(r1.rewards[0].loot).toEqual(rollGateLoot(1, f1, 'ric', none));
    expect(r1.rewards[0].loot.some((x) => x.kind === 'shadow')).toBe(true);
    expect(await coopGateOwned(E, 'ric')).toEqual(expect.arrayContaining(['shadow']));
    expect(db.prepare("SELECT souls, loot FROM coop_gate_kills WHERE fight_id = ? AND user_id = 'ric'").get(f1)).toEqual({ souls: 1500, loot: JSON.stringify(r1.rewards[0].loot) });
    expect(await persistWin(E, { fightId: f1, code: 'S1', floor: 1, rounds: 12, users: ['ric', 'jul'], now: 1000 })).toEqual(r1);   // the replay
    expect(count('SELECT COUNT(*) AS n FROM coop_gate_kills')).toBe(2);
    // a later fight whose roll would give ric the shadow again: not rolled (owned), and not on the kill row
    const f2 = fightWith('ric', 'shadow', Number(f1.slice(2)) + 1);
    const r2 = await persistWin(E, { fightId: f2, code: 'S2', floor: 1, rounds: 12, users: ['ric', 'jul'], now: 2000 });
    expect(r2.rewards[0].loot.some((x) => x.kind === 'shadow')).toBe(false);
    expect(r2.rewards[0].kills).toBe(2);
    expect(count("SELECT COUNT(*) AS n FROM coop_gate_once WHERE user_id = 'ric' AND item = 'shadow'")).toBe(1);
  });
  it('a once-ever row from another fight hides it from this one (two fights at once never give it twice)', async () => {
    const f = fightWith('ric', 'helm');
    db.prepare("INSERT INTO coop_gate_once (user_id, item, fight_id, at) VALUES ('ric', 'helm', 'elsewhere', 1)").run();
    const r = await persistWin(E, { fightId: f, code: 'H1', floor: 1, rounds: 12, users: ['ric', 'jul'], now: 1000 });
    expect(r.rewards[0].loot.some((x) => x.kind === 'helm')).toBe(false);
    // the helm is owned once, from the other fight (W1439: at 1 in 4 the same fight may also bring the shadow)
    expect((await coopGateOwned(E, 'ric')).filter((k) => k === 'helm')).toEqual(['helm']);
    expect(db.prepare("SELECT fight_id FROM coop_gate_once WHERE user_id = 'ric' AND item = 'helm'").all()).toEqual([{ fight_id: 'elsewhere' }]);
  });
});
