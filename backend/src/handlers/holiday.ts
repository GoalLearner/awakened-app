/**
 * holiday.ts — the Holiday Gate (Christmas 2026; owner 2026-12-06).
 *
 * Two bosses every hunter gets each day, on top of their others: The Sleigh Wraith (5,000 steps) and The Chimney
 * Warden (4 flights). The phone judges the kill and pays its XP and souls the way every solo kill is paid; this file
 * keeps the drop, which has to live on the server (a skin shows to other hunters only when it is entitled here).
 *
 * Each kill gives one item the hunter doesn't own yet, equal odds among the missing ones (owner: "Always a new item"),
 * so the set of four is complete in four kills; after that a kill pays HOLIDAY_SET_SOULS instead.
 *
 *   POST /v1/holiday/claim { boss_id, day }  → { ok, item: 'his'|'hers'|'bg'|'ink'|null, souls, owned: [...] }
 *   GET  /v1/holiday/me                      → { ok, live, owned: [...], kills: [{ boss_id, day, item, souls }] }
 *
 * A claim is once per hunter, boss and day: a replay answers what the first one gave. The steps boss is checked against
 * the hunter's synced Apple Health days (hb_leaderboard.steps_daily, the source the boss audits read) when that day is
 * there (under the goal: NOT_SYNCED, which the app retries); flights are trusted like every solo kill.
 */
import type { Env } from '../env';
import type { SessionPayload } from '../session-jwt';
import { jsonOk, jsonError, readJsonObject } from '../lib/responses';
import { parseDaily } from '../lib/step-rank';

/** The event's days (Pacific). It opens with the build that carries it and closes after Jan 1 (owner's pick). */
export const HOLIDAY_FIRST_DAY = '2026-12-06';
export const HOLIDAY_LAST_DAY = '2027-01-01';
export const HOLIDAY_BOSSES: Readonly<Record<string, { metric: 'steps' | 'flights'; goal: number }>> = Object.freeze({
  the_sleigh_wraith: { metric: 'steps', goal: 5000 },
  the_chimney_warden: { metric: 'flights', goal: 4 },
});
export const HOLIDAY_ITEMS = ['his', 'hers', 'bg', 'ink'] as const;
export type HolidayItem = (typeof HOLIDAY_ITEMS)[number];
/** The two skins' catalog ids (skin_entitlements.skin_id). */
export const HOLIDAY_SKINS: Readonly<Record<string, string>> = Object.freeze({
  his: 'avatar-skin-yule-his.png',
  hers: 'avatar-skin-yule-hers.png',
});
export const HOLIDAY_SET_SOULS = 250;

/** The Pacific day of a moment, YYYY-MM-DD. */
export function pacificDay(ms: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
}
function dayShift(day: string, n: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return '';
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]) + n * 86_400_000).toISOString().slice(0, 10);
}
/** True while the gate is open (Pacific). */
export function holidayLive(nowMs: number): boolean {
  const d = pacificDay(nowMs);
  return d >= HOLIDAY_FIRST_DAY && d <= HOLIDAY_LAST_DAY;
}
/** A claimable day: inside the event, and within a day of the Pacific today either way (a hunter's local day can be
 *  ahead of or behind Pacific, and a kill late on Jan 1 may reach the server on the 2nd). */
export function claimableDay(day: string, nowMs: number): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  if (day < HOLIDAY_FIRST_DAY || day > HOLIDAY_LAST_DAY) return false;
  const today = pacificDay(nowMs);
  return day >= dayShift(today, -1) && day <= dayShift(today, 1);
}

