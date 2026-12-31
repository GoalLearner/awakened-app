/**
 * Co-op Dungeon Bosses v1 (W370) — coop-boss handler.
 *
 *   POST   /v1/coop-boss              — challenger invites a friend (pending)
 *   GET    /v1/coop-boss              — list caller's instances (both roles)
 *   GET    /v1/coop-boss/:id          — single instance detail (participants)
 *   POST   /v1/coop-boss/:id/join     — partner accepts → active, 24h clock starts
 *   POST   /v1/coop-boss/:id/decline  — partner declines a pending invite
 *   POST   /v1/coop-boss/:id/cancel   — challenger withdraws a pending invite
 *   POST   /v1/coop-boss/:id/resolve  — evaluate combined steps → success/defeat
 *
 * Auth required on every endpoint; user_id is derived from the verified
 * session JWT only. The boss roster (goal/reward/window) is defined
 * SERVER-SIDE in COOP_BOSS_CFG so clients cannot dictate the difficulty
 * or payout.
 *
 * The shared step total is computed live from verified_events as
 *   SUM over participants of MAX(value) per user
 * for event_type='steps_total' tagged with this instance id. MAX because
 * each client resubmits its growing in-window step count repeatedly, so
 * MAX = that user's window total (same 'max' aggregate the retired steps
 * duels used).
 *
 * Economy: souls + the relic drop are granted CLIENT-SIDE on the kill
 * (hb_souls + card/pity inventory are client-authoritative in this game),
 * exactly like a solo boss. The backend only owns the authoritative
 * win/loss DECISION — it writes no souls ledger row for co-op in v1.
 */
import type { Env } from '../env';
import type { SessionPayload } from '../session-jwt';
import { jsonOk, jsonError, readJsonObject } from '../lib/responses';
import { notifyUser } from '../lib/apns';
import { clearShares } from '../lib/raid-share';   // W1354
import { ptDayKey } from '../lib/pact-streak';   // W1094 — the once-a-day automatic win push
import { readEntitlements } from './iap-entitlements';
import { isMemberRank, membershipLive } from '../lib/membership';

// ── W955 — THE CO-OP HUNT CAP IS GONE (owner call 2026-09-16) ───────
// W648 capped free hunters at 3 simultaneous co-op hunts and sold the 4th as
// Premium. Rendell reported it as "the group hunts keep counting toward the
// limit" — he had the mechanism wrong (the solo MAX_ENGAGED_BOSSES and this
// were always separate counters) but the pain was real, and worse than he
// described: a hunt counted against you whether you STARTED it or merely
// ACCEPTED a friend's summons. In a community where everyone summons everyone,
// that put the most cooperative hunter permanently at the wall — and then
// showed them a paywall for being the one who always says yes. A co-op game
// must never charge for cooperating. Removed at the root: no counter, no gate,
// no CAP_REACHED. Membership keeps its other benefits; this is not one.
// ── Server-authoritative co-op boss roster ──────────────────────────
// goalSteps is the COMBINED target across both hunters (for flights bosses it
// is a flight count, not a step count — the column is metric-generic);
// rewardSouls is the per-hunter payout the client grants on the kill;
// windowHours is the hunt length, stamped on join. metric selects which
// verified-event stream the hunt aggregates: 'steps' (steps_total) or
// 'flights' (flights_total, W397 — stairs-climbed co-op).
// W447 — metric 'both' is a DUAL hunt: BOTH a steps goal (goalSteps) AND a flights goal
// (goalFlights) must be met (combined across the two hunters) to fell the boss.
// W648 — rewardSouls normalized to EXACTLY half the solo kill table for the
// boss's rank (owner's split model: two hunters split a solo dungeon's payout).
// Solo kill rewards: E50 D100 C200 B400 A800 S1600 → per-hunter co-op: E25 C100 B200.
// Was inconsistent (E paid 100% of solo, the W447 duals 60-65%) which made co-op
// strictly better souls/effort than solo at E — one leg of the co-op-runs-hot
// problem (the other leg, dupe-sell income, was cut in W646).
// W686 — metric 'steps_sleep' is the S-rank raid dual: a combined STEPS goal
// (goalSteps) AND a combined SLEEP goal must both be met. The sleep goal rides
// the metric-generic goalFlights column as MINUTES asleep (2520 = 42h) — the
// header already blesses column reuse; no migration.
export const COOP_BOSS_CFG: Record<
  string,
  { rank: string; goalSteps: number; goalFlights?: number; rewardSouls: number; windowHours: number; metric: 'steps' | 'flights' | 'both' | 'steps_sleep'; partySize?: number; minParty?: number; maxParty?: number; memberOnly?: boolean; matchmaking?: boolean; halfEach?: boolean }
> = {
  // W1182 (owner 2026-11-10: "more realistic than difficult … earn these by doing them but not struggle
  // too much"; 2026-11-11: "9,000 steps is the highest the S-tier will go ... E-tier should be good at 5000", and the same
  // ladder for co-op: E 5,000 · D 6,000 · C 7,000 · B 8,000 · A 8,500 · S 9,000 a hunter a day, never above the old goal)
  // W1186 (owner 2026-11-11: "nerfing the steps at S-tier down to 8,000 ... reducing down the tiers again so that it fits")
  // — E 5,000 · D 6,000 · C 6,500 · B 7,000 · A 7,500 · S 8,000; goals already under the new bar stay.
  // W1189 (owner 2026-11-11: "actually make E 2,000 steps ... S steps should be around 7,000") — E 2,000 · D 3,000 ·
  // C 4,000 · B 5,000 · A 6,000 · S 7,000 a hunter a day; every steps goal follows (none was under the new bar).
  // — every goal below is set from that ladder and what real hunters do (28 days of Health data; the
  // Twin Maw lost 39% of its hunts at 14k, the Coursing Dread 5 of 5 at 18k). Rewards unchanged.
  the_twin_maw:         { rank: 'E', goalSteps: 4000, rewardSouls: 25,  windowHours: 24, metric: 'steps' },   // W765 — owner tuned 16k→14k (entry-rank hunt was too steep for two casual hunters' day)
  // W682 — first D-rank co-op + first 48-HOUR window (endurance duo: a goal
  // deliberately beyond one day's walking, humane across two). Reward = half
  // the solo D kill (100 → 50/hunter, the W648 split model).
  the_unresting_march:  { rank: 'D', goalSteps: 12000, rewardSouls: 50,  windowHours: 48, metric: 'steps' },
  the_coursing_dread:   { rank: 'C', goalSteps: 8000, rewardSouls: 100, windowHours: 24, metric: 'steps' },
  the_hollow_monarch:   { rank: 'B', goalSteps: 14,    rewardSouls: 200, windowHours: 24, metric: 'flights' },   // W1497 — 7 flights a hunter, the B bar (was 12: 6 each, C work)
  // W447 — dual-condition (steps AND flights) co-op duo bosses.
  the_gaunt_wardens:    { rank: 'C', goalSteps: 8000, goalFlights: 6,  rewardSouls: 100, windowHours: 24, metric: 'both' },
  the_sundered_choir:   { rank: 'B', goalSteps: 11000, goalFlights: 8,  rewardSouls: 200, windowHours: 24, metric: 'both' },   // W1479 — the new B bar, 5,500 a hunter (was 10,000)
  // W853 (v3 V3b) — the A-rank co-op gap (catalog jumped B→S). Duo, first
  // 48h dual-metric window; goals sit between the Choir (12k/10 in 24h) and
  // the raids. Reward = half the solo A kill (800 → 400), the W648 half-split.
  the_cloven_titan:     { rank: 'A', goalSteps: 28000, goalFlights: 16, rewardSouls: 400, windowHours: 48, metric: 'both' },   // W1479 — the new A bar, 7,000 a hunter for 2 days (was 24,000)
  // W1339 — owner 2026-11-26: "one player can't carry the load so it has to be a 50/50 split ... the other player must
  // complete his portion for this to be rewarded." HALF-EACH duos: each hunter must finish their own half of the goal
  // in 24h; one hunter's extra never counts toward the other's half (isGoalMet). Goals follow the W1189 ladder a hunter a
  // day (A 6,000 · S 7,000 steps; A 8 flights like the Unbroken Anvil since W1497, S 10). goalSteps holds the flights on a flights
  // boss, as for the Hollow Monarch. Souls = half the solo kill; drops are rolled on the phone.
  the_yoked_wanderers:    { rank: 'A', goalSteps: 14000, rewardSouls: 400, windowHours: 24, metric: 'steps', halfEach: true },   // W1479 — the new A bar, 7,000 each (was 12,000)
  the_chained_ascendants: { rank: 'A', goalSteps: 16,    rewardSouls: 400, windowHours: 24, metric: 'flights', halfEach: true },   // W1497 — 8 each, the A bar with the Unbroken Anvil (was 7 each, now the B Monarch's)
  the_bound_kings:        { rank: 'S', goalSteps: 17000, rewardSouls: 800, windowHours: 24, metric: 'steps', halfEach: true },   // W1479 — the new S bar, 8,500 each (was 14,000)
  the_halved_seraph:      { rank: 'S', goalSteps: 20,    rewardSouls: 800, windowHours: 24, metric: 'flights', halfEach: true },
  // W677 — first TRIO hunt (partySize 3: summoner + 2 hand-picked friends).
  // Owner spec: C-rank, 27,000 COMBINED steps. rewardSouls = floor(solo C 200 / 3)
  // = 66 per hunter (thirds split — the trio analog of the W648 duo half-split).
  // NAME/ART ARE PLACEHOLDERS pending the owner's boss design; id is stable.
  // W1104 — owner 2026-10-27: a steps trio at every rank D to A — D 16,000, C 21,000 (the
  // Court, was 27,000), B 24,000, A 27,000, each in 24h, each paying a third of the solo kill
  // for its rank (D 100 → 33, B 400 → 133, A 800 → 266). New names/art are placeholders too.
  the_crossroads_hound: { rank: 'D', goalSteps: 9000, rewardSouls: 33,  windowHours: 24, metric: 'steps', partySize: 3 },
  the_threefold_court:  { rank: 'C', goalSteps: 12000, rewardSouls: 66,  windowHours: 24, metric: 'steps', partySize: 3 },
  the_triune_sentinel:  { rank: 'B', goalSteps: 16500, rewardSouls: 133, windowHours: 24, metric: 'steps', partySize: 3 },   // W1479 — the new B bar, 5,500 a hunter (was 15,000)
  the_trinity_colossus: { rank: 'A', goalSteps: 21000, rewardSouls: 266, windowHours: 24, metric: 'steps', partySize: 3 },   // W1479 — the new A bar, 7,000 a hunter (was 18,000)
  // W686 — the S-rank endgame raid: first 72-HOUR window + first steps+SLEEP dual.
  // Owner spec: duo, 60,000 combined steps AND 42h combined sleep across 3 days
  // (exactly 7h/night/hunter — the discipline the Crown refused). goalFlights
  // holds SLEEP MINUTES (2520 = 42h). Reward = half the solo S kill (1600 → 800).
  the_sleepless_crown:  { rank: 'S', goalSteps: 51000, goalFlights: 2610,   // W1497 — 43.5h, 7h 15m a hunter a night (was 39h: 6.5h, the E night).  W1479 — the new S bar, 8,500 a hunter for 3 days (was 42,000).  W1189 — 42k + 39h (W1186 48k; W1182 54k; was 60k + 42h)
    rewardSouls: 800, windowHours: 72, metric: 'steps_sleep' },
  // W693 — THE GRINNING GOD: the members-only apex raid (homage to Solo Leveling's
  // Monarch/"state of god"). First N-hunter hunt (party 2–5; brutal below 5, but the
  // goal is FIXED regardless of party size — owner spec). 150,000 COMBINED steps AND
  // 75 COMBINED flights across an 80h window (W783 — owner widened it from 72h;
  // unlike the Sleepless Crown this goal has no per-NIGHT coupling, so more clock is
  // a clean difficulty easing rather than a silent rebalance). memberOnly gates BOTH the summoner and
  // every ally at create + join. Drops (client-side): the mythic-only table (Nightfall
  // + Sunbreaker + Vigil: a 2% chance of one per kill since W1200), UNCAPPED + trophy-only. rewardSouls 800/hunter.
  the_grinning_god:     { rank: 'S', goalSteps: 200000, goalFlights: 200,   // W1234 — owner 2026-11-17: "This raid needs to be more challenging... we have some crazy walkers now" → "Raise the goal" (offered: a per-hunter cap, or both): 200,000 steps + 200 flights, no cap, new raids only. W1200 — owner 2026-11-13: 135,000 steps + 150 flights in 80h (W1189 93k + 50) — sized so 4 walk 7,000 a day each (W1186 106k) (W1182 120k, party 4–6; was 150k + 75, party 2–5)
    rewardSouls: 800, windowHours: 80, metric: 'both', minParty: 4, maxParty: 6, memberOnly: true, matchmaking: true },
};
// W761 — display names for push copy ("2/5 have answered The Grinning God…").
// The client owns full boss presentation; this is JUST the name string, so a
// summons nudge can say which beast the party is waiting on. Fallback: 'the hunt'.
export const COOP_BOSS_NAMES: Record<string, string> = {
  the_twin_maw: 'The Twin Maw',
  the_unresting_march: 'The Unresting March',
  the_coursing_dread: 'The Coursing Dread',
  the_hollow_monarch: 'The Hollow Monarch',
  the_gaunt_wardens: 'The Gaunt Wardens',
  the_sundered_choir: 'The Sundered Choir',
  the_cloven_titan: 'The Cloven Titan',
  the_yoked_wanderers: 'The Yoked Wanderers',
  the_chained_ascendants: 'The Chained Ascendants',
  the_bound_kings: 'The Bound Kings',
  the_halved_seraph: 'The Halved Seraph',
  the_crossroads_hound: 'The Crossroads Hound',
  the_threefold_court: 'The Threefold Court',
  the_triune_sentinel: 'The Triune Sentinel',
  the_trinity_colossus: 'The Trinity Colossus',
  the_sleepless_crown: 'The Sleepless Crown',
  the_grinning_god: 'The Grinning God',
};
export function bossMetric(bossId: string): 'steps' | 'flights' | 'both' | 'steps_sleep' {
  return COOP_BOSS_CFG[bossId]?.metric ?? 'steps';
}

const STEPS_EVENT_TYPE = 'steps_total';
const FLIGHTS_EVENT_TYPE = 'flights_total';
// W686 — cumulative minutes asleep inside the hunt window (The Sleepless Crown).
// Follows the steps_total convention exactly: the client resubmits a GROWING
// window total, so MAX(value) per user = that hunter's true total.
const SLEEP_EVENT_TYPE = 'sleep_minutes_total';
// W686 — how long after ends_at a steps_sleep hunt still accepts SLEEP submits
// and defers its expiry verdict: the final night ends at the deadline and only
// reaches HealthKit after the hunter wakes + syncs. 8h covers a post-deadline
// wake with margin; the submitted value is window-clamped client-side.
export const SLEEP_SUBMIT_GRACE_MS = 8 * 3600 * 1000;
// Each co-op instance is HOMOGENEOUS: only its boss's metric is ever tagged to
// it (enforced at submit by validateBossInstanceForUser), so a per-instance
// MAX(value) over the matching event_type is that hunter's true window total.
function eventTypeForMetric(metric: string): string {
  return metric === 'flights' ? FLIGHTS_EVENT_TYPE : STEPS_EVENT_TYPE;
}
function eventTypeForBoss(bossId: string): string {
  const cfg = COOP_BOSS_CFG[bossId];
  return eventTypeForMetric(cfg ? cfg.metric : 'steps');
}
// W447 — which verified-event types this boss accepts. A 'both' boss accepts BOTH
// steps_total and flights_total (the instance is no longer homogeneous); single-metric
// bosses accept only their one type.
// W686 — a 'steps_sleep' boss accepts steps_total and sleep_minutes_total.
function metricAllowedForBoss(bossId: string, eventType: string): boolean {
  const metric = bossMetric(bossId);
  if (metric === 'both') return eventType === STEPS_EVENT_TYPE || eventType === FLIGHTS_EVENT_TYPE;
  if (metric === 'steps_sleep') return eventType === STEPS_EVENT_TYPE || eventType === SLEEP_EVENT_TYPE;
  return eventType === eventTypeForBoss(bossId);
}
const MAX_LIST = 20;

export interface CoopBossRow {
  id: string;
  boss_id: string;
  boss_rank: string;
  challenger_user_id: string;
  partner_user_id: string;
  // W677 — TRIO hunts: a second invited ally. NULL = duo (the v1 shape, unchanged).
  partner2_user_id: string | null;
  // W677 — trio-only join stamps: a trio activates (clock starts) only once BOTH
  // allies have joined; these track who answered while status is still 'pending'.
  // Duo hunts leave both NULL (join → instantly active, v1 behavior).
  partner_joined_at: string | null;
  partner2_joined_at: string | null;
  goal_steps: number;
  goal_flights: number | null;   // W447 — dual-metric ('both') bosses; null for single-metric
  reward_souls: number;
  // W695 — "Summon & Fill": intended party size for an OPEN hunt whose empty seats the
  // raid finder fills (NULL = normal closed hunt). While pending + all invited answered,
  // the hunt is READY: matchmaking pours solos in / merges open hunts; activates at
  // fill_target or on the leader's explicit start.
  fill_target: number | null;
  status: string;
  result: string | null;
  starts_at: string | null;
  ends_at: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
  // W1248 — a raider swapped out for a stand-in leaves what they walked here with the team (migration 0077).
  banked_steps?: number | null;
  banked_flights?: number | null;
  /** W1262 — set while an automatic raid waits for hunters (its time left, ms); NULL when the clock runs. */
  paused_remaining_ms?: number | null;
  // W692 — N-hunter model: every hunter EXCEPT the challenger, from
  // coop_boss_participants. Attached by loadInstance / the list query. The legacy
  // partner* columns above are retained for one release (old-client serialize).
  participants?: CoopParticipant[];
  // W1094 — automatic friend hunts: auto=1 rows are made by the cron for a friend pair
  // (pair_key = sorted "a|b", hunt_day = the Pacific start day). committed is stamped at
  // settle: 1 = every hunter posted progress, the flame rule for automatic days.
  auto?: number | null;
  hunt_day?: string | null;
  pair_key?: string | null;
  committed?: number | null;
  // W1164 — 1 = the cron matched two friendless hunters (no Pact Flame), 0 = friends or manual.
  matched?: number | null;
  // W1268 — the hunters whose Auto Hunts target picked this automatic hunt (comma list); NULL = Auto.
  auto_reason?: string | null;
}

interface CoopParticipant {
  user_id: string;
  joined_at: string | null;   // NULL = invited/unanswered; set = joined (clock-eligible)
}

/** W677→W692 — every hunter on this instance (challenger + all participants).
 *  The single seam the progress/serialize/notify/pact paths fan out over. Reads
 *  the N-participant array when present; falls back to the legacy partner columns
 *  for a row loaded without it (defensive — loadInstance/list always attach it). */
/** W1211 — a raid: a hunt for more than three (today only The Grinning God). Owner 2026-11-14:
 *  "you can only be in one raid at a time". */
export function isRaidBoss(bossId: string): boolean {
  const c = Object.prototype.hasOwnProperty.call(COOP_BOSS_CFG, bossId) ? COOP_BOSS_CFG[bossId] : undefined;
  return !!c && (c.maxParty ?? c.partySize ?? 2) > 3;
}

/** W1211 — every hunter in a live raid of this boss: the summoner of a pending or active one, every
 *  seat of an active one, and an answered seat of a pending one (an unanswered invite is not a raid
 *  yet). `exceptId` leaves one hunt out (the one being joined). */
