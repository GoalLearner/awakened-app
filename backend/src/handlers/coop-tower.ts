// handlers/coop-tower.ts — the Co-op Tower's routes (docs/COOP_TOWER_SPEC.md §5). The worker is the auth + gate edge:
// it checks the friendship, the blocks, the floor gate and the build, keeps the room index (coop_tower_invites), rings the
// invited friend's phone, and forwards everything about the fight to the CoopRoom Durable Object (idFromName(code)).
// Auth is the PvP routes' exactly: the Bearer gate in index.ts for HTTP, the subprotocol / ?token= JWT for the WebSocket.
// Rate limits reuse the PvP buckets: RL_PVP_WRITE (invite / join), RL_PVP_ACTION (state / pick / lock / leave / ws),
// RL_HALL_READ (invites / me / board — PvP's rating and leaderboard reads).
import type { Env } from '../env';
import type { SessionPayload } from '../session-jwt';
import { verifySessionJwt, sessionLiveness } from '../session-jwt';
import { jsonError, jsonOk, readJsonObject } from '../lib/responses';
import { notifyUser } from '../lib/apns';
import { areAcceptedFriends } from './coop-boss';
import { blockedBetween } from './board';
import { COOP_FLOORS, coopPower, coopSanitize } from '../coop/coop-core.js';
import { COOP_LOBBY_MS } from '../coop/coop-room';
import { coopBestFloors, coopBond, coopGateOwned, GATE_LOOT } from '../coop/coop-tower-db';
import { membershipLive } from '../lib/membership';
import { readEntitlements } from './iap-entitlements';

export const COOP_PUSH_GAP_MS = 10 * 60_000;      // at most one invite push per pair per 10 minutes
const ACTIVE_FRESH_MS = 2 * 3600_000;              // a room index row this old is not offered as "rejoin"
const BUSY_FRESH_MS = 60 * 60_000;                 // a friend seated in a fight this recent is BUSY (40 rounds x 40 s < 30 min)
/** The app shows POWER x10 (app.js _ASC_DISP); the engine's recPower is raw combat power. */
const DISPLAY_POWER = 10;
const CODE_RE = /^[A-Z0-9]{4,12}$/;
const SEEN_REFRESH_MS = 24 * 3600_000;            // coop_tower_seen is rewritten at most once a day per hunter

/** This hunter's app has Co-op Gates (only such an app calls these routes): an invite may reach them. Best effort. */
async function markSeen(env: Env, userId: string): Promise<void> {
  const now = Date.now();
  try {
    await env.DB.prepare(
      `INSERT INTO coop_tower_seen (user_id, seen_at) VALUES (?, ?)
         ON CONFLICT(user_id) DO UPDATE SET seen_at = excluded.seen_at WHERE coop_tower_seen.seen_at < ?`,
    ).bind(userId, now, now - SEEN_REFRESH_MS).run();
  } catch { /* a missed stamp only delays an invite */ }
}

// W1456 — "in the app now": every app with Co-op Gates asks for its invites about once a minute while it is open (and on
// coming back to the foreground). That call stamps online_at, at most every 45 s per hunter; a stamp this recent reads as
// online in the picker. A friend with no app open in RECENT_DAYS is left out of the picker.
const ONLINE_STAMP_MS = 45_000;
export const ONLINE_MS = 150_000;
export const RECENT_DAYS = 30;
async function touchPresence(env: Env, userId: string): Promise<void> {
  const now = Date.now();
  try {
    await env.DB.prepare(
      `INSERT INTO coop_tower_seen (user_id, seen_at, online_at) VALUES (?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET online_at = excluded.online_at
         WHERE coop_tower_seen.online_at IS NULL OR coop_tower_seen.online_at < ?`,
    ).bind(userId, now, now, now - ONLINE_STAMP_MS).run();
  } catch { /* no online_at column yet (migration 0088): presence just reads as unknown */ }
}

// The PvP invite alphabet (no 0/O/1/I).
function genCode(): string {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const b = crypto.getRandomValues(new Uint8Array(6));
  let s = '';
  for (let i = 0; i < 6; i++) s += A[b[i] % A.length];
  return s;
}
/** A refusal both readers understand: { error, detail } like every route, plus { ok:false, code } like the room. */
function fail(status: number, code: string, detail: string, extra?: Record<string, unknown>): Response {
  return jsonError(status, code, detail, { ok: false, code, ...(extra || {}) });
}
function forward(env: Env, code: string, action: string, userId: string, alias: string, body: unknown): Promise<Response> {
  const stub = env.COOP.get(env.COOP.idFromName(code));
  return stub.fetch(new Request('https://coop/?action=' + action, {
    method: 'POST',
    headers: { 'X-Coop-User': userId, 'X-Coop-Alias': alias, 'content-type': 'application/json' },
    body: JSON.stringify(body || {}),
  }));
}
function codeOf(v: unknown): string { return String(v == null ? '' : v).trim().toUpperCase(); }

