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

  // W1706 — Apple's test store charges nothing
  it('a test-store purchase opens it for 30 days, not for life, and telling it again adds nothing', async () => {
    await hook('NON_RENEWING_PURCHASE', LIFE, now, { environment: 'SANDBOX', purchased_at_ms: now });
    expect(await me()).toMatchObject({ premium: true, expires_at: null });   // the app sees the purchase land
    await hook('NON_RENEWING_PURCHASE', LIFE, now + DAY, { environment: 'SANDBOX', purchased_at_ms: now });
    expect((db.prepare('SELECT expires_at_ms AS e FROM premium_subscriptions').get() as any).e).toBe(now + 30 * DAY);
    db.exec('DELETE FROM premium_subscriptions');
    await reconcile('u1', { [LIFE]: [{ purchase_date: iso(now - 31 * DAY), is_sandbox: true }] });
    expect(await me()).toMatchObject({ premium: false });
    await reconcile('u1', { [LIFE]: [{ purchase_date: iso(now - 40 * DAY), is_sandbox: false }, { purchase_date: iso(now - 31 * DAY), is_sandbox: true }] });
    expect(await me()).toMatchObject({ premium: true });
  });
  it('a test-store Lifetime never cuts a paid plan short', async () => {
    await hook('INITIAL_PURCHASE', MONTH, now - DAY, { expiration_at_ms: now + 300 * DAY });
    await hook('NON_RENEWING_PURCHASE', LIFE, now, { environment: 'SANDBOX', purchased_at_ms: now });
    expect(await me()).toMatchObject({ premium: true, expires_at: now + 300 * DAY });
  });
  it('monthly, then yearly: the ended monthly plan never locks out the paying member, whichever comes last', async () => {
    const YEAR = 'com.goallearner.awakened.premium.yearly', m = { [MONTH]: { expires_date: iso(now - DAY) } }, y = { [YEAR]: { expires_date: iso(now + 360 * DAY) } };
    await reconcile('u1', {}, { ...y, ...m }); expect((await me()).premium).toBe(true);
    await reconcile('u2', {}, { ...m, ...y }); expect((await me('u2')).premium).toBe(true);
  });
  it('a refunded plan stays ended, even when asked for again', async () => {
    await reconcile('u1', {}, { [MONTH]: { expires_date: iso(now + 20 * DAY), refunded_at: iso(now - DAY) } });
    expect((await me()).premium).toBe(false);
  });
  it('without the shared secret nobody can write a purchase', async () => {
    const send = (auth: string | null, e: Env) => handleRevenueCatWebhook(new Request('https://t/x', { method: 'POST', headers: auth === null ? {} : { Authorization: auth },
      body: JSON.stringify({ event: { type: 'NON_RENEWING_PURCHASE', app_user_id: 'u9', product_id: LIFE, event_timestamp_ms: now } }) }), e);
    for (const auth of [null, '', 'x', 'S', 'ss', 'Bearer s']) expect([auth, (await send(auth, E)).status]).toEqual([auth, 401]);
    expect((await send('undefined', { ...E, REVENUECAT_WEBHOOK_AUTH: undefined } as unknown as Env)).status).toBe(401);
    expect((await me('u9')).premium).toBe(false);
  });

  // W1706 — moving between plans
  const YEARLY = 'com.goallearner.awakened.premium.yearly';
  it('monthly to yearly: the old plan ending or the change itself never cuts the new year short, in any order', async () => {
    const steps: Array<[string, string, number, number]> = [
      ['PRODUCT_CHANGE', MONTH, now + 1, now], ['INITIAL_PURCHASE', YEARLY, now + 2, now + 365 * DAY], ['EXPIRATION', MONTH, now + 3, now], ['BILLING_ISSUE', MONTH, now + 4, now]];
    for (const order of [[0, 1, 2, 3], [1, 0, 2, 3], [2, 1, 0, 3], [3, 2, 1, 0]]) {
      db.exec('DELETE FROM premium_subscriptions');
      await hook('INITIAL_PURCHASE', MONTH, now - 10 * DAY, { expiration_at_ms: now + 20 * DAY });
      let t = now;
      for (const i of order) { t += 10; await hook(steps[i][0], steps[i][1], t, { expiration_at_ms: steps[i][3] }); }
      expect([order, await me()]).toEqual([order, expect.objectContaining({ premium: true, plan: 'yearly', expires_at: now + 365 * DAY })]);
    }
  });
  it('the change of plan alone never locks a member out while the new plan is on its way', async () => {
    await hook('INITIAL_PURCHASE', MONTH, now - 10 * DAY, { expiration_at_ms: now + 20 * DAY });
    await hook('PRODUCT_CHANGE', MONTH, now, { expiration_at_ms: now - 1000 });
    expect(await me()).toMatchObject({ premium: true, plan: 'monthly' });
  });
  it('yearly to monthly: the year runs out first, then the months count', async () => {
    await hook('INITIAL_PURCHASE', YEARLY, now - 300 * DAY, { expiration_at_ms: now + 65 * DAY });
    await hook('PRODUCT_CHANGE', YEARLY, now, { expiration_at_ms: now + 65 * DAY });
    expect(await me()).toMatchObject({ plan: 'yearly', expires_at: now + 65 * DAY });
    await hook('RENEWAL', MONTH, now + 65 * DAY, { expiration_at_ms: now + 95 * DAY });
    expect(await me()).toMatchObject({ plan: 'monthly', expires_at: now + 95 * DAY });
  });
  it('a member given Premium for life keeps it through any purchase, refund or move', async () => {
    const gift = () => db.prepare('SELECT product_id AS p, expires_at_ms AS e FROM premium_subscriptions WHERE user_id = ?').get('u1');
    db.prepare("INSERT INTO premium_subscriptions (user_id, product_id, expires_at_ms) VALUES ('u1', 'grandfather_founder', 4102444800000)").run();
    await hook('INITIAL_PURCHASE', MONTH, now, { expiration_at_ms: now + 30 * DAY });
    await hook('EXPIRATION', MONTH, now + 1, { expiration_at_ms: now });
    await hook('NON_RENEWING_PURCHASE', LIFE, now + 2);
    await hook('CANCELLATION', LIFE, now + 3, { cancel_reason: 'CUSTOMER_SUPPORT' });
    await hook('TRANSFER', '', now + 4, { transferred_from: ['u1'], transferred_to: ['u2'] });
    await reconcile('u1', { [LIFE]: [{ purchase_date: iso(now) }] }, { [MONTH]: { expires_date: iso(now - DAY) } });
    expect(gift()).toEqual({ p: 'grandfather_founder', e: 4102444800000 });
    expect(await me()).toMatchObject({ premium: true, plan: null, expires_at: null });
  });
  it('Lifetime bought while a plan still renews: the app is told, until the plan is cancelled', async () => {
    const life = { [LIFE]: [{ purchase_date: iso(now) }] }, sub = (o: object) => ({ [MONTH]: { expires_date: iso(now + 9 * DAY), ...o } });
    expect(await reconcile('u1', life, sub({}))).toMatchObject({ premium: true, plan: 'lifetime', renewing: 'monthly' });
    expect(await reconcile('u1', life, sub({ unsubscribe_detected_at: iso(now) }))).toMatchObject({ premium: true, plan: 'lifetime', renewing: null });
  });
  it('a refunded Lifetime ends even when only the check hears of it', async () => {
    await hook('NON_RENEWING_PURCHASE', LIFE, now - 5 * DAY);
    await reconcile('u1', { [LIFE]: [{ purchase_date: iso(now - 5 * DAY), refunded_at: iso(now - DAY) }] });
    expect((await me()).premium).toBe(false);
  });
});
