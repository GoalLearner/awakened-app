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

/** One drop from a kill. kind: relic (one of the gate's relic table), helm (the gate's mythic, once), bg (its card
 *  background, once), shadow (its mythic shadow, once). id = the app's id (CARDS / CARD_BG_CATALOG / the shadow's id). */
export interface CoopLootItem { kind: 'relic' | 'helm' | 'bg' | 'shadow'; id: string }

/** What a fight pays one hunter (the end frame's `rewards`).
 *  W1435 (owner 2026-12-03, "build all the gate 1 loot"): EVERY kill pays the gate's kill souls and rolls the loot, for
 *  each hunter on their own. first = this hunter's first clear of the gate (the once-ever XP, spec §5); kills = this
 *  hunter's kills after this fight (the title counts them); tier = the gate's hidden XP tier (never shown). */
export interface CoopTowerReward {
  first: boolean;
  souls: number;
  xp: number;
  tier: string;
  kills: number;
  loot: CoopLootItem[];
}

/** W1435 — Gate 1's drops. Rates from the cost/reward sim (scratchpad econ, 2026-12-03): two maxed hunters win about
 *  38% with the standard bag, so a kill costs about 4,150 souls in tolls and supplies. W1439 (owner 2026-12-03: "these need
 *  to be a bit more generous", picked "Generous" from the re-run sim): every relic in the table drops 1 in 20, the helm
 *  lands in a median 14 kills (the unlucky tenth by 45), the card background in about 35 and all five relics in about 41,
 *  ahead of the 50-kill title. Rolls are independent; the helm, the background and the shadow come once. */
export const GATE_LOOT = Object.freeze({
  1: Object.freeze({
    souls: 1500,
    relic: Object.freeze({ oneIn: 4, ids: Object.freeze(['crown_of_eternal_night', 'mantle_of_the_sovereign', 'greaves_of_the_umbral_throne', 'grips_of_the_third_night', 'striders_of_the_waking_march']) }),
    helm: Object.freeze({ oneIn: 20, id: 'gatewarden_helm' }),
    bg: Object.freeze({ oneIn: 50, id: 'bg-gatewarden' }),
    shadow: Object.freeze({ oneIn: 4, id: 'gate_gatewarden' }),
    title: Object.freeze({ kills: 50, id: 'gate_blood_red' }),
  }),
} as const);
type GateLoot = (typeof GATE_LOOT)[1];
function gateLoot(floor: number): GateLoot { return (GATE_LOOT as Record<number, GateLoot>)[Math.floor(floor)] || GATE_LOOT[1]; }