export async function huntersInLiveRaid(env: Env, bossId: string, exceptId: string | null = null): Promise<Set<string>> {
  const rows = (await env.DB.prepare(
    `SELECT i.challenger_user_id AS uid FROM coop_boss_instances i
      WHERE i.boss_id = ?1 AND i.status IN ('pending','active') AND i.id <> ?2
     UNION
     SELECT p.user_id AS uid FROM coop_boss_participants p JOIN coop_boss_instances i ON i.id = p.instance_id
      WHERE i.boss_id = ?1 AND i.id <> ?2
        AND (i.status = 'active' OR (i.status = 'pending' AND p.joined_at IS NOT NULL))`,
  ).bind(bossId, exceptId ?? '').all<{ uid: string | null }>()).results ?? [];
  return new Set(rows.map((r) => String(r.uid || '')).filter(Boolean));
}

export function participantIds(
  row: Pick<CoopBossRow, 'challenger_user_id' | 'partner_user_id' | 'partner2_user_id' | 'participants'>,
): string[] {
  if (Array.isArray(row.participants)) {
    return [row.challenger_user_id, ...row.participants.map((p) => p.user_id)];
  }
  const ids = [row.challenger_user_id, row.partner_user_id];
  if (row.partner2_user_id) ids.push(row.partner2_user_id);
  return ids;
}

/** W692 — load the participant rows for a set of instance ids, grouped by
 *  instance. One query; used to attach `participants` on loadInstance + list. */
export async function loadParticipants(env: Env, instanceIds: string[]): Promise<Map<string, CoopParticipant[]>> {
  const out = new Map<string, CoopParticipant[]>();
  if (!instanceIds.length) return out;
  const ph = instanceIds.map(() => '?').join(', ');
  const rows = await env.DB.prepare(
    `SELECT instance_id, user_id, joined_at FROM coop_boss_participants
       WHERE instance_id IN (${ph}) ORDER BY created_at, user_id`,
  )
    .bind(...instanceIds)
    .all<{ instance_id: string; user_id: string; joined_at: string | null }>();
  for (const r of rows.results ?? []) {
    const list = out.get(r.instance_id) ?? [];
    list.push({ user_id: r.user_id, joined_at: r.joined_at ?? null });
    out.set(r.instance_id, list);
  }
  return out;
}

// ── Small shared helpers ────────────────────────────────────────────

/** True iff the two users have an accepted friendship (either direction). */
export async function areAcceptedFriends(env: Env, a: string, b: string): Promise<boolean> {
  const row = await env.DB.prepare(
    `SELECT 1 AS ok FROM friends
      WHERE status = 'accepted'
        AND ( (requester_user_id = ? AND recipient_user_id = ?)
           OR (requester_user_id = ? AND recipient_user_id = ?) )
      LIMIT 1`,
  )
    .bind(a, b, b, a)
    .first<{ ok: number }>();
  return !!row;
}

/** Alias lookup for a small id set. Missing ids simply don't appear. */
export async function getAliasMap(env: Env, userIds: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const ids = userIds.filter(Boolean);
  if (ids.length === 0) return map;
  const placeholders = ids.map(() => '?').join(',');
  const rows = await env.DB.prepare(
    `SELECT id, alias FROM users WHERE id IN (${placeholders})`,
  )
    .bind(...ids)
    .all<{ id: string; alias: string }>();
  for (const row of rows.results ?? []) map.set(row.id, row.alias);
  return map;
}

// W447 — per-instance progress is now DUAL: MAX(value) per user for steps_total AND
// flights_total. A single-metric boss simply has an empty map for the other stream;
// a 'both' boss uses both. The "primary" stream (what the metric-generic combined_steps/
// goal_steps fields carry) is flights for a flights boss, steps otherwise.
export interface CoopProgress { steps: Map<string, number>; flights: Map<string, number>; sleep: Map<string, number>; }
export function emptyProgress(): CoopProgress { return { steps: new Map(), flights: new Map(), sleep: new Map() }; }
function progressStream(p: CoopProgress, eventType: string): Map<string, number> {
  if (eventType === FLIGHTS_EVENT_TYPE) return p.flights;
  if (eventType === SLEEP_EVENT_TYPE) return p.sleep;   // W686 — minutes asleep
  return p.steps;
}

/** Per-user MAX(value) for ONE instance, split by metric stream. */
async function getCoopProgress(env: Env, instanceId: string): Promise<CoopProgress> {
  const rows = await env.DB.prepare(
    `SELECT user_id, event_type, COALESCE(MAX(value), 0) AS s
       FROM verified_events
      WHERE boss_instance_id = ? AND event_type IN (?, ?, ?)
      GROUP BY user_id, event_type`,
  )
    .bind(instanceId, STEPS_EVENT_TYPE, FLIGHTS_EVENT_TYPE, SLEEP_EVENT_TYPE)
    .all<{ user_id: string; event_type: string; s: number }>();
  const p = emptyProgress();
  for (const r of rows.results ?? []) {
    progressStream(p, r.event_type).set(r.user_id, Number(r.s) || 0);
  }
  return p;
}

/** Batched variant for the list endpoint: instanceId → CoopProgress. */
export async function getCoopProgressForInstances(env: Env, ids: string[]): Promise<Map<string, CoopProgress>> {
  const out = new Map<string, CoopProgress>();
  if (ids.length === 0) return out;
  const placeholders = ids.map(() => '?').join(',');
  const rows = await env.DB.prepare(
    `SELECT boss_instance_id AS bid, user_id, event_type, COALESCE(MAX(value), 0) AS s
       FROM verified_events
      WHERE boss_instance_id IN (${placeholders}) AND event_type IN (?, ?, ?)
      GROUP BY boss_instance_id, user_id, event_type`,
  )
    .bind(...ids, STEPS_EVENT_TYPE, FLIGHTS_EVENT_TYPE, SLEEP_EVENT_TYPE)
    .all<{ bid: string; user_id: string; event_type: string; s: number }>();
  for (const r of rows.results ?? []) {
    if (!out.has(r.bid)) out.set(r.bid, emptyProgress());
    progressStream(out.get(r.bid)!, r.event_type).set(r.user_id, Number(r.s) || 0);
  }
  return out;
}

// W1248 — what raiders swapped out for stand-ins had walked: kept in the team's totals, so a bar never drops.
function bankedSteps(row: CoopBossRow): number { return Math.max(0, Number(row.banked_steps) || 0); }
function bankedFlights(row: CoopBossRow): number { return Math.max(0, Number(row.banked_flights) || 0); }
// 2026-12-02 — THE CAP (owner: "I want the co-op to cap at 60%"): no hunter's part of a goal counts past 60% of it, so a
// hunt falls only when the others bring the rest (a duo: at least 40% from the partner). Each stream is capped against its
// own goal. What swapped-out raiders left (banked) counts as it was. The four half-each bosses keep their own 50% rule.
export const COOP_PART_CAP = 0.6;
// The cap counts for hunts created from the deploy on (created_at is D1's UTC 'YYYY-MM-DD HH:MM:SS'); a hunt already running
// keeps the rule it began with.
export const COOP_CAP_FROM = '2026-12-02 12:30:00';
// 2026-12-02 (owner: "make trios 40%") — a trio boss (partySize 3) counts each hunter's part up to 40% of the goal, so all
// three must bring some of it (each at least 20%). For trios created from TRIO_CAP_FROM on; a trio already running keeps 60%.
export const COOP_TRIO_CAP = 0.4;
export const TRIO_CAP_FROM = '2026-12-02 23:15:00';
// W1455 — owner 2026-12-04 ("Investigate why it shows over the 60% cap"): "the rule it began with" was read off created_at,
// the moment the INVITE went out. An invite sent before the cap and accepted days later began uncapped (or a trio at 60%):
// Julius's Threefold Court invite of 12/02 11:27 AM PST began 12/04 and was judged at 60%, where 40% left it one step short.
// A hunt now keeps the rule in force when it BEGAN (starts_at). One not begun yet (pending) takes today's rule. A hunt
// decided before this change keeps the rule it was decided by (created_at), so no past win or loss reads differently.
export const RULE_CLOCK_FROM = '2026-12-05 07:18:00';
function ruleClock(row: CoopBossRow): string {
  const created = String(row.created_at || '');
  const decided = row.status !== 'active' && row.status !== 'pending';
  if (decided && String(row.resolved_at || '') < RULE_CLOCK_FROM) return created;
  if (row.status === 'pending' && !row.starts_at) return '9999-12-31 23:59:59';
  const raw = String(row.starts_at || '');
  const ms = Date.parse(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw) ? raw.replace(' ', 'T') + 'Z' : raw);
  return Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 19).replace('T', ' ') : created;
}
export function capRate(row: CoopBossRow): number {
  return COOP_BOSS_CFG[row.boss_id]?.partySize === 3 && ruleClock(row) >= TRIO_CAP_FROM ? COOP_TRIO_CAP : COOP_PART_CAP;
}
export function partCap(goal: number, rate: number = COOP_PART_CAP): number { return Math.ceil(Math.max(0, Number(goal) || 0) * rate); }
// W1454 — never the raid (owner 2026-12-04: "I thought we said grinning god doesn't do 60%?"). On 2026-11-17 the owner
// sized the Grinning God by its goal with no per-hunter cap (W1234); the 12/02 co-op cap took it in by mistake. Off for
// every raid, the ones already running too: lifting a cap only ever counts more of what the raiders walked.
export function capOn(row: CoopBossRow): boolean { return !isHalfEach(row.boss_id) && !isRaidBoss(row.boss_id) && ruleClock(row) >= COOP_CAP_FROM; }   // W1455 — when it began
function capped(row: CoopBossRow, m: Map<string, number>, goal: number): number {
  const cap = goal > 0 && capOn(row) ? partCap(goal, capRate(row)) : Infinity;
  return participantIds(row).reduce((sum, uid) => sum + Math.min(m.get(uid) || 0, cap), 0);
}
/** The goal each stream is measured against (a flights boss carries its flights goal in goal_steps). */
function streamGoal(row: CoopBossRow, stream: 'steps' | 'flights' | 'sleep'): number {
  if (stream === 'steps') return Number(row.goal_steps) || 0;
  if (stream === 'flights') return bossMetric(row.boss_id) === 'flights' ? Number(row.goal_steps) || 0 : Number(row.goal_flights) || 0;
  return Number(row.goal_flights) || 0;   // steps_sleep: the sleep goal rides in goal_flights
}
function combinedSteps(row: CoopBossRow, p: CoopProgress): number {
  return capped(row, p.steps, streamGoal(row, 'steps')) + bankedSteps(row);
}
function combinedFlights(row: CoopBossRow, p: CoopProgress): number {
  return capped(row, p.flights, streamGoal(row, 'flights')) + bankedFlights(row);
}
// W686 — combined minutes asleep across the party (each hunter's part capped, as above).
function combinedSleep(row: CoopBossRow, p: CoopProgress): number {
  return capped(row, p.sleep, streamGoal(row, 'sleep'));
}
/** W1339 — a half-each boss (cfg.halfEach): each hunter must finish their own share. */
export function isHalfEach(bossId: string): boolean { return COOP_BOSS_CFG[bossId]?.halfEach === true; }
/** W1339 — a hunter's share of a half-each boss: the goal split evenly over the seats (a duo: half). */
/** The seats a half-each hunt splits over (the legacy partner column when the participant rows are missing). */
function halfSeats(row: CoopBossRow): string[] {
  const ids = participantIds(row);
  return ids.length >= 2 ? ids : [row.challenger_user_id, row.partner_user_id].filter((x): x is string => !!x);
}
export function halfShare(row: CoopBossRow): number {
  return Math.ceil(Math.max(0, Number(row.goal_steps) || 0) / Math.max(2, halfSeats(row).length));
}
function ownPrimary(row: CoopBossRow, p: CoopProgress, uid: string): number {
  return (bossMetric(row.boss_id) === 'flights' ? p.flights : p.steps).get(uid) || 0;
}
/** W1339 — how much of a half-each boss is done: each hunter's part capped at their share, summed
 *  (one hunter's extra never moves the bar past their own half). */
export function halfEachDone(row: CoopBossRow, p: CoopProgress): number {
  const share = halfShare(row);
  return halfSeats(row).reduce((t, uid) => t + Math.min(share, ownPrimary(row, p, uid)), 0);
}
/** Authoritative win test across all boss metrics. A 'both' boss requires BOTH goals;
 *  a flights boss compares its (metric-generic) goal_steps against the flight total.
 *  W686 — a 'steps_sleep' boss requires steps >= goal_steps AND sleep minutes >=
 *  goal_flights (the metric-generic second-goal column). */
export function isGoalMet(row: CoopBossRow): (p: CoopProgress) => boolean {
  const metric = bossMetric(row.boss_id);
  const halfEach = isHalfEach(row.boss_id);
  return (p: CoopProgress) => {
    // W1339 — half each: EVERY hunter's own count reaches their share (no carrying).
    if (halfEach) {
      const share = halfShare(row), ids = halfSeats(row);
      return share > 0 && ids.length >= 2 && ids.every((uid) => ownPrimary(row, p, uid) >= share);
    }
    if (metric === 'both') return combinedSteps(row, p) >= row.goal_steps && combinedFlights(row, p) >= (row.goal_flights || 0);
    if (metric === 'steps_sleep') return combinedSteps(row, p) >= row.goal_steps && combinedSleep(row, p) >= (row.goal_flights || 0);
    if (metric === 'flights') return combinedFlights(row, p) >= row.goal_steps;
    return combinedSteps(row, p) >= row.goal_steps;
  };
}

// ── W463.1 — durable per-participant drop credit ───────────────────
/** The caller's drop credit for ONE instance, or null if no award row exists
 *  (a pre-feature hunt, or one not yet won). owed = a row exists. */
async function getViewerAward(
  env: Env,
  instanceId: string,
  userId: string,
): Promise<{ owed: boolean; claimed: boolean } | null> {
  const r = await env.DB.prepare(
    'SELECT claimed FROM coop_boss_awards WHERE instance_id = ? AND user_id = ?',
  )
    .bind(instanceId, userId)
    .first<{ claimed: number }>();
  return r ? { owed: true, claimed: Number(r.claimed) === 1 } : null;
}

/** Batched award lookup for the list endpoint: instanceId → {owed, claimed}. */
async function getViewerAwardsForInstances(
  env: Env,
  ids: string[],
  userId: string,
): Promise<Map<string, { owed: boolean; claimed: boolean }>> {
  const out = new Map<string, { owed: boolean; claimed: boolean }>();
  if (ids.length === 0) return out;
  const placeholders = ids.map(() => '?').join(',');
  const rows = await env.DB.prepare(
    `SELECT instance_id AS iid, claimed FROM coop_boss_awards
      WHERE user_id = ? AND instance_id IN (${placeholders})`,
  )
    .bind(userId, ...ids)
    .all<{ iid: string; claimed: number }>();
  for (const r of rows.results ?? []) out.set(r.iid, { owed: true, claimed: Number(r.claimed) === 1 });
  return out;
}

