/**
 * card-quote.itest.test.ts — W1362: the quote on a player card, as REAL SQL on an in-memory SQLite database that runs the
 * board's and the quote's own migrations (foreign keys on, as D1 has them).
 *
 * Owner 2026-11-30: "An ability to add a quote to your player card", "Yes build the rest using those rules": the rules'
 * consent, any rank, no slurs / links / emails / phone numbers, three reports hide it, moderators hear and can remove it,
 * a muted hunter cannot change theirs, a block hides the card, and deleting the account deletes the quote.
 */
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Database from 'better-sqlite3';
vi.mock('../lib/apns', () => ({ notifyUser: vi.fn(async () => {}) }));
import { notifyUser } from '../lib/apns';
import type { Env } from '../env';
import type { SessionPayload } from '../session-jwt';
import { handleBoardBlockPost } from './board';
import { CARD_QUOTE_MAX, cleanQuote, handleCardQuoteModerate, handleCardQuotePut, handleCardQuoteReport, quoteProblem, readCardQuote } from './card-quote';

const notify = vi.mocked(notifyUser);
let db: Database.Database;
let allow = true;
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
  const rl = { limit: async () => ({ success: allow }) };
  return { DB: { prepare: prep }, RL_BOARD_WRITE: rl, RL_BOARD_READ: rl } as unknown as Env;
}
const DAY = 86400 * 1000;
const sql = (f: string) => readFileSync(new URL('../../migrations/' + f, import.meta.url), 'utf8');
const as = (u: string) => ({ userId: u }) as unknown as SessionPayload;
const req = (body: unknown) => new Request('https://x/', { method: 'POST', body: JSON.stringify(body) });
const out = async (r: Response) => ({ status: r.status, ...((await r.json()) as Record<string, unknown>) }) as Record<string, unknown> & { status: number };
const put = async (u: string, text: unknown) => out(await handleCardQuotePut(req({ text }), env(), as(u)));
const report = async (u: string, alias: string, reason = 'offensive') => out(await handleCardQuoteReport(req({ alias, reason }), env(), as(u)));
const mod = async (u: string, alias: string, action: string, mute_days?: number) => out(await handleCardQuoteModerate(req({ alias, action, mute_days }), env(), as(u)));
const seen = async (reader: string, owner: string) => (await readCardQuote(env(), reader, owner)).cardQuote;
const user = (id: string, alias: string, age = 100, sub = 'apple-' + id) => db.prepare('INSERT INTO users (id, alias, apple_sub, created_at) VALUES (?, ?, ?, ?)').run(id, alias, sub, Date.now() - age * DAY);
const consent = (id: string) => db.prepare('INSERT INTO board_consents (user_id, accepted_at, version) VALUES (?, 1, 1)').run(id);

beforeEach(() => {
  allow = true; notify.mockClear();
  db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  db.exec('CREATE TABLE users (id TEXT PRIMARY KEY, alias TEXT, apple_sub TEXT, created_at INTEGER); CREATE TABLE public_profile_summary (user_id TEXT PRIMARY KEY, rank_tier TEXT);');
  db.exec(sql('0055_community_board.sql'));
  db.exec(sql('0085_card_quote.sql'));
  user('me', 'Richie'); user('jul', 'Julius'); user('lyn', 'Lynne'); user('gal', 'Galilea'); user('sam', 'Sam'); user('new', 'Newcomer', 2); user('sim', 'Bot', 100, 'sim_test_a');
  for (const u of ['me', 'jul', 'lyn', 'gal', 'sam', 'new', 'sim']) consent(u);
  db.prepare("INSERT INTO board_moderators (user_id, role, granted_by, granted_at) VALUES ('me', 'owner', 'me', 1)").run();
});