/** A seeded roll: the same fight and hunter always roll the same (a retried win batch pays what the first try rolled). */
function lootRng(key: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** One hunter's loot for one kill. owned = the once-ever items this hunter already has ('helm' | 'bg' | 'shadow'):
 *  those are not rolled again. Always rolls in the same order (shadow, helm, background, relic). */
export function rollGateLoot(floor: number, fightId: string, userId: string, owned: ReadonlySet<string>): CoopLootItem[] {
  const L = gateLoot(floor), r = lootRng(fightId + '|' + userId + '|' + floor), out: CoopLootItem[] = [];
  const once = (kind: 'shadow' | 'helm' | 'bg', oneIn: number, id: string) => { const hit = r() < 1 / oneIn; if (hit && !owned.has(kind)) out.push({ kind, id }); };
  once('shadow', L.shadow.oneIn, L.shadow.id);
  once('helm', L.helm.oneIn, L.helm.id);
  once('bg', L.bg.oneIn, L.bg.id);
  if (r() < 1 / L.relic.oneIn) out.push({ kind: 'relic', id: L.relic.ids[Math.min(L.relic.ids.length - 1, Math.floor(r() * L.relic.ids.length))] });
  return out;
}
const ONCE_KINDS = new Set(['helm', 'bg', 'shadow']);

/** The first-clear part of a reward (the once-ever XP); the kill's souls and loot are added by persistWin. */
export function coopTowerReward(floor: number): CoopTowerReward {
  const f = Math.max(1, Math.min(COOP_GATE_TIER.length, Math.floor(floor)));
  const tier = COOP_GATE_TIER[f - 1];
  return { first: true, souls: gateLoot(f).souls, xp: XP_BY_TIER[tier], tier, kills: 0, loot: [] };
}
/** A fight that paid this hunter nothing (a loss, an abandoned fight, a win batch that never landed). */
export function coopTowerNoReward(floor: number): CoopTowerReward {
  return { first: false, souls: 0, xp: 0, tier: COOP_GATE_TIER[Math.max(1, Math.min(COOP_GATE_TIER.length, Math.floor(floor))) - 1], kills: 0, loot: [] };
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
  /** per seat: what this fight paid (kill souls + loot every kill; xp only on the hunter's first clear) */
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
  ).bind(uid, a.floor, now, id, 0, rw.xp, null, id);   // the first clear: its XP (the kill's souls are on the kill row)
  // W1435 — the loot, rolled before the batch from what each hunter already owns (a retry rolls the same: seeded).
  const ownedRows = await env.DB.prepare('SELECT user_id, item FROM coop_gate_once WHERE user_id IN (?, ?)')
    .bind(a.users[0], a.users[1]).all<{ user_id: string; item: string }>();
  const owned = (uid: string) => new Set((ownedRows.results || []).filter((r) => String(r.user_id) === uid).map((r) => String(r.item)));
  const loot = a.users.map((uid) => rollGateLoot(a.floor, id, uid, owned(uid)));
  const L = gateLoot(a.floor);
  const killRow = (k: 0 | 1) => env.DB.prepare(
    `INSERT OR IGNORE INTO coop_gate_kills (fight_id, user_id, floor, souls, loot, at) SELECT ?, ?, ?, ?, ?, ? WHERE ${UNAPPLIED}`,
  ).bind(id, a.users[k], a.floor, L.souls, JSON.stringify(loot[k]), now, id);
  const onceRows = ([0, 1] as const).flatMap((k) => loot[k].filter((x) => ONCE_KINDS.has(x.kind)).map((x) => env.DB.prepare(
    `INSERT OR IGNORE INTO coop_gate_once (user_id, item, fight_id, at) SELECT ?, ?, ?, ? WHERE ${UNAPPLIED}`,
  ).bind(a.users[k], x.kind, id, now, id)));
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
    killRow(0),
    killRow(1),
    ...onceRows,
    env.DB.prepare('UPDATE coop_tower_clears SET applied = 1 WHERE id = ?').bind(id),
  ]);
  // Read back what THIS fight paid (a reward row whose room is this fight) and the pair's Bond.
  const paid = await env.DB.prepare('SELECT user_id FROM coop_tower_rewards WHERE floor = ? AND room = ? AND user_id IN (?, ?)')
    .bind(a.floor, id, a.users[0], a.users[1]).all<{ user_id: string }>();
  const mine = new Set((paid.results || []).map((r) => String(r.user_id)));
  const bondRow = await env.DB.prepare('SELECT clears FROM coop_tower_bonds WHERE user_lo = ? AND user_hi = ?').bind(lo, hi).first<{ clears: number }>();
  // W1435 — what THIS fight's kill rows say (a replayed batch reads the first try's rows), a once-ever item only when its
  // once row is this fight's (never twice), and each hunter's kills after it.
  const kills = await env.DB.prepare('SELECT user_id, souls, loot FROM coop_gate_kills WHERE fight_id = ?').bind(id).all<{ user_id: string; souls: number; loot: string }>();
  const onceMine = await env.DB.prepare('SELECT user_id, item FROM coop_gate_once WHERE fight_id = ?').bind(id).all<{ user_id: string; item: string }>();
  const progRows = await env.DB.prepare('SELECT user_id, clears FROM coop_tower_progress WHERE user_id IN (?, ?)').bind(a.users[0], a.users[1]).all<{ user_id: string; clears: number }>();
  const out = (uid: string): CoopTowerReward => {
    const k = (kills.results || []).find((r) => String(r.user_id) === uid);
    const base = mine.has(uid) ? { ...rw } : { ...coopTowerNoReward(a.floor) };
    if (!k) return base;   // no kill row: nothing was paid (cannot happen once the batch landed)
    let items: CoopLootItem[] = [];
    try { const v = JSON.parse(String(k.loot || '[]')); if (Array.isArray(v)) items = v; } catch { items = []; }
    const mineOnce = new Set((onceMine.results || []).filter((r) => String(r.user_id) === uid).map((r) => String(r.item)));
    items = items.filter((x) => x && typeof x.id === 'string' && (!ONCE_KINDS.has(x.kind) || mineOnce.has(x.kind)));
    const p = (progRows.results || []).find((r) => String(r.user_id) === uid);
    return { ...base, souls: Number(k.souls) || 0, kills: Number(p?.clears ?? 0) || 0, loot: items };
  };
  return { rewards: [out(a.users[0]), out(a.users[1])], bond: Number(bondRow?.clears ?? 0) || 0 };
}

/** W1435 — the once-ever Gate drops a hunter owns ('helm' | 'bg' | 'shadow'), for the app to give back what a lost save
 *  dropped (/me). */
export async function coopGateOwned(env: Env, uid: string): Promise<string[]> {
  const rows = await env.DB.prepare('SELECT item FROM coop_gate_once WHERE user_id = ? ORDER BY item').bind(uid).all<{ item: string }>();
  return (rows.results || []).map((r) => String(r.item));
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

/** The routes' room index: the room moves its own row through open -> active -> closed (best-effort). W1456 — a closed row
 *  says why (cancelled | declined | expired | ended | abandoned); without migration 0088 the status still moves. */
export async function setInviteStatus(env: Env, code: string, status: 'open' | 'active' | 'closed', reason?: string | null): Promise<void> {
  const now = Date.now();
  try {
    if (reason) {
      await env.DB.prepare('UPDATE coop_tower_invites SET status = ?, updated_at = ?, close_reason = ? WHERE code = ?').bind(status, now, reason, code).run();
      return;
    }
  } catch { /* no close_reason column yet: the status alone below */ }
  try {
    await env.DB.prepare('UPDATE coop_tower_invites SET status = ?, updated_at = ? WHERE code = ?').bind(status, now, code).run();
  } catch { /* the index is best-effort; the room is the authority */ }
}
