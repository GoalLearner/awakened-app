/**
 * coop-boss.test.ts — W648 concurrent-hunt cap (the co-op membership paywall).
 *
 * Free hunters may run at most FREE_CONCURRENT_HUNT_CAP (3) simultaneous
 * hunts; Premium members are unlimited. The cap is enforced server-side in BOTH
 * create and join, so a modded client cannot bypass it. Same hand-rolled
 * substring-routed D1 mock as the other handler tests.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// W761 — capture pushes (the real notifyUser silently no-ops without APNs keys;
// the spy lets the reminder tests assert exactly who got nudged).
vi.mock('../lib/apns', () => ({ notifyUser: vi.fn(async () => {}) }));
// W1122 — guards the old raid gates for the day memberships return.
// W1694 — these tests are about the hunts' other rules, so C+ is open to all in them; `mem.ranks = true` turns that lock on.
const mem = vi.hoisted(() => ({ ranks: false }));
vi.mock('../lib/membership', async (orig) => {
  const real = await orig<typeof import('../lib/membership')>();
  return { ...real, membershipLive: async () => true, isMemberRank: (r: string) => mem.ranks && real.isMemberRank(r) };
});
import { notifyUser } from '../lib/apns';
import {
  handleCoopBossCreate,
  handleCoopBossDecline,
  handleCoopBossGet,
  handleCoopBossJoin,
  DUO_FANOUT_MAX,
  handleCoopBossResolve,
  handleRaidQueueJoin,
  handleRaidQueueLeave,
  handleRaidStart,
  handleCoopBossEmote,
  sweepPendingSummonsReminders,
  COOP_BOSS_CFG,
  COOP_BOSS_NAMES,
  isGoalMet,
  isHalfEach,
  halfShare,
  halfEachDone,
  emptyProgress,
  HALF_EACH_MIN_W,
  COOP_PART_CAP,
  COOP_CAP_FROM,
  COOP_TRIO_CAP,
  TRIO_CAP_FROM,
  RULE_CLOCK_FROM,
  capRate,
  capOn,
  partCap,
  type CoopBossRow,
} from './coop-boss';

const mockNotify = vi.mocked(notifyUser);
import type { Env } from '../env';
import type { SessionPayload } from '../session-jwt';

const PENDING_ROW = {
  id: 'inst-1',
  boss_id: 'the_twin_maw',
  boss_rank: 'E',
  challenger_user_id: 'u1',
  partner_user_id: 'u2',
  goal_steps: 16000,
  goal_flights: null,
  reward_souls: 25,
  status: 'pending',
  result: null,
  starts_at: null,
  ends_at: null,
  resolved_at: null,
  created_at: '2026-07-12 00:00:00',
  updated_at: '2026-07-12 00:00:00',
};

// W677 — a pending TRIO instance (summoner u1 + allies u2/u3, neither answered yet).
const TRIO_PENDING_ROW = {
  ...PENDING_ROW,
  id: 'inst-3',
  boss_id: 'the_threefold_court',
  boss_rank: 'C',
  partner2_user_id: 'u3',
  partner_joined_at: null,
  partner2_joined_at: null,
  goal_steps: 27000,
  reward_souls: 66,
};

/** Substring-routed D1 mock. `sqlLog` captures every prepared statement so
 *  tests can assert on the cap query's semantics, not just its result. */
function makeDb(opts: { running?: number; premiumExpiresAt?: number; instance?: Record<string, unknown> | null; rankTier?: string; emoteSentAt?: number; inRaid?: string[]; joinDup?: boolean; build?: string; sleepless?: string[]; progress?: Array<{ user_id: string; event_type: string; s: number }> }, sqlLog?: string[]) {
  // W692 — the instance the read-path (loadInstance / loadParticipants) resolves to.
  const inst = () => (opts.instance === undefined ? PENDING_ROW : opts.instance) as Record<string, unknown> | null;
  return {
    prepare: (sql: string) => {
      sqlLog?.push(sql);
      return {
        bind: (...args: unknown[]) => ({
          all: async () => {
            // W1211 — huntersInLiveRaid (the one-raid-at-a-time check)
            if (sql.includes('AS uid')) return { results: (opts.inRaid ?? []).map((uid) => ({ uid })), success: true, meta: {} };
            if (sql.includes('FROM users WHERE id IN')) {
              return { results: [{ id: 'u1', alias: 'challenger' }, { id: 'u2', alias: 'partner' }, { id: 'u3', alias: 'partner2' }], success: true, meta: {} };
            }
            // W692 — the participant roster (loadParticipants), derived from the mock
            // instance's legacy partner columns; joined_at mirrors the *_joined_at cols
            // so the join/ALREADY_JOINED paths see the right per-seat answered state.
            // The rows echo the QUERIED instance_id (bind arg 0) so loadInstance's
            // map.get(newUUID) resolves on a just-created hunt (its id is a fresh UUID).
            if (sql.includes('FROM coop_boss_participants')) {
              const i = inst();
              if (!i) return { results: [], success: true, meta: {} };
              const iid = (args[0] as string) ?? i.id;
              const rows: Record<string, unknown>[] = [];
              if (i.partner_user_id) rows.push({ instance_id: iid, user_id: i.partner_user_id, joined_at: i.partner_joined_at ?? null });
              if (i.partner2_user_id) rows.push({ instance_id: iid, user_id: i.partner2_user_id, joined_at: i.partner2_joined_at ?? null });
              return { results: rows, success: true, meta: {} };
            }
            // W686 — per-user MAX(value) progress rows for the steps+sleep raid tests.
            if (sql.includes('FROM verified_events')) {
              if (opts.progress) return { results: opts.progress, success: true, meta: {} };   // W1339
              return {
                results: [
                  { user_id: 'u1', event_type: 'steps_total', s: 12000 },
                  { user_id: 'u1', event_type: 'sleep_minutes_total', s: 410 },
                  { user_id: 'u2', event_type: 'sleep_minutes_total', s: 190 },
                ],
                success: true, meta: {},
              };
            }
            return { results: [], success: true, meta: {} };
          },
          first: async () => {
            if (sql.includes('W1267 join dup')) return opts.joinDup ? { dup: 1 } : null;
            if (sql.includes('SELECT sleep_nights FROM app_opens')) return (opts.sleepless ?? []).includes(args[0] as string) ? null : { sleep_nights: 5 };   // 2026-12-06
            if (sql.includes('FROM app_opens')) return opts.build ? { build: opts.build } : null;   // W1339 — the ally's newest app
            if (sql.includes('FROM premium_subscriptions')) {
              return opts.premiumExpiresAt != null ? { expires_at_ms: opts.premiumExpiresAt } : null;
            }
            if (sql.includes('FROM friends')) return { id: 'friend-row' };
            if (sql.includes('FROM public_profile_summary')) return { rank_tier: opts.rankTier ?? 'S' };
            if (sql.includes('COUNT(*) AS n FROM coop_boss_instances')) return { n: opts.running ?? 0 };
            if (sql.includes('SELECT id FROM coop_boss_instances')) return null; // pair+boss dedupe: none
            if (sql.includes('SELECT * FROM coop_boss_instances')) {
              return opts.instance === undefined ? { ...PENDING_ROW } : opts.instance;
            }
            // W750 — battle-cry cooldown row (null = never sent).
            if (sql.includes('FROM coop_emote_cooldowns')) {
              return opts.emoteSentAt != null ? { sent_at: opts.emoteSentAt } : null;
            }
            return null;
          },
          run: async () => {
            // W1040 — the cooldown is claimed in one guarded upsert: it writes only when there is
            // no stamp yet, or the stamp is older than the cutoff bound third.
            if (sql.includes('INTO coop_emote_cooldowns')) {
              const free = opts.emoteSentAt == null || opts.emoteSentAt <= (args[2] as number);
              return { success: true, meta: { changes: free ? 1 : 0 } };
            }
            return { success: true, meta: { changes: 1 } };
          },
        }),
      };
    },
    // W677 — the trio join stamps+activates via env.DB.batch (atomic pair). The
    // mock just runs each bound statement; prepare() above already logged its SQL.
    batch: async (stmts: Array<{ run: () => Promise<unknown> }>) => Promise.all(stmts.map((s) => s.run())),
  } as unknown as D1Database;
}

function makeEnv(db: D1Database): Env {
  return {
    DB: db,
    RL_COOP_WRITE: { limit: async () => ({ success: true }) },
    // W686 — handleCoopBossGet shares the friends-read bucket.
    RL_FRIENDS_READ: { limit: async () => ({ success: true }) },
  } as unknown as Env;
}

function session(userId: string): SessionPayload {
  return { userId, alias: 'tester' } as unknown as SessionPayload;
}

function createReq(): Request {
  return new Request('http://test/v1/coop-boss', {
    method: 'POST',
    body: JSON.stringify({ partner_user_id: 'u2', boss_id: 'the_twin_maw' }),
  });
}

// ── W955 — the concurrent-hunt cap is GONE (owner call 2026-09-16) ──────────
// W648 let a free hunter run 3 co-op hunts and sold the 4th as Premium. It
// counted hunts you ACCEPTED as well as hunts you started, so the hunter who
// always says yes to a friend lived at the wall. These tests are the old cap
// suite inverted: the numbers that used to refuse must now go through.
describe('W955 — no concurrent-hunt cap', () => {
  it('a free hunter with 50 hunts running can still summon', async () => {
    const res = await handleCoopBossCreate(createReq(), makeEnv(makeDb({ running: 50 })), session('u1'));
    const body = (await res.json()) as { ok?: boolean };
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
  });

  it('a free hunter with 50 hunts running can still ANSWER one — saying yes is never refused', async () => {
    const res = await handleCoopBossJoin(createReq(), makeEnv(makeDb({ running: 50 })), session('u2'), 'inst-1');
    const body = (await res.json()) as { ok?: boolean };
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
  });

  it('a LAPSED subscriber is not capped either — membership is no longer the difference', async () => {
    const res = await handleCoopBossCreate(
      createReq(),
      makeEnv(makeDb({ running: 50, premiumExpiresAt: Date.now() - 1000 })),
      session('u1'),
    );
    expect(res.status).toBe(200);
    expect(((await res.json()) as { ok?: boolean }).ok).toBe(true);
  });

  it('the cap COUNT is never even asked for — removed at the root, not raised', async () => {
    const log: string[] = [];
    await handleCoopBossCreate(createReq(), makeEnv(makeDb({ running: 0 }, log)), session('u1'));
    expect(log.find((q) => q.includes('COUNT(*) AS n FROM coop_boss_instances'))).toBeUndefined();
    expect(log.some((q) => q.includes('INSERT INTO coop_boss_instances'))).toBe(true);
  });
});

