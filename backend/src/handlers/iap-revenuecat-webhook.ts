/**
 * iap-revenuecat-webhook.ts — RevenueCat → backend purchase webhook.
 *
 * PUBLIC route (RevenueCat's servers call it, not the app), authenticated by a
 * shared secret: RevenueCat sends the exact `Authorization` header value you
 * configure in its dashboard, and we compare it to env.REVENUECAT_WEBHOOK_AUTH.
 * FAIL CLOSED — a missing/mismatched secret → 401, and an UNSET env secret
 * rejects everything (so a misconfigured deploy can't silently grant skins).
 *
 * On a purchase event for a known skin product we grant the entitlement
 * (INSERT OR IGNORE, keyed by the (user_id, skin_id) PK), where user_id is the
 * RevenueCat `app_user_id` — which the client sets to the backend userId when
 * it configures RevenueCat at sign-in. The grant is idempotent, so webhook
 * redelivery and restore-purchases replays are safe no-ops. Unknown products /
 * non-purchase events return 200 (acknowledged, no-op) so RevenueCat doesn't
 * retry forever.
 *
 * COSMETIC ONLY — these entitlements never affect stats, the Ascent, or rank.
 */
import type { Env } from '../env';
import { jsonOk, jsonError } from '../lib/responses';
import { KEEP_GIFT, KEEP_LIFETIME, LIFETIME_PRODUCT_ID, entitlementForProduct, isLifetimeProduct, isPremiumProduct, lifetimeUntil } from '../lib/skin-products';
import { timingSafeEqual } from '../lib/timing-safe';

// Non-consumable skins arrive as one of these RevenueCat event types.
const GRANT_EVENT_TYPES = new Set(['INITIAL_PURCHASE', 'NON_RENEWING_PURCHASE']);

// W650/W652 — subscription lifecycle events that carry a paid-through horizon
// (expiration_at_ms). The premium entitlement is DERIVED (expires_at_ms > now).
// Writes are last-writer-wins by the event's own timestamp (last_event_ms), so
// the horizon can both GROW (purchase/renewal) and SHRINK (refund) safely:
//  - horizon events (below): adopt expiration_at_ms
//  - EXPIRATION: adopt expiration_at_ms — for an Apple REFUND RevenueCat moves
//    it to the refund time, which is what claws the membership back (W652;
//    under the old MAX-only semantics a refunded yearly kept ~12 months)
//  - CANCELLATION with cancel_reason CUSTOMER_SUPPORT (the refund signal):
//    adopt too, belt-and-suspenders with the EXPIRATION that follows
//  - voluntary CANCELLATION (auto-renew off): NO write — paid time keeps
//    running, per App Store rules
//  - BILLING_ISSUE: adopt grace_period_expiration_at_ms when present, so a
//    grace-period member keeps access until Apple resolves or the grace ends
const PREMIUM_HORIZON_EVENTS = new Set([
  'INITIAL_PURCHASE',
  'RENEWAL',
  'UNCANCELLATION',
  'PRODUCT_CHANGE',
  'SUBSCRIPTION_EXTENDED',   // W1706 — Apple gave more days
  'REFUND_REVERSED',         // W1706 — Apple took its refund back
]);

/** Resolve the horizon a premium event carries, or null if it carries none
 *  (a non-premium product, a voluntary cancel, or a malformed payload). */
function premiumEventHorizon(type: string, ev: Record<string, unknown>): number | null {
  const expMs = Number(ev.expiration_at_ms) || 0;
  if (PREMIUM_HORIZON_EVENTS.has(type)) return expMs > 0 ? expMs : null;
  if (type === 'EXPIRATION') return expMs > 0 ? expMs : null;
  if (type === 'CANCELLATION' && String(ev.cancel_reason ?? '') === 'CUSTOMER_SUPPORT') {
    return expMs > 0 ? expMs : null;   // refund — RC has moved expiration to the refund time
  }
  if (type === 'BILLING_ISSUE') {
    const grace = Number(ev.grace_period_expiration_at_ms) || 0;
    return grace > 0 ? grace : null;   // keep the member through Apple's billing grace
  }
  return null;
}

