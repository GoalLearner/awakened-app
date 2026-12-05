// ─────────────────────────────────────────────────────────────────────────
// coop-room.ts — the Co-op Tower room (Cloudflare Durable Object; docs/COOP_TOWER_SPEC.md §1, §2, §5).
//
// One instance per fight, addressed by idFromName(inviteCode). Two seats: 0 = the host (who invited), 1 = the invited
// friend. The room runs EVERY round with coop-core.js; phones only render the views and events it sends.
//
// Same design as MatchRoom (pvp/match-room.ts):
//   • HIBERNATION: no authoritative state in instance fields. One 'room' blob in storage; the live engine session is
//     REBUILT on demand by coopReplay(floor, hunters, seed, history, {bond}) — the engine is seeded and deterministic.
//   • Transport: hibernating WebSockets tagged by seat ('s0' / 's1') AND an HTTP fallback, both on the same logic.
//   • ONE alarm: the lobby's expiry, the round deadline, the both-gone abandonment check, a win-batch retry.
//   • Concurrency: every mutating path is load -> synchronous mutate -> the decisive save, with no non-storage await in
//     between (the input gate makes it atomic). D1 (the win batch, the invite index) only ever runs AFTER that save.
//
// Phases: lobby -> active -> ended | abandoned | cancelled.
//   A round resolves when both seats are ready: a seat is ready once it has LOCKED, or its hunter is down, or it is
//   AWAY (no socket and no HTTP call for 20 s, or it left) — an away hunter is played by the AI (coopAutoMove, given
//   the partner's visible pick) every round until they return. Never a forfeit. At the deadline (40 s; env
//   COOP_TURN_MS) a missing pick is the AI's; a picked-but-unlocked move stands. If BOTH are away the fight waits;
//   both gone 5 minutes (env COOP_ABANDON_MS) -> abandoned, no rewards. The host may cancel the lobby; the invited
//   friend may decline it.
//
// Co-op transparency (the client protocol, which supersedes spec §1's wording): the partner sees THAT you picked the
// moment you pick (`partner {picked:true}`), and WHAT (moveId + name) the moment you lock. A pick may change until it is
// locked; a lock is final. The AI standing in for a seat is given the partner's visible (locked) pick. One exception
// (W1457): a Cover or Hold shows at once (`partner {guard}`), since it takes the partner's own guard off the table.
// ─────────────────────────────────────────────────────────────────────────
import type { Env } from '../env';
import {
  COOP_FLOORS, coopReplay, coopLegalMoves, coopAutoMove, coopResolveRound, coopView, coopResult,
  coopSanitize, coopIsGuard,
} from './coop-core.js';
import type { CoopSession, CoopPick, CoopEvent, CoopHunterIndex, CoopHunterInput } from './coop-core.js';
import { persistWin, setInviteStatus, coopTowerNoReward, type CoopTowerReward } from './coop-tower-db';

const TURN_MS = 40_000;               // a round's deadline (spec §1)
const ABANDON_MS = 5 * 60_000;        // both hunters gone this long -> abandoned (spec §5)
export const COOP_LOBBY_MS = 15 * 60_000;   // an unanswered invite closes
const PRESENT_MS = 20_000;            // an HTTP-only hunter counts as here this long after their last call
const HTTP_STAMP_MS = 5_000;          // an HTTP call re-stamps presence at most this often (one storage write)
const PING_SAVE_MS = 15_000;          // W1040's rule: a heartbeat writes at most every 15 s
const RESYNC_MS = 2_000;              // W1075's rule: one resync every two seconds
const FRAME_MAX = 4096;               // W1075: a frame is a few dozen bytes
const ACT_BURST = 16, ACT_WINDOW_MS = 4_000;   // pick / lock frames per seat per window (a pick-spam loop is a write + a broadcast each)
const PERSIST_TRIES = 5, PERSIST_RETRY_MS = 15_000;

export type Seat = 0 | 1;
type Phase = 'lobby' | 'active' | 'ended' | 'abandoned' | 'cancelled';
interface SeatInfo { userId: string; alias: string; combatant: CoopHunterInput }
/** The engine's co-op clamps (coopSanitize: own-key weapon, 300 a stat, 1,500 in all; PvP's 120 / 480 would cut a maxed
 *  hunter to about 73% against the fixed gates), plus the Co-op Gates bag (a list of supply ids; coop-core's _sanitizeBag
 *  clamps it: 5 slots, known supplies, one Full Restore, one revive item). */
