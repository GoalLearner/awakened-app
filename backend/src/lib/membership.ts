/**
 * membership.ts — W1694 (owner 2026-12-29, "like osrs"): free hunters have E and D rank, up to the end of D I; members
 * have everything from C up. It replaces W1122's fixed "everyone is a member".
 *
 * It starts when MEMBERS_READY is true AND either January 1, 2027 12:00 AM PST has come or all 50 Founder spots are
 * taken (owner 2026-12-29: "I want to move it to as soon as possible"; it was January 15). Until then every hunter reads as a member. MEMBERS_READY goes true (one deploy) only once the app version that
 * sells the membership is live in the App Store, and only on the owner's word.
 */
import type { Env } from '../env';

export const MEMBERS_READY = true;   // owner 2026-12-30: "I want to start the membership for that build" (842); 4.0.14, which sells it, went live that day
export const MEMBERS_START_MS = Date.UTC(2027, 0, 1, 8, 0, 0);   // midnight in Los Angeles (PST, UTC-8)
export const FOUNDER_SPOTS = 50;
export const GIFT_SEQ_FROM = 1001;   // Founder numbers from here up are the owner's gifts: they never count toward the 50

const FREE_RANKS = new Set(['E', 'D']);
/** Is a boss of this rank for members only (once membership has started)? */
export function isMemberRank(rank: string | null | undefined): boolean { return !!rank && !FREE_RANKS.has(rank); }

export async function membershipLive(env: Env, nowMs: number = Date.now(), ready: boolean = MEMBERS_READY): Promise<boolean> {
  if (!ready) return false;
  if (nowMs >= MEMBERS_START_MS) return true;
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM founder_marks WHERE seq < ?').bind(GIFT_SEQ_FROM).first<{ n: number }>();
  return Number(row?.n ?? 0) >= FOUNDER_SPOTS;
}

/** Every hunter with a membership: Founders, and paid up (or given one) past now. */
export async function memberIds(env: Env, nowMs: number = Date.now()): Promise<Set<string>> {
  const [f, p] = await Promise.all([
    env.DB.prepare('SELECT user_id FROM founder_marks').all<{ user_id: string }>(),
    env.DB.prepare('SELECT user_id FROM premium_subscriptions WHERE expires_at_ms > ?').bind(nowMs).all<{ user_id: string }>(),
  ]);
  return new Set([...(f.results ?? []), ...(p.results ?? [])].map((r) => r.user_id));
}
