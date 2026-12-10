/**
 * holiday.test.ts — the Holiday Gate's drops (Christmas 2026). REAL SQL on an in-memory SQLite database built from
 * migration 0089 plus skin_entitlements (0017) and a minimal user_state_snapshots.
 */
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import type { Env } from '../env';
import { claimableDay, handleHolidayClaim, handleHolidayMe, holidayLive, pickHolidayItem, HOLIDAY_SET_SOULS } from './holiday';

let db: Database.Database;
let limited = false;
function env(): Env {
  const prep = (sql: string) => {
    let args: unknown[] = [];
    const api = {
      sql, get args() { return args; },
      bind: (...a: unknown[]) => { args = a; return api; },
      first: async () => (db.prepare(sql).get(...(args as never[])) as unknown) ?? null,
      all: async () => ({ results: db.prepare(sql).all(...(args as never[])), success: true, meta: {} }),
      run: async () => { const r = db.prepare(sql).run(...(args as never[])); return { success: true, meta: { changes: r.changes } }; },
    };
    return api;
  };
  const batch = async (stmts: Array<{ sql: string; args: unknown[] }>) => {
    const tx = db.transaction(() => stmts.map((s) => db.prepare(s.sql).run(...(s.args as never[]))));
    return tx();
  };
  return {
    DB: { prepare: prep, batch },
    RL_USER_ACCOLADES_READ: { limit: async () => ({ success: !limited }) },
  } as unknown as Env;
}
const mig = (f: string) => readFileSync(new URL('../../migrations/' + f, import.meta.url), 'utf8');
beforeEach(() => {
  limited = false;
  db = new Database(':memory:');
  db.exec(mig('0089_holiday_drops.sql'));
  db.exec(mig('0017_skin_entitlements.sql'));
  db.exec('CREATE TABLE user_state_snapshots (user_id TEXT PRIMARY KEY, state_json TEXT)');
});
const session = (userId = 'ric') => ({ userId, alias: 'Richie' }) as never;
const DEC20 = Date.UTC(2026, 11, 20, 20, 0);   // Sun Dec 20 2026, noon Pacific
const JAN2 = Date.UTC(2027, 0, 3, 3, 0);       // Sat Jan 2 2027, 7 PM Pacific
const claim = async (boss: string, day: string, now = DEC20, uid = 'ric') => {
  const res = await handleHolidayClaim(new Request('https://x/v1/holiday/claim', { method: 'POST', body: JSON.stringify({ boss_id: boss, day }) }), env(), session(uid), now);
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
};
const syncSteps = (uid: string, days: Record<string, number>) =>
  db.prepare('INSERT OR REPLACE INTO user_state_snapshots VALUES (?, ?)').run(uid, JSON.stringify({ keys: { hb_leaderboard: JSON.stringify({ steps_daily: days }) } }));

describe('the Holiday Gate window', () => {
  it('is open Dec 6 through Jan 1 Pacific, and closed on either side', () => {
    expect(holidayLive(DEC20)).toBe(true);
    expect(holidayLive(Date.UTC(2026, 11, 6, 9, 0))).toBe(true);    // Dec 6, 1 AM Pacific
    expect(holidayLive(Date.UTC(2026, 11, 6, 7, 0))).toBe(false);   // still Dec 5 in Pacific
    expect(holidayLive(Date.UTC(2027, 0, 2, 7, 30))).toBe(true);    // Jan 1, 11:30 PM Pacific
    expect(holidayLive(JAN2)).toBe(false);
  });
  it('takes a day within one of the Pacific today, inside the event only', () => {
    expect(claimableDay('2026-12-20', DEC20)).toBe(true);
    expect(claimableDay('2026-12-19', DEC20)).toBe(true);
    expect(claimableDay('2026-12-21', DEC20)).toBe(true);
    expect(claimableDay('2026-12-18', DEC20)).toBe(false);
    expect(claimableDay('2027-01-01', JAN2)).toBe(true);    // a Jan 1 kill that syncs on the 2nd
    expect(claimableDay('2027-01-02', JAN2)).toBe(false);
    expect(claimableDay('20-12-2026', DEC20)).toBe(false);
  });
});