const clampBuild = (raw: unknown): CoopHunterInput => {
  const c = coopSanitize(raw) as CoopHunterInput;
  const bag = raw && typeof raw === 'object' ? (raw as { bag?: unknown }).bag : null;
  if (Array.isArray(bag)) (c as { bag?: string[] }).bag = bag.slice(0, 40).map((x) => String(x));
  return c;
};
export interface CoopRoomState {
  v: 1;
  code: string;
  fightId: string;
  floor: number;
  seed: number;
  bond: number;                                  // the pair's Bond when the fight began (Link starts at 10/20/30)
  phase: Phase;
  reason: string | null;                         // cancelled | declined | expired | abandoned | won | lost | capped
  seats: [SeatInfo, SeatInfo | null];
  guestId: string;
  guestAlias: string;
  history: Array<[CoopPick | null, CoopPick | null]>;   // the engine's normalized picks, one pair per resolved round
  round: number;                                 // the open (unresolved) round, 1-based
  picks: [CoopPick | null, CoopPick | null];
  locked: [boolean, boolean];
  auto: [boolean, boolean];                      // the AI played this seat in the last resolved round
  deadlineMs: number | null;
  connected: [boolean, boolean];                 // a live socket
  left: [boolean, boolean];                      // walked away (leave); undone by any return
  lastSeen: [number, number];
  httpSeen: [number, number];
  createdAt: number;
  startedAt: number | null;
  endedAt: number | null;
  result: { won: boolean; rounds: number; capped: boolean } | null;
  rewards: [CoopTowerReward, CoopTowerReward] | null;
  bondAfter: number | null;
  persisted: boolean;                            // the end is settled (the win batch ran, or nothing was owed)
  persistTries: number;
  // W1456 — the invited friend, as the waiting host sees it: their app has the invite (delivered), their card was on screen
  // (seen), they tapped JOIN and are packing supplies (packing). Absent on rooms made before W1456.
  guestDeliveredAt?: number | null;
  guestSeenAt?: number | null;
  guestPackingAt?: number | null;
}

function hex(n: number): string {
  const b = crypto.getRandomValues(new Uint8Array(n));
  let s = '';
  for (let i = 0; i < n; i++) s += b[i].toString(16).padStart(2, '0');
  return s;
}
const tagOf = (s: Seat) => 's' + s;
const seatOfTag = (t: string | undefined): Seat | null => (t === 's0' ? 0 : t === 's1' ? 1 : null);

export class CoopRoom {
  state: DurableObjectState;
  env: Env;
  pingSavedAt = 0;
  resyncAt = 0;
  burst: [{ t: number; n: number }, { t: number; n: number }] = [{ t: 0, n: 0 }, { t: 0, n: 0 }];

  constructor(state: DurableObjectState, env: Env) {
    this.state = state;
    this.env = env;
  }

  // ── persistence ──
  async load(): Promise<CoopRoomState | null> { return (await this.state.storage.get<CoopRoomState>('room')) ?? null; }
  async save(m: CoopRoomState): Promise<void> { await this.state.storage.put('room', m); }
  turnMs(): number { return Number(this.env.COOP_TURN_MS) || TURN_MS; }
  abandonMs(): number { return Number(this.env.COOP_ABANDON_MS) || ABANDON_MS; }

  /** The live engine session (replay). Null in the lobby. */
  rebuild(m: CoopRoomState): CoopSession | null {
    if (!m.seats[1]) return null;
    return coopReplay(m.floor, [m.seats[0].combatant, m.seats[1].combatant], m.seed, m.history, { bond: m.bond });
  }

  // ── presence ──
  seatOf(m: CoopRoomState, userId: string): Seat | null {
    if (m.seats[0] && m.seats[0].userId === userId) return 0;
    if (m.seats[1] && m.seats[1].userId === userId) return 1;
    return null;
  }
  isAway(m: CoopRoomState, s: Seat, now = Date.now()): boolean {
    if (m.left[s]) return true;
    if (m.connected[s]) return false;
    return now - (m.httpSeen[s] || 0) > PRESENT_MS;
  }
  bothAway(m: CoopRoomState, now = Date.now()): boolean { return this.isAway(m, 0, now) && this.isAway(m, 1, now); }
  goneAt(m: CoopRoomState): number { return Math.max(m.lastSeen[0] || 0, m.lastSeen[1] || 0, m.httpSeen[0] || 0, m.httpSeen[1] || 0, m.startedAt || 0); }
  /** A seat is heard from (an HTTP call or a socket). Returns true when the record changed and must be saved. */
  markHere(m: CoopRoomState, s: Seat, viaHttp: boolean): boolean {
    const now = Date.now();
    let dirty = false;
    const wasAway = m.phase === 'active' && this.isAway(m, s, now);
    const bothWere = m.phase === 'active' && this.bothAway(m, now);
    if (m.left[s]) { m.left[s] = false; dirty = true; }
    if (viaHttp && now - (m.httpSeen[s] || 0) >= HTTP_STAMP_MS) { m.httpSeen[s] = now; dirty = true; }
    if (wasAway) { m.lastSeen[s] = now; dirty = true; }
    // a fight that waited with nobody here gets a fresh round timer when someone comes back
    if (bothWere && m.phase === 'active') { this.armDeadline(m); dirty = true; }
    return dirty;
  }

