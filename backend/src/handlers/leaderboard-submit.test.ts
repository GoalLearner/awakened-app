/**
 * leaderboard-submit.test.ts -- Handler-shape tests for the weekly
 * scoping change (v3 Phase 1z.33).
 *
 * Following the project convention from accolades.test.ts: we don't
 * ship miniflare-D1 / better-sqlite3, so SQL-behavior validation
 * (e.g. ON CONFLICT MAX preservation, real ORDER BY) is exercised
 * end-to-end via sims/scripts/*.ps1 against the production backend.
 *
 * These tests cover the deterministic handler logic that's testable
 * without a real SQL engine: that step_total submits pass the current
 * Sunday-UTC week key as the 6th bound argument, and that non-weekly
 * metrics pass NULL for the same column.
 */
import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest';
import { handleLeaderboardSubmit } from './leaderboard-submit';
import type { Env } from '../env';

const okRl = { limit: async () => ({ success: true }) };

interface CapturedCall {
  sql: string;
  binds: unknown[];
}

function makeDb(snapshotRow: { current_value: number; best_value: number } | null = null, syncedDaily: Record<string, number> | null = null) {
  const calls: CapturedCall[] = [];
  return {
    prepare: (sql: string) => ({
      bind: (...args: unknown[]) => {
        calls.push({ sql, binds: args });
        return {
          all:   async () => ({ results: [], success: true, meta: {} }),
          first: async () => {
            if (sql.includes('FROM leaderboard_snapshots')) return snapshotRow;
            if (sql.includes('FROM user_state_snapshots')) return syncedDaily ? { d: JSON.stringify(syncedDaily) } : null;
            if (sql.includes('FROM users')) return { apple_sub: 'apple_real_user' };
            return null;
          },
          run:   async () => ({ success: true, meta: { changes: 1 } }),
        };
      },
    }),
    _calls: () => calls,
  } as unknown as D1Database & { _calls: () => CapturedCall[] };
}

function makeEnv(db: D1Database): Env {
  return {
    DB: db,
    JWT_SIGNING_KEY: 'unused-in-this-test',
    APPLE_BUNDLE_ID: 'com.goallearner.awakened',
    APPLE_TEAM_ID: 'LK8FVGBQPL',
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
  } as unknown as Env;
}

const session = { userId: 'user-abc', alias: 'TestHunter' };

