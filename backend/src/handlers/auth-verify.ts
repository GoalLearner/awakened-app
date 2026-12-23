/**
 * POST /v1/auth/verify
 *
 * Public endpoint (no Authorization header required — this IS the
 * auth-issuance endpoint). Receives an Apple identity token + an
 * alias, validates both, and either:
 *
 *   - For a returning user (apple_sub already in DB): issues a fresh
 *     session JWT bound to their existing alias. The submitted alias
 *     is IGNORED — once a user has set an alias, they keep it for
 *     this Phase B release (alias-change is v2.2+).
 *
 *   - For a new user: inserts a row, issues a session JWT. Alias
 *     uniqueness is enforced case-insensitively via DB UNIQUE INDEX
 *     ON LOWER(alias); collision returns 409 with 3 suggestions.
 *
 * BACKEND.md §8 + §13 are the design contract.
 */
import type { Env } from '../env';
import { verifyAppleIdentityToken } from '../apple-jwks';
import { issueSessionJwt } from '../session-jwt';
import { isProfane, isReservedAlias } from '../profanity';
import { generateAliasSuggestions } from '../alias-suggestions';
import { jsonOk, jsonError } from '../lib/responses';
import { pairNewHunters } from './coop-auto';

interface AuthVerifyBody {
  identityToken?: unknown;
  alias?: unknown;
  /** W740 — the raw nonce a nonce-aware client generated for this sign-in. The
   * client set the Apple request's `nonce` to SHA256(rawNonce); we re-hash this
   * value and require it to equal the token's echoed `nonce` claim. */
  nonce?: unknown;
}

/** W740 — lowercase-hex SHA-256, matching the client's crypto.subtle digest so the
 * hash the client fed to Apple can be reproduced here from the raw nonce. */
async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

interface UserRow {
  id: string;
  alias: string;
  token_version?: number | null;
}

function validateAliasShape(
  alias: unknown,
): { ok: true; value: string } | { ok: false; reason: string } {
  if (typeof alias !== 'string') {
    return { ok: false, reason: 'Alias is required and must be a string.' };
  }
  // W1075 — runs of spaces collapse to one: the app shows every alias without its spaces,
  // so "Ren  Diesel" and "Ren Diesel" are the same name to every hunter.
  const trimmed = alias.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 3 || trimmed.length > 20) {
    return { ok: false, reason: 'Alias must be 3–20 characters.' };
  }
  if (!/^[A-Za-z0-9 _-]+$/.test(trimmed)) {
    return {
      ok: false,
      reason: 'Alias may only contain letters, numbers, spaces, underscores, and hyphens.',
    };
  }
  if (isProfane(trimmed)) {
    return { ok: false, reason: 'Alias contains content not allowed.' };
  }
  return { ok: true, value: trimmed };
}

