/**
 * membership-open.test.ts — W1694: when membership starts, and what the server lets a hunter without one do.
 * Before the start every hunter reads as a member, while `premium` keeps telling the truth about who pays.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MEMBERS_READY, MEMBERS_START_MS, isMemberRank, membershipLive } from '../lib/membership';
import type { Env } from '../env';

function makeEnv(o: { premiumUntil?: number; founders?: string[]; premium?: string[]; ranks?: Record<string, string>; me?: string } = {}): Env {
  const founders = o.founders ?? [];
  const stmt = (sql: string, args: unknown[] = []) => ({
    bind: (...a: unknown[]) => stmt(sql, a),
    all: async () => ({
      success: true, meta: {},
      results: sql.includes('FROM founder_marks') ? founders.map((user_id) => ({ user_id }))
        : sql.includes('FROM premium_subscriptions') ? (o.premium ?? []).map((user_id) => ({ user_id }))
        : sql.includes('FROM public_profile_summary') ? Object.entries(o.ranks ?? {}).map(([user_id, rank_tier]) => ({ user_id, rank_tier })) : [],
    }),
    first: async () => (sql.includes('COUNT(*)') ? { n: founders.length }
      : sql.includes('FROM premium_subscriptions') ? (o.premiumUntil != null ? { expires_at_ms: o.premiumUntil } : null)
      : sql.includes('FROM founder_marks') ? (founders.includes(String(args[0])) ? { seq: 1 } : null) : null),
  });
  return { DB: { prepare: (sql: string) => stmt(sql) } } as unknown as Env;
}
const fifty = Array.from({ length: 50 }, (_, i) => 'f' + i);

describe('W1694 — when membership starts', () => {
  it('is on since the owner\'s word of 2026-12-30; switched off, no date or count starts it', async () => {
    expect(MEMBERS_READY).toBe(true);
    expect(await membershipLive(makeEnv({ founders: fifty }), MEMBERS_START_MS + 1, false)).toBe(false);
  });
  it('ready: January 1, 2027 at midnight PST, not a second before', async () => {
    expect(new Date(MEMBERS_START_MS).toLocaleString('en-US', { timeZone: 'America/Los_Angeles' })).toBe('1/1/2027, 12:00:00 AM');
    expect(await membershipLive(makeEnv(), MEMBERS_START_MS - 1000, true)).toBe(false);
    expect(await membershipLive(makeEnv(), MEMBERS_START_MS, true)).toBe(true);
  });
  it('ready: the 50th Founder starts it early, the 49th does not', async () => {
    expect(await membershipLive(makeEnv({ founders: fifty.slice(1) }), MEMBERS_START_MS - 1e9, true)).toBe(false);
    expect(await membershipLive(makeEnv({ founders: fifty }), MEMBERS_START_MS - 1e9, true)).toBe(true);
  });
  it('E and D are free, everything from C up is for members', () => {
    expect(['E', 'D', 'C', 'B', 'A', 'S', 'S+'].filter(isMemberRank)).toEqual(['C', 'B', 'A', 'S', 'S+']);
  });
});

describe('W1694 — before it starts', () => {
  beforeEach(() => { vi.useFakeTimers({ now: MEMBERS_START_MS - 86_400_000, toFake: ['Date'] }); });
  afterEach(() => { vi.useRealTimers(); });
  it('everyone is a member, and premium still tells the truth', async () => {
    const { readEntitlements } = await import('./iap-entitlements');
    expect(await readEntitlements(makeEnv(), 'free')).toMatchObject({ live: false, member: true, premium: false, expires_at: null });
    expect(await readEntitlements(makeEnv({ premiumUntil: Date.now() - 1000 }), 'lapsed')).toMatchObject({ member: true, premium: false });
    const { rankByUser } = await import('./coop-auto');
    expect((await rankByUser(makeEnv({ ranks: { a: 'S' } }))).get('a')).toBe('S');
  });
});

describe('W1694 — once it has started', () => {
  afterEach(() => { vi.doUnmock('../lib/membership'); vi.resetModules(); });
  async function live() {
    vi.resetModules();
    vi.doMock('../lib/membership', async (orig) => ({ ...(await orig<typeof import('../lib/membership')>()), membershipLive: async () => true }));
    return { ...(await import('./iap-entitlements')), ...(await import('./coop-auto')), ...(await import('../lib/founder-mark')) };
  }
  it('a free or lapsed hunter is not a member; a paid one is, with the date it is paid to; a Founder is for life', async () => {
    const { readEntitlements } = await live(), until = Date.now() + 86_400_000;
    expect(await readEntitlements(makeEnv(), 'free')).toMatchObject({ live: true, member: false, expires_at: null });
    expect(await readEntitlements(makeEnv({ premiumUntil: Date.now() - 1 }), 'lapsed')).toMatchObject({ member: false, premium: false, expires_at: null });
    expect(await readEntitlements(makeEnv({ premiumUntil: until }), 'paid')).toMatchObject({ member: true, premium: true, expires_at: until });
    expect(await readEntitlements(makeEnv({ founders: ['f'] }), 'f')).toMatchObject({ member: true, premium: false });
  });
  it('automatic hunts: a lapsed S-rank hunter counts as D, so no group with them gets a C+ boss', async () => {
    const { rankByUser, pickAutoBoss } = await live();
    const env = makeEnv({ founders: ['founder'], premium: ['paid'], ranks: { lapsed: 'S', founder: 'S', paid: 'A', low: 'E' } });
    expect(Object.fromEntries(await rankByUser(env))).toEqual({ lapsed: 'D', founder: 'S', paid: 'A', low: 'E' });
    expect(Object.fromEntries(await rankByUser(env, true)).lapsed).toBe('S');   // the list people read keeps the real rank
    const { COOP_BOSS_CFG } = await import('./coop-boss');
    for (let p = 2000; p <= 40000; p += 1000) expect(['E', 'D']).toContain(COOP_BOSS_CFG[pickAutoBoss('S', 'D', p, 20).bossId].rank);
  });
  it('no new Founder once it has started', async () => {
    const { maybeGrantFounderMark } = await live();
    expect(await maybeGrantFounderMark(makeEnv(), 'late')).toBeNull();
  });
});
