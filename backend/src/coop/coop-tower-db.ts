// ─────────────────────────────────────────────────────────────────────────
// coop-tower-db.ts — the Co-op Tower's D1 side (docs/COOP_TOWER_SPEC.md §5, migration 0087).
//
// One writer: the CoopRoom Durable Object, once, when a fight is WON (persistWin). Everything a win changes goes in one
// D1 batch (one transaction) guarded by the clear row: it is INSERT OR IGNOREd by the fight's id with applied = 0, every
// other statement only acts WHERE that row is still unapplied, and the last statement flips applied = 1. A batch that
// runs twice (an alarm retry after a lost reply, a replayed end) therefore changes nothing the second time: no second
// clear, no second Bond, no second reward. Rewards are once per hunter per floor anyway (their primary key).
// ─────────────────────────────────────────────────────────────────────────
import type { Env } from '../env';

/** A gate's XP tier for the app's boss XP table (app.js CT_TIER; payWin pays multi-day bosses by their own rank).
 *  Internal only: gates carry no rank letter on screen (owner 2026-12-03, "No rank letters"). One gate (owner: "there is
 *  no other gates besides gate 1"): Gate 1 pays as A. */
export const COOP_GATE_TIER = ['A'] as const;
/** The app's "by their own rank" boss XP (Settings > How XP works): 60 at A, 75 at S. */
const XP_BY_TIER: Record<string, number> = { A: 60, S: 75 };

/** What a fight pays one hunter (the end frame's `rewards`). first = this hunter's first-clear row was NEW (spec §5);
 *  otherwise souls / xp are 0. tier = the gate's hidden XP tier (never shown). */
export interface CoopTowerReward {
  first: boolean;
  souls: number;
  xp: number;
  tier: string;
}

export function coopTowerReward(floor: number): CoopTowerReward {
  const f = Math.max(1, Math.min(COOP_GATE_TIER.length, Math.floor(floor)));
  const tier = COOP_GATE_TIER[f - 1];
  return { first: true, souls: 150 + 25 * f, xp: XP_BY_TIER[tier], tier };
}
/** A fight that paid this hunter nothing (a rematch of a cleared floor, a loss, an abandoned fight). */
export function coopTowerNoReward(floor: number): CoopTowerReward {
  return { first: false, souls: 0, xp: 0, tier: COOP_GATE_TIER[Math.max(1, Math.min(COOP_GATE_TIER.length, Math.floor(floor))) - 1] };
}

/** A pair of friends, sorted (the bonds / clears key). */
export function coopPair(a: string, b: string): [string, string] { return a < b ? [a, b] : [b, a]; }

export interface PersistWinArgs {
  fightId: string;          // unique per fight (the clear row's id, the reward rows' room)
  code: string;             // the room code (the clear row's room)
  floor: number;
  rounds: number;
  users: [string, string];  // seat 0 (host), seat 1 (guest)
  now?: number;
}
export interface PersistWinResult {
  /** per seat: what this fight paid (first: false, 0 / 0 when that hunter had cleared the floor before) */
  rewards: [CoopTowerReward, CoopTowerReward];
  /** the pair's Bond after this fight (floors cleared together) */
  bond: number;
}

const UNAPPLIED = 'EXISTS (SELECT 1 FROM coop_tower_clears WHERE id = ? AND applied = 0)';