export async function handleAuthVerify(request: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
  // Rate limit per IP. CF-Connecting-IP is Cloudflare's authoritative
  // client-IP header (X-Forwarded-For can be spoofed; CF-Connecting-IP
  // cannot, behind the Cloudflare edge).
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  const rl = await env.RL_AUTH_VERIFY.limit({ key: ip });
  if (!rl.success) {
    return jsonError(429, 'RATE_LIMITED', 'Too many sign-in attempts. Try again in a minute.');
  }

  // Parse JSON body
  let body: AuthVerifyBody;
  try {
    body = (await request.json()) as AuthVerifyBody;
  } catch {
    return jsonError(400, 'INVALID_BODY', 'Request body must be valid JSON.');
  }
  if (!body || typeof body !== 'object') {
    return jsonError(400, 'INVALID_BODY', 'Request body must be a JSON object.');
  }

  // Validate identity token presence (deeper verification happens below)
  if (typeof body.identityToken !== 'string' || body.identityToken.length === 0) {
    return jsonError(400, 'IDENTITY_TOKEN_REQUIRED', 'identityToken field is required.');
  }

  // Validate alias shape (cheap rejection before expensive token verify)
  const aliasCheck = validateAliasShape(body.alias);
  if (!aliasCheck.ok) {
    return jsonError(400, 'ALIAS_INVALID', aliasCheck.reason);
  }
  const alias = aliasCheck.value;

  // Verify the Apple identity token. Throws on any failure (bad
  // signature, wrong issuer/audience, expired, etc.).
  let appleSub: string;
  let tokenNonce: string | undefined;
  try {
    const verified = await verifyAppleIdentityToken(body.identityToken, env);
    appleSub = verified.sub;
    tokenNonce = verified.nonce;
  } catch (err) {
    // W739 SECURITY — static detail on this unauthenticated endpoint; log the real
    // verifier error (JWKS/iss/aud/exp specifics) server-side only.
    // W1075 — name + message only: jose attaches the decoded token payload (sub, email) to
    // a claim error, and an expired token is the commonest failure here.
    console.error('Apple identity token verification failed:', err instanceof Error ? `${err.name}: ${err.message}` : String(err));
    return jsonError(401, 'APPLE_TOKEN_INVALID', 'Token verification failed.');
  }

  // W740 SECURITY — Sign-in-with-Apple nonce binding (defence-in-depth vs identity-token
  // replay). A nonce-aware client generates a random rawNonce, sets the Apple request's
  // `nonce` to SHA256(rawNonce) — which Apple echoes verbatim into the token's `nonce`
  // claim — and sends the rawNonce here. We re-derive SHA256(rawNonce) and require it to
  // equal that claim, proving the token was minted for THIS sign-in (not captured and
  // replayed). Backward-compatible: a token with NO `nonce` claim (a pre-W740 client that
  // never requested one) skips the check entirely. Staged rollout: enforcement is gated on
  // SIWA_NONCE_ENFORCE, because the native Apple flow can't be exercised off-device — until
  // it is 'true', a mismatch is logged but allowed, so TestFlight can confirm clean matches
  // before a convention error could ever lock anyone out.
  if (typeof tokenNonce === 'string' && tokenNonce.length > 0) {
    const rawNonce = typeof body.nonce === 'string' ? body.nonce : '';
    const expected = rawNonce ? await sha256Hex(rawNonce) : '';
    if (expected !== tokenNonce) {
      const enforce = env.SIWA_NONCE_ENFORCE === 'true';
      console.warn(
        `SIWA nonce mismatch (enforce=${enforce}, rawNoncePresent=${rawNonce.length > 0}).`,
      );
      if (enforce) {
        return jsonError(401, 'APPLE_NONCE_MISMATCH', 'Sign-in verification failed. Please try again.');
      }
    }
  }

  // Returning user lookup — match by apple_sub (stable across alias changes).
  const existing = await env.DB.prepare(
    'SELECT id, alias, token_version FROM users WHERE apple_sub = ?',
  )
    .bind(appleSub)
    .first<UserRow>();

  if (existing) {
    // W1075 — minted against the current token_version, so this token outlives the
    // hunter's earlier sign-outs and dies with the next one.
    const jwt = await issueSessionJwt(existing.id, existing.alias, env, Number(existing.token_version ?? 0) || 0);
    return jsonOk({ jwt, alias: existing.alias, isNewUser: false });
  }

  // W745 — reserved impersonation / hate-figure names (Adolf, Stalin, Isis, bin Laden…).
  // Refuse as if the name were simply TAKEN rather than "content not allowed": a real Isis /
  // Adolfo isn't accused of anything, and a troll gets no reaction. Placed AFTER the
  // returning-user return so an existing account keeps working, and BEFORE the collision
  // query. No suggestions — generateAliasSuggestions() derives from the input, and we must
  // never echo "Hitler2"/"Adolf7" back. Client renders no chips when suggested is empty.
  if (isReservedAlias(alias)) {
    return jsonError(
      409,
      'ALIAS_TAKEN',
      `The alias "${alias}" is already taken. Please choose another.`,
      { suggested: [] },
    );
  }

  // New user — check alias collision. W1075 SECURITY — on the NORMALISED form (lower-case,
  // spaces removed): the app renders every alias that way, so "Ren Diesel" would have been
  // "rendiesel" on every screen beside the real one, and the friend lookup (which already
  // matched this form) picked whichever row came first. The UNIQUE index of migration 0068
  // is the belt for the race below.
  const collision = await env.DB.prepare(
    "SELECT 1 FROM users WHERE LOWER(REPLACE(alias, ' ', '')) = LOWER(REPLACE(?, ' ', '')) LIMIT 1",
  )
    .bind(alias)
    .first();

  if (collision) {
    // Generate 3 suggestions. Each is DB-checked unique so the client
    // can render them as tappable chips without further collision risk.
    const suggested = await generateAliasSuggestions(alias, appleSub, env);
    return jsonError(
      409,
      'ALIAS_TAKEN',
      `The alias "${alias}" is already taken. Try one of these or pick your own.`,
      { suggested },
    );
  }

  // Insert + issue JWT. crypto.randomUUID() is available in the
  // Workers runtime (Web Crypto API).
  const userId = crypto.randomUUID();
  const now = Date.now();
  try {
    await env.DB.prepare(
      'INSERT INTO users (id, apple_sub, alias, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    )
      .bind(userId, appleSub, alias, now, now)
      .run();
  } catch (err) {
    // Race-condition catch: another request inserted the same alias
    // between our collision check and our insert. UNIQUE INDEX throws.
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE') || msg.includes('constraint')) {
      const suggested = await generateAliasSuggestions(alias, appleSub, env);
      return jsonError(
        409,
        'ALIAS_TAKEN',
        `The alias "${alias}" was just taken by another user.`,
        { suggested },
      );
    }
    throw err;
  }

  ctx?.waitUntil(pairNewHunters(env));   // W1579 — a very active hunter beside them from the first minute
  const jwt = await issueSessionJwt(userId, alias, env);
  return jsonOk({ jwt, alias, isNewUser: true });
}
