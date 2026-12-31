/**
 * lifetime-membership.test.ts — W1705: the membership bought once, on REAL SQL (migration 0030). A purchase opens it for good;
 * an older plan's renewal or end never takes it away; a refund ends it for good; a move to another account and back works.
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Database from 'better-sqlite3';
import { handleRevenueCatWebhook } from './iap-revenuecat-webhook';
import { handleEntitlementsReconcile } from './iap-reconcile';
import { readEntitlements } from './iap-entitlements';
import type { Env } from '../env';
import type { SessionPayload } from '../session-jwt';
vi.mock('../lib/membership', async (orig) => ({ ...(await orig<typeof import('../lib/membership')>()), membershipLive: async () => true }));

const LIFE = 'com.goallearner.awakened.premium.lifetime', MONTH = 'com.goallearner.awakened.premium.monthly', DAY = 86_400_000;
let db: Database.Database, E: Env, now: number;
const env = () => ({
  REVENUECAT_WEBHOOK_AUTH: 's', RL_IAP_RECONCILE: { limit: async () => ({ success: true }) },
  DB: { prepare: (sql: string) => ({ bind: (...a: unknown[]) => ({
    first: async () => (db.prepare(sql).get(...(a as never[])) as unknown) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...(a as never[])) }),
    run: async () => ({ meta: { changes: db.prepare(sql).run(...(a as never[])).changes } }),
  }) }) },
}) as unknown as Env;
const hook = async (type: string, product_id: string, at: number, over: Record<string, unknown> = {}) => {
  const r = await handleRevenueCatWebhook(new Request('https://t/x', { method: 'POST', headers: { Authorization: 's' },
    body: JSON.stringify({ event: { type, app_user_id: 'u1', product_id, event_timestamp_ms: at, transaction_id: 't1', ...over } }) }), E);
  expect(r.status).toBe(200);
};
const reconcile = async (user: string, nonSubs: unknown, subs: unknown = {}) => {
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ subscriber: { non_subscriptions: nonSubs, subscriptions: subs } })));
  return (await (await handleEntitlementsReconcile(new Request('https://t/r', { method: 'POST' }), E, { userId: user } as unknown as SessionPayload)).json()) as any;
};
const me = (u = 'u1') => readEntitlements(E, u);
const iso = (ms: number) => new Date(ms).toISOString();

beforeEach(() => {
  now = Date.now();
  db = new Database(':memory:');
  db.exec(readFileSync(new URL('../../migrations/0030_premium_subscriptions.sql', import.meta.url), 'utf8'));
  db.exec('CREATE TABLE skin_entitlements (user_id TEXT, skin_id TEXT, product_id TEXT, store TEXT, store_txn_id TEXT, source TEXT, acquired_at TEXT, UNIQUE(user_id, skin_id)); CREATE TABLE founder_marks (user_id TEXT, seq INTEGER)');
  E = env();
});
afterEach(() => { vi.unstubAllGlobals(); db.close(); });

describe('the Lifetime membership', () => {
  it('a purchase makes a member for life: no end date, no skin written, and the app may sell it', async () => {
    expect(await me()).toMatchObject({ premium: false, lifetime: true });
    await hook('NON_RENEWING_PURCHASE', LIFE, now);
    expect(await me()).toMatchObject({ premium: true, member: true, expires_at: null, skins: [] });
  });
  it('a monthly plan still shows its end date', async () => {
    await hook('INITIAL_PURCHASE', MONTH, now, { expiration_at_ms: now + 30 * DAY });
    expect(await me()).toMatchObject({ premium: true, expires_at: now + 30 * DAY });
  });
  it('a monthly member buys it: the old plan renewing, ending or being refunded later takes nothing away', async () => {
    await hook('INITIAL_PURCHASE', MONTH, now - 5 * DAY, { expiration_at_ms: now + 25 * DAY });
    await hook('NON_RENEWING_PURCHASE', LIFE, now);
    await hook('RENEWAL', MONTH, now + DAY, { expiration_at_ms: now + 55 * DAY });
    await hook('EXPIRATION', MONTH, now + 2 * DAY, { expiration_at_ms: now - DAY });
    await hook('CANCELLATION', MONTH, now + 3 * DAY, { cancel_reason: 'CUSTOMER_SUPPORT', expiration_at_ms: now - DAY });
    expect(await me()).toMatchObject({ premium: true, expires_at: null });
    const r = await reconcile('u1', { [LIFE]: [{ purchase_date: iso(now) }] }, { [MONTH]: { expires_date: iso(now - DAY) } });
    expect(r).toMatchObject({ premium: true, expires_at: null });
  });
  it('a plan written after the purchase but before its webhook does not keep Lifetime out', async () => {
    await hook('RENEWAL', MONTH, now + 1000, { expiration_at_ms: now + 30 * DAY });
    await hook('NON_RENEWING_PURCHASE', LIFE, now);
    expect((await me()).expires_at).toBe(null);
  });
  it('a refund ends it; neither a late copy of the purchase nor reconcile brings it back; buying again does', async () => {
    await hook('NON_RENEWING_PURCHASE', LIFE, now - 3 * DAY);
    await hook('CANCELLATION', LIFE, now - DAY, { cancel_reason: 'CUSTOMER_SUPPORT' });
    expect((await me()).premium).toBe(false);
    await hook('NON_RENEWING_PURCHASE', LIFE, now - 3 * DAY);
    expect(await reconcile('u1', { [LIFE]: [{ purchase_date: iso(now - 3 * DAY) }] })).toMatchObject({ premium: false });
    await hook('INITIAL_PURCHASE', MONTH, now - DAY + 1000, { expiration_at_ms: now + 30 * DAY });
    expect(await me()).toMatchObject({ premium: true, expires_at: now + 30 * DAY });
    await hook('NON_RENEWING_PURCHASE', LIFE, now);
    expect((await me()).expires_at).toBe(null);
  });
  it('a lost webhook: reconcile finds the purchase; a refunded one it does not take', async () => {
    expect(await reconcile('u1', { [LIFE]: [{ purchase_date: iso(now - DAY), refunded_at: iso(now) }] })).toMatchObject({ premium: false });
    expect(await reconcile('u1', { [LIFE]: [{ purchase_date: iso(now - DAY) }] })).toMatchObject({ premium: true, expires_at: null });
  });
  it('moved to another account: the old one ends, the new one opens, and it can move back', async () => {
    await hook('NON_RENEWING_PURCHASE', LIFE, now - 5 * DAY);
    await hook('TRANSFER', '', now - 2 * DAY, { transferred_from: ['u1'], transferred_to: ['u2'] });
    expect((await me()).premium).toBe(false);
    const own = { [LIFE]: [{ purchase_date: iso(now - 5 * DAY) }] };
    expect(await reconcile('u2', own)).toMatchObject({ premium: true, expires_at: null });
    await hook('TRANSFER', '', now - DAY, { transferred_from: ['u2'], transferred_to: ['u1'] });
    expect((await me('u2')).premium).toBe(false);
    expect(await reconcile('u1', own)).toMatchObject({ premium: true, expires_at: null });
  });
});