/** The build the room fights with: an object, cleaned by the engine's co-op clamps (300 a stat, 1,500 in all, own-key weapon). */
export function coopCombatant(raw: unknown): ReturnType<typeof coopSanitize> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const st = (raw as { stats?: unknown }).stats;
  if (st != null && (typeof st !== 'object' || Array.isArray(st))) return null;
  const c = coopSanitize(raw) as ReturnType<typeof coopSanitize> & { bag?: string[] };
  const bag = (raw as { bag?: unknown }).bag;   // the Co-op Gates bag; the room's engine clamps it
  if (Array.isArray(bag)) c.bag = bag.slice(0, 40).map((x) => String(x));
  return c;
}

// W1692 (owner 2026-12-29: "whoever is online and CAPABLE at full total power ... strangers can play with other strangers as
// long as both powers add up to be capable to defeat the co-op gate") — a hunter who is no friend may be invited when they are
// in the app now and the two builds together reach the gate's PAIR_MIN (the app's displayed power). Friends are never held to it.
// Gate 1, real builds, 40 fights a pair with the standard bag: 19,000+ 90-100%, 15,000-17,000 about 20-80%, 14,000 13%,
// under 10,000 none. An E or D hunter beside the strongest S+ stays under it.
const PAIR_MIN = [15_000];
export function gatePairMin(floor: number): number { return PAIR_MIN[floor - 1] ?? PAIR_MIN[PAIR_MIN.length - 1]; }
const HUNTER_GRACE_MS = 5 * 60_000;                // the picker may be a few minutes old when the invite is sent
const DECLINED_REST_MS = 30 * 60_000;              // a hunter who said Not now is left alone by the same host this long
const HUNTERS_MAX = 20;
/** Displayed power of a stored or sent build; 0 when there is none. */
function shownPower(raw: unknown): number {
  let o = raw;
  if (typeof raw === 'string') { try { o = JSON.parse(raw); } catch { return 0; } }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return 0;
  try { return Math.round(coopPower(o) * DISPLAY_POWER); } catch { return 0; }
}
async function storedPower(env: Env, userId: string): Promise<number> {
  const r = await env.DB.prepare('SELECT combatant_json FROM public_profile_summary WHERE user_id = ? LIMIT 1').bind(userId).first<{ combatant_json: string | null }>();
  return r ? shownPower(r.combatant_json) : 0;
}

/** A friend named by user id (what the app's picker sends); an alias is accepted as a fallback. */
async function findHunter(env: Env, ref: string): Promise<{ id: string; alias: string } | null> {
  if (!ref) return null;
  const byId = await env.DB.prepare('SELECT id, alias FROM users WHERE id = ? LIMIT 1').bind(ref).first<{ id: string; alias: string }>();
  if (byId) return { id: String(byId.id), alias: String(byId.alias || '') };
  const byAlias = await env.DB.prepare('SELECT id, alias FROM users WHERE LOWER(alias) = LOWER(?) LIMIT 1').bind(ref).first<{ id: string; alias: string }>();
  return byAlias ? { id: String(byAlias.id), alias: String(byAlias.alias || '') } : null;
}

// POST /v1/coop-tower/invite { friend (the friend's user id), floor, combatant } -> { ok, code, floor, view }
// W1694 — the Co-op Gates drop S gear: once membership has started, both hunters are members.
async function notMember(env: Env, userId: string): Promise<boolean> {
  return (await membershipLive(env)) && !(await readEntitlements(env, userId)).member;
}