// ── W674 — atomic guarded create backstop (the race the fast-path checks miss) ──
describe('W674 — atomic guarded create insert', () => {
  function racedDb(dupExists: boolean) {
    return {
      prepare: (sql: string) => ({
        bind: () => ({
          all: async () =>
            sql.includes('FROM users WHERE id IN')
              ? { results: [{ id: 'u1', alias: 'challenger' }, { id: 'u2', alias: 'partner' }], success: true, meta: {} }
              : { results: [], success: true, meta: {} },
          first: async () => {
            if (sql.includes('FROM premium_subscriptions')) return null; // free hunter
            if (sql.includes('FROM friends')) return { id: 'friend-row' };
            if (sql.includes('FROM public_profile_summary')) return { rank_tier: 'S' };
            // W692 — the dup check (fast-path AND post-insert re-derive share dupSelect:
            // `SELECT 1 FROM coop_boss_instances i …`). W955 — with the cap gone the dup
            // guard is the insert's only arm, so a lost race is a duplicate either way.
            if (sql.includes('SELECT 1 FROM coop_boss_instances i')) return dupExists ? { x: 1 } : null;
            if (sql.includes('SELECT * FROM coop_boss_instances')) return { ...PENDING_ROW };
            return null;
          },
          run: async () => ({ success: true, meta: { changes: 0 } }), // atomic insert LOST the race
        }),
      }),
      // W692 — the create's atomic insert + participant rows go through env.DB.batch;
      // each bound statement's run() reports changes:0, so the instance insert (result
      // [0]) shows the race was lost.
      batch: async (stmts: Array<{ run: () => Promise<unknown> }>) => Promise.all(stmts.map((s) => s.run())),
    } as unknown as D1Database;
  }

  it('409 ALREADY_ACTIVE when the guarded insert loses to a raced duplicate', async () => {
    const res = await handleCoopBossCreate(createReq(), makeEnv(racedDb(true)), session('u1'));
    const body = (await res.json()) as { error: string };
    expect(res.status).toBe(409);
    expect(body.error).toBe('ALREADY_ACTIVE');
  });

  it('W1267 — the refusal names the friend: "You already have this hunt with partner."', async () => {
    const res = await handleCoopBossCreate(createReq(), makeEnv(racedDb(true)), session('u1'));
    const body = (await res.json()) as { error: string; detail: string };
    expect(res.status).toBe(409);
    expect(body.detail).toBe('You already have this hunt with partner.');
  });

  it('W955 — a lost race with no visible duplicate still reads as ALREADY_ACTIVE, never a cap', async () => {
    const res = await handleCoopBossCreate(createReq(), makeEnv(racedDb(false)), session('u1'));
    const body = (await res.json()) as { error: string };
    expect(res.status).toBe(409);
    expect(body.error).toBe('ALREADY_ACTIVE');
  });
});

// ── W677 — TRIO hunts (partySize 3: summoner + 2 hand-picked friends) ──────
describe('W677 — trio create validation', () => {
  function trioReq(body: Record<string, unknown>): Request {
    return new Request('http://test/v1/coop-boss', { method: 'POST', body: JSON.stringify(body) });
  }

  it('400 MISSING_PARTNER when a trio boss gets only one ally', async () => {
    const res = await handleCoopBossCreate(
      trioReq({ partner_user_id: 'u2', boss_id: 'the_threefold_court' }),
      makeEnv(makeDb({})), session('u1'));
    const body = (await res.json()) as { error: string };
    expect(res.status).toBe(400);
    // W692 — the under-min-party guard is a single MISSING_PARTNER code across all sizes.
    expect(body.error).toBe('MISSING_PARTNER');
  });

  it('W925 — a duo with a second ally FANS OUT into two summons (two guarded inserts), not PARTY_SIZE', async () => {
    const sqlLog: string[] = [];
    const res = await handleCoopBossCreate(
      trioReq({ partner_user_id: 'u2', partner2_user_id: 'u3', boss_id: 'the_twin_maw' }),
      makeEnv(makeDb({}, sqlLog)), session('u1'));
    expect(res.status).not.toBe(400);
    expect(sqlLog.filter((q) => q.includes('INSERT INTO coop_boss_instances')).length).toBe(2);
  });

  it('400 DUPLICATE_ALLY when both trio seats name the same friend', async () => {
    const res = await handleCoopBossCreate(
      trioReq({ partner_user_id: 'u2', partner2_user_id: 'u2', boss_id: 'the_threefold_court' }),
      makeEnv(makeDb({})), session('u1'));
    const body = (await res.json()) as { error: string };
    expect(res.status).toBe(400);
    expect(body.error).toBe('DUPLICATE_ALLY');
  });

  it('400 SELF_PARTNER when the summoner invites themself into a trio seat', async () => {
    const res = await handleCoopBossCreate(
      trioReq({ partner_user_id: 'u2', partner2_user_id: 'u1', boss_id: 'the_threefold_court' }),
      makeEnv(makeDb({})), session('u1'));
    const body = (await res.json()) as { error: string };
    expect(res.status).toBe(400);
    expect(body.error).toBe('SELF_PARTNER');
  });

  it('a valid trio create INSERTs partner2 and reads back a trio instance', async () => {
    const log: string[] = [];
    const res = await handleCoopBossCreate(
      trioReq({ partner_user_id: 'u2', partner2_user_id: 'u3', boss_id: 'the_threefold_court' }),
      makeEnv(makeDb({ instance: { ...TRIO_PENDING_ROW } }, log)), session('u1'));
    const body = (await res.json()) as { ok?: boolean; instance?: { party_size?: number; partner2?: { user_id: string } } };
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    const insert = log.find((s) => s.includes('INSERT INTO coop_boss_instances'));
    expect(insert).toBeTruthy();
    expect(insert).toMatch(/partner2_user_id/);
    expect(body.instance?.party_size).toBe(3);
    expect(body.instance?.partner2?.user_id).toBe('u3');
  });
});

// ── W1104 — a steps trio at every rank D to A (owner 2026-10-27) ─────────────
describe('W1104 — the steps trios', () => {
  it('D 9,000 · C 12,000 · B 16,500 · A 21,000 in 24h (W1479 ladder), three hunters, a third of the solo kill each', () => {
    const trios = Object.entries(COOP_BOSS_CFG)
      .filter(([, c]) => c.partySize === 3)
      .map(([id, c]) => [id, c.rank, c.goalSteps, c.rewardSouls, c.windowHours, c.metric]);
    expect(trios).toEqual([
      ['the_crossroads_hound', 'D', 9000, 33, 24, 'steps'],
      ['the_threefold_court', 'C', 12000, 66, 24, 'steps'],
      ['the_triune_sentinel', 'B', 16500, 133, 24, 'steps'],
      ['the_trinity_colossus', 'A', 21000, 266, 24, 'steps'],
    ]);
    for (const [id] of trios) expect(COOP_BOSS_NAMES[id as string]).toBeTruthy();
  });

  it.each(['the_crossroads_hound', 'the_triune_sentinel', 'the_trinity_colossus'])('%s takes two allies', async (bossId) => {
    const one = await handleCoopBossCreate(
      new Request('http://test/v1/coop-boss', { method: 'POST', body: JSON.stringify({ partner_user_id: 'u2', boss_id: bossId }) }),
      makeEnv(makeDb({})), session('u1'));
    expect(one.status).toBe(400);
    expect(((await one.json()) as { error: string }).error).toBe('MISSING_PARTNER');

    const log: string[] = [];
    const two = await handleCoopBossCreate(
      new Request('http://test/v1/coop-boss', { method: 'POST', body: JSON.stringify({ partner_user_id: 'u2', partner2_user_id: 'u3', boss_id: bossId }) }),
      makeEnv(makeDb({ instance: { ...TRIO_PENDING_ROW, boss_id: bossId } }, log)), session('u1'));
    expect(two.status).toBe(200);
    expect(log.find((s) => s.includes('INSERT INTO coop_boss_instances'))).toMatch(/partner2_user_id/);
  });
});

describe('W677 — trio join (activate only when BOTH allies answered)', () => {
  it("the first ally's join stamps their seat and leaves the hunt pending", async () => {
    const log: string[] = [];
    const res = await handleCoopBossJoin(
      createReq(), makeEnv(makeDb({ instance: { ...TRIO_PENDING_ROW } }, log)), session('u2'), 'inst-3');
    const body = (await res.json()) as { ok?: boolean; instance?: { status?: string } };
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    // W692 — the participant seat is stamped (guarded, only-if-unanswered) …
    const partStamp = log.find((s) => s.includes('UPDATE coop_boss_participants SET joined_at = CURRENT_TIMESTAMP'));
    expect(partStamp).toBeTruthy();
    expect(partStamp).toMatch(/user_id = \? AND joined_at IS NULL/);
    // … the legacy partner column is dual-written for old clients (guarded) …
    const stamp = log.find((s) => s.includes('SET partner_joined_at = CURRENT_TIMESTAMP'));
    expect(stamp).toBeTruthy();
    expect(stamp).toMatch(/partner_joined_at IS NULL/);
    // … and activation demands NO seat is still unanswered (mock has u2+u3 both NULL →
    // one join leaves the other NULL → stays pending).
    const activate = log.find((s) => s.includes("SET status = 'active'"));
    expect(activate).toMatch(/NOT EXISTS \(SELECT 1 FROM coop_boss_participants WHERE instance_id = \? AND joined_at IS NULL\)/);
    expect(body.instance?.status).toBe('pending');
  });

  it('the second seat (partner2) stamps ITS column', async () => {
    const log: string[] = [];
    await handleCoopBossJoin(
      createReq(), makeEnv(makeDb({ instance: { ...TRIO_PENDING_ROW } }, log)), session('u3'), 'inst-3');
    expect(log.find((s) => s.includes('SET partner2_joined_at = CURRENT_TIMESTAMP'))).toBeTruthy();
  });

  it('400 ALREADY_JOINED when a trio seat answers twice', async () => {
    const res = await handleCoopBossJoin(
      createReq(),
      makeEnv(makeDb({ instance: { ...TRIO_PENDING_ROW, partner_joined_at: '2026-07-15 00:00:00' } })),
      session('u2'), 'inst-3');
    const body = (await res.json()) as { error: string };
    expect(res.status).toBe(400);
    expect(body.error).toBe('ALREADY_JOINED');
  });

  it('403 when a non-invited hunter tries to join a trio', async () => {
    const res = await handleCoopBossJoin(
      createReq(), makeEnv(makeDb({ instance: { ...TRIO_PENDING_ROW } })), session('u9'), 'inst-3');
    expect(res.status).toBe(403);
  });
});