  // ── the alarm ──
  armDeadline(m: CoopRoomState): void { m.deadlineMs = Date.now() + this.turnMs(); }
  nextAlarm(m: CoopRoomState, now = Date.now()): number | null {
    if (m.phase === 'lobby') return m.createdAt + COOP_LOBBY_MS;
    if (m.phase === 'active') {
      // nobody here: the round timer is paused (a return re-arms it), only the abandonment check is pending
      if (this.bothAway(m, now)) return Math.max(now + 1000, this.goneAt(m) + this.abandonMs());
      return m.deadlineMs;
    }
    if (m.phase === 'ended' && !m.persisted && m.persistTries < PERSIST_TRIES) return now + PERSIST_RETRY_MS;
    return null;
  }
  async schedule(m: CoopRoomState): Promise<void> {
    const at = this.nextAlarm(m);
    if (at == null) await this.state.storage.deleteAlarm();
    else await this.state.storage.setAlarm(at);
  }

  // ── HTTP entry ──
  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') === 'websocket') return this.handleUpgrade(request);
    const url = new URL(request.url);
    const action = url.searchParams.get('action') || '';
    const userId = request.headers.get('X-Coop-User') || '';
    const alias = request.headers.get('X-Coop-Alias') || '';
    if (!userId) return json({ ok: false, code: 'NO_AUTH' }, 401);
    let body: any = {};
    try { body = (await request.json()) || {}; } catch { /* GET */ }
    if (!body || typeof body !== 'object') body = {};
    switch (action) {
      case 'create': return json(await this.doCreate(userId, alias, body));
      case 'join':   return json(await this.doJoin(userId, alias, body));
      case 'state':  return json(await this.doState(userId));
      case 'pick':   return json(await this.doPick(userId, body, true));
      case 'lock':   return json(await this.doLock(userId, body, true));
      case 'leave':  return json(await this.doLeave(userId));
      case 'guest':  return json(await this.doGuest(userId, body));
      default:       return json({ ok: false, code: 'BAD_ACTION' }, 400);
    }
  }

  /** The host opens the room. The worker has already checked the friendship, blocks, the floor gate and the build. */
  async doCreate(userId: string, alias: string, body: any): Promise<any> {
    const existing = await this.load();
    if (existing) {
      if (existing.seats[0].userId !== userId) return { ok: false, code: 'CODE_TAKEN' };
      return { ok: true, code: existing.code, view: this.viewFor(existing, 0, this.rebuild(existing)) };   // idempotent
    }
    const floor = Number(body.floor);
    if (!Number.isInteger(floor) || floor < 1 || floor > COOP_FLOORS.length) return { ok: false, code: 'BAD_FLOOR' };
    const guestId = String(body.guestId || '');
    if (!guestId || guestId === userId) return { ok: false, code: 'BAD_GUEST' };
    const now = Date.now();
    const m: CoopRoomState = {
      v: 1, code: String(body.code || ''), fightId: hex(12), floor,
      seed: crypto.getRandomValues(new Uint32Array(1))[0] >>> 0,
      bond: Math.max(0, Math.floor(Number(body.bond) || 0)),
      phase: 'lobby', reason: null,
      seats: [{ userId, alias, combatant: clampBuild(body.combatant) }, null],
      guestId, guestAlias: String(body.guestAlias || '').slice(0, 40),
      history: [], round: 1, picks: [null, null], locked: [false, false], auto: [false, false], deadlineMs: null,
      connected: [false, false], left: [false, false], lastSeen: [now, 0], httpSeen: [now, 0],
      createdAt: now, startedAt: null, endedAt: null, result: null, rewards: null, bondAfter: null, persisted: false, persistTries: 0,
    };
    await this.save(m);
    await this.schedule(m);
    return { ok: true, code: m.code, view: this.viewFor(m, 0, null) };
  }

  /** Only the invited friend takes seat 1. */
  async doJoin(userId: string, alias: string, body: any): Promise<any> {
    const m = await this.load();
    if (!m) return { ok: false, code: 'NO_ROOM' };
    if (m.seats[1] && m.seats[1].userId === userId) return { ok: true, code: m.code, view: this.viewFor(m, 1, this.rebuild(m)) };   // idempotent
    if (m.seats[0].userId === userId) return { ok: false, code: 'ALREADY_IN_ROOM' };
    if (userId !== m.guestId) return { ok: false, code: 'ROOM_FULL' };   // only the invited friend
    if (m.phase !== 'lobby') return { ok: false, code: m.phase === 'active' ? 'ROOM_FULL' : 'EXPIRED' };
    const now = Date.now();
    m.seats[1] = { userId, alias: alias || m.guestAlias, combatant: clampBuild(body.combatant) };
    m.phase = 'active';
    m.startedAt = now;
    m.httpSeen[1] = now; m.lastSeen[1] = now;
    this.armDeadline(m);
    await this.save(m);
    await this.schedule(m);
    const sess = this.rebuild(m);
    this.broadcast(m, (s) => ({ type: 'state', view: this.viewFor(m, s, sess) }));
    await setInviteStatus(this.env, m.code, 'active');
    return { ok: true, code: m.code, view: this.viewFor(m, 1, sess) };
  }

  async doState(userId: string): Promise<any> {
    const m = await this.load();
    if (!m) return { ok: false, code: 'NO_ROOM' };
    const s = this.seatOf(m, userId);
    if (s == null) return { ok: false, code: 'NOT_PARTICIPANT' };
    if ((m.phase === 'active' || m.phase === 'lobby') && this.markHere(m, s, true)) {
      await this.save(m);
      await this.schedule(m);
      this.sendPartner(m, s, null);
    }
    const sess = this.rebuild(m);
    const view = this.viewFor(m, s, sess);
    return { ok: true, code: m.code, view, end: view.end || null };
  }

  /** A pick for the open round (changeable until locked). Validated against coopLegalMoves. */
  async doPick(userId: string, body: any, viaHttp: boolean): Promise<any> {
    const m = await this.load();
    if (!m) return { ok: false, code: 'NO_ROOM' };
    const s = this.seatOf(m, userId);
    if (s == null) return { ok: false, code: 'NOT_PARTICIPANT' };
    if (m.phase !== 'active') return { ok: false, code: 'NOT_ACTIVE', phase: m.phase };
    if (Number(body.round) !== m.round) return { ok: false, code: 'STALE_ROUND', round: m.round };
    if (m.locked[s]) return { ok: false, code: 'LOCKED', round: m.round };
    const sess = this.rebuild(m);
    if (!sess || sess.done) return { ok: false, code: 'NOT_ACTIVE' };
    if (!sess.hunters[s].alive) return { ok: false, code: 'DOWN' };
    const moveId = typeof body.moveId === 'string' ? body.moveId.slice(0, 40) : '';
    const legal = coopLegalMoves(sess, s as CoopHunterIndex).find((x) => x.id === moveId);
    if (!legal) return { ok: false, code: 'ILLEGAL_MOVE', round: m.round };
    // W1457 — one guard at a time: your partner has picked Cover or Hold this round (locked or not), so you are guarded
    const o = (1 - s) as Seat, theirs = m.picks[o];
    if (coopIsGuard(moveId) && theirs && coopIsGuard(theirs.moveId) && sess.hunters[o].alive) return { ok: false, code: 'PARTNER_GUARDS', round: m.round };
    let target: string | undefined;
    if (body.target != null && body.target !== '') {
      const t = String(body.target);
      if (!legal.targets || legal.targets.indexOf(t) === -1) return { ok: false, code: 'BAD_TARGET', round: m.round };
      target = t;
    }
    m.picks[s] = target ? { moveId, target } : { moveId };
    this.markHere(m, s, viaHttp);
    m.lastSeen[s] = Date.now();
    await this.save(m);
    this.sendPartner(m, s, sess);
    return { ok: true, view: this.viewFor(m, s, sess) };
  }

  /** Lock the pick (final). Resolves the round when the partner is ready too. */
  async doLock(userId: string, body: any, viaHttp: boolean): Promise<any> {
    const m = await this.load();
    if (!m) return { ok: false, code: 'NO_ROOM' };
    const s = this.seatOf(m, userId);
    if (s == null) return { ok: false, code: 'NOT_PARTICIPANT' };
    if (m.phase !== 'active') return { ok: false, code: 'NOT_ACTIVE', phase: m.phase };
    if (Number(body.round) !== m.round) return { ok: false, code: 'STALE_ROUND', round: m.round };
    if (!m.picks[s]) return { ok: false, code: 'NO_PICK', round: m.round };
    const sess = this.rebuild(m);
    if (!sess || sess.done) return { ok: false, code: 'NOT_ACTIVE' };
    if (m.locked[s]) return { ok: true, view: this.viewFor(m, s, sess) };   // a double lock is the same lock
    m.locked[s] = true;
    this.markHere(m, s, viaHttp);
    m.lastSeen[s] = Date.now();
    if (await this.resolveIfReady(m, sess, false)) return { ok: true, view: this.viewFor(m, s, sess) };
    await this.save(m);
    this.sendPartner(m, s, sess);
    return { ok: true, view: this.viewFor(m, s, sess) };
  }

  /** W1456 — the invited friend's progress toward the fight, for the waiting host: 'delivered' (their app fetched the
   *  invite), 'seen' (their card is on screen), 'packing' (they tapped JOIN), 'unpacked' (they backed out of packing). Only
   *  the invited friend, only in the lobby. Answers the room's phase either way, so a friend whose host cancelled knows. */
  async doGuest(userId: string, body: any): Promise<any> {
    const m = await this.load();
    if (!m) return { ok: false, code: 'NO_ROOM' };
    if (userId !== m.guestId) return { ok: false, code: 'NOT_PARTICIPANT' };
    const out = () => ({ ok: true, phase: m.phase, reason: m.reason, hostAlias: m.seats[0].alias, createdAt: m.createdAt, expiresAt: m.createdAt + COOP_LOBBY_MS });
    if (m.phase !== 'lobby') return out();
    const now = Date.now();
    const st = String(body && body.status || '');
    let changed = false;
    if (st === 'delivered' && !m.guestDeliveredAt) { m.guestDeliveredAt = now; changed = true; }
    else if (st === 'seen' && !m.guestSeenAt) { m.guestSeenAt = now; m.guestDeliveredAt = m.guestDeliveredAt || now; changed = true; }
    else if (st === 'packing' && !m.guestPackingAt) { m.guestPackingAt = now; m.guestSeenAt = m.guestSeenAt || now; m.guestDeliveredAt = m.guestDeliveredAt || now; changed = true; }
    else if (st === 'unpacked' && m.guestPackingAt) { m.guestPackingAt = null; changed = true; }
    if (changed) {
      await this.save(m);
      this.sendTo(0, { type: 'state', view: this.viewFor(m, 0, null) });
    }
    return out();
  }

  /** Lobby: the host cancels / the friend declines. Fight: walk away (the AI plays the seat until you come back). */
  async doLeave(userId: string): Promise<any> {
    const m = await this.load();
    if (!m) return { ok: false, code: 'NO_ROOM' };
    const s = this.seatOf(m, userId);
    const invitee = s == null && m.phase === 'lobby' && userId === m.guestId;
    if (s == null && !invitee) return { ok: false, code: 'NOT_PARTICIPANT' };
    if (m.phase === 'lobby') {
      m.phase = 'cancelled';
      m.reason = invitee ? 'declined' : 'cancelled';
      m.endedAt = Date.now();
      await this.save(m);
      await this.schedule(m);
      this.broadcast(m, (x) => ({ type: 'state', view: this.viewFor(m, x, null) }));
      await setInviteStatus(this.env, m.code, 'closed', m.reason);   // W1456 — cancelled (the host) | declined (the friend)
      return { ok: true, view: this.viewFor(m, invitee ? 1 : (s as Seat), null) };
    }
    if (m.phase !== 'active') return { ok: true, view: this.viewFor(m, s as Seat, this.rebuild(m)) };
    const seat = s as Seat;
    m.left[seat] = true;
    m.lastSeen[seat] = Date.now();
    if (m.left[0] && m.left[1]) { await this.abandon(m); return { ok: true, view: this.viewFor(m, seat, this.rebuild(m)) }; }
    const sess = this.rebuild(m);
    if (await this.resolveIfReady(m, sess, false)) return { ok: true, view: this.viewFor(m, seat, sess) };
    await this.save(m);
    await this.schedule(m);
    this.sendPartner(m, seat, sess);
    return { ok: true, view: this.viewFor(m, seat, sess) };
  }

  // ── the round ──
  /**
   * Resolve the open round if both seats are ready (or `force`: the deadline). Saves and broadcasts when it resolves.
   * Returns true when the round resolved.
   */
  async resolveIfReady(m: CoopRoomState, sess: CoopSession | null, force: boolean): Promise<boolean> {
    if (m.phase !== 'active' || !sess || sess.done) return false;
    const now = Date.now();
    const away = [this.isAway(m, 0, now), this.isAway(m, 1, now)];
    if (away[0] && away[1]) return false;   // nobody is here: the fight waits (abandoned after 5 minutes)
    const up = [sess.hunters[0].alive, sess.hunters[1].alive];
    for (const i of [0, 1] as Seat[]) if (up[i] && !m.locked[i] && !away[i] && !force) return false;
    const picks: [CoopPick | null, CoopPick | null] = [null, null];
    const auto: [boolean, boolean] = [false, false];
    for (const i of [0, 1] as Seat[]) if (up[i] && m.picks[i]) picks[i] = m.picks[i];
    const fill = (i: Seat) => {
      const po = m.picks[(1 - i) as Seat];   // the partner's VISIBLE pick: a locked one, or a guard (W1457)
      const vis = po && (m.locked[(1 - i) as Seat] || coopIsGuard(po.moveId)) ? po : null;
      // the AI spends only the cheap supplies (Food, Healing Potion, Revive) for a hunter who is away or out of time
      picks[i] = coopAutoMove(sess, i as CoopHunterIndex, { partner: vis ? { moveId: vis.moveId } : null, safeItems: true });
      auto[i] = true;
    };
    for (const i of [0, 1] as Seat[]) if (up[i] && !picks[i]) fill(i);
    const resolvedRound = m.round;
    let r = coopResolveRound(sess, picks);
    if (!r.ok) {
      // a human pick that cannot stand (it was validated when made, so this is a guard, not a path): the AI plays it
      for (const i of [0, 1] as Seat[]) if (up[i] && !auto[i]) fill(i);
      r = coopResolveRound(sess, picks);
      if (!r.ok) return false;
    }
    const events: CoopEvent[] = r.events;
    m.history.push(sess.history[sess.history.length - 1]);
    m.round = sess.round;
    m.picks = [null, null];
    m.locked = [false, false];
    m.auto = auto;
    if (sess.done) {
      const res = coopResult(sess);
      m.phase = 'ended';
      m.reason = res.won ? 'won' : res.capped ? 'capped' : 'lost';
      m.result = { won: res.won, rounds: res.rounds, capped: res.capped };
      m.deadlineMs = null;
      m.endedAt = now;
      if (!res.won) { m.rewards = [coopTowerNoReward(m.floor), coopTowerNoReward(m.floor)]; m.bondAfter = m.bond; m.persisted = true; }   // a loss owes nothing
      await this.save(m);
      await this.schedule(m);
      this.broadcast(m, (s) => ({ type: 'round', round: resolvedRound, events, view: this.viewFor(m, s, sess) }));
      await this.settle(m);
      return true;
    }
    this.armDeadline(m);
    await this.save(m);
    await this.schedule(m);
    this.broadcast(m, (s) => ({ type: 'round', round: resolvedRound, events, view: this.viewFor(m, s, sess) }));
    return true;
  }

  /** After the end is saved: the invite index, the win batch (retried by the alarm), then the end frame. */
  async settle(m: CoopRoomState): Promise<void> {
    await setInviteStatus(this.env, m.code, 'closed', 'ended');
    if (!m.persisted && m.result && m.result.won) {
      for (let k = 0; k < 2 && !m.persisted; k++) await this.persistOnce(m);
      if (!m.persisted) {
        m.persistTries += 2;
        await this.save(m);
        await this.schedule(m);
        return;   // the end frame waits for the batch (the app pays from it once, by room code)
      }
    }
    this.broadcast(m, (s) => ({ type: 'end', ...this.endFor(m, s) }));
  }
  async persistOnce(m: CoopRoomState): Promise<void> {
    if (!m.seats[1] || !m.result) return;
    try {
      const r = await persistWin(this.env, {
        fightId: m.fightId, code: m.code, floor: m.floor, rounds: m.result.rounds,
        users: [m.seats[0].userId, m.seats[1].userId], now: m.endedAt || Date.now(),
      });
      m.rewards = r.rewards;
      m.bondAfter = r.bond;
      m.persisted = true;
      await this.save(m);
      await this.schedule(m);
    } catch (e) {
      console.error('coop-tower: win batch failed', e instanceof Error ? e.message : e);
    }
  }

  async abandon(m: CoopRoomState): Promise<void> {
    m.phase = 'abandoned';
    m.reason = 'abandoned';
    m.deadlineMs = null;
    m.endedAt = Date.now();
    m.rewards = [coopTowerNoReward(m.floor), coopTowerNoReward(m.floor)];
    m.bondAfter = m.bond;
    m.persisted = true;
    await this.save(m);
    await this.schedule(m);
    const sess = this.rebuild(m);
    this.broadcast(m, (s) => ({ type: 'state', view: this.viewFor(m, s, sess) }));
    await setInviteStatus(this.env, m.code, 'closed', 'abandoned');
  }

  async alarm(): Promise<void> {
    const m = await this.load();
    if (!m) return;
    const now = Date.now();
    if (m.phase === 'lobby') {
      if (now >= m.createdAt + COOP_LOBBY_MS - 500) {
        m.phase = 'cancelled'; m.reason = 'expired'; m.endedAt = now;
        await this.save(m);
        await this.schedule(m);
        this.broadcast(m, (s) => ({ type: 'state', view: this.viewFor(m, s, null) }));
        await setInviteStatus(this.env, m.code, 'closed', 'expired');
      } else await this.schedule(m);
      return;
    }
    if (m.phase === 'ended') {
      if (!m.persisted && m.result && m.result.won && m.persistTries < PERSIST_TRIES) {
        m.persistTries += 1;
        await this.save(m);
        await this.persistOnce(m);
        if (m.persisted || m.persistTries >= PERSIST_TRIES) {
          if (!m.persisted) { m.rewards = [coopTowerNoReward(m.floor), coopTowerNoReward(m.floor)]; m.bondAfter = m.bond; m.persisted = true; await this.save(m); }   // give up: the end still goes out
          await this.schedule(m);
          this.broadcast(m, (s) => ({ type: 'end', ...this.endFor(m, s) }));
        } else await this.schedule(m);
      }
      return;
    }
    if (m.phase !== 'active') return;
    if (this.bothAway(m, now)) {
      if (now - this.goneAt(m) >= this.abandonMs() - 500) { await this.abandon(m); return; }
      await this.schedule(m);
      return;
    }
    if (m.deadlineMs && now < m.deadlineMs - 500) { await this.schedule(m); return; }
    // the deadline: whoever has not picked is picked for (the AI, given the partner's visible pick)
    const sess = this.rebuild(m);
    if (!(await this.resolveIfReady(m, sess, true))) { this.armDeadline(m); await this.save(m); await this.schedule(m); }
  }

  // ── WebSocket (hibernatable) ──
  async handleUpgrade(request: Request): Promise<Response> {
    const userId = request.headers.get('X-Coop-User') || '';
    const m = await this.load();
    if (!m) return json({ ok: false, code: 'NO_ROOM' }, 404);
    const s = this.seatOf(m, userId);
    if (s == null) return json({ ok: false, code: 'NOT_PARTICIPANT' }, 403);
    const pair = new WebSocketPair();
    const client = pair[0], server = pair[1];
    this.state.acceptWebSocket(server, [tagOf(s), userId]);
    this.markHere(m, s, false);
    m.connected[s] = true;
    m.lastSeen[s] = Date.now();
    await this.save(m);
    await this.schedule(m);
    const sess = this.rebuild(m);
    try { server.send(JSON.stringify({ type: 'state', view: this.viewFor(m, s, sess) })); } catch { /* */ }
    this.sendPartner(m, s, sess);
    // W1078 — a client that offered subprotocols must hear one back; only the name is echoed, never jwt.<token>.
    const offered = (request.headers.get('Sec-WebSocket-Protocol') || '').split(',').map((x) => x.trim());
    const headers: Record<string, string> = offered.includes('awakened') ? { 'Sec-WebSocket-Protocol': 'awakened' } : {};
    return new Response(null, { status: 101, webSocket: client, headers });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const tags = this.state.getTags(ws);
    const s = seatOfTag(tags[0]);
    const userId = tags[1] || '';
    if (s == null) return;
    if (typeof message !== 'string' || message.length > FRAME_MAX) return;
    let msg: any;
    try { msg = JSON.parse(message); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    const send = (o: unknown) => { try { ws.send(JSON.stringify(o)); } catch { /* */ } };
    if (msg.type === 'ping') {
      send({ type: 'pong' });
      const t = Date.now();
      if (t - this.pingSavedAt >= PING_SAVE_MS) {
        this.pingSavedAt = t;
        const m = await this.load();
        if (m) { m.lastSeen[s] = t; m.connected[s] = true; await this.save(m); }
      }
      return;
    }
    if (msg.type === 'resync') {
      const t = Date.now();
      if (t - this.resyncAt < RESYNC_MS) return;
      this.resyncAt = t;
      const m = await this.load();
      if (!m) return;
      const sess = this.rebuild(m);
      const view = this.viewFor(m, s, sess);
      send({ type: 'state', view });
      if (view.partner) send({ type: 'partner', round: m.round, ...view.partner });
      if (view.end) send({ type: 'end', ...view.end });
      return;
    }
    if (msg.type === 'pick' || msg.type === 'lock') {
      const b = this.burst[s], t = Date.now();
      if (t - b.t > ACT_WINDOW_MS) { b.t = t; b.n = 0; }
      if (++b.n > ACT_BURST) { send({ type: 'error', code: 'RATE_LIMITED' }); return; }
      const r = msg.type === 'pick'
        ? await this.doPick(userId, { round: msg.round, moveId: msg.moveId, target: msg.target }, false)
        : await this.doLock(userId, { round: msg.round }, false);
      if (!r.ok) send({ type: 'error', code: r.code, round: r.round });
      return;
    }
    if (msg.type === 'leave') { await this.doLeave(userId); return; }
    // anything else is ignored (W1075: an unknown frame never writes)
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    const s = seatOfTag(this.state.getTags(ws)[0]);
    if (s == null) return;
    const others = this.state.getWebSockets(tagOf(s)).filter((x) => x !== ws);
    if (others.length) return;
    const m = await this.load();
    if (!m) return;
    m.connected[s] = false;
    m.httpSeen[s] = 0;              // the socket is gone: away until it polls or reconnects
    m.lastSeen[s] = Date.now();
    if (m.phase === 'active') {
      const sess = this.rebuild(m);
      if (await this.resolveIfReady(m, sess, false)) return;   // the partner was locked and waiting: the AI plays this seat now
      await this.save(m);
      await this.schedule(m);
      this.sendPartner(m, s, sess);
      return;
    }
    await this.save(m);
  }
  async webSocketError(ws: WebSocket): Promise<void> { await this.webSocketClose(ws); }

  // ── frames ──
  sendTo(s: Seat, payload: unknown): void {
    const data = JSON.stringify(payload);
    for (const ws of this.state.getWebSockets(tagOf(s))) { try { ws.send(data); } catch { /* */ } }
  }
  broadcast(m: CoopRoomState, make: (s: Seat) => unknown): void { this.sendTo(0, make(0)); this.sendTo(1, make(1)); }
  /** Tell the OTHER seat what seat `s` is doing (its pick, its lock, whether it is here). */
  sendPartner(m: CoopRoomState, s: Seat, sess: CoopSession | null): void {
    if (m.phase !== 'active' && m.phase !== 'lobby') return;
    const o = (1 - s) as Seat;
    this.sendTo(o, { type: 'partner', round: m.round, ...this.partnerInfo(m, s, sess) });
  }
  /** Seat `s` as its partner sees it: picked / locked / here; the move (moveId, name, target) only once it is LOCKED. */
  partnerInfo(m: CoopRoomState, s: Seat, sess: CoopSession | null): { picked: boolean; locked: boolean; moveId?: string; name?: string; target?: string; connected: boolean; auto: boolean; guard?: string } {
    const p = m.picks[s];
    const out: { picked: boolean; locked: boolean; moveId?: string; name?: string; target?: string; connected: boolean; auto: boolean; guard?: string } =
      { picked: !!p, locked: !!m.locked[s], connected: !this.isAway(m, s), auto: !!m.auto[s] };
    if (p && coopIsGuard(p.moveId)) out.guard = p.moveId;   // W1457 — a guard shows before the lock: the partner's own Cover / Hold waits
    if (p && m.locked[s]) {
      out.moveId = p.moveId;
      if (p.target) out.target = String(p.target);
      if (sess && !sess.done) {
        const lm = coopLegalMoves(sess, s as CoopHunterIndex).find((x) => x.id === p.moveId);
        if (lm) out.name = lm.name;
      }
    }
    return out;
  }
  endFor(m: CoopRoomState, s: Seat): any {
    const won = !!(m.result && m.result.won);
    return {
      won, rounds: m.result ? m.result.rounds : m.history.length, floor: m.floor, capped: !!(m.result && m.result.capped), reason: m.reason,
      rewards: (m.rewards && m.rewards[s]) || coopTowerNoReward(m.floor),
      bond: { level: m.bondAfter != null ? m.bondAfter : m.bond, gained: won && m.bondAfter != null && m.bondAfter > m.bond ? 1 : 0 },
    };
  }

  /** The full view for one seat: the engine's view + the room (phase, seat, deadline, picks, partner, legal moves, end). */
  viewFor(m: CoopRoomState, s: Seat, sess: CoopSession | null): any {
    const fd = COOP_FLOORS[m.floor - 1];
    const base = {
      code: m.code, phase: m.phase, reason: m.reason, floor: m.floor, you: s, round: m.round,
      deadlineMs: m.phase === 'active' ? m.deadlineMs : null, turnMs: this.turnMs(), startBond: m.bond,
    };
    const seatAlias = (i: Seat) => (i === 0 ? m.seats[0].alias : (m.seats[1] ? m.seats[1].alias : m.guestAlias));
    if (!sess) {
      return {
        ...base, name: fd.name, art: fd.art, twist: fd.twist, tagline: fd.tagline, boss: !!fd.boss,
        hunters: [0, 1].map((i) => ({ seat: i, id: 'h' + i, alias: seatAlias(i as Seat), name: i === 0 ? m.seats[0].combatant.name : (m.seats[1] ? m.seats[1].combatant.name : ''), joined: !!m.seats[i], connected: !!m.connected[i] })),
        foes: [], intent: [], moves: [], mine: null, partner: null, end: null, done: m.phase !== 'lobby',
        // W1456 — the waiting screen: how long the invite stays open, and how far the invited friend has got
        invite: { createdAt: m.createdAt, expiresAt: m.createdAt + COOP_LOBBY_MS, deliveredAt: m.guestDeliveredAt || null, seenAt: m.guestSeenAt || null, packingAt: m.guestPackingAt || null },
      };
    }
    const v = coopView(sess);
    const hunters = v.hunters.map((h, i) => ({ ...h, seat: i, alias: seatAlias(i as Seat), connected: !this.isAway(m, i as Seat), auto: !!m.auto[i] }));
    const live = m.phase === 'active' && !sess.done;
    const mine = m.picks[s] ? { ...m.picks[s]!, locked: !!m.locked[s] } : null;
    const settled = m.phase === 'ended' && m.persisted;
    const end = settled ? this.endFor(m, s) : (m.phase === 'abandoned' ? this.endFor(m, s) : null);
    return {
      ...v, ...base, hunters,
      moves: live ? coopLegalMoves(sess, s as CoopHunterIndex) : [],
      mine, partner: this.partnerInfo(m, (1 - s) as Seat, sess), end,
    };
  }
}

function json(obj: unknown, status = 200): Response {
  return new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json' } });
}