export async function handleCoopTowerInvite(request: Request, env: Env, session: SessionPayload, ctx?: ExecutionContext): Promise<Response> {
  const rl = await env.RL_PVP_WRITE.limit({ key: 'ct:' + session.userId });
  if (!rl.success) return fail(429, 'RATE_LIMITED', 'Slow down.');
  const body: any = (await readJsonObject(request)) ?? {};
  const ref = String(body.friend ?? body.friendId ?? body.friendAlias ?? '').trim().slice(0, 64);
  if (!ref) return fail(400, 'NO_FRIEND', 'Pick a friend.');
  const friend = await findHunter(env, ref);
  if (!friend) return fail(404, 'NOT_FOUND', 'No hunter with that name.');
  if (friend.id === session.userId) return fail(400, 'SELF', 'Pick a friend.');
  if (await notMember(env, session.userId)) return fail(403, 'MEMBERS_ONLY', 'Co-op Gates are for members.');
  if (await notMember(env, friend.id)) return fail(403, 'ALLY_NOT_MEMBER', 'That hunter is not a member. Co-op Gates are for members.');
  const areFriends = await areAcceptedFriends(env, session.userId, friend.id);
  if (await blockedBetween(env, session.userId, friend.id)) return fail(403, 'BLOCKED', 'That hunter is not available.');
  await markSeen(env, session.userId);
  // an older build has no Co-op Gates: no invite (and no push) it could not open
  const ready = await env.DB.prepare('SELECT 1 FROM coop_tower_seen WHERE user_id = ?').bind(friend.id).first();
  if (!ready) return fail(409, 'NEEDS_UPDATE', 'That hunter needs the latest update first.');
  const floor = Number(body.floor);
  if (!Number.isInteger(floor) || floor < 1 || floor > COOP_FLOORS.length) return fail(400, 'BAD_FLOOR', 'No such gate.');
  const best = await coopBestFloors(env, [session.userId, friend.id]);
  const maxFloor = Math.min(best.get(session.userId) || 0, best.get(friend.id) || 0) + 1;
  if (floor > maxFloor) return fail(403, 'FLOOR_LOCKED', 'One of you has not reached this gate yet.', { maxFloor });
  const combatant = coopCombatant(body.combatant);
  if (!combatant) return fail(400, 'BAD_COMBATANT', 'Your build did not arrive.');

  const now = Date.now();
  if (!areFriends) {   // W1692
    let on: { online_at: number | null; invites_off: number } | null = null;
    try {
      on = await env.DB.prepare('SELECT online_at, invites_off FROM coop_tower_seen WHERE user_id = ?').bind(friend.id).first<{ online_at: number | null; invites_off: number }>();
    } catch { /* migration 0094 not applied: friends only */ }
    if (!on || Number(on.invites_off)) return fail(403, 'NOT_FRIENDS', 'That hunter only plays with friends.');
    if (!(Number(on.online_at) > now - HUNTER_GRACE_MS)) return fail(409, 'OFFLINE', 'That hunter has left the app.');
    if (shownPower(combatant) + (await storedPower(env, friend.id)) < gatePairMin(floor)) return fail(403, 'TOO_WEAK', 'Together you are not strong enough for this gate.');
    const no = await env.DB.prepare(
      "SELECT 1 FROM coop_tower_invites WHERE host_id = ? AND guest_id = ? AND close_reason = 'declined' AND updated_at > ? LIMIT 1",
    ).bind(session.userId, friend.id, now - DECLINED_REST_MS).first();
    if (no) return fail(409, 'DECLINED', 'They said not now. Try again later.');
  }
  // one open invite per host: an expired lobby's row is closed first (the room closes its own row; this is the backstop)
  await env.DB.prepare("UPDATE coop_tower_invites SET status = 'closed', updated_at = ? WHERE host_id = ? AND status = 'open' AND created_at < ?")
    .bind(now, session.userId, now - COOP_LOBBY_MS).run();
  const open = await env.DB.prepare("SELECT code FROM coop_tower_invites WHERE host_id = ? AND status = 'open' LIMIT 1").bind(session.userId).first<{ code: string }>();
  if (open) return fail(409, 'ALREADY_IN_ROOM', 'You already have an invite open.', { open: open.code });
  // the friend is seated in a fight right now (the room closes its row when the fight ends)
  const busy = await env.DB.prepare(
    "SELECT 1 FROM coop_tower_invites WHERE (host_id = ? OR guest_id = ?) AND status = 'active' AND updated_at > ? LIMIT 1",
  ).bind(friend.id, friend.id, now - BUSY_FRESH_MS).first();
  if (busy) return fail(409, 'BUSY', 'That hunter is already in a fight.');
  const bond = await coopBond(env, session.userId, friend.id);
  const code = genCode();
  try {
    await env.DB.prepare('INSERT INTO coop_tower_invites (code, host_id, guest_id, floor, status, created_at, updated_at) VALUES (?, ?, ?, ?, \'open\', ?, ?)')
      .bind(code, session.userId, friend.id, floor, now, now).run();
  } catch {
    return fail(409, 'ALREADY_IN_ROOM', 'You already have an invite open.');   // the unique open-invite index caught a double tap
  }
  let j: any = null;
  try {
    const res = await forward(env, code, 'create', session.userId, session.alias, { code, floor, combatant, guestId: friend.id, guestAlias: friend.alias, bond });
    j = await res.json();
  } catch { j = null; }
  if (!j || !j.ok) {
    await env.DB.prepare("UPDATE coop_tower_invites SET status = 'closed', updated_at = ? WHERE code = ?").bind(Date.now(), code).run();
    return fail(503, 'COOP_UNAVAILABLE', 'Could not open the gate. Try again.');
  }
  // the push: at most one per pair (either direction) per 10 minutes; a second invite inside that still shows in-app
  // (W1692: a hunter who is no friend hears at most one push from all such hosts together in that time)
  let recent = false;
  try {
    recent = !areFriends && !!(await env.DB.prepare(
      `SELECT 1 FROM coop_tower_invites i WHERE i.guest_id = ? AND i.pushed_at > ?
          AND NOT EXISTS (SELECT 1 FROM friends f WHERE f.status = 'accepted' AND ((f.requester_user_id = ? AND f.recipient_user_id = i.host_id) OR (f.recipient_user_id = ? AND f.requester_user_id = i.host_id))) LIMIT 1`,
    ).bind(friend.id, now - COOP_PUSH_GAP_MS, friend.id, friend.id).first()) || !!(await env.DB.prepare(
      `SELECT 1 FROM coop_tower_invites
        WHERE ((host_id = ? AND guest_id = ?) OR (host_id = ? AND guest_id = ?)) AND pushed_at > ? LIMIT 1`,
    ).bind(session.userId, friend.id, friend.id, session.userId, now - COOP_PUSH_GAP_MS).first());
  } catch { /* a failed check sends the push */ }
  let pushed = false;
  if (!recent) {
    try { await env.DB.prepare('UPDATE coop_tower_invites SET pushed_at = ? WHERE code = ?').bind(now, code).run(); pushed = true; } catch { /* */ }
    const send = notifyUser(env, friend.id, {
      title: 'Co-op Gates',
      body: `${session.alias} invites you to Gate ${floor} · ${COOP_FLOORS[floor - 1] ? COOP_FLOORS[floor - 1].name : 'Co-op Gates'}`,
      type: 'coop_tower_invite',
      data: { code, floor: String(floor) },
    });
    if (ctx) ctx.waitUntil(send); else await send;
  }
  return jsonOk({ ok: true, code, floor, pushed, view: j.view });
}

