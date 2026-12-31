/**
 * public-achievement-events.test.ts — v3 Phase 1z.200.
 *
 * Covers POST validation matrix + UPSERT-style insert semantics,
 * plus GET friend-feed shape + privacy guarantees. Same hand-
 * rolled D1 mock pattern as the other handler tests.
 */
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import {
  handlePublicAchievementEventsPost,
  handleFriendsActivityGet,
  handleFeedLikePost,
} from './public-achievement-events';
import type { Env } from '../env';

interface CapturedCall { sql: string; binds: unknown[] }

const okRl   = { limit: async () => ({ success: true  }) };
const denyRl = { limit: async () => ({ success: false }) };

interface MakeDbOptions {
  /** Per-prepare changes flag — duplicate events return changes=0,
   * fresh events return changes=1. Falls back to all-inserts. */
  perInsertChanges?: number[];
  /** Rows returned by the friend-feed SELECT. */
  feedRows?: Array<Record<string, unknown>>;
  /** W1118 — rows returned by the every-hunter shadow SELECT; defaults to feedRows. */
  publicShadowRows?: Array<Record<string, unknown>>;
  /** W1220 — the viewer's accepted friends' user ids (the stranger check). */
  friendIds?: string[];
  /** W1229 — rows returned by the every-hunter mythic SELECT (?drops=1). */
  publicDropRows?: Array<Record<string, unknown>>;
}

function makeDb(opts: MakeDbOptions = {}) {
  const calls: CapturedCall[] = [];
  let insertIdx = 0;
  const db = {
    prepare: (sql: string) => ({
      bind: (...args: unknown[]) => {
        calls.push({ sql, binds: args });
        const isInsert = /INSERT INTO public_achievement_events/.test(sql);
        const isFeed   = /FROM public_achievement_events/.test(sql) && !isInsert;
        return {
          all:   async () => ({
            results: /AS fid/.test(sql) ? (opts.friendIds ?? []).map((fid) => ({ fid }))   // W1220
              : !isFeed ? [] : /e\.event_type = 'mythic_drop'/.test(sql) ? (opts.publicDropRows ?? []) /* W1229 */ : (/\(e\.event_type = 'shadow_drop' OR e\.client_event_id LIKE 'official:%'\)/.test(sql) && opts.publicShadowRows) || (opts.feedRows ?? []),
            success: true,
            meta: {},
          }),
          first: async () => null,
          run:   async () => {
            if (isInsert) {
              const changes = opts.perInsertChanges
                ? (opts.perInsertChanges[insertIdx] ?? 1)
                : 1;
              insertIdx++;
              return { success: true, meta: { changes } };
            }
            return { success: true, meta: { changes: 1 } };
          },
        };
      },
    }),
    _calls: () => calls,
  } as unknown as D1Database & { _calls: () => CapturedCall[] };
  return db;
}

function makeEnv(db: D1Database, opts: { rlWrite?: typeof okRl; rlRead?: typeof okRl } = {}): Env {
  return {
    DB: db,
    JWT_SIGNING_KEY: 'unused',
    APPLE_BUNDLE_ID: 'com.goallearner.awakened',
    APPLE_TEAM_ID:   'LK8FVGBQPL',
    RL_AUTH_VERIFY: okRl,
    RL_LEADERBOARD_SUBMIT: okRl,
    RL_LEADERBOARD_TOP: okRl,
    RL_ACCOUNT_DELETE: okRl,
    RL_USER_STATE_GET: okRl,
    RL_USER_STATE_POST: okRl,
    RL_FRIENDS_READ: okRl,
    RL_FRIENDS_WRITE: okRl,
    RL_DUELS_WRITE: okRl,
    RL_USER_ACCOLADES_READ: okRl,
    RL_LEADERBOARD_HOF: okRl,
    RL_LEADERBOARD_STEP_100K_CLUB: okRl,
    RL_PUBLIC_PROFILE_WRITE: okRl,
    RL_PUBLIC_EVENTS_WRITE: opts.rlWrite ?? okRl,
    RL_PUBLIC_EVENTS_READ:  opts.rlRead  ?? okRl,
  } as unknown as Env;
}

const session = { userId: 'user-abc', alias: 'Richie' };

