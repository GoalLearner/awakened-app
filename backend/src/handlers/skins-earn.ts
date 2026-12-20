/**
 * skins-earn.ts — W1098 POST /v1/users/me/skins/earn (auth required).
 *
 * Owner (2026-10-26): the seven top-tier skins are no longer sold; each one is EARNED by a
 * milestone. Leaderboards only show a top-tier skin that skin_entitlements says the hunter owns
 * (the W739 check in public-profile-summary.ts), so earning one writes the same row a purchase
 * writes (source 'earned'). Hunters who bought one keep it: their purchase row is untouched.
 *
 *   Emberforged         keep a pact flame with one friend for 30 days     claim, or the server's pacts
 *   The Void-Touched    raise 10 shadows                                  claim (shadows live on the phone)
 *   The Verdant Oracle  open the app 30 days in a row                     SERVER ONLY (app_opens)
 *   Null Protocol       clear Floor 90 of the Ascent                      claim
 *   Null Protocol II    slay 200 bosses                                   claim
 *   Dawnbringer         reach S rank                                      claim
 *   Stardust Sovereign  walk 1,000,000 steps                              claim (lifetime steps live on the phone)
 *
 * A claim is the phone saying its own numbers met the milestone: the same client-reported trust
 * model as rank, floors and the card backgrounds (cosmetic, nothing for sale any more). The
 * one milestone the phone cannot know is the run of days the app was opened, so the server counts
 * it from app_opens, including the iOS 27 crash grace (owner 2026-10-26): a hunter locked out by
 * 3.0.15 has every day from 2026-10-23 until their first open of 3.0.16 or later counted as opened.
 *
 * W1105 (owner 2026-10-27) — nine more, the Rising, for milestones on the way up:
 *   Huntmaster          slay 50 bosses                                    claim
 *   The Vanguard        reach A rank                                      claim
 *   The Ascendant       clear Floor 50 of the Ascent                      claim
 *   Stridewalker        walk 15,000 steps in one day                      claim
 *   The Unbroken        a perfect month (every vow, 30 days in a row)     claim
 *   The Oathbound       win 10 hunts with friends                         SERVER ONLY (coop_boss_instances)
 *   The Third Blade     win 25 trio hunts                                 SERVER ONLY
 *   The Triarch         win a trio at every rank, D to A                  SERVER ONLY
 *   Gatebreaker         finish top 3 on a Worldgate                       SERVER ONLY (world_gates.kill_json)
 * Co-op wins and Worldgate podiums are the server's own records, so it counts them itself.
 *
 * W1132 (owner 2026-11-06) — an eighth top look, the Elite Eight:
 *   The Shadowborn      reach S rank (alongside Dawnbringer)              claim
 *
 * W1565 (owner 2026-12-20) — the Outsiders, seven more:
 *   Lantern Ronin       walk 500,000 steps                                claim
 *   Phoenix Monk        a verified workout on 50 days                     claim, or the server's count
 *   Star Judge          7+ hours of sleep on 30 nights                    claim, or the server's count
 *   Dragonblood         clear Floor 75 of the Ascent                      claim
 *   Raven Witch         a drop, 1 in 200, any C-rank boss                 claim (the phone rolls its own kills)
 *   Drowned Captain     a drop, 1 in 100, any B-rank boss                 claim
 *   Shadow Empress      a drop, 1 in 25, Erebus                           claim
 * Workout days and nights come from the hunter's own verified events, which are never pruned.
 * W1566 (owner 2026-12-20) — four of the Outsiders take over from four Rising looks, which leave the game
 * (their old rows stay in skin_entitlements, unused): Phoenix Monk for Huntmaster, Dragonblood for The Unbroken,
 * Lantern Ronin for The Oathbound, Star Judge for The Triarch. Each needs both goals (owner: "combine the two goals"),
 * except Dragonblood, whose Unbroken streak was dropped; workout days went from 50 to 10:
 *   Phoenix Monk        slay 50 bosses AND work out on 10 days            claim (boss kills live on the phone)
 *   Dragonblood         clear Floor 100 of the Ascent (W1569, was 75)     claim
 *   Lantern Ronin       win 10 hunts with friends AND walk 500,000 steps  claim, granted only with the server's 10 wins
 *   Star Judge          a trio at every rank AND 7+ hours on 30 nights    SERVER ONLY
 * The Kill Wall count (2% or more of a Worldgate's damage) opens the Frozen Gate background.
 *
 * Body: { claims?: string[] } (skin ids such as 'avatar-skin-stardust.png').
 * Returns { ok, skins: owned ids, granted: ids newly written by THIS call,
 *           progress: { opened: { best, current }, flame: { best },
 *                       coop: { wins, trioWins, trioRanks: rank letters won, podium, wall },
 *                       habit: { workouts, nights } },
 *           acquired: { [skin id]: { at: 'YYYY-MM-DD', how: 'earned' | 'bought' } } } (W1106).
 */
