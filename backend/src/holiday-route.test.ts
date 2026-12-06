/**
 * The Holiday Gate's two routes through the REAL worker entry (holiday.test.ts tests the handlers on their own):
 * a signed-in GET /v1/holiday/me and POST /v1/holiday/claim reach the holiday handlers, not the 404.
 */
import { describe, expect, it } from 'vitest';
import worker from './index';
import { issueSessionJwt } from './session-jwt';
import type { Env } from './env';

const ctx = { waitUntil: (_p: Promise<unknown>) => {}, passThroughOnException: () => {} } as unknown as ExecutionContext;
const stmt = { bind: () => stmt, first: async () => ({ token_version: 0, tv: 0 }), all: async () => ({ results: [] }), run: async () => ({ meta: { changes: 0 } }) };
const ok = { limit: async () => ({ success: true }) };
const env = new Proxy({
  JWT_SIGNING_KEY: 'test-signing-key-test-signing-key-0123456789',
  DB: { prepare: () => stmt, batch: async () => [] },
} as Record<string, unknown>, { get: (t, k: string) => (k in t ? t[k] : (k.startsWith('RL_') ? ok : undefined)) }) as unknown as Env;

describe('the Holiday Gate routes', () => {
  it('GET /v1/holiday/me reaches its handler', async () => {
    const jwt = await issueSessionJwt('u-hol', 'Hunter', env);
    const res = await worker.fetch(new Request('https://api.test/v1/holiday/me', { headers: { Authorization: 'Bearer ' + jwt } }), env, ctx);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; first_day: string; last_day: string };
    expect(body).toMatchObject({ ok: true, first_day: '2026-12-06', last_day: '2027-01-01' });
  });
  it('POST /v1/holiday/claim reaches its handler (an unknown boss is its own refusal, not a 404)', async () => {
    const jwt = await issueSessionJwt('u-hol', 'Hunter', env);
    const res = await worker.fetch(new Request('https://api.test/v1/holiday/claim', { method: 'POST', headers: { Authorization: 'Bearer ' + jwt, 'Content-Type': 'application/json' }, body: JSON.stringify({ boss_id: 'nobody', day: '2026-12-20' }) }), env, ctx);
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('UNKNOWN_BOSS');
  });
});