function makeReq(body: unknown): Request {
  return new Request('https://example.com/v1/users/me/public-achievement-events', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const NOW_UTC = Date.UTC(2026, 4, 29, 17, 42, 0);
const NOW_ISO = new Date(NOW_UTC).toISOString();

const VALID_BOSS_KILL = {
  eventType:       'boss_kill',
  eventKey:        'glass_strider',
  eventLabel:      'defeated The Glass Strider',
  eventValue:      4,
  rarity:          'D',
  clientEventId:   'boss_kill:glass_strider:4',
  clientCreatedAt: NOW_ISO,
};

const VALID_RANK_UP = {
  eventType:       'rank_up',
  eventKey:        'D_II',
  eventLabel:      'reached D II',
  eventValue:      1_001_001_500,
  rarity:          null,
  clientEventId:   'rank_up:D_II',
  clientCreatedAt: NOW_ISO,
};

const VALID_STEP_BUCKET = {
  eventType:       'step_milestone_bucket',
  eventKey:        '10k',
  eventLabel:      'crossed 10,000 steps today',
  eventValue:      10000,
  rarity:          null,
  clientEventId:   'step_milestone_bucket:2026-05-29:10k',
  clientCreatedAt: NOW_ISO,
};

// v3 Phase 1z.223A — fixed canonical ultra-rare drop payload.
// Every field except clientEventId/clientCreatedAt is hard-pinned.
// Note: clientEventId intentionally does NOT contain a card slug
// or card name. The real client builds it from a sanitized hash
// or timestamp, never the item identity, so a card_id slug never
// reaches the backend even via the idempotency key.
const VALID_ULTRA_RARE_DROP = {
  eventType:       'ultra_rare_drop',
  eventKey:        'ultra_rare',
  eventLabel:      'looted an ultra-rare item',
  eventValue:      null,
  rarity:          null,
  clientEventId:   'ultra_rare:2026-05-31T19-28-00:n1',
  clientCreatedAt: NOW_ISO,
};

// v3 Phase 1z.226A — fixed canonical rare-tier drop payload.
// W1093 — a shadow joining the army: boss id key, named label, pinned clientEventId.
const VALID_SHADOW_DROP = {
  eventType:       'shadow_drop',
  eventKey:        'the_footsore_herald',
  eventLabel:      'claimed the Shadow of The Footsore Herald',
  eventValue:      null,
  rarity:          null,
  clientEventId:   'shadow:the_footsore_herald',
  clientCreatedAt: NOW_ISO,
};

const VALID_RARE_ITEM_DROP = {
  eventType:       'rare_item_drop',
  eventKey:        'rare',
  eventLabel:      'found a rare item',
  eventValue:      null,
  rarity:          null,
  clientEventId:   'rare:2026-05-31T19-30-00:n1',
  clientCreatedAt: NOW_ISO,
};

// v3 Phase 1z.226A — 100K Step Club accolade unlock payload.
const VALID_STEP_100K_CLUB = {
  eventType:       'step_100k_club_unlocked',
  eventKey:        'step_100k_club',
  eventLabel:      'joined the 100K Step Club',
  eventValue:      100000,
  rarity:          null,
  clientEventId:   'step_100k_club:2026-W22',
  clientCreatedAt: NOW_ISO,
};

// v3 Phase 1z.226A — verified streak 30-day band payload.
const VALID_VERIFIED_STREAK_30 = {
  eventType:       'verified_streak',
  eventKey:        'verified_streak:30',
  eventLabel:      'reached a 30-day verified streak',
  eventValue:      30,
  rarity:          null,
  clientEventId:   'verified_streak:30:2026-05-31',
  clientCreatedAt: NOW_ISO,
};

// v3 Phase 1z.256 — canonical verified workout payload. Label is
// the single fixed string, key is date-scoped. Carries no
// HealthKit detail (no type, no duration, no calories, no HR).
const VALID_VERIFIED_WORKOUT = {
  eventType:       'verified_workout',
  eventKey:        'verified_workout:2026-05-31',
  eventLabel:      'completed a verified workout',
  eventValue:      null,
  rarity:          null,
  clientEventId:   'verified_workout:2026-05-31',
  clientCreatedAt: NOW_ISO,
};

// W469 — canonical Perfect Day milestone payload (30-day band). Label / key /
// clientEventId are all server-anchored per band; clientEventId is pinned to
// "perfect_day:<band>" (once-ever per user via UNIQUE), so unlike the
// date-suffixed verified_streak it carries NO date. Privacy-safe — only the
// streak day count travels, never a habit name or completion detail.
const VALID_PERFECT_DAY_30 = {
  eventType:       'perfect_day',
  eventKey:        'perfect_day:30',
  eventLabel:      'sealed a 30-day Perfect streak',
  eventValue:      30,
  rarity:          null,
  clientEventId:   'perfect_day:30',
  clientCreatedAt: NOW_ISO,
};

// W258 — canonical Arena-title payload. Label is server-anchored per title id;
// clientEventId pinned to "arena_title:<id>" (once-ever per user via UNIQUE).
const VALID_ARENA_TITLE = {
  eventType:       'arena_title_earned',
  eventKey:        'asc_duelist',
  eventLabel:      'earned the title "Reaver"',
  eventValue:      null,
  rarity:          null,
  clientEventId:   'arena_title:asc_duelist',
  clientCreatedAt: NOW_ISO,
};

// v3 Phase 1z.256 — canonical verified sleep ≥ 7h payload. Label
// uses the threshold word ("over 7 hours"); the value is null so
// exact sleep duration cannot ride along.
const VALID_VERIFIED_SLEEP_7H = {
  eventType:       'verified_sleep_7h',
  eventKey:        'verified_sleep_7h:2026-05-31',
  eventLabel:      'slept over 7 hours last night',
  eventValue:      null,
  rarity:          null,
  clientEventId:   'verified_sleep_7h:2026-05-31',
  clientCreatedAt: NOW_ISO,
};

// v3 Phase 1z.256 — canonical bucketed flights milestone payload
// for the 10-flight bucket. Label, key, and value all carry the
// bucket; the validator cross-checks that the trio agrees.
function makeFlightsBucketPayload(bucket: 10 | 25 | 50 | 100) {
  return {
    eventType:       'flights_milestone_bucket',
    eventKey:        `flights_milestone_bucket:2026-05-31:${bucket}`,
    eventLabel:      `climbed ${bucket} flights today`,
    eventValue:      bucket,
    rarity:          null,
    clientEventId:   `flights_milestone_bucket:2026-05-31:${bucket}`,
    clientCreatedAt: NOW_ISO,
  };
}
const VALID_FLIGHTS_BUCKET_10 = makeFlightsBucketPayload(10);

describe('POST /v1/users/me/public-achievement-events — validation (1z.200)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(NOW_UTC));
  });
  afterEach(() => { vi.useRealTimers(); });

  it('rate-limits before touching DB', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [VALID_BOSS_KILL] }),
      makeEnv(db, { rlWrite: denyRl }),
      session,
    );
    expect(res.status).toBe(429);
    expect(db._calls().length).toBe(0);
  });

  it('rejects malformed JSON body', async () => {
    const db = makeDb();
    const req = new Request('https://example.com/v1/users/me/public-achievement-events', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: 'not json',
    });
    const res = await handlePublicAchievementEventsPost(req, makeEnv(db), session);
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_BODY');
  });

  it('rejects missing events array', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(makeReq({}), makeEnv(db), session);
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_BODY');
  });

  it('rejects empty batch', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(makeReq({ events: [] }), makeEnv(db), session);
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_BATCH_SIZE');
  });

  it('rejects batch larger than 10', async () => {
    const db = makeDb();
    const events = Array.from({ length: 11 }, () => VALID_BOSS_KILL);
    const res = await handlePublicAchievementEventsPost(makeReq({ events }), makeEnv(db), session);
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_BATCH_SIZE');
  });

  // v3 Phase 1z.223A — ultra_rare_drop is now an ALLOWED type but
  // with the strictest validation in the handler. Label, key,
  // value, and rarity are all hard-pinned; only clientEventId and
  // clientCreatedAt are free-form. The point of this event class
  // is to surface "something rare happened" to the friend feed
  // WITHOUT leaking item identity, pity counter state, or build
  // direction. The card/item name MUST stay client-side only.
  it('accepts a valid canonical ultra_rare_drop', async () => {
    const db = makeDb({ perInsertChanges: [1] });
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [VALID_ULTRA_RARE_DROP] }),
      makeEnv(db),
      session,
    );
    expect(res.status).toBe(200);
    const json = await res.json() as { ok: boolean; insertedCount: number };
    expect(json.ok).toBe(true);
    expect(json.insertedCount).toBe(1);
    const calls = db._calls();
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.sql).toMatch(/INSERT INTO public_achievement_events/);
    // Bind position 4 = eventLabel; must be the exact canonical
    // privacy-safe string. No card/item name leaked.
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[4]).toBe('looted an ultra-rare item');
    // Bind position 3 = eventKey; must be the fixed allowlist
    // value, not a card_id or item slug.
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[3]).toBe('ultra_rare');
    // Bind position 5 = eventValue; null for this event type.
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[5]).toBeNull();
    // Bind position 6 = rarity; null for this event type so the
    // existing boss-rank semantic on `rarity` stays clean.
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[6]).toBeNull();
  });

  it('rejects ultra_rare_drop with an exact card/item name in the label', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_ULTRA_RARE_DROP, eventLabel: 'looted Crown of Deep Rest' }] }),
      makeEnv(db),
      session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_LABEL');
  });

  it('rejects ultra_rare_drop with a misspelled / unhyphenated label', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_ULTRA_RARE_DROP, eventLabel: 'looted an ultra rare item' }] }),
      makeEnv(db),
      session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_LABEL');
  });

  it('rejects ultra_rare_drop with a capitalized label', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_ULTRA_RARE_DROP, eventLabel: 'Looted an ultra-rare item' }] }),
      makeEnv(db),
      session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_LABEL');
  });

  it('rejects ultra_rare_drop with trailing whitespace in the label', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_ULTRA_RARE_DROP, eventLabel: 'looted an ultra-rare item ' }] }),
      makeEnv(db),
      session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_LABEL');
  });

  it('rejects ultra_rare_drop with a card_id in eventKey', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_ULTRA_RARE_DROP, eventKey: 'crown_of_deep_rest' }] }),
      makeEnv(db),
      session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_KEY');
  });

  it('rejects ultra_rare_drop with a non-null eventValue', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_ULTRA_RARE_DROP, eventValue: 1 }] }),
      makeEnv(db),
      session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_VALUE');
  });

  it('rejects ultra_rare_drop with a non-null rarity', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_ULTRA_RARE_DROP, rarity: 'S+' }] }),
      makeEnv(db),
      session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_RARITY');
  });

  it('does not bind metadata_json or card/item identity for ultra_rare_drop', async () => {
    const db = makeDb({ perInsertChanges: [1] });
    await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_ULTRA_RARE_DROP, cardId: 'crown_of_deep_rest', cardName: 'Crown of Deep Rest', metadata: { secret: 'leak' } }] }),
      makeEnv(db),
      session,
    );
    const calls = db._calls();
    const insert = calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]!;
    // 10 fixed binds — no slot ever holds card_id / card_name /
    // arbitrary client metadata.
    expect(insert.binds.length).toBe(10);
    const joined = insert.binds.map(b => String(b)).join('|');
    expect(joined).not.toContain('crown_of_deep_rest');
    expect(joined).not.toContain('Crown of Deep Rest');
    expect(joined).not.toContain('leak');
    expect(joined).not.toContain('secret');
  });

  it('rejects card_drop event type', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_BOSS_KILL, eventType: 'card_drop' }] }),
      makeEnv(db),
      session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_TYPE');
  });

  it('rejects sleep_quality_7h event type', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_BOSS_KILL, eventType: 'sleep_quality_7h' }] }),
      makeEnv(db),
      session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_TYPE');
  });

  it('rejects habit_streak event type', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_BOSS_KILL, eventType: 'habit_streak' }] }),
      makeEnv(db),
      session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_TYPE');
  });

  it('rejects friend_added event type', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_BOSS_KILL, eventType: 'friend_added' }] }),
      makeEnv(db),
      session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_TYPE');
  });

  it('rejects exact step label "crossed 15,319 steps today"', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_STEP_BUCKET,
        eventLabel: 'crossed 15,319 steps today',
        eventValue: 15319,
      }] }),
      makeEnv(db),
      session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_LABEL');
  });

  it('rejects step bucket with non-allowlisted value', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_STEP_BUCKET, eventLabel: 'crossed 10,000 steps today', eventValue: 12345 }] }),
      makeEnv(db),
      session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_VALUE');
  });

  it('rejects boss_kill with free-text label', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_BOSS_KILL, eventLabel: 'definitely defeated something' }] }),
      makeEnv(db),
      session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_LABEL');
  });

  it('rejects boss_kill with invalid rarity', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_BOSS_KILL, rarity: 'Z' }] }),
      makeEnv(db),
      session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_RARITY');
  });

  it('rejects rank_up with rarity set', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_RANK_UP, rarity: 'D' }] }),
      makeEnv(db),
      session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_RARITY');
  });

  it('rejects rank_up with bad label', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_RANK_UP, eventLabel: 'reached SS+' }] }),
      makeEnv(db),
      session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_LABEL');
  });

  it('rejects clientCreatedAt older than 7 days', async () => {
    const db = makeDb();
    const oldIso = new Date(NOW_UTC - 8 * 24 * 60 * 60 * 1000).toISOString();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_BOSS_KILL, clientCreatedAt: oldIso }] }),
      makeEnv(db),
      session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('EVENT_STALE');
  });

  it('rejects clientCreatedAt more than 5 minutes in future', async () => {
    const db = makeDb();
    const futureIso = new Date(NOW_UTC + 10 * 60 * 1000).toISOString();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_BOSS_KILL, clientCreatedAt: futureIso }] }),
      makeEnv(db),
      session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('EVENT_FUTURE');
  });

  it('rejects bad clientEventId character set', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_BOSS_KILL, clientEventId: 'has spaces!' }] }),
      makeEnv(db),
      session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_CLIENT_EVENT_ID');
  });

  it('rejects bad eventKey character set', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_BOSS_KILL, eventKey: 'has spaces' }] }),
      makeEnv(db),
      session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_KEY');
  });

  it('ignores arbitrary client metadata (no metadata stored)', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_BOSS_KILL, metadata: { secret: 'leak' } }] }),
      makeEnv(db),
      session,
    );
    expect(res.status).toBe(200);
    const calls = db._calls();
    // SQL hardcodes metadata_json = NULL in the INSERT; no client
    // metadata is ever bound. The bind list has 10 positions; the
    // INSERT uses 10 ? placeholders for non-metadata fields.
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds.length).toBe(10);
  });

  it('inserts a valid boss_kill and returns insertedCount=1', async () => {
    const db = makeDb({ perInsertChanges: [1] });
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [VALID_BOSS_KILL] }),
      makeEnv(db),
      session,
    );
    expect(res.status).toBe(200);
    const json = await res.json() as { ok: boolean; insertedCount: number; duplicateCount: number };
    expect(json.ok).toBe(true);
    expect(json.insertedCount).toBe(1);
    expect(json.duplicateCount).toBe(0);
    const calls = db._calls();
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.sql).toMatch(/INSERT INTO public_achievement_events/);
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.sql).toMatch(/ON CONFLICT\(user_id, client_event_id\) DO NOTHING/);
    // Binds: id, user_id, type, key, label, value, rarity, cliId,
    // cliAt, serverAt.
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[1]).toBe('user-abc');
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[2]).toBe('boss_kill');
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[3]).toBe('glass_strider');
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[4]).toBe('defeated The Glass Strider');
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[5]).toBe(4);
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[6]).toBe('D');
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[7]).toBe('boss_kill:glass_strider:4');
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[8]).toBe(NOW_ISO);
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[9]).toBe(NOW_UTC);
  });

  it('inserts a valid rank_up', async () => {
    const db = makeDb({ perInsertChanges: [1] });
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [VALID_RANK_UP] }),
      makeEnv(db),
      session,
    );
    expect(res.status).toBe(200);
    const json = await res.json() as { insertedCount: number };
    expect(json.insertedCount).toBe(1);
  });

  it('inserts a valid step_milestone_bucket', async () => {
    const db = makeDb({ perInsertChanges: [1] });
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [VALID_STEP_BUCKET] }),
      makeEnv(db),
      session,
    );
    expect(res.status).toBe(200);
    const json = await res.json() as { insertedCount: number };
    expect(json.insertedCount).toBe(1);
  });

  it('duplicate insert returns duplicateCount=1, insertedCount=0', async () => {
    // Two events; the second is a duplicate (changes=0 on the
    // second insert).
    const db = makeDb({ perInsertChanges: [1, 0] });
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [VALID_BOSS_KILL, VALID_BOSS_KILL] }),
      makeEnv(db),
      session,
    );
    expect(res.status).toBe(200);
    const json = await res.json() as { insertedCount: number; duplicateCount: number };
    expect(json.insertedCount).toBe(1);
    expect(json.duplicateCount).toBe(1);
  });

  it('one invalid event in batch rejects the whole batch', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [VALID_BOSS_KILL, { ...VALID_BOSS_KILL, eventType: 'sleep_quality_7h' }] }),
      makeEnv(db),
      session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_TYPE');
    // No inserts should have run.
    expect(db._calls().length).toBe(0);
  });

  // ── v3 Phase 1z.226A — three new generic public event types ──
  //
  // Each new type follows the same hard-pinned validation posture
  // as ultra_rare_drop (1z.223A): label / key / value are fixed
  // canonical strings/integers; the client can only vary
  // clientEventId and clientCreatedAt. Item names, card identity,
  // habit names, and habit categories are all rejected. Existing
  // private types stay rejected.

  // — rare_item_drop —
  // W1093
  it('accepts a shadow_drop with the boss id as key and the pinned clientEventId', async () => {
    const db = makeDb({ perInsertChanges: [1] });
    const res = await handlePublicAchievementEventsPost(makeReq({ events: [VALID_SHADOW_DROP] }), makeEnv(db), session);
    expect(res.status).toBe(200);
    const ins = db._calls().filter((c) => !/^SELECT COUNT/.test(c.sql))[0]!;
    expect(ins.binds[3]).toBe('the_footsore_herald');
    expect(ins.binds[4]).toBe('claimed the Shadow of The Footsore Herald');
    expect(ins.binds[5]).toBeNull();
    expect(ins.binds[6]).toBeNull();
  });
  // W1117 — the one solo boss with a comma in his name
  it('accepts the kill and the shadow of Erebus, the Shadow Sovereign in one batch', async () => {
    const db = makeDb({ perInsertChanges: [1, 1] });
    const res = await handlePublicAchievementEventsPost(makeReq({ events: [
      { ...VALID_BOSS_KILL, eventKey: 'erebus_the_shadow_sovereign', eventLabel: 'defeated Erebus, the Shadow Sovereign', rarity: 'S' },
      { ...VALID_SHADOW_DROP, eventKey: 'erebus_the_shadow_sovereign', eventLabel: 'claimed the Shadow of Erebus, the Shadow Sovereign', clientEventId: 'shadow:erebus_the_shadow_sovereign' },
    ] }), makeEnv(db), session);
    expect(res.status).toBe(200);
  });
  it('rejects a shadow_drop whose label is not "claimed the Shadow of <boss>", whose key is not a boss id, or whose clientEventId is not pinned', async () => {
    const bad = [
      { ...VALID_SHADOW_DROP, eventLabel: 'claimed Crown of Deep Rest' },
      { ...VALID_SHADOW_DROP, eventKey: 'The Footsore Herald' },
      { ...VALID_SHADOW_DROP, clientEventId: 'shadow:2026-10-25:n1' },
      // W1118 — it reaches every hunter, so no words of the client's own ride on it
      { ...VALID_SHADOW_DROP, eventLabel: 'claimed the Shadow of Anything A Client Likes' },
      { ...VALID_SHADOW_DROP, eventLabel: 'claimed the Shadow of The Steel Wolf' },   // another boss's name
      { ...VALID_SHADOW_DROP, eventKey: 'made_up_boss', clientEventId: 'shadow:made_up_boss' },
      { ...VALID_SHADOW_DROP, eventKey: 'constructor', clientEventId: 'shadow:constructor' },
      { ...VALID_SHADOW_DROP, eventValue: 3 },
      { ...VALID_SHADOW_DROP, rarity: 'E' },
    ];
    for (const ev of bad) {
      const res = await handlePublicAchievementEventsPost(makeReq({ events: [ev] }), makeEnv(makeDb()), session);
      expect(res.status).toBe(400);
    }
  });

  // W1229 — a mythic weapon's drop, announced to every hunter
  const VALID_MYTHIC_DROP = {
    eventType: 'mythic_drop', eventKey: 'nightfall_blade', eventLabel: 'found Nightfall, Blade of the Shadow Sovereign',
    eventValue: null, rarity: null, clientEventId: 'mythic:ab12cd34', clientCreatedAt: NOW_ISO,
  };
  it('W1229 — accepts a mythic_drop for each of the three mythic weapons, named exactly', async () => {
    const all = [
      VALID_MYTHIC_DROP,
      { ...VALID_MYTHIC_DROP, eventKey: 'reverie_staff', eventLabel: 'found Reverie, Staff of the Dreaming Court', clientEventId: 'mythic:x1y2z3' },
      { ...VALID_MYTHIC_DROP, eventKey: 'vigil_bow', eventLabel: 'found Vigil, Bow of the Sleepless Watch', clientEventId: 'mythic:q9w8e7' },
      { ...VALID_MYTHIC_DROP, eventKey: 'sunbreaker_mantle', eventLabel: 'found Sunbreaker, Mantle of the Myrmidon King', clientEventId: 'mythic:s1u2n3' },   // W1705
    ];
    const db = makeDb({ perInsertChanges: [1, 1, 1, 1] });
    const res = await handlePublicAchievementEventsPost(makeReq({ events: all }), makeEnv(db), session);
    expect(res.status).toBe(200);
    const ins = db._calls().filter((c) => /INSERT INTO public_achievement_events/.test(c.sql));
    expect(ins.map((c) => c.binds[3])).toEqual(['nightfall_blade', 'reverie_staff', 'vigil_bow', 'sunbreaker_mantle']);
    expect(ins.map((c) => c.binds[5])).toEqual([null, null, null, null]);
    expect(ins.map((c) => c.binds[6])).toEqual([null, null, null, null]);
  });
  it('W1229 — rejects a mythic_drop that names another item, a made-up id, free words or an unpinned clientEventId', async () => {
    const bad = [
      { ...VALID_MYTHIC_DROP, eventLabel: 'found Vigil, Bow of the Sleepless Watch' },   // another mythic's name
      { ...VALID_MYTHIC_DROP, eventLabel: 'found Crown of Eternal Night' },
      { ...VALID_MYTHIC_DROP, eventLabel: 'found the best sword ever' },
      { ...VALID_MYTHIC_DROP, eventKey: 'crown_of_eternal_night', eventLabel: 'found Crown of Eternal Night' },
      { ...VALID_MYTHIC_DROP, eventKey: 'constructor' },
      { ...VALID_MYTHIC_DROP, clientEventId: 'ultra_rare:ab12cd34' },
      { ...VALID_MYTHIC_DROP, clientEventId: 'mythic:' },
      { ...VALID_MYTHIC_DROP, eventValue: 1 },
      { ...VALID_MYTHIC_DROP, rarity: 'mythic' },
    ];
    for (const ev of bad) {
      const res = await handlePublicAchievementEventsPost(makeReq({ events: [ev] }), makeEnv(makeDb()), session);
      expect(res.status).toBe(400);
    }
  });

  it('accepts a valid canonical rare_item_drop', async () => {
    const db = makeDb({ perInsertChanges: [1] });
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [VALID_RARE_ITEM_DROP] }),
      makeEnv(db), session,
    );
    expect(res.status).toBe(200);
    const calls = db._calls();
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[3]).toBe('rare');
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[4]).toBe('found a rare item');
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[5]).toBeNull();
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[6]).toBeNull();
  });

  it('rejects rare_item_drop with an exact item name in the label', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_RARE_ITEM_DROP, eventLabel: 'found Dream-Woven Hood' }] }),
      makeEnv(db), session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_LABEL');
  });

  it('rejects rare_item_drop with a "found a common item" label', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_RARE_ITEM_DROP, eventLabel: 'found a common item' }] }),
      makeEnv(db), session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_LABEL');
  });

  it('rejects rare_item_drop with a card-slug eventKey', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_RARE_ITEM_DROP, eventKey: 'dream_woven_hood' }] }),
      makeEnv(db), session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_KEY');
  });

  // W1307 — owner 2026-11-24: "it would give hunters more information as they play the game". A rare past its cap
  // is sold on the spot; its post carries the souls, a whole number, and nothing else.
  it('W1307 — rare_item_drop takes the souls a capped rare sold for, and nothing else', async () => {
    const db = makeDb({ perInsertChanges: [1] });
    const ok = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_RARE_ITEM_DROP, eventValue: 450 }] }),
      makeEnv(db), session,
    );
    expect(ok.status).toBe(200);
    const ins = db._calls().filter((c) => !/^SELECT COUNT/.test(c.sql))[0]!;
    expect(ins.binds[4]).toBe('found a rare item');
    expect(ins.binds[5]).toBe(450);
    for (const bad of [0, -5, 1.5, '450', 100001]) {
      const res = await handlePublicAchievementEventsPost(
        makeReq({ events: [{ ...VALID_RARE_ITEM_DROP, eventValue: bad }] }),
        makeEnv(makeDb()), session,
      );
      expect(res.status, String(bad)).toBe(400);
      expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_VALUE');
    }
  });

  it('rejects rare_item_drop with non-null rarity', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_RARE_ITEM_DROP, rarity: 'rare' }] }),
      makeEnv(db), session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_RARITY');
  });

  it('still rejects the local-only card_drop type (rare_item_drop is the only public drop variant for non-ultra)', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_RARE_ITEM_DROP, eventType: 'card_drop' }] }),
      makeEnv(db), session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_TYPE');
  });

  // — step_100k_club_unlocked —
  // W1199 — the server announces the 100K Step Club itself once the week is official (lib/fame-posts.ts):
  // a phone's own post still validates, is acknowledged (so old builds stop retrying), and is not stored.
  it('a valid canonical step_100k_club_unlocked from a phone is acknowledged and dropped (W1199)', async () => {
    const db = makeDb({ perInsertChanges: [1] });
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [VALID_STEP_100K_CLUB] }),
      makeEnv(db), session,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { insertedCount: number; duplicateCount: number };
    expect(body).toMatchObject({ insertedCount: 0, duplicateCount: 1 });
    expect(db._calls().some((c) => /INSERT INTO public_achievement_events/.test(c.sql))).toBe(false);
  });

  it('rejects step_100k_club_unlocked with a 50K Step Club label', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_STEP_100K_CLUB, eventLabel: 'joined the 50K Step Club' }] }),
      makeEnv(db), session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_LABEL');
  });

  it('rejects step_100k_club_unlocked with a step-milestone-style label', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_STEP_100K_CLUB, eventLabel: 'crossed 100,000 steps today' }] }),
      makeEnv(db), session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_LABEL');
  });

  it('rejects step_100k_club_unlocked with a different eventKey', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_STEP_100K_CLUB, eventKey: 'club' }] }),
      makeEnv(db), session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_KEY');
  });

  it('rejects step_100k_club_unlocked with eventValue != 100000', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_STEP_100K_CLUB, eventValue: 50000 }] }),
      makeEnv(db), session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_VALUE');
  });

  it('rejects step_100k_club_unlocked with non-null rarity', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_STEP_100K_CLUB, rarity: 'S+' }] }),
      makeEnv(db), session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_RARITY');
  });

  // — verified_streak —
  for (const band of [7, 14, 30, 100, 365]) {
    it(`accepts verified_streak band ${band}`, async () => {
      const db = makeDb({ perInsertChanges: [1] });
      const res = await handlePublicAchievementEventsPost(
        makeReq({ events: [{
          eventType:       'verified_streak',
          eventKey:        'verified_streak:' + band,
          eventLabel:      `reached a ${band}-day verified streak`,
          eventValue:      band,
          rarity:          null,
          clientEventId:   'verified_streak:' + band + ':2026-05-31',
          clientCreatedAt: NOW_ISO,
        }] }),
        makeEnv(db), session,
      );
      expect(res.status).toBe(200);
      const calls = db._calls();
      expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[3]).toBe('verified_streak:' + band);
      expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[4]).toBe(`reached a ${band}-day verified streak`);
      expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[5]).toBe(band);
      expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[6]).toBeNull();
    });
  }

  it('rejects verified_streak with non-allowed band 5', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_VERIFIED_STREAK_30,
        eventKey:   'verified_streak:5',
        eventLabel: 'reached a 5-day verified streak',
        eventValue: 5,
      }] }),
      makeEnv(db), session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_VALUE');
  });

  it('rejects verified_streak with non-allowed band 21', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_VERIFIED_STREAK_30,
        eventKey:   'verified_streak:21',
        eventLabel: 'reached a 21-day verified streak',
        eventValue: 21,
      }] }),
      makeEnv(db), session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_VALUE');
  });

  it('rejects verified_streak with a habit name in the label', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_VERIFIED_STREAK_30,
        eventLabel: 'reached a 30-day Meditation streak',
      }] }),
      makeEnv(db), session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_LABEL');
  });

  it('rejects verified_streak with label/value band mismatch (label 30, value 7)', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_VERIFIED_STREAK_30,
        eventValue: 7,
        eventKey:   'verified_streak:7',
      }] }),
      makeEnv(db), session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_LABEL');
  });

  it('rejects verified_streak with key/value band mismatch (value 30, key :7)', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_VERIFIED_STREAK_30,
        eventKey: 'verified_streak:7',
      }] }),
      makeEnv(db), session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_KEY');
  });

  it('rejects verified_streak with non-null rarity', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_VERIFIED_STREAK_30,
        rarity: 'S',
      }] }),
      makeEnv(db), session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_RARITY');
  });

  // — Privacy: no smuggling across all three new types —
  it('rare_item_drop: smuggle attempt (cardId/cardName/metadata) never binds those values', async () => {
    const db = makeDb({ perInsertChanges: [1] });
    await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_RARE_ITEM_DROP,
        cardId:   'dream_woven_hood',
        cardName: 'Dream-Woven Hood',
        metadata: { secret: 'leak' },
      }] }),
      makeEnv(db), session,
    );
    const calls = db._calls();
    const joined = calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]!.binds.map(b => String(b)).join('|');
    expect(joined).not.toContain('dream_woven_hood');
    expect(joined).not.toContain('Dream-Woven Hood');
    expect(joined).not.toContain('leak');
    expect(joined).not.toContain('secret');
  });

  it('verified_streak: smuggle attempt (habitName/habitCategory/metadata) never binds those values', async () => {
    const db = makeDb({ perInsertChanges: [1] });
    await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_VERIFIED_STREAK_30,
        habitName:     'Quit smoking',
        habitCategory: 'meditation',
        metadata:      { secret: 'leak' },
      }] }),
      makeEnv(db), session,
    );
    const calls = db._calls();
    const joined = calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]!.binds.map(b => String(b)).join('|');
    expect(joined).not.toContain('Quit smoking');
    expect(joined).not.toContain('meditation');
    expect(joined).not.toContain('leak');
    expect(joined).not.toContain('secret');
  });

  // — perfect_day (W469) —
  for (const band of [7, 14, 21, 30, 60, 100]) {
    it(`accepts perfect_day band ${band}`, async () => {
      const db = makeDb({ perInsertChanges: [1] });
      const res = await handlePublicAchievementEventsPost(
        makeReq({ events: [{
          eventType:       'perfect_day',
          eventKey:        'perfect_day:' + band,
          eventLabel:      `sealed a ${band}-day Perfect streak`,
          eventValue:      band,
          rarity:          null,
          clientEventId:   'perfect_day:' + band,
          clientCreatedAt: NOW_ISO,
        }] }),
        makeEnv(db), session,
      );
      expect(res.status).toBe(200);
      const calls = db._calls();
      expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[2]).toBe('perfect_day');
      expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[3]).toBe('perfect_day:' + band);
      expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[4]).toBe(`sealed a ${band}-day Perfect streak`);
      expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[5]).toBe(band);
      expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[6]).toBeNull();
    });
  }

  it('rejects perfect_day with non-allowed band 5', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_PERFECT_DAY_30,
        eventKey:   'perfect_day:5',
        eventLabel: 'sealed a 5-day Perfect streak',
        eventValue: 5,
        clientEventId: 'perfect_day:5',
      }] }),
      makeEnv(db), session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_VALUE');
  });

  // Post-100 "UNSTOPPABLE" repeats (130, 160, ...) are intentionally NOT public
  // bands — they would re-spam the feed forever, so the announce caps at 100.
  it('rejects perfect_day with post-100 repeat band 130', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_PERFECT_DAY_30,
        eventKey:   'perfect_day:130',
        eventLabel: 'sealed a 130-day Perfect streak',
        eventValue: 130,
        clientEventId: 'perfect_day:130',
      }] }),
      makeEnv(db), session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_VALUE');
  });

  it('rejects perfect_day with a habit name in the label', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_PERFECT_DAY_30,
        eventLabel: 'sealed a 30-day Meditation streak',
      }] }),
      makeEnv(db), session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_LABEL');
  });

  it('rejects perfect_day with label/value band mismatch (label 30, value 7)', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_PERFECT_DAY_30,
        eventValue: 7,
        eventKey:   'perfect_day:7',
        clientEventId: 'perfect_day:7',
      }] }),
      makeEnv(db), session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_LABEL');
  });

  it('rejects perfect_day with key/value band mismatch (value 30, key :7)', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_PERFECT_DAY_30,
        eventKey: 'perfect_day:7',
      }] }),
      makeEnv(db), session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_KEY');
  });

  // The pinned clientEventId is what makes each band a once-ever announcement
  // (a date-suffixed id like verified_streak uses would let a rebuilt streak
  // re-announce the same band) — so a non-pinned clientEventId must be rejected.
  it('rejects perfect_day with a non-pinned clientEventId', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_PERFECT_DAY_30,
        clientEventId: 'perfect_day:30:2026-05-31',
      }] }),
      makeEnv(db), session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_CLIENT_EVENT_ID');
  });

  it('rejects perfect_day with non-null rarity', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_PERFECT_DAY_30,
        rarity: 'S',
      }] }),
      makeEnv(db), session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_RARITY');
  });

  it('perfect_day: smuggle attempt (habitName/habitCategory/metadata) never binds those values', async () => {
    const db = makeDb({ perInsertChanges: [1] });
    await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_PERFECT_DAY_30,
        habitName:     'Quit smoking',
        habitCategory: 'meditation',
        metadata:      { secret: 'leak' },
      }] }),
      makeEnv(db), session,
    );
    const calls = db._calls();
    const joined = calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]!.binds.map(b => String(b)).join('|');
    expect(joined).not.toContain('Quit smoking');
    expect(joined).not.toContain('meditation');
    expect(joined).not.toContain('leak');
    expect(joined).not.toContain('secret');
  });

  // — Existing private types remain rejected after the 1z.226A allowlist expansion —
  for (const banned of ['card_drop', 'sleep_quality_7h', 'habit_streak', 'friend_added', 'workout', 'workout_streak']) {
    it(`still rejects ${banned}`, async () => {
      const db = makeDb();
      const res = await handlePublicAchievementEventsPost(
        makeReq({ events: [{ ...VALID_BOSS_KILL, eventType: banned }] }),
        makeEnv(db), session,
      );
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_TYPE');
    });
  }

  // ────────────────────────────────────────────────────────────
  // v3 Phase 1z.256 — verified_workout
  // ────────────────────────────────────────────────────────────
  describe('verified_workout (1z.256)', () => {
    it('accepts a valid verified_workout', async () => {
      const db = makeDb({ perInsertChanges: [1] });
      const res = await handlePublicAchievementEventsPost(
        makeReq({ events: [VALID_VERIFIED_WORKOUT] }), makeEnv(db), session,
      );
      expect(res.status).toBe(200);
      const calls = db._calls();
      expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[2]).toBe('verified_workout');
      expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[3]).toBe('verified_workout:2026-05-31');
      expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[4]).toBe('completed a verified workout');
      expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[5]).toBeNull();   // eventValue
      expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[6]).toBeNull();   // rarity
    });

    it('rejects verified_workout with wrong label', async () => {
      const db = makeDb();
      const res = await handlePublicAchievementEventsPost(
        makeReq({ events: [{ ...VALID_VERIFIED_WORKOUT, eventLabel: 'completed a workout' }] }),
        makeEnv(db), session,
      );
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_LABEL');
    });

    it('rejects verified_workout with wrong key shape (no date)', async () => {
      const db = makeDb();
      const res = await handlePublicAchievementEventsPost(
        makeReq({ events: [{ ...VALID_VERIFIED_WORKOUT, eventKey: 'verified_workout' }] }),
        makeEnv(db), session,
      );
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_KEY');
    });

    it('rejects verified_workout with malformed date in key', async () => {
      const db = makeDb();
      const res = await handlePublicAchievementEventsPost(
        makeReq({ events: [{ ...VALID_VERIFIED_WORKOUT, eventKey: 'verified_workout:2026-5-31' }] }),
        makeEnv(db), session,
      );
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_KEY');
    });

    it('rejects verified_workout with non-null eventValue', async () => {
      const db = makeDb();
      const res = await handlePublicAchievementEventsPost(
        makeReq({ events: [{ ...VALID_VERIFIED_WORKOUT, eventValue: 30 }] }),
        makeEnv(db), session,
      );
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_VALUE');
    });

    it('rejects verified_workout with non-null rarity', async () => {
      const db = makeDb();
      const res = await handlePublicAchievementEventsPost(
        makeReq({ events: [{ ...VALID_VERIFIED_WORKOUT, rarity: 'rare' }] }),
        makeEnv(db), session,
      );
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: string }).error).toBe('INVALID_RARITY');
    });

    it('silently drops HealthKit smuggling fields on workout (workoutType, calories, heartRate, distance, pace, location, duration)', async () => {
      const db = makeDb({ perInsertChanges: [1] });
      const smuggled = {
        ...VALID_VERIFIED_WORKOUT,
        workoutType: 'running',
        calories:    487,
        heartRate:   162,
        distance:    5300,
        pace:        '5:48',
        location:    'Central Park',
        duration:    2400,
        metadata:    { foo: 'bar' },
        metadata_json: '{"foo":"bar"}',
      };
      const res = await handlePublicAchievementEventsPost(
        makeReq({ events: [smuggled] }), makeEnv(db), session,
      );
      expect(res.status).toBe(200);  // request itself succeeds
      const calls = db._calls();
      // Only the named fields are bound; smuggled values never touch the DB.
      const binds = calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds ?? [];
      expect(binds.length).toBe(10);          // 10 named bind positions
      expect(binds[4]).toBe('completed a verified workout');
      expect(binds[5]).toBeNull();             // eventValue stays null
      expect(binds[6]).toBeNull();             // rarity stays null
      // Belt-and-braces: confirm no smuggled value ended up in any bind slot.
      // Exclude binds[0] = the server-generated random UUID id: its hex can coincidentally
      // contain a test digit pattern (e.g. /47/, /82/) and flakily fail the leak scan. The id
      // is not derived from input, so a smuggled value could never land there.
      const allBindsStr = JSON.stringify(binds.slice(1));
      expect(allBindsStr).not.toMatch(/running/);
      expect(allBindsStr).not.toMatch(/487/);
      expect(allBindsStr).not.toMatch(/162/);
      expect(allBindsStr).not.toMatch(/5300/);
      expect(allBindsStr).not.toMatch(/Central Park/);
    });
  });

  // ────────────────────────────────────────────────────────────
  // v3 Phase 1z.256 — verified_sleep_7h
  // ────────────────────────────────────────────────────────────
  describe('verified_sleep_7h (1z.256)', () => {
    it('accepts a valid verified_sleep_7h', async () => {
      const db = makeDb({ perInsertChanges: [1] });
      const res = await handlePublicAchievementEventsPost(
        makeReq({ events: [VALID_VERIFIED_SLEEP_7H] }), makeEnv(db), session,
      );
      expect(res.status).toBe(200);
      const calls = db._calls();
      expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[2]).toBe('verified_sleep_7h');
      expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[3]).toBe('verified_sleep_7h:2026-05-31');
      expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[4]).toBe('slept over 7 hours last night');
      expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[5]).toBeNull();
      expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[6]).toBeNull();
    });

    it('rejects verified_sleep_7h with wrong label', async () => {
      const db = makeDb();
      const res = await handlePublicAchievementEventsPost(
        makeReq({ events: [{ ...VALID_VERIFIED_SLEEP_7H, eventLabel: 'slept 7.4 hours last night' }] }),
        makeEnv(db), session,
      );
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_LABEL');
    });

    it('rejects verified_sleep_7h with wrong key shape', async () => {
      const db = makeDb();
      const res = await handlePublicAchievementEventsPost(
        makeReq({ events: [{ ...VALID_VERIFIED_SLEEP_7H, eventKey: 'verified_sleep_7h' }] }),
        makeEnv(db), session,
      );
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_KEY');
    });

    it('rejects verified_sleep_7h with exact hours in eventValue', async () => {
      const db = makeDb();
      const res = await handlePublicAchievementEventsPost(
        makeReq({ events: [{ ...VALID_VERIFIED_SLEEP_7H, eventValue: 7.4 }] }),
        makeEnv(db), session,
      );
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_VALUE');
    });

    it('rejects verified_sleep_7h with integer eventValue (even 7)', async () => {
      const db = makeDb();
      const res = await handlePublicAchievementEventsPost(
        makeReq({ events: [{ ...VALID_VERIFIED_SLEEP_7H, eventValue: 7 }] }),
        makeEnv(db), session,
      );
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_VALUE');
    });

    it('rejects verified_sleep_7h with non-null rarity', async () => {
      const db = makeDb();
      const res = await handlePublicAchievementEventsPost(
        makeReq({ events: [{ ...VALID_VERIFIED_SLEEP_7H, rarity: 'rare' }] }),
        makeEnv(db), session,
      );
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: string }).error).toBe('INVALID_RARITY');
    });

    it('silently drops HealthKit sleep smuggling fields (sleepHours, sleepScore, bedtime, wakeTime, sleepStages, deepSleep, remSleep)', async () => {
      const db = makeDb({ perInsertChanges: [1] });
      const smuggled = {
        ...VALID_VERIFIED_SLEEP_7H,
        sleepHours:    7.4,
        asleepHours:   7.2,
        sleepDuration: 26640,
        sleepScore:    82,
        bedtime:       '2026-05-30T23:30:00Z',
        wakeTime:      '2026-05-31T06:45:00Z',
        sleepStages:   { deep: 1200, rem: 5400, core: 18000, awake: 840 },
        deepSleep:     1200,
        remSleep:      5400,
        metadata:      { sensitive: true },
        metadata_json: '{"sensitive":true}',
      };
      const res = await handlePublicAchievementEventsPost(
        makeReq({ events: [smuggled] }), makeEnv(db), session,
      );
      expect(res.status).toBe(200);
      const binds = db._calls().filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds ?? [];
      expect(binds.length).toBe(10);
      expect(binds[4]).toBe('slept over 7 hours last night');
      expect(binds[5]).toBeNull();
      expect(binds[6]).toBeNull();
      // Exclude binds[0] = the server-generated random UUID id: its hex can coincidentally
      // contain a test digit pattern (e.g. /47/, /82/) and flakily fail the leak scan. The id
      // is not derived from input, so a smuggled value could never land there.
      const allBindsStr = JSON.stringify(binds.slice(1));
      expect(allBindsStr).not.toMatch(/7\.4/);
      expect(allBindsStr).not.toMatch(/26640/);
      expect(allBindsStr).not.toMatch(/82/);
      expect(allBindsStr).not.toMatch(/2026-05-30T23/);
      expect(allBindsStr).not.toMatch(/sensitive/);
    });
  });

  // ────────────────────────────────────────────────────────────
  // v3 Phase 1z.256 — flights_milestone_bucket
  // ────────────────────────────────────────────────────────────
  describe('flights_milestone_bucket (1z.256)', () => {
    for (const bucket of [10, 25, 50, 100] as const) {
      it(`accepts a valid flights_milestone_bucket for ${bucket}`, async () => {
        const db = makeDb({ perInsertChanges: [1] });
        const res = await handlePublicAchievementEventsPost(
          makeReq({ events: [makeFlightsBucketPayload(bucket)] }), makeEnv(db), session,
        );
        expect(res.status).toBe(200);
        const calls = db._calls();
        expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[2]).toBe('flights_milestone_bucket');
        expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[3]).toBe(`flights_milestone_bucket:2026-05-31:${bucket}`);
        expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[4]).toBe(`climbed ${bucket} flights today`);
        expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[5]).toBe(bucket);
        expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[6]).toBeNull();
      });
    }

    for (const badBucket of [1, 5, 11, 24, 26, 49, 51, 101, 1000]) {
      it(`rejects flights_milestone_bucket with non-bucket value ${badBucket}`, async () => {
        const db = makeDb();
        const payload = {
          ...VALID_FLIGHTS_BUCKET_10,
          eventValue: badBucket,
          // Use a key/label that the regex would accept if the bucket were valid;
          // here we keep label/key consistent with the bad value so the failure is
          // unambiguously on the value check, not on label/key shape.
          eventLabel: `climbed ${badBucket} flights today`,
          eventKey:   `flights_milestone_bucket:2026-05-31:${badBucket}`,
        };
        const res = await handlePublicAchievementEventsPost(
          makeReq({ events: [payload] }), makeEnv(db), session,
        );
        expect(res.status).toBe(400);
        expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_VALUE');
      });
    }

    it('rejects flights_milestone_bucket when label/value bucket disagree', async () => {
      const db = makeDb();
      const res = await handlePublicAchievementEventsPost(
        makeReq({ events: [{
          ...VALID_FLIGHTS_BUCKET_10,
          eventValue: 10,
          eventLabel: 'climbed 100 flights today',
          eventKey:   'flights_milestone_bucket:2026-05-31:10',
        }] }),
        makeEnv(db), session,
      );
      expect(res.status).toBe(400);
      // Either INVALID_EVENT_LABEL (label fails its own regex first if the bucket
      // it carries isn't in the allowlist) or INVALID_EVENT_VALUE (cross-check).
      // In this case the bucketed label IS in the regex allowlist (100), so the
      // cross-check trips → INVALID_EVENT_VALUE.
      expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_VALUE');
    });

    it('rejects flights_milestone_bucket when key/value bucket disagree', async () => {
      const db = makeDb();
      const res = await handlePublicAchievementEventsPost(
        makeReq({ events: [{
          ...VALID_FLIGHTS_BUCKET_10,
          eventValue: 25,
          eventLabel: 'climbed 25 flights today',
          eventKey:   'flights_milestone_bucket:2026-05-31:50',
        }] }),
        makeEnv(db), session,
      );
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_VALUE');
    });

    it('rejects flights_milestone_bucket with null eventValue', async () => {
      const db = makeDb();
      const res = await handlePublicAchievementEventsPost(
        makeReq({ events: [{ ...VALID_FLIGHTS_BUCKET_10, eventValue: null }] }),
        makeEnv(db), session,
      );
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_VALUE');
    });

    it('rejects flights_milestone_bucket with non-null rarity', async () => {
      const db = makeDb();
      const res = await handlePublicAchievementEventsPost(
        makeReq({ events: [{ ...VALID_FLIGHTS_BUCKET_10, rarity: 'rare' }] }),
        makeEnv(db), session,
      );
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: string }).error).toBe('INVALID_RARITY');
    });

    it('rejects flights_milestone_bucket with malformed date in key', async () => {
      const db = makeDb();
      const res = await handlePublicAchievementEventsPost(
        makeReq({ events: [{
          ...VALID_FLIGHTS_BUCKET_10,
          eventKey: 'flights_milestone_bucket:2026/05/31:10',
        }] }),
        makeEnv(db), session,
      );
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_KEY');
    });

    it('silently drops exact-flights smuggling fields (flights, exactFlights, stairs)', async () => {
      const db = makeDb({ perInsertChanges: [1] });
      const smuggled = {
        ...VALID_FLIGHTS_BUCKET_10,
        flights:       47,
        exactFlights:  47,
        stairs:        820,
        metadata:      { exact: 47 },
        metadata_json: '{"exact":47}',
      };
      const res = await handlePublicAchievementEventsPost(
        makeReq({ events: [smuggled] }), makeEnv(db), session,
      );
      expect(res.status).toBe(200);
      const binds = db._calls().filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds ?? [];
      expect(binds.length).toBe(10);
      expect(binds[4]).toBe('climbed 10 flights today');
      expect(binds[5]).toBe(10);                  // bucket, NOT 47
      expect(binds[6]).toBeNull();
      // Exclude binds[0] = the server-generated random UUID id: its hex can coincidentally
      // contain a test digit pattern (e.g. /47/, /82/) and flakily fail the leak scan. The id
      // is not derived from input, so a smuggled value could never land there.
      const allBindsStr = JSON.stringify(binds.slice(1));
      expect(allBindsStr).not.toMatch(/47/);     // exact flights never leaks
      expect(allBindsStr).not.toMatch(/820/);    // stairs never leaks
      expect(allBindsStr).not.toMatch(/exact/);
    });
  });
});