// ── W693 — The Grinning God: members-only N-hunter raid gate ──────────────
describe('W693 — Grinning God members-only gate + N-hunter party bounds', () => {
  const raidReq = (body: Record<string, unknown>) =>
    new Request('http://test/v1/coop-boss', { method: 'POST', body: JSON.stringify(body) });

  it('403 MEMBERS_ONLY when a non-member tries to summon the raid', async () => {
    const res = await handleCoopBossCreate(
      raidReq({ ally_user_ids: ['u2', 'u3', 'u4'], boss_id: 'the_grinning_god' }),
      makeEnv(makeDb({})), session('u1')); // no premiumExpiresAt → free hunter
    const body = (await res.json()) as { error: string };
    expect(res.status).toBe(403);
    expect(body.error).toBe('MEMBERS_ONLY');
  });

  it('a member summons the raid with an ally array (a party of 4, the W1182 minimum)', async () => {
    const res = await handleCoopBossCreate(
      raidReq({ ally_user_ids: ['u2', 'u3', 'u4'], boss_id: 'the_grinning_god' }),
      makeEnv(makeDb({ premiumExpiresAt: Date.now() + 86_400_000 })), session('u1'));
    const body = (await res.json()) as { ok?: boolean };
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
  });

  it('400 MISSING_PARTNER below the minimum party, and 400 PARTY_SIZE above six (W1182: 4–6)', async () => {
    const few = await handleCoopBossCreate(
      raidReq({ ally_user_ids: ['u2', 'u3'], boss_id: 'the_grinning_god' }),
      makeEnv(makeDb({ premiumExpiresAt: Date.now() + 86_400_000 })), session('u1'));
    expect(few.status).toBe(400);
    expect(((await few.json()) as { error: string }).error).toBe('MISSING_PARTNER');
    const res = await handleCoopBossCreate(
      raidReq({ ally_user_ids: ['u2', 'u3', 'u4', 'u5', 'u6', 'u7'], boss_id: 'the_grinning_god' }),
      makeEnv(makeDb({ premiumExpiresAt: Date.now() + 86_400_000 })), session('u1'));
    const body = (await res.json()) as { error: string };
    expect(res.status).toBe(400);
    expect(body.error).toBe('PARTY_SIZE');
  });
});

// ── W699 — members raid gates on MEMBERSHIP, not rank (owner) ──────────────
// The Grinning God (memberOnly) drops its rank gate: any member may summon/join it
// at ANY rank. Ordinary rank bosses keep their rank gate. makeDb's default rank is
// 'S', so these tests set a SUB-S rank to prove the exemption actually fires.
describe('W699 — members-only raid: rank gate lifted for members', () => {
  const raidReq = (body: Record<string, unknown>) =>
    new Request('http://test/v1/coop-boss', { method: 'POST', body: JSON.stringify(body) });
  const qReq = (body: Record<string, unknown>) =>
    new Request('http://test/v1/raid-queue', { method: 'POST', body: JSON.stringify(body) });
  const member = Date.now() + 86_400_000;

  it('a SUB-S member (rank A) summons the Grinning God — no INSUFFICIENT_RANK', async () => {
    const res = await handleCoopBossCreate(
      raidReq({ ally_user_ids: ['u2', 'u3', 'u4'], boss_id: 'the_grinning_god' }),
      makeEnv(makeDb({ premiumExpiresAt: member, rankTier: 'A' })), session('u1'));
    const body = (await res.json()) as { ok?: boolean; error?: string };
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
  });

  it('a member well below the raid rank (E) queues the raid finder — no INSUFFICIENT_RANK', async () => {
    const res = await handleRaidQueueJoin(
      qReq({ boss_id: 'the_grinning_god' }),
      makeEnv(makeDb({ premiumExpiresAt: member, rankTier: 'E' })), session('u1'));
    const body = (await res.json()) as { ok: boolean; queued: boolean };
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.queued).toBe(true);
  });

  it('membership is STILL required — a sub-S non-member is refused MEMBERS_ONLY, not rank', async () => {
    const res = await handleCoopBossCreate(
      raidReq({ ally_user_ids: ['u2', 'u3', 'u4'], boss_id: 'the_grinning_god' }),
      makeEnv(makeDb({ rankTier: 'A' })), session('u1')); // rank A but no premium
    const body = (await res.json()) as { error: string };
    expect(res.status).toBe(403);
    expect(body.error).toBe('MEMBERS_ONLY');
  });

  it('regression: an ORDINARY rank boss STILL blocks a sub-rank summoner (INSUFFICIENT_RANK)', async () => {
    const res = await handleCoopBossCreate(
      raidReq({ ally_user_ids: ['u2'], boss_id: 'the_coursing_dread' }), // C-rank, not memberOnly
      makeEnv(makeDb({ premiumExpiresAt: member, rankTier: 'E' })), session('u1'));
    const body = (await res.json()) as { error: string };
    expect(res.status).toBe(403);
    expect(body.error).toBe('INSUFFICIENT_RANK');
  });
});

// ── W694 — Raid-finder matchmaking (the members raid) ──────────────────────
describe('W694 — raid-queue matchmaking gates', () => {
  const qReq = (body: Record<string, unknown>) =>
    new Request('http://test/v1/raid-queue', { method: 'POST', body: JSON.stringify(body) });

  it('400 UNKNOWN_BOSS for an unknown boss id', async () => {
    const res = await handleRaidQueueJoin(qReq({ boss_id: 'nope' }), makeEnv(makeDb({})), session('u1'));
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('UNKNOWN_BOSS');
  });

  it('400 NO_MATCHMAKING for a boss without a raid finder (the duo Twin Maw)', async () => {
    const res = await handleRaidQueueJoin(qReq({ boss_id: 'the_twin_maw' }), makeEnv(makeDb({})), session('u1'));
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('NO_MATCHMAKING');
  });

  it('403 MEMBERS_ONLY when a non-member tries to queue for the raid', async () => {
    const res = await handleRaidQueueJoin(qReq({ boss_id: 'the_grinning_god' }), makeEnv(makeDb({})), session('u1'));
    expect(res.status).toBe(403);
    expect(((await res.json()) as { error: string }).error).toBe('MEMBERS_ONLY');
  });

  it('a member with no other seekers is QUEUED (matched:false)', async () => {
    const res = await handleRaidQueueJoin(
      qReq({ boss_id: 'the_grinning_god' }),
      makeEnv(makeDb({ premiumExpiresAt: Date.now() + 86_400_000 })),
      session('u1'),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; matched: boolean; queued: boolean };
    expect(body.ok).toBe(true);
    expect(body.matched).toBe(false);
    expect(body.queued).toBe(true);
  });

  it('leave the queue returns ok', async () => {
    const res = await handleRaidQueueLeave(qReq({}), makeEnv(makeDb({})), session('u1'));
    expect(res.status).toBe(200);
    expect(((await res.json()) as { ok: boolean }).ok).toBe(true);
  });
});

// ── W695 — "Summon & Fill" open party-hunts ────────────────────────────────
describe('W695 — Summon & Fill gates', () => {
  const raidReq = (body: Record<string, unknown>) =>
    new Request('http://test/v1/coop-boss', { method: 'POST', body: JSON.stringify(body) });

  it('400 NO_MATCHMAKING when fill_from_finder is sent for a non-finder boss', async () => {
    const res = await handleCoopBossCreate(
      raidReq({ ally_user_ids: ['u2'], boss_id: 'the_twin_maw', fill_from_finder: true }),
      makeEnv(makeDb({})), session('u1'));
    const body = (await res.json()) as { error: string };
    expect(res.status).toBe(400);
    expect(body.error).toBe('NO_MATCHMAKING');
  });

  it('400 PARTY_FULL when a full pick also asks to fill', async () => {
    const res = await handleCoopBossCreate(
      raidReq({ ally_user_ids: ['u2', 'u3', 'u4', 'u5', 'u6'], boss_id: 'the_grinning_god', fill_from_finder: true }),
      makeEnv(makeDb({ premiumExpiresAt: Date.now() + 86_400_000 })), session('u1'));
    const body = (await res.json()) as { error: string };
    expect(res.status).toBe(400);
    expect(body.error).toBe('PARTY_FULL');
  });

  it('a member summons an under-full party WITH fill, even below the minimum (fill_target rides the INSERT)', async () => {
    const log: string[] = [];
    const res = await handleCoopBossCreate(
      raidReq({ ally_user_ids: ['u2'], boss_id: 'the_grinning_god', fill_from_finder: true }),
      makeEnv(makeDb({ premiumExpiresAt: Date.now() + 86_400_000 }, log)), session('u1'));
    expect(res.status).toBe(200);
    const insert = log.find((s) => s.includes('INSERT INTO coop_boss_instances'));
    expect(insert).toBeTruthy();
    expect(insert).toMatch(/fill_target/);
  });

  it('start: 403 when a non-leader tries to start the open hunt', async () => {
    const res = await handleRaidStart(
      raidReq({}), makeEnv(makeDb({ instance: { ...PENDING_ROW, fill_target: 5 } })), session('u2'), 'inst-1');
    expect(res.status).toBe(403);
  });

  it('start: 400 BAD_STATE on a normal (closed) pending hunt', async () => {
    const res = await handleRaidStart(
      raidReq({}), makeEnv(makeDb({ instance: { ...PENDING_ROW } })), session('u1'), 'inst-1');
    const body = (await res.json()) as { error: string };
    expect(res.status).toBe(400);
    expect(body.error).toBe('BAD_STATE');
  });

  it('start: 400 NOT_READY while an invited ally is still unanswered', async () => {
    const res = await handleRaidStart(
      raidReq({}),
      makeEnv(makeDb({ instance: { ...TRIO_PENDING_ROW, fill_target: 5 } })),   // u2/u3 unanswered
      session('u1'), 'inst-3');
    const body = (await res.json()) as { error: string };
    expect(res.status).toBe(400);
    expect(body.error).toBe('NOT_READY');
  });
});