describe('W1362 — what a quote may say', () => {
  it('is one clean line: no breaks, control or direction characters, stacked accents or quote marks of its own', () => {
    expect(cleanQuote('  One\n more\t rep.  ')).toBe('One more rep.');
    expect(cleanQuote('\u201COne more rep.\u201D')).toBe('One more rep.');
    expect(cleanQuote('"One more rep."')).toBe('One more rep.');
    expect(cleanQuote('"Rise" they said "now"')).toBe('"Rise" they said "now"');
    expect(cleanQuote('a\u202Eb\u200Bc\uFEFF')).toBe('abc');
    expect(cleanQuote('e\u0301\u0301\u0301\u0301\u0301!')!.length).toBeLessThan(6);
    expect(cleanQuote(7)).toBeNull();
  });
  it('lets ordinary lines through', () => {
    for (const t of ['Push it.', 'Finish it', 'Grass hits different', 'I walk at five so the rest of the day is mine.', 'Class of 2027', 'Pass the test, assess the rest.', 'Siempre fuerte', '\u3042\u304D\u3089\u3081\u306A\u3044', 'Day 1 or one day. 10,000 steps!', 'Japan 2027', 'A B C, easy as 1 2 3', 'Second wind', 'Rise \u{1F525}']) {
      expect(quoteProblem(t), t).toBeNull();
    }
  });
  it('refuses slurs and obscenities, dressed up or spelled out', () => {
    for (const t of ['fuck it', 'F U C K you', 'f.u.c.k', 'f-u-c-k this', 'fuuuuck', 'f\u00FAck', '\uFF46\uFF55\uFF43\uFF4B', 'bullshit', 'keep going,faggot']) {
      expect((quoteProblem(t) || {}).code, t).toBe('PROFANITY');
    }
  });
  it('refuses links, emails and phone numbers, and lines with no words', () => {
    for (const t of ['join discord.gg/abc', 'https://x.y', 'me@mail.com', 'call 619 555 0134 now']) expect((quoteProblem(t) || {}).code, t).toBe('LINKS_NOT_ALLOWED');
    expect((quoteProblem('…!!!') || {}).code).toBe('NO_WORDS');
  });
  it('holds eighty characters, not eighty-one, and counts an emoji once', () => {
    expect(quoteProblem('a'.repeat(CARD_QUOTE_MAX))).toBeNull();
    expect((quoteProblem('a'.repeat(CARD_QUOTE_MAX + 1)) || {}).code).toBe('TOO_LONG');
    expect(quoteProblem('a'.repeat(CARD_QUOTE_MAX - 1) + '\u{1F525}')).toBeNull();
  });
});

describe('W1362 — saving', () => {
  it('saves, shows to everyone, changes and clears', async () => {
    expect(await put('jul', ' Push it. ')).toMatchObject({ status: 200, quote: 'Push it.' });
    expect(await seen('lyn', 'jul')).toBe('Push it.');
    expect(await put('jul', 'Finish it.')).toMatchObject({ status: 200 });
    expect(await seen('jul', 'jul')).toBe('Finish it.');
    expect(await put('jul', '')).toMatchObject({ status: 200, quote: '' });
    expect(await seen('lyn', 'jul')).toBeNull();
    expect(await seen('lyn', 'sam')).toBeNull();
  });
  it('needs the rules accepted; needs no rank', async () => {
    db.prepare("DELETE FROM board_consents WHERE user_id = 'jul'").run();
    expect(await put('jul', 'Push it.')).toMatchObject({ status: 403, error: 'CONSENT_REQUIRED' });
    consent('jul');
    expect(await put('jul', 'Push it.')).toMatchObject({ status: 200 });   // no public_profile_summary row at all: E rank
  });
  it('a muted hunter cannot change theirs, but can take it down', async () => {
    await put('jul', 'Push it.');
    db.prepare("INSERT INTO board_mutes (user_id, until, by_user_id, reason, created_at) VALUES ('jul', ?, 'me', '', 1)").run(Date.now() + DAY);
    expect(await put('jul', 'Finish it.')).toMatchObject({ status: 403, error: 'MUTED' });
    expect(await seen('lyn', 'jul')).toBe('Push it.');
    expect(await put('jul', '')).toMatchObject({ status: 200 });
    expect(await seen('lyn', 'jul')).toBeNull();
  });
  it('refuses bad words, long lines, sims, junk bodies and a flood', async () => {
    expect(await put('jul', 'fuck it')).toMatchObject({ status: 400, error: 'PROFANITY' });
    expect(await put('jul', 'a'.repeat(81))).toMatchObject({ status: 400, error: 'TOO_LONG' });
    expect(await put('jul', 42)).toMatchObject({ status: 400, error: 'INVALID_TEXT' });
    expect(await put('sim', 'Push it.')).toMatchObject({ status: 403, error: 'SIM_READ_ONLY' });
    allow = false;
    expect(await put('jul', 'Push it.')).toMatchObject({ status: 429 });
  });
});