// POST /v1/coop-tower/join { code, combatant } -> { ok, code, view }   (only the invited friend)
// Codes (the app's): NO_ROOM (no such invite), ALREADY_IN_ROOM (your own invite), BLOCKED, ROOM_FULL (the invite is
// someone else's), EXPIRED (the room ended).
export async function handleCoopTowerJoin(request: Request, env: Env, session: SessionPayload): Promise<Response> {
  const rl = await env.RL_PVP_WRITE.limit({ key: 'ct:' + session.userId });
  if (!rl.success) return fail(429, 'RATE_LIMITED', 'Slow down.');
  const body: any = (await readJsonObject(request)) ?? {};
  const code = codeOf(body.code);
  if (!CODE_RE.test(code)) return fail(400, 'NO_CODE', 'code required');
  const inv = await env.DB.prepare('SELECT host_id, guest_id, status FROM coop_tower_invites WHERE code = ?').bind(code).first<{ host_id: string; guest_id: string; status: string }>();
  if (!inv) return fail(404, 'NO_ROOM', 'That invite has ended.');
  if (inv.host_id === session.userId) return fail(409, 'ALREADY_IN_ROOM', 'That is your own invite.');
  if (await notMember(env, session.userId)) return fail(403, 'MEMBERS_ONLY', 'Co-op Gates are for members.');   // W1694
  // the blocks are checked again (one may have come since the invite), then the seat. W1692 — the invite itself is the
  // permission now: the host's friendship, or their strength together, was checked when it was sent.
  if (await blockedBetween(env, session.userId, inv.host_id)) return fail(403, 'BLOCKED', 'That hunter is not available.');
  if (inv.guest_id !== session.userId) return fail(403, 'ROOM_FULL', 'That invite is for someone else.');
  const combatant = coopCombatant(body.combatant);
  if (!combatant) return fail(400, 'BAD_COMBATANT', 'Your build did not arrive.');
  return forward(env, code, 'join', session.userId, session.alias, { combatant });
}

async function roomCall(request: Request, env: Env, session: SessionPayload, action: 'state' | 'pick' | 'lock' | 'leave'): Promise<Response> {
  const rl = await env.RL_PVP_ACTION.limit({ key: session.userId });
  if (!rl.success) return fail(429, 'RATE_LIMITED', 'Slow down.');
  let body: any = {};
  if (action !== 'state') body = (await readJsonObject(request)) ?? {};
  const code = codeOf(action === 'state' ? new URL(request.url).searchParams.get('code') : body.code);
  if (!CODE_RE.test(code)) return fail(400, 'NO_CODE', 'code required');
  const fwd = action === 'pick' ? { round: body.round, moveId: body.moveId, target: body.target }
    : action === 'lock' ? { round: body.round } : {};
  return forward(env, code, action, session.userId, session.alias, fwd);
}
// GET /v1/coop-tower/state?code=  ·  POST /v1/coop-tower/pick { code, round, moveId, target? }
// POST /v1/coop-tower/lock { code, round }  ·  POST /v1/coop-tower/leave { code }
export const handleCoopTowerState = (r: Request, e: Env, s: SessionPayload) => roomCall(r, e, s, 'state');
export const handleCoopTowerPick = (r: Request, e: Env, s: SessionPayload) => roomCall(r, e, s, 'pick');
export const handleCoopTowerLock = (r: Request, e: Env, s: SessionPayload) => roomCall(r, e, s, 'lock');
export const handleCoopTowerLeave = (r: Request, e: Env, s: SessionPayload) => roomCall(r, e, s, 'leave');