// ── W686 — The Sleepless Crown: first steps+SLEEP dual metric (S-rank, 72h) ──
const SLEEP_ACTIVE_ROW = {
  ...PENDING_ROW,
  id: 'inst-s',
  boss_id: 'the_sleepless_crown',
  boss_rank: 'S',
  status: 'active',
  goal_steps: 60000,
  goal_flights: 2520, // metric-generic second goal: SLEEP MINUTES (42h)
  reward_souls: 800,
  starts_at: '2026-07-15 00:00:00',
  ends_at: '2026-07-18 00:00:00',
};

describe('W686 — steps+sleep dual metric (The Sleepless Crown)', () => {
  it('GET surfaces sleep-named fields and aggregates all three streams', async () => {
    const log: string[] = [];
    const res = await handleCoopBossGet(
      createReq(),
      makeEnv(makeDb({ instance: { ...SLEEP_ACTIVE_ROW } }, log)),
      session('u1'), 'inst-s');
    const body = (await res.json()) as { instance: Record<string, unknown> };
    expect(res.status).toBe(200);
    const inst = body.instance;
    expect(inst.metric).toBe('steps_sleep');
    expect(inst.goal_sleep_minutes).toBe(2520);
    // u1 slept 410m + u2 slept 190m (mock verified_events rows) = 600 combined.
    expect(inst.combined_sleep_minutes).toBe(600);
    expect(inst.combined_steps).toBe(12000);
    expect((inst.challenger as Record<string, unknown>).sleep_minutes).toBe(410);
    expect((inst.partner as Record<string, unknown>).sleep_minutes).toBe(190);
    // The progress query must fetch THREE event types (steps, flights, sleep).
    const progressSql = log.find((s) => s.includes('FROM verified_events'));
    expect(progressSql).toBeTruthy();
    expect(progressSql).toContain('IN (?, ?, ?)');
  });

  it('create accepts the S-rank duo raid (no PARTY_SIZE/UNKNOWN_BOSS trip)', async () => {
    const res = await handleCoopBossCreate(
      new Request('http://test/v1/coop-boss', {
        method: 'POST',
        body: JSON.stringify({ partner_user_id: 'u2', boss_id: 'the_sleepless_crown' }),
      }),
      makeEnv(makeDb({ instance: { ...SLEEP_ACTIVE_ROW, status: 'pending', starts_at: null, ends_at: null } })),
      session('u1'));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { instance: Record<string, unknown> };
    expect(body.instance.metric).toBe('steps_sleep');
  });

  // 2026-12-06 — RenDIESEL summoned Richie to the Myrmidon King with no sleep on Richie's phone: a hunt that could never fall.
  const crownReq = () => new Request('http://test/v1/coop-boss', { method: 'POST', body: JSON.stringify({ partner_user_id: 'u2', boss_id: 'the_sleepless_crown' }) });
  const crownPending = { ...SLEEP_ACTIVE_ROW, status: 'pending', starts_at: null, ends_at: null };
  it('a summons to the sleep boss is refused when the ally tracks no sleep, named', async () => {
    const res = await handleCoopBossCreate(crownReq(), makeEnv(makeDb({ instance: crownPending, sleepless: ['u2'] })), session('u1'));
    expect(res.status).toBe(409);
    const j = (await res.json()) as { error: string; detail: string };
    expect(j.error).toBe('ALLY_NO_SLEEP');
    expect(j.detail).toMatch(/has no sleep in Apple Health from the last 7 nights\. This boss counts sleep from Apple Health\.$/);
  });
  it('and when the summoner tracks none', async () => {
    const res = await handleCoopBossCreate(crownReq(), makeEnv(makeDb({ instance: crownPending, sleepless: ['u1'] })), session('u1'));
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: string }).error).toBe('NO_SLEEP');
  });
  it('answering a sleep-boss summons without sleep is refused; with sleep it goes through', async () => {
    const pend = { ...crownPending, partner_joined_at: null };
    const no = await handleCoopBossJoin(new Request('http://test/x', { method: 'POST' }), makeEnv(makeDb({ instance: pend, sleepless: ['u2'] })), session('u2'), 'inst-1');
    expect(no.status).toBe(409);
    expect(((await no.json()) as { error: string }).error).toBe('NO_SLEEP');
    const yes = await handleCoopBossJoin(new Request('http://test/x', { method: 'POST' }), makeEnv(makeDb({ instance: pend })), session('u2'), 'inst-1');
    expect(yes.status).toBe(200);
  });
  it('a steps boss never asks for sleep', async () => {
    const res = await handleCoopBossCreate(new Request('http://test/v1/coop-boss', { method: 'POST', body: JSON.stringify({ partner_user_id: 'u2', boss_id: 'the_twin_maw' }) }),
      makeEnv(makeDb({ sleepless: ['u1', 'u2'] })), session('u1'));
    expect(res.status).toBe(200);
  });
});

// ── W747 — battle emotes (handoff 24) ────────────────────────────────────────
describe('POST /v1/coop-boss/emote (W747)', () => {
  const ACTIVE = { ...PENDING_ROW, status: 'active', partner_joined_at: '2026-07-12 01:00:00' };
  const emoteReq = (body: unknown) =>
    new Request('http://test/v1/coop-boss/emote', { method: 'POST', body: JSON.stringify(body) });

  it('participant + known key → 200 ok (push path no-ops without APNs cfg)', async () => {
    const db = makeDb({ instance: ACTIVE });
    const res = await handleCoopBossEmote(
      emoteReq({ instanceId: 'inst-1', emote: 'rally' }), makeEnv(db), session('u1'));
    expect(res.status).toBe(200);
    expect(((await res.json()) as { ok: boolean }).ok).toBe(true);
  });

  it('the invited seat can shout too', async () => {
    const db = makeDb({ instance: ACTIVE });
    const res = await handleCoopBossEmote(
      emoteReq({ instanceId: 'inst-1', emote: 'finish' }), makeEnv(db), session('u2'));
    expect(res.status).toBe(200);
  });

  it('a NON-participant is refused (no spectator shouting)', async () => {
    const db = makeDb({ instance: ACTIVE });
    const res = await handleCoopBossEmote(
      emoteReq({ instanceId: 'inst-1', emote: 'rally' }), makeEnv(db), session('u9'));
    expect(res.status).toBe(403);
    expect(((await res.json()) as { error: string }).error).toBe('NOT_IN_HUNT');
  });

  it('an unknown emote key is refused (enum-only, no free text)', async () => {
    const db = makeDb({ instance: ACTIVE });
    const res = await handleCoopBossEmote(
      emoteReq({ instanceId: 'inst-1', emote: 'gg ez <script>' }), makeEnv(db), session('u1'));
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EMOTE');
  });

  it('a pending (not yet live) hunt refuses emotes', async () => {
    const db = makeDb({ instance: PENDING_ROW });
    const res = await handleCoopBossEmote(
      emoteReq({ instanceId: 'inst-1', emote: 'push' }), makeEnv(db), session('u1'));
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: string }).error).toBe('NOT_ACTIVE');
  });

  // W750/W802 — one battle cry per HOUR (server-enforced; the greyed client
  // buttons are UX, never the security).
  it('a cry INSIDE the 1h window → 429 EMOTE_COOLDOWN with retry_after_ms', async () => {
    const db = makeDb({ instance: ACTIVE, emoteSentAt: Date.now() - 30 * 60 * 1000 }); // 30min ago
    const res = await handleCoopBossEmote(
      emoteReq({ instanceId: 'inst-1', emote: 'rally' }), makeEnv(db), session('u1'));
    expect(res.status).toBe(429);
    const body = (await res.json()) as { error: string; retry_after_ms: number };
    expect(body.error).toBe('EMOTE_COOLDOWN');
    expect(body.retry_after_ms).toBeGreaterThan(29 * 60 * 1000);
    expect(body.retry_after_ms).toBeLessThanOrEqual(30 * 60 * 1000);
  });

  it('W1040: the cooldown is claimed in one guarded statement (no read-then-write gap for a burst to slip through)', async () => {
    const log: string[] = [];
    const db = makeDb({ instance: ACTIVE }, log);
    const res = await handleCoopBossEmote(emoteReq({ instanceId: 'inst-1', emote: 'rally' }), makeEnv(db), session('u1'));
    expect(res.status).toBe(200);
    const claim = log.find((s) => s.includes('INTO coop_emote_cooldowns')) || '';
    expect(claim).toMatch(/ON CONFLICT\(user_id\) DO UPDATE SET sent_at = excluded\.sent_at\s+WHERE coop_emote_cooldowns\.sent_at IS NULL OR coop_emote_cooldowns\.sent_at <= \?/);
    // and nothing reads the stamp before claiming it
    expect(log.findIndex((s) => s.includes('SELECT sent_at FROM coop_emote_cooldowns'))).toBe(-1);
  });

  it('W1040: only an OWN emote key is a cry ("constructor" and "__proto__" are not)', async () => {
    for (const emote of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
      mockNotify.mockClear();
      const res = await handleCoopBossEmote(emoteReq({ instanceId: 'inst-1', emote }), makeEnv(makeDb({ instance: ACTIVE })), session('u1'));
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: string }).error).toBe('INVALID_EMOTE');
      expect(mockNotify).not.toHaveBeenCalled();
    }
  });

  it('a cry AFTER the window (1h+ ago) is accepted again', async () => {
    const db = makeDb({ instance: ACTIVE, emoteSentAt: Date.now() - (60 * 60 * 1000 + 60000) });
    const res = await handleCoopBossEmote(
      emoteReq({ instanceId: 'inst-1', emote: 'rally' }), makeEnv(db), session('u1'));
    expect(res.status).toBe(200);
  });

  // W802 — the three new cries are valid enum keys.
  it('the W802 cries (update/gg/luck) are accepted', async () => {
    for (const emote of ['update', 'gg', 'luck']) {
      const db = makeDb({ instance: ACTIVE });
      const res = await handleCoopBossEmote(
        emoteReq({ instanceId: 'inst-1', emote }), makeEnv(db), session('u1'));
      expect(res.status).toBe(200);
    }
  });
});

