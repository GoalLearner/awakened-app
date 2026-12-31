/**
 * iap-entitlements.ts — GET /v1/users/me/entitlements (auth required).
 *
 * Returns the caller's owned cosmetic skin ids + membership status. The client
 * treats THIS as the source of truth; its localStorage copy is a display-only
 * cache (same contract as user_accolades).
 *
 * W655 — the paid "Founder" one-time pack was removed; the Awakened Premium
 * subscription is the paid tier. `premium` is DERIVED at read time as
 * (premium_subscriptions.expires_at_ms > now): a lapsed subscription revokes itself.
 *
 * W698 — `member` = premium OR Founder. The Founder mark (founder-mark.ts) is now an
 * EARNED lifetime membership (the first 50 hunters to reach 50 boss kills over 7 active days), so it is
 * the non-subscription membership source W655 anticipated. member is the one flag
 * every perk (co-op fees/cap, Ascent lives, the members raid) gates on.
 * W1694 — until membership starts (lib/membership.ts), every hunter reads as a member. `live` says whether it has, and
 * `expires_at` (ms) until when it is paid: the phone locks C+ by itself on that date even when it is offline.
 */
import type { Env } from '../env';
import type { SessionPayload } from '../session-jwt';
import { jsonOk } from '../lib/responses';
import { getFounderSeq } from '../lib/founder-mark';
import { membershipLive } from '../lib/membership';
import { LIFETIME_UNTIL_MS, isLifetimeProduct, planOf, type MemberPlan } from '../lib/skin-products';

/**
 * Read a user's owned entitlements from D1. Shared by GET /entitlements and the
 * W637 reconcile endpoint so both return the identical { skins, premium, member }
 * shape.
 */
export async function readEntitlements(
  env: Env,
  userId: string,
): Promise<{ skins: string[]; premium: boolean; member: boolean; founder_seq: number | null; live: boolean; expires_at: number | null; lifetime: boolean; plan: MemberPlan | null }> {
  const rows = await env.DB.prepare(
    `SELECT skin_id FROM skin_entitlements WHERE user_id = ? ORDER BY acquired_at ASC`,
  )
    .bind(userId)
    .all<{ skin_id: string }>();

  const skins = (rows.results ?? []).map((r) => r.skin_id);

  // W650/W655 — active premium subscription (paid-through horizon in the future).
  let premium = false;
  let expires_at: number | null = null;
  let plan: MemberPlan | null = null;   // W1706
  try {
    const sub = await env.DB.prepare(
      'SELECT product_id, expires_at_ms FROM premium_subscriptions WHERE user_id = ? LIMIT 1',
    )
      .bind(userId)
      .first<{ product_id: string; expires_at_ms: number }>();
    premium = !!sub && Number(sub.expires_at_ms) > Date.now();
    if (premium) plan = planOf(sub?.product_id);
    if (premium && !isLifetimeProduct(String(sub?.product_id)) && Number(sub?.expires_at_ms) < LIFETIME_UNTIL_MS) expires_at = Number(sub?.expires_at_ms);   // W1705 — null = for life
  } catch (e) {
    // W652 — swallow ONLY the missing-table case (migration 0030 not applied
    // yet on this environment). Any OTHER D1 error must propagate as a 500:
    // a swallowed transient error would return premium=false on a clean 200,
    // wrongly capping a paying subscriber AND poisoning the client's member
    // cache for the whole session (a 500 leaves the client's cache untouched).
    const msg = String((e && (e as Error).message) || e);
    if (!/no such table/i.test(msg)) throw e;
  }

  // W656 — the caller's Founder marker number (null = none). W698 — a Founder mark is
  // now an EARNED lifetime membership, so it counts toward `member`.
  const founder_seq = await getFounderSeq(env, userId);

  const live = await membershipLive(env);
  return { skins, premium, member: !live || premium || founder_seq != null, founder_seq, live, expires_at, lifetime: true, plan };   // W1705 — lifetime: this server knows the Lifetime product, so the app may sell it
}

export async function handleEntitlementsGet(
  _request: Request,
  env: Env,
  session: SessionPayload,
): Promise<Response> {
  return jsonOk(await readEntitlements(env, session.userId));
}