// GET /v1/coop-tower/invites -> { ok, invites: [{ code, floor, fromAlias, from: { alias }, createdAt }], mine }
export async function handleCoopTowerInvites(_request: Request, env: Env, session: SessionPayload): Promise<Response> {
  const rl = await env.RL_HALL_READ.limit({ key: session.userId });
  if (!rl.success) return fail(429, 'RATE_LIMITED', 'Slow down.');
  await markSeen(env, session.userId);
  await touchPresence(env, session.userId);   // W1456
  const since = Date.now() - COOP_LOBBY_MS;
  const rows = await env.DB.prepare(
    `SELECT i.code, i.floor, i.created_at, i.host_id, u.alias AS from_alias, p.rank_tier AS from_tier, p.combatant_json AS from_build,
            EXISTS (SELECT 1 FROM friends f WHERE f.status = 'accepted' AND ((f.requester_user_id = i.host_id AND f.recipient_user_id = i.guest_id) OR (f.requester_user_id = i.guest_id AND f.recipient_user_id = i.host_id))) AS friends
       FROM coop_tower_invites i LEFT JOIN users u ON u.id = i.host_id LEFT JOIN public_profile_summary p ON p.user_id = i.host_id
      WHERE i.guest_id = ? AND i.status = 'open' AND i.created_at > ?
        AND NOT EXISTS (SELECT 1 FROM board_blocks b WHERE (b.blocker_id = i.guest_id AND b.blocked_id = i.host_id) OR (b.blocker_id = i.host_id AND b.blocked_id = i.guest_id))
      ORDER BY i.created_at DESC LIMIT 10`,
  ).bind(session.userId, since).all<{ code: string; floor: number; created_at: number; from_alias: string | null; from_tier: string | null; from_build: string | null; friends: number }>();
  const invites = (rows.results || []).map((r) => {
    const alias = String(r.from_alias || 'A friend');
    // W1692 — a hunter you do not know says how strong they are
    const who = Number(r.friends) ? {} : { stranger: true, fromTier: r.from_tier || null, fromPower: shownPower(r.from_build) };
    return { code: r.code, floor: Number(r.floor), fromAlias: alias, from: { alias }, createdAt: Number(r.created_at), ...who };
  });
  const mineRow = await env.DB.prepare(
    `SELECT i.code, i.floor, i.created_at, u.alias AS to_alias FROM coop_tower_invites i LEFT JOIN users u ON u.id = i.guest_id
      WHERE i.host_id = ? AND i.status = 'open' AND i.created_at > ? LIMIT 1`,
  ).bind(session.userId, since).first<{ code: string; floor: number; created_at: number; to_alias: string | null }>();
  const mine = mineRow ? { code: mineRow.code, floor: Number(mineRow.floor), toAlias: String(mineRow.to_alias || ''), createdAt: Number(mineRow.created_at) } : null;
  // W1456 — the invites this friend's app now has: the waiting host's screen says so (once per invite)
  if (invites.length) {
    try {
      const fresh = await env.DB.prepare(
        `UPDATE coop_tower_invites SET seen_at = ? WHERE guest_id = ? AND status = 'open' AND seen_at IS NULL AND created_at > ? RETURNING code`,
      ).bind(Date.now(), session.userId, since).all<{ code: string }>();
      for (const r of fresh.results || []) {
        try { await forward(env, String(r.code), 'guest', session.userId, session.alias, { status: 'delivered' }); } catch { /* the host's screen just waits */ }
      }
    } catch { /* no seen_at column yet (migration 0088) */ }
  }
  return jsonOk({ ok: true, invites, mine });
}