import type { Env } from '../env';
import type { SessionPayload } from '../session-jwt';
import { jsonOk, jsonError, readJsonObject } from '../lib/responses';
import { readEntitlements } from './iap-entitlements';
import { computePacts } from '../lib/pact-streak';
import { loadStartedPactRows } from './coop-pacts';
import { COOP_BOSS_CFG } from './coop-boss';
import { WG3_WALL_PCT } from './worldgate';
import { fameWeekOk } from '../lib/fame-days';   // W1313 — the Weekly Champion pin
import { getAccoladeWeekStart } from '../lib/accolade-week';

export const EARN_VERDANT = 'avatar-skin-verdant.png';
export const EARN_EMBER = 'avatar-skin-emberforged.png';
export const EARN_RONIN = 'avatar-skin-ronin.png';
export const EARN_THIRDBLADE = 'avatar-skin-thirdblade.png';
export const EARN_GATEBREAKER = 'avatar-skin-gatebreaker.png';
export const EARN_PHOENIX = 'avatar-skin-phoenixmonk.png';
export const EARN_JUDGE = 'avatar-skin-starjudge.png';
/** Every earnable skin id. Ids are the catalog file names skin_entitlements already uses. */
export const EARNABLE_SKINS: readonly string[] = [
  EARN_EMBER,
  'avatar-skin-voidtouched.png',
  EARN_VERDANT,
  'avatar-skin-nullprotocol.png',
  'avatar-skin-nullprotocol-2.png',
  'avatar-skin-dawnbringer.png',
  'avatar-skin-stardust.png',
  'avatar-skin-shadowborn.png',   // W1132 — S rank, with Dawnbringer
  // W1105 — the Rising
  EARN_PHOENIX,   // W1566 — in Huntmaster's place
  'avatar-skin-vanguard.png',
  'avatar-skin-ascendant.png',
  'avatar-skin-stridewalker.png',
  'avatar-skin-dragonblood.png',   // W1566 — in The Unbroken's place
  EARN_RONIN,   // W1566 — in The Oathbound's place
  EARN_THIRDBLADE,
  EARN_JUDGE,   // W1566 — in The Triarch's place
  EARN_GATEBREAKER,
  // W1565 — the Outsiders: the three boss drops
  'avatar-skin-raven.png',
  'avatar-skin-drowned.png',
  'avatar-skin-empress.png',
];
/** The ones the phone may not claim: the server alone keeps app opens, co-op wins and podiums. */
const SERVER_ONLY = new Set([EARN_VERDANT, EARN_THIRDBLADE, EARN_JUDGE, EARN_GATEBREAKER]);
export const OPEN_RUN_GOAL = 30;
export const FLAME_GOAL = 30;
export const COOP_WIN_GOAL = 10;
export const TRIO_WIN_GOAL = 25;
export const PODIUM_GOAL = 1;
export const WORKOUT_DAYS_GOAL = 10;   // W1566 — was 50
export const GOOD_NIGHTS_GOAL = 30;
/** The trio ranks Star Judge asks for (the Triarch's goal, one won trio each. */
export const TRIARCH_RANKS: readonly string[] = ['D', 'C', 'B', 'A'];