/** The guarded win batch. Throws on a D1 failure (the room retries; a retry is safe by construction). */
export async function persistWin(env: Env, a: PersistWinArgs): Promise<PersistWinResult> {
  const now = a.now ?? Date.now();
  const [lo, hi] = coopPair(a.users[0], a.users[1]);
  const rw = coopTowerReward(a.floor);
  const id = a.fightId;
  const progress = (uid: string) => env.DB.prepare(
    `INSERT INTO coop_tower_progress (user_id, best_floor, clears, updated_at)
       SELECT ?, ?, 1, ? WHERE ${UNAPPLIED}
     ON CONFLICT(user_id) DO UPDATE SET
       best_floor = MAX(best_floor, excluded.best_floor), clears = clears + 1, updated_at = excluded.updated_at`,
  ).bind(uid, a.floor, now, id);
  const reward = (uid: string) => env.DB.prepare(
    `INSERT OR IGNORE INTO coop_tower_rewards (user_id, floor, granted_at, room, souls, xp, title)
       SELECT ?, ?, ?, ?, ?, ?, ? WHERE ${UNAPPLIED}`,
  ).bind(uid, a.floor, now, id, rw.souls, rw.xp, null, id);   // title: no gate pays one yet
  await env.DB.batch([
    env.DB.prepare(
      'INSERT OR IGNORE INTO coop_tower_clears (id, floor, user_lo, user_hi, rounds, won_at, room, applied) VALUES (?, ?, ?, ?, ?, ?, ?, 0)',
    ).bind(id, a.floor, lo, hi, a.rounds, now, a.code),
    progress(a.users[0]),
    progress(a.users[1]),
    // Bond +1; the pair's board line moves only to a higher floor, or to fewer rounds on the same floor
    env.DB.prepare(
      `INSERT INTO coop_tower_bonds (user_lo, user_hi, clears, best_floor, best_rounds, best_at, updated_at)
         SELECT ?, ?, 1, ?, ?, ?, ? WHERE ${UNAPPLIED}
       ON CONFLICT(user_lo, user_hi) DO UPDATE SET
         clears = clears + 1,
         best_rounds = CASE WHEN excluded.best_floor > best_floor THEN excluded.best_rounds
                            WHEN excluded.best_floor = best_floor THEN MIN(COALESCE(best_rounds, excluded.best_rounds), excluded.best_rounds)
                            ELSE best_rounds END,
         best_at = CASE WHEN excluded.best_floor > best_floor
                          OR (excluded.best_floor = best_floor AND excluded.best_rounds < COALESCE(best_rounds, 1000000)) THEN excluded.best_at
                        ELSE best_at END,
         best_floor = MAX(best_floor, excluded.best_floor),
         updated_at = excluded.updated_at`,
    ).bind(lo, hi, a.floor, a.rounds, now, now, id),
    reward(a.users[0]),
    reward(a.users[1]),
    env.DB.prepare('UPDATE coop_tower_clears SET applied = 1 WHERE id = ?').bind(id),
  ]);
  // Read back what THIS fight paid (a reward row whose room is this fight) and the pair's Bond.
  const paid = await env.DB.prepare('SELECT user_id FROM coop_tower_rewards WHERE floor = ? AND room = ? AND user_id IN (?, ?)')
    .bind(a.floor, id, a.users[0], a.users[1]).all<{ user_id: string }>();
  const mine = new Set((paid.results || []).map((r) => String(r.user_id)));
  const bondRow = await env.DB.prepare('SELECT clears FROM coop_tower_bonds WHERE user_lo = ? AND user_hi = ?').bind(lo, hi).first<{ clears: number }>();
  const out = (uid: string): CoopTowerReward => (mine.has(uid) ? { ...rw } : coopTowerNoReward(a.floor));
  return { rewards: [out(a.users[0]), out(a.users[1])], bond: Number(bondRow?.clears ?? 0) || 0 };
}

/** The pair's Bond now (0 when they have never cleared a floor together). */
export async function coopBond(env: Env, a: string, b: string): Promise<number> {
  const [lo, hi] = coopPair(a, b);
  const row = await env.DB.prepare('SELECT clears FROM coop_tower_bonds WHERE user_lo = ? AND user_hi = ?').bind(lo, hi).first<{ clears: number }>();
  return Number(row?.clears ?? 0) || 0;
}

/** Each hunter's best co-op floor (0 = none yet). */
export async function coopBestFloors(env: Env, ids: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>(ids.map((id) => [id, 0]));
  if (!ids.length) return out;
  const rows = await env.DB.prepare(`SELECT user_id, best_floor FROM coop_tower_progress WHERE user_id IN (${ids.map(() => '?').join(',')})`)
    .bind(...ids).all<{ user_id: string; best_floor: number }>();
  for (const r of rows.results || []) out.set(String(r.user_id), Number(r.best_floor) || 0);
  return out;
}

/** The routes' room index: the room moves its own row through open -> active -> closed (best-effort). */
export async function setInviteStatus(env: Env, code: string, status: 'open' | 'active' | 'closed'): Promise<void> {
  try {
    await env.DB.prepare('UPDATE coop_tower_invites SET status = ?, updated_at = ? WHERE code = ?').bind(status, Date.now(), code).run();
  } catch { /* the index is best-effort; the room is the authority */ }
}