function makeReq(body: unknown): Request {
  return new Request('https://example.com/v1/leaderboard/submit', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /v1/leaderboard/submit -- weekly scoping (1z.33)', () => {
  // Pin time to Wed 2026-05-20 20:00 UTC (13:00 PDT). The Sunday-Pacific
  // week-start key is still '2026-05-17' (unchanged from the original
  // Sunday pin, so every week_start assertion below holds), but placing
  // "now" mid-week gives the W585 step_total velocity clamp plenty of
  // headroom (elapsed ≈ 4 days × 100k/day = 400k since W1203) so the
  // suite's synthetic high-value submits (88k, 104k) still validate. The
  // clamp's own boundary behavior is covered in its dedicated describe below.
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.UTC(2026, 4, 20, 20, 0, 0)));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('tags step_total submits with the current Sunday-UTC week_start', async () => {
    const db = makeDb({ current_value: 12000, best_value: 12000 });
    const env = makeEnv(db);
    const res = await handleLeaderboardSubmit(makeReq({ metric: 'step_total', current_value: 12000 }), env, session);
    expect(res.status).toBe(200);

    const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
    const insert = calls.find(c => c.sql.includes('INSERT INTO leaderboard_snapshots'));
    expect(insert).toBeDefined();
    // 6th bind arg is week_start (after user_id, metric, current_value, best_value, updated_at)
    expect(insert!.binds[0]).toBe('user-abc');
    expect(insert!.binds[1]).toBe('step_total');
    expect(insert!.binds[2]).toBe(12000);
    expect(insert!.binds[3]).toBe(12000);
    expect(typeof insert!.binds[4]).toBe('number'); // updated_at
    expect(insert!.binds[5]).toBe('2026-05-17');     // week_start
  });

  it('writes NULL week_start for non-weekly metrics (sleep_streak)', async () => {
    const db = makeDb({ current_value: 14, best_value: 22 });
    const env = makeEnv(db);
    const res = await handleLeaderboardSubmit(makeReq({ metric: 'sleep_streak', current_value: 14 }), env, session);
    expect(res.status).toBe(200);

    const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
    const insert = calls.find(c => c.sql.includes('INSERT INTO leaderboard_snapshots'));
    expect(insert).toBeDefined();
    expect(insert!.binds[1]).toBe('sleep_streak');
    expect(insert!.binds[5]).toBe(null);
  });

  it('writes NULL week_start for bedtime_streak', async () => {
    const db = makeDb({ current_value: 7, best_value: 10 });
    const env = makeEnv(db);
    const res = await handleLeaderboardSubmit(makeReq({ metric: 'bedtime_streak', current_value: 7 }), env, session);
    expect(res.status).toBe(200);

    const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
    const insert = calls.find(c => c.sql.includes('INSERT INTO leaderboard_snapshots'));
    expect(insert!.binds[5]).toBe(null);
  });

  // ── v3 Phase 1z.140 — trusted-source self-heal CASE ─────────────
  // Bug repro: Sunday-rollover device-local/UTC mismatch (pre-w18)
  // submitted last week's step total under the new Sunday-UTC
  // week_start. 1z.131 monotonic MAX then protected the contaminated
  // value all week. Fix: trusted w19+ clients send weekly_sum_source
  // = 'client_sunday_utc_v2'; the FIRST trusted submit for a
  // (user, metric) row whose stored source is NULL overrides MAX
  // and accepts the trusted lower value, then subsequent submits
  // revert to MAX (the trust marker is sticky).
  it('SQL contains the 1z.140 trusted-source self-heal CASE branch before the MAX branch', async () => {
    const db = makeDb({ current_value: 80886, best_value: 82939 });
    const env = makeEnv(db);
    await handleLeaderboardSubmit(
      makeReq({ metric: 'step_total', current_value: 7308, weekly_sum_source: 'client_sunday_utc_v2' }),
      env, session,
    );
    const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
    const insert = calls.find(c => c.sql.includes('INSERT INTO leaderboard_snapshots'))!;
    // Insert column list must include weekly_sum_source (1z.140 column).
    expect(insert.sql).toMatch(/INSERT INTO leaderboard_snapshots[\s\S]+weekly_sum_source/i);
    // Trusted self-heal branch: excluded.weekly_sum_source IS NOT NULL
    // AND existing.weekly_sum_source IS NULL AND same week → trust new.
    expect(insert.sql).toMatch(/excluded\.weekly_sum_source\s+IS\s+NOT\s+NULL/i);
    expect(insert.sql).toMatch(/leaderboard_snapshots\.weekly_sum_source\s+IS\s+NULL/i);
    // Self-heal branch must precede MAX branch so it fires first.
    const heal = insert.sql.search(/leaderboard_snapshots\.weekly_sum_source\s+IS\s+NULL/i);
    const max  = insert.sql.search(/MAX\(leaderboard_snapshots\.current_value/i);
    expect(heal).toBeGreaterThan(-1);
    expect(max).toBeGreaterThan(heal);
    // Trust marker persisted via COALESCE so NULL submits cannot wipe it.
    expect(insert.sql).toMatch(/weekly_sum_source\s*=\s*COALESCE\(excluded\.weekly_sum_source,\s*leaderboard_snapshots\.weekly_sum_source\)/i);
    // 7th bind arg = weekly_sum_source value.
    expect(insert.binds[6]).toBe('client_sunday_utc_v2');
  });

  it('client_pacific_week_v1 is also accepted as a trusted source (1z.218)', async () => {
    const db = makeDb({ current_value: 5000, best_value: 35000 });
    const env = makeEnv(db);
    await handleLeaderboardSubmit(
      makeReq({ metric: 'step_total', current_value: 7308, weekly_sum_source: 'client_pacific_week_v1' }),
      env, session,
    );
    const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
    const insert = calls.find(c => c.sql.includes('INSERT INTO leaderboard_snapshots'))!;
    // 7th bind = weekly_sum_source value. Trusted tag must persist
    // verbatim during the UTC -> Pacific transition window.
    expect(insert.binds[6]).toBe('client_pacific_week_v1');
  });

  it('unrecognised weekly_sum_source values are persisted as NULL (untrusted)', async () => {
    const db = makeDb({ current_value: 5000, best_value: 35000 });
    const env = makeEnv(db);
    await handleLeaderboardSubmit(
      makeReq({ metric: 'step_total', current_value: 5000, weekly_sum_source: 'totally_made_up_tag' }),
      env, session,
    );
    const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
    const insert = calls.find(c => c.sql.includes('INSERT INTO leaderboard_snapshots'))!;
    expect(insert.binds[6]).toBe(null);
  });

  it('missing weekly_sum_source persists NULL (back-compat for pre-w19 clients)', async () => {
    const db = makeDb({ current_value: 5000, best_value: 35000 });
    const env = makeEnv(db);
    await handleLeaderboardSubmit(makeReq({ metric: 'step_total', current_value: 5000 }), env, session);
    const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
    const insert = calls.find(c => c.sql.includes('INSERT INTO leaderboard_snapshots'))!;
    expect(insert.binds[6]).toBe(null);
  });

  // v3 Phase 1z.216 — cross-week untrusted submit guard. Reproduces
  // the May 30 contamination: an untrusted client at the UTC weekly
  // rollover boundary submits its (device-local-computed) cumulative
  // step total; server stamps the new week_start; without this guard
  // the ELSE branch wrote last week's total under the new period_key.
  // The new SQL CASE forces current_value=0 when (a) the submit
  // carries no trusted source tag AND (b) the new submit's week_start
  // differs from the existing row's week_start. Honest cross-week
  // re-entry by trusted clients still ratchets up via the self-heal
  // branch; same-week behavior unchanged.
  it('untrusted cross-week submit zeroes current_value (1z.216 guard)', async () => {
    const db = makeDb({ current_value: 78684, best_value: 82939 });
    const env = makeEnv(db);
    await handleLeaderboardSubmit(
      makeReq({ metric: 'step_total', current_value: 5000 }),
      env, session,
    );
    const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
    const insert = calls.find(c => c.sql.includes('INSERT INTO leaderboard_snapshots'))!;
    // SQL must contain the guard WHEN clause that returns 0 for an
    // untrusted cross-week submit.
    expect(insert.sql).toMatch(/excluded\.weekly_sum_source\s+IS\s+NULL/i);
    expect(insert.sql).toMatch(/excluded\.week_start\s*<>\s*leaderboard_snapshots\.week_start/i);
    // The guard branch's THEN clause is literally `0` (not MAX/value).
    // Pin its presence by searching for a `THEN 0` in the SQL body
    // that follows the cross-week WHEN block.
    const guardIdx = insert.sql.search(/excluded\.week_start\s*<>\s*leaderboard_snapshots\.week_start/i);
    expect(guardIdx).toBeGreaterThan(-1);
    const guardTail = insert.sql.slice(guardIdx);
    expect(guardTail).toMatch(/THEN\s+0/i);
  });

  it('trusted cross-week submit is NOT zeroed by the 1z.216 guard', async () => {
    // The guard's WHEN clause requires excluded.weekly_sum_source
    // IS NULL. A submit carrying the trusted v2 tag must bypass the
    // guard so honest cross-week values write normally — the next
    // same-week submit then uses the existing MAX branch.
    const db = makeDb({ current_value: 78684, best_value: 82939 });
    const env = makeEnv(db);
    await handleLeaderboardSubmit(
      makeReq({ metric: 'step_total', current_value: 5000, weekly_sum_source: 'client_sunday_utc_v2' }),
      env, session,
    );
    const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
    const insert = calls.find(c => c.sql.includes('INSERT INTO leaderboard_snapshots'))!;
    // Sanity: the trusted-tag bind is in position 7.
    expect(insert.binds[6]).toBe('client_sunday_utc_v2');
    // The guard's NULL check makes a trusted submit ineligible for
    // the zero branch. (Verified structurally — SQL still contains
    // the IS NULL clause but the runtime never hits it.) The
    // self-heal branch above the guard is what fires for trusted
    // submits with NULL-stored existing source.
    expect(insert.sql).toMatch(/excluded\.weekly_sum_source\s+IS\s+NOT\s+NULL\s+AND\s+leaderboard_snapshots\.weekly_sum_source\s+IS\s+NULL/i);
  });

  it('CASE ordering: cross-week guard sits AFTER same-week MAX and BEFORE the ELSE', async () => {
    // Branch precedence matters. The guard must fire only when
    // (a) source is null AND (b) weeks differ. Same-week MAX must
    // still win when weeks match, even for untrusted clients. ELSE
    // remains the catch-all for NULL-week / non-weekly metrics.
    const db = makeDb({ current_value: 1000, best_value: 1000 });
    const env = makeEnv(db);
    await handleLeaderboardSubmit(
      makeReq({ metric: 'step_total', current_value: 1500 }),
      env, session,
    );
    const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
    const insert = calls.find(c => c.sql.includes('INSERT INTO leaderboard_snapshots'))!;
    const sql = insert.sql;
    const sameWeekMax = sql.search(/MAX\(leaderboard_snapshots\.current_value/);
    const guardWhen  = sql.search(/excluded\.week_start\s*<>\s*leaderboard_snapshots\.week_start/i);
    const elseToken  = sql.search(/ELSE\s+excluded\.current_value/i);
    expect(sameWeekMax).toBeGreaterThan(-1);
    expect(guardWhen).toBeGreaterThan(-1);
    expect(elseToken).toBeGreaterThan(-1);
    expect(sameWeekMax).toBeLessThan(guardWhen);
    expect(guardWhen).toBeLessThan(elseToken);
  });

  // v3 Phase 1z.216F — untrusted same-week NULL-source freeze guard.
  // Reproduces the May 31 recontamination: ops cleaned Galilea's
  // contaminated 78684 down to 0 with weekly_sum_source left NULL.
  // Her untrusted client resubmitted 78684 against the same
  // week_start; the 1z.131 same-week MAX branch fired (no source
  // check) and MAX(0, 78684) restored the contamination. The new
  // freeze branch closes the loop: when both incoming and existing
  // rows have NULL weekly_sum_source AND the same week_start, the
  // current_value is held constant. Only a trusted submit (handled
  // by the self-heal branch above) can raise it.
  it('untrusted same-week NULL-source submit cannot raise an existing NULL-source row (1z.216F freeze)', async () => {
    const db = makeDb({ current_value: 0, best_value: 78684 });
    const env = makeEnv(db);
    await handleLeaderboardSubmit(
      makeReq({ metric: 'step_total', current_value: 78684 }),
      env, session,
    );
    const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
    const insert = calls.find(c => c.sql.includes('INSERT INTO leaderboard_snapshots'))!;
    const sql = insert.sql;
    // The new branch must contain BOTH IS NULL clauses (incoming +
    // stored) AND same-week predicate AND the THEN must reference
    // leaderboard_snapshots.current_value (freeze), not MAX, not 0.
    expect(sql).toMatch(
      /WHEN\s+excluded\.weekly_sum_source\s+IS\s+NULL\s+AND\s+leaderboard_snapshots\.weekly_sum_source\s+IS\s+NULL\s+AND\s+excluded\.week_start\s+IS\s+NOT\s+NULL\s+AND\s+leaderboard_snapshots\.week_start\s*=\s*excluded\.week_start\s+THEN\s+leaderboard_snapshots\.current_value/i,
    );
  });

  it('1z.216F freeze sits AFTER the self-heal branch and BEFORE the same-week MAX', async () => {
    // Branch ordering: trusted self-heal must still beat the freeze
    // (so trusted submits can raise a NULL-source cleaned row), and
    // the freeze must beat the unconditional same-week MAX (so an
    // untrusted re-submit cannot resurrect a contaminated value).
    const db = makeDb({ current_value: 0, best_value: 78684 });
    const env = makeEnv(db);
    await handleLeaderboardSubmit(
      makeReq({ metric: 'step_total', current_value: 1500 }),
      env, session,
    );
    const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
    const insert = calls.find(c => c.sql.includes('INSERT INTO leaderboard_snapshots'))!;
    const sql = insert.sql;
    const selfHeal = sql.search(/excluded\.weekly_sum_source\s+IS\s+NOT\s+NULL\s+AND\s+leaderboard_snapshots\.weekly_sum_source\s+IS\s+NULL/i);
    const freeze   = sql.search(/excluded\.weekly_sum_source\s+IS\s+NULL\s+AND\s+leaderboard_snapshots\.weekly_sum_source\s+IS\s+NULL/i);
    const maxIdx   = sql.search(/MAX\(leaderboard_snapshots\.current_value/);
    expect(selfHeal).toBeGreaterThan(-1);
    expect(freeze).toBeGreaterThan(-1);
    expect(maxIdx).toBeGreaterThan(-1);
    expect(selfHeal).toBeLessThan(freeze);
    expect(freeze).toBeLessThan(maxIdx);
  });

  it('trusted same-week submit against NULL-source row STILL self-heals (freeze does not block trust)', async () => {
    // The freeze must only fire for *untrusted* incoming submits.
    // A w83+ client carrying client_pacific_week_v1 against a
    // cleaned NULL-source row must heal the row via the self-heal
    // branch sitting above the freeze.
    const db = makeDb({ current_value: 0, best_value: 78684 });
    const env = makeEnv(db);
    await handleLeaderboardSubmit(
      makeReq({
        metric: 'step_total',
        current_value: 2500,
        weekly_sum_source: 'client_pacific_week_v1',
      }),
      env, session,
    );
    const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
    const insert = calls.find(c => c.sql.includes('INSERT INTO leaderboard_snapshots'))!;
    // Trusted source bind sits at position 7 (0-indexed 6). Confirms
    // the trusted tag reached the SQL — the self-heal branch then
    // wins over the freeze because it sits earlier in the CASE.
    expect(insert.binds[6]).toBe('client_pacific_week_v1');
  });

  it('untrusted same-week submit against TRUSTED stored row still uses MAX (freeze only blocks NULL→NULL)', async () => {
    // If the stored row already has a trust marker, the freeze
    // condition `leaderboard_snapshots.weekly_sum_source IS NULL`
    // is false and the freeze does not fire. The 1z.131 same-week
    // MAX branch handles the value. (Same-week downward submits
    // are protected by MAX; upward submits ratchet up.)
    // Note: this scenario is rare in practice because trust marks
    // persist forever, but locks the precedence definition.
    // The makeDb helper only models current_value + best_value; the
    // freeze branch ordering is locked structurally, so we don't
    // need to vary the existing weekly_sum_source for this test.
    const db = makeDb({ current_value: 5000, best_value: 5000 });
    const env = makeEnv(db);
    await handleLeaderboardSubmit(
      makeReq({ metric: 'step_total', current_value: 7000 }),
      env, session,
    );
    const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
    const insert = calls.find(c => c.sql.includes('INSERT INTO leaderboard_snapshots'))!;
    // The SQL still emits the MAX branch — runtime path is what
    // matters; we lock it structurally by ensuring the MAX clause
    // remains in the CASE body.
    expect(insert.sql).toMatch(/MAX\(leaderboard_snapshots\.current_value,\s*excluded\.current_value\)/i);
  });

  it('weekly_step_records also has the 1z.140 self-heal CASE branch', async () => {
    const db = makeDb({ current_value: 80886, best_value: 82939 });
    const env = makeEnv(db);
    await handleLeaderboardSubmit(
      makeReq({ metric: 'step_total', current_value: 7308, weekly_sum_source: 'client_sunday_utc_v2' }),
      env, session,
    );
    const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
    const wsrInsert = calls.find(c => c.sql.includes('INSERT INTO weekly_step_records'));
    expect(wsrInsert).toBeDefined();
    // Hall of Fame insert now writes 7 cols (incl. weekly_sum_source).
    expect(wsrInsert!.sql).toMatch(/INSERT INTO weekly_step_records[\s\S]+weekly_sum_source/i);
    expect(wsrInsert!.sql).toMatch(/excluded\.weekly_sum_source\s+IS\s+NOT\s+NULL/i);
    expect(wsrInsert!.sql).toMatch(/weekly_step_records\.weekly_sum_source\s+IS\s+NULL/i);
    // Trust marker persisted via COALESCE.
    expect(wsrInsert!.sql).toMatch(/weekly_sum_source\s*=\s*COALESCE\(excluded\.weekly_sum_source,\s*weekly_step_records\.weekly_sum_source\)/i);
    // Trust tag is the 7th bind arg on this insert too.
    expect(wsrInsert!.binds[6]).toBe('client_sunday_utc_v2');
  });

  // ── v3 Phase 1z.131 — same-week monotonic current_value ──────────
  // Bug repro: rendiesel submitted step_total=101,259 then later
  // 73,840 same week. Previously current_value was overwritten to
  // 73,840 even though best_value+weekly_step_records preserved 101K
  // — producing the "100K Club shows 101K but This Week shows 73K"
  // mismatch. Fix is a CASE in the ON CONFLICT clause that pins
  // current_value to MAX(existing, new) when weeks match.
  it('current_value is MAX-preserved within the same week for weekly metrics (step_total)', async () => {
    const db = makeDb({ current_value: 5000, best_value: 35000 });
    const env = makeEnv(db);
    await handleLeaderboardSubmit(makeReq({ metric: 'step_total', current_value: 5000 }), env, session);

    const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
    const insert = calls.find(c => c.sql.includes('INSERT INTO leaderboard_snapshots'))!;
    // SQL must contain the same-week monotonic CASE for current_value.
    // Match shape: CASE WHEN ... week_start IS NOT NULL ... = excluded.week_start
    // THEN MAX(... current_value, excluded.current_value) ELSE excluded.current_value END
    expect(insert.sql).toMatch(/current_value\s*=\s*CASE/i);
    expect(insert.sql).toMatch(/excluded\.week_start\s+IS\s+NOT\s+NULL/i);
    expect(insert.sql).toMatch(/leaderboard_snapshots\.week_start\s*=\s*excluded\.week_start/i);
    expect(insert.sql).toMatch(/MAX\(leaderboard_snapshots\.current_value,\s*excluded\.current_value\)/i);
    // ELSE branch must fall through to the new value (cross-week / NULL).
    expect(insert.sql).toMatch(/ELSE\s+excluded\.current_value/i);
  });

  it('current_value MAX-preservation also applies to flights_climbed (weekly cumulative)', async () => {
    const db = makeDb({ current_value: 50, best_value: 77 });
    const env = makeEnv(db);
    await handleLeaderboardSubmit(makeReq({ metric: 'flights_climbed', current_value: 50 }), env, session);

    const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
    const insert = calls.find(c => c.sql.includes('INSERT INTO leaderboard_snapshots'))!;
    // Same CASE clause covers flights_climbed because it's a weekly metric
    // (week_start is non-NULL via WEEKLY_METRICS in metrics.ts).
    expect(insert.sql).toMatch(/current_value\s*=\s*CASE/i);
    expect(insert.sql).toMatch(/MAX\(leaderboard_snapshots\.current_value,\s*excluded\.current_value\)/i);
  });

  it('streak metrics (sleep_streak) hit the ELSE branch — current_value can decrease when streak breaks', async () => {
    const db = makeDb({ current_value: 12, best_value: 22 });
    const env = makeEnv(db);
    // streak broke; client submits 0
    await handleLeaderboardSubmit(makeReq({ metric: 'sleep_streak', current_value: 0 }), env, session);

    const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
    const insert = calls.find(c => c.sql.includes('INSERT INTO leaderboard_snapshots'))!;
    // week_start bound as NULL for non-weekly metrics — the
    // `excluded.week_start IS NOT NULL` guard falls through to ELSE
    // and current_value gets overwritten with the new (lower) value.
    expect(insert.binds[5]).toBe(null);
    expect(insert.sql).toMatch(/ELSE\s+excluded\.current_value/i);
  });

  it('INSERT SQL preserves week_start on conflict so new-week resubmits overwrite the prior tag', async () => {
    const db = makeDb({ current_value: 5000, best_value: 35000 });
    const env = makeEnv(db);
    await handleLeaderboardSubmit(makeReq({ metric: 'step_total', current_value: 5000 }), env, session);

    const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
    const insert = calls.find(c => c.sql.includes('INSERT INTO leaderboard_snapshots'))!;
    // ON CONFLICT clause must update week_start to excluded.week_start
    // -- otherwise a user submitting in week W+1 would keep their stale
    // week W tag and never appear in the new week's ranking.
    expect(insert.sql).toMatch(/ON CONFLICT[\s\S]+week_start\s*=\s*excluded\.week_start/i);
  });

  it('still awards 100K accolade when step_total >= 100000 (best_value preserved across weeks)', async () => {
    const db = makeDb({ current_value: 104821, best_value: 104821 });
    const env = makeEnv(db);
    const res = await handleLeaderboardSubmit(makeReq({ metric: 'step_total', current_value: 104821 }), env, session);
    expect(res.status).toBe(200);

    const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
    // user_accolades INSERT is the second write
    const accoladeInsert = calls.find(c => c.sql.includes('INSERT INTO user_accolades'));
    expect(accoladeInsert).toBeDefined();
    // unlock_week_start and last_qualified_week_start both reference '2026-05-17'
    expect(accoladeInsert!.binds).toContain('2026-05-17');
    expect(accoladeInsert!.binds).toContain('step_100k_club');
  });

  // ── v3 Phase 1z.36 — Weekly Steps Hall of Fame write path ──────
  it('writes a weekly_step_records row on a real-user step_total submit', async () => {
    const db = makeDb({ current_value: 88420, best_value: 88420 });
    const env = makeEnv(db);
    const res = await handleLeaderboardSubmit(makeReq({ metric: 'step_total', current_value: 88420 }), env, session);
    expect(res.status).toBe(200);

    const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
    const wsrInsert = calls.find(c => c.sql.includes('INSERT INTO weekly_step_records'));
    expect(wsrInsert).toBeDefined();
    // bind layout: id, user_id, week_start, steps, created_at, updated_at
    expect(wsrInsert!.binds[1]).toBe('user-abc');
    expect(wsrInsert!.binds[2]).toBe('2026-05-17');
    expect(wsrInsert!.binds[3]).toBe(88420);
  });

  it('weekly_step_records UPSERT preserves the higher value (same-week lower resubmit cannot reduce)', async () => {
    const db = makeDb({ current_value: 50000, best_value: 88420 });
    const env = makeEnv(db);
    await handleLeaderboardSubmit(makeReq({ metric: 'step_total', current_value: 50000 }), env, session);
    const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
    const wsrInsert = calls.find(c => c.sql.includes('INSERT INTO weekly_step_records'));
    expect(wsrInsert).toBeDefined();
    // ON CONFLICT clause must use MAX(weekly_step_records.steps, excluded.steps).
    // 1z.140 added a trusted-source self-heal CASE around this so the MAX
    // lives in the ELSE branch — same monotonic protection for untrusted /
    // legacy submits, which is the path this test exercises (no
    // weekly_sum_source on the submit body → treated as untrusted).
    expect(wsrInsert!.sql).toMatch(/ELSE\s+MAX\(weekly_step_records\.steps,\s*excluded\.steps\)/i);
  });

  it('does NOT write weekly_step_records for sleep_streak or bedtime_streak', async () => {
    const db = makeDb({ current_value: 14, best_value: 22 });
    const env = makeEnv(db);
    await handleLeaderboardSubmit(makeReq({ metric: 'sleep_streak', current_value: 14 }), env, session);
    const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
    const wsrInsert = calls.find(c => c.sql.includes('INSERT INTO weekly_step_records'));
    expect(wsrInsert).toBeUndefined();
  });

  // ── v3 Phase 1z.38 — Hall of Fame write isolation ──────────────
  // The weekly_step_records INSERT is wrapped in try/catch so a
  // missing table (e.g. worker deployed before migration 0009) or
  // any other transient failure on the HoF write degrades to a
  // logged warning while the rest of the submit completes normally.
  describe('Hall of Fame write isolation (1z.38)', () => {
    // Build a DB that throws on the weekly_step_records INSERT only.
    // All other prepare(...).run() / .first() calls behave normally.
    function makeDbWithHofThrow(snapshotRow: { current_value: number; best_value: number }) {
      const calls: CapturedCall[] = [];
      return {
        prepare: (sql: string) => ({
          bind: (...args: unknown[]) => {
            calls.push({ sql, binds: args });
            const isHofWrite = sql.includes('INSERT INTO weekly_step_records');
            return {
              all:   async () => ({ results: [], success: true, meta: {} }),
              first: async () => {
                if (sql.includes('FROM leaderboard_snapshots')) return snapshotRow;
                if (sql.includes('FROM users')) return { apple_sub: 'apple_real_user' };
                return null;
              },
              run: async () => {
                if (isHofWrite) {
                  throw new Error('D1_ERROR: no such table: weekly_step_records');
                }
                return { success: true, meta: { changes: 1 } };
              },
            };
          },
        }),
        _calls: () => calls,
      } as unknown as D1Database & { _calls: () => CapturedCall[] };
    }

    it('submit still returns 200 when the HoF INSERT throws', async () => {
      const db  = makeDbWithHofThrow({ current_value: 12000, best_value: 12000 });
      const env = makeEnv(db);
      const res = await handleLeaderboardSubmit(makeReq({ metric: 'step_total', current_value: 12000 }), env, session);
      expect(res.status).toBe(200);
      const body = (await res.json()) as { metric: string; current_value: number; best_value: number };
      expect(body.metric).toBe('step_total');
      expect(body.current_value).toBe(12000);
    });

    it('leaderboard_snapshots upsert still ran when HoF throws (core write not skipped)', async () => {
      const db  = makeDbWithHofThrow({ current_value: 12000, best_value: 12000 });
      const env = makeEnv(db);
      await handleLeaderboardSubmit(makeReq({ metric: 'step_total', current_value: 12000 }), env, session);
      const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
      const snapInsert = calls.find(c => c.sql.includes('INSERT INTO leaderboard_snapshots'));
      expect(snapInsert).toBeDefined();
      // Belt-and-suspenders: the HoF INSERT was also attempted (proves
      // we're not just skipping it).
      const hofInsert = calls.find(c => c.sql.includes('INSERT INTO weekly_step_records'));
      expect(hofInsert).toBeDefined();
    });

    it('100K accolade still awards when HoF throws and value >= 100000', async () => {
      const db  = makeDbWithHofThrow({ current_value: 104821, best_value: 104821 });
      const env = makeEnv(db);
      const res = await handleLeaderboardSubmit(makeReq({ metric: 'step_total', current_value: 104821 }), env, session);
      expect(res.status).toBe(200);
      const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
      const accoladeInsert = calls.find(c => c.sql.includes('INSERT INTO user_accolades'));
      expect(accoladeInsert).toBeDefined();
      expect(accoladeInsert!.binds).toContain('step_100k_club');
      expect(accoladeInsert!.binds).toContain('2026-05-17');
    });

    it('logs a clear warning when the HoF write fails', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      try {
        const db  = makeDbWithHofThrow({ current_value: 12000, best_value: 12000 });
        const env = makeEnv(db);
        await handleLeaderboardSubmit(makeReq({ metric: 'step_total', current_value: 12000 }), env, session);
        expect(warnSpy).toHaveBeenCalled();
        const msg = warnSpy.mock.calls.map(c => c.join(' ')).join(' ');
        expect(msg).toMatch(/hall-of-fame/i);
        expect(msg).toMatch(/weekly_step_records/);
        expect(msg).toMatch(/user-abc/);
        expect(msg).toMatch(/2026-05-17/);
      } finally {
        warnSpy.mockRestore();
      }
    });

    it('normal HoF write still works when the DB is healthy', async () => {
      // Uses the standard makeDb (no throw). Mirrors the 1z.36 happy-path
      // assertion -- ensures the try/catch wrapper doesn't accidentally
      // suppress successful writes.
      const db  = makeDb({ current_value: 88420, best_value: 88420 });
      const env = makeEnv(db);
      await handleLeaderboardSubmit(makeReq({ metric: 'step_total', current_value: 88420 }), env, session);
      const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
      const hofInsert = calls.find(c => c.sql.includes('INSERT INTO weekly_step_records'));
      expect(hofInsert).toBeDefined();
      expect(hofInsert!.binds[2]).toBe('2026-05-17');
      expect(hofInsert!.binds[3]).toBe(88420);
    });
  });

  // ── W585 — step_total day-of-week velocity clamp ────────────────
  // The flat cap alone (150k) let a fabricated near-cap value dominate the
  // shared board on day 1 of the week and permanently poison the MAX-sticky
  // best_value → Hall-of-Fame / 100K-club accolades. The clamp rejects any
  // step_total above elapsedDays × 100k BEFORE any DB write. W1203 took the
  // 150k cap out (owner: "Take out the step cap"); the flat bound is now
  // 700k = 7 × 100k, so the clamp is the only line.
  describe('step_total velocity clamp (W585)', () => {
    it('rejects an implausible day-1 (Sunday) submit above the elapsed-day ceiling', async () => {
      // Sunday 2026-05-17 06:00 PDT → elapsed = 1 day → ceiling = 100k.
      vi.setSystemTime(new Date(Date.UTC(2026, 4, 17, 13, 0, 0)));
      const db = makeDb(null);
      const env = makeEnv(db);
      const res = await handleLeaderboardSubmit(makeReq({ metric: 'step_total', current_value: 120000 }), env, session);
      expect(res.status).toBe(400);
      const body = (await res.json()) as { error: string };
      expect(body.error).toBe('INVALID_VALUE');
      // No DB write happened — the clamp returns before the upsert/accolade.
      const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
      expect(calls.find(c => c.sql.includes('INSERT INTO leaderboard_snapshots'))).toBeUndefined();
      expect(calls.find(c => c.sql.includes('INSERT INTO user_accolades'))).toBeUndefined();
    });

    it('accepts a normal day-1 accumulation under the ceiling', async () => {
      vi.setSystemTime(new Date(Date.UTC(2026, 4, 17, 13, 0, 0)));   // day 1 → 100k ceiling
      const db = makeDb({ current_value: 40000, best_value: 40000 });
      const env = makeEnv(db);
      const res = await handleLeaderboardSubmit(makeReq({ metric: 'step_total', current_value: 40000 }), env, session);
      expect(res.status).toBe(200);
      const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
      expect(calls.find(c => c.sql.includes('INSERT INTO leaderboard_snapshots'))).toBeDefined();
    });

    it('W1203: the 150k cap is gone — a real 243,095-step week (Sunday to Friday) is stored as it is', async () => {
      // Friday 2026-05-22 13:00 PDT → elapsed = 6 → ceiling = 600k.
      vi.setSystemTime(new Date(Date.UTC(2026, 4, 22, 20, 0, 0)));
      const db = makeDb({ current_value: 243095, best_value: 243095 });
      const env = makeEnv(db);
      const res = await handleLeaderboardSubmit(makeReq({ metric: 'step_total', current_value: 243095 }), env, session);
      expect(res.status).toBe(200);
      const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
      const up = calls.find(c => c.sql.includes('INSERT INTO leaderboard_snapshots'));
      expect(up).toBeDefined();
      expect(up!.binds).toContain(243095);
    });

    it('allows a full-week (day-7 Saturday) total up to 700k, the 7 × 100k line', async () => {
      // Saturday 2026-05-23 13:00 PDT → week_start still 2026-05-17, elapsed = 7 → ceiling = 700k.
      vi.setSystemTime(new Date(Date.UTC(2026, 4, 23, 20, 0, 0)));
      const db = makeDb({ current_value: 328394, best_value: 328394 });
      const env = makeEnv(db);
      const res = await handleLeaderboardSubmit(makeReq({ metric: 'step_total', current_value: 328394 }), env, session);
      expect(res.status).toBe(200);
    });

    // W1206 — phones before 3.0.25 cut the week at 150,000 before sending; the cloud save holds the
    // real days. Killua's week of 2026-11-08, moved onto the 2026-05-17 test week.
    const killuaDays = {
      '2026-05-16': 39203,   // the Saturday before: not this week
      '2026-05-17': 44469, '2026-05-18': 22190, '2026-05-19': 34632,
      '2026-05-20': 47469, '2026-05-21': 61121, '2026-05-22': 33214,
    };
    const stored = (db: D1Database) => {
      const calls = (db as unknown as { _calls(): CapturedCall[] })._calls();
      return {
        board: calls.find(c => c.sql.includes('INSERT INTO leaderboard_snapshots'))!.binds[2],
        hof: calls.find(c => c.sql.includes('INSERT INTO weekly_step_records'))!.binds[3],
        club: calls.find(c => c.sql.includes('INSERT INTO user_accolades'))!.binds[5],
        read: calls.some(c => c.sql.includes('FROM user_state_snapshots')),
      };
    };

    it('W1206: an old phone\'s 150,000 is replaced by the synced days of this week (243,095)', async () => {
      vi.setSystemTime(new Date(Date.UTC(2026, 4, 23, 11, 0, 0)));   // Saturday 04:00 PDT, day 7
      const db = makeDb({ current_value: 243095, best_value: 243095 }, killuaDays);
      const res = await handleLeaderboardSubmit(makeReq({ metric: 'step_total', current_value: 150000 }), makeEnv(db), session);
      expect(res.status).toBe(200);
      expect(stored(db)).toEqual({ board: 243095, hof: 243095, club: 243095, read: true });
    });

    it('W1206: the synced days still answer to the velocity line', async () => {
      vi.setSystemTime(new Date(Date.UTC(2026, 4, 18, 20, 0, 0)));   // Monday, day 2 → 200k
      const db = makeDb(null, { '2026-05-17': 99000, '2026-05-18': 250000 });
      await handleLeaderboardSubmit(makeReq({ metric: 'step_total', current_value: 150000 }), makeEnv(db), session);
      expect(stored(db).board).toBe(199000);   // a 250k day counts as 100k, then the 200k line
    });

    it('W1206: no save, or a save that says less, keeps the 150,000', async () => {
      vi.setSystemTime(new Date(Date.UTC(2026, 4, 23, 11, 0, 0)));
      const none = makeDb(null, null);
      await handleLeaderboardSubmit(makeReq({ metric: 'step_total', current_value: 150000 }), makeEnv(none), session);
      expect(stored(none).board).toBe(150000);
      const less = makeDb(null, { '2026-05-17': 20000 });
      await handleLeaderboardSubmit(makeReq({ metric: 'step_total', current_value: 150000 }), makeEnv(less), session);
      expect(stored(less).board).toBe(150000);
    });

    it('W1206: any other value is taken as sent, without reading the save', async () => {
      vi.setSystemTime(new Date(Date.UTC(2026, 4, 23, 11, 0, 0)));
      const db = makeDb(null, killuaDays);
      await handleLeaderboardSubmit(makeReq({ metric: 'step_total', current_value: 149999 }), makeEnv(db), session);
      expect(stored(db)).toEqual({ board: 149999, hof: 149999, club: 149999, read: false });
    });

    it('still rejects a number no one can walk: above 100k a day on average', async () => {
      vi.setSystemTime(new Date(Date.UTC(2026, 4, 23, 20, 0, 0)));   // day 7 → 700k
      const db = makeDb(null);
      const env = makeEnv(db);
      const res = await handleLeaderboardSubmit(makeReq({ metric: 'step_total', current_value: 700001 }), env, session);
      expect(res.status).toBe(400);
      const body = (await res.json()) as { error: string };
      expect(body.error).toBe('INVALID_VALUE');
    });
  });

  it('does NOT write weekly_step_records for sim users (apple_sub LIKE sim_test_%)', async () => {
    // Override the users SELECT to return a sim apple_sub. The default
    // helper returns 'apple_real_user'; this test re-stubs to return a
    // sim_test_ apple_sub so the isSimUser guard short-circuits.
    const calls: CapturedCall[] = [];
    const simDb = {
      prepare: (sql: string) => ({
        bind: (...args: unknown[]) => {
          calls.push({ sql, binds: args });
          return {
            all: async () => ({ results: [], success: true, meta: {} }),
            first: async () => {
              if (sql.includes('FROM users')) return { apple_sub: 'sim_test_alpha' };
              if (sql.includes('FROM leaderboard_snapshots')) return { current_value: 10000, best_value: 10000 };
              return null;
            },
            run: async () => ({ success: true, meta: { changes: 1 } }),
          };
        },
      }),
    } as unknown as D1Database;
    const env = makeEnv(simDb);
    const res = await handleLeaderboardSubmit(makeReq({ metric: 'step_total', current_value: 10000 }), env, session);
    expect(res.status).toBe(200);
    const wsrInsert = calls.find(c => c.sql.includes('INSERT INTO weekly_step_records'));
    expect(wsrInsert).toBeUndefined();
    // Also: 100K branch should not fire even if value >=100000 (this test is
    // at 10000 so it doesn't, but the guard is shared).
    const accoladeInsert = calls.find(c => c.sql.includes('INSERT INTO user_accolades'));
    expect(accoladeInsert).toBeUndefined();
  });
});