export async function handleRevenueCatWebhook(request: Request, env: Env): Promise<Response> {
  // ── shared-secret auth (fail closed) ──
  const expected = env.REVENUECAT_WEBHOOK_AUTH;
  const provided = request.headers.get('Authorization');
  // W585 — constant-time compare (see lib/timing-safe). Fail closed on a
  // missing/unset secret before comparing.
  if (!expected || !provided || !timingSafeEqual(provided, expected)) {
    return jsonError(401, 'WEBHOOK_AUTH_FAILED', 'Invalid or missing webhook authorization.');
  }

  let body: { event?: Record<string, unknown> } | null = null;
  try {
    body = (await request.json()) as { event?: Record<string, unknown> };
  } catch (_) {
    return jsonError(400, 'BAD_JSON', 'Webhook body was not valid JSON.');
  }
  const ev = body && body.event;
  if (!ev || typeof ev !== 'object') {
    return jsonError(400, 'NO_EVENT', 'Webhook body had no event object.');
  }

  const type = String(ev.type ?? '');
  const appUserId = ev.app_user_id ? String(ev.app_user_id) : '';
  const productId = ev.product_id ? String(ev.product_id) : '';
  const txnId = ev.transaction_id
    ? String(ev.transaction_id)
    : ev.original_transaction_id
      ? String(ev.original_transaction_id)
      : null;

  // W650/W652 — auto-renewable premium membership rides its OWN table with a
  // paid-through horizon, never the permanent skin path. Writes are ordered by
  // the event's own timestamp: a redelivered/stale event can never overwrite a
  // newer truth, while a refund's EXPIRATION legitimately pulls the horizon in.
  const premiumHorizon = isPremiumProduct(productId) && !!appUserId
    ? premiumEventHorizon(type, ev)
    : null;
  const isPremiumUpsert = premiumHorizon != null;
  const eventMs = Number(ev.event_timestamp_ms) || Date.now();

  // W1705 — the Lifetime membership: a purchase opens it for good, a refund ends it.
  if (isLifetimeProduct(productId) && appUserId) {
    const bought = GRANT_EVENT_TYPES.has(type) || type === 'REFUND_REVERSED';
    const refunded = (type === 'CANCELLATION' && String(ev.cancel_reason ?? '') === 'CUSTOMER_SUPPORT') || type === 'REFUND';
    console.log('[iap-webhook]', JSON.stringify({ type, product: productId, user: appUserId.slice(0, 8), reason: bought ? 'lifetime' : refunded ? 'lifetime_refunded' : 'ignored_event' }));
    if (!bought && !refunded) return jsonOk({ ok: true, granted: null, reason: 'ignored' });
    try {
      if (bought) {
        const sandbox = String(ev.environment ?? '').toUpperCase() === 'SANDBOX';   // W1706
        const until = lifetimeUntil(sandbox, Number(ev.purchased_at_ms) || eventMs);
        // Any plan row gives way to it; a Lifetime row only to a newer event (an old purchase told again after a refund does not count).
        await env.DB.prepare(
          `INSERT INTO premium_subscriptions (user_id, product_id, expires_at_ms, last_event_ms, updated_at)
           VALUES (?, ?, ?, ?, datetime('now'))
           ON CONFLICT(user_id) DO UPDATE SET
             product_id    = excluded.product_id,
             expires_at_ms = excluded.expires_at_ms,
             last_event_ms = excluded.last_event_ms,
             updated_at    = excluded.updated_at
           WHERE (premium_subscriptions.product_id <> excluded.product_id
              OR excluded.last_event_ms > premium_subscriptions.last_event_ms)
             AND (? = 0 OR excluded.expires_at_ms > premium_subscriptions.expires_at_ms)
             AND ${KEEP_GIFT}`,   // a test purchase never cuts a paid plan short
        ).bind(appUserId, productId, until, eventMs, sandbox ? 1 : 0).run();
      } else {
        await env.DB.prepare(
          `UPDATE premium_subscriptions SET expires_at_ms = ?, last_event_ms = ?, updated_at = datetime('now')
            WHERE user_id = ? AND product_id = ? AND last_event_ms <= ?`,
        ).bind(eventMs, eventMs, appUserId, productId, eventMs).run();
      }
    } catch (e) {
      console.error('[iap-webhook] lifetime write failed', JSON.stringify({ error: e instanceof Error ? e.message : String(e) }));
      throw e;   // RevenueCat tries again
    }
    return jsonOk({ ok: true, premium: bought, lifetime: bought });
  }

  // W636 — decide grant eligibility UP FRONT so a single structured log line can
  // cover EVERY webhook, including the ignored/test events that were silent during
  // the auth-mismatch hunt. isGrantEvent = a purchase event carrying the ids we need.
  // W650 — premium product ids are EXCLUDED from the skin path even on
  // INITIAL_PURCHASE (entitlementForProduct doesn't know them anyway).
  const isGrantEvent = GRANT_EVENT_TYPES.has(type) && !!appUserId && !!productId && !isPremiumProduct(productId);
  // Resolve a purchase event's product id to a skin catalog id (or null).
  const grantId = isGrantEvent ? entitlementForProduct(productId) : null;

  // W636 — ONE structured line per webhook, visible in `wrangler tail`. No PII:
  // app_user_id is truncated to an 8-char prefix. reason:
  //   'granted'          — known product on a purchase event → entitlement written
  //   'premium_extended' — subscription horizon event → premium_subscriptions upsert
  //   'unknown_product'  — purchase event, but the product id maps to nothing
  //   'ignored_event'    — non-purchase event (e.g. TEST/CANCELLATION/EXPIRATION),
  //                        or a purchase event missing app_user_id / product_id
  const reason = isPremiumUpsert
    ? 'premium_horizon'
    : grantId ? 'granted' : isGrantEvent ? 'unknown_product' : 'ignored_event';
  console.log('[iap-webhook]', JSON.stringify({
    type,
    product: productId || null,
    granted: grantId,
    premiumUntil: isPremiumUpsert ? premiumHorizon : null,
    user: appUserId ? appUserId.slice(0, 8) : null,
    reason,
  }));

  if (isPremiumUpsert) {
    try {
      // W652 — last-writer-wins by event time. The DO UPDATE ... WHERE guard
      // rejects stale/redelivered events (their event_timestamp_ms is older
      // than the write that already landed), while a NEWER event may move the
      // horizon in EITHER direction — forward on renewal, backward on refund.
      await env.DB.prepare(
        `INSERT INTO premium_subscriptions (user_id, product_id, expires_at_ms, last_event_ms, updated_at)
         VALUES (?, ?, ?, ?, datetime('now'))
         ON CONFLICT(user_id) DO UPDATE SET
           product_id    = excluded.product_id,
           expires_at_ms = excluded.expires_at_ms,
           last_event_ms = excluded.last_event_ms,
           updated_at    = excluded.updated_at
         WHERE excluded.last_event_ms > premium_subscriptions.last_event_ms
           AND ${KEEP_LIFETIME} AND ${KEEP_GIFT}
           AND ((premium_subscriptions.product_id = excluded.product_id AND ? = 0) OR excluded.expires_at_ms > premium_subscriptions.expires_at_ms)`,
        // W1706 — moving from monthly to yearly: the old plan's end (or the change itself, which names the OLD plan) arrives
        // around the new plan's start, in any order. Only the plan that is stored may shorten itself.
      )
        .bind(appUserId, productId, premiumHorizon, eventMs, type === 'PRODUCT_CHANGE' ? 1 : 0)
        .run();
    } catch (e) {
      // Same contract as the skin path: surface + rethrow so RevenueCat retries.
      console.error('[iap-webhook] premium upsert failed', JSON.stringify({
        product: productId,
        error: e instanceof Error ? e.message : String(e),
      }));
      throw e;
    }
    return jsonOk({ ok: true, premium: true, expires_at_ms: premiumHorizon });
  }

  // W1075 SECURITY — a TRANSFER: RevenueCat moved the Apple subscription to another app user
  // (a restore on a second account). The old account's membership used to run on here until
  // its paid-through date, so one subscription could cover several accounts. End it now; the
  // new account's reconcile/webhook grants its own row.
  if (type === 'TRANSFER' && Array.isArray(ev.transferred_from)) {
    let ended = 0;
    for (const from of ev.transferred_from.slice(0, 20)) {
      const uid = typeof from === 'string' ? from : '';
      if (!uid) continue;
      try {
        const r = await env.DB.prepare(
          `UPDATE premium_subscriptions SET expires_at_ms = ?, last_event_ms = ?, updated_at = datetime('now'),
                  product_id = CASE WHEN product_id = '${LIFETIME_PRODUCT_ID}' THEN 'transferred' ELSE product_id END
            WHERE user_id = ? AND expires_at_ms > ? AND last_event_ms < ? AND ${KEEP_GIFT}`,
        ).bind(eventMs, eventMs, uid, eventMs, eventMs).run();
        ended += Number(r.meta?.changes ?? 0);
      } catch (e) {
        console.error('[iap-webhook] transfer revoke failed', JSON.stringify({ error: e instanceof Error ? e.message : String(e) }));
        throw e;
      }
    }
    return jsonOk({ ok: true, transferred: true, ended });
  }

  // Only purchase events grant; everything else is acknowledged and ignored so
  // RevenueCat stops retrying (responses are byte-identical to pre-W636).
  if (!isGrantEvent) return jsonOk({ ok: true, granted: null, reason: 'ignored' });
  if (!grantId) return jsonOk({ ok: true, granted: null, reason: 'unknown_product' });

  try {
    await env.DB.prepare(
      `INSERT OR IGNORE INTO skin_entitlements
         (user_id, skin_id, product_id, store, store_txn_id, source)
       VALUES (?, ?, ?, 'app_store', ?, 'revenuecat_webhook')`,
    )
      .bind(appUserId, grantId, productId, txnId)
      .run();
  } catch (e) {
    // W636 — surface a grant-write failure (was silent). Rethrow so the handler
    // 500s and RevenueCat RETRIES the delivery, rather than dropping the grant.
    console.error('[iap-webhook] grant insert failed', JSON.stringify({
      product: productId,
      granted: grantId,
      error: e instanceof Error ? e.message : String(e),
    }));
    throw e;
  }

  return jsonOk({ ok: true, granted: grantId });
}