/** The iOS 27 crash (3.0.15, released 2026-10-23): the first day a locked-out hunter lost. */
export const CRASH_FIRST_DAY = '2026-10-23';
const CRASH_ACTIVE_FROM = '2026-10-22';

/** '3.0.14-w1074' → [3, 0, 14]; anything else → null. */
export function buildVersion(build: string | null | undefined): [number, number, number] | null {
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(String(build || ''));
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}
function cmpVer(a: [number, number, number], b: [number, number, number]): number {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}
function dayAdd(dayKey: string, n: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey);
  if (!m) return '';
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]) + n * 86_400_000);
  return d.toISOString().slice(0, 10);
}

/**
 * The crash grace: the UTC days counted as opened for a hunter locked out by 3.0.15.
 * Locked out = opened a build at or below 3.0.14 on or after 2026-10-22, and never once
 * opened 3.0.15. The grace runs from 2026-10-23 through the day before their first open of
 * 3.0.16 or later, or through `today` if they have not come back yet.
 */
export function crashGraceDays(rows: { date_utc: string; build: string | null }[], today: string): string[] {
  let before = false;
  let opened315 = false;
  let firstFix = '';
  for (const r of rows) {
    const v = buildVersion(r.build);
    if (!v) continue;
    if (v[0] === 3 && v[1] === 0 && v[2] === 15) opened315 = true;
    if (r.date_utc >= CRASH_ACTIVE_FROM && cmpVer(v, [3, 0, 14]) <= 0) before = true;
    if (cmpVer(v, [3, 0, 16]) >= 0 && r.date_utc >= CRASH_FIRST_DAY && (!firstFix || r.date_utc < firstFix)) firstFix = r.date_utc;
  }
  if (!before || opened315) return [];
  const last = firstFix ? dayAdd(firstFix, -1) : today;
  const out: string[] = [];
  for (let d = CRASH_FIRST_DAY; d && d <= last && out.length < 400; d = dayAdd(d, 1)) out.push(d);
  return out;
}

/** Longest run of consecutive UTC days, and the run still alive (ending today or yesterday). */
export function openRuns(days: string[], today: string): { best: number; current: number } {
  const set = Array.from(new Set(days.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))).sort();
  let best = 0;
  let run = 0;
  let prev = '';
  for (const d of set) {
    run = prev && dayAdd(prev, 1) === d ? run + 1 : 1;
    if (run > best) best = run;
    prev = d;
  }
  const last = set[set.length - 1] || '';
  const current = last && (last === today || last === dayAdd(today, -1)) ? run : 0;
  return { best, current };
}

async function openProgress(env: Env, userId: string): Promise<{ best: number; current: number }> {
  const today = new Date().toISOString().slice(0, 10);
  const rows = (await env.DB.prepare('SELECT date_utc, build FROM app_opens WHERE user_id = ? ORDER BY date_utc')
    .bind(userId)
    .all<{ date_utc: string; build: string | null }>()).results ?? [];
  const days = rows.map((r) => r.date_utc).concat(crashGraceDays(rows, today));
  return openRuns(days, today);
}

async function flameProgress(env: Env, userId: string): Promise<{ best: number }> {
  try {
    const pacts = computePacts(await loadStartedPactRows(env, userId), userId);
    let best = 0;
    for (const k of Object.keys(pacts)) best = Math.max(best, pacts[k].best | 0);
    return { best };
  } catch {
    return { best: 0 };
  }
}

export interface CoopProgress { wins: number; trioWins: number; trioRanks: string[]; podium: number; wall: number }