describe('arena_title_earned (W258)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(NOW_UTC));
  });
  afterEach(() => { vi.useRealTimers(); });

  it('accepts a valid arena title event and binds it', async () => {
    const db = makeDb({ perInsertChanges: [1] });
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [VALID_ARENA_TITLE] }), makeEnv(db), session,
    );
    expect(res.status).toBe(200);
    const calls = db._calls();
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[2]).toBe('arena_title_earned');
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[3]).toBe('asc_duelist');
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[4]).toBe('earned the title "Reaver"');
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[5]).toBeNull();   // eventValue
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[6]).toBeNull();   // rarity
  });

  it('accepts the apex title (real-player prestige path)', async () => {
    const db = makeDb({ perInsertChanges: [1] });
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_ARENA_TITLE,
        eventKey: 'asc_sovereign',
        eventLabel: 'earned the title "The Second Awakened"',
        clientEventId: 'arena_title:asc_sovereign',
      }] }), makeEnv(db), session,
    );
    expect(res.status).toBe(200);
  });

  it('accepts a W266 rating-ladder title (Warbringer) with its exact label', async () => {
    const db = makeDb({ perInsertChanges: [1] });
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_ARENA_TITLE,
        eventKey: 'rt_warbringer',
        eventLabel: 'earned the title "Warbringer"',
        clientEventId: 'arena_title:rt_warbringer',
      }] }), makeEnv(db), session,
    );
    expect(res.status).toBe(200);
    expect(db._calls().filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[4]).toBe('earned the title "Warbringer"');
  });

  // W1314 — owner 2026-11-25: F90 is now "Master", F100 "Grandmaster". Older apps still send the old names: accepted,
  // stored under the new ones. A name that belongs to another title is still refused.
  for (const [key, sent, stored] of [
    ['rt_grandmaster', 'Master', 'Master'],
    ['rt_grandmaster', 'Grandmaster', 'Master'],
    ['summit_second_awakened', 'Grandmaster', 'Grandmaster'],
    ['summit_second_awakened', 'The Second Awakened', 'Grandmaster'],
  ] as const) {
    it(`W1314 — ${key} sent as "${sent}" is stored as "${stored}"`, async () => {
      const db = makeDb({ perInsertChanges: [1] });
      const res = await handlePublicAchievementEventsPost(
        makeReq({ events: [{
          ...VALID_ARENA_TITLE,
          eventKey: key,
          eventLabel: 'earned the title "' + sent + '"',
          clientEventId: 'arena_title:' + key,
        }] }), makeEnv(db), session,
      );
      expect(res.status).toBe(200);
      expect(db._calls().filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[4]).toBe('earned the title "' + stored + '"');
    });
  }

  it('W1344 — the floor-101 title (The King) is accepted with its exact label', async () => {
    const db = makeDb({ perInsertChanges: [1] });
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_ARENA_TITLE,
        eventKey: 'beyond_the_king',
        eventLabel: 'earned the title "The King"',
        clientEventId: 'arena_title:beyond_the_king',
      }] }), makeEnv(db), session,
    );
    expect(res.status).toBe(200);
    expect(db._calls().filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[4]).toBe('earned the title "DEITY"');   // W1535 — the old name, stored as the new one
  });

  it('W1348 — the floor-102 title (Dragon Slayer) is accepted with its exact label', async () => {
    const db = makeDb({ perInsertChanges: [1] });
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_ARENA_TITLE,
        eventKey: 'beyond_dragon_slayer',
        eventLabel: 'earned the title "Dragon Slayer"',
        clientEventId: 'arena_title:beyond_dragon_slayer',
      }] }), makeEnv(db), session,
    );
    expect(res.status).toBe(200);
    expect(db._calls().filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[4]).toBe('earned the title "Dragon Slayer"');
  });

  it('W1429 — the floor-103 title under its old name (The Forbidden One) is still accepted', async () => {
    const db = makeDb({ perInsertChanges: [1] });
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_ARENA_TITLE,
        eventKey: 'beyond_forbidden_one',
        eventLabel: 'earned the title "The Forbidden One"',
        clientEventId: 'arena_title:beyond_forbidden_one',
      }] }), makeEnv(db), session,
    );
    expect(res.status).toBe(200);
    expect(db._calls().filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[4]).toBe('earned the title "The King"');   // W1532 - an app up to 4.0.6 still sends the old name; stored as the new one (W1535: The King)
  });

  it('W1535 - floor 103 sent as DEITY (builds 779-780) is stored as The King', async () => {
    const db = makeDb({ perInsertChanges: [1] });
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_ARENA_TITLE,
        eventKey: 'beyond_forbidden_one',
        eventLabel: 'earned the title "DEITY"',
        clientEventId: 'arena_title:beyond_forbidden_one',
      }] }), makeEnv(db), session,
    );
    expect(res.status).toBe(200);
    expect(db._calls().filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[4]).toBe('earned the title "The King"');
  });

  it('W1535 - floor 101 is DEITY now; its old name The King is still accepted and stored as DEITY', async () => {
    for (const label of ['DEITY', 'The King']) {
      const db = makeDb({ perInsertChanges: [1] });
      const res = await handlePublicAchievementEventsPost(
        makeReq({ events: [{
          ...VALID_ARENA_TITLE,
          eventKey: 'beyond_the_king',
          eventLabel: 'earned the title "' + label + '"',
          clientEventId: 'arena_title:beyond_the_king',
        }] }), makeEnv(db), session,
      );
      expect(res.status).toBe(200);
      expect(db._calls().filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[4]).toBe('earned the title "DEITY"');
    }
  });

  it('W1535 - floor 103 as The King', async () => {
    const db = makeDb({ perInsertChanges: [1] });
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_ARENA_TITLE,
        eventKey: 'beyond_forbidden_one',
        eventLabel: 'earned the title "The King"',
        clientEventId: 'arena_title:beyond_forbidden_one',
      }] }), makeEnv(db), session,
    );
    expect(res.status).toBe(200);
    expect(db._calls().filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[4]).toBe('earned the title "The King"');
  });

  it('W1552 - Queen posts on The King\'s id (floor 103 is a pair now)', async () => {
    const db = makeDb({ perInsertChanges: [1] });
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_ARENA_TITLE,
        eventKey: 'beyond_queen',
        eventLabel: 'earned the title "Queen"',
        clientEventId: 'arena_title:beyond_forbidden_one',
      }] }), makeEnv(db), session,
    );
    expect(res.status).toBe(200);
    expect(db._calls().filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[4]).toBe('earned the title "Queen"');
  });

  it('W1552 - Queen on its own id is refused (the pair posts once)', async () => {
    const db = makeDb({ perInsertChanges: [1] });
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_ARENA_TITLE,
        eventKey: 'beyond_queen',
        eventLabel: 'earned the title "Queen"',
        clientEventId: 'arena_title:beyond_queen',
      }] }), makeEnv(db), session,
    );
    expect(res.status).toBe(400);
  });

  it('W1532 - HIM. posts on the pair id', async () => {
    const db = makeDb({ perInsertChanges: [1] });
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_ARENA_TITLE,
        eventKey: 'beyond_him',
        eventLabel: 'earned the title "HIM."',
        clientEventId: 'arena_title:pair_104',
      }] }), makeEnv(db), session,
    );
    expect(res.status).toBe(200);
    expect(db._calls().filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[4]).toBe('earned the title "HIM."');
  });

  it('W1532 - HER. posts on the pair id', async () => {
    const db = makeDb({ perInsertChanges: [1] });
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_ARENA_TITLE,
        eventKey: 'beyond_her',
        eventLabel: 'earned the title "HER."',
        clientEventId: 'arena_title:pair_104',
      }] }), makeEnv(db), session,
    );
    expect(res.status).toBe(200);
    expect(db._calls().filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.binds[4]).toBe('earned the title "HER."');
  });

  it('W1532 - HIM. on its own id is refused (the pair posts once)', async () => {
    const db = makeDb({ perInsertChanges: [1] });
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_ARENA_TITLE,
        eventKey: 'beyond_him',
        eventLabel: 'earned the title "HIM."',
        clientEventId: 'arena_title:beyond_him',
      }] }), makeEnv(db), session,
    );
    expect(res.status).toBe(400);
  });

  it('W1532 - HER. sent with the label HIM. is refused', async () => {
    const db = makeDb({ perInsertChanges: [1] });
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_ARENA_TITLE,
        eventKey: 'beyond_her',
        eventLabel: 'earned the title "HIM."',
        clientEventId: 'arena_title:pair_104',
      }] }), makeEnv(db), session,
    );
    expect(res.status).toBe(400);
  });

  it('W1344 — The King on another id is refused', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_ARENA_TITLE,
        eventKey: 'summit_second_awakened',
        eventLabel: 'earned the title "The King"',
        clientEventId: 'arena_title:summit_second_awakened',
      }] }), makeEnv(db), session,
    );
    expect(res.status).toBe(400);
  });

  it('W1314 — an old title name on another id is refused', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_ARENA_TITLE,
        eventKey: 'rt_monarch',
        eventLabel: 'earned the title "Grandmaster"',
        clientEventId: 'arena_title:rt_monarch',
      }] }), makeEnv(db), session,
    );
    expect(res.status).toBe(400);
  });

  it('rejects a legacy label on a W266 id (cross-era tamper)', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{
        ...VALID_ARENA_TITLE,
        eventKey: 'rt_monarch',
        eventLabel: 'earned the title "The Second Awakened"',
        clientEventId: 'arena_title:rt_monarch',
      }] }), makeEnv(db), session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_LABEL');
  });

  it('rejects an unknown title id', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_ARENA_TITLE, eventKey: 'asc_fake', clientEventId: 'arena_title:asc_fake' }] }),
      makeEnv(db), session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_KEY');
  });

  it('rejects a label that does not match the title id (tamper)', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_ARENA_TITLE, eventLabel: 'earned the title "Apex"' }] }),
      makeEnv(db), session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_EVENT_LABEL');
  });

  it('rejects a mismatched clientEventId', async () => {
    const db = makeDb();
    const res = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_ARENA_TITLE, clientEventId: 'arena_title:asc_brawler' }] }),
      makeEnv(db), session,
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_CLIENT_EVENT_ID');
  });

  it('rejects non-null eventValue and rarity', async () => {
    const db = makeDb();
    const res1 = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_ARENA_TITLE, eventValue: 5 }] }), makeEnv(db), session,
    );
    expect(res1.status).toBe(400);
    const res2 = await handlePublicAchievementEventsPost(
      makeReq({ events: [{ ...VALID_ARENA_TITLE, rarity: 'S' }] }), makeEnv(db), session,
    );
    expect(res2.status).toBe(400);
  });
});

