/**
 * awakened-herald.itest.test.ts — W1459: a floor 100 finish reaches the whole server, run as REAL SQL on an
 * in-memory SQLite database behind a small D1-shaped adapter (same adapter as fame-posts.itest.test.ts).
 *
 * Owner 2026-12-06: "The entire server needs to know when a user defeats floor 100".
 */
import { describe, expect, it, beforeEach } from 'vitest';
import Database from 'better-sqlite3';
import type { Env } from '../env';
import { announceAwakened, awakenedWord, heraldLabel, heraldPush, HERALD_POST_ID } from './awakened-herald';

let db: Database.Database;
function env(): Env {
  const prep = (sql: string) => {
    let args: unknown[] = [];
    const params = () => (/\?\d/.test(sql) ? [Object.fromEntries(args.map((v, i) => [String(i + 1), v]))] : args);
    const api = {
      bind: (...a: unknown[]) => { args = a; return api; },
      first: async () => (db.prepare(sql).get(...(params() as never[])) as unknown) ?? null,
      all: async () => ({ results: db.prepare(sql).all(...(params() as never[])), success: true, meta: {} }),
      run: async () => { const r = db.prepare(sql).run(...(params() as never[])); return { success: true, meta: { changes: r.changes } }; },
    };
    return api;
  };
  return { DB: { prepare: prep } } as unknown as Env;
}

beforeEach(() => {
  db = new Database(':memory:');
  db.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY, alias TEXT, apple_sub TEXT NOT NULL DEFAULT 'real');
    CREATE TABLE device_tokens (token TEXT PRIMARY KEY, user_id TEXT NOT NULL);
    CREATE TABLE board_blocks (blocker_id TEXT NOT NULL, blocked_id TEXT NOT NULL, PRIMARY KEY (blocker_id, blocked_id));
    CREATE TABLE push_outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'notice', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, sent_at TEXT);
    CREATE TABLE public_achievement_events (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, event_type TEXT NOT NULL, event_key TEXT, event_label TEXT,
      event_value INTEGER, rarity TEXT, client_event_id TEXT NOT NULL, client_created_at TEXT, server_created_at INTEGER NOT NULL,
      metadata_json TEXT, UNIQUE (user_id, client_event_id));
  `);
  const u = db.prepare('INSERT INTO users (id, alias, apple_sub) VALUES (?, ?, ?)');
  u.run('gal', 'Galilea', 'real'); u.run('ren', 'Ren', 'real'); u.run('mia', 'Mia', 'real'); u.run('kai', 'Kai', 'real');
  u.run('bot', 'Bot', 'sim_test_1');
  const t = db.prepare('INSERT INTO device_tokens (token, user_id) VALUES (?, ?)');
  t.run('t-gal', 'gal'); t.run('t-ren1', 'ren'); t.run('t-ren2', 'ren'); t.run('t-mia', 'mia'); t.run('t-kai', 'kai');
});

describe('W1459 — the whole server hears a floor 100 finish', () => {
  it('words: Third, Twentieth, 21st; the push names the hunter and the count', () => {
    expect(awakenedWord(3)).toBe('Third');
    expect(awakenedWord(20)).toBe('Twentieth');
    expect(awakenedWord(21)).toBe('21st');
    expect(heraldLabel(3)).toBe('became the Third Awakened');
    expect(heraldPush('Galilea', 3)).toEqual({ title: 'The Third Awakened', body: 'Galilea cleared floor 100 of the Ascent. Only 3 hunters ever have.' });
    expect(heraldPush('Ren', 1).body).toBe('Ren cleared floor 100 of the Ascent. No hunter had ever done it.');
  });

  it('one official feed post + one push per other hunter (not per phone), skipping blocks both ways; never twice', async () => {
    db.prepare('INSERT INTO board_blocks (blocker_id, blocked_id) VALUES (?, ?)').run('kai', 'gal');
    const queued = await announceAwakened(env(), 'gal', 3, Date.parse('2026-12-06T07:11:37Z'));
    expect(queued).toBe(2);
    const post = db.prepare('SELECT event_type, event_label, event_value, client_event_id FROM public_achievement_events').all();
    expect(post).toEqual([{ event_type: 'awakened_summit', event_label: 'became the Third Awakened', event_value: 3, client_event_id: HERALD_POST_ID }]);
    const out = db.prepare('SELECT user_id, title, type FROM push_outbox ORDER BY user_id').all();
    expect(out).toEqual([
      { user_id: 'mia', title: 'The Third Awakened', type: 'awakened_summit' },
      { user_id: 'ren', title: 'The Third Awakened', type: 'awakened_summit' },
    ]);
    expect(await announceAwakened(env(), 'gal', 3)).toBe(-1);
    expect((db.prepare('SELECT COUNT(*) AS n FROM push_outbox').get() as { n: number }).n).toBe(2);
  });

  it('test accounts announce nothing', async () => {
    expect(await announceAwakened(env(), 'bot', 4)).toBe(-1);
    expect((db.prepare('SELECT COUNT(*) AS n FROM public_achievement_events').get() as { n: number }).n).toBe(0);
    expect((db.prepare('SELECT COUNT(*) AS n FROM push_outbox').get() as { n: number }).n).toBe(0);
  });
});