/** Won co-op hunts by boss (rows of { boss_id, n }) → the Rising's co-op numbers. Pure. */
export function coopFromWins(rows: { boss_id: string; n: number }[], podium: number, wall = 0): CoopProgress {
  let wins = 0;
  let trioWins = 0;
  const ranks = new Set<string>();
  for (const r of rows) {
    const n = Number(r.n) | 0;
    wins += n;
    const cfg = COOP_BOSS_CFG[r.boss_id];
    if (cfg && cfg.partySize === 3 && n > 0) {
      trioWins += n;
      ranks.add(cfg.rank);
    }
  }
  return { wins, trioWins, trioRanks: TRIARCH_RANKS.filter((k) => ranks.has(k)), podium: Number(podium) | 0, wall: Number(wall) | 0 };
}

/** W1313 — the Weekly Champion pin: finished weeks this hunter ended #1 on the Steps board (weekly_step_records, the Hall of
 *  Fame's book: no sim rows, and a week counts only with two days in the app, W1197). A tie at the top is a win for each. */
async function weeklyProgress(env: Env, userId: string, nowMs: number): Promise<{ wins: number }> {
  try {
    const row = await env.DB.prepare(
      `SELECT COUNT(*) AS n FROM weekly_step_records w
        WHERE w.user_id = ?1 AND w.week_start < ?2 AND ${fameWeekOk('w.user_id', 'w.week_start')}
          AND w.steps = (SELECT MAX(x.steps) FROM weekly_step_records x
                          WHERE x.week_start = w.week_start AND ${fameWeekOk('x.user_id', 'x.week_start')})`,
    ).bind(userId, getAccoladeWeekStart(nowMs)).first<{ n: number }>();
    return { wins: Number(row?.n) | 0 };
  } catch {
    return { wins: 0 };
  }
}

/** A hunt counts for the challenger and for every ally who joined it, once it was won. */
async function coopProgress(env: Env, userId: string): Promise<CoopProgress> {
  try {
    const [wins, gates, walls] = await Promise.all([
      env.DB.prepare(
        `SELECT i.boss_id AS boss_id, COUNT(*) AS n FROM coop_boss_instances i
          WHERE i.status = 'completed' AND i.result = 'success'
            AND (i.challenger_user_id = ?1 OR i.partner_user_id = ?1 OR i.partner2_user_id = ?1
                 OR EXISTS (SELECT 1 FROM coop_boss_participants p
                             WHERE p.instance_id = i.id AND p.user_id = ?1 AND p.joined_at IS NOT NULL))
          GROUP BY i.boss_id`,
      ).bind(userId).all<{ boss_id: string; n: number }>(),
      env.DB.prepare(
        `SELECT COUNT(*) AS n FROM world_gates g, json_each(g.kill_json, '$.mvps') m
          WHERE g.kill_json IS NOT NULL AND json_extract(m.value, '$.user_id') = ?`,
      ).bind(userId).first<{ n: number }>(),
      // W1565 — the Kill Wall: a fallen gate this hunter did WG3_WALL_PCT of the damage to
      env.DB.prepare(
        `SELECT COUNT(*) AS n FROM world_gates g, json_each(g.kill_json, '$.standings') s
          WHERE g.kill_json IS NOT NULL AND json_extract(s.value, '$.user_id') = ?1
            AND CAST(json_extract(s.value, '$.pct') AS REAL) >= ?2`,
      ).bind(userId, WG3_WALL_PCT).first<{ n: number }>(),
    ]);
    return coopFromWins(wins.results ?? [], gates ? gates.n : 0, walls ? walls.n : 0);
  } catch {
    return { wins: 0, trioWins: 0, trioRanks: [], podium: 0, wall: 0 };
  }
}

/** W1565 — days with a verified workout and nights of 7+ hours: one event each a day (public_achievement_events keeps both
 *  kinds forever). Distinct days, so two devices never count one twice. */
async function habitProgress(env: Env, userId: string): Promise<{ workouts: number; nights: number }> {
  const out = { workouts: 0, nights: 0 };
  try {
    const rows = (await env.DB.prepare(
      `SELECT event_type, COUNT(DISTINCT event_key) AS n FROM public_achievement_events
        WHERE user_id = ? AND event_type IN ('verified_workout', 'verified_sleep_7h') GROUP BY event_type`,
    ).bind(userId).all<{ event_type: string; n: number }>()).results ?? [];
    for (const r of rows) {
      if (r.event_type === 'verified_workout') out.workouts = Number(r.n) | 0;
      else if (r.event_type === 'verified_sleep_7h') out.nights = Number(r.n) | 0;
    }
  } catch { /* the phone keeps its own tally too */ }
  return out;
}