describe('GET /v1/friends/activity — feed read (1z.200)', () => {
  it('rate-limits before touching DB', async () => {
    const db = makeDb();
    const req = new Request('https://example.com/v1/friends/activity');
    const res = await handleFriendsActivityGet(req, makeEnv(db, { rlRead: denyRl }), session);
    expect(res.status).toBe(429);
    expect(db._calls().length).toBe(0);
  });

  it('rejects invalid limit', async () => {
    const db = makeDb();
    const req = new Request('https://example.com/v1/friends/activity?limit=999');
    const res = await handleFriendsActivityGet(req, makeEnv(db), session);
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('INVALID_LIMIT');
  });

  it('returns empty events array when no rows', async () => {
    const db = makeDb({ feedRows: [] });
    const req = new Request('https://example.com/v1/friends/activity');
    const res = await handleFriendsActivityGet(req, makeEnv(db), session);
    expect(res.status).toBe(200);
    const json = await res.json() as { ok: boolean; events: unknown[] };
    expect(json.ok).toBe(true);
    expect(json.events).toEqual([]);
  });

  it('includes alias + rankLabel + safe fields and OMITS user_id/client_event_id/metadata/rank_points', async () => {
    const dbRow = {
      id:                'evt-xyz',
      user_id:           'rendiesel-uid',
      event_type:        'boss_kill',
      event_key:         'glass_strider',
      event_label:       'defeated The Glass Strider',
      event_value:       4,
      rarity:            'D',
      server_created_at: NOW_UTC,
      alias:             'rendiesel',
      rank_label:        'D II',
    };
    const db = makeDb({ feedRows: [dbRow] });
    const req = new Request('https://example.com/v1/friends/activity?limit=10');
    const res = await handleFriendsActivityGet(req, makeEnv(db), session);
    expect(res.status).toBe(200);
    const json = await res.json() as {
      events: Array<Record<string, unknown>>;
    };
    expect(json.events.length).toBe(1);
    const ev = json.events[0]!;
    expect(ev.id).toBe('evt-xyz');
    expect(ev.alias).toBe('rendiesel');
    expect(ev.rankLabel).toBe('D II');
    expect(ev.eventType).toBe('boss_kill');
    expect(ev.eventLabel).toBe('defeated The Glass Strider');
    expect(ev.eventValue).toBe(4);
    expect(ev.rarity).toBe('D');
    expect(ev.createdAt).toBe(new Date(NOW_UTC).toISOString());
    // Hard privacy guarantees:
    expect(ev.user_id).toBeUndefined();
    expect(ev.userId).toBeUndefined();
    expect(ev.client_event_id).toBeUndefined();
    expect(ev.clientEventId).toBeUndefined();
    expect(ev.metadata_json).toBeUndefined();
    expect(ev.metadata).toBeUndefined();
    expect(ev.rank_points).toBeUndefined();
    expect(ev.rankPoints).toBeUndefined();
  });

  it('SQL filters to accepted friends + self and orders newest first', async () => {
    const db = makeDb({ feedRows: [] });
    const req = new Request('https://example.com/v1/friends/activity?limit=30');
    await handleFriendsActivityGet(req, makeEnv(db), session);
    const calls = db._calls();
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.sql).toMatch(/FROM friends/);
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.sql).toMatch(/status = 'accepted'/);
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.sql).toMatch(/ORDER BY e\.server_created_at DESC/);
    expect(calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]?.sql).toMatch(/LIMIT \?/);
    // W1306 — two windows: [4 ids, the 24-hour start, the day cap] then [4 ids, the 90-day lookback, the 24-hour start, the limit]
    const q = calls.filter((c) => !/^SELECT COUNT/.test(c.sql))[0]!;
    expect(q.binds.length).toBe(13);
    expect(q.binds[5]).toBe(500);                        // the whole last 24 hours (a safety cap, not a product limit)
    expect(q.binds[12]).toBe(30);                        // the limit counts only the older events
    expect(q.sql).toMatch(/UNION ALL/);
    const day = q.binds[4] as number, lookback = q.binds[10] as number;
    expect(q.binds[11]).toBe(day);                       // the older window ends where the day starts
    expect(Date.now() - day).toBeGreaterThanOrEqual(24 * 3600 * 1000 - 5000);
    expect(Date.now() - day).toBeLessThanOrEqual(24 * 3600 * 1000 + 5000);
    expect(day - lookback).toBeGreaterThan(80 * 24 * 3600 * 1000);
  });

  // W1306 — owner 2026-11-23: "Why is there a limit? Can we make it unlimited for the day?" One hunter's burst of 28
  // feats had pushed every other friend's boss kills out of the 30-newest window.
  it('W1306 — a busy day is returned whole, past the old limit, and its likes are read in chunks under 100 binds', async () => {
    const rows = Array.from({ length: 140 }, (_, i) => ({
      id: 'e' + i, user_id: (i % 2 ? 'ricin' : 'galilea') + '-uid', event_type: 'boss_kill', event_key: 'glass_strider',
      event_label: 'defeated The Glass Strider', event_value: 1, rarity: 'D', server_created_at: NOW_UTC - i * 1000,
      alias: i % 2 ? 'ricin' : 'galilea', rank_label: 'C',
    }));
    const db = makeDb({ feedRows: rows, publicShadowRows: [] });
    const res = await handleFriendsActivityGet(new Request('https://example.com/v1/friends/activity?limit=30'), makeEnv(db), session);
    const json = await res.json() as { events: Array<{ id: string; alias: string }> };
    expect(json.events.length).toBe(140);
    expect(json.events.filter((e) => e.alias === 'galilea').length).toBe(70);
    const likeReads = db._calls().filter((c) => /FROM feed_likes/.test(c.sql));
    expect(likeReads.length).toBe(2);
    for (const c of likeReads) expect(c.binds.length).toBeLessThanOrEqual(90);
    expect(likeReads.reduce((n, c) => n + c.binds.length, 0)).toBe(140);
  });

  it('exposes rankLabel as null when LEFT JOIN miss', async () => {
    const db = makeDb({ feedRows: [{
      id:                'evt-1',
      user_id:           'someone',
      event_type:        'rank_up',
      event_key:         'D_II',
      event_label:       'reached D II',
      event_value:       1_001_001_500,
      rarity:            null,
      server_created_at: NOW_UTC,
      alias:             'someone',
      rank_label:        null,
    }] });
    const req = new Request('https://example.com/v1/friends/activity');
    const res = await handleFriendsActivityGet(req, makeEnv(db), session);
    const json = await res.json() as { events: Array<{ rankLabel: unknown }> };
    expect(json.events[0]?.rankLabel).toBeNull();
  });

  // W389 — floor-contradicting 'earned the title' orphan suppression.
  it('suppresses an arena_title_earned event whose required floor exceeds floor_best (galilea/Contender desync)', async () => {
    const db = makeDb({ feedRows: [{
      id: 'evt-title', user_id: 'galilea-uid', event_type: 'arena_title_earned',
      event_key: 'rt_contender', event_label: 'earned the title "Contender"',
      event_value: null, rarity: null, server_created_at: NOW_UTC,
      alias: 'galilea', rank_label: 'C', floor_best: 2,   // Contender needs floor 5
    }] });
    const req = new Request('https://example.com/v1/friends/activity');
    const res = await handleFriendsActivityGet(req, makeEnv(db), session);
    expect(res.status).toBe(200);
    const json = await res.json() as { events: unknown[] };
    expect(json.events).toEqual([]);
  });

  it('keeps an arena_title_earned event when floor_best supports the title', async () => {
    const db = makeDb({ feedRows: [{
      id: 'evt-title2', user_id: 'real-uid', event_type: 'arena_title_earned',
      event_key: 'rt_contender', event_label: 'earned the title "Contender"',
      event_value: null, rarity: null, server_created_at: NOW_UTC,
      alias: 'realclimber', rank_label: 'C', floor_best: 5,
    }] });
    const req = new Request('https://example.com/v1/friends/activity');
    const res = await handleFriendsActivityGet(req, makeEnv(db), session);
    const json = await res.json() as { events: Array<{ eventKey: string }> };
    expect(json.events.length).toBe(1);
    expect(json.events[0]?.eventKey).toBe('rt_contender');
  });

  // W1344 — The King needs the summit (floor_best 100): floor 101 itself is never rated, so the server never sees 101.
  for (const [fb, kept] of [[100, 1], [99, 0]] as const) {
    it(`W1344 — The King at floor_best ${fb} is ${kept ? 'kept' : 'suppressed'}`, async () => {
      const db = makeDb({ feedRows: [{
        id: 'evt-king', user_id: 'king-uid', event_type: 'arena_title_earned',
        event_key: 'beyond_the_king', event_label: 'earned the title "The King"',
        event_value: null, rarity: null, server_created_at: NOW_UTC,
        alias: 'crowned', rank_label: 'S', floor_best: fb,
      }] });
      const req = new Request('https://example.com/v1/friends/activity');
      const res = await handleFriendsActivityGet(req, makeEnv(db), session);
      const json = await res.json() as { events: unknown[] };
      expect(json.events.length).toBe(kept);
    });
  }

  it('fails open for a legacy/unknown title id even at floor_best 0', async () => {
    const db = makeDb({ feedRows: [{
      id: 'evt-legacy', user_id: 'old-uid', event_type: 'arena_title_earned',
      event_key: 'asc_tyrantsbane', event_label: 'earned the title "Tyrantsbane"',
      event_value: null, rarity: null, server_created_at: NOW_UTC,
      alias: 'veteran', rank_label: null, floor_best: 0,
    }] });
    const req = new Request('https://example.com/v1/friends/activity');
    const res = await handleFriendsActivityGet(req, makeEnv(db), session);
    const json = await res.json() as { events: unknown[] };
    expect(json.events.length).toBe(1);
  });

  it('never suppresses non-title events regardless of floor_best', async () => {
    const db = makeDb({ feedRows: [{
      id: 'evt-boss', user_id: 'x-uid', event_type: 'boss_kill',
      event_key: 'glass_strider', event_label: 'defeated The Glass Strider',
      event_value: 4, rarity: 'D', server_created_at: NOW_UTC,
      alias: 'someone', rank_label: 'D II', floor_best: 0,
    }] });
    const req = new Request('https://example.com/v1/friends/activity');
    const res = await handleFriendsActivityGet(req, makeEnv(db), session);
    const json = await res.json() as { events: unknown[] };
    expect(json.events.length).toBe(1);
  });

  // W1118 — a risen shadow reaches every hunter
  const feedRow = (id: string, type: string, at: number, alias = 'rendiesel') => ({
    id, user_id: alias + '-uid', event_type: type, event_key: 'the_carouser', event_label: 'x',
    event_value: null, rarity: null, server_created_at: at, alias, rank_label: null,
  });
  const feed = async (db: D1Database) =>
    ((await (await handleFriendsActivityGet(new Request('https://example.com/v1/friends/activity?limit=2'), makeEnv(db), session)).json()) as { events: Array<{ id: string; alias: string }> }).events;

  it('merges a stranger\'s shadow into the feed, newest first, on top of the friend limit', async () => {
    const db = makeDb({
      feedRows: [feedRow('f1', 'boss_kill', NOW_UTC - 1000), feedRow('f2', 'rank_up', NOW_UTC - 3000)],
      publicShadowRows: [feedRow('s1', 'shadow_drop', NOW_UTC, 'stranger'), feedRow('s2', 'shadow_drop', NOW_UTC - 2000, 'stranger2')],
    });
    expect((await feed(db)).map((e) => e.id)).toEqual(['s1', 'f1', 's2', 'f2']);
  });

  it('a friend\'s shadow in both reads appears once', async () => {
    const db = makeDb({ feedRows: [feedRow('s1', 'shadow_drop', NOW_UTC)], publicShadowRows: [feedRow('s1', 'shadow_drop', NOW_UTC)] });
    expect((await feed(db)).map((e) => e.id)).toEqual(['s1']);
  });

  it('the every-hunter read takes shadows only, honours blocks both ways, skips sims and is capped', async () => {
    const db = makeDb({ publicShadowRows: [] });
    await feed(db);
    const q = db._calls().find((c) => /\(e\.event_type = 'shadow_drop' OR e\.client_event_id LIKE 'official:%'\)/.test(c.sql))!;
    expect(q.sql).not.toMatch(/FROM friends/);
    expect(q.sql).toMatch(/u\.apple_sub NOT LIKE 'sim_test_%'/);
    expect(q.sql).toMatch(/NOT IN \(SELECT blocked_id FROM board_blocks WHERE blocker_id = \?\)/);
    expect(q.sql).toMatch(/NOT IN \(SELECT blocker_id FROM board_blocks WHERE blocked_id = \?\)/);
    expect(q.binds.slice(1)).toEqual(['user-abc', 'user-abc', 20]);
  });

  // W1220 — owner 2026-11-16: "Group up the stranger shadow drop posts in one so that it doesn't flood people's updates"
  it('W1220 — a public post from someone who is neither you nor a friend is marked stranger; a friend\'s and your own are not', async () => {
    const db = makeDb({
      feedRows: [feedRow('f1', 'boss_kill', NOW_UTC - 1000)],
      publicShadowRows: [
        feedRow('s1', 'shadow_drop', NOW_UTC, 'stranger'),
        feedRow('s2', 'shadow_drop', NOW_UTC - 2000, 'galilea'),   // a friend whose shadow came through the public read only
        { ...feedRow('s3', 'shadow_drop', NOW_UTC - 3000, 'me'), user_id: 'user-abc' },
      ],
      friendIds: ['galilea-uid'],
    });
    const evs = (await feed(db)) as Array<{ id: string; stranger?: boolean }>;
    expect(evs.map((e) => e.id)).toEqual(['s1', 'f1', 's2', 's3']);
    expect(evs.filter((e) => e.stranger).map((e) => e.id)).toEqual(['s1']);
    expect(evs.find((e) => e.id === 'f1')).not.toHaveProperty('stranger');
    const q = db._calls().filter((c) => /AS fid/.test(c.sql));
    expect(q.length).toBe(1);
    expect(q[0].sql).toMatch(/FROM friends\s+WHERE status = 'accepted'/);
    expect(q[0].binds).toEqual(['user-abc']);
  });

  // W1229 — owner 2026-11-16: "add the ultimate drop like the shadows raised...so all hunters can see when an
  // ultimate is dropped. Make sure mythics have their own announcement as well"
  const feedDrops = async (db: D1Database, q = '?limit=2&drops=1') =>
    ((await (await handleFriendsActivityGet(new Request('https://example.com/v1/friends/activity' + q), makeEnv(db), session)).json()) as { events: Array<{ id: string; stranger?: boolean; eventType: string }> }).events;
  it('W1229 — with ?drops=1 every hunter\'s mythic drops join the feed, strangers\' marked stranger; W1230 — ultra-rares stay friends-only', async () => {
    const db = makeDb({
      feedRows: [feedRow('f1', 'boss_kill', NOW_UTC - 1000), feedRow('m2', 'mythic_drop', NOW_UTC - 4000, 'galilea')],
      publicShadowRows: [],
      publicDropRows: [
        feedRow('m1', 'mythic_drop', NOW_UTC - 2000, 'stranger2'),
        feedRow('m2', 'mythic_drop', NOW_UTC - 4000, 'galilea'),   // a friend's: in both reads, shown once
      ],
      friendIds: ['galilea-uid'],
    });
    const evs = await feedDrops(db);
    expect(evs.map((e) => e.id)).toEqual(['f1', 'm1', 'm2']);
    expect(evs.filter((e) => e.stranger).map((e) => e.id)).toEqual(['m1']);
    const q = db._calls().find((c) => /e\.event_type = 'mythic_drop'/.test(c.sql))!;
    expect(q.sql).not.toMatch(/ultra_rare_drop/);   // W1230 — owner: "I didn't want ultra rares to appear only mythics"
    expect(q.sql).not.toMatch(/FROM friends/);
    expect(q.sql).toMatch(/u\.apple_sub NOT LIKE 'sim_test_%'/);
    expect(q.sql).toMatch(/NOT IN \(SELECT blocked_id FROM board_blocks WHERE blocker_id = \?\)/);
    expect(q.sql).toMatch(/NOT IN \(SELECT blocker_id FROM board_blocks WHERE blocked_id = \?\)/);
    expect(q.binds.slice(1)).toEqual(['user-abc', 'user-abc', 30]);
  });
  it('W1229 — without ?drops=1 (builds before 3.0.26) the every-hunter drop read never runs', async () => {
    const db = makeDb({ feedRows: [feedRow('f1', 'boss_kill', NOW_UTC)], publicShadowRows: [], publicDropRows: [feedRow('m1', 'mythic_drop', NOW_UTC, 'stranger')] });
    const evs = await feedDrops(db, '?limit=2');
    expect(evs.map((e) => e.id)).toEqual(['f1']);
    expect(db._calls().some((c) => /e\.event_type = 'mythic_drop'/.test(c.sql))).toBe(false);
  });

  it('W1220 — with no public post from outside, the friend list is not read', async () => {
    const db = makeDb({ feedRows: [feedRow('s1', 'shadow_drop', NOW_UTC)], publicShadowRows: [feedRow('s1', 'shadow_drop', NOW_UTC)] });
    const evs = (await feed(db)) as Array<{ id: string; stranger?: boolean }>;
    expect(evs.some((e) => e.stranger)).toBe(false);
    expect(db._calls().some((c) => /AS fid/.test(c.sql))).toBe(false);
  });
});

