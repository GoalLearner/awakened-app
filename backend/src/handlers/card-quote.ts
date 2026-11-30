/**
 * card-quote.ts — W1362: a hunter's quote on their player card.
 *
 *   PUT  /v1/users/me/card-quote    { text }                      save it ('' clears it)
 *   POST /v1/card-quote/report      { alias, reason }             report another hunter's
 *   POST /v1/card-quote/moderate    { alias, action, mute_days }  moderators: remove / restore
 *
 * Owner 2026-11-30: "An ability to add a quote to your player card ... Creating your own bio", then "Yes build the rest
 * using those rules". Free text every hunter can read, so it keeps the Community board's rules (handlers/board.ts, Apple
 * 1.2): the same consent, word filter, report reasons, daily report ceiling, three-report hide (accounts a week old or
 * older), moderator push, mutes and blocks. The rank gate does not apply: any hunter may have a quote. The read path is
 * readCardQuote(), used by public-profile-get (which has already hidden the card between blocked hunters).
 */
import type { Env } from '../env';
import type { SessionPayload } from '../session-jwt';
import { jsonOk, jsonError } from '../lib/responses';
import { notifyUser } from '../lib/apns';
import {
  AUTO_HIDE_REPORTS, MUTE_MAX_DAYS, REPORTER_MIN_AGE_MS, REPORTS_PER_DAY, REPORT_PUSH_WINDOW_MS, REPORT_REASONS, SPAM,
  autoMute, blockedBetween, findUserByAlias, isModRole, junkReason, meState, normText, readJson,
} from './board';
import { isProfaneWord } from '../profanity';

export const CARD_QUOTE_MAX = 80;