// POST /v1/coop-tower/guest { code, status: seen | packing | unpacked } -> { ok, phase, reason, hostAlias, expiresAt }
// W1456 — the invited friend's app says how far they have got (their card is on screen; they tapped JOIN and are packing;
// they backed out of packing), so the waiting host sees it. The answer carries the room's phase: a friend whose host
// cancelled is told before packing, not after.
export async function handleCoopTowerGuest(request: Request, env: Env, session: SessionPayload): Promise<Response> {
  const rl = await env.RL_PVP_ACTION.limit({ key: session.userId });
  if (!rl.success) return fail(429, 'RATE_LIMITED', 'Slow down.');
  const body: any = (await readJsonObject(request)) ?? {};
  const code = codeOf(body.code);
  if (!CODE_RE.test(code)) return fail(400, 'NO_CODE', 'code required');
  const status = String(body.status || '');
  if (status !== 'seen' && status !== 'packing' && status !== 'unpacked') return fail(400, 'BAD_STATUS', 'status must be seen, packing or unpacked');
  const inv = await env.DB.prepare('SELECT guest_id FROM coop_tower_invites WHERE code = ?').bind(code).first<{ guest_id: string }>();
  if (!inv) return fail(404, 'NO_ROOM', 'That invite has ended.');
  if (inv.guest_id !== session.userId) return fail(403, 'NOT_PARTICIPANT', 'That invite is for someone else.');
  try {
    const col = status === 'packing' ? 'packing_at' : status === 'seen' ? 'seen_at' : null;
    if (col) await env.DB.prepare(`UPDATE coop_tower_invites SET ${col} = COALESCE(${col}, ?) WHERE code = ? AND status = 'open'`).bind(Date.now(), code).run();
  } catch { /* no column yet (migration 0088) */ }
  return forward(env, code, 'guest', session.userId, session.alias, { status });
}