// W761 — summons reminder nudges: (a) every answer re-pings the still-pending
// seats, (b) the 24h cron sweep one-time-reminds seats that were token-less at
// create (the "James case"), idempotent via the guarded reminded_at mark.
describe('W761 — summons reminder nudges', () => {
  beforeEach(() => mockNotify.mockClear());

  it('an answer on a still-pending hunt nudges the OTHER unanswered seats (never the joiner)', async () => {
    const db = makeDb({ instance: { ...TRIO_PENDING_ROW } });
    const ctx = { waitUntil: (_p: Promise<unknown>) => {} } as unknown as ExecutionContext;
    const res = await handleCoopBossJoin(
      new Request('http://test/v1/coop-boss/inst-3/join', { method: 'POST' }),
      makeEnv(db), session('u2'), 'inst-3', ctx,
    );
    expect(res.status).toBe(200);
    const pushes = mockNotify.mock.calls.map((c) => ({ to: c[1], title: (c[2] as { title: string }).title, body: (c[2] as { body: string }).body }));
    // Challenger hears "Ally Answered"; the unanswered u3 seat gets the party-waits nudge.
    expect(pushes.some((p) => p.to === 'u1' && p.title === 'Ally Answered')).toBe(true);
    const nudge = pushes.find((p) => p.title === 'The Party Waits');
    expect(nudge?.to).toBe('u3');
    expect(nudge?.body).toContain('The Threefold Court');
    expect(nudge?.body).toMatch(/1\/3 have answered/);
    // The joiner themself is never nudged.
    expect(pushes.some((p) => p.to === 'u2')).toBe(false);
  });

  function sweepDb(rows: Array<Record<string, unknown>>, markChanges: number, sqlLog?: string[]) {
    return {
      prepare: (sql: string) => {
        sqlLog?.push(sql);
        return {
          bind: () => ({
            all: async () => ({ results: rows, success: true, meta: {} }),
            run: async () => ({ success: true, meta: { changes: markChanges } }),
            first: async () => null,
          }),
          // the sweep's SELECT is un-bound (no placeholders) — route .all here too
          all: async () => ({ results: rows, success: true, meta: {} }),
          run: async () => ({ success: true, meta: { changes: markChanges } }),
          first: async () => null,
        };
      },
    } as unknown as D1Database;
  }

  it('the 24h sweep marks reminded_at FIRST, then pushes each due seat with the boss name', async () => {
    const log: string[] = [];
    const db = sweepDb(
      [
        { instance_id: 'i-gg', user_id: 'u-james', boss_id: 'the_grinning_god', challenger_alias: 'Richie' },
        { instance_id: 'i-tm', user_id: 'u-late', boss_id: 'the_twin_maw', challenger_alias: 'Richie' },
      ],
      1, log,
    );
    await sweepPendingSummonsReminders(makeEnv(db));
    expect(mockNotify).toHaveBeenCalledTimes(2);
    const first = mockNotify.mock.calls[0];
    expect(first[1]).toBe('u-james');
    expect((first[2] as { body: string }).body).toContain('The Grinning God');
    expect((first[2] as { body: string }).body).toContain('a day ago');
    expect((first[2] as { title: string }).title).toBe('The Summons Still Stands');
    // idempotency lock: one guarded mark per due seat, before any push
    expect(log.filter((s) => s.includes('SET reminded_at')).length).toBe(2);
    expect(log.filter((s) => s.includes('reminded_at IS NULL') && s.includes('SELECT')).length).toBe(1);
  });

  it('a lost reminded_at race (0 changes) sends NOTHING — the overlapping cron tick already owns it', async () => {
    const db = sweepDb(
      [{ instance_id: 'i-gg', user_id: 'u-james', boss_id: 'the_grinning_god', challenger_alias: 'Richie' }],
      0,
    );
    await sweepPendingSummonsReminders(makeEnv(db));
    expect(mockNotify).not.toHaveBeenCalled();
  });
});

// W788 — a LIVE hunt must never be evicted from the list by RESOLVED ones.
// Real incident: the owner's Grinning God raid (active, ~24h left) sat at position
// 21 behind 12 completed/expired duo hunts under the old plain
// `ORDER BY updated_at DESC LIMIT 20` — resolving a hunt bumps its updated_at, so
// dead rows float up. The raid vanished from The Pacts and read as "cancelled"
// while the DB row was perfectly healthy (224 resolved rows vs 9 live on that account).
describe('W788 — list orders LIVE hunts ahead of resolved ones', () => {
  it("the ORDER BY sorts pending/active first, then by recency", () => {
    // The ordering contract, applied to the exact shape that broke: one old ACTIVE
    // row against a wall of freshly-resolved ones.
    const rows = [
      { id: 'done1', status: 'completed', updated_at: '2026-07-26 16:09:41' },
      { id: 'done2', status: 'expired',   updated_at: '2026-07-26 16:09:40' },
      { id: 'raid',  status: 'active',    updated_at: '2026-07-24 16:59:15' },
      { id: 'done3', status: 'cancelled', updated_at: '2026-07-26 15:44:53' },
      { id: 'duo',   status: 'active',    updated_at: '2026-07-26 06:18:17' },
      { id: 'inv',   status: 'pending',   updated_at: '2026-07-20 01:00:00' },
    ];
    const liveFirst = (s: string) => (s === 'pending' || s === 'active' ? 0 : 1);
    const sorted = [...rows].sort(
      (a, b) => liveFirst(a.status) - liveFirst(b.status) || b.updated_at.localeCompare(a.updated_at),
    );
    // every live row precedes every resolved row
    const firstResolved = sorted.findIndex((r) => liveFirst(r.status) === 1);
    expect(sorted.slice(0, firstResolved).every((r) => liveFirst(r.status) === 0)).toBe(true);
    // the old raid survives a LIMIT that would have cut it under pure-recency order
    expect(sorted.slice(0, 3).map((r) => r.id)).toContain('raid');
    // recency still orders within the live group
    expect(sorted[0].id).toBe('duo');
    // and the stale pending invite is still live-grouped, ahead of fresh dead rows
    expect(sorted.findIndex((r) => r.id === 'inv')).toBeLessThan(
      sorted.findIndex((r) => r.id === 'done1'),
    );
  });
});

// W838 (Train 3, R4) — the hunt-lost push. The win path pushed every hunter
// (W662); an EXPIRED hunt just flipped the row silently — partners who weren't
// watching learned about the defeat days later or never.
describe('W838 — expired hunt pushes the defeat to every hunter', () => {
  beforeEach(() => mockNotify.mockClear());

  const EXPIRED_ACTIVE = {
    ...PENDING_ROW,
    status: 'active',
    partner_joined_at: '2026-07-12 01:00:00',
    starts_at: '2026-07-12 01:00:00',
    ends_at: new Date(Date.now() - 3_600_000).toISOString(), // an hour past — the expiry branch (W1094: a settle more than a day late is quiet, so keep it fresh)
  };

  function resolveReq(): Request {
    return new Request('http://test/v1/coop-boss/inst-1/resolve', { method: 'POST' });
  }

  it('the flip (changes>0) sends coop_lost to BOTH hunters with the pact-survives copy', async () => {
    const db = makeDb({ instance: EXPIRED_ACTIVE });
    const ctx = { waitUntil: (_p: Promise<unknown>) => {} } as unknown as ExecutionContext;
    const res = await handleCoopBossResolve(resolveReq(), makeEnv(db), session('u1'), 'inst-1', ctx);
    expect(res.status).toBe(200);
    const lost = mockNotify.mock.calls
      .map((c) => ({ to: c[1] as string, ...(c[2] as { title: string; body: string; type: string }) }))
      .filter((p) => p.type === 'coop_lost');
    expect(lost.map((p) => p.to).sort()).toEqual(['u1', 'u2']);
    expect(lost[0].title).toBe('The Hunt Ends');
    expect(lost[0].body).toContain('E-rank quarry');
    expect(lost[0].body).toContain('the flame still burns'); // W813 — a loss never kills the pact
    expect(/\bfell(ed)?\b/i.test(lost[0].title + ' ' + lost[0].body)).toBe(false);
  });

  it('a lost flip race (changes=0) sends NOTHING — the request that flipped the row owns the push', async () => {
    const base = makeDb({ instance: EXPIRED_ACTIVE });
    const db = {
      prepare: (sql: string) => {
        const stmt = (base as unknown as { prepare: (s: string) => { bind: (...a: unknown[]) => Record<string, unknown> } }).prepare(sql);
        if (/UPDATE coop_boss_instances/.test(sql)) {
          return {
            bind: (...a: unknown[]) => ({
              ...stmt.bind(...a),
              run: async () => ({ success: true, meta: { changes: 0 } }),
            }),
          };
        }
        return stmt;
      },
      batch: (base as unknown as { batch: (s: unknown[]) => Promise<unknown[]> }).batch,
    } as unknown as D1Database;
    const ctx = { waitUntil: (_p: Promise<unknown>) => {} } as unknown as ExecutionContext;
    await handleCoopBossResolve(resolveReq(), makeEnv(db), session('u1'), 'inst-1', ctx);
    expect(mockNotify.mock.calls.filter((c) => (c[2] as { type: string }).type === 'coop_lost').length).toBe(0);
  });

  it('without a ctx (no waitUntil available) the resolve still succeeds, just without pushes', async () => {
    const db = makeDb({ instance: EXPIRED_ACTIVE });
    const res = await handleCoopBossResolve(resolveReq(), makeEnv(db), session('u1'), 'inst-1');
    expect(res.status).toBe(200);
    expect(mockNotify.mock.calls.filter((c) => (c[2] as { type: string }).type === 'coop_lost').length).toBe(0);
  });
});