/**
 * W1106 — how and when each owned skin arrived, for the Wardrobe's "Earned · Floor 90 cleared ·
 * Oct 26" line (owner 2026-10-27: "see how they earned these skins"). An earned row has store
 * 'earned'; anything else came from a purchase made before the skins were earned. Read after
 * this call's own grants, so a skin granted now carries today. Never fails the response.
 */
async function acquiredMap(env: Env, userId: string): Promise<Record<string, { at: string; how: 'earned' | 'bought' }>> {
  const out: Record<string, { at: string; how: 'earned' | 'bought' }> = {};
  try {
    const rows = await env.DB.prepare('SELECT skin_id, acquired_at, store FROM skin_entitlements WHERE user_id = ?')
      .bind(userId)
      .all<{ skin_id: string; acquired_at: string | null; store: string | null }>();
    for (const r of rows.results ?? []) {
      out[r.skin_id] = { at: String(r.acquired_at || '').slice(0, 10), how: r.store === 'earned' ? 'earned' : 'bought' };
    }
  } catch { /* the line under the portrait is a nicety */ }
  return out;
}

export async function handleSkinsEarn(request: Request, env: Env, session: SessionPayload): Promise<Response> {
  const rl = await env.RL_USER_ACCOLADES_READ.limit({ key: 'earn:' + session.userId });
  if (!rl.success) return jsonError(429, 'RATE_LIMITED', 'Slow down.');
  const body = await readJsonObject(request);
  const raw = body && Array.isArray(body.claims) ? body.claims : [];
  const claims = new Set(
    raw.filter((c): c is string => typeof c === 'string' && EARNABLE_SKINS.includes(c) && !SERVER_ONLY.has(c)),
  );

  const [ent, opened, flame, coop, weekly, habit] = await Promise.all([
    readEntitlements(env, session.userId),
    openProgress(env, session.userId),
    flameProgress(env, session.userId),
    coopProgress(env, session.userId),
    weeklyProgress(env, session.userId, Date.now()),   // W1313
    habitProgress(env, session.userId),   // W1565
  ]);
  if (opened.best >= OPEN_RUN_GOAL) claims.add(EARN_VERDANT);
  if (flame.best >= FLAME_GOAL) claims.add(EARN_EMBER);
  if (coop.trioWins >= TRIO_WIN_GOAL) claims.add(EARN_THIRDBLADE);
  if (coop.podium >= PODIUM_GOAL) claims.add(EARN_GATEBREAKER);
  // W1566 — two goals each: the phone claims its half, the server holds its own half
  if (coop.trioRanks.length === TRIARCH_RANKS.length && habit.nights >= GOOD_NIGHTS_GOAL) claims.add(EARN_JUDGE);
  if (coop.wins < COOP_WIN_GOAL) claims.delete(EARN_RONIN);

  const owned = new Set(ent.skins);
  const want = Array.from(claims).filter((id) => !owned.has(id));
  const granted: string[] = [];
  if (want.length) {
    const res = await env.DB.batch(
      want.map((id) =>
        env.DB.prepare(
          `INSERT OR IGNORE INTO skin_entitlements (user_id, skin_id, product_id, store, store_txn_id, source)
           VALUES (?, ?, 'earned', 'earned', NULL, 'earned_w1098')`,
        ).bind(session.userId, id),
      ),
    );
    res.forEach((r, i) => {
      if (Number(r?.meta?.changes ?? 0) > 0) {
        granted.push(want[i]);
        owned.add(want[i]);
      }
    });
  }
  return jsonOk({ ok: true, skins: Array.from(owned), granted, progress: { opened, flame, coop, weekly, habit }, acquired: await acquiredMap(env, session.userId) });
}