/** A seeded pick: the same hunter, boss and day always pick the same item from the same missing set. */
function seeded(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  let t = (h >>> 0) + 0x6D2B79F5;
  t = Math.imul(t ^ (t >>> 15), 1 | t);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
/** The item a kill gives: one of those not owned, equal odds; null when all four are owned. */
export function pickHolidayItem(owned: ReadonlySet<string>, userId: string, bossId: string, day: string): HolidayItem | null {
  const missing = HOLIDAY_ITEMS.filter((x) => !owned.has(x));
  if (!missing.length) return null;
  return missing[Math.min(missing.length - 1, Math.floor(seeded(userId + '|' + bossId + '|' + day) * missing.length))];
}

async function ownedItems(env: Env, userId: string): Promise<Set<string>> {
  const rows = await env.DB.prepare('SELECT item FROM holiday_owned WHERE user_id = ?').bind(userId).all<{ item: string }>();
  return new Set((rows.results || []).map((r) => String(r.item)));
}
async function killRow(env: Env, userId: string, bossId: string, day: string): Promise<{ item: string | null; souls: number } | null> {
  const r = await env.DB.prepare('SELECT item, souls FROM holiday_kills WHERE user_id = ? AND boss_id = ? AND day = ?')
    .bind(userId, bossId, day).first<{ item: string | null; souls: number }>();
  return r ? { item: r.item ?? null, souls: Number(r.souls) || 0 } : null;
}
/** The steps the hunter's synced save holds for `day`, or null when it holds none (not synced yet, no Apple Health). */
async function syncedSteps(env: Env, userId: string, day: string): Promise<number | null> {
  try {
    const r = await env.DB.prepare(
      `SELECT json_extract(json_extract(state_json, '$.keys.hb_leaderboard'), '$.steps_daily') AS d
         FROM user_state_snapshots WHERE user_id = ?`,
    ).bind(userId).first<{ d: string | null }>();
    const daily = parseDaily(r ? r.d : null);
    if (!daily || !(day in daily)) return null;
    const v = Number(daily[day]);
    return Number.isFinite(v) ? v : null;
  } catch {
    return null;   // no save table / unreadable save: the phone's own reading stands, as for every solo kill
  }
}

export async function handleHolidayClaim(request: Request, env: Env, session: SessionPayload, nowMs: number = Date.now()): Promise<Response> {
  const rl = await env.RL_USER_ACCOLADES_READ.limit({ key: 'holiday:' + session.userId });
  if (!rl.success) return jsonError(429, 'RATE_LIMITED', 'Slow down.');
  const body = await readJsonObject(request);
  const bossId = body && typeof body.boss_id === 'string' ? body.boss_id : '';
  const day = body && typeof body.day === 'string' ? body.day : '';
  const boss = Object.prototype.hasOwnProperty.call(HOLIDAY_BOSSES, bossId) ? HOLIDAY_BOSSES[bossId] : null;
  if (!boss) return jsonError(400, 'UNKNOWN_BOSS', 'That boss is not in the Holiday Gate.');
  if (!claimableDay(day, nowMs)) return jsonError(409, 'GATE_CLOSED', 'The Holiday Gate is closed for that day.');
  const uid = session.userId;

  const prior = await killRow(env, uid, bossId, day);
  if (prior) return jsonOk({ ok: true, item: prior.item, souls: prior.souls, owned: Array.from(await ownedItems(env, uid)), replay: true });

  if (boss.metric === 'steps') {
    const steps = await syncedSteps(env, uid, day);
    // W1506 — the phone claims the moment its live count crosses the goal, usually before its save (the steps read here)
    // has synced that count. NOT_MET is final to every shipped app (the claim is dropped for good), so an under-goal
    // reading answers NOT_SYNCED instead: the app keeps the claim and asks again on its next tick, and it passes once
    // the save catches up. A claim that never catches up ends with GATE_CLOSED when the day leaves the window.
    if (steps != null && steps < boss.goal) return jsonError(409, 'NOT_SYNCED', 'Your synced steps for that day are under ' + boss.goal.toLocaleString('en-US') + ' so far.');
  }

  // Two kills can land at once (both bosses on the same sync): the kill row is written only while its item is still
  // unowned, so a race can't hand out a duplicate. A lost race picks again from what is left.
  for (let attempt = 0; attempt < 3; attempt++) {
    const owned = await ownedItems(env, uid);
    const item = pickHolidayItem(owned, uid, bossId, day + (attempt ? '#' + attempt : ''));
    const souls = item ? 0 : HOLIDAY_SET_SOULS;
    const stmts = [
      item
        ? env.DB.prepare(
            `INSERT OR IGNORE INTO holiday_kills (user_id, boss_id, day, item, souls, at)
               SELECT ?, ?, ?, ?, 0, ? WHERE NOT EXISTS (SELECT 1 FROM holiday_owned WHERE user_id = ? AND item = ?)`,
          ).bind(uid, bossId, day, item, nowMs, uid, item)
        : env.DB.prepare('INSERT OR IGNORE INTO holiday_kills (user_id, boss_id, day, item, souls, at) VALUES (?, ?, ?, NULL, ?, ?)')
            .bind(uid, bossId, day, souls, nowMs),
    ];
    if (item) {
      // owned only through this hunter's own kill row for this day (so a lost race writes nothing)
      stmts.push(env.DB.prepare(
        `INSERT OR IGNORE INTO holiday_owned (user_id, item, at)
           SELECT user_id, item, at FROM holiday_kills WHERE user_id = ? AND boss_id = ? AND day = ? AND item = ?`,
      ).bind(uid, bossId, day, item));
      const skin = HOLIDAY_SKINS[item];
      if (skin) {
        stmts.push(env.DB.prepare(
          `INSERT OR IGNORE INTO skin_entitlements (user_id, skin_id, product_id, store, source)
             SELECT ?, ?, '', 'earned', 'holiday_2026' WHERE EXISTS
               (SELECT 1 FROM holiday_kills WHERE user_id = ? AND boss_id = ? AND day = ? AND item = ?)`,
        ).bind(uid, skin, uid, bossId, day, item));
      }
    }
    await env.DB.batch(stmts);
    const row = await killRow(env, uid, bossId, day);
    if (row) return jsonOk({ ok: true, item: row.item, souls: row.souls, owned: Array.from(await ownedItems(env, uid)) });
  }
  return jsonError(503, 'TRY_AGAIN', 'Try again in a moment.');
}

export async function handleHolidayMe(_request: Request, env: Env, session: SessionPayload, nowMs: number = Date.now()): Promise<Response> {
  const rl = await env.RL_USER_ACCOLADES_READ.limit({ key: 'holiday-me:' + session.userId });
  if (!rl.success) return jsonError(429, 'RATE_LIMITED', 'Slow down.');
  const uid = session.userId;
  const since = dayShift(pacificDay(nowMs), -2);
  const kills = await env.DB.prepare('SELECT boss_id, day, item, souls FROM holiday_kills WHERE user_id = ? AND day >= ? ORDER BY day')
    .bind(uid, since).all<{ boss_id: string; day: string; item: string | null; souls: number }>();
  return jsonOk({
    ok: true,
    live: holidayLive(nowMs),
    first_day: HOLIDAY_FIRST_DAY,
    last_day: HOLIDAY_LAST_DAY,
    owned: Array.from(await ownedItems(env, uid)),
    kills: (kills.results || []).map((k) => ({ boss_id: k.boss_id, day: k.day, item: k.item ?? null, souls: Number(k.souls) || 0 })),
  });
}