describe('W1362 — reports', () => {
  beforeEach(async () => { await put('jul', 'Push it.'); });
  it('three reports from established accounts hide it from everyone but the hunter and the moderators', async () => {
    expect(await report('lyn', 'Julius')).toMatchObject({ status: 200, already: false, auto_hidden: false });
    expect(await report('lyn', 'Julius')).toMatchObject({ status: 200, already: true });
    expect(await report('new', 'Julius')).toMatchObject({ auto_hidden: false });   // two days old: heard, not counted
    expect(await report('gal', 'Julius')).toMatchObject({ auto_hidden: false });
    expect(await seen('sam', 'jul')).toBe('Push it.');
    expect(await report('sam', 'Julius')).toMatchObject({ auto_hidden: true });
    expect(await seen('lyn', 'jul')).toBeNull();
    expect(await readCardQuote(env(), 'jul', 'jul')).toEqual({ cardQuote: 'Push it.', cardQuoteHidden: true });
    expect(await readCardQuote(env(), 'me', 'jul')).toEqual({ cardQuote: 'Push it.', cardQuoteHidden: true, cardQuoteMod: true, cardQuoteReports: 4 });
    expect(await report('lyn', 'Julius')).toMatchObject({ status: 404 });   // nothing left to report
  });
  it('the same words cannot go back up; new words can, and start clean', async () => {
    for (const u of ['lyn', 'gal', 'sam']) await report(u, 'Julius');
    expect(await put('jul', 'PUSH it!')).toMatchObject({ status: 403, error: 'QUOTE_REMOVED' });
    expect(await put('jul', '')).toMatchObject({ status: 200 });
    expect(await put('jul', 'Push it.')).toMatchObject({ status: 403, error: 'QUOTE_REMOVED' });   // clearing first is no way round
    expect(await put('jul', 'Walk more.')).toMatchObject({ status: 200 });
    expect(await seen('lyn', 'jul')).toBe('Walk more.');
    expect(await report('lyn', 'Julius')).toMatchObject({ already: false, auto_hidden: false });
  });
  it('a second quote hidden inside a week mutes for a week', async () => {
    for (const u of ['lyn', 'gal', 'sam']) await report(u, 'Julius');
    await put('jul', 'Walk more.');
    for (const u of ['lyn', 'gal', 'sam']) await report(u, 'Julius');
    const m = db.prepare("SELECT until FROM board_mutes WHERE user_id = 'jul'").get() as { until: number };
    expect(m.until).toBeGreaterThan(Date.now() + 6.9 * DAY);
    expect(await put('jul', 'Third try.')).toMatchObject({ status: 403, error: 'MUTED' });
  });
  it('saving the same words again does not shed their reports', async () => {
    await report('lyn', 'Julius'); await report('gal', 'Julius');
    await put('jul', 'Push it.');
    expect(await report('sam', 'Julius')).toMatchObject({ auto_hidden: true });
  });
  it("a moderator's quote is never hidden by a count", async () => {
    await put('me', 'Push it.');
    for (const u of ['lyn', 'gal', 'sam', 'jul']) expect(await report(u, 'richie')).toMatchObject({ auto_hidden: false });
    expect(await seen('lyn', 'me')).toBe('Push it.');
  });
  it('tells the moderators once an hour per quote, and again when it hides; never the hunter reported', async () => {
    await report('lyn', 'Julius');
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify.mock.calls[0]![1]).toBe('me');
    expect(notify.mock.calls[0]![2]).toMatchObject({ type: 'card_quote_report', data: { alias: 'Julius' } });
    await report('gal', 'Julius');
    expect(notify).toHaveBeenCalledTimes(1);
    await report('sam', 'Julius');
    expect(notify).toHaveBeenCalledTimes(2);
    expect(String(notify.mock.calls[1]![2].body)).toContain('now hidden');
  });
  it('refuses your own, a missing quote or hunter, a made-up reason, and an eleventh in a day', async () => {
    expect(await report('jul', 'Julius')).toMatchObject({ status: 400, error: 'SELF_REPORT' });
    expect(await report('jul', 'Lynne')).toMatchObject({ status: 404 });
    expect(await report('jul', 'Nobody')).toMatchObject({ status: 404 });
    expect(await report('lyn', 'Julius', 'ugly')).toMatchObject({ status: 400, error: 'INVALID_REASON' });
    for (let i = 0; i < 10; i++) { user('t' + i, 'T' + i); consent('t' + i); await put('t' + i, 'Line ' + i); expect(await report('lyn', 'T' + i)).toMatchObject({ status: 200 }); }
    expect(await report('lyn', 'Julius')).toMatchObject({ status: 429, error: 'TOO_MANY_REPORTS' });
  });
  it('a block from the card, by name: neither may report the other', async () => {
    expect(await out(await handleBoardBlockPost(req({ alias: 'julius' }), env(), as('lyn'), false))).toMatchObject({ status: 200, blocked: true });
    expect(await report('lyn', 'Julius')).toMatchObject({ status: 404 });
    expect(await out(await handleBoardBlockPost(req({ alias: 'nobody' }), env(), as('lyn'), false))).toMatchObject({ status: 404 });
    expect(await out(await handleBoardBlockPost(req({ alias: 'Lynne' }), env(), as('lyn'), false))).toMatchObject({ status: 400, error: 'SELF_BLOCK' });
    expect(await out(await handleBoardBlockPost(req({}), env(), as('lyn'), false))).toMatchObject({ status: 400, error: 'INVALID_TARGET' });
  });
});

