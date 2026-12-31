/**
 * skin-products.ts — App Store product identifier → in-app skin catalog id.
 *
 * Single source of truth for the product↔skin mapping on the server. Keep in
 * sync with:
 *   - PREMIUM_SKINS in app.js (the client catalog + its `productId` field)
 *   - the In-App Purchase products in App Store Connect
 *   - the products/offerings configured in RevenueCat
 *
 * Convention: com.goallearner.awakened.skin.<slug>. All NON-CONSUMABLE
 * (own forever). Cosmetic only — never gates power.
 *
 * W624 — Stardust is the ONE exception to the <slug> convention: App Store
 * Connect permanently reserved 'com.goallearner.awakened.skin.stardust' from an
 * earlier draft (Apple never releases a used product id), so the real product
 * carries a '.sovereign' suffix. Both ids map to the same skin (the old one is a
 * harmless dead alias — no product will ever transact it). The client mirrors
 * this via _SKIN_PRODUCT_ID_OVERRIDES so its purchase call uses the real id.
 */
export const PRODUCT_TO_SKIN: Readonly<Record<string, string>> = {
  'com.goallearner.awakened.skin.stardust.sovereign': 'avatar-skin-stardust.png',   // W624 — real ASC id
  'com.goallearner.awakened.skin.stardust':      'avatar-skin-stardust.png',         // reserved/dead alias
  'com.goallearner.awakened.skin.dawnbringer':   'avatar-skin-dawnbringer.png',
  'com.goallearner.awakened.skin.nullprotocol':  'avatar-skin-nullprotocol.png',
  'com.goallearner.awakened.skin.nullprotocol2': 'avatar-skin-nullprotocol-2.png',
  'com.goallearner.awakened.skin.emberforged':   'avatar-skin-emberforged.png',
  'com.goallearner.awakened.skin.voidtouched':   'avatar-skin-voidtouched.png',
  'com.goallearner.awakened.skin.frostweaver':   'avatar-skin-frostweaver.png',
  'com.goallearner.awakened.skin.tempest':       'avatar-skin-tempest.png',
  'com.goallearner.awakened.skin.verdant':       'avatar-skin-verdant.png',
  'com.goallearner.awakened.skin.bloodmoon':     'avatar-skin-bloodmoon.png',
};

// W1055 — three of the female line are FREE starter looks (owner 2026-10-14: "make 3 of the
// females starters free - we need female avatars"). They keep their avatar-skin-* file names, so
// the art and any saved avatar_id stay valid, but no entitlement is needed to show them anywhere.
// Nobody had bought any of the four (skin_entitlements, that day). Their store products stay in
// PRODUCT_TO_SKIN above so a past receipt still resolves; the client no longer sells them.
export const FREE_STARTER_SKINS: ReadonlySet<string> = new Set([
  'avatar-skin-bloodmoon.png',
  'avatar-skin-tempest.png',
  'avatar-skin-frostweaver.png',
]);
/** A paid skin: shown on a public card or as a PvP combatant only when owned. */
export function skinNeedsEntitlement(file: string): boolean {
  const f = String(file || '').toLowerCase();
  return /^avatar-skin-/.test(f) && !FREE_STARTER_SKINS.has(f);
}

/** Resolve a store product id to its skin catalog id, or null if unknown. */
export function skinForProduct(productId: string): string | null {
  // W1075 — own keys only ("constructor" is an inherited key of every plain object).
  return Object.prototype.hasOwnProperty.call(PRODUCT_TO_SKIN, productId) ? PRODUCT_TO_SKIN[productId] : null;
}

// ── W650 — "Awakened Premium" auto-renewable membership ─────────────────────
// The membership: no co-op entrance fees, unlimited concurrent hunts, unlimited
// Ascent attempts. W655 — the subscription is now the ONLY paid tier (the paid
// "Founder's Lifetime" one-time pack was removed; it cannibalized the sub and
// created a permanent liability). AUTO-RENEWABLE — they expire, so they ride the
// premium_subscriptions table (expiry-derived), NEVER skin_entitlements.
export const PREMIUM_PRODUCT_IDS: ReadonlySet<string> = new Set([
  'com.goallearner.awakened.premium.monthly',   // W1694 — $3.99/mo
  'com.goallearner.awakened.premium.yearly',    // $24.99/yr
  'com.goallearner.awakened.membership.monthly',   // W1676's own pair, never made in App Store Connect
  'com.goallearner.awakened.membership.yearly',
]);
export function isPremiumProduct(productId: string): boolean {
  return PREMIUM_PRODUCT_IDS.has(productId);
}

// W1705 (owner 2026-12-31) — the membership bought once, for good ($79.99, a non-consumable). It sits in the same
// premium_subscriptions row with a paid-through date that never comes. Three rules keep it honest:
//  - a renewal or an end of an older monthly/yearly plan never replaces a Lifetime that still runs (KEEP_LIFETIME);
//  - a refund ends it, and reconcile never brings the refunded purchase back (it is ordered by the purchase's own date);
//  - a move to another account ends it on the old one ('transferred'), so a move back can bring it back.
export const LIFETIME_PRODUCT_ID = 'com.goallearner.awakened.premium.lifetime';
export const LIFETIME_UNTIL_MS = Date.UTC(2100, 0, 1);
export function isLifetimeProduct(productId: string): boolean {
  return productId === LIFETIME_PRODUCT_ID;
}
export const KEEP_LIFETIME =
  `NOT (premium_subscriptions.product_id = '${LIFETIME_PRODUCT_ID}' AND premium_subscriptions.expires_at_ms >= ${LIFETIME_UNTIL_MS})`;

/**
 * Resolve a store product id to the skin catalog id to persist, or null if
 * unknown. Used by the webhook + reconcile skin-grant path. (Premium products
 * are handled separately via the premium_subscriptions horizon, not here.)
 */
export function entitlementForProduct(productId: string): string | null {
  return skinForProduct(productId);
}

// W1706 SECURITY — Apple's test store ("sandbox": TestFlight and App Review) charges nothing. A test month or year ends by
// itself within the hour, but a test Lifetime would have been a real one for good. It lasts 30 days: enough to try or review it.
export const SANDBOX_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;
/** Until when a Lifetime bought at `boughtMs` runs. */
export function lifetimeUntil(sandbox: boolean, boughtMs: number): number {
  return sandbox ? boughtMs + SANDBOX_LIFETIME_MS : LIFETIME_UNTIL_MS;
}

// W1706 — the hunters given Premium for life before there was anything to buy. No purchase, refund or move ever touches that row:
// one who bought a monthly plan and let it end would have lost the gift with it.
export const KEEP_GIFT = "premium_subscriptions.product_id <> 'grandfather_founder'";
export type MemberPlan = 'monthly' | 'yearly' | 'lifetime';
/** Which plan a stored product is, for the app's Membership page; null for a gift. */
export function planOf(productId: string | null | undefined): MemberPlan | null {
  const id = String(productId ?? '');
  return isLifetimeProduct(id) ? 'lifetime' : !isPremiumProduct(id) ? null : id.endsWith('.yearly') ? 'yearly' : 'monthly';
}