describe('POST /v1/holiday/claim', () => {
  it('refuses an unknown boss and a closed day', async () => {
    expect((await claim('the_steel_wolf', '2026-12-20')).status).toBe(400);
    const closed = await claim('the_sleigh_wraith', '2026-12-17');
    expect(closed).toMatchObject({ status: 409, body: { error: 'GATE_CLOSED' } });
    expect((await claim('the_sleigh_wraith', '2027-01-02', JAN2)).status).toBe(409);
  });
  it('refuses the steps boss when the synced day is under 5,000, and takes it when the day is not synced', async () => {
    syncSteps('ric', { '2026-12-20': 4200 });
    const r = await claim('the_sleigh_wraith', '2026-12-20');
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('NOT_SYNCED');   // W1506: retryable (shipped apps drop NOT_MET for good)
    expect(r.body.error).not.toBe('NOT_MET');
    expect((await claim('the_sleigh_wraith', '2026-12-19')).status).toBe(200);   // no synced reading for the 19th
    syncSteps('ric', { '2026-12-20': 5200 });
    expect((await claim('the_sleigh_wraith', '2026-12-20')).status).toBe(200);
  });
  it('gives four different items over four kills, then souls; a replay answers the same', async () => {
    const got: unknown[] = [];
    for (const [boss, day] of [['the_sleigh_wraith', '2026-12-19'], ['the_chimney_warden', '2026-12-19'], ['the_sleigh_wraith', '2026-12-20'], ['the_chimney_warden', '2026-12-20']]) {
      const r = await claim(boss, day);
      expect(r.status).toBe(200);
      expect(r.body.souls).toBe(0);
      got.push(r.body.item);
    }
    expect(new Set(got)).toEqual(new Set(['his', 'hers', 'bg', 'ink']));
    const fifth = await claim('the_sleigh_wraith', '2026-12-21');
    expect(fifth.body).toMatchObject({ item: null, souls: HOLIDAY_SET_SOULS });
    const again = await claim('the_chimney_warden', '2026-12-19');
    expect(again.body).toMatchObject({ item: got[1], replay: true });
    expect((db.prepare('SELECT COUNT(*) AS n FROM holiday_kills').get() as { n: number }).n).toBe(5);
  });
  it('writes a skin entitlement (earned) for each skin it gives, and nothing for the background or ink', async () => {
    for (const [boss, day] of [['the_sleigh_wraith', '2026-12-19'], ['the_chimney_warden', '2026-12-19'], ['the_sleigh_wraith', '2026-12-20'], ['the_chimney_warden', '2026-12-20']]) await claim(boss, day);
    const rows = db.prepare('SELECT skin_id, store, source FROM skin_entitlements WHERE user_id = ? ORDER BY skin_id').all('ric');
    expect(rows).toEqual([
      { skin_id: 'avatar-skin-yule-hers.png', store: 'earned', source: 'holiday_2026' },
      { skin_id: 'avatar-skin-yule-his.png', store: 'earned', source: 'holiday_2026' },
    ]);
  });
  it('never hands out a duplicate when the item it rolled was taken by a racing kill', async () => {
    // the roll for this boss and day, then pretend a racing kill already took that item
    const first = pickHolidayItem(new Set(), 'ric', 'the_chimney_warden', '2026-12-20')!;
    db.prepare('INSERT INTO holiday_owned VALUES (?, ?, 1)').run('ric', first);
    const r = await claim('the_chimney_warden', '2026-12-20');
    expect(r.status).toBe(200);
    expect(r.body.item).not.toBe(first);
    expect((r.body.owned as string[]).sort()).toEqual([first, r.body.item].sort());
  });
  it('keeps each hunter separate and respects the rate limit', async () => {
    await claim('the_sleigh_wraith', '2026-12-20', DEC20, 'ric');
    const other = await claim('the_sleigh_wraith', '2026-12-20', DEC20, 'gal');
    expect(other.status).toBe(200);
    expect(other.body.owned).toHaveLength(1);
    limited = true;
    expect((await claim('the_chimney_warden', '2026-12-20')).status).toBe(429);
  });
});

describe('GET /v1/holiday/me', () => {
  it('lists what is owned and the recent kills, and whether the gate is live', async () => {
    await claim('the_sleigh_wraith', '2026-12-20');
    const res = await handleHolidayMe(new Request('https://x/v1/holiday/me'), env(), session(), DEC20);
    const body = (await res.json()) as { live: boolean; owned: string[]; kills: Array<{ boss_id: string; day: string }> };
    expect(body.live).toBe(true);
    expect(body.owned).toHaveLength(1);
    expect(body.kills).toEqual([expect.objectContaining({ boss_id: 'the_sleigh_wraith', day: '2026-12-20' })]);
    const after = (await (await handleHolidayMe(new Request('https://x/v1/holiday/me'), env(), session(), JAN2)).json()) as { live: boolean; owned: string[] };
    expect(after.live).toBe(false);
    expect(after.owned).toHaveLength(1);   // owned forever
  });
});