// ── W913 — LIKES on friend feats ──────────────────────────────────────────
describe('W913 — feed likes', () => {
  interface LikeState { event: { id: string; user_id: string } | null; likes: Set<string>; aliases: Record<string, string> }
  function likeDb(st: LikeState) {
    const calls: CapturedCall[] = [];
    const db = {
      prepare: (sql: string) => ({
        bind: (...binds: unknown[]) => {
          calls.push({ sql, binds });
          return {
            first: async () => {
              if (/FROM public_achievement_events e\s+WHERE e\.id = \?/.test(sql)) {
                return st.event && st.event.id === binds[0] ? st.event : null;
              }
              return null;
            },
            run: async () => {
              if (/INSERT OR IGNORE INTO feed_likes/.test(sql)) {
                const k = `${binds[0]}|${binds[1]}`; if (st.likes.has(k)) return { success: true, meta: { changes: 0 } };
                st.likes.add(k); return { success: true, meta: { changes: 1 } };
              }
              if (/DELETE FROM feed_likes/.test(sql)) { st.likes.delete(`${binds[0]}|${binds[1]}`); return { success: true, meta: { changes: 1 } }; }
              return { success: true, meta: { changes: 1 } };
            },
            all: async () => {
              if (/FROM feed_likes l/.test(sql)) {
                const ids = binds as string[];
                const results = [...st.likes].map((k) => k.split('|')).filter(([e]) => ids.includes(e!))
                  .map(([e, u], i) => ({ event_id: e, user_id: u, alias: st.aliases[u!] || u, created_at: 1_700_000_000_000 + i }));
                return { results, success: true, meta: {} };
              }
              if (/FROM public_achievement_events e/.test(sql)) {
                return { results: st.event ? [{ id: st.event.id, user_id: st.event.user_id, event_type: 'boss_kill', event_key: 'k', event_label: 'defeated X', event_value: 1, rarity: 'D', server_created_at: NOW_UTC, alias: 'james', rank_label: 'B I' }] : [], success: true, meta: {} };
              }
              return { results: [], success: true, meta: {} };
            },
          };
        },
      }),
      _calls: () => calls,
    } as unknown as D1Database & { _calls: () => CapturedCall[] };
    return db;
  }
  const like = (db: D1Database, id: string, opts: { rlWrite?: typeof okRl } = {}) =>
    handleFeedLikePost(new Request('https://example.com/v1/friends/activity/' + id + '/like', { method: 'POST' }), makeEnv(db, opts), session, id);

  it('toggles a like on and off and the feed carries likes / liked / likers', async () => {
    const st: LikeState = { event: { id: 'evt-1', user_id: 'james-uid' }, likes: new Set(['evt-1|grub-uid']), aliases: { 'grub-uid': 'grubbadub', 'user-abc': 'Richie' } };
    const on = (await (await like(likeDb(st), 'evt-1')).json()) as Record<string, unknown>;
    expect(on).toMatchObject({ ok: true, liked: true, likes: 2 });
    expect(on.likers).toEqual(['grubbadub', 'Richie']);
    const feed = (await (await handleFriendsActivityGet(new Request('https://example.com/v1/friends/activity'), makeEnv(likeDb(st)), session)).json()) as { events: Array<Record<string, unknown>> };
    expect(feed.events[0]).toMatchObject({ id: 'evt-1', likes: 2, liked: true, likers: ['grubbadub', 'Richie'] });
    expect(feed.events[0].likedAt).toBe(1_700_000_000_001);   // W921 — the newest like's time
    const off = (await (await like(likeDb(st), 'evt-1')).json()) as Record<string, unknown>;
    expect(off).toMatchObject({ liked: false, likes: 1 });
  });

  it('cannot like your own feat, an event outside your feed 404s, a dry bucket 429s', async () => {
    const own: LikeState = { event: { id: 'evt-2', user_id: 'user-abc' }, likes: new Set(), aliases: {} };
    expect((await like(likeDb(own), 'evt-2')).status).toBe(400);
    const none: LikeState = { event: null, likes: new Set(), aliases: {} };
    expect((await like(likeDb(none), 'evt-3')).status).toBe(404);
    const st: LikeState = { event: { id: 'evt-1', user_id: 'james-uid' }, likes: new Set(), aliases: {} };
    expect((await like(likeDb(st), 'evt-1', { rlWrite: denyRl })).status).toBe(429);
  });

  it('the scope query admits accepted friends, and any unblocked hunter\'s shadow (W1118), mythic drop (W1229) or record-book post (W1231); not a stranger\'s ultra-rare (W1230)', async () => {
    const st: LikeState = { event: { id: 'evt-1', user_id: 'james-uid' }, likes: new Set(), aliases: {} };
    const db = likeDb(st);
    await like(db, 'evt-1');
    const scope = db._calls().find((c) => /FROM public_achievement_events e/.test(c.sql))!;
    expect(scope.sql).toMatch(/f\.status = 'accepted'/);
    expect(scope.sql).toMatch(/OR \(\(e\.event_type IN \('shadow_drop', 'mythic_drop'\) OR e\.client_event_id LIKE 'official:%'\)[^\n]*\s+AND e\.user_id NOT IN \(SELECT blocked_id FROM board_blocks WHERE blocker_id = \?\)\s+AND e\.user_id NOT IN \(SELECT blocker_id FROM board_blocks WHERE blocked_id = \?\)\)\)/);
    expect(scope.sql).not.toMatch(/ultra_rare_drop/);
    expect(scope.binds).toEqual(['evt-1', 'user-abc', 'user-abc', 'user-abc', 'user-abc', 'user-abc']);
  });
});
