/**
 * W1517 — GET /v1/coop-boss/kills: the caller's co-op wins per boss, from the whole history (the Kill Log reads it so a
 * win the phone never saw is still counted). Wins only, and a seat counts when the hunter led or joined it.
 */
import { describe, expect, it, vi } from 'vitest';
vi.mock('../lib/apns', () => ({ notifyUser: vi.fn(async () => {}) }));
import { handleCoopBossKills } from './coop-boss';
import type { Env } from '../env';
import type { SessionPayload } from '../session-jwt';

function envWith(rows: Array<{ boss_id: string; n: number }>, ok = true) {
  const seen: { sql: string; binds: unknown[] } = { sql: '', binds: [] };
  const env = {
    RL_FRIENDS_READ: { limit: async () => ({ success: ok }) },
    DB: {
      prepare(sql: string) {
        seen.sql = sql;
        return { bind(...b: unknown[]) { seen.binds = b; return { all: async () => ({ results: rows }) }; } };
      },
    },
  } as unknown as Env;
  return { env, seen };
}
const session = { userId: 'u1' } as SessionPayload;
const req = new Request('https://x/v1/coop-boss/kills');

describe('W1517 co-op kills per boss', () => {
  it('returns each boss and its win count for the caller', async () => {
    const { env, seen } = envWith([{ boss_id: 'the_twin_maw', n: 128 }, { boss_id: 'the_grinning_god', n: 4 }]);
    const res = await handleCoopBossKills(req, env, session);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, kills: { the_twin_maw: 128, the_grinning_god: 4 } });
    expect(seen.binds).toEqual(['u1']);
    expect(seen.sql).toContain("status = 'completed' AND result = 'success'");
    expect(seen.sql).toContain('joined_at IS NOT NULL');
    expect(seen.sql).toContain('GROUP BY boss_id');
    expect(seen.sql).not.toMatch(/LIMIT/);
  });
  it('is rate limited like the hunt list', async () => {
    const { env } = envWith([], false);
    const res = await handleCoopBossKills(req, env, session);
    expect(res.status).toBe(429);
  });
});