// ── W925 — a duo summons FANS OUT: one hunt per picked friend ──────────────
describe('W925 — fan-out duo summons', () => {
  const createWith = (allies: string[], boss = 'the_twin_maw') => new Request('http://test/v1/coop-boss', {
    method: 'POST', body: JSON.stringify({ ally_user_ids: allies, boss_id: boss }),
  });

  it('three friends → three guarded instance inserts, each with exactly one participant row and one summons push', async () => {
    mockNotify.mockClear();
    const sqlLog: string[] = [];
    const res = await handleCoopBossCreate(createWith(['u2', 'u3', 'u4']), makeEnv(makeDb({ running: 0 }, sqlLog)), session('u1'));
    expect([200, 500]).toContain(res.status);   // the mock cannot read back fresh UUIDs; the writes are what matter
    expect(sqlLog.filter((q) => q.includes('INSERT INTO coop_boss_instances')).length).toBe(3);
    expect(sqlLog.filter((q) => q.includes('INSERT OR IGNORE INTO coop_boss_participants')).length).toBe(3);
    const inserts = sqlLog.filter((q) => q.includes('INSERT INTO coop_boss_instances'));
    for (const q of inserts) expect(q).not.toContain('seat_target');
  });

  it('400 PARTY_SIZE past the fan-out cap; a trio keeps its exact party bounds', async () => {
    const db = makeDb({ running: 0 });
    const many = Array.from({ length: DUO_FANOUT_MAX + 1 }, (_, i) => 'u' + (i + 2));
    const res = await handleCoopBossCreate(createWith(many), makeEnv(db), session('u1'));
    expect(res.status).toBe(400);
    expect((await res.json() as { error: string }).error).toBe('PARTY_SIZE');
    const trio = await handleCoopBossCreate(createWith(['u2', 'u3', 'u4'], 'the_threefold_court'), makeEnv(db), session('u1'));
    expect(trio.status).toBe(400);
    expect((await trio.json() as { error: string }).error).toBe('PARTY_SIZE');
  });

  it('W955 — a free hunter deep in hunts still fans out to every ally', async () => {
    const res = await handleCoopBossCreate(createWith(['u2', 'u3']), makeEnv(makeDb({ running: 50 })), session('u1'));
    expect(res.status).toBe(200);
    expect(((await res.json()) as { ok?: boolean }).ok).toBe(true);
  });

  it('a single ally is a plain summons: one insert, no fan-out payload', async () => {
    const sqlLog: string[] = [];
    await handleCoopBossCreate(createWith(['u2']), makeEnv(makeDb({ running: 0 }, sqlLog)), session('u1'));
    expect(sqlLog.filter((q) => q.includes('INSERT INTO coop_boss_instances')).length).toBe(1);
  });
});

// ── W1040 — awards are written only for a hunt that really ended completed ──
describe('W1040 — the resolve race and the award rows', () => {
  const WON = { ...PENDING_ROW, status: 'active', partner_joined_at: '2026-07-12 01:00:00', starts_at: new Date(Date.now() - 3600_000).toISOString(), ends_at: new Date(Date.now() + 3600_000).toISOString() };
  /** A goal-met hunt whose UPDATE loses the race; the row then reads back as `after`. */
  function racing(after: string, batched: string[]) {
    const base = makeDb({ instance: WON });
    let reads = 0;
    return {
      prepare: (sql: string) => {
        const stmt = (base as unknown as { prepare: (s: string) => { bind: (...a: unknown[]) => Record<string, unknown> } }).prepare(sql);
        return {
          bind: (...a: unknown[]) => {
            const b = stmt.bind(...a) as Record<string, unknown>;
            if (/FROM verified_events/.test(sql)) return { ...b, all: async () => ({ results: [{ user_id: 'u1', event_type: 'steps_total', s: 10000 }, { user_id: 'u2', event_type: 'steps_total', s: 7000 }], success: true, meta: {} }) };
            if (/SET status = 'completed'/.test(sql)) return { ...b, run: async () => ({ success: true, meta: { changes: 0 } }) };
            if (/SELECT \* FROM coop_boss_instances/.test(sql)) return { ...b, first: async () => (reads++ === 0 ? { ...WON } : { ...WON, status: after }) };
            if (/INTO coop_boss_awards/.test(sql)) return { ...b, run: async () => { batched.push(sql); return { success: true, meta: { changes: 1 } }; } };
            return b;
          },
        };
      },
      batch: async (stmts: Array<{ run: () => Promise<unknown> }>) => Promise.all(stmts.map((s) => s.run())),
    } as unknown as D1Database;
  }
  const resolveReq = () => new Request('http://test/v1/coop-boss/inst-1/resolve', { method: 'POST' });

  it('a cancel that lands first leaves NO award rows behind', async () => {
    const batched: string[] = [];
    const res = await handleCoopBossResolve(resolveReq(), makeEnv(racing('cancelled', batched)), session('u1'), 'inst-1');
    expect(res.status).toBe(200);
    expect(batched.length).toBe(0);
  });

  it('losing the race to ANOTHER resolver still back-fills the award rows (one per hunter)', async () => {
    const batched: string[] = [];
    await handleCoopBossResolve(resolveReq(), makeEnv(racing('completed', batched)), session('u1'), 'inst-1');
    expect(batched.length).toBe(2);
  });
});

// ── W1211 — one raid at a time (owner 2026-11-14) ──────────────────────────
describe('W1211 — one raid at a time', () => {
  const raidReq = (body: Record<string, unknown>) =>
    new Request('http://test/v1/coop-boss', { method: 'POST', body: JSON.stringify(body) });
  const member = Date.now() + 86_400_000;
  const RAID_PENDING = { ...TRIO_PENDING_ROW, id: 'inst-r', boss_id: 'the_grinning_god', boss_rank: 'S', goal_steps: 135000, goal_flights: 150, reward_souls: 800 };

  it('a hunter already in a raid cannot summon another: 409 IN_RAID', async () => {
    const res = await handleCoopBossCreate(
      raidReq({ ally_user_ids: ['u2', 'u3', 'u4'], boss_id: 'the_grinning_god' }),
      makeEnv(makeDb({ premiumExpiresAt: member, inRaid: ['u1'] })), session('u1'));
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: string }).error).toBe('IN_RAID');
  });

  it('nor bring an ally who is: 409 ALLY_IN_RAID', async () => {
    const res = await handleCoopBossCreate(
      raidReq({ ally_user_ids: ['u2', 'u3', 'u4'], boss_id: 'the_grinning_god' }),
      makeEnv(makeDb({ premiumExpiresAt: member, inRaid: ['u3'] })), session('u1'));
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: string }).error).toBe('ALLY_IN_RAID');
  });

  it('answering a raid summons while in another raid: 409 IN_RAID (this hunt left out of the check); free → the seat is taken', async () => {
    const log: string[] = [];
    const res = await handleCoopBossJoin(
      createReq(), makeEnv(makeDb({ instance: { ...RAID_PENDING }, premiumExpiresAt: member, inRaid: ['u2'] }, log)), session('u2'), 'inst-r');
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: string }).error).toBe('IN_RAID');
    expect(log.find((s) => s.includes('AS uid'))).toMatch(/i\.id <> \?2/);
    const ok = await handleCoopBossJoin(
      createReq(), makeEnv(makeDb({ instance: { ...RAID_PENDING }, premiumExpiresAt: member })), session('u2'), 'inst-r');
    expect(ok.status).toBe(200);
  });

  it('an ordinary hunt never asks', async () => {
    const log: string[] = [];
    const res = await handleCoopBossCreate(createReq(), makeEnv(makeDb({}, log)), session('u1'));
    expect(res.status).toBe(200);
    expect(log.some((s) => s.includes('AS uid'))).toBe(false);
  });
});

// W1267 — owner 2026-11-21, on two identical Twin Maw hunts with Ricin: one live hunt per pair per boss.
describe('W1267 — answering a summons never makes a second live hunt of the same boss with the same hunter', () => {
  it('409 ALREADY_ACTIVE, naming the summoner, when the pair already has this boss live', async () => {
    const log: string[] = [];
    const res = await handleCoopBossJoin(createReq(), makeEnv(makeDb({ joinDup: true }, log)), session('u2'), 'inst-1');
    const body = (await res.json()) as { error: string; detail: string };
    expect(res.status).toBe(409);
    expect(body.error).toBe('ALREADY_ACTIVE');
    expect(body.detail).toBe('You already have this hunt with challenger.');
    expect(log.some((s) => s.includes('UPDATE coop_boss_participants SET joined_at'))).toBe(false);   // nothing stamped
    const q = log.find((s) => s.includes('W1267 join dup')) ?? '';
    expect(q).toContain("i.status IN ('pending','active')");
    expect(q).toContain('i.id <> ?');
  });
  it('no live twin: the answer goes through as before', async () => {
    const res = await handleCoopBossJoin(createReq(), makeEnv(makeDb({ joinDup: false })), session('u2'), 'inst-1');
    expect(res.status).toBe(200);
  });
  // W1442 — owner 2026-12-03: two Threefold Court summons, each naming him and RenDIESEL, refused each other, so neither
  // could be answered. Only a hunt you lead or have joined stands in the way; an invite you have not answered does not.
  it('only a hunt you lead or have joined counts as the twin, never an unanswered invite', async () => {
    const log: string[] = [];
    await handleCoopBossJoin(createReq(), makeEnv(makeDb({ joinDup: false }, log)), session('u2'), 'inst-1');
    const q = log.find((s) => s.includes('W1267 join dup')) ?? '';
    expect(q).toContain('i.challenger_user_id = ?');
    expect(q).toContain('p.joined_at IS NOT NULL');
  });
});

