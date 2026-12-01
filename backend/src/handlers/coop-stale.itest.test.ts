/**
 * coop-stale.itest.test.ts -- W1370: a pact nobody answers for a week ends, and a refused accept says what is in the way.
 * REAL SQL on an in-memory SQLite database built from the co-op migrations.
 *
 * Owner 2026-11-30, accepting Julius's Threefold Court pact: "why does it say couldn't join that hunt. try again". A pact of
 * October 4 with the same hunter, still waiting on a third, counted as a live hunt of that boss.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import type { Env } from '../env';
import { STALE_PACT_DAYS, sweepStalePacts, twinDetail } from './coop-boss';

let db: Database.Database;
function env(): Env {
  const prep = (sql: string) => {
    let args: unknown[] = [];
    const api = {
      bind: (...a: unknown[]) => { args = a; return api; },
      first: async () => (db.prepare(sql).get(...(args as never[])) as unknown) ?? null,
      all: async () => ({ results: db.prepare(sql).all(...(args as never[])), success: true, meta: {} }),
      run: async () => { const r = db.prepare(sql).run(...(args as never[])); return { success: true, meta: { changes: r.changes } }; },
    };
    return api;
  };
  return { DB: { prepare: prep } } as unknown as Env;
}
const dir = new URL('../../migrations/', import.meta.url);
beforeEach(() => {
  db = new Database(':memory:');
  db.exec('CREATE TABLE users (id TEXT PRIMARY KEY, alias TEXT)');
  // the two tables and every column the migrations have added to them since
  for (const f of readdirSync(dir).sort()) {
    const sql = readFileSync(new URL(f, dir), 'utf8');
    for (const t of ['coop_boss_instances', 'coop_boss_participants']) {
      const create = new RegExp('CREATE TABLE (?:IF NOT EXISTS )?' + t + '\\s*\\([\\s\\S]*?\\n\\);').exec(sql);
      if (create) db.exec(create[0]);
      for (const m of sql.matchAll(new RegExp('ALTER TABLE ' + t + ' ADD COLUMN [^;]+;', 'g'))) db.exec(m[0]);
    }
  }
  for (const [id, a] of [['ric', 'Richie'], ['ren', 'RenDIESEL'], ['gru', 'Grubbadub'], ['jul', 'Julius'], ['ann', 'Anthony']]) db.prepare('INSERT INTO users VALUES (?, ?)').run(id, a);
});
const day = (n: number) => (db.prepare("SELECT datetime('now', ?) AS t").get(`-${n} days`) as { t: string }).t;
type Seat = [string, number | null];   // [hunter, days since they accepted; null = not yet]
function pact(id: string, boss: string, by: string, seats: Seat[], age: number, extra: Record<string, unknown> = {}) {
  const row: Record<string, unknown> = { id, boss_id: boss, boss_rank: 'C', challenger_user_id: by, partner_user_id: seats[0]![0], goal_steps: 12000, status: 'pending', created_at: day(age), updated_at: day(age), ...extra };
  db.prepare(`INSERT INTO coop_boss_instances (${Object.keys(row).join(',')}) VALUES (${Object.keys(row).map(() => '?').join(',')})`).run(...Object.values(row) as never[]);
  for (const [u, j] of seats) db.prepare('INSERT INTO coop_boss_participants (instance_id, user_id, joined_at) VALUES (?, ?, ?)').run(id, u, j == null ? null : day(j));
}
const status = (id: string) => (db.prepare('SELECT status, starts_at, resolved_at FROM coop_boss_instances WHERE id = ?').get(id) as { status: string; starts_at: string | null; resolved_at: string | null });

describe('W1370 -- a pact nobody answers', () => {
  it('ends after a week, cancelled and never started (the app returns its fee), and only once', async () => {
    pact('oct', 'the_threefold_court', 'ren', [['gru', null], ['ric', 57]], 57);
    pact('sep', 'the_twin_maw', 'ren', [['gru', null]], 83);
    expect(await sweepStalePacts(env())).toBe(2);
    expect(status('oct')).toMatchObject({ status: 'cancelled', starts_at: null });
    expect(status('oct').resolved_at).not.toBeNull();
    expect(await sweepStalePacts(env())).toBe(0);
  });
  it('leaves a younger one, one somebody accepted this week, and one touched this week', async () => {
    pact('new', 'the_threefold_court', 'jul', [['ren', null], ['ric', null]], 0.4);
    pact('six', 'the_twin_maw', 'ann', [['gru', null]], STALE_PACT_DAYS - 0.1);
    pact('fresh', 'the_threefold_court', 'ann', [['gru', null], ['ric', 1]], 20);
    pact('touched', 'the_twin_maw', 'jul', [['ren', null]], 20, { updated_at: day(2) });
    expect(await sweepStalePacts(env())).toBe(0);
  });
  it('never touches a running hunt, an automatic one, a raid party, a paused raid or one with steps banked', async () => {
    pact('act', 'the_twin_maw', 'ren', [['ric', 30]], 30, { status: 'active', starts_at: day(30) });
    pact('done', 'the_twin_maw', 'ren', [['ric', 30]], 30, { status: 'completed', starts_at: day(30) });
    pact('auto', 'the_twin_maw', 'ren', [['ric', null]], 30, { auto: 1 });
    pact('fill', 'the_grinning_god', 'ren', [['ric', 30]], 30, { fill_target: 6 });
    pact('paused', 'the_grinning_god', 'ren', [['ric', 30]], 30, { paused_remaining_ms: 5 });
    pact('bank', 'the_grinning_god', 'ren', [['ric', 30]], 30, { banked_steps: 900 });
    expect(await sweepStalePacts(env())).toBe(0);
    for (const [id, s] of [['act', 'active'], ['done', 'completed'], ['auto', 'pending'], ['fill', 'pending'], ['paused', 'pending'], ['bank', 'pending']]) expect(status(id!).status, id).toBe(s);
  });
});

describe('W1370 -- what is in the way, by name', () => {
  it("the owner's refusal: the hunter shared, and who the old pact waits on", async () => {
    pact('oct', 'the_threefold_court', 'ren', [['gru', null], ['ric', 57]], 57);
    expect(await twinDetail(env(), 'ric', ['jul', 'ren'], 'oct')).toBe('You already have this hunt with RenDIESEL. It is still waiting for Grubbadub.');
  });
  it('a running one names the hunter; two shared hunters are both named', async () => {
    pact('act', 'the_threefold_court', 'ren', [['ann', 1], ['ric', 1]], 1, { status: 'active' });
    expect(await twinDetail(env(), 'ric', ['jul', 'ren'], 'act')).toBe('You already have this hunt with RenDIESEL.');
    expect(await twinDetail(env(), 'ric', ['ann', 'ren'], 'act')).toBe('You already have this hunt with RenDIESEL and Anthony.');
  });
  it('never says the hunter is waiting on themselves, and never throws', async () => {
    pact('mine', 'the_threefold_court', 'ren', [['ric', null], ['ann', 2]], 2);
    expect(await twinDetail(env(), 'ric', ['ren'], 'mine')).toBe('You already have this hunt with RenDIESEL.');
    expect(await twinDetail(env(), 'ric', ['ren'], undefined)).toBe('You already have this hunt with RenDIESEL.');
    expect(await twinDetail(env(), 'ric', ['jul', 'ren'], 'gone')).toBe('You already have this hunt with one of these hunters.');
    db.exec('DROP TABLE users');
    expect(await twinDetail(env(), 'ric', ['ren'], 'mine')).toBe('You already have this hunt with one of these hunters.');
  });
});
