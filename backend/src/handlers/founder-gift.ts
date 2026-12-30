/**
 * founder-gift.ts — W1694: the owner makes a friend a Founder for life, or takes that gift back.
 *   POST /v1/founders/gift { alias }          -> { ok, alias, founder_seq }
 *   POST /v1/founders/gift/remove { alias }   -> { ok, alias, removed }
 * The owner row of board_moderators is the only key: a moderator, any other hunter or a changed app gets 403.
 * There is no code to type, on purpose: Apple refuses apps that unlock paid things with their own codes (guideline 3.1.1).
 */
import type { Env } from '../env';
import type { SessionPayload } from '../session-jwt';
import { jsonError, jsonOk } from '../lib/responses';
import { giftFounderMark, removeGiftedMark } from '../lib/founder-mark';

export async function handleFounderGift(request: Request, env: Env, session: SessionPayload, remove: boolean): Promise<Response> {
  const rl = await env.RL_BOARD_WRITE.limit({ key: session.userId });
  if (!rl.success) return jsonError(429, 'RATE_LIMITED', 'Slow down.');
  const me = await env.DB.prepare("SELECT 1 AS ok FROM board_moderators WHERE user_id = ? AND role = 'owner' LIMIT 1").bind(session.userId).first();
  if (!me) return jsonError(403, 'NOT_OWNER', 'Not available.');
  let alias = '';
  try { const b = (await request.json()) as { alias?: unknown }; if (b && typeof b.alias === 'string') alias = b.alias.toLowerCase().replace(/\s+/g, ''); } catch { /* no body */ }
  if (!alias) return jsonError(400, 'MISSING_ALIAS', 'alias required.');
  const users = (await env.DB.prepare("SELECT id, alias FROM users WHERE LOWER(REPLACE(alias, ' ', '')) = ? LIMIT 2").bind(alias).all<{ id: string; alias: string }>()).results ?? [];
  if (!users.length) return jsonError(404, 'NOT_FOUND', 'No hunter by that name.');
  if (users.length > 1) return jsonError(409, 'TWO_HUNTERS', 'Two hunters share that name.');   // never guess who gets a lifetime
  const user = users[0];
  if (remove) return jsonOk({ ok: true, alias: user.alias, removed: await removeGiftedMark(env, user.id) });
  return jsonOk({ ok: true, alias: user.alias, founder_seq: await giftFounderMark(env, user.id) });
}