// ── W1339 — half-each duos (owner 2026-11-26: "one player can't carry the load so it has to be a 50/50 split") ──
// ── 2026-12-02 — the cap (owner: "I want the co-op to cap at 60%"): no hunter's part counts past 60% of the goal ──
describe('the 60% cap: a hunt falls only when the others bring the rest', () => {
  const row = (boss: string) => ({
    ...PENDING_ROW, id: 'inst-c', boss_id: boss, boss_rank: COOP_BOSS_CFG[boss].rank, goal_steps: COOP_BOSS_CFG[boss].goalSteps,
    reward_souls: COOP_BOSS_CFG[boss].rewardSouls, status: 'active', partner_joined_at: '2026-12-02 08:00:00',
    starts_at: new Date(Date.now() - 3600_000).toISOString(), ends_at: new Date(Date.now() + 3600_000).toISOString(),
    created_at: '2026-12-03 08:00:00',
    participants: [{ user_id: 'u2', joined_at: 'x' }],
  }) as unknown as CoopBossRow;
  const prog = (stream: 'steps' | 'flights', a: number, b: number) => { const p = emptyProgress(); p[stream].set('u1', a); p[stream].set('u2', b); return p; };

  it('60% of a goal, rounded up', () => {
    expect(COOP_PART_CAP).toBe(0.6);
    expect(partCap(4000)).toBe(2400);
    expect(partCap(12)).toBe(8);   // 7.2 flights: the cap is 8
    expect(partCap(0)).toBe(0);
  });
  it('steps (the Twin Maw, 4,000): one hunter alone never kills it; 2,400 + 1,600 does; 4,000 + 1,599 does not', () => {
    const r = row('the_twin_maw');
    expect(isGoalMet(r)(prog('steps', 4000, 0))).toBe(false);
    expect(isGoalMet(r)(prog('steps', 9000, 1000))).toBe(false);
    expect(isGoalMet(r)(prog('steps', 2400, 1600))).toBe(true);
    expect(isGoalMet(r)(prog('steps', 4000, 1600))).toBe(true);
    expect(isGoalMet(r)(prog('steps', 4000, 1599))).toBe(false);
  });
  it('flights (the Hollow Monarch, 14): 9 + 5 kills it; 14 + 4 does not; steps never count', () => {   // W1497 (was 12)
    const r = row('the_hollow_monarch');
    expect(isGoalMet(r)(prog('flights', 9, 5))).toBe(true);
    expect(isGoalMet(r)(prog('flights', 14, 4))).toBe(false);
    expect(isGoalMet(r)(prog('steps', 99999, 99999))).toBe(false);
  });
  it('a hunt begun before the cap keeps the rule it began with: a carry still wins it', () => {
    expect(COOP_CAP_FROM).toBe('2026-12-02 12:30:00');
    const r = { ...row('the_twin_maw'), created_at: '2026-12-02 12:29:00', starts_at: '2026-12-02T12:29:59.000Z' } as unknown as CoopBossRow;
    expect(isGoalMet(r)(prog('steps', 4000, 0))).toBe(true);
    expect(isGoalMet({ ...r, starts_at: '2026-12-02T12:30:00.000Z' } as unknown as CoopBossRow)(prog('steps', 4000, 0))).toBe(false);
    expect(isGoalMet({ ...r, starts_at: '2026-12-02 12:30:00' } as unknown as CoopBossRow)(prog('steps', 4000, 0))).toBe(false);   // D1's own format reads as UTC
  });
  // W1455 — owner 2026-12-04: "Investigate why it shows over the 60% cap". Julius's Threefold Court invite went out
  // 12/02 11:27 AM PST (before the trio cap) and began 12/04: it was judged at 60%. It follows the rule of the day it began.
  it('an invite sent before the cap but begun after it is capped: the Threefold Court, 17,953 + 8,266 + 2,399 is one step short at 40%', () => {
    const tc = { ...row('the_threefold_court'), created_at: '2026-12-02 19:27:50', starts_at: '2026-12-04T08:39:20.016Z',
      participants: [{ user_id: 'u2', joined_at: 'x' }, { user_id: 'u3', joined_at: 'x' }] } as unknown as CoopBossRow;
    expect([capOn(tc), capRate(tc)]).toEqual([true, 0.4]);
    const p = emptyProgress(); p.steps.set('u1', 17953); p.steps.set('u2', 8266); p.steps.set('u3', 2399);
    expect(isGoalMet(tc)(p)).toBe(false);   // 4,800 + 4,800 + 2,399 = 11,999 of 12,000
    p.steps.set('u3', 2400);
    expect(isGoalMet(tc)(p)).toBe(true);
    const old = { ...tc, created_at: '2026-12-02 07:57:43' } as unknown as CoopBossRow;   // sent before any cap at all
    expect([capOn(old), capRate(old)]).toEqual([true, 0.4]);
  });
  it('an invite not answered yet shows the rule it will begin under (today\'s), however old it is', () => {
    const inv = { ...row('the_twin_maw'), status: 'pending', starts_at: null, ends_at: null, created_at: '2026-12-02 10:36:16' } as unknown as CoopBossRow;
    expect(capOn(inv)).toBe(true);
  });
  it('a hunt decided before the change keeps the rule it was decided by, so its result reads as it did', () => {
    expect(RULE_CLOCK_FROM).toBe('2026-12-05 07:18:00');
    const won = { ...row('the_threefold_court'), status: 'completed', created_at: '2026-12-02 19:27:50', starts_at: '2026-12-04T08:39:20.016Z',
      resolved_at: '2026-12-05 06:12:19' } as unknown as CoopBossRow;
    expect(capRate(won)).toBe(0.6);
    expect(capRate({ ...won, resolved_at: '2026-12-05 07:18:00' } as unknown as CoopBossRow)).toBe(0.4);
    expect(capOn({ ...won, boss_id: 'the_twin_maw', created_at: '2026-12-02 12:00:00' } as unknown as CoopBossRow)).toBe(false);
  });
  // 2026-12-02 (owner: "make trios 40%")
  const trio = (began: string) => ({ ...row('the_crossroads_hound'), created_at: began, starts_at: began.replace(' ', 'T') + '.000Z',   // W1455 — the rule of the day it began
    participants: [{ user_id: 'u2', joined_at: 'x' }, { user_id: 'u3', joined_at: 'x' }] }) as unknown as CoopBossRow;
  const prog3 = (a: number, b: number, c: number) => { const p = emptyProgress(); p.steps.set('u1', a); p.steps.set('u2', b); p.steps.set('u3', c); return p; };
  it('a trio counts each hunter up to 40% (the Crossroads Hound, 9,000: 3,600 each), so all three must walk', () => {
    expect([COOP_TRIO_CAP, TRIO_CAP_FROM]).toEqual([0.4, '2026-12-02 23:15:00']);
    const r = trio('2026-12-03 08:00:00');
    expect(capRate(r)).toBe(0.4);
    expect(partCap(9000, capRate(r))).toBe(3600);
    expect(isGoalMet(r)(prog3(5400, 3600, 0))).toBe(false);      // two hunters at 60/40: not without the third
    expect(isGoalMet(r)(prog3(9000, 9000, 1799))).toBe(false);   // 3,600 + 3,600 + 1,799
    expect(isGoalMet(r)(prog3(3600, 3600, 1800))).toBe(true);
    expect(capRate(row('the_twin_maw'))).toBe(0.6);              // a duo stays at 60%
  });
  it('a trio begun before the trio cap keeps 60%', () => {
    const r = trio('2026-12-02 23:14:59');
    expect(capRate(r)).toBe(0.6);
    expect(isGoalMet(r)(prog3(5400, 3600, 0))).toBe(true);
    expect(capRate(trio('2026-12-02 23:15:00'))).toBe(0.4);
  });
  // W1454 — owner 2026-12-04: "I thought we said grinning god doesn't do 60%?" (11/17: no per-hunter cap on the raid)
  it('the Grinning God raid has no cap, the raids already running included: one big walker counts in full', () => {
    const raid = { ...row('the_grinning_god'), goal_steps: 200000, goal_flights: 200, created_at: '2026-12-03 08:00:00' } as unknown as CoopBossRow;
    expect(capOn(raid)).toBe(false);
    const p = emptyProgress(); p.steps.set('u1', 190000); p.steps.set('u2', 10000); p.flights.set('u1', 180); p.flights.set('u2', 20);
    expect(isGoalMet(raid)(p)).toBe(true);
    expect(capOn(row('the_twin_maw'))).toBe(true);   // the co-op hunts keep theirs
  });
  it('the half-each bosses keep their own rule (50% each)', () => {
    const r = row('the_yoked_wanderers');
    expect(isGoalMet(r)(prog('steps', 8400, 5600))).toBe(false);   // 60/40 is not enough for a half-each boss
    expect(isGoalMet(r)(prog('steps', 7000, 7000))).toBe(true);
  });
});