// GET /v1/coop-tower/me -> { ok, bestFloor, clears, bonds, cleared, floors, active, ready, online?, recent?, owned, loot }
// owned: the once-ever Gate drops this hunter has (W1435: helm | bg | shadow); loot: the drop table the Gates screen shows
// ready: the user ids of your accepted friends whose app has Co-op Gates (the picker marks the rest "Needs the update")
export async function handleCoopTowerMe(_request: Request, env: Env, session: SessionPayload): Promise<Response> {
  const rl = await env.RL_HALL_READ.limit({ key: session.userId });
  if (!rl.success) return fail(429, 'RATE_LIMITED', 'Slow down.');
  const uid = session.userId;
  await markSeen(env, uid);
  const prog = await env.DB.prepare('SELECT best_floor, clears FROM coop_tower_progress WHERE user_id = ?').bind(uid).first<{ best_floor: number; clears: number }>();
  const bondRows = await env.DB.prepare(
    `SELECT b.clears, b.best_floor, b.best_rounds, u.alias
       FROM coop_tower_bonds b LEFT JOIN users u ON u.id = CASE WHEN b.user_lo = ? THEN b.user_hi ELSE b.user_lo END
      WHERE b.user_lo = ? OR b.user_hi = ? ORDER BY b.clears DESC, b.best_floor DESC LIMIT 50`,
  ).bind(uid, uid, uid).all<{ clears: number; best_floor: number; best_rounds: number | null; alias: string | null }>();
  const cleared = await env.DB.prepare('SELECT floor FROM coop_tower_rewards WHERE user_id = ? ORDER BY floor').bind(uid).all<{ floor: number }>();
  const act = await env.DB.prepare(
    `SELECT i.code, i.floor, i.host_id, hu.alias AS host_alias, gu.alias AS guest_alias
       FROM coop_tower_invites i LEFT JOIN users hu ON hu.id = i.host_id LEFT JOIN users gu ON gu.id = i.guest_id
      WHERE (i.host_id = ? OR i.guest_id = ?) AND i.status = 'active' AND i.updated_at > ?
      ORDER BY i.updated_at DESC LIMIT 1`,
  ).bind(uid, uid, Date.now() - ACTIVE_FRESH_MS).first<{ code: string; floor: number; host_id: string; host_alias: string | null; guest_alias: string | null }>();
  const readyRows = await env.DB.prepare(
    `SELECT s.user_id AS uid FROM friends f
       JOIN coop_tower_seen s ON s.user_id = CASE WHEN f.requester_user_id = ? THEN f.recipient_user_id ELSE f.requester_user_id END
      WHERE f.status = 'accepted' AND (f.requester_user_id = ? OR f.recipient_user_id = ?) LIMIT 500`,
  ).bind(uid, uid, uid).all<{ uid: string }>();
  // W1456 — the picker: friends in the app now (online), and friends who opened the app in the last RECENT_DAYS (recent;
  // the rest are left out). Either list is absent when it could not be read, and the app then shows everyone as before.
  await touchPresence(env, uid);
  let online: string[] | undefined;
  let recent: string[] | undefined;
  const now = Date.now();
  const friendIds = `SELECT CASE WHEN f.requester_user_id = ? THEN f.recipient_user_id ELSE f.requester_user_id END AS uid
       FROM friends f WHERE f.status = 'accepted' AND (f.requester_user_id = ? OR f.recipient_user_id = ?) LIMIT 500`;
  try {
    const on = await env.DB.prepare(`SELECT x.uid FROM (${friendIds}) x JOIN coop_tower_seen s ON s.user_id = x.uid WHERE s.online_at > ?`)
      .bind(uid, uid, uid, now - ONLINE_MS).all<{ uid: string }>();
    online = (on.results || []).map((r) => String(r.uid));
  } catch { /* migration 0088 not applied */ }
  try {
    const cutDay = new Date(now - RECENT_DAYS * 86_400_000).toISOString().slice(0, 10);
    const rc = await env.DB.prepare(
      `SELECT x.uid FROM (${friendIds}) x
        WHERE EXISTS (SELECT 1 FROM app_opens a WHERE a.user_id = x.uid AND a.date_utc >= ?)
           OR EXISTS (SELECT 1 FROM coop_tower_seen s WHERE s.user_id = x.uid AND s.seen_at > ?)`,
    ).bind(uid, uid, uid, cutDay, now - RECENT_DAYS * 86_400_000).all<{ uid: string }>();
    recent = (rc.results || []).map((r) => String(r.uid));
  } catch { /* leave everyone in */ }
  // W1692 — the other hunters: in the app now, not a friend, no block either way, not in a fight, their switch on, and strong
  // enough together with you. Named by alias (never an id). Also your friends' power, for the pair's total beside each name.
  let hunters: Array<{ alias: string; tier: string | null; power: number }> | undefined;
  let friendPower: Record<string, number> | undefined;
  let myPower = 0;
  let invitesOn: boolean | undefined;
  try {
    const mySwitch = await env.DB.prepare('SELECT invites_off FROM coop_tower_seen WHERE user_id = ?').bind(uid).first<{ invites_off: number }>();
    invitesOn = !Number(mySwitch?.invites_off ?? 0);
    myPower = await storedPower(env, uid);
    const rows = await env.DB.prepare(
      `SELECT u.alias, p.rank_tier, p.combatant_json
         FROM coop_tower_seen s JOIN users u ON u.id = s.user_id JOIN public_profile_summary p ON p.user_id = s.user_id
        WHERE s.online_at > ? AND s.user_id <> ? AND s.invites_off = 0 AND p.combatant_json IS NOT NULL
          AND COALESCE(u.apple_sub, '') NOT LIKE 'sim_test_%'
          AND NOT EXISTS (SELECT 1 FROM friends f WHERE f.status = 'accepted' AND ((f.requester_user_id = ? AND f.recipient_user_id = s.user_id) OR (f.recipient_user_id = ? AND f.requester_user_id = s.user_id)))
          AND NOT EXISTS (SELECT 1 FROM board_blocks b WHERE (b.blocker_id = ? AND b.blocked_id = s.user_id) OR (b.blocker_id = s.user_id AND b.blocked_id = ?))
          AND NOT EXISTS (SELECT 1 FROM coop_tower_invites i WHERE (i.host_id = s.user_id OR i.guest_id = s.user_id) AND i.status = 'active' AND i.updated_at > ?)
        ORDER BY COALESCE(p.power, 0) DESC LIMIT 100`,
    ).bind(now - ONLINE_MS, uid, uid, uid, uid, uid, now - BUSY_FRESH_MS).all<{ alias: string | null; rank_tier: string | null; combatant_json: string }>();
    hunters = (rows.results || [])
      .map((r) => ({ alias: String(r.alias || ''), tier: r.rank_tier || null, power: shownPower(r.combatant_json) }))
      .filter((h) => h.alias && h.power > 0 && myPower + h.power >= gatePairMin(1))
      .sort((a, b) => b.power - a.power).slice(0, HUNTERS_MAX);
    const fp = await env.DB.prepare(`SELECT x.uid, p.combatant_json FROM (${friendIds}) x JOIN public_profile_summary p ON p.user_id = x.uid WHERE p.combatant_json IS NOT NULL`)
      .bind(uid, uid, uid).all<{ uid: string; combatant_json: string }>();
    friendPower = {};
    for (const r of fp.results || []) { const n = shownPower(r.combatant_json); if (n > 0) friendPower[String(r.uid)] = n; }
  } catch { /* migration 0094 not applied: friends only, as before */ }
  return jsonOk({
    ok: true,
    bestFloor: Number(prog?.best_floor ?? 0) || 0,
    clears: Number(prog?.clears ?? 0) || 0,
    bonds: (bondRows.results || []).map((r) => ({ alias: String(r.alias || 'Hunter'), level: Number(r.clears) || 0, bestFloor: Number(r.best_floor) || 0, bestRounds: r.best_rounds == null ? null : Number(r.best_rounds) })),
    cleared: (cleared.results || []).map((r) => Number(r.floor)),
    // recPower in the app's displayed POWER units (raw x10, as the Ascent header); recPowerRaw = the engine's number
    floors: COOP_FLOORS.map((f) => ({ floor: f.floor, name: f.name, twist: f.twist, tagline: f.tagline, recPower: Math.round(f.recPower * DISPLAY_POWER), recPowerRaw: f.recPower, pairMin: gatePairMin(f.floor), boss: !!f.boss })),
    active: act ? { code: act.code, floor: Number(act.floor), partner: String((act.host_id === uid ? act.guest_alias : act.host_alias) || '') } : null,
    ready: (readyRows.results || []).map((r) => String(r.uid)),
    ...(online ? { online } : {}),
    ...(recent ? { recent } : {}),
    ...(hunters ? { hunters } : {}),
    ...(friendPower ? { friendPower, myPower } : {}),
    ...(invitesOn === undefined ? {} : { invitesOn }),
    owned: await coopGateOwned(env, uid),
    loot: GATE_LOOT[1],
  });
}