/** What is stored: one line, no control or direction characters, no stack of accents, no quote marks round it (the card draws those). */
export function cleanQuote(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let t = raw.slice(0, 600).normalize('NFC')
    .replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]/g, ' ')
    .replace(/[\u00AD\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '')
    .replace(/(\p{M}{2})\p{M}+/gu, '$1')
    .replace(/\s+/g, ' ').trim();
  const m = /^["\u201C\u201D\u201E\u00AB](.*)["\u201C\u201D\u00BB]$/u.exec(t);
  if (m && !/["\u201C\u201D]/u.test(m[1]!)) t = m[1]!.trim();
  return t;
}

/** The board's word list, word by word, plus what a short line invites: accented or full-width letters, and letters spelled
 *  out one by one. Not the board's joined check for short posts (textIsClean): joined, "Push it" and "Finish it" read as a slur. */
export function quoteIsClean(text: string): boolean {
  const plain = text.normalize('NFKD').replace(/\p{M}/gu, '');
  for (const t of [text, plain]) {
    for (const w of t.split(/[\s,.;:/~|\u2010-\u2015_-]+/u)) { if (w && isProfaneWord(w)) return false; }
    // "f u c k you", "f.u.c.k": runs of three or more single characters, joined
    const runs = t.match(/(?:(?<![\p{L}\p{N}])[\p{L}\p{N}](?![\p{L}\p{N}])[^\p{L}\p{N}]*){3,}/gu) || [];
    for (const r of runs) { if (isProfaneWord(r.replace(/[^\p{L}\p{N}]+/gu, ''))) return false; }
  }
  return true;
}

export function quoteProblem(text: string): { code: string; detail: string } | null {
  if ([...text].length > CARD_QUOTE_MAX) return { code: 'TOO_LONG', detail: `Keep it to ${CARD_QUOTE_MAX} characters.` };
  if (!/[\p{L}\p{N}]/u.test(text)) return { code: 'NO_WORDS', detail: 'Write a few words.' };
  if (!quoteIsClean(text)) return { code: 'PROFANITY', detail: 'Choose different words. Other hunters read this.' };
  if (junkReason(text, 'title')) return { code: 'LINKS_NOT_ALLOWED', detail: 'No links, emails or phone numbers.' };
  return null;
}

interface QuoteRow {
  text: string;
  updated_at: number;
  hidden_at: number | null;
  hidden_by: string | null;
  removed_norm: string | null;
  last_hidden_at: number | null;
}
const rowOf = (env: Env, userId: string) =>
  env.DB.prepare('SELECT text, updated_at, hidden_at, hidden_by, removed_norm, last_hidden_at FROM card_quotes WHERE user_id = ? LIMIT 1')
    .bind(userId).first<QuoteRow>();

export async function handleCardQuotePut(request: Request, env: Env, session: SessionPayload): Promise<Response> {
  const rl = await env.RL_BOARD_WRITE.limit({ key: session.userId });
  if (!rl.success) return jsonError(429, 'RATE_LIMITED', 'Slow down a little.');
  const body = await readJson<{ text?: unknown }>(request);
  const text = body ? cleanQuote(body.text) : null;
  if (text == null) return jsonError(400, 'INVALID_TEXT', 'text required.');
  const now = Date.now();
  if (!text) {   // clearing is always allowed, muted or not; a hidden quote stays remembered in removed_norm
    await env.DB.prepare("UPDATE card_quotes SET text = '', updated_at = ?, hidden_at = NULL, hidden_by = NULL WHERE user_id = ?").bind(now, session.userId).run();
    return jsonOk({ ok: true, quote: '' });
  }
  const me = await meState(env, session.userId);
  if (me.sim) return jsonError(403, 'SIM_READ_ONLY', 'Simulated hunters have no quote.');
  if (!me.consented) return jsonError(403, 'CONSENT_REQUIRED', 'Read and accept the community rules first.');
  if (me.muted_until) return jsonError(403, 'MUTED', 'You are muted.', { muted_until: me.muted_until });
  const bad = quoteProblem(text);
  if (bad) return jsonError(400, bad.code, bad.detail);
  const prev = await rowOf(env, session.userId);
  if (prev && prev.removed_norm && prev.removed_norm === normText(text)) {
    return jsonError(403, 'QUOTE_REMOVED', 'That quote was taken down. Write a different one.');
  }
  if (prev && prev.text === text && prev.hidden_at == null) return jsonOk({ ok: true, quote: text });   // unchanged: its reports stand
  await env.DB.prepare(
    `INSERT INTO card_quotes (user_id, text, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET text = excluded.text, updated_at = MAX(excluded.updated_at, card_quotes.updated_at + 1),
                                         hidden_at = NULL, hidden_by = NULL`,
  ).bind(session.userId, text, now).run();
  return jsonOk({ ok: true, quote: text });
}

export async function handleCardQuoteReport(request: Request, env: Env, session: SessionPayload, ctx?: ExecutionContext): Promise<Response> {
  const rl = await env.RL_BOARD_WRITE.limit({ key: session.userId });
  if (!rl.success) return jsonError(429, 'RATE_LIMITED', 'Slow down a little.');
  const body = await readJson<{ alias?: unknown; reason?: unknown }>(request);
  const reason = body && typeof body.reason === 'string' && REPORT_REASONS.has(body.reason) ? body.reason : null;
  if (!reason) return jsonError(400, 'INVALID_REASON', 'reason must be harassment, spam, offensive or other.');
  const target = body && typeof body.alias === 'string' ? await findUserByAlias(env, body.alias.slice(0, 40)) : null;
  if (!target) return jsonError(404, 'NOT_FOUND', 'Nothing to report here.');
  if (target.id === session.userId) return jsonError(400, 'SELF_REPORT', 'You cannot report your own quote.');
  const q = await rowOf(env, target.id);
  if (!q || !q.text || q.hidden_at != null || (await blockedBetween(env, session.userId, target.id))) {
    return jsonError(404, 'NOT_FOUND', 'Nothing to report here.');
  }
  const now = Date.now();
  const today = await env.DB.prepare('SELECT COUNT(*) AS n FROM card_quote_reports WHERE reporter_id = ? AND created_at > ?')
    .bind(session.userId, now - 86400 * 1000).first<{ n: number }>();
  if ((Number(today?.n) || 0) >= REPORTS_PER_DAY) return jsonError(429, 'TOO_MANY_REPORTS', 'That is enough reports for one day.');
  const ins = await env.DB.prepare(
    'INSERT OR IGNORE INTO card_quote_reports (target_user_id, quote_at, quote, reporter_id, reason, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).bind(target.id, q.updated_at, q.text, session.userId, reason, now).run();
  const fresh = !!(ins.meta && Number(ins.meta.changes) >= 1);
  // W1075's rule — only accounts at least a week old count toward the automatic hide
  const weighed = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM card_quote_reports r JOIN users u ON u.id = r.reporter_id
      WHERE r.target_user_id = ? AND r.quote_at = ? AND r.resolved_at IS NULL AND u.created_at <= ?`,
  ).bind(target.id, q.updated_at, now - REPORTER_MIN_AGE_MS).first<{ n: number }>();
  // W1040's rule — a moderator's words are judged by a person, never hidden by a count
  const targetIsMod = !!(await env.DB.prepare('SELECT 1 FROM board_moderators WHERE user_id = ? LIMIT 1').bind(target.id).first());
  let autoHidden = false, autoMuted = false;
  if (!targetIsMod && (Number(weighed?.n) || 0) >= AUTO_HIDE_REPORTS) {
    const upd = await env.DB.prepare(
      "UPDATE card_quotes SET hidden_at = ?, hidden_by = 'auto', removed_norm = ?, last_hidden_at = ? WHERE user_id = ? AND updated_at = ? AND hidden_at IS NULL",
    ).bind(now, normText(q.text), now, target.id, q.updated_at).run();
    autoHidden = !!(upd.meta && Number(upd.meta.changes) >= 1);
    // W914's rule — the second quote hidden inside a week mutes for a week
    if (autoHidden && q.last_hidden_at != null && now - Number(q.last_hidden_at) < SPAM.HIDDEN_WINDOW_MS) {
      await autoMute(env, target.id, now + SPAM.HIDDEN_MUTE_MS, 'auto: reports (two card quotes hidden in a week)', now);
      autoMuted = true;
    }
  }
  if (fresh) {
    // one push per quote per hour, unless this report changed something worth hearing about
    const earlier = autoHidden ? null : await env.DB.prepare(
      'SELECT 1 FROM card_quote_reports WHERE target_user_id = ? AND quote_at = ? AND reporter_id <> ? AND created_at > ? LIMIT 1',
    ).bind(target.id, q.updated_at, session.userId, now - REPORT_PUSH_WINDOW_MS).first();
    if (!earlier) {
      const mods = await env.DB.prepare('SELECT user_id FROM board_moderators').bind().all<{ user_id: string }>();
      const push = async () => {
        for (const m of mods.results ?? []) {
          if (m.user_id === session.userId || m.user_id === target.id) continue;
          await notifyUser(env, m.user_id, {
            title: 'Quote reported',
            body: `${target.alias}: \u201C${q.text}\u201D was reported for ${reason}${autoHidden ? ' and is now hidden' : ''}${autoMuted ? '; they are muted for a week' : ''}. Open their card to review it.`,
            type: 'card_quote_report',
            data: { alias: target.alias },
          });
        }
      };
      if (ctx) ctx.waitUntil(push()); else await push();
    }
  }
  return jsonOk({ ok: true, already: !fresh, auto_hidden: autoHidden });
}

export async function handleCardQuoteModerate(request: Request, env: Env, session: SessionPayload): Promise<Response> {
  const rl = await env.RL_BOARD_WRITE.limit({ key: session.userId });
  if (!rl.success) return jsonError(429, 'RATE_LIMITED', 'Slow down a little.');
  const me = await meState(env, session.userId);
  if (!isModRole(me.role)) return jsonError(403, 'NOT_MODERATOR', 'Moderators only.');
  const body = await readJson<{ alias?: unknown; action?: unknown; mute_days?: unknown }>(request);
  const action = body && (body.action === 'remove' || body.action === 'restore') ? body.action : null;
  if (!action) return jsonError(400, 'INVALID_ACTION', 'action must be remove or restore.');
  const days = body && body.mute_days != null ? Number(body.mute_days) : 0;
  if (!Number.isInteger(days) || days < 0 || days > MUTE_MAX_DAYS) return jsonError(400, 'INVALID_DAYS', `mute_days must be 0\u2013${MUTE_MAX_DAYS}.`);
  const target = body && typeof body.alias === 'string' ? await findUserByAlias(env, body.alias.slice(0, 40)) : null;
  const q = target ? await rowOf(env, target.id) : null;
  if (!target || !q || !q.text) return jsonError(404, 'NOT_FOUND', 'No quote there.');
  const targetMod = await env.DB.prepare('SELECT role FROM board_moderators WHERE user_id = ? LIMIT 1').bind(target.id).first<{ role: string }>();
  if (targetMod && target.id !== session.userId && me.role !== 'owner') return jsonError(403, 'CANNOT_MUTE_MODERATOR', 'Only the owner can do that.');
  const now = Date.now();
  if (action === 'remove') {
    await env.DB.prepare('UPDATE card_quotes SET hidden_at = ?, hidden_by = ?, removed_norm = ? WHERE user_id = ?')
      .bind(now, session.userId, normText(q.text), target.id).run();
  } else {
    await env.DB.prepare('UPDATE card_quotes SET hidden_at = NULL, hidden_by = NULL, removed_norm = NULL, last_hidden_at = NULL WHERE user_id = ?').bind(target.id).run();
  }
  // either way its reports have been judged: a restored quote must not be hidden again by the old count (W1040)
  await env.DB.prepare('UPDATE card_quote_reports SET resolved_at = ?, resolved_by = ? WHERE target_user_id = ? AND resolved_at IS NULL')
    .bind(now, session.userId, target.id).run();
  let muted = false;
  if (action === 'remove' && days > 0 && !targetMod && target.id !== session.userId) {
    await env.DB.prepare(
      `INSERT INTO board_mutes (user_id, until, by_user_id, reason, created_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET until = MAX(board_mutes.until, excluded.until), by_user_id = excluded.by_user_id,
                                           reason = excluded.reason, created_at = excluded.created_at`,
    ).bind(target.id, now + days * 86400000, session.userId, 'card quote removed', now).run();
    muted = true;
  }
  return jsonOk({ ok: true, hidden: action === 'remove', muted });
}

export interface CardQuoteOut {
  cardQuote: string | null;
  cardQuoteHidden?: true;    // your own, or one a moderator is looking at: nobody else sees it
  cardQuoteMod?: true;       // the reader may remove / restore it
  cardQuoteReports?: number; // moderators: open reports on these words
}
/** The card's quote as this reader may see it. Never throws: a card without its quote is still a card. */
export async function readCardQuote(env: Env, readerId: string, ownerId: string | undefined): Promise<CardQuoteOut> {
  if (!ownerId) return { cardQuote: null };
  try {
    const r = await env.DB.prepare(
      `SELECT q.text AS quote_text, q.hidden_at AS quote_hidden_at,
              (SELECT role FROM board_moderators WHERE user_id = ?) AS reader_role,
              (SELECT COUNT(*) FROM card_quote_reports r WHERE r.target_user_id = q.user_id AND r.quote_at = q.updated_at AND r.resolved_at IS NULL) AS open_reports
         FROM card_quotes q WHERE q.user_id = ? LIMIT 1`,
    ).bind(readerId, ownerId).first<{ quote_text: string; quote_hidden_at: number | null; reader_role: string | null; open_reports: number }>();
    if (!r || typeof r.quote_text !== 'string' || !r.quote_text) return { cardQuote: null };
    const own = readerId === ownerId;
    const mod = r.reader_role === 'owner' || r.reader_role === 'mod';
    const hidden = r.quote_hidden_at != null;
    if (hidden && !own && !mod) return { cardQuote: null };
    const out: CardQuoteOut = { cardQuote: r.quote_text };
    if (hidden) out.cardQuoteHidden = true;
    if (mod && !own) { out.cardQuoteMod = true; out.cardQuoteReports = Number(r.open_reports) || 0; }
    return out;
  } catch {
    return { cardQuote: null };
  }
}