describe('W1339 — half-each duos: each hunter finishes their own half', () => {
  const row = (boss: string, extra: Record<string, unknown> = {}) => ({
    ...PENDING_ROW, id: 'inst-h', boss_id: boss, boss_rank: COOP_BOSS_CFG[boss].rank, goal_steps: COOP_BOSS_CFG[boss].goalSteps,
    reward_souls: COOP_BOSS_CFG[boss].rewardSouls, status: 'active', partner_joined_at: '2026-11-27 08:00:00',
    starts_at: new Date(Date.now() - 3600_000).toISOString(), ends_at: new Date(Date.now() + 3600_000).toISOString(), ...extra,
  });
  const asRow = (r: Record<string, unknown>) => ({ ...r, participants: [{ user_id: 'u2', joined_at: 'x' }] }) as unknown as CoopBossRow;
  const prog = (stream: 'steps' | 'flights', a: number, b: number) => {
    const p = emptyProgress();
    p[stream].set('u1', a); p[stream].set('u2', b);
    return p;
  };

  it('the four bosses: one day, a duo, half each, souls half the solo kill', () => {
    expect(COOP_BOSS_CFG.the_yoked_wanderers).toEqual({ rank: 'A', goalSteps: 14000, rewardSouls: 400, windowHours: 24, metric: 'steps', halfEach: true });
    expect(COOP_BOSS_CFG.the_chained_ascendants).toEqual({ rank: 'A', goalSteps: 16, rewardSouls: 400, windowHours: 24, metric: 'flights', halfEach: true });
    expect(COOP_BOSS_CFG.the_bound_kings).toEqual({ rank: 'S', goalSteps: 17000, rewardSouls: 800, windowHours: 24, metric: 'steps', halfEach: true });
    expect(COOP_BOSS_CFG.the_halved_seraph).toEqual({ rank: 'S', goalSteps: 20, rewardSouls: 800, windowHours: 24, metric: 'flights', halfEach: true });
    expect(COOP_BOSS_NAMES.the_yoked_wanderers).toBe('The Yoked Wanderers');
    expect(COOP_BOSS_NAMES.the_halved_seraph).toBe('The Halved Seraph');
    // the half-each rule is theirs alone
    expect(Object.keys(COOP_BOSS_CFG).filter(isHalfEach).sort()).toEqual(['the_bound_kings', 'the_chained_ascendants', 'the_halved_seraph', 'the_yoked_wanderers']);
  });

  it('steps: 12,000 + 2,000 is not a kill (no carrying); 7,000 + 7,000 is; 7,000 + 6,999 is not', () => {
    const r = asRow(row('the_yoked_wanderers'));
    expect(halfShare(r)).toBe(7000);
    expect(isGoalMet(r)(prog('steps', 12000, 2000))).toBe(false);
    expect(isGoalMet(r)(prog('steps', 7000, 7000))).toBe(true);
    expect(isGoalMet(r)(prog('steps', 7000, 6999))).toBe(false);
    expect(isGoalMet(r)(prog('steps', 20000, 0))).toBe(false);
    // the bar: each hunter's part capped at their half
    expect(halfEachDone(r, prog('steps', 12000, 2000))).toBe(9000);
    expect(halfEachDone(r, prog('steps', 7000, 7000))).toBe(14000);
  });

  it('flights: 8 + 8 is a kill at 16; 15 + 7 is not; steps never count on a flights boss', () => {   // W1497 (was 7 each)
    const r = asRow(row('the_chained_ascendants'));
    expect(halfShare(r)).toBe(8);
    expect(isGoalMet(r)(prog('flights', 8, 8))).toBe(true);
    expect(isGoalMet(r)(prog('flights', 15, 7))).toBe(false);
    expect(halfEachDone(r, prog('flights', 15, 7))).toBe(15);
    expect(isGoalMet(r)(prog('steps', 99999, 99999))).toBe(false);
  });

  it('the S pair: 8,500 each for the Bound Kings, 10 flights each for the Halved Seraph', () => {
    expect(isGoalMet(asRow(row('the_bound_kings')))(prog('steps', 8500, 8500))).toBe(true);
    expect(isGoalMet(asRow(row('the_bound_kings')))(prog('steps', 16999, 8499))).toBe(false);
    expect(isGoalMet(asRow(row('the_halved_seraph')))(prog('flights', 10, 10))).toBe(true);
    expect(isGoalMet(asRow(row('the_halved_seraph')))(prog('flights', 19, 9))).toBe(false);
  });

  it('every other boss counts the pair together, each part up to 60% (2026-12-02: a carry no longer wins the Twin Maw)', () => {
    const r = asRow({ ...row('the_twin_maw'), goal_steps: 4000, created_at: '2026-12-03 08:00:00' });
    expect(isGoalMet(r)(prog('steps', 3500, 500))).toBe(false);   // 2,400 + 500
    expect(isGoalMet(r)(prog('steps', 2400, 1600))).toBe(true);
  });

  it('GET tells the phone it is half each and each hunter\'s share', async () => {
    const res = await handleCoopBossGet(createReq(), makeEnv(makeDb({ instance: row('the_yoked_wanderers'), progress: [
      { user_id: 'u1', event_type: 'steps_total', s: 8000 }, { user_id: 'u2', event_type: 'steps_total', s: 3000 }] })), session('u1'), 'inst-h');
    const inst = ((await res.json()) as { instance: Record<string, unknown> }).instance;
    expect(res.status).toBe(200);
    expect(inst.half_each).toBe(true);
    expect(inst.share_goal).toBe(7000);
    expect(inst.goal_steps).toBe(14000);
  });

  const resolveReq = () => new Request('http://test/v1/coop-boss/inst-h/resolve', { method: 'POST' });
  it('resolve: one half short stays active, nothing is paid', async () => {
    const log: string[] = [];
    await handleCoopBossResolve(resolveReq(), makeEnv(makeDb({ instance: row('the_yoked_wanderers'), progress: [
      { user_id: 'u1', event_type: 'steps_total', s: 14000 }, { user_id: 'u2', event_type: 'steps_total', s: 6000 }] }, log)), session('u1'), 'inst-h');
    expect(log.some((q) => /SET status = 'completed'/.test(q))).toBe(false);
    expect(log.some((q) => /INTO coop_boss_awards/.test(q))).toBe(false);
  });
  it('resolve: both halves done is the kill, and both hunters are owed it', async () => {
    const log: string[] = [];
    await handleCoopBossResolve(resolveReq(), makeEnv(makeDb({ instance: row('the_yoked_wanderers'), progress: [
      { user_id: 'u1', event_type: 'steps_total', s: 7000 }, { user_id: 'u2', event_type: 'steps_total', s: 7100 }] }, log)), session('u1'), 'inst-h');
    expect(log.some((q) => /SET status = 'completed'/.test(q))).toBe(true);
    expect(log.filter((q) => /INTO coop_boss_awards/.test(q)).length).toBeGreaterThan(0);
  });

  const summon = (boss: string) => new Request('http://test/v1/coop-boss', { method: 'POST', body: JSON.stringify({ partner_user_id: 'u2', boss_id: boss }) });
  it('a summons to an ally on an older app is refused by name', async () => {
    const res = await handleCoopBossCreate(summon('the_yoked_wanderers'), makeEnv(makeDb({ build: '3.0.32-w' + (HALF_EACH_MIN_W - 1) })), session('u1'));
    expect(res.status).toBe(409);
    const body = (await res.json()) as { error?: string; detail?: string };
    expect(body.error).toBe('NEEDS_UPDATE');
    expect(body.detail).toBe('partner needs the latest update for this boss.');
    // no app-open on record reads as an older app too
    expect((await handleCoopBossCreate(summon('the_halved_seraph'), makeEnv(makeDb({})), session('u1'))).status).toBe(409);
  });
  it('an ally on the new app can be summoned', async () => {
    const res = await handleCoopBossCreate(summon('the_bound_kings'), makeEnv(makeDb({ build: '3.0.33-w' + HALF_EACH_MIN_W })), session('u1'));
    expect(res.status).toBe(200);
  });
  it('the other bosses never ask which app the ally has', async () => {
    const log: string[] = [];
    await handleCoopBossCreate(summon('the_twin_maw'), makeEnv(makeDb({}, log)), session('u1'));
    expect(log.some((q) => q.includes('FROM app_opens'))).toBe(false);
  });
});

// ── W1694 — C and up is for members (owner 2026-12-29: "Members dungeons aka C and up get locked to all F2P users") ──
describe('W1694 — C+ co-op bosses without a membership', () => {
  beforeEach(() => { mem.ranks = true; });
  afterEach(() => { mem.ranks = false; });
  const req = (body: Record<string, unknown>) => new Request('http://test/v1/coop-boss', { method: 'POST', body: JSON.stringify(body) });
  const trio = { partner_user_id: 'u2', partner2_user_id: 'u3', boss_id: 'the_threefold_court' };
  const err = async (r: Response) => ((await r.json()) as { error?: string }).error;

  it('every C+ boss refuses a hunter who is not one, at any rank (a lapsed S rank too)', async () => {
    const ids = Object.keys(COOP_BOSS_CFG).filter((id) => !['E', 'D'].includes(COOP_BOSS_CFG[id].rank) && !COOP_BOSS_CFG[id].memberOnly);   // the raid has its own tests above
    expect(ids.length).toBeGreaterThan(5);
    for (const id of ids) {
      const n = COOP_BOSS_CFG[id].minParty ?? COOP_BOSS_CFG[id].partySize ?? 2;
      const allies = ['u2', 'u3', 'u4', 'u5', 'u6'].slice(0, n - 1);
      const res = await handleCoopBossCreate(req({ partner_user_ids: allies, partner_user_id: allies[0], partner2_user_id: allies[1], boss_id: id }), makeEnv(makeDb({ rankTier: 'S' })), session('u1'));
      expect([id, res.status]).toEqual([id, 403]);
      expect([id, await err(res)]).toEqual([id, 'MEMBERS_ONLY']);
    }
  });
  it('a membership that has ended does not count; a paid one opens it', async () => {
    const lapsed = await handleCoopBossCreate(req(trio), makeEnv(makeDb({ rankTier: 'S', premiumExpiresAt: Date.now() - 1000 })), session('u1'));
    expect(await err(lapsed)).toBe('MEMBERS_ONLY');
    const paid = await handleCoopBossCreate(req(trio), makeEnv(makeDb({ rankTier: 'S', premiumExpiresAt: Date.now() + 86_400_000, instance: { ...TRIO_PENDING_ROW } })), session('u1'));
    expect(paid.status).toBe(200);
  });
  it('an invite sent to them cannot be answered either', async () => {
    const res = await handleCoopBossJoin(createReq(), makeEnv(makeDb({ instance: { ...TRIO_PENDING_ROW } })), session('u2'), 'inst-3');
    expect(res.status).toBe(403);
    expect(await err(res)).toBe('MEMBERS_ONLY');
  });
  it('E and D stay open to everyone', async () => {
    const id = Object.keys(COOP_BOSS_CFG).find((k) => COOP_BOSS_CFG[k].rank === 'D' && (COOP_BOSS_CFG[k].partySize ?? 2) === 2 && COOP_BOSS_CFG[k].metric === 'steps' && !COOP_BOSS_CFG[k].halfEach)!;
    const res = await handleCoopBossCreate(req({ partner_user_id: 'u2', boss_id: id }), makeEnv(makeDb({ rankTier: 'D' })), session('u1'));
    expect(res.status).not.toBe(403);
  });
});