describe('W1362 — moderators', () => {
  beforeEach(async () => { await put('jul', 'Push it.'); });
  it('remove, with or without a mute, and restore', async () => {
    expect(await mod('lyn', 'Julius', 'remove')).toMatchObject({ status: 403, error: 'NOT_MODERATOR' });
    expect(await mod('me', 'Julius', 'remove')).toMatchObject({ status: 200, hidden: true, muted: false });
    expect(await seen('lyn', 'jul')).toBeNull();
    expect(await put('jul', 'Push it.')).toMatchObject({ error: 'QUOTE_REMOVED' });
    expect(await mod('me', 'Julius', 'restore')).toMatchObject({ status: 200, hidden: false });
    expect(await seen('lyn', 'jul')).toBe('Push it.');
    expect(await mod('me', 'Julius', 'remove', 7)).toMatchObject({ muted: true });
    expect(await put('jul', 'Walk more.')).toMatchObject({ status: 403, error: 'MUTED' });
  });
  it('a restored quote is not hidden again by the old count', async () => {
    for (const u of ['lyn', 'gal', 'sam']) await report(u, 'Julius');
    await mod('me', 'Julius', 'restore');
    expect(await report('lyn', 'Julius')).toMatchObject({ already: true, auto_hidden: false });
    expect(await seen('gal', 'jul')).toBe('Push it.');
  });
  it('a moderator cannot act on another; the owner can; nobody is muted by a bad number', async () => {
    db.prepare("INSERT INTO board_moderators (user_id, role, granted_by, granted_at) VALUES ('gal', 'mod', 'me', 1), ('jul', 'mod', 'me', 1)").run();
    expect(await mod('gal', 'Julius', 'remove')).toMatchObject({ status: 403 });
    expect(await mod('me', 'Julius', 'remove', 7)).toMatchObject({ status: 200, muted: false });   // moderators are never muted
    expect(await mod('me', 'Julius', 'remove', 99)).toMatchObject({ status: 400, error: 'INVALID_DAYS' });
    expect(await mod('me', 'Julius', 'shout')).toMatchObject({ status: 400, error: 'INVALID_ACTION' });
    expect(await mod('me', 'Lynne', 'remove')).toMatchObject({ status: 404 });
  });
});

describe('W1362 — the account and the card', () => {
  it('deleting the account deletes its quote, the reports on it and the reports it made', async () => {
    await put('jul', 'Push it.'); await put('lyn', 'Walk more.');
    await report('lyn', 'Julius'); await report('jul', 'Lynne');
    db.prepare("DELETE FROM users WHERE id = 'jul'").run();
    expect(db.prepare('SELECT user_id FROM card_quotes').all()).toEqual([{ user_id: 'lyn' }]);
    expect(db.prepare('SELECT COUNT(*) AS n FROM card_quote_reports').get()).toEqual({ n: 0 });
  });
  it('a card is still a card when the quote cannot be read', async () => {
    db.exec('DROP TABLE card_quote_reports; DROP TABLE card_quotes;');
    expect(await readCardQuote(env(), 'lyn', 'jul')).toEqual({ cardQuote: null });
    expect(await readCardQuote(env(), 'lyn', undefined)).toEqual({ cardQuote: null });
  });
});