// POST /v1/coop-tower/prefs { invites: boolean } -> { ok, invitesOn }   W1692 — may hunters who are not friends invite you
export async function handleCoopTowerPrefs(request: Request, env: Env, session: SessionPayload): Promise<Response> {
  const rl = await env.RL_PVP_WRITE.limit({ key: 'ctp:' + session.userId });
  if (!rl.success) return fail(429, 'RATE_LIMITED', 'Slow down.');
  const body: any = (await readJsonObject(request)) ?? {};
  if (typeof body.invites !== 'boolean') return fail(400, 'BAD_PREF', 'invites must be true or false');
  await env.DB.prepare(
    `INSERT INTO coop_tower_seen (user_id, seen_at, invites_off) VALUES (?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET invites_off = excluded.invites_off`,
  ).bind(session.userId, Date.now(), body.invites ? 0 : 1).run();
  return jsonOk({ ok: true, invitesOn: body.invites });
}

// GET /v1/coop-tower/board?limit=50 -> { ok, pairs: [{ rank, aliases: [a, b], bestFloor, rounds, me }] }  (aliases only)
export async function handleCoopTowerBoard(request: Request, env: Env, session: SessionPayload): Promise<Response> {
  const rl = await env.RL_HALL_READ.limit({ key: session.userId });
  if (!rl.success) return fail(429, 'RATE_LIMITED', 'Slow down.');
  const limit = Math.min(100, Math.max(1, parseInt(new URL(request.url).searchParams.get('limit') || '50', 10) || 50));
  const rows = await env.DB.prepare(
    `SELECT b.user_lo, b.user_hi, b.best_floor, b.best_rounds, ua.alias AS a, ub.alias AS b
       FROM coop_tower_bonds b JOIN users ua ON ua.id = b.user_lo JOIN users ub ON ub.id = b.user_hi
      WHERE b.best_floor > 0
      ORDER BY b.best_floor DESC, b.best_rounds ASC, b.best_at ASC LIMIT ?`,
  ).bind(limit).all<{ user_lo: string; user_hi: string; best_floor: number; best_rounds: number | null; a: string; b: string }>();
  const pairs = (rows.results || []).map((r, i) => ({
    rank: i + 1, aliases: [String(r.a || 'Hunter'), String(r.b || 'Hunter')], bestFloor: Number(r.best_floor) || 0,
    rounds: r.best_rounds == null ? null : Number(r.best_rounds), me: r.user_lo === session.userId || r.user_hi === session.userId,
  }));
  return jsonOk({ ok: true, pairs });
}

// GET /v1/coop-tower/ws?code=  (Upgrade: websocket) — auth exactly as /v1/pvp/ws (handlers/pvp.ts handlePvpWs).
export async function handleCoopTowerWs(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const code = codeOf(url.searchParams.get('code'));
  const offered = (request.headers.get('Sec-WebSocket-Protocol') || '').split(',').map((s) => s.trim());
  const fromProtocol = offered.find((s) => s.startsWith('jwt.'));
  const token = fromProtocol ? fromProtocol.slice(4) : (url.searchParams.get('token') || '');
  if (!CODE_RE.test(code)) return jsonError(400, 'NO_CODE', 'code required');
  let session: SessionPayload;
  try { session = await verifySessionJwt(token, env); } catch { return jsonError(401, 'INVALID_SESSION', 'bad token'); }
  const rl = await env.RL_PVP_ACTION.limit({ key: 'ws:' + session.userId });
  if (!rl.success) return jsonError(429, 'RATE_LIMITED', 'Slow down.');
  const liveness = await sessionLiveness(env, session);
  if (liveness === 'gone' || liveness === 'revoked') return jsonError(401, 'SESSION_REVOKED', 'Sign in again.');
  const stub = env.COOP.get(env.COOP.idFromName(code));
  const headers = new Headers(request.headers);
  headers.set('X-Coop-User', session.userId);
  headers.set('X-Coop-Alias', session.alias);
  return stub.fetch(new Request(url.toString(), { method: 'GET', headers }));
}
