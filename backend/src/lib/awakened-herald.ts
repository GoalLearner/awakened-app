/**
 * awakened-herald.ts — W1459: the whole server hears when a hunter clears floor 100.
 *
 * Owner 2026-12-06 (Galilea's finish showed only as "earned the title Grandmaster" in one friend list):
 * "The entire server needs to know when a user defeats floor 100. Galilea became the third awakened and the
 * community server needs to know". When the Hall of the Awakened assigns a NEW ordinal (hall-of-awakened.ts),
 * the server:
 *   - posts "became the Third Awakened" to the feed. The client_event_id is official:..., so every hunter's
 *     feed shows it, the way the record books do (W1199/W1231), and the likes already work;
 *   - queues one push per other hunter with a device token in push_outbox (W1101). The 2-minute sweep sends
 *     them. Hunters on either side of a board block are skipped, as on the feed.
 * Both are pinned: the post by UNIQUE(user_id, client_event_id), the pushes by announcing only when the
 * Hall insert made a row (a re-submit never re-announces). Test accounts (sim_test_) announce nothing.
 */
import type { Env } from '../env';

export const HERALD_POST_ID = 'official:awakened';
export const HERALD_TYPE = 'awakened_summit';

const WORDS = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth',
  'Eleventh', 'Twelfth', 'Thirteenth', 'Fourteenth', 'Fifteenth', 'Sixteenth', 'Seventeenth', 'Eighteenth',
  'Nineteenth', 'Twentieth'];

/** 3 → "Third"; past twenty, "21st". */
export function awakenedWord(n: number): string {
  if (n >= 1 && n < WORDS.length) return WORDS[n];
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export function heraldLabel(n: number): string {
  return 'became the ' + awakenedWord(n) + ' Awakened';
}

export function heraldPush(alias: string, n: number): { title: string; body: string } {
  const who = alias || 'A hunter';
  const tail = n === 1 ? 'No hunter had ever done it.' : 'Only ' + n + ' hunters ever have.';
  return { title: 'The ' + awakenedWord(n) + ' Awakened', body: who + ' cleared floor 100 of the Ascent. ' + tail };
}

/** Announce a fresh Hall ordinal. Never throws. Returns how many pushes were queued (-1 = nothing announced). */
export async function announceAwakened(env: Env, userId: string, ordinal: number, nowMs: number = Date.now()): Promise<number> {
  try {
    const u = await env.DB.prepare('SELECT alias, apple_sub FROM users WHERE id = ?')
      .bind(userId).first<{ alias: string | null; apple_sub: string | null }>();
    if (!u || String(u.apple_sub || '').indexOf('sim_test_') === 0) return -1;
    const ins = await env.DB.prepare(
      `INSERT INTO public_achievement_events (
          id, user_id, event_type, event_key, event_label, event_value, rarity,
          client_event_id, client_created_at, server_created_at, metadata_json
        ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, NULL)
        ON CONFLICT(user_id, client_event_id) DO NOTHING`,
    ).bind(crypto.randomUUID(), userId, HERALD_TYPE, 'awakened:' + ordinal, heraldLabel(ordinal), ordinal,
      HERALD_POST_ID, new Date(nowMs).toISOString(), nowMs).run();
    if (!(Number(ins?.meta?.changes ?? 0) > 0)) return -1;   // already announced
    const p = heraldPush(String(u.alias || ''), ordinal);
    const q = await env.DB.prepare(
      `INSERT INTO push_outbox (user_id, title, body, type)
       SELECT DISTINCT d.user_id, ?2, ?3, ?4 FROM device_tokens d
        WHERE d.user_id <> ?1
          AND d.user_id NOT IN (SELECT blocked_id FROM board_blocks WHERE blocker_id = ?1)
          AND d.user_id NOT IN (SELECT blocker_id FROM board_blocks WHERE blocked_id = ?1)`,
    ).bind(userId, p.title, p.body, HERALD_TYPE).run();
    return Number(q?.meta?.changes ?? 0);
  } catch (err) {
    console.error('[awakened-herald] failed', err);
    return -1;
  }
}