// W1344 — owner 2026-11-27 (the Highest Floor board, after floor 101 was built): "This will need to be updated as well".
// floor_best now reads 101 for a hunter who beat the two claimants. An older app (100 at most) cannot pull it back down,
// and it is told 100 at most, so its W818 self-heal never fires; a 3.0.34+ app reads the true best from best_beyond.
describe('POST /v1/leaderboard/submit -- floor 101 (W1344)', () => {
  it('accepts floor_best 101, 102 (W1348, the King Black Dragon) and 103 (W1429, the Eternal Juggernaut), 104 (W1532, the Alchemist), 105 (W1545, the Architect) and refuses 106', async () => {
    const ok = await handleLeaderboardSubmit(makeReq({ metric: 'floor_best', current_value: 101 }), makeEnv(makeDb({ current_value: 101, best_value: 101 })), session);
    expect(ok.status).toBe(200);
    const ok2 = await handleLeaderboardSubmit(makeReq({ metric: 'floor_best', current_value: 102 }), makeEnv(makeDb({ current_value: 102, best_value: 102 })), session);
    expect(ok2.status).toBe(200);
    const j2 = await ok2.json() as { current_value: number; best_value: number; best_beyond: number };
    expect([j2.current_value, j2.best_value, j2.best_beyond]).toEqual([100, 100, 102]);
    const ok3 = await handleLeaderboardSubmit(makeReq({ metric: 'floor_best', current_value: 103 }), makeEnv(makeDb({ current_value: 103, best_value: 103 })), session);
    expect(ok3.status).toBe(200);
    const j3 = await ok3.json() as { current_value: number; best_value: number; best_beyond: number };
    expect([j3.current_value, j3.best_value, j3.best_beyond]).toEqual([100, 100, 103]);
    const ok4 = await handleLeaderboardSubmit(makeReq({ metric: 'floor_best', current_value: 104 }), makeEnv(makeDb({ current_value: 104, best_value: 104 })), session);   // W1532
    expect(ok4.status).toBe(200);
    const j4 = await ok4.json() as { current_value: number; best_value: number; best_beyond: number };
    expect([j4.current_value, j4.best_value, j4.best_beyond]).toEqual([100, 100, 104]);
    const ok5 = await handleLeaderboardSubmit(makeReq({ metric: 'floor_best', current_value: 105 }), makeEnv(makeDb({ current_value: 105, best_value: 105 })), session);   // W1545
    expect(ok5.status).toBe(200);
    const j5 = await ok5.json() as { current_value: number; best_value: number; best_beyond: number };
    expect([j5.current_value, j5.best_value, j5.best_beyond]).toEqual([100, 100, 105]);
    const bad = await handleLeaderboardSubmit(makeReq({ metric: 'floor_best', current_value: 106 }), makeEnv(makeDb()), session);
    expect(bad.status).toBe(400);
  });

  it('W1348 — an older app sending 100 keeps a stored 102', async () => {
    const db = makeDb({ current_value: 102, best_value: 102 });
    await handleLeaderboardSubmit(makeReq({ metric: 'floor_best', current_value: 100 }), makeEnv(db), session);
    expect(db._calls().find((c) => /INSERT INTO leaderboard_snapshots/.test(c.sql))!.binds.slice(1, 4)).toEqual(['floor_best', 102, 102]);
  });

  it('an older app sending 100 keeps a stored 101 (the upsert writes 101)', async () => {
    const db = makeDb({ current_value: 101, best_value: 101 });
    const res = await handleLeaderboardSubmit(makeReq({ metric: 'floor_best', current_value: 100 }), makeEnv(db), session);
    expect(res.status).toBe(200);
    const up = db._calls().find((c) => /INSERT INTO leaderboard_snapshots/.test(c.sql))!;
    expect(up.binds.slice(1, 4)).toEqual(['floor_best', 101, 101]);
  });

  it('a 100 with nothing past it stays 100; a lower floor is not lifted', async () => {
    const db = makeDb({ current_value: 100, best_value: 100 });
    await handleLeaderboardSubmit(makeReq({ metric: 'floor_best', current_value: 100 }), makeEnv(db), session);
    expect(db._calls().find((c) => /INSERT INTO leaderboard_snapshots/.test(c.sql))!.binds[2]).toBe(100);
    const db2 = makeDb({ current_value: 101, best_value: 101 });
    await handleLeaderboardSubmit(makeReq({ metric: 'floor_best', current_value: 40 }), makeEnv(db2), session);
    expect(db2._calls().find((c) => /INSERT INTO leaderboard_snapshots/.test(c.sql))!.binds[2]).toBe(40);
  });

  it('the reply says 100 at most, with the true best in best_beyond', async () => {
    const res = await handleLeaderboardSubmit(makeReq({ metric: 'floor_best', current_value: 101 }), makeEnv(makeDb({ current_value: 101, best_value: 101 })), session);
    const j = await res.json() as { current_value: number; best_value: number; best_beyond: number };
    expect([j.current_value, j.best_value, j.best_beyond]).toEqual([100, 100, 101]);
    const res2 = await handleLeaderboardSubmit(makeReq({ metric: 'floor_best', current_value: 90 }), makeEnv(makeDb({ current_value: 90, best_value: 100 })), session);
    const j2 = await res2.json() as { best_value: number; best_beyond: number };
    expect([j2.best_value, j2.best_beyond]).toEqual([100, 0]);
  });
});