function serializeCoop(
  row: CoopBossRow,
  aliasMap: Map<string, string>,
  viewerUserId: string,
  p: CoopProgress,
  award?: { owed: boolean; claimed: boolean } | null,
): Record<string, unknown> {
  // W677/W692 — partner2 = the trio's second invited ally; 'ally' covers the 4th/5th
  // raid seats (no legacy column). Client role checks are all "am I the challenger,
  // else an invited ally", so every non-challenger/non-observer value reads the same.
  const role: 'challenger' | 'partner' | 'partner2' | 'ally' | 'observer' =
    row.challenger_user_id === viewerUserId
      ? 'challenger'
      : row.partner_user_id === viewerUserId
        ? 'partner'
        : row.partner2_user_id === viewerUserId
          ? 'partner2'
          : (row.participants ?? []).some((pt) => pt.user_id === viewerUserId)
            ? 'ally'
            : 'observer';

  let timeRemainingMs: number | null = null;
  if (row.status === 'active' && row.ends_at) {
    const endsMs = Date.parse(row.ends_at);
    if (Number.isFinite(endsMs)) timeRemainingMs = Math.max(0, endsMs - Date.now());
  }

  const metric = bossMetric(row.boss_id);
  // The metric-generic "primary" stream: flights for a flights boss, steps otherwise.
  const primary = metric === 'flights' ? p.flights : p.steps;
  const cPrimary = (uid: string) => primary.get(uid) || 0;
  const isBoth = metric === 'both';
  // W686 — steps+sleep raid: surface the sleep stream under sleep-named fields
  // (minutes) so the client contract is explicit rather than overloading flights.
  const isSleep = metric === 'steps_sleep';

  return {
    id: row.id,
    boss_id: row.boss_id,
    boss_rank: row.boss_rank,
    metric,
    status: row.status,
    result: row.result ?? null,
    role,
    // W463.1 — the viewer's durable drop credit (present only when an award row
    // exists, i.e. a won hunt). owed+!claimed → the client claims then grants.
    ...(award ? { award } : {}),
    goal_steps: row.goal_steps,
    // W1339 — a half-each boss: each hunter's own share of goal_steps (the client draws one bar a hunter).
    ...(isHalfEach(row.boss_id) ? { half_each: true, share_goal: halfShare(row) } : {}),
    reward_souls: row.reward_souls,
    // W1094 — automatic friend hunts: the client hides LEAVE, plays no defeat screen, charges
    // the fee from the win, and lights the local flame only once `committed` (both posted —
    // live from progress while active, from the settle stamp afterwards).
    auto: Number(row.auto) === 1,
    ...(Number(row.auto) === 1
      ? { hunt_day: row.hunt_day ?? null, committed: row.committed != null ? Number(row.committed) === 1 : allPosted(row, p),
          ...(Number(row.matched) === 1 ? { matched: true } : {}),   // W1164 — a matched partner, not a friend
          ...(row.auto_reason ? { reason: String(row.auto_reason).split(',').filter(Boolean) } : {}) }   // W1268 — the card's tag
      : {}),
    // W695 — open ("Summon & Fill") hunts carry their intended size so the client can
    // render filled seats vs open seats + the leader's START NOW affordance.
    ...(row.fill_target ? { fill_target: row.fill_target } : {}),
    // W677 — party size rides along so the client renders the right roster without
    // sniffing for a partner2 key.
    party_size: participantIds(row).length,
    // W692 — the N-hunter roster: challenger first, then every ally (in seat order),
    // each with per-hunter progress + answered state. New clients render from this;
    // the legacy challenger/partner/partner2 keys below stay one release for old ones.
    party: participantIds(row).map((uid) => {
      const answered = uid === row.challenger_user_id
        ? true
        : !!(row.participants ?? []).find((pt) => pt.user_id === uid)?.joined_at;
      return {
        user_id: uid,
        alias: aliasMap.get(uid) ?? null,
        role: uid === row.challenger_user_id ? 'challenger' : 'ally',
        steps: cPrimary(uid),
        ...(isBoth ? { flights: p.flights.get(uid) || 0 } : {}),
        ...(isSleep ? { sleep_minutes: p.sleep.get(uid) || 0 } : {}),
        joined: answered,
      };
    }),
    // 2026-12-02 — the bar counts each hunter up to the cap (part_cap); a hunter's own number above stays what they walked.
    combined_steps: participantIds(row).reduce((s, uid) => s + Math.min(cPrimary(uid), capOn(row) ? partCap(Number(row.goal_steps) || 0, capRate(row)) : Infinity), 0) + (metric === 'flights' ? bankedFlights(row) : bankedSteps(row)),
    ...(capOn(row) ? { part_cap: partCap(Number(row.goal_steps) || 0, capRate(row)) } : {}),   // 60%, or 40% on a trio
    // W1248 — what hunters swapped out for stand-ins left with the team (already inside the combined totals).
    ...(bankedSteps(row) || bankedFlights(row) ? { banked_steps: bankedSteps(row), banked_flights: bankedFlights(row) } : {}),
    // W447 — dual-metric bosses also surface the SECOND (flights) stream + goal so the
    // client can render two progress bars; omitted for single-metric bosses.
    ...(isBoth ? { goal_flights: row.goal_flights ?? 0, combined_flights: combinedFlights(row, p) } : {}),
    // W686 — steps+sleep raid: sleep goal + combined total, in MINUTES.
    ...(isSleep ? { goal_sleep_minutes: row.goal_flights ?? 0, combined_sleep_minutes: combinedSleep(row, p) } : {}),
    challenger: {
      user_id: row.challenger_user_id,
      alias: aliasMap.get(row.challenger_user_id) ?? null,
      steps: cPrimary(row.challenger_user_id),
      ...(isBoth ? { flights: p.flights.get(row.challenger_user_id) || 0 } : {}),
      ...(isSleep ? { sleep_minutes: p.sleep.get(row.challenger_user_id) || 0 } : {}),
    },
    partner: {
      user_id: row.partner_user_id,
      alias: aliasMap.get(row.partner_user_id) ?? null,
      steps: cPrimary(row.partner_user_id),
      ...(isBoth ? { flights: p.flights.get(row.partner_user_id) || 0 } : {}),
      ...(isSleep ? { sleep_minutes: p.sleep.get(row.partner_user_id) || 0 } : {}),
      // W677 — trio-only: has this ally answered the summons yet? (pending UI)
      ...(row.partner2_user_id ? { joined: !!row.partner_joined_at } : {}),
    },
    // W677 — the trio's second ally (absent on duo instances).
    ...(row.partner2_user_id ? {
      partner2: {
        user_id: row.partner2_user_id,
        alias: aliasMap.get(row.partner2_user_id) ?? null,
        steps: cPrimary(row.partner2_user_id),
        ...(isBoth ? { flights: p.flights.get(row.partner2_user_id) || 0 } : {}),
        ...(isSleep ? { sleep_minutes: p.sleep.get(row.partner2_user_id) || 0 } : {}),
        joined: !!row.partner2_joined_at,
      },
    } : {}),
    starts_at: row.starts_at,
    ends_at: row.ends_at,
    time_remaining_ms: timeRemainingMs,
    resolved_at: row.resolved_at ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function loadInstance(env: Env, id: string): Promise<CoopBossRow | null> {
  const row = await env.DB.prepare('SELECT * FROM coop_boss_instances WHERE id = ?')
    .bind(id)
    .first<CoopBossRow>();
  if (!row) return null;
  row.participants = (await loadParticipants(env, [id])).get(id) ?? [];   // W692
  return row;
}

function isParticipant(row: CoopBossRow, userId: string): boolean {
  return participantIds(row).includes(userId);
}

// W371 — validate a verified-event step submission that is tagged with a
// co-op boss_instance_id. The submit endpoint (handleVerifiedEventsSubmit,
// duels.ts) calls this before inserting any boss-tagged row. Rejects
// anything but a REAL PARTICIPANT submitting to an ACTIVE instance INSIDE
// its [starts_at, ends_at] window. This is what makes the server-side win
// decision trustworthy: without it any client could POST a fabricated
// value for any instance, or bank post-deadline steps to win after the
// 24h window. (v1 still trusts the step VALUE itself per duels.ts; this
// caps abuse to in-window participant submissions — the cheap, high-value
// guard.) A 60s grace on each bound tolerates device/server clock skew.
export async function validateBossInstanceForUser(
  env: Env,
  userId: string,
  instanceId: string,
  eventType?: string,
): Promise<{ ok: boolean; reason?: string; days?: number; hoursElapsed?: number }> {
  const row = await env.DB.prepare(
    `SELECT boss_id, challenger_user_id, partner_user_id, partner2_user_id, status, starts_at, ends_at
       FROM coop_boss_instances WHERE id = ?`,
  )
    .bind(instanceId)
    .first<{
      boss_id: string;
      challenger_user_id: string;
      partner_user_id: string;
      partner2_user_id: string | null;
      status: string;
      starts_at: string | null;
      ends_at: string | null;
    }>();
  if (!row) return { ok: false, reason: 'BOSS_INSTANCE_NOT_FOUND' };
  // W677/W692 — every invited hunter is a full participant whose verified steps must
  // count toward the combined goal. This lean SELECT doesn't attach participants, so
  // check membership directly: challenger column, participant table (raid seats 4/5),
  // or the legacy partner columns (migration→deploy window fallback).
  if (row.challenger_user_id !== userId && row.partner_user_id !== userId && row.partner2_user_id !== userId) {
    const part = await env.DB.prepare(
      `SELECT 1 FROM coop_boss_participants WHERE instance_id = ? AND user_id = ? LIMIT 1`,
    )
      .bind(instanceId, userId)
      .first();
    if (!part) return { ok: false, reason: 'NOT_PARTICIPANT' };
  }
  if (row.status !== 'active') return { ok: false, reason: 'BOSS_NOT_ACTIVE' };
  // W397 — the event must carry a metric THIS boss counts (a flights boss only counts
  // flights_total; a steps boss only steps_total). W447 — a 'both' boss accepts EITHER
  // steps_total or flights_total (the dual hunt aggregates each stream separately).
  if (eventType && !metricAllowedForBoss(row.boss_id, eventType)) {
    return { ok: false, reason: 'WRONG_METRIC' };
  }
  const now = Date.now();
  const startMs = row.starts_at ? Date.parse(row.starts_at) : NaN;
  const endMs = row.ends_at ? Date.parse(row.ends_at) : NaN;
  if (Number.isFinite(startMs) && now < startMs - 60000) return { ok: false, reason: 'BEFORE_WINDOW' };
  // W686 — SLEEP submits get a long post-window grace: the third night can END
  // at (or after) the 72h mark, and HealthKit only syncs it after the hunter
  // wakes. The submitted VALUE is still window-clamped client-side (per-sample
  // overlap vs ends_at), so the grace widens delivery, never credit. Steps keep
  // the tight 60s bound (they submit in real time).
  const lateBound = (bossMetric(row.boss_id) === 'steps_sleep' && eventType === SLEEP_EVENT_TYPE)
    ? SLEEP_SUBMIT_GRACE_MS : 60000;
  if (Number.isFinite(endMs) && now > endMs + lateBound) return { ok: false, reason: 'AFTER_WINDOW' };
  // W1040 — the window in whole days, for the caller's per-day plausibility ceiling.
  const days = (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs)
    ? Math.max(1, Math.ceil((endMs - startMs) / 86_400_000)) : 4;
  // W1075 — hours since the hunt began, for the caller's time-based ceiling (a total that
  // could not have been walked in the time elapsed is refused whatever the window allows).
  const hoursElapsed = Number.isFinite(startMs) ? Math.max(0, (now - startMs) / 3_600_000) : undefined;
  return { ok: true, days, hoursElapsed };
}

// ── POST /v1/coop-boss — create (invite a friend) ───────────────────
// W925 — how many friends ONE duo summons may fan out to (one hunt per friend).
// Owner (2026-09-08): hunters may run several co-op hunts at once, so every
// accepted invite is its own hunt. Free hunters still meet the concurrent cap
// per created hunt; members are unlimited.
export const DUO_FANOUT_MAX = 5;
// W1075 — summons a hunter may have waiting for an answer at once.
export const PENDING_SUMMONS_MAX = 10;
/** W1339 — the first app build (APP_BUILD_TAG -wNNNN) that knows the half-each bosses. Summons and Auto both
 *  check it: an older app would show another boss and never pay the kill. */
export const HALF_EACH_MIN_W = 1340;
/** "3.0.33-w1340" → 1340; anything else → 0. */
export function buildWOf(build: string | null | undefined): number {
  const m = /-w(\d+)/i.exec(String(build || ''));
  return m ? Number(m[1]) || 0 : 0;
}

export async function handleCoopBossCreate(
  request: Request,
  env: Env,
  session: SessionPayload,
  ctx?: ExecutionContext,
): Promise<Response> {
  const rl = await env.RL_COOP_WRITE.limit({ key: session.userId });
  if (!rl.success) return jsonError(429, 'RATE_LIMITED', 'Slow down.');

  const body = (await readJsonObject(request)) as {
    partner_user_id?: unknown;
    partner2_user_id?: unknown;
    ally_user_ids?: unknown;
    boss_id?: unknown;
    fill_from_finder?: unknown;   // W695 — open the remaining seats to the raid finder
  } | null;
  if (!body) return jsonError(400, 'INVALID_BODY', 'Request body must be a JSON object.');

  const bossId = typeof body.boss_id === 'string' ? body.boss_id : '';
  // W1075 — own keys only: "constructor" / "__proto__" are inherited keys of a plain object.
  const cfg = Object.prototype.hasOwnProperty.call(COOP_BOSS_CFG, bossId) ? COOP_BOSS_CFG[bossId] : undefined;
  if (!cfg) return jsonError(400, 'UNKNOWN_BOSS', 'Unknown co-op boss id.');

  // W692 — N-hunter party bounds. A boss can specify a RANGE (minParty..maxParty,
  // e.g. the Grinning God raid: 4–6 since W1182); the legacy fixed
  // `partySize` (duo=2 / trio=3) is the fallback for both ends. The summoner is one
  // seat, so ally counts are party-minus-one.
  const fixedParty = cfg.partySize ?? 2;
  const minParty = cfg.minParty ?? fixedParty;
  const maxParty = cfg.maxParty ?? fixedParty;
  const minAllies = Math.max(1, minParty - 1);
  const maxAllies = Math.max(1, maxParty - 1);

  // Accept the N-hunter ally ARRAY; fall back to the legacy partner/partner2 fields
  // so an old client (which sends partner_user_id[/partner2_user_id]) still summons.
  let allies: string[];
  if (Array.isArray(body.ally_user_ids)) {
    allies = body.ally_user_ids.filter((x): x is string => typeof x === 'string' && x.length > 0);
  } else {
    allies = [body.partner_user_id, body.partner2_user_id].filter(
      (x): x is string => typeof x === 'string' && x.length > 0,
    );
  }

  // W1182 — the raid is 4–6 now: a leader who opens the rest to the finder (Summon & Fill) may pick
  // fewer than the minimum; the open hunt still can't START below minParty (handleRaidStart).
  const fillRequested = body.fill_from_finder === true && !!cfg.matchmaking;
  if (allies.length < (fillRequested ? 1 : minAllies)) {
    return jsonError(
      400,
      'MISSING_PARTNER',
      minAllies === 1
        ? 'Pick an ally to summon this hunt.'
        : `This hunt needs at least ${minParty} hunters — pick ${minAllies} allies.`,
    );
  }
  // W925 — a FIXED DUO summons may FAN OUT: several friends picked at once become one
  // duo hunt each (every accepted invite is its own hunt). Trios and raids keep their
  // exact party bounds.
  const fanOut = maxAllies === 1 && !cfg.matchmaking && allies.length > 1;
  if (fanOut && allies.length > DUO_FANOUT_MAX) {
    return jsonError(400, 'PARTY_SIZE', `Summon up to ${DUO_FANOUT_MAX} hunters at once — each one becomes their own hunt.`);
  }
  if (!fanOut && allies.length > maxAllies) {
    return jsonError(
      400,
      'PARTY_SIZE',
      maxAllies === 1
        ? 'This boss is a duo hunt — only one ally can be invited.'
        : `This hunt takes at most ${maxParty} hunters — pick up to ${maxAllies} allies.`,
    );
  }
  if (allies.includes(session.userId)) {
    return jsonError(400, 'SELF_PARTNER', 'You cannot co-op with yourself.');
  }
  if (new Set(allies).size !== allies.length) {
    return jsonError(400, 'DUPLICATE_ALLY', 'Pick different allies — no duplicates.');
  }

  // W695 — "Summon & Fill": open the remaining seats to the raid finder. Only a
  // matchmaking boss can fill, and only an UNDER-full party has seats to open (a
  // full party summons closed; a lone hunter uses the solo finder instead).
  const fillFromFinder = body.fill_from_finder === true;
  if (fillFromFinder) {
    if (!cfg.matchmaking) return jsonError(400, 'NO_MATCHMAKING', 'This hunt has no raid finder.');
    if (allies.length >= maxAllies) {
      return jsonError(400, 'PARTY_FULL', 'Your party is already full — summon it directly.');
    }
  }
  const fillTarget = fillFromFinder ? maxParty : null;

  if (fanOut) {
    // W925 — one duo hunt per picked friend. Each runs the full guard set on its own
    // (friendship, rank, the per-pair ALREADY_ACTIVE gate, the free-tier cap), so a
    // refusal for one friend never blocks the others. Partial success is a success:
    // the created hunts come back with the refusals named.
    const created: Record<string, unknown>[] = [];
    const refused: { user_id: string; error: string; detail: string }[] = [];
    let firstDeny: Response | null = null;
    for (const ally of allies) {
      const one = await createCoopHunt(env, session, ctx, cfg, bossId, [ally], null);
      if ('instance' in one) { created.push(one.instance); continue; }
      let j: { error?: string; detail?: string } = {};
      try { j = (await one.deny.clone().json()) as typeof j; } catch { /* keep empty */ }
      refused.push({ user_id: ally, error: j.error ?? 'ERROR', detail: j.detail ?? '' });
      if (!firstDeny) firstDeny = one.deny;
    }
    if (!created.length) return firstDeny ?? jsonError(500, 'INTERNAL', 'No hunt could be summoned.');
    return jsonOk({ ok: true, instance: created[0], instances: created, refused });
  }
  const one = await createCoopHunt(env, session, ctx, cfg, bossId, allies, fillTarget);
  if ('deny' in one) return one.deny;
  return jsonOk({ ok: true, instance: one.instance });
}

/** W925 — create ONE hunt (the guards, the atomic guarded insert, the participant rows,
 *  the summons pushes). The handler calls it once for a normal summons and once PER
 *  FRIEND for a fanned-out duo summons. `fillTarget` is the open-hunt size or null. */
/** 2026-12-06 — the W1281 sleep check for hand summons (the automatic hunts already have it). A hunter "tracks sleep" when
 *  their newest app-open of the last 7 days that reported it says Apple Health saw sleep on at least one of the last 7 nights
 *  (app_opens.sleep_nights, as coop-auto sleepersSince reads it). RenDIESEL summoned Richie to the Myrmidon King on 12/02 with
 *  no sleep on Richie's phone since 11/23: each hunter's part counts up to 60%, so the hunt could never fall. A failed read
 *  lets the summons through (the check must never block co-op on a database hiccup). */
export async function noSleepAmong(env: Env, uids: string[], nowMs: number = Date.now()): Promise<string[]> {
  const out: string[] = [];
  const since = Math.floor(nowMs / 1000) - 7 * 86_400;
  const sinceDay = new Date(nowMs - 8 * 86_400_000).toISOString().slice(0, 10);
  for (const uid of uids) {
    try {
      const r = await env.DB.prepare(
        `SELECT sleep_nights FROM app_opens WHERE user_id = ? AND date_utc >= ? AND opened_at >= ? AND sleep_nights IS NOT NULL
          ORDER BY opened_at DESC LIMIT 1`,
      ).bind(uid, sinceDay, since).first<{ sleep_nights: number | null }>();
      if (!(Number(r?.sleep_nights) >= 1)) out.push(uid);
    } catch (err) {
      console.error('[coop-boss] sleep check read failed', err);
    }
  }
  return out;
}
const SLEEP_BOSS_NOTE = 'This boss counts sleep from Apple Health.';

/** W1694 — C and up is for members once membership has started: the first of `uids` who is not one, or null. */
async function nonMemberFor(env: Env, bossId: string, uids: readonly string[]): Promise<string | null> {
  const cfg = COOP_BOSS_CFG[bossId];
  if (!cfg || cfg.memberOnly || !isMemberRank(cfg.rank) || !(await membershipLive(env))) return null;   // the raid has its own check
  for (const uid of uids) if (!(await readEntitlements(env, uid)).member) return uid;
  return null;
}
const MEMBERS_TEXT = 'C rank and up is for members.';

async function createCoopHunt(
  env: Env,
  session: SessionPayload,
  ctx: ExecutionContext | undefined,
  cfg: (typeof COOP_BOSS_CFG)[string],
  bossId: string,
  allies: string[],
  fillTarget: number | null,
): Promise<{ instance: Record<string, unknown> } | { deny: Response }> {
  for (const ally of allies) {
    if (!(await areAcceptedFriends(env, session.userId, ally))) {
      return { deny: jsonError(403, 'NOT_FRIENDS', 'You can only co-op with an accepted friend.') };
    }
  }
  const free = await nonMemberFor(env, bossId, [session.userId, ...allies]);   // W1694
  if (free === session.userId) return { deny: jsonError(403, 'MEMBERS_ONLY', MEMBERS_TEXT) };
  if (free) return { deny: jsonError(403, 'ALLY_NOT_MEMBER', 'C rank and up needs every hunter to be a member. You can meet at E and D.') };

  // W1339 — a half-each boss needs the app that knows it on the ally's phone: an older app shows another boss and never
  // pays the kill. The summoner picked it, so their app knows it; each ally's newest app-open is checked.
  if (cfg.halfEach) {
    for (const ally of allies) {
      const r = await env.DB.prepare('SELECT build FROM app_opens WHERE user_id = ? AND build IS NOT NULL ORDER BY opened_at DESC LIMIT 1')
        .bind(ally).first<{ build: string | null }>();
      if (buildWOf(r?.build) < HALF_EACH_MIN_W) {
        let who = '';
        try { who = (await getAliasMap(env, [ally])).get(ally) ?? ''; } catch { /* generic below */ }
        return { deny: jsonError(409, 'NEEDS_UPDATE', `${who || 'Your ally'} needs the latest update for this boss.`) };
      }
    }
  }

  // 2026-12-06 — a steps-and-sleep boss (the Myrmidon King) only for hunters whose phones track sleep, as the automatic hunts.
  if (cfg.metric === 'steps_sleep') {
    const none = await noSleepAmong(env, [session.userId, ...allies]);
    if (none.includes(session.userId)) {
      return { deny: jsonError(409, 'NO_SLEEP', `Your phone has no sleep in Apple Health from the last 7 nights. ${SLEEP_BOSS_NOTE}`) };
    }
    if (none.length) {
      let who = '';
      try { who = (await getAliasMap(env, [none[0]])).get(none[0]) ?? ''; } catch { /* generic below */ }
      return { deny: jsonError(409, 'ALLY_NO_SLEEP', `${who || 'Your ally'} has no sleep in Apple Health from the last 7 nights. ${SLEEP_BOSS_NOTE}`) };
    }
  }

  // W463 — summoner rank gate. A hunter may only INITIATE a hunt for a boss at
  // or below their OWN rank (the invited partner can be any rank — they're just
  // helping). Rank lives in the client-reported public_profile_summary (the app
  // is client-authoritative for rank), so this blocks the honest/casual over-rank
  // summon that was reported (a C-rank hunter sending a B-rank hunt). A missing
  // profile row defaults to E; a deliberately spoofing client is out of scope,
  // same trust model as the rest of the rank surface.
  const RANK_ORDER: Record<string, number> = { E: 0, D: 1, C: 2, B: 3, A: 4, S: 5, 'S+': 6 };
  const prof = await env.DB.prepare(
    'SELECT rank_tier FROM public_profile_summary WHERE user_id = ?',
  )
    .bind(session.userId)
    .first<{ rank_tier: string }>();
  const myRank = RANK_ORDER[prof?.rank_tier ?? 'E'] ?? 0;
  const bossRank = RANK_ORDER[cfg.rank] ?? 0;
  // W699 — a members-only raid (The Grinning God) gates on MEMBERSHIP alone (enforced
  // below), NOT rank: any member may summon it at any rank, per owner. Rank still gates
  // the ordinary rank bosses.
  if (!cfg.memberOnly && myRank < bossRank) {
    return { deny: jsonError(403, 'INSUFFICIENT_RANK', `You must reach ${cfg.rank} rank to summon this hunt.`) };
  }

  // W483 — ALLY rank gate (owner design change). Previously the invited partner could be
  // ANY rank ("they're just helping"); per owner, you may now only pair hunters who BOTH
  // meet the boss's prerequisite — a C-rank ally can no longer be invited to a B-rank hunt.
  // Same trust model + source as the summoner gate above (client-authoritative rank in
  // public_profile_summary; a missing row defaults to E, which matches the client's display).
  // W677 — applies to EVERY invited seat of a trio.
  for (const ally of allies) {
    const partnerProf = await env.DB.prepare(
      'SELECT rank_tier FROM public_profile_summary WHERE user_id = ?',
    )
      .bind(ally)
      .first<{ rank_tier: string }>();
    const partnerRank = RANK_ORDER[partnerProf?.rank_tier ?? 'E'] ?? 0;
    // W699 — members raid: allies are gated on MEMBERSHIP (checked just below), not rank.
    if (!cfg.memberOnly && partnerRank < bossRank) {
      return { deny: jsonError(403, 'ALLY_RANK', `Your ally must reach ${cfg.rank} rank to join this hunt.`) };
    }
  }

  // W1075 SECURITY — a ceiling on summons waiting for an answer, like the one on friend
  // requests (W1040): a summon-cancel loop fanned out five "Co-op Summons" pushes a cycle,
  // forty cycles a minute, to the same friends.
  const waiting = await env.DB.prepare(
    "SELECT COUNT(*) AS waiting FROM coop_boss_instances WHERE challenger_user_id = ? AND status = 'pending'",
  ).bind(session.userId).first<{ waiting: number }>();
  if ((Number(waiting?.waiting) || 0) >= PENDING_SUMMONS_MAX) {
    return { deny: jsonError(429, 'TOO_MANY_SUMMONS', 'You have too many summons waiting for an answer. Let some be answered first.') };
  }

  // W693 — members-only raid (The Grinning God). The summoner AND every invited ally
  // must hold an active membership; a non-member ally is refused here (they can't be
  // matched or invited into the mythic raid). The gate is re-checked at JOIN too, so a
  // membership that lapses between invite and answer can't slip a free hunter in.
  if (cfg.memberOnly) {
    const { member: summonerMember } = await readEntitlements(env, session.userId);
    if (!summonerMember) {
      return { deny: jsonError(403, 'MEMBERS_ONLY', 'The Grinning God answers only to members.') };
    }
    for (const ally of allies) {
      const { member: allyMember } = await readEntitlements(env, ally);
      if (!allyMember) {
        return { deny: jsonError(403, 'ALLY_NOT_MEMBER', 'Every hunter in this raid must be a member.') };
      }
    }
  }

  // W692 — the seat-agnostic dup predicate as a reusable SELECT: "a live instance of
  // this boss already CONTAINS the summoner together with ANY invited ally". Sourced
  // from the challenger column + the participant table + the legacy partner columns
  // (belt-and-suspenders across the migration→deploy window, when an instance an old
  // worker created may have partner columns but no participant rows yet). `P` pushes a
  // bind and returns '?'; passing the SAME closure to the fast-path check, the atomic
  // insert guard, and the post-insert re-derive keeps all three from ever drifting.
  const allyInList = (P: (v: unknown) => string) => allies.map((a) => P(a)).join(',');
  const dupSelect = (P: (v: unknown) => string) =>
    `SELECT 1 FROM coop_boss_instances i
      WHERE i.boss_id = ${P(bossId)} AND i.status IN ('pending','active')
        AND ( i.challenger_user_id = ${P(session.userId)}
              OR i.partner_user_id = ${P(session.userId)} OR i.partner2_user_id = ${P(session.userId)}
              OR EXISTS (SELECT 1 FROM coop_boss_participants p
                          WHERE p.instance_id = i.id AND p.user_id = ${P(session.userId)}) )
        AND ( i.challenger_user_id IN (${allyInList(P)})
              OR i.partner_user_id IN (${allyInList(P)}) OR i.partner2_user_id IN (${allyInList(P)})
              OR EXISTS (SELECT 1 FROM coop_boss_participants p2
                          WHERE p2.instance_id = i.id AND p2.user_id IN (${allyInList(P)})) )`;

  // W1267 — owner 2026-11-21: "You already have this hunt with Ricin". The refusal names the friend.
  const dupDeny = async (): Promise<Response> => {
    let who = '';
    if (allies.length === 1) { try { who = (await getAliasMap(env, allies)).get(allies[0]) ?? ''; } catch { /* generic below */ } }
    return jsonError(409, 'ALREADY_ACTIVE', who ? `You already have this hunt with ${who}.` : 'You already have this hunt with one of those hunters.');
  };

  {
    const fp: unknown[] = [];
    const existing = await env.DB.prepare(`${dupSelect((v) => (fp.push(v), '?'))} LIMIT 1`)
      .bind(...fp)
      .first();
    if (existing) {
      return { deny: await dupDeny() };
    }
  }

  // W1211 — one raid at a time (owner 2026-11-14), for the summoner and every ally
  if (isRaidBoss(bossId)) {
    const busy = await huntersInLiveRaid(env, bossId);
    if (busy.has(session.userId)) return { deny: jsonError(409, 'IN_RAID', 'You are already in a raid. One raid at a time.') };
    if (allies.some((a) => busy.has(a))) return { deny: jsonError(409, 'ALLY_IN_RAID', 'One of those hunters is already in a raid.') };
  }

  // W955 — no concurrent-hunt cap. The duplicate-hunt guard below is the only
  // thing a summons can still trip.

  const id = crypto.randomUUID();
  const partner1 = allies[0];
  const partner2 = allies[1] ?? null; // dual-write legacy columns for old clients

  // W674/W692 — atomic guarded insert (the race backstop). Re-checks the dup guard —
  // no live instance for this boss containing the summoner + any invited ally —
  // inside ONE INSERT … SELECT … WHERE, so two creates that both passed the
  // fast-path check cannot both land a row. W955 — the cap arm of this guard is
  // gone with the cap itself. The participant rows are written
  // in the SAME env.DB.batch (below), each guarded on the instance existing, so a lost
  // race writes neither the instance nor its participants. Anonymous `?` placeholders
  // are bound in build order via the `bind`/push helper.
  const insBinds: unknown[] = [];
  const IP = (v: unknown) => (insBinds.push(v), '?');
  const insertSql =
    `INSERT INTO coop_boss_instances
       (id, boss_id, boss_rank, challenger_user_id, partner_user_id, partner2_user_id,
        goal_steps, goal_flights, reward_souls, fill_target, status)
     SELECT ${IP(id)}, ${IP(bossId)}, ${IP(cfg.rank)}, ${IP(session.userId)}, ${IP(partner1)}, ${IP(partner2)},
            ${IP(cfg.goalSteps)}, ${IP(cfg.goalFlights ?? null)}, ${IP(cfg.rewardSouls)}, ${IP(fillTarget)}, 'pending'
      WHERE NOT EXISTS ( ${dupSelect(IP)} )`;

  // Batch: instance insert (statement 0) + one participant row per ally, each guarded
  // on the instance existing so a lost cap/dup race writes no orphan participant rows.
  const batchStmts = [env.DB.prepare(insertSql).bind(...insBinds)];
  for (const ally of allies) {
    batchStmts.push(
      env.DB
        .prepare(
          `INSERT OR IGNORE INTO coop_boss_participants (instance_id, user_id, joined_at)
             SELECT ?1, ?2, NULL WHERE EXISTS (SELECT 1 FROM coop_boss_instances WHERE id = ?1)`,
        )
        .bind(id, ally),
    );
  }
  const batchRes = await env.DB.batch(batchStmts);
  const insMeta = batchRes[0]?.meta;

  if (!(insMeta && Number(insMeta.changes) >= 1)) {
    // A concurrent create won the race between the fast-path checks and the insert.
    // Re-derive which guard blocked us so the client keeps its specific 409.
    const dp: unknown[] = [];
    const dup = await env.DB.prepare(`${dupSelect((v) => (dp.push(v), '?'))} LIMIT 1`)
      .bind(...dp)
      .first();
    // W955 — with the cap gone the dup guard is the ONLY arm of the insert's
    // WHERE, so a lost race is a duplicate by construction. The re-read stays
    // so the refusal names the real reason rather than guessing.
    if (dup) return { deny: await dupDeny() };
    return { deny: await dupDeny() };
  }

  const row = await loadInstance(env, id);
  if (!row) return { deny: jsonError(500, 'INTERNAL', 'Failed to read back created instance.') };
  // W694 review — a hand-picked summons commits these hunters to a hunt of this boss;
  // drop any stale raid-finder rows they hold for it (best-effort: the inverse of the
  // finder's "already on a live hunt" gate, so queued-AND-hunting can't coexist).
  try {
    await env.DB.batch(
      [session.userId, ...allies].map((uid) =>
        env.DB.prepare('DELETE FROM raid_queue WHERE user_id = ? AND boss_id = ?').bind(uid, bossId),
      ),
    );
  } catch (_) { /* cleanup only — never fail the create */ }
  const aliasMap = await getAliasMap(env, participantIds(row));
  // W603 — push the invited partner NOW (the co-op badge only surfaced this on
  // their next app-open; this makes the summons a live event). bossId rides in
  // the payload so a tapped push can deep-link straight to the hunt.
  // W677 — every invited seat gets the summons.
  // W1075 — one summons push per (summoner, ally) per hour: a second summons inside the
  // hour still creates the hunt (the badge shows it) but rings no phone.
  if (ctx)
    for (const ally of allies) {
      let pushedRecently = false;
      try {
        const recent = await env.DB.prepare(
          `SELECT 1 FROM coop_boss_instances i
            WHERE i.challenger_user_id = ? AND i.id <> ?
              AND i.created_at > datetime('now', '-1 hour')
              AND (i.partner_user_id = ? OR i.partner2_user_id = ?
                   OR EXISTS (SELECT 1 FROM coop_boss_participants p WHERE p.instance_id = i.id AND p.user_id = ?))
            LIMIT 1`,
        ).bind(session.userId, id, ally, ally, ally).first();
        pushedRecently = !!recent;
      } catch { /* a failed check means the push goes out, as before */ }
      if (pushedRecently) continue;
      ctx.waitUntil(
        notifyUser(env, ally, {
          title: 'Co-op Summons',
          body: `${session.alias} summoned you to a co-op hunt.`,
          type: 'coop_invite',
          data: { bossId },
        }),
      );
    }
  return { instance: serializeCoop(row, aliasMap, session.userId, emptyProgress()) };
}

// ── GET /v1/coop-boss — list caller's instances ─────────────────────
// W1517 (owner 2026-12-10: "Make sure that this kill log is up to date"; his log showed 363 co-op kills, the server holds 383
// won hunts) — every co-op win, counted per boss, from the whole history. The Kill Log counted wins as they landed on the
// phone, and the hunt list it backfilled from stops at the newest hunts, so a win the phone never saw was never counted.
// A seat counts when the hunter joined it (an invite never answered is not a kill).
export async function handleCoopBossKills(
  _request: Request,
  env: Env,
  session: SessionPayload,
): Promise<Response> {
  const rl = await env.RL_FRIENDS_READ.limit({ key: session.userId });
  if (!rl.success) return jsonError(429, 'RATE_LIMITED', 'Slow down.');
  const rows = await env.DB.prepare(
    `SELECT boss_id, COUNT(*) AS n FROM coop_boss_instances
      WHERE status = 'completed' AND result = 'success'
        AND (challenger_user_id = ?1
             OR id IN (SELECT instance_id FROM coop_boss_participants WHERE user_id = ?1 AND joined_at IS NOT NULL))
      GROUP BY boss_id`,
  ).bind(session.userId).all<{ boss_id: string; n: number }>();
  const kills: Record<string, number> = {};
  for (const r of rows.results ?? []) if (r && r.boss_id) kills[r.boss_id] = Number(r.n) || 0;
  return jsonOk({ ok: true, kills });
}

export async function handleCoopBossList(
  _request: Request,
  env: Env,
  session: SessionPayload,
): Promise<Response> {
  const rl = await env.RL_FRIENDS_READ.limit({ key: session.userId });
  if (!rl.success) return jsonError(429, 'RATE_LIMITED', 'Slow down.');

  const rows = await env.DB.prepare(
    // W788 — LIVE hunts sort FIRST, resolved ones after. The old plain
    // `ORDER BY updated_at DESC LIMIT 20` silently DROPPED a live hunt: resolving a
    // hunt bumps its updated_at, so completed/expired rows float to the top and
    // crowd out active ones. The owner's Grinning God raid (active, ~24h left) sat
    // at position 21 behind 12 dead duo hunts and vanished from The Pacts entirely —
    // it read as "cancelled" when the row was perfectly healthy. With 224 resolved
    // rows against 9 live ones on that account, this was going to keep happening.
    // Sorting by liveness first means a live hunt can never be evicted by a finished
    // one; recency still orders within each group.
    // W1094 — and every hunt whose win this viewer has not claimed yet rides along outside the
    // LIMIT: with one automatic hunt per friend per day, a hunter away for a week would otherwise
    // see settled wins pushed off the end of the list before _awardCoopKill ever saw them.
    `SELECT * FROM coop_boss_instances
      WHERE id IN (
        SELECT id FROM (
          SELECT id FROM coop_boss_instances
           WHERE challenger_user_id = ?1
              OR partner_user_id = ?1
              OR partner2_user_id = ?1
              OR id IN (SELECT instance_id FROM coop_boss_participants WHERE user_id = ?1)
           ORDER BY CASE WHEN status IN ('pending', 'active') THEN 0 ELSE 1 END,
                    updated_at DESC
           LIMIT ?2)
        UNION
        SELECT instance_id FROM (
          SELECT instance_id FROM coop_boss_awards WHERE user_id = ?1 AND claimed = 0 LIMIT 40)
      )
      ORDER BY CASE WHEN status IN ('pending', 'active') THEN 0 ELSE 1 END,
               updated_at DESC`,
  )
    .bind(session.userId, MAX_LIST)
    .all<CoopBossRow>();

  const list = rows.results ?? [];
  const ids = list.map((r) => r.id);
  // W692 — attach participant rows (one batch query) so participantIds() + serialize
  // see the full N-hunter party, not just the legacy partner columns.
  const partsByInstance = await loadParticipants(env, ids);
  for (const r of list) r.participants = partsByInstance.get(r.id) ?? [];
  const userIds = new Set<string>();
  for (const r of list) for (const uid of participantIds(r)) userIds.add(uid);
  const [progByInstance, aliasMap, awardByInstance] = await Promise.all([
    getCoopProgressForInstances(env, ids),
    getAliasMap(env, Array.from(userIds)),
    getViewerAwardsForInstances(env, ids, session.userId),   // W463.1 — caller's drop credits
  ]);

  const instances = list.map((r) =>
    serializeCoop(r, aliasMap, session.userId, progByInstance.get(r.id) ?? emptyProgress(), awardByInstance.get(r.id) ?? null),
  );
  // W1094 — which friends (or '*' = everything) this viewer switched automatic hunts off for.
  let autoOff: string[] = [];
  try {
    const off = await env.DB.prepare('SELECT friend_user_id FROM coop_auto_optouts WHERE user_id = ? ORDER BY created_at')
      .bind(session.userId)
      .all<{ friend_user_id: string }>();
    autoOff = (off.results ?? []).map((r) => r.friend_user_id);
  } catch {
    autoOff = [];   // pre-0069 database
  }
  return jsonOk({ ok: true, instances, auto_off: autoOff });
}

// ── GET /v1/coop-boss/:id — detail ──────────────────────────────────
export async function handleCoopBossGet(
  _request: Request,
  env: Env,
  session: SessionPayload,
  id: string,
): Promise<Response> {
  const rl = await env.RL_FRIENDS_READ.limit({ key: session.userId });
  if (!rl.success) return jsonError(429, 'RATE_LIMITED', 'Slow down.');

  const row = await loadInstance(env, id);
  if (!row) return jsonError(404, 'NOT_FOUND', 'Co-op hunt not found.');
  if (!isParticipant(row, session.userId)) {
    return jsonError(403, 'FORBIDDEN', 'You are not part of this co-op hunt.');
  }
  const prog = await getCoopProgress(env, row.id);
  const aliasMap = await getAliasMap(env, participantIds(row));
  const award = await getViewerAward(env, row.id, session.userId);   // W463.1
  // W801 — the recent battle-cry tail rides the detail so every partner's log
  // can replay it (ascending, capped at 6; senders are always participants so
  // the aliasMap already covers them).
  let recentEmotes: { user_id: string; alias: string | null; emote: string; created_at: string }[] = [];
  try {
    const em = await env.DB.prepare(
      'SELECT user_id, emote, created_at FROM coop_emotes WHERE instance_id = ? ORDER BY id DESC LIMIT 6',
    )
      .bind(row.id)
      .all<{ user_id: string; emote: string; created_at: string }>();
    recentEmotes = (em.results ?? []).reverse().map((r) => ({
      user_id: r.user_id,
      alias: aliasMap.get(r.user_id) ?? null,
      emote: r.emote,
      created_at: r.created_at,
    }));
  } catch {
    // Pre-0045 database or transient read failure — the detail must still serve.
  }
  const payload = serializeCoop(row, aliasMap, session.userId, prog, award);
  payload.recent_emotes = recentEmotes;
  return jsonOk({ ok: true, instance: payload });
}

// ── POST /v1/coop-boss/:id/join — partner accepts ───────────────────
// W1370 — what stands in the way, by name (owner 2026-11-30: an accept was refused for an October pact of the same boss
// with the same hunter, still waiting on a third, and nothing said so).
export async function twinDetail(env: Env, me: string, others: string[], twinId: string | undefined): Promise<string> {
  const generic = 'You already have this hunt with one of these hunters.';
  try {
    const twin = twinId ? await loadInstance(env, twinId) : null;
    const shared = twin ? participantIds(twin).filter((u) => !!u && u !== me && others.includes(u)) : others;
    const waiting = twin && twin.status === 'pending' ? (twin.participants ?? []).filter((x) => !x.joined_at && x.user_id !== me).map((x) => x.user_id) : [];
    const names = await getAliasMap(env, Array.from(new Set([...shared, ...waiting])));
    const list = (ids: string[]) => ids.map((u) => names.get(u) ?? '').filter(Boolean).join(' and ');
    const who = shared.length === 1 || twin ? list(shared) : '';
    if (!who) return generic;
    const on = list(waiting);
    return `You already have this hunt with ${who}.${on ? ` It is still waiting for ${on}.` : ''}`;
  } catch {
    return generic;
  }
}

// W1370 — a pact nobody has answered for a week ends (owner 2026-11-30: "Yes fix the pacts too"; some had waited since
// September, and each still counted as a live hunt of its boss with those hunters). Cancelled, never started: the app
// returns any fee. Never a raid or a Summon & Fill party (those keep their own clocks), never one with steps banked.
export const STALE_PACT_DAYS = 7;
export async function sweepStalePacts(env: Env): Promise<number> {
  const ago = `-${STALE_PACT_DAYS} days`;
  const res = await env.DB.prepare(
    `UPDATE coop_boss_instances
        SET status = 'cancelled', resolved_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE status = 'pending' AND starts_at IS NULL AND fill_target IS NULL
        AND COALESCE(auto, 0) = 0 AND COALESCE(banked_steps, 0) = 0 AND COALESCE(banked_flights, 0) = 0 AND paused_remaining_ms IS NULL
        AND created_at < datetime('now', ?) AND updated_at < datetime('now', ?)
        AND NOT EXISTS (SELECT 1 FROM coop_boss_participants p
                         WHERE p.instance_id = coop_boss_instances.id AND p.joined_at > datetime('now', ?))`,
  ).bind(ago, ago, ago).run();
  return res.meta ? Number(res.meta.changes) || 0 : 0;
}

export async function handleCoopBossJoin(
  _request: Request,
  env: Env,
  session: SessionPayload,
  id: string,
  ctx?: ExecutionContext,
): Promise<Response> {
  const rl = await env.RL_COOP_WRITE.limit({ key: session.userId });
  if (!rl.success) return jsonError(429, 'RATE_LIMITED', 'Slow down.');

  const row = await loadInstance(env, id);
  if (!row) return jsonError(404, 'NOT_FOUND', 'Co-op hunt not found.');
  // W692 — the invited seats now live in coop_boss_participants (attached to `row`
  // by loadInstance). The joiner must be one of them, and not the challenger.
  const parts = row.participants ?? [];
  const mySeat = parts.find((p) => p.user_id === session.userId);
  if (!mySeat) {
    return jsonError(403, 'FORBIDDEN', 'Only the invited hunter can join this hunt.');
  }
  if (row.status !== 'pending') {
    return jsonError(400, 'BAD_STATE', `Cannot join from status "${row.status}".`);
  }
  // A seat answers only once; the hunt stays 'pending' until EVERY seat has answered
  // (the clock must not run against a half-formed party).
  if (mySeat.joined_at) {
    return jsonError(400, 'ALREADY_JOINED', 'You already answered this summons — waiting on the rest of the party.');
  }

  // W693 — members-only raid: the JOINER must be a member too (re-checked here so a
  // membership lapse between invite/match and answer can't slip a free hunter in).
  const joinCfg = COOP_BOSS_CFG[row.boss_id];
  if (joinCfg?.memberOnly) {
    const { member } = await readEntitlements(env, session.userId);
    if (!member) {
      return jsonError(403, 'MEMBERS_ONLY', 'The Grinning God answers only to members.');
    }
  }

  if (await nonMemberFor(env, row.boss_id, [session.userId])) return jsonError(403, 'MEMBERS_ONLY', MEMBERS_TEXT);   // W1694

  // 2026-12-06 — the sleep check again on the answer: a summons sent before it, or a phone that stopped tracking since.
  if (joinCfg?.metric === 'steps_sleep' && (await noSleepAmong(env, [session.userId])).length) {
    return jsonError(409, 'NO_SLEEP', `Your phone has no sleep in Apple Health from the last 7 nights. ${SLEEP_BOSS_NOTE}`);
  }

  // W1211 — one raid at a time: answering a raid summons while already in another raid is refused
  if (isRaidBoss(row.boss_id)) {
    const busy = await huntersInLiveRaid(env, row.boss_id, row.id);
    if (busy.has(session.userId)) return jsonError(409, 'IN_RAID', 'You are already in a raid. One raid at a time.');
  }

  // W955 — answering a summons is never refused for volume. Saying yes to a
  // friend was the single most punished action in the old cap.

  // W1267 — but it IS refused when it would make a second live hunt of this boss with the same hunter
  // (owner 2026-11-21: one live hunt per pair per boss). Ricin's Twin Maw invite to Anthony waited from
  // 11/20 7:30 AM PST until 11/21 11:16 AM, by when the midnight pass had made their automatic Twin Maw.
  // The invite stays: it can be answered once the other hunt ends, or declined.
  // W1442 — only a hunt you are IN stands in the way: one you lead, or one you have joined. An invite you have not answered
  // is not yours yet (owner 2026-12-03, 11:00 PM PST: Julius's and Ricin's Threefold Court summons each named him and
  // RenDIESEL, so each refused the other, his Accept all was refused twice and the Co-op tab still read 2: "i've already
  // answered"). The first answer now goes through; the second is the true twin and says so.
  {
    const others = Array.from(new Set(participantIds(row).filter((u) => !!u && u !== session.userId)));
    if (others.length) {
      const inList = others.map(() => '?').join(',');
      const me = session.userId;
      const twin = await env.DB.prepare(
        `SELECT 1 AS dup, i.id AS id FROM coop_boss_instances i /* W1267 join dup */
          WHERE i.boss_id = ? AND i.id <> ? AND i.status IN ('pending','active')
            AND ( i.challenger_user_id = ?
                  OR EXISTS (SELECT 1 FROM coop_boss_participants p WHERE p.instance_id = i.id AND p.user_id = ? AND p.joined_at IS NOT NULL) )
            AND ( i.challenger_user_id IN (${inList}) OR i.partner_user_id IN (${inList}) OR i.partner2_user_id IN (${inList})
                  OR EXISTS (SELECT 1 FROM coop_boss_participants p2 WHERE p2.instance_id = i.id AND p2.user_id IN (${inList})) )
          LIMIT 1`,
      ).bind(row.boss_id, row.id, me, me, ...others, ...others, ...others, ...others).first<{ dup: number; id?: string }>();
      if (twin) return jsonError(409, 'ALREADY_ACTIVE', await twinDetail(env, me, others, twin.id));
    }
  }

  const cfg = COOP_BOSS_CFG[row.boss_id];
  const windowHours = cfg ? cfg.windowHours : 24;
  const nowMs = Date.now();
  const startsAt = new Date(nowMs).toISOString();
  const endsAt = new Date(nowMs + windowHours * 3600 * 1000).toISOString();

  // W692 — stamp THIS seat's participant row (guarded — only if unanswered), then
  // activate IFF NO seat is still unanswered. All statements run in ONE env.DB.batch
  // (an implicit transaction — W677 #4): a failure between them can't strand a fully-
  // answered row still 'pending' (nothing could re-activate it, since ALREADY_JOINED
  // blocks re-joins). Concurrency: two simultaneous joins each stamp their OWN row and
  // at most one batch's activation UPDATE matches (status='pending' + zero NULL seats),
  // so the clock starts exactly once, when the party is full. The legacy partner_joined
  // columns are dual-written for old clients (allies[0]→partner, allies[1]→partner2).
  const legacyCol =
    row.partner_user_id === session.userId
      ? 'partner_joined_at'
      : row.partner2_user_id === session.userId
        ? 'partner2_joined_at'
        : null;
  const joinStmts = [
    env.DB
      .prepare(
        `UPDATE coop_boss_participants SET joined_at = CURRENT_TIMESTAMP
          WHERE instance_id = ? AND user_id = ? AND joined_at IS NULL`,
      )
      .bind(id, session.userId),
  ];
  if (legacyCol) {
    joinStmts.push(
      env.DB
        .prepare(
          `UPDATE coop_boss_instances SET ${legacyCol} = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
            WHERE id = ? AND status = 'pending' AND ${legacyCol} IS NULL`,
        )
        .bind(id),
    );
  }
  // W695 — an OPEN ("Summon & Fill") hunt does NOT activate when the invited friends
  // have all answered: it becomes READY and the raid finder fills its remaining seats
  // (activation happens at fill_target, or on the leader's explicit /start).
  joinStmts.push(
    env.DB
      .prepare(
        `UPDATE coop_boss_instances
            SET status = 'active', starts_at = ?, ends_at = ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ? AND status = 'pending'
            AND NOT EXISTS (SELECT 1 FROM coop_boss_participants WHERE instance_id = ? AND joined_at IS NULL)
            AND (fill_target IS NULL
                 OR (SELECT COUNT(*) + 1 FROM coop_boss_participants WHERE instance_id = ?) >= fill_target)`,
      )
      .bind(startsAt, endsAt, id, id, id),
  );
  await env.DB.batch(joinStmts);
  // W694 review — joining a hunt of this boss ends any raid-finder search for it
  // (inverse of the finder's "already on a live hunt" gate). Best-effort, OUTSIDE the
  // join batch: queue cleanup must never be able to fail the join itself.
  try {
    await env.DB.prepare('DELETE FROM raid_queue WHERE user_id = ? AND boss_id = ?').bind(session.userId, row.boss_id).run();
  } catch (_) { /* cleanup only */ }

  const refreshed = await loadInstance(env, id);
  if (!refreshed) return jsonError(500, 'INTERNAL', 'Failed to read back joined instance.');
  const aliasMap = await getAliasMap(env, participantIds(refreshed));
  // W603 — push the moment the hunt goes LIVE to every participant except the joiner.
  // W692 — an EARLIER answer (seats still open) instead tells the summoner how many
  // hunters are still awaited.
  if (ctx) {
    if (refreshed.status === 'active') {
      for (const uid of participantIds(refreshed)) {
        if (uid === session.userId) continue;
        ctx.waitUntil(
          notifyUser(env, uid, {
            title: 'The Hunt Begins',
            body: `${session.alias} answered the summons — the hunt is on.`,
            type: 'coop_joined',
            data: { bossId: refreshed.boss_id },
          }),
        );
      }
    } else {
      const stillOut = (refreshed.participants ?? []).filter((p) => !p.joined_at).length;
      ctx.waitUntil(
        notifyUser(env, refreshed.challenger_user_id, {
          title: 'Ally Answered',
          body:
            stillOut === 1
              ? `${session.alias} answered your summons — waiting on one more ally.`
              : `${session.alias} answered your summons — waiting on ${stillOut} more allies.`,
          type: 'coop_joined',
          data: { bossId: refreshed.boss_id },
        }),
      );
      // W761 — nudge the OTHER still-pending seats too (the "James fix"). The
      // original summons push fires exactly once at create, so a seat whose
      // device registered for push AFTER that moment never hears about the hunt
      // again. Every answer now re-pings the holdouts with the filling count —
      // social proof + a fresh deep-link. Naturally bounded: a seat can receive
      // at most (party−2) of these across the whole pending life, and only
      // while the hunt is still pending. type 'coop_invite' rides the same
      // client deep-link path as the original summons.
      const partyTotal = (refreshed.participants ?? []).length + 1;   // + challenger
      const answered = partyTotal - stillOut;
      const bossName = COOP_BOSS_NAMES[refreshed.boss_id] ?? 'the hunt';
      for (const p of refreshed.participants ?? []) {
        if (p.joined_at || p.user_id === session.userId) continue;
        ctx.waitUntil(
          notifyUser(env, p.user_id, {
            title: 'The Party Waits',
            body: `${answered}/${partyTotal} have answered ${bossName} — your seat is still open.`,
            type: 'coop_invite',
            data: { bossId: refreshed.boss_id },
          }),
        );
      }
    }
  }
  return jsonOk({ ok: true, instance: serializeCoop(refreshed, aliasMap, session.userId, emptyProgress()) });
}

// ── W761 — 24h summons-reminder sweep (cron) ────────────────────────
// One-time re-push for every seat that has sat unanswered on a still-pending
// hunt for 24+ hours. Catches the seat that was token-less when the original
// create-time push fired (fresh install / push-less build): by a day later the
// invitee has usually opened the app once, so a token exists NOW even though
// none did at summons time. reminded_at (0043) marks the seat BEFORE the push
// so the every-2-minute cron can never double-send — a lost push is not
// retried, mirroring the create-time best-effort semantics. LIMIT bounds a
// worst-case backlog; the cron's cadence drains any remainder within minutes.
export async function sweepPendingSummonsReminders(env: Env, ctx?: ExecutionContext): Promise<void> {
  const due = await env.DB.prepare(
    `SELECT p.instance_id, p.user_id, i.boss_id, u.alias AS challenger_alias
       FROM coop_boss_participants p
       JOIN coop_boss_instances i ON i.id = p.instance_id
       JOIN users u ON u.id = i.challenger_user_id
      WHERE i.status = 'pending'
        AND p.joined_at IS NULL
        AND p.reminded_at IS NULL
        AND i.created_at < datetime('now', '-24 hours')
      LIMIT 20`,
  ).all<{ instance_id: string; user_id: string; boss_id: string; challenger_alias: string }>();

  for (const row of due.results ?? []) {
    // Mark FIRST, push second — the guarded UPDATE is the idempotency lock, so
    // an overlapping cron tick that loses the race sends nothing.
    const marked = await env.DB.prepare(
      `UPDATE coop_boss_participants SET reminded_at = CURRENT_TIMESTAMP
        WHERE instance_id = ? AND user_id = ? AND reminded_at IS NULL AND joined_at IS NULL`,
    )
      .bind(row.instance_id, row.user_id)
      .run();
    if (!(marked.meta && Number(marked.meta.changes) >= 1)) continue;
    const bossName = COOP_BOSS_NAMES[row.boss_id] ?? 'a co-op hunt';
    const push = notifyUser(env, row.user_id, {
      title: 'The Summons Still Stands',
      body: `${row.challenger_alias} summoned you to ${bossName} a day ago — your seat is still open.`,
      type: 'coop_invite',
      data: { bossId: row.boss_id },
    });
    if (ctx) ctx.waitUntil(push);
    else await push;
  }
}

// ── W798 — crunch-time reminder sweep (cron) ────────────────────────
// One-time push to EVERY seat of an active hunt that is ≤30 minutes from its
// window closing AND ≥80% of the way to the kill — "so close, land it" (owner:
// a hunt died at 94% because a partner didn't know their steps were unsynced).
// crunch_reminded_at (0044) stamps the INSTANCE before the pushes fire — the
// guarded UPDATE is the idempotency lock, so an overlapping tick sends nothing.
// A hunt under 80% when it enters the window is re-checked every tick until
// ends_at (the stamp only lands with the send), so a late surge still alerts.
export async function sweepCrunchTimeReminders(env: Env, ctx?: ExecutionContext): Promise<void> {
  // W1094 — ends_at is an ISO string ('…T…Z'); datetime('now') renders '… …', and as strings a
  // 'T' sorts above a space, so the old comparison matched only in the last half hour before
  // UTC midnight. Bind the same ISO form the rows carry.
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const soonIso = new Date(nowMs + 30 * 60 * 1000).toISOString();
  const due = await env.DB.prepare(
    `SELECT * FROM coop_boss_instances
      WHERE status = 'active'
        AND paused_remaining_ms IS NULL
        AND crunch_reminded_at IS NULL
        AND ends_at > ?1
        AND ends_at <= ?2
      ORDER BY ends_at ASC
      LIMIT 25`,
  ).bind(nowIso, soonIso).all<CoopBossRow>();
  const rows = due.results ?? [];
  if (!rows.length) return;
  const partsByInstance = await loadParticipants(env, rows.map((r) => r.id));
  const progByInstance = await getCoopProgressForInstances(env, rows.map((r) => r.id));
  for (const row of rows) {
    row.participants = partsByInstance.get(row.id) ?? [];
    const p = progByInstance.get(row.id) ?? emptyProgress();
    // Progress fraction mirrors isGoalMet: min across every REQUIRED stream.
    const metric = bossMetric(row.boss_id);
    const frac = (v: number, g: number) => (g > 0 ? v / g : 0);
    let pct: number;
    if (isHalfEach(row.boss_id)) pct = frac(halfEachDone(row, p), row.goal_steps);   // W1339 — capped halves
    else if (metric === 'both') pct = Math.min(frac(combinedSteps(row, p), row.goal_steps), frac(combinedFlights(row, p), row.goal_flights || 0));
    else if (metric === 'steps_sleep') pct = Math.min(frac(combinedSteps(row, p), row.goal_steps), frac(combinedSleep(row, p), row.goal_flights || 0));
    else if (metric === 'flights') pct = frac(combinedFlights(row, p), row.goal_steps);
    else pct = frac(combinedSteps(row, p), row.goal_steps);
    if (pct < 0.8 || pct >= 1) continue;   // not close enough yet / already a win awaiting resolve
    const marked = await env.DB.prepare(
      `UPDATE coop_boss_instances SET crunch_reminded_at = CURRENT_TIMESTAMP
        WHERE id = ? AND crunch_reminded_at IS NULL AND status = 'active'`,
    ).bind(row.id).run();
    if (!(marked.meta && Number(marked.meta.changes) >= 1)) continue;
    const bossName = COOP_BOSS_NAMES[row.boss_id] ?? 'Your co-op hunt';
    const pctShown = Math.min(99, Math.floor(pct * 100));
    // W808 (review F6) — metric-aware copy: "steps" on a flights-only boss read wrong.
    const driveWord = metric === 'flights' ? 'flights' : 'steps';
    for (const uid of participantIds(row)) {
      const push = notifyUser(env, uid, {
        title: 'The Hunt Nears Its End',
        body: `${bossName} is at ${pctShown}% with under 30 minutes left — open the hunt and drive your ${driveWord} home.`,
        type: 'coop_invite',
        data: { bossId: row.boss_id },
      });
      if (ctx) ctx.waitUntil(push);
      else await push;
    }
  }
}

// ── POST /v1/coop-boss/:id/decline — partner declines ───────────────
export async function handleCoopBossDecline(
  _request: Request,
  env: Env,
  session: SessionPayload,
  id: string,
): Promise<Response> {
  // W695 — on an OPEN ("Summon & Fill") pending hunt, a non-leader decline/leave
  // removes ONLY that seat (the party shrinks and the seat reopens to the finder) —
  // one hunter must not kill a forming party of four. A CLOSED hunt keeps the
  // original rule: one decline ends the whole summons (a hand-picked half-party
  // must never silently become a smaller hunt than was goaled).
  // W695 review — rate-limit BEFORE any DB read (all paths burn the same token).
  const rlDecline = await env.RL_COOP_WRITE.limit({ key: session.userId });
  if (!rlDecline.success) return jsonError(429, 'RATE_LIMITED', 'Slow down.');
  const row = await loadInstance(env, id);
  if (row && row.fill_target && row.status === 'pending' && row.challenger_user_id !== session.userId) {
    const mine = (row.participants ?? []).find((p) => p.user_id === session.userId);
    if (!mine) return jsonError(403, 'FORBIDDEN', 'You are not part of this co-op hunt.');
    const leaveRes = await env.DB.batch([
      // Guarded on the hunt STILL being pending (W695 review: an unguarded DELETE
      // raced the activation and ripped a hunter out of a live raid).
      env.DB
        .prepare(
          `DELETE FROM coop_boss_participants WHERE instance_id = ?1 AND user_id = ?2
             AND EXISTS (SELECT 1 FROM coop_boss_instances WHERE id = ?1 AND status = 'pending')`,
        )
        .bind(id, session.userId),
      // Clear a matching legacy partner column so the departed hunter can't be ghost-
      // matched later (the dup/cap predicates probe these columns; partner_user_id is
      // NOT NULL so it blanks to '' — no real user id ever equals ''). All CASE
      // expressions read the PRE-update row (SQLite semantics), so the tests are safe.
      // Guarded on pending like the DELETE (same race).
      env.DB
        .prepare(
          `UPDATE coop_boss_instances
              SET partner_user_id   = CASE WHEN partner_user_id  = ?2 THEN '' ELSE partner_user_id END,
                  partner_joined_at = CASE WHEN partner_user_id  = ?2 THEN NULL ELSE partner_joined_at END,
                  partner2_user_id   = CASE WHEN partner2_user_id = ?2 THEN NULL ELSE partner2_user_id END,
                  partner2_joined_at = CASE WHEN partner2_user_id = ?2 THEN NULL ELSE partner2_joined_at END,
                  updated_at = CURRENT_TIMESTAMP
            WHERE id = ?1 AND status = 'pending'`,
        )
        .bind(id, session.userId),
    ]);
    // If the guarded DELETE lost the race (the hunt went ACTIVE mid-leave), the
    // hunter is still IN the live raid — return the real state, not left_seat.
    const leftSeat = Number(leaveRes[0]?.meta?.changes ?? 0) > 0;
    const refreshed = await loadInstance(env, id);
    if (!refreshed) return jsonError(500, 'INTERNAL', 'Failed to read back instance.');
    const aliasMap = await getAliasMap(env, participantIds(refreshed));
    return jsonOk({
      ok: true,
      ...(leftSeat ? { left_seat: true } : {}),
      instance: serializeCoop(refreshed, aliasMap, session.userId, emptyProgress()),
    });
  }
  return setTerminalStatus(env, session, id, 'declined', 'partner', true /* W695 — RL already burned above */);
}

// ── POST /v1/coop-boss/:id/cancel — withdraw a PENDING invite (challenger
//    only) OR leave an ACTIVE hunt (either participant). W384.
//    Co-op has no economy/penalty stake (nothing is wagered; rewards land only
//    on a win), so leaving an active hunt simply forfeits both hunters' in-window
//    progress — there is nothing to refund and nothing to exploit.
export async function handleCoopBossCancel(
  _request: Request,
  env: Env,
  session: SessionPayload,
  id: string,
): Promise<Response> {
  const rl = await env.RL_COOP_WRITE.limit({ key: session.userId });
  if (!rl.success) return jsonError(429, 'RATE_LIMITED', 'Slow down.');

  const row = await loadInstance(env, id);
  if (!row) return jsonError(404, 'NOT_FOUND', 'Co-op hunt not found.');

  // W384.1 — participant gate FIRST (matches handleCoopBossGet/Resolve), so a
  // non-participant gets a uniform 403 for ANY status (no terminal-vs-active
  // state enumeration via 400-vs-403).
  if (!isParticipant(row, session.userId)) {
    return jsonError(403, 'FORBIDDEN', 'You are not part of this co-op hunt.');
  }
  const isChallenger = row.challenger_user_id === session.userId;

  if (row.status === 'pending') {
    // Withdraw an invite the partner hasn't accepted yet — challenger only
    // (the partner uses /decline instead).
    if (!isChallenger) {
      return jsonError(403, 'FORBIDDEN', 'Only the challenger can withdraw a pending invite.');
    }
  } else if (row.status === 'active') {
    // Leave an in-progress hunt — EITHER participant may (verified above).
    // Don't let a leave throw away an already-earned win: if the combined goal
    // is met it must resolve as a WIN, not vanish. (The client also auto-resolves
    // on goal-met; this guards the small race where a leave races the resolve.)
    const prog = await getCoopProgress(env, row.id);
    if (isGoalMet(row)(prog)) {
      return jsonError(409, 'ALREADY_WON', 'This hunt already hit its goal — claim the win instead.');
    }
  } else {
    return jsonError(400, 'BAD_STATE', `Cannot cancel from status "${row.status}".`);
  }

  const upd = await env.DB.prepare(
    `UPDATE coop_boss_instances
        SET status = 'cancelled', resolved_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND status IN ('pending','active')`,
  )
    .bind(id)
    .run();
  const cancelled = Number(upd?.meta?.changes ?? 0) > 0;

  const refreshed = await loadInstance(env, id);
  if (!refreshed) return jsonError(500, 'INTERNAL', 'Failed to read back instance.');
  const aliasMap = await getAliasMap(env, participantIds(refreshed));
  // W384.1 — if the cancel did NOT apply (it raced a /resolve or expiry that
  // committed a terminal status first), return the REAL current row with REAL
  // steps so the client can still award a won hunt and show correct totals.
  // When it DID cancel, the steps are irrelevant (empty map is fine).
  const prog = cancelled
    ? emptyProgress()
    : await getCoopProgress(env, refreshed.id);
  // W464.1 — if the cancel RACED a win (refreshed is completed/success), surface
  // the viewer's drop credit so the raced win flows through the same atomic claim
  // path as every other endpoint instead of the per-device fallback. A real
  // cancel (or any non-won state) has no credit.
  const award = cancelled ? null : await getViewerAward(env, refreshed.id, session.userId);
  return jsonOk({ ok: true, instance: serializeCoop(refreshed, aliasMap, session.userId, prog, award) });
}

/** Shared pending→terminal transition for decline/cancel. skipRl: the caller already
 *  burned the RL_COOP_WRITE token (W695 — decline rate-limits before its branch). */
async function setTerminalStatus(
  env: Env,
  session: SessionPayload,
  id: string,
  nextStatus: 'declined' | 'cancelled',
  who: 'partner' | 'challenger',
  skipRl?: boolean,
): Promise<Response> {
  if (!skipRl) {
    const rl = await env.RL_COOP_WRITE.limit({ key: session.userId });
    if (!rl.success) return jsonError(429, 'RATE_LIMITED', 'Slow down.');
  }

  const row = await loadInstance(env, id);
  if (!row) return jsonError(404, 'NOT_FOUND', 'Co-op hunt not found.');
  // W677/W692 — 'partner' means "an invited ally": ANY invited seat (participant row)
  // may decline, and one decline ends the whole summons (the challenger re-summons with
  // someone else — a half-party must never silently become a smaller hunt than was
  // priced/goaled). Sourced from the participant table so raid seats 4/5 (which have no
  // legacy partner column) can decline too.
  const allowed = who === 'partner'
    ? (row.participants ?? []).some((pt) => pt.user_id === session.userId)
    : row.challenger_user_id === session.userId;
  if (!allowed) {
    return jsonError(403, 'FORBIDDEN', `Only the ${who} can ${nextStatus === 'declined' ? 'decline' : 'cancel'} this hunt.`);
  }
  if (row.status !== 'pending') {
    return jsonError(400, 'BAD_STATE', `Cannot ${nextStatus} from status "${row.status}".`);
  }

  await env.DB.prepare(
    `UPDATE coop_boss_instances
        SET status = ?, resolved_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND status = 'pending'`,
  )
    .bind(nextStatus, id)
    .run();

  const refreshed = await loadInstance(env, id);
  if (!refreshed) return jsonError(500, 'INTERNAL', 'Failed to read back instance.');
  const aliasMap = await getAliasMap(env, participantIds(refreshed));
  return jsonOk({ ok: true, instance: serializeCoop(refreshed, aliasMap, session.userId, emptyProgress()) });
}

// ── POST /v1/coop-boss/:id/resolve — evaluate the hunt ──────────────
export async function handleCoopBossResolve(
  _request: Request,
  env: Env,
  session: SessionPayload,
  id: string,
  ctx?: ExecutionContext,   // W662 — for the hunt-complete push (waitUntil)
): Promise<Response> {
  const rl = await env.RL_COOP_WRITE.limit({ key: session.userId });
  if (!rl.success) return jsonError(429, 'RATE_LIMITED', 'Slow down.');

  const row = await loadInstance(env, id);
  if (!row) return jsonError(404, 'NOT_FOUND', 'Co-op hunt not found.');
  if (!isParticipant(row, session.userId)) {
    return jsonError(403, 'FORBIDDEN', 'You are not part of this co-op hunt.');
  }

  const prog = await getCoopProgress(env, row.id);
  const aliasMap = await getAliasMap(env, participantIds(row));

  // Idempotent: already resolved → return the stored verdict + live progress.
  if (row.status === 'completed' || row.status === 'expired') {
    const award = await getViewerAward(env, row.id, session.userId);   // W463.1
    return jsonOk({
      ok: true,
      resolved: true,
      already_resolved: true,
      instance: serializeCoop(row, aliasMap, session.userId, prog, award),
    });
  }
  if (row.status !== 'active') {
    return jsonError(400, 'BAD_STATE', `Cannot resolve from status "${row.status}".`);
  }

  const outcome = await resolveCoopInstance(env, row, prog, aliasMap, ctx);   // W1094 — shared with the cron sweep
  if (outcome === 'open') {
    // Still in progress — not an error, just not resolved yet.
    return jsonOk({
      ok: true,
      resolved: false,
      instance: serializeCoop(row, aliasMap, session.userId, prog),
    });
  }

  const refreshed = (await loadInstance(env, id)) ?? row;
  // W463.1 — on a WIN the viewer now has a fresh unclaimed award row; on a loss
  // there is no credit.
  const award = outcome === 'won' ? { owed: true, claimed: false } : null;
  return jsonOk({
    ok: true,
    resolved: true,
    instance: serializeCoop(refreshed, aliasMap, session.userId, prog, award),
  });
}

export type CoopResolveOutcome = 'won' | 'expired' | 'open';
/** W1094 — a settle this long after the window closed sends no push (the backlog rule). */
export const STALE_SETTLE_MS = 24 * 3600 * 1000;

/** W1094 — did every hunter on the row post at least one progress value (any stream)? This is
 *  the flame rule for automatic hunts: the day counts only when both apps ran. */
export function allPosted(row: CoopBossRow, p: CoopProgress): boolean {
  return participantIds(row).every((uid) => p.steps.has(uid) || p.flights.has(uid) || p.sleep.has(uid));
}

/** W1094 — THE settle decision, shared by POST /:id/resolve and the cron sweep
 *  (coop-auto.ts sweepCoopResolve), so a phone and the server can never disagree. A win lands
 *  the moment the goal is met; a defeat lands once the window has closed (+8h sleep grace).
 *  Exactly-once mechanics are unchanged from the handler this came out of: every UPDATE is
 *  guarded on status='active', awards back-fill on a lost race (W1040), and only the caller
 *  whose UPDATE flipped the row sends pushes (W662/W838). Automatic hunts (auto=1): `committed`
 *  is stamped at the flip, a defeat is silent, and a win pushes a hunter at most once a day. */
/** W1241 — owner 2026-11-18: "If a team completes a grinning god raid, it gets put on the friend's activity to be
 *  recognized by everyone". One post per won raid, under its MVP (W1354: the top share of steps and flights; a tie goes to the first in the
 *  party's order), naming the rest of the party: "defeated The Grinning God with A, B, C, D and E". Its
 *  client_event_id 'official:raid:<id>' puts it in every hunter's Hunter Activity and makes it likeable (the W1199
 *  record-book read), and UNIQUE(user_id, client_event_id) keeps it to one however many resolvers race. Builds
 *  before the one that styles it show it as a plain line. Never throws. */
export async function postRaidWin(
  env: Env,
  row: CoopBossRow,
  winners: readonly string[],
  prog: CoopProgress,
  aliasMap: Map<string, string>,
  nowMs: number = Date.now(),
): Promise<boolean> {
  try {
    const ids = winners.filter(Boolean);
    if (!ids.length) return false;
    // W1354 — the MVP is the top share of steps and flights (was the most steps)
    const mvp = clearShares(ids.map((id) => ({ id, steps: prog.steps.get(id) || 0, flights: prog.flights.get(id) || 0 })))[0]!.id;
    const names = ids.filter((uid) => uid !== mvp).map((uid) => aliasMap.get(uid) || 'a hunter');
    const list = names.length <= 1 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
    const boss = COOP_BOSS_NAMES[row.boss_id] ?? 'the raid boss';
    const label = (names.length ? 'defeated ' + boss + ' with ' + list : 'defeated ' + boss).slice(0, 200);
    const r = await env.DB.prepare(
      `INSERT INTO public_achievement_events (
          id, user_id, event_type, event_key, event_label, event_value, rarity,
          client_event_id, client_created_at, server_created_at, metadata_json
        ) VALUES (?, ?, 'raid_won', ?, ?, ?, ?, ?, ?, ?, NULL)
        ON CONFLICT(user_id, client_event_id) DO NOTHING`,
    ).bind(crypto.randomUUID(), mvp, row.boss_id, label, ids.length, row.boss_rank || 'S', 'official:raid:' + row.id, new Date(nowMs).toISOString(), nowMs).run();
    return Number(r?.meta?.changes ?? 0) > 0;
  } catch (err) {
    console.error('[coop] raid win post failed', err);
    return false;
  }
}

export async function resolveCoopInstance(
  env: Env,
  row: CoopBossRow,
  prog: CoopProgress,
  aliasMap: Map<string, string>,
  ctx?: ExecutionContext,
): Promise<CoopResolveOutcome> {
  if (row.status !== 'active') return 'open';
  const id = row.id;
  const isAuto = Number(row.auto) === 1;
  const committed = allPosted(row, prog) ? 1 : 0;
  const goalMet = isGoalMet(row)(prog);   // W447 — 'both' bosses require BOTH steps AND flights
  const endsMs = row.ends_at ? Date.parse(row.ends_at) : NaN;
  // W686 — a steps_sleep raid defers its DEFEAT verdict by the sleep grace: the
  // final night's (window-clamped) minutes arrive only after wake + HealthKit
  // sync. A WIN still lands the moment the goal is met; only expiry waits.
  const expiryGraceMs = bossMetric(row.boss_id) === 'steps_sleep' ? SLEEP_SUBMIT_GRACE_MS : 0;
  const expired = row.paused_remaining_ms == null && Number.isFinite(endsMs) && Date.now() >= endsMs + expiryGraceMs;   // W1262 — a waiting raid's clock is stopped
  // W1094 — the sweep now reaches hunts nobody's phone ever resolved, some weeks old. Their
  // verdicts still land (awards included), but a push about a hunt that closed more than a day
  // ago would read as noise, so a stale settle is quiet.
  const stale = Number.isFinite(endsMs) && Date.now() - endsMs > STALE_SETTLE_MS;

  // Win can land mid-window the instant the combined goal is reached.
  if (goalMet) {
    const upd = await env.DB.prepare(
      `UPDATE coop_boss_instances
          SET status = 'completed', result = 'success', committed = ?,
              resolved_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND status = 'active'`,
    )
      .bind(committed, id)
      .run();
    // W463.1 — durable per-participant drop credit (idempotent). EVERY hunter
    // (W677: 2 or 3) is now OWED a drop; each claims atomically before granting
    // client-side.
    const winners = participantIds(row);
    // W1040 SECURITY — awards only for a hunt that really ended COMPLETED. The insert used to run
    // whether or not the UPDATE above won: a cancel landing between the load and the UPDATE left
    // a cancelled hunt with claimable award rows. (Re-checked, not just `changes > 0`, so a
    // resolver that lost the race to another resolver still back-fills the rows.)
    let _won = Number(upd?.meta?.changes ?? 0) > 0;
    if (!_won) {
      const cur = await loadInstance(env, id);
      _won = !!cur && cur.status === 'completed';
    }
    if (_won) {
      await env.DB.batch(
        winners.map((uid) =>
          env.DB.prepare('INSERT OR IGNORE INTO coop_boss_awards (instance_id, user_id) VALUES (?, ?)').bind(id, uid),
        ),
      );
      if (!stale && isRaidBoss(row.boss_id)) await postRaidWin(env, row, winners, prog, aliasMap);   // W1241 — every hunter sees it
    }
    // W662 — push EVERY hunter that the hunt is won, EXACTLY ONCE. All clients
    // poll /resolve (and re-poll), but the `WHERE status='active'` guard means
    // only the request that actually flipped the row gets changes>0 — every later
    // post-win poll is a no-op here, so the push can't re-send. notifyUser never
    // throws and no-ops if push is unconfigured or a hunter has no device token.
    if (ctx && !stale && Number(upd?.meta?.changes ?? 0) > 0) {
      if (isAuto && !isRaidBoss(row.boss_id)) {
        await pushAutoWin(env, row, winners, aliasMap, ctx);
      } else if (isAuto) {
        // W1211 — an automatic raid's win is news every time: every hunter hears it, outside the
        // once-a-day automatic claim
        const bossName = COOP_BOSS_NAMES[row.boss_id] ?? 'the raid boss';
        for (const uid of winners) {
          ctx.waitUntil(notifyUser(env, uid, {
            title: 'Raid Complete', body: `Your raid party brought down ${bossName}.`, type: 'coop_complete', data: { bossId: row.boss_id, instanceId: id },
          }));
        }
      } else {
        const data = { bossId: row.boss_id, instanceId: id };
        for (const uid of winners) {
          const others = winners
            .filter((w) => w !== uid)
            .map((w) => aliasMap.get(w) ?? 'your ally');
          ctx.waitUntil(notifyUser(env, uid, {
            title: 'Hunt Complete', body: `You and ${others.join(' and ')} brought down your ${row.boss_rank}-rank quarry.`, type: 'coop_complete', data, names: others,
          }));
        }
      }
    }
    return 'won';
  }
  if (expired) {
    const upd = await env.DB.prepare(
      `UPDATE coop_boss_instances
          SET status = 'expired', result = 'defeat', committed = ?,
              resolved_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND status = 'active'`,
    )
      .bind(committed, id)
      .run();
    // W838 (Train 3, R4) — the loss used to be SILENT: the win path pushes
    // every hunter (W662 above), but an expired hunt just flipped the row and
    // said nothing — partners who weren't watching learned about the defeat
    // days later (or never), which quietly kills the rematch loop. Same
    // exactly-once mechanics as the win push: only the request that actually
    // flipped the row (changes>0 under the status='active' guard) sends.
    // The pact survives a loss (W813 commitment rule), so the copy says so —
    // the emotional exit ramp is "strike again", not "you failed".
    // W1094 — an automatic hunt's loss stays quiet: tomorrow's hunt comes by itself.
    if (!isAuto && !stale && ctx && Number(upd?.meta?.changes ?? 0) > 0) {
      const data = { bossId: row.boss_id, instanceId: id };
      for (const uid of participantIds(row)) {
        ctx.waitUntil(notifyUser(env, uid, {
          title: 'The Hunt Ends',
          body: `The ${row.boss_rank}-rank quarry slipped away this time. Your pact held — the flame still burns. Rally and strike again.`,
          type: 'coop_lost',
          data,
        }));
      }
    }
    return 'expired';
  }
  return 'open';
}

/** W1094 — one automatic-win push per hunter per Pacific day: users.coop_auto_push_day is
 *  the claim (guarded UPDATE before the send), so a hunter with ten friends hears about the
 *  first win and the rest of the day's wins wait for the tally on the next launch. */
async function pushAutoWin(
  env: Env,
  row: CoopBossRow,
  winners: string[],
  aliasMap: Map<string, string>,
  ctx: ExecutionContext,
): Promise<void> {
  const day = ptDayKey(Date.now());
  const bossName = COOP_BOSS_NAMES[row.boss_id] ?? 'the boss';
  for (const uid of winners) {
    let claimed = false;
    try {
      const stamp = await env.DB.prepare(
        'UPDATE users SET coop_auto_push_day = ?1 WHERE id = ?2 AND (coop_auto_push_day IS NULL OR coop_auto_push_day < ?1)',
      )
        .bind(day, uid)
        .run();
      claimed = Number(stamp?.meta?.changes ?? 0) > 0;
    } catch {
      claimed = false;   // pre-0069 database: no push rather than a push a day per hunt
    }
    if (!claimed) continue;
    const others = winners
      .filter((w) => w !== uid)
      .map((w) => aliasMap.get(w) ?? 'your friend');
    ctx.waitUntil(notifyUser(env, uid, {
      title: 'Hunt Complete',
      body: `You and ${others.join(' and ')} brought down ${bossName}.`,
      names: others,
      type: 'coop_complete',
      data: { bossId: row.boss_id, instanceId: row.id },
    }));
  }
}

// ── POST /v1/coop-boss/:id/claim — claim the durable drop credit (W463.1) ──
// Atomic, exactly-once-per-user. Only the device that flips this user's award
// row claimed 0→1 gets first=true and grants the souls+relic client-side; other
// devices (or a re-run) see first=false and skip. owed=false means no credit
// (a pre-feature hunt or a hunt this user wasn't a winner of).
export async function handleCoopBossClaim(
  _request: Request,
  env: Env,
  session: SessionPayload,
  id: string,
): Promise<Response> {
  const rl = await env.RL_COOP_WRITE.limit({ key: session.userId });
  if (!rl.success) return jsonError(429, 'RATE_LIMITED', 'Slow down.');

  const row = await loadInstance(env, id);
  if (!row) return jsonError(404, 'NOT_FOUND', 'Co-op hunt not found.');
  if (!isParticipant(row, session.userId)) {
    return jsonError(403, 'FORBIDDEN', 'You are not part of this co-op hunt.');
  }

  const upd = await env.DB.prepare(
    `UPDATE coop_boss_awards
        SET claimed = 1, claimed_at = datetime('now')
      WHERE instance_id = ? AND user_id = ? AND claimed = 0`,
  )
    .bind(id, session.userId)
    .run();
  const first = Number(upd?.meta?.changes ?? 0) > 0;
  const exists = await env.DB.prepare(
    'SELECT 1 AS ok FROM coop_boss_awards WHERE instance_id = ? AND user_id = ?',
  )
    .bind(id, session.userId)
    .first<{ ok: number }>();
  const owed = !!exists;
  return jsonOk({ ok: true, owed, claimed: owed, first });
}

// ── W694 — Raid-finder MATCHMAKING (the members raid) ───────────────────────
// A member who can't field a full party queues here; a matchmaking pass forms queued
// seekers into a party and spins up a LIVE (active) hunt with them all auto-joined
// (queuing IS the consent to start). Rides the W692 participant model.
//
// Liveness model. The TTL runs on the last_seen_at HEARTBEAT (COALESCE to created_at),
// NOT on created_at alone (which is the FIFO position).
//
// W702 — the queue is now PERSISTENT / ASYNC: a member queues, LEAVES the screen (even
// closes the app), and is paired in the BACKGROUND — either instantly by the next
// member's join, or by the matchmaking cron (runRaidMatchmakeSweep). Every formed raid
// pushes its hunters via notifyHuntLive, so a walk-away member is told the moment their
// raid goes live and nothing is ever matched silently. The TTL is therefore a long "still
// up for this?" horizon (24h), not the old 90s babysit timer — W694's short heartbeat-TTL
// deliberately aged out anyone off the lobby screen, which the auto-start push makes moot.
// The client no longer needs to heartbeat to hold its spot; a still-open lobby that keeps
// polling simply refreshes last_seen_at and rides the same 24h window.
const RAID_QUEUE_TTL_SEC = 24 * 3600;
// The heartbeat-TTL WHERE fragment (?T binds RAID_QUEUE_TTL_SEC). COALESCE tolerates a
// pre-heartbeat row shape.
const RAID_QUEUE_FRESH_SQL = `(strftime('%s','now') - strftime('%s', COALESCE(q.last_seen_at, q.created_at))) < ?T`;
const RANK_ORDER: Record<string, number> = { E: 0, D: 1, C: 2, B: 3, A: 4, S: 5, 'S+': 6 };

// Re-queue claimed seekers, PRESERVING their original created_at (FIFO position — the
// review's fairness finding: a raced-out hunter must not drop to the back of the line).
// last_seen_at defaults fresh so they don't instantly age out.
async function requeueSeekers(env: Env, bossId: string, rows: { user_id: string; created_at?: string | null }[]): Promise<void> {
  if (!rows.length) return;
  await env.DB.batch(
    rows.map((r) =>
      env.DB
        .prepare('INSERT OR IGNORE INTO raid_queue (user_id, boss_id, created_at) VALUES (?, ?, COALESCE(?, CURRENT_TIMESTAMP))')
        .bind(r.user_id, bossId, r.created_at ?? null),
    ),
  );
}

// Create a LIVE hunt from a set of matchmade hunters (challenger = first, rest are
// auto-joined participants). starts/ends stamped now; legacy partner columns dual-written.
async function formRaidInstance(
  env: Env,
  bossId: string,
  hunterIds: string[],
  ctx?: ExecutionContext,
): Promise<CoopBossRow | null> {
  const cfg = COOP_BOSS_CFG[bossId];
  if (!cfg || hunterIds.length < 2) return null;
  const id = crypto.randomUUID();
  const challenger = hunterIds[0];
  const allies = hunterIds.slice(1);
  const nowMs = Date.now();
  const startsAt = new Date(nowMs).toISOString();
  const endsAt = new Date(nowMs + cfg.windowHours * 3600 * 1000).toISOString();
  const stmts = [
    env.DB
      .prepare(
        `INSERT INTO coop_boss_instances
           (id, boss_id, boss_rank, challenger_user_id, partner_user_id, partner2_user_id,
            partner_joined_at, partner2_joined_at, goal_steps, goal_flights, reward_souls,
            status, starts_at, ends_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
      )
      .bind(
        id, bossId, cfg.rank, challenger, allies[0] ?? null, allies[1] ?? null,
        allies[0] ? startsAt : null, allies[1] ? startsAt : null,
        cfg.goalSteps, cfg.goalFlights ?? null, cfg.rewardSouls, startsAt, endsAt,
      ),
  ];
  for (const ally of allies) {
    stmts.push(
      env.DB
        .prepare(
          `INSERT OR IGNORE INTO coop_boss_participants (instance_id, user_id, joined_at)
             SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM coop_boss_instances WHERE id = ?1)`,
        )
        .bind(id, ally, startsAt),
    );
  }
  await env.DB.batch(stmts);
  const row = await loadInstance(env, id);
  if (row && ctx) {
    for (const uid of hunterIds) {
      ctx.waitUntil(
        notifyUser(env, uid, {
          title: 'Party Found',
          body: 'Your raid party is assembled — the hunt is on.',
          type: 'coop_joined',
          data: { bossId },
        }),
      );
    }
  }
  return row;
}

// W695 — a solo-only pool holds out for a FULL party this long before settling for a
// smaller one (owner: "fill toward 5"). Open party-hunts are unaffected (their leader
// decides via START NOW).
const RAID_SOLO_PATIENCE_SEC = 180;

// W695 — a READY open ("Summon & Fill") hunt: pending, fill_target set, every invited
// friend answered, seats still open. Oldest first (FIFO across hunts too).
interface OpenHunt { id: string; challenger_user_id: string; created_at: string; size: number; fill_target: number }
async function loadReadyOpenHunts(env: Env, bossId: string): Promise<OpenHunt[]> {
  const rows = await env.DB
    .prepare(
      `SELECT i.id, i.challenger_user_id, i.created_at, i.fill_target,
              (SELECT COUNT(*) + 1 FROM coop_boss_participants p WHERE p.instance_id = i.id) AS size
         FROM coop_boss_instances i
        WHERE i.boss_id = ?1 AND i.status = 'pending' AND i.fill_target IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM coop_boss_participants p2 WHERE p2.instance_id = i.id AND p2.joined_at IS NULL)
          AND (SELECT COUNT(*) + 1 FROM coop_boss_participants p3 WHERE p3.instance_id = i.id) < i.fill_target
        ORDER BY i.created_at`,
    )
    .bind(bossId)
    .all<OpenHunt>();
  return rows.results ?? [];
}

// Activate an open hunt IFF it reached its fill target (guarded — races safely with a
// leader /start or a second matchmaking pass). Returns true when THIS call activated.
async function activateIfFull(env: Env, huntId: string, windowHours: number): Promise<boolean> {
  const nowMs = Date.now();
  const startsAt = new Date(nowMs).toISOString();
  const endsAt = new Date(nowMs + windowHours * 3600 * 1000).toISOString();
  const upd = await env.DB
    .prepare(
      `UPDATE coop_boss_instances
          SET status = 'active', starts_at = ?, ends_at = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND status = 'pending' AND fill_target IS NOT NULL
          AND (SELECT COUNT(*) + 1 FROM coop_boss_participants WHERE instance_id = ?) >= fill_target`,
    )
    .bind(startsAt, endsAt, huntId, huntId)
    .run();
  return Number(upd?.meta?.changes ?? 0) > 0;
}

// Push "the hunt is on" to every hunter on a just-activated instance.
async function notifyHuntLive(env: Env, huntId: string, bossId: string, ctx?: ExecutionContext): Promise<void> {
  if (!ctx) return;
  const row = await loadInstance(env, huntId);
  if (!row || row.status !== 'active') return;
  for (const uid of participantIds(row)) {
    ctx.waitUntil(
      notifyUser(env, uid, {
        title: 'The Raid Begins',
        body: 'Your party is assembled — the hunt is on.',
        type: 'coop_joined',
        data: { bossId },
      }),
    );
  }
}

// W695 — merge open hunt B (younger) into open hunt A (older). ONE atomic env.DB.batch
// (a single D1 transaction — W695 review: a separate cancel-then-copy stranded B's
// party when A left 'pending' in the gap):
//   stmt 1 cancels B, guarded on B pending + A pending + the COMBINED size fitting A's
//          fill_target (capacity is checked atomically, not from a snapshot), stamping
//          result='merged' so a raced leader-cancel (no marker) is distinguishable;
//   stmts 2-3 copy B's roster + leader into A, guarded on B carrying the 'merged'
//          marker — inside the same transaction they run IFF stmt 1 applied.
// If stmt 1 lost (0 changes), NOTHING happened — B stands untouched. bossId is the
// BOSS id for the push deep-link (review: b.id broke it).
async function mergeOpenHunts(env: Env, bossId: string, a: OpenHunt, b: OpenHunt, ctx?: ExecutionContext): Promise<boolean> {
  const res = await env.DB.batch([
    env.DB
      .prepare(
        `UPDATE coop_boss_instances
            SET status = 'cancelled', result = 'merged', resolved_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?1 AND status = 'pending' AND fill_target IS NOT NULL
            AND EXISTS (SELECT 1 FROM coop_boss_instances WHERE id = ?2 AND status = 'pending' AND fill_target IS NOT NULL)
            AND ( (SELECT COUNT(*) + 1 FROM coop_boss_participants WHERE instance_id = ?2)
                + (SELECT COUNT(*) + 1 FROM coop_boss_participants WHERE instance_id = ?1) )
                <= (SELECT fill_target FROM coop_boss_instances WHERE id = ?2)`,
      )
      .bind(b.id, a.id),
    // B's answered allies … (never A's own challenger — belt-and-suspenders vs overlap)
    env.DB
      .prepare(
        `INSERT OR IGNORE INTO coop_boss_participants (instance_id, user_id, joined_at)
           SELECT ?1, user_id, CURRENT_TIMESTAMP FROM coop_boss_participants
            WHERE instance_id = ?2
              AND user_id <> (SELECT challenger_user_id FROM coop_boss_instances WHERE id = ?1)
              AND EXISTS (SELECT 1 FROM coop_boss_instances WHERE id = ?2 AND status = 'cancelled' AND result = 'merged')`,
      )
      .bind(a.id, b.id),
    // … and B's leader all become answered participants of A.
    env.DB
      .prepare(
        `INSERT OR IGNORE INTO coop_boss_participants (instance_id, user_id, joined_at)
           SELECT ?1, ?2, CURRENT_TIMESTAMP
            WHERE EXISTS (SELECT 1 FROM coop_boss_instances WHERE id = ?3 AND status = 'cancelled' AND result = 'merged')`,
      )
      .bind(a.id, b.challenger_user_id, b.id),
  ]);
  if (!(Number(res[0]?.meta?.changes ?? 0) > 0)) return false;   // raced a start/cancel/fill — B stands
  if (ctx) {
    const merged = await loadInstance(env, b.id);
    const names = merged ? participantIds(merged) : [b.challenger_user_id];
    for (const uid of names) {
      ctx.waitUntil(
        notifyUser(env, uid, {
          title: 'Parties United',
          body: 'Your party joined forces with another — the raid fills.',
          type: 'coop_joined',
          data: { bossId },
        }),
      );
    }
  }
  return true;
}

// Try to fill/form parties for a boss. Order of operations (each step FIFO-fair):
//   1. MERGE ready open party-hunts (3+2, 2+2 …) — the owner's "party matchmakes with
//      another party" case; the older hunt absorbs the younger.
//   2. POUR fresh solo seekers into the oldest ready open hunt's seats.
//   3. SOLO POOL — form a party from the remaining solos: a FULL party immediately, a
//      smaller one only after the oldest solo has waited out RAID_SOLO_PATIENCE_SEC.
// Any step that fills a hunt to target activates it. Returns the instance the CALLER
// ended up on (join tick checks membership), else null. Concurrency-safe: the solo
// claim is DELETE … RETURNING; hunt mutations are guarded UPDATEs.
async function matchmakeRaid(env: Env, bossId: string, ctx?: ExecutionContext): Promise<CoopBossRow | null> {
  const cfg = COOP_BOSS_CFG[bossId];
  if (!cfg) return null;
  const minParty = cfg.minParty ?? cfg.partySize ?? 2;
  const maxParty = cfg.maxParty ?? cfg.partySize ?? 2;

  // ── 1. Merge ready open hunts (greedy, oldest absorbs the largest that fits) ──
  let openHunts = await loadReadyOpenHunts(env, bossId);
  let mergedAny = false;
  // W695 review — members-only re-check for the ABSORBED party too: a roster with a
  // lapsed membership is skipped (left standing, never copied into the members raid).
  const rosterAllMembers = async (huntId: string, leaderId: string): Promise<boolean> => {
    if (!cfg.memberOnly) return true;
    const row = await loadInstance(env, huntId);
    const ids = row ? participantIds(row) : [leaderId];
    for (const uid of ids) {
      const { member } = await readEntitlements(env, uid);
      if (!member) return false;
    }
    return true;
  };
  for (let i = 0; i < openHunts.length; i++) {
    const a = openHunts[i];
    if (!a || a.size >= a.fill_target) continue;
    // largest younger partner that fits A's open seats
    let bestJ = -1;
    for (let j = i + 1; j < openHunts.length; j++) {
      const b = openHunts[j];
      if (!b) continue;
      if (a.size + b.size <= a.fill_target && (bestJ === -1 || b.size > (openHunts[bestJ] as OpenHunt).size)) bestJ = j;
    }
    if (bestJ !== -1) {
      const b = openHunts[bestJ] as OpenHunt;
      if (!(await rosterAllMembers(b.id, b.challenger_user_id))) { openHunts[bestJ] = null as unknown as OpenHunt; continue; }
      if (await mergeOpenHunts(env, bossId, a, b, ctx)) {
        a.size += b.size;
        openHunts[bestJ] = null as unknown as OpenHunt;
        mergedAny = true;
        if (await activateIfFull(env, a.id, cfg.windowHours)) await notifyHuntLive(env, a.id, bossId, ctx);
      }
    }
  }
  if (mergedAny) openHunts = await loadReadyOpenHunts(env, bossId);

  // ── Fresh, eligible solo seekers (oldest first, with their wait age) ──
  const avail = await env.DB
    .prepare(
      `SELECT q.user_id, q.created_at,
              (strftime('%s','now') - strftime('%s', q.created_at)) AS waited_sec
         FROM raid_queue q
        WHERE q.boss_id = ?1
          AND ${RAID_QUEUE_FRESH_SQL.replace('?T', '?2')}
          AND NOT EXISTS (
            SELECT 1 FROM coop_boss_instances i
             WHERE i.boss_id = ?1 AND i.status IN ('pending','active')
               AND ( i.challenger_user_id = q.user_id
                     OR EXISTS (SELECT 1 FROM coop_boss_participants p WHERE p.instance_id = i.id AND p.user_id = q.user_id) )
          )
        ORDER BY q.created_at`,
    )
    .bind(bossId, RAID_QUEUE_TTL_SEC)
    .all<{ user_id: string; created_at: string; waited_sec: number }>();
  let seekers = (avail.results ?? []).map((r) => ({ user_id: r.user_id, created_at: r.created_at, waited_sec: Number(r.waited_sec) }));

  if (!seekers.length && !openHunts.length) return null;

  // W694 review (HIGH) — members-only re-check at FORM time, not just enqueue time: a
  // membership that lapsed/refunded while queued must not ride into the members raid
  // (mirrors the create-path per-ally check + the join-path re-check). Lapsed seekers
  // are dropped from the queue outright — their next poll re-gates them with the 403.
  if (cfg.memberOnly && seekers.length) {
    const kept: typeof seekers = [];
    const lapsed: string[] = [];
    for (const s of seekers.slice(0, maxParty + 2)) {
      const { member } = await readEntitlements(env, s.user_id);
      if (member) kept.push(s);
      else lapsed.push(s.user_id);
      if (kept.length >= maxParty) break;
    }
    if (lapsed.length) {
      await env.DB.batch(
        lapsed.map((uid) => env.DB.prepare('DELETE FROM raid_queue WHERE user_id = ?').bind(uid)),
      );
    }
    seekers = kept;
  }

  // Claim solos WITH created_at so any re-queue preserves FIFO, then re-verify in-hunt
  // (W694 review MEDIUM: the avail read is a snapshot — never double-book a hunter who
  // got hand-summoned between the read and the claim; busy claims are simply dropped).
  const claimSolos = async (want: number): Promise<{ user_id: string; created_at: string | null }[]> => {
    const pick = seekers.slice(0, want);
    if (!pick.length) return [];
    seekers = seekers.slice(pick.length);
    const ph = pick.map(() => '?').join(', ');
    const claimed = await env.DB
      .prepare(`DELETE FROM raid_queue WHERE boss_id = ? AND user_id IN (${ph}) RETURNING user_id, created_at`)
      .bind(bossId, ...pick.map((s) => s.user_id))
      .all<{ user_id: string; created_at: string | null }>();
    const free: { user_id: string; created_at: string | null }[] = [];
    for (const r of claimed.results ?? []) {
      const inHunt = await env.DB
        .prepare(
          `SELECT 1 FROM coop_boss_instances i WHERE i.boss_id = ?1 AND i.status IN ('pending','active')
             AND ( i.challenger_user_id = ?2 OR EXISTS (SELECT 1 FROM coop_boss_participants p WHERE p.instance_id = i.id AND p.user_id = ?2) )
           LIMIT 1`,
        )
        .bind(bossId, r.user_id)
        .first();
      if (!inHunt) free.push(r);
    }
    return free;
  };

  // ── 2. POUR solos into the oldest ready open hunts' seats ──
  for (const hunt of openHunts) {
    if (!hunt || !seekers.length) break;
    const openSeats = hunt.fill_target - hunt.size;
    if (openSeats <= 0) continue;
    const poured = await claimSolos(openSeats);
    if (!poured.length) continue;
    const landed: typeof poured = [];
    for (const s of poured) {
      // Guarded on the hunt still being a pending open hunt AND on live capacity —
      // the COUNT predicate is evaluated inside this single statement, so concurrent
      // passes can never over-fill past fill_target (W695 review: the in-memory
      // hunt.size snapshot alone allowed a 7-hunter 5-cap raid). A lost race
      // re-queues the solo below.
      const ins = await env.DB
        .prepare(
          `INSERT OR IGNORE INTO coop_boss_participants (instance_id, user_id, joined_at)
             SELECT ?1, ?2, CURRENT_TIMESTAMP
              WHERE EXISTS (SELECT 1 FROM coop_boss_instances WHERE id = ?1 AND status = 'pending' AND fill_target IS NOT NULL)
                AND (SELECT COUNT(*) + 1 FROM coop_boss_participants WHERE instance_id = ?1)
                    < (SELECT fill_target FROM coop_boss_instances WHERE id = ?1)`,
        )
        .bind(hunt.id, s.user_id)
        .run();
      if (Number(ins?.meta?.changes ?? 0) > 0) {
        landed.push(s);
        hunt.size++;
        if (ctx) {
          ctx.waitUntil(
            notifyUser(env, s.user_id, {
              title: 'Party Found',
              body: 'You joined a forming raid party.',
              type: 'coop_joined',
              data: { bossId },
            }),
          );
          ctx.waitUntil(
            notifyUser(env, hunt.challenger_user_id, {
              title: 'A Hunter Answers',
              body: 'The raid finder filled a seat in your party.',
              type: 'coop_joined',
              data: { bossId },
            }),
          );
        }
      } else {
        await requeueSeekers(env, bossId, [s]);   // hunt closed mid-pour — keep them seeking
      }
    }
    if (landed.length && (await activateIfFull(env, hunt.id, cfg.windowHours))) {
      await notifyHuntLive(env, hunt.id, bossId, ctx);
    }
  }

  // ── 3. SOLO POOL — form a party from the remaining solos ──
  // A FULL party forms immediately; a smaller one only once the oldest solo has waited
  // out the patience window ("fill toward 5" — don't lock two hunters into a brutal
  // sub-party in the first minute when three more might be seconds away).
  if (seekers.length >= minParty) {
    const oldestWaited = seekers[0] ? seekers[0].waited_sec : 0;
    if (seekers.length >= maxParty || oldestWaited >= RAID_SOLO_PATIENCE_SEC) {
      const free = await claimSolos(Math.min(seekers.length, maxParty));
      if (free.length < minParty) {
        await requeueSeekers(env, bossId, free);   // raced below the minimum — keep seeking
      } else {
        // W694 review (LOW) — the claim auto-committed; a transient form failure must
        // re-queue the claimed hunters, not silently drop them.
        try {
          return await formRaidInstance(env, bossId, free.map((r) => r.user_id), ctx);
        } catch (e) {
          await requeueSeekers(env, bossId, free);
          throw e;
        }
      }
    }
  }
  return null;
}

// ── W702 — background matchmaking SWEEP (cron-driven) ───────────────────────
// The async half of the raid finder. With the queue now PERSISTENT (24h TTL), two members
// can queue minutes apart, both close the app, and still need pairing once the oldest
// clears RAID_SOLO_PATIENCE_SEC — but with nobody polling, nothing triggers matchmakeRaid.
// This sweep runs it for every matchmaking boss on a short cron (see scheduled() in
// index.ts), draining the queue into parties (and merging under-full open parties) with no
// client watching. Every party it forms pushes its hunters via notifyHuntLive (inside
// matchmakeRaid → formRaidInstance), so a walk-away member is told the instant their raid
// goes live. Idempotent + bounded; never throws (a cron must not crash on one bad boss).
// ── W747 — battle emotes (ClaudeDesign handoff 24) ──────────────────────────
// The redesigned hunt screen has three canned battle cries (Rally / Push on /
// Finish it). ENUM-ONLY by design: the client sends a key, the SERVER owns the
// display text, so there is no free-text abuse surface at all. Delivery is an
// APNs push to every OTHER participant (the app may be closed mid-hunt); the
// sender sees a local fly-in. Rate limit: the shared RL_COOP_WRITE bucket
// (20/min) PLUS the client's own 30s cooldown per button.
const COOP_EMOTES: Record<string, string> = {
  rally: 'Rally to me',
  push: 'Push on',
  finish: 'Finish it',
  // W802 — three more canned cries (owner request). Same enum-only contract.
  update: 'Update your app',
  gg: 'Good game',
  luck: 'Good luck',
};
// W750 — one battle cry per hour per user (all keys share the budget). W802:
// owner relaxed the original 4h window to 1h alongside the new cries.
// Server-authoritative via coop_emote_cooldowns (0042); the client mirrors it
// with greyed buttons but is never the enforcement.
export const COOP_EMOTE_COOLDOWN_MS = 60 * 60 * 1000;

export async function handleCoopBossEmote(
  request: Request,
  env: Env,
  session: SessionPayload,
  ctx?: ExecutionContext,
): Promise<Response> {
  const rl = await env.RL_COOP_WRITE.limit({ key: session.userId });
  if (!rl.success) return jsonError(429, 'RATE_LIMITED', 'Slow down.');

  const body = (await readJsonObject(request)) as { instanceId?: unknown; emote?: unknown } | null;
  if (!body) {
    return jsonError(400, 'INVALID_BODY', 'Request body must be valid JSON.');
  }
  const instanceId = typeof body.instanceId === 'string' ? body.instanceId : '';
  const emoteKey = typeof body.emote === 'string' ? body.emote : '';
  // W1040 SECURITY — an OWN key only: "constructor" or "__proto__" resolved to a function on
  // the object's prototype, and its source text went out as a push to the whole party.
  const text = Object.prototype.hasOwnProperty.call(COOP_EMOTES, emoteKey) ? COOP_EMOTES[emoteKey] : undefined;
  if (!instanceId || typeof text !== 'string' || !text) {
    return jsonError(400, 'INVALID_EMOTE', 'instanceId and a known emote key are required.');
  }

  const inst = await loadInstance(env, instanceId);
  if (!inst) return jsonError(404, 'NOT_FOUND', 'No such hunt.');
  if (inst.status !== 'active') {
    return jsonError(409, 'NOT_ACTIVE', 'That hunt is not live.');
  }
  const ids = participantIds(inst);
  if (!ids.includes(session.userId)) {
    // Same authz posture as every other instance route: you can only act on a
    // hunt you are IN (no spectator shouting into someone else's raid).
    return jsonError(403, 'NOT_IN_HUNT', 'You are not part of this hunt.');
  }

  // W750 — one battle cry per 4h per user (shared across all keys + all hunts).
  // Checked server-side so a modded client can't spam pushes at a party. The
  // 429 carries retry_after_ms so the client can mirror the true remaining time.
  const now = Date.now();
  // W1040 SECURITY — claim the cooldown in ONE guarded statement. It used to read the stamp and
  // then write it, so a burst of parallel requests all read the old stamp and all got through
  // (each one a push to every party member).
  const claim = await env.DB.prepare(
    `INSERT INTO coop_emote_cooldowns (user_id, sent_at) VALUES (?, ?)
     ON CONFLICT(user_id) DO UPDATE SET sent_at = excluded.sent_at
       WHERE coop_emote_cooldowns.sent_at IS NULL OR coop_emote_cooldowns.sent_at <= ?`,
  )
    .bind(session.userId, now, now - COOP_EMOTE_COOLDOWN_MS)
    .run();
  if (!(Number(claim?.meta?.changes ?? 0) > 0)) {
    const cool = await env.DB.prepare('SELECT sent_at FROM coop_emote_cooldowns WHERE user_id = ?')
      .bind(session.userId)
      .first<{ sent_at: number | null }>();
    const lastAt = Number(cool?.sent_at ?? now);
    return jsonError(429, 'EMOTE_COOLDOWN', 'Your next battle cry is not ready yet.', {
      retry_after_ms: Math.max(0, COOP_EMOTE_COOLDOWN_MS - (now - lastAt)),
    });
  }

  // W801 — persist the cry so every partner's battle log can show it (the push
  // alone evaporated; owner: "popped up on push but not in the message center").
  // ISO timestamp (not CURRENT_TIMESTAMP) — iOS Safari can't Date.parse SQLite's
  // space-separated datetime. Tail-pruned per instance so the table stays tiny.
  await env.DB.prepare('INSERT INTO coop_emotes (instance_id, user_id, emote, created_at) VALUES (?, ?, ?, ?)')
    .bind(instanceId, session.userId, emoteKey, new Date(now).toISOString())
    .run();
  await env.DB.prepare(
    'DELETE FROM coop_emotes WHERE instance_id = ? AND id NOT IN (SELECT id FROM coop_emotes WHERE instance_id = ? ORDER BY id DESC LIMIT 12)',
  )
    .bind(instanceId, instanceId)
    .run();

  if (ctx) {
    for (const uid of ids) {
      if (uid === session.userId) continue;
      ctx.waitUntil(
        notifyUser(env, uid, {
          title: 'Battle Cry',
          body: `${session.alias}: 「${text}」`,
          type: 'coop_emote',
          data: { bossId: inst.boss_id },
        }),
      );
    }
  }
  return jsonOk({ ok: true });
}

export async function runRaidMatchmakeSweep(env: Env, ctx?: ExecutionContext): Promise<number> {
  let formed = 0;
  for (const bossId of Object.keys(COOP_BOSS_CFG)) {
    if (!COOP_BOSS_CFG[bossId].matchmaking) continue;
    // Bounded drain: at most a few parties per boss per tick (the member pool is tiny; the
    // cap also guards against a non-progressing matchmakeRaid looping).
    for (let i = 0; i < 5; i++) {
      let inst: CoopBossRow | null = null;
      try {
        inst = await matchmakeRaid(env, bossId, ctx);
      } catch (e) {
        console.error('[raid-sweep] matchmake failed', bossId, e instanceof Error ? e.message : String(e));
        break;
      }
      if (!inst) break;
      formed++;
    }
  }
  return formed;
}

// ── POST /v1/raid-queue — enter the raid finder (idempotent; also the poll tick) ──
export async function handleRaidQueueJoin(
  request: Request,
  env: Env,
  session: SessionPayload,
  ctx?: ExecutionContext,
): Promise<Response> {
  const rl = await env.RL_COOP_WRITE.limit({ key: session.userId });
  if (!rl.success) return jsonError(429, 'RATE_LIMITED', 'Slow down.');

  const body = (await readJsonObject(request)) as { boss_id?: unknown } | null;
  if (!body) return jsonError(400, 'INVALID_BODY', 'Request body must be a JSON object.');
  const bossId = typeof body.boss_id === 'string' ? body.boss_id : '';
  const cfg = Object.prototype.hasOwnProperty.call(COOP_BOSS_CFG, bossId) ? COOP_BOSS_CFG[bossId] : undefined;   // W1075 — own keys only
  if (!cfg) return jsonError(400, 'UNKNOWN_BOSS', 'Unknown co-op boss id.');
  if (!cfg.matchmaking) return jsonError(400, 'NO_MATCHMAKING', 'This hunt has no raid finder.');

  // Members-only + rank gates (mirror the summon path so a matchmade party is as
  // eligible as a hand-picked one — every seeker cleared these when they queued).
  if (cfg.memberOnly) {
    const { member } = await readEntitlements(env, session.userId);
    if (!member) return jsonError(403, 'MEMBERS_ONLY', 'The Grinning God answers only to members.');
  }
  const prof = await env.DB.prepare('SELECT rank_tier FROM public_profile_summary WHERE user_id = ?')
    .bind(session.userId)
    .first<{ rank_tier: string }>();
  // W699 — members raid: no rank gate on the finder either (membership checked above).
  if (!cfg.memberOnly && (RANK_ORDER[prof?.rank_tier ?? 'E'] ?? 0) < (RANK_ORDER[cfg.rank] ?? 0)) {
    return jsonError(403, 'INSUFFICIENT_RANK', `You must reach ${cfg.rank} rank to join this raid.`);
  }
  if (await nonMemberFor(env, bossId, [session.userId])) return jsonError(403, 'MEMBERS_ONLY', MEMBERS_TEXT);   // W1694
  // Already on a live hunt for this boss → nothing to queue (avoid double-committing).
  const inHunt = await env.DB
    .prepare(
      `SELECT 1 FROM coop_boss_instances i WHERE i.boss_id = ?1 AND i.status IN ('pending','active')
         AND ( i.challenger_user_id = ?2 OR EXISTS (SELECT 1 FROM coop_boss_participants p WHERE p.instance_id = i.id AND p.user_id = ?2) )
       LIMIT 1`,
    )
    .bind(bossId, session.userId)
    .first();
  if (inHunt) return jsonError(409, 'ALREADY_ACTIVE', 'You are already on a hunt for this boss.');

  // Enqueue (idempotent poll tick): keep the original created_at (FIFO position) but
  // REFRESH the last_seen_at heartbeat — the TTL runs on liveness, not queue age
  // (W694 review: a created_at TTL deadlocked any queue slower than 15min to fill).
  // Clear any stale queue row for a different boss first (one queue per hunter), and
  // reap aged rows (best-effort — bounds the table + keeps the waiting count honest).
  await env.DB.batch([
    env.DB.prepare('DELETE FROM raid_queue WHERE user_id = ? AND boss_id <> ?').bind(session.userId, bossId),
    env.DB
      .prepare(
        `INSERT INTO raid_queue (user_id, boss_id) VALUES (?, ?)
           ON CONFLICT(user_id) DO UPDATE SET last_seen_at = CURRENT_TIMESTAMP`,
      )
      .bind(session.userId, bossId),
    env.DB
      .prepare(
        `DELETE FROM raid_queue
          WHERE (strftime('%s','now') - strftime('%s', COALESCE(last_seen_at, created_at))) >= ?`,
      )
      .bind(RAID_QUEUE_TTL_SEC),
  ]);

  const inst = await matchmakeRaid(env, bossId, ctx);
  if (inst && participantIds(inst).includes(session.userId)) {
    const aliasMap = await getAliasMap(env, participantIds(inst));
    return jsonOk({ ok: true, matched: true, instance: serializeCoop(inst, aliasMap, session.userId, emptyProgress()) });
  }
  // W695 — the POUR path may have landed the CALLER on an open party-hunt without
  // returning it (matchmakeRaid returns only a solo-pool instance). Detect it and
  // report the match, or the client's next tick would 409 into an error state.
  const mineNow = await env.DB
    .prepare(
      `SELECT i.id FROM coop_boss_instances i WHERE i.boss_id = ?1 AND i.status IN ('pending','active')
         AND ( i.challenger_user_id = ?2 OR EXISTS (SELECT 1 FROM coop_boss_participants p WHERE p.instance_id = i.id AND p.user_id = ?2) )
       LIMIT 1`,
    )
    .bind(bossId, session.userId)
    .first<{ id: string }>();
  if (mineNow) {
    const row = await loadInstance(env, mineNow.id);
    if (row) {
      const aliasMap = await getAliasMap(env, participantIds(row));
      return jsonOk({ ok: true, matched: true, instance: serializeCoop(row, aliasMap, session.userId, emptyProgress()) });
    }
  }
  // Waiting count = heartbeat-FRESH seekers only (an aged ghost row must not inflate
  // the lobby's "N searching" line into a promise matchmaking can't keep).
  const cnt = await env.DB
    .prepare(`SELECT COUNT(*) AS n FROM raid_queue q WHERE q.boss_id = ?1 AND ${RAID_QUEUE_FRESH_SQL.replace('?T', '?2')}`)
    .bind(bossId, RAID_QUEUE_TTL_SEC)
    .first<{ n: number }>();
  const minParty = cfg.minParty ?? cfg.partySize ?? 2;
  return jsonOk({ ok: true, matched: false, queued: true, waiting: cnt ? Number(cnt.n) : 1, need: minParty });
}

// ── DELETE /v1/raid-queue — leave the raid finder ──
export async function handleRaidQueueLeave(
  _request: Request,
  env: Env,
  session: SessionPayload,
): Promise<Response> {
  const rl = await env.RL_COOP_WRITE.limit({ key: session.userId });
  if (!rl.success) return jsonError(429, 'RATE_LIMITED', 'Slow down.');
  await env.DB.prepare('DELETE FROM raid_queue WHERE user_id = ?').bind(session.userId).run();
  return jsonOk({ ok: true });
}

// ── POST /v1/coop-boss/:id/start — leader starts an under-full OPEN hunt (W695) ──
// "Brutal below 5" is the leader's call: once every invited friend has answered and
// the party meets the boss minimum, the leader may start rather than keep filling.
export async function handleRaidStart(
  _request: Request,
  env: Env,
  session: SessionPayload,
  id: string,
  ctx?: ExecutionContext,
): Promise<Response> {
  const rl = await env.RL_COOP_WRITE.limit({ key: session.userId });
  if (!rl.success) return jsonError(429, 'RATE_LIMITED', 'Slow down.');

  const row = await loadInstance(env, id);
  if (!row) return jsonError(404, 'NOT_FOUND', 'Co-op hunt not found.');
  if (row.challenger_user_id !== session.userId) {
    return jsonError(403, 'FORBIDDEN', 'Only the party leader can start the hunt.');
  }
  if (row.status !== 'pending' || !row.fill_target) {
    return jsonError(400, 'BAD_STATE', 'Only a forming open hunt can be started.');
  }
  if ((row.participants ?? []).some((p) => !p.joined_at)) {
    return jsonError(400, 'NOT_READY', "Your invited allies haven't all answered yet.");
  }
  const cfg = COOP_BOSS_CFG[row.boss_id];
  const minParty = cfg ? (cfg.minParty ?? cfg.partySize ?? 2) : 2;
  const size = participantIds(row).length;
  if (size < minParty) {
    return jsonError(400, 'TOO_SMALL', `The hunt needs at least ${minParty} hunters to begin.`);
  }
  // W695 review — the leader's membership is re-verified at START (mirrors the join
  // path's re-check: a lapse between summon and start can't launch the members raid).
  if (cfg?.memberOnly) {
    const { member } = await readEntitlements(env, session.userId);
    if (!member) return jsonError(403, 'MEMBERS_ONLY', 'The Grinning God answers only to members.');
  }
  const windowHours = cfg ? cfg.windowHours : 24;
  const nowMs = Date.now();
  const startsAt = new Date(nowMs).toISOString();
  const endsAt = new Date(nowMs + windowHours * 3600 * 1000).toISOString();
  // W695 review — the size/answered checks above ran on a SNAPSHOT; re-assert them
  // INSIDE the activation UPDATE so a racing leave-seat can't start an under-minimum
  // hunt and a racing unanswered state can't start the clock early.
  const upd = await env.DB
    .prepare(
      `UPDATE coop_boss_instances
          SET status = 'active', starts_at = ?1, ends_at = ?2, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?3 AND status = 'pending'
          AND NOT EXISTS (SELECT 1 FROM coop_boss_participants WHERE instance_id = ?3 AND joined_at IS NULL)
          AND (SELECT COUNT(*) + 1 FROM coop_boss_participants WHERE instance_id = ?3) >= ?4`,
    )
    .bind(startsAt, endsAt, id, minParty)
    .run();
  const started = Number(upd?.meta?.changes ?? 0) > 0;
  if (started) await notifyHuntLive(env, id, row.boss_id, ctx);
  const refreshed = await loadInstance(env, id);
  if (!refreshed) return jsonError(500, 'INTERNAL', 'Failed to read back instance.');
  if (!started && refreshed.status === 'pending') {
    // The guarded UPDATE refused (a seat left / a seat unanswered mid-flight).
    return jsonError(400, 'NOT_READY', 'The party changed while starting — check the seats and try again.');
  }
  const aliasMap = await getAliasMap(env, participantIds(refreshed));
  return jsonOk({ ok: true, instance: serializeCoop(refreshed, aliasMap, session.userId, emptyProgress()) });
}

// ── POST /v1/coop-boss/:id/fill-tick — an open hunt's lobby poll (W695) ──
// Members of a FORMING open hunt poll this: it drives a matchmaking pass (so two open
// parties merge even when NO solos are queued — the parties themselves are the pulse)
// and returns the freshest view. If this hunt was ABSORBED into an older party, the
// successor hunt is found and returned so the member's client follows the merge.
export async function handleRaidFillTick(
  _request: Request,
  env: Env,
  session: SessionPayload,
  id: string,
  ctx?: ExecutionContext,
): Promise<Response> {
  const rl = await env.RL_COOP_WRITE.limit({ key: session.userId });
  if (!rl.success) return jsonError(429, 'RATE_LIMITED', 'Slow down.');

  let row = await loadInstance(env, id);
  if (!row) return jsonError(404, 'NOT_FOUND', 'Co-op hunt not found.');
  if (!isParticipant(row, session.userId)) {
    return jsonError(403, 'FORBIDDEN', 'You are not part of this co-op hunt.');
  }
  if (row.status === 'pending' && row.fill_target) {
    await matchmakeRaid(env, row.boss_id, ctx);
    row = (await loadInstance(env, id)) ?? row;
  }
  // Absorbed into an older party? Follow the merge to the successor hunt.
  if (row.status === 'cancelled' && row.fill_target) {
    const successor = await env.DB
      .prepare(
        `SELECT i.id FROM coop_boss_instances i WHERE i.boss_id = ?1 AND i.status IN ('pending','active')
           AND ( i.challenger_user_id = ?2 OR EXISTS (SELECT 1 FROM coop_boss_participants p WHERE p.instance_id = i.id AND p.user_id = ?2) )
         LIMIT 1`,
      )
      .bind(row.boss_id, session.userId)
      .first<{ id: string }>();
    if (successor) {
      const next = await loadInstance(env, successor.id);
      if (next) {
        const aliasMap2 = await getAliasMap(env, participantIds(next));
        // W695 review — the successor may already be ACTIVE (merge filled it): serve
        // real progress, not zeroed bars.
        const nextProg = next.status === 'active' ? await getCoopProgress(env, next.id) : emptyProgress();
        return jsonOk({ ok: true, merged: true, instance: serializeCoop(next, aliasMap2, session.userId, nextProg) });
      }
    }
  }
  const aliasMap = await getAliasMap(env, participantIds(row));
  const prog = row.status === 'active' ? await getCoopProgress(env, row.id) : emptyProgress();
  return jsonOk({ ok: true, instance: serializeCoop(row, aliasMap, session.userId, prog) });
}

// ── GET /v1/raid-queue?boss_id= — am I queued + how many are waiting ──
export async function handleRaidQueueStatus(
  request: Request,
  env: Env,
  session: SessionPayload,
): Promise<Response> {
  const rl = await env.RL_FRIENDS_READ.limit({ key: session.userId });
  if (!rl.success) return jsonError(429, 'RATE_LIMITED', 'Slow down.');
  const mine = await env.DB.prepare('SELECT boss_id FROM raid_queue WHERE user_id = ?')
    .bind(session.userId)
    .first<{ boss_id: string }>();
  const url = new URL(request.url);
  const bossId = url.searchParams.get('boss_id') || (mine ? mine.boss_id : '');
  let waiting = 0;
  if (bossId) {
    // Heartbeat-fresh seekers only (mirrors the join tick's honest count).
    const cnt = await env.DB
      .prepare(`SELECT COUNT(*) AS n FROM raid_queue q WHERE q.boss_id = ?1 AND ${RAID_QUEUE_FRESH_SQL.replace('?T', '?2')}`)
      .bind(bossId, RAID_QUEUE_TTL_SEC)
      .first<{ n: number }>();
    waiting = cnt ? Number(cnt.n) : 0;
  }
  return jsonOk({ ok: true, queued: !!mine, boss_id: mine ? mine.boss_id : null, waiting });
}
