// auth.js — Sign in with Apple gate + session helpers (v2.1 Phase A).
//
// Requires Apple Developer Portal capability enabled on
// com.goallearner.awakened — see BACKEND.md §4.
//
// PHASE A SCOPE: scaffolding only. The /auth/verify endpoint does not
// exist yet (Phase B). On successful Apple authorize, this module
// writes a STUB hb_user with jwt = "PHASE_A_STUB" so the gate flow
// can be tested end-to-end without a backend. Phase B replaces the
// stub in signInWithApple() with a real POST to /v1/auth/verify.
//
// Loaded BEFORE app.js. app.js's IIFE checks Auth.getCurrentUser()
// at the top and short-circuits if null — the main app does not
// mount until the user is signed in.
//
// All helpers exposed on window.Auth.

(function () {
  'use strict';

  const STORAGE_KEY = 'hb_user';

  // ── BACKEND URL ──────────────────────────────────────────────
  // v2.1.0 Phase B: real backend at Cloudflare Workers. POST
  // /v1/auth/verify exchanges Apple identityToken + alias for a
  // session JWT. Same URL for prod web/PWA AND production iOS.
  // Localhost dev bypasses this entirely via devSignInIfLocalhost().
  // To rotate (e.g., custom domain in v2.2+), edit here only.
  const BACKEND_URL = 'https://awakened-backend.richmondcampano93.workers.dev';

  // W1077 — every backend call in this file has a ceiling now. None had one: a request the
  // server never answered held its subsystem's single-flight guard until the WebView gave
  // up on it (about a minute), and nothing could retry meanwhile. Shadows the global for
  // every call site below; an init that brings its own signal keeps it.
  const FETCH_TIMEOUT_MS = 20 * 1000;
  const _nativeFetch = window.fetch.bind(window);
  function fetch(url, init) {
    const opts = Object.assign({}, init || {});
    let timer = null;
    if (typeof AbortController === 'function' && !opts.signal) {
      const ctl = new AbortController();
      opts.signal = ctl.signal;
      timer = setTimeout(function () { try { ctl.abort(); } catch (_) {} }, FETCH_TIMEOUT_MS);
    }
    return _nativeFetch(url, opts).finally(function () { if (timer) clearTimeout(timer); });
  }

  // Backend session JWT lifetime — matches BACKEND.md §4. 90 days total.
  // (A hard 90-day expiry; there is no silent pre-expiry re-auth — the sign-in
  // gate re-appears and a same-account Apple sign-in restores state. W721 removed
  // the never-wired isJwtNearExpiry() that this comment used to advertise.)
  const SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1000;

  // Localhost dev-bypass JWT marker. Phase B's backend explicitly
  // rejects this string + the matching sub/alias pattern at
  // verifySessionJwt time — defense-in-depth so dev state can never
  // reach the prod user table.
  const LOCALHOST_DEV_STUB = 'LOCALHOST_DEV_STUB';
  // v3 W329 — Guest "try-it-first" stub. Native-allowed (unlike the
  // localhost dev stub). Always-valid locally; every server helper no-ops
  // through _stubGate until the user signs in and claims an alias.
  const GUEST_STUB = 'GUEST_STUB';

  // Legacy Phase A stub marker (kept as a STRING LITERAL ONLY for
  // migration purposes — no longer assigned anywhere). Phase A
  // builds wrote `jwt: 'PHASE_A_STUB'` into hb_user before the real
  // backend existed. On Phase B's first launch, getCurrentUser()
  // returns null for any user whose jwt matches this literal,
  // forcing the gate to re-show and the user to sign in fresh
  // against the real backend. Their habit/streak/inventory state
  // (stored under separate hb_* keys) survives the migration.

  // Resolves the Capacitor plugin reference. Returns null on web/PWA
  // (plugin is iOS-only). Tolerant of plugin-not-yet-registered cases.
  function getApplePlugin() {
    try {
      const cap = window.Capacitor;
      if (!cap || !cap.Plugins) return null;
      return cap.Plugins.SignInWithApple || null;
    } catch (_) {
      return null;
    }
  }

  function isNative() {
    try {
      return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    } catch (_) {
      return false;
    }
  }

  function deviceLocalDate() {
    const d = new Date();
    return d.getFullYear() + '-' +
      String(d.getMonth() + 1).padStart(2, '0') + '-' +
      String(d.getDate()).padStart(2, '0');
  }

  // ── Storage helpers ──────────────────────────────────────────

  function readUser() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (_) {
      return null;
    }
  }

  function writeUser(user) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    } catch (_) {}
  }

  // ── Public API ───────────────────────────────────────────────

  // Returns the current signed-in user or null. Treats expired JWTs
  // and legacy Phase A stub JWTs as "no user" so the sign-in gate
  // re-appears and the user re-authorizes against the real backend.
  // The dev-stub (LOCALHOST_DEV_STUB) is exempt — dev users stay
  // signed in locally without backend contact.
  function getCurrentUser() {
    const u = readUser();
    if (!u || !u.sub || !u.jwt) return null;
    // Legacy Phase A stub migration: force re-auth against real backend.
    if (u.jwt === 'PHASE_A_STUB') return null;
    // Localhost dev stub is always valid on localhost (no expiry check).
    if (u.jwt === LOCALHOST_DEV_STUB) return u;
    if (u.jwt === GUEST_STUB) return u;   // W329 — guest is always valid locally
    const nowMs = Date.now();
    if (typeof u.jwt_expires_at === 'number' && u.jwt_expires_at <= nowMs) {
      // W815 — expiry is no longer an instant sign-out. Within the 30-day
      // grace window the user stays "signed in" locally and the boot-time
      // refresh (below) silently exchanges the token; the gate only returns
      // for sessions dead longer than the grace (or revoked server-side —
      // the refresh endpoint 401s and clearUser runs then). Before this,
      // the whole launch cohort hit the 90-day cliff simultaneously and
      // woke up to "Sign in to begin".
      if (nowMs - u.jwt_expires_at <= REFRESH_GRACE_MS) {
        return u;
      }
      return null;
    }
    return u;
  }

  // ── W815 — silent session refresh ────────────────────────────
  // Exchanges the current JWT (valid, near-expiry, or ≤30d past expiry)
  // for a fresh 90-day one via POST /v1/auth/refresh. Fires from the
  // boot path below + on app foreground, throttled to ~daily unless the
  // token is already expired (then every boot until rescued). On a 401
  // (revoked / beyond grace) the local user is cleared so the gate shows.
  const REFRESH_GRACE_MS  = 30 * 24 * 60 * 60 * 1000;  // keep in lockstep with backend REFRESH_GRACE_SECONDS
  const REFRESH_AHEAD_MS  = 14 * 24 * 60 * 60 * 1000;  // start renewing 14 days out
  const REFRESH_THROTTLE_MS = 20 * 60 * 60 * 1000;     // at most ~daily when not expired
  const REFRESH_STAMP_KEY = 'hb_jwt_refresh_attempt_at';
  let _refreshInFlight = false;

  async function refreshSession() {
    if (_refreshInFlight) return { ok: false, code: 'IN_FLIGHT' };
    const u = readUser();
    if (!u || !u.jwt) return { ok: false, code: 'NOT_SIGNED_IN' };
    if (u.jwt === 'PHASE_A_STUB' || u.jwt === LOCALHOST_DEV_STUB || u.jwt === GUEST_STUB) {
      return { ok: false, code: 'STUB_USER' };   // no backend session to renew
    }
    _refreshInFlight = true;
    try {
      const res = await fetch(BACKEND_URL + '/v1/auth/refresh', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + u.jwt },
      });
      let data = null; try { data = await res.json(); } catch (_) {}
      if (res.status === 200 && data && data.jwt) {
        const cur = readUser() || u;
        cur.jwt = data.jwt;
        cur.jwt_expires_at = Date.now() + SESSION_TTL_MS;
        if (data.alias) cur.alias = data.alias;
        writeUser(cur);
        try { console.log('[Auth] session refreshed — good for 90 more days'); } catch (_) {}
        try { localStorage.removeItem('hb_refresh_last_fail'); } catch (_) {}   // W816
        return { ok: true };
      }
      if (res.status === 401) {
        // Revoked, deleted, or beyond grace — a real sign-out.
        // W816 — stamp the outcome BEFORE clearUser so a support/debug look at
        // a gated device can tell "refresh tried and was refused (code X)"
        // apart from "no token existed to refresh" (no stamp).
        try { localStorage.setItem('hb_refresh_last_fail', JSON.stringify({ code: (data && data.error) || 'NOT_REFRESHABLE', status: 401, at: Date.now() })); } catch (_) {}
        _clearUserOn401(u.jwt);   // W817 — a SIWA reconnect may have written a fresh session while this was in flight
        return { ok: false, code: (data && data.error) || 'NOT_REFRESHABLE' };
      }
      // 429 / 5xx / network weirdness: keep the session, try again later.
      try { localStorage.setItem('hb_refresh_last_fail', JSON.stringify({ code: 'RETRY_LATER', status: res.status, at: Date.now() })); } catch (_) {}   // W816
      return { ok: false, code: 'RETRY_LATER' };
    } catch (_) {
      try { localStorage.setItem('hb_refresh_last_fail', JSON.stringify({ code: 'NETWORK', at: Date.now() })); } catch (_) {}   // W816
      return { ok: false, code: 'NETWORK' };
    } finally {
      _refreshInFlight = false;
    }
  }

  function _maybeRefreshSession() {
    try {
      const u = readUser();
      if (!u || !u.jwt || !u.sub) return;
      if (u.jwt === 'PHASE_A_STUB' || u.jwt === LOCALHOST_DEV_STUB || u.jwt === GUEST_STUB) return;
      if (typeof u.jwt_expires_at !== 'number') return;
      const nowMs = Date.now();
      const msLeft = u.jwt_expires_at - nowMs;
      if (msLeft > REFRESH_AHEAD_MS) return;                      // plenty of runway
      if (msLeft <= -REFRESH_GRACE_MS) return;                    // beyond rescue — gate handles it
      const expired = msLeft <= 0;
      if (!expired) {
        // Near-expiry: throttle to ~daily. An EXPIRED token skips the
        // throttle — every boot is a rescue attempt until one lands.
        let last = 0; try { last = Number(localStorage.getItem(REFRESH_STAMP_KEY)) || 0; } catch (_) {}
        if (nowMs - last < REFRESH_THROTTLE_MS) return;
      }
      try { localStorage.setItem(REFRESH_STAMP_KEY, String(nowMs)); } catch (_) {}
      refreshSession();
    } catch (_) {}
  }

  // Kick once at load (auth.js parses before app.js, so an in-grace expired
  // session is usually rescued before the first authenticated call) and on
  // every return to foreground.
  try { _maybeRefreshSession(); } catch (_) {}
  try {
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') _maybeRefreshSession();
    });
  } catch (_) {}

  function getJwt() {
    const u = readUser();
    return (u && u.jwt) ? u.jwt : null;
  }

  // The backend origin (https://…workers.dev). PvP (app.js) needs it to build
  // its own fetch() URLs and the wss:// WebSocket URL for realtime duels.
  function getBackendBase() {
    return BACKEND_URL;
  }

  function clearUser() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (_) {}
    // W644 — entitlements are PER-ACCOUNT; purge their display caches on sign-out
    // so the next account on this device can't inherit them (the class of bug
    // behind the 2.1(b) "already purchased on a new account" rejection).
    _founderSeqCache = null;   // W656 — Founder marker # is per-account too
    try { localStorage.removeItem('hb_member_owned'); localStorage.removeItem('hb_paid_member'); localStorage.removeItem('hb_mem_until'); localStorage.removeItem('hb_mem_plan'); _paidCache = null; _untilCache = null; _planCache = null; _renewCache = undefined; } catch (_) {}   // W1694 (hb_mem_live stays: it is the same for everyone)
    try { localStorage.removeItem('hb_founder_seq'); } catch (_) {}   // W656 — per-account Founder marker #
    try { localStorage.removeItem('hb_founder_owned'); } catch (_) {}   // W655 — legacy key cleanup
    try { localStorage.removeItem('hb_skins_owned_cache'); } catch (_) {}
    // W657 — the Week Recap seen-hint is per-account (server flag is truth);
    // without this purge, account A's dismissal would silently rob account B's
    // ceremony on the same device (the hint short-circuits before the fetch).
    try { localStorage.removeItem('hb_recap_seen_week'); } catch (_) {}
    // W706 — the equipped card background is per-account (member-gated). Purge it so
    // account B on the same device can't inherit account A's members-only background
    // (and re-publish it on B's heartbeat). Server re-validates membership anyway.
    try { localStorage.removeItem('hb_card_bg'); } catch (_) {}
    try { localStorage.removeItem('hb_founder_celebrated'); } catch (_) {}   // W698 — Founder celebration is per-account too
    try { localStorage.removeItem('hb_push_token_sent_v1'); } catch (_) {}   // W1077 — the next account on this phone registers its own token
    try { localStorage.removeItem('hb_cloud_last_push_hash'); } catch (_) {}   // W1077 — and pushes its own first save
  }

  // W817 — 401-driven sign-out, RACE-PROOF. Every API helper that clears the
  // session on a 401 must only do so if the token IT SENT is still the stored
  // token. Otherwise this sequence wipes a FRESH session: boot fires the W815
  // refresh AND (at +1200ms) a batch of authed calls; the refresh lands first
  // and writes a new 90-day jwt; a still-in-flight call then 401s with the OLD
  // token and a bare clearUser() destroys the brand-new session. Guarding on
  // token identity makes the stale 401 a no-op. The sign-out button and
  // account-delete paths keep calling clearUser() directly (unconditional).
  function _clearUserOn401(usedJwt) {
    try {
      const cur = readUser();
      if (cur && cur.jwt && usedJwt && cur.jwt !== usedJwt) return;   // newer session exists — stale 401
    } catch (_) {}
    clearUser();
  }

  // W689 — owner-tag migration: devices that were ALREADY signed in before the
  // cross-account bleed guard shipped have state but no hb_state_owner. Tag it
  // with the current session's sub at load so the NEXT account switch is caught.
  // Real Apple sessions only — guests/dev-stubs never tag (so the guest→Apple
  // upgrade keeps its progress; see the verify-success hook).
  try {
    (function () {
      const u = readUser();
      if (u && u.sub && u.jwt && u.jwt !== 'PHASE_A_STUB' && u.jwt !== LOCALHOST_DEV_STUB && u.jwt !== GUEST_STUB &&
          !localStorage.getItem('hb_state_owner')) {
        localStorage.setItem('hb_state_owner', u.sub);
      }
    })();
  } catch (_) {}

  // True when JWT is within 14 days of expiry. Phase A stubs and
  // dev-stubs return false (no real backend session to refresh).
  // Alias validation. Server has final say (Phase B); client-side
  // mirror for instant feedback in the gate UI.
  // Rules: 3–20 chars, [A-Za-z0-9 _-] only. No leading/trailing space.
  function validateAlias(alias) {
    if (typeof alias !== 'string') return false;
    const trimmed = alias.trim();
    if (trimmed !== alias) return false;
    if (trimmed.length < 3 || trimmed.length > 20) return false;
    return /^[A-Za-z0-9 _-]+$/.test(trimmed);
  }

  // Transient state held between signInWithApple() (step 1) and
  // completeSignIn(alias) (step 2).
  //
  // v3 Phase 1z.245 — Now ALSO persisted to localStorage under
  // PENDING_LS_KEY for ≤ 10 minutes so the alias claim can be deferred
  // until the cinematic onboarding's name screen calls completeSignIn.
  // The legacy "alias picker right after Apple" gate step is gone; we
  // reload after Apple auth and the cinematic claims the alias inline.
  // Apple identity tokens are short-lived (~10 min), so the persisted
  // window is bounded — if the user force-quits and waits, they re-do
  // the Apple Sign-In on next launch.
  let _pendingIdentityToken = null;
  let _pendingAppleSub = null;
  let _pendingApplePayload = null; // { givenName, familyName, email } for UX pre-fill
  let _pendingRawNonce = null;     // W740 — raw nonce; SHA256(it) is what we fed Apple
  const PENDING_LS_KEY = 'hb_apple_pending_v1';
  const PENDING_TTL_MS = 10 * 60 * 1000;  // 10 min — match Apple token lifetime

  // W846 — Galilea's device fired the W689 purge with new="null": on a REPEAT
  // Apple sign-in the plugin can bridge a nil `user` across as the literal
  // STRING "null" (truthy — it walks straight past every !sub guard), which
  // then compared !== her real owner tag, quarantined her state, and wrote
  // hb_state_owner="null" (arming a SECOND false purge for her next sign-in).
  // Normalize junk subs to real null, and fall back to the identity token's
  // own `sub` claim — Apple's authoritative copy of the same value, present
  // in every token; `response.user` is only a convenience mirror of it.
  function _normSub(s) {
    if (typeof s !== 'string') return null;
    const t = s.trim();
    if (!t || t === 'null' || t === 'undefined') return null;
    return t;
  }
  function _subFromIdentityToken(tok) {
    try {
      const b64 = String(tok).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return _normSub(JSON.parse(atob(b64)).sub);
    } catch (_) { return null; }
  }

  function _savePending() {
    try {
      if (!_pendingIdentityToken || !_pendingAppleSub) {
        localStorage.removeItem(PENDING_LS_KEY);
        return;
      }
      localStorage.setItem(PENDING_LS_KEY, JSON.stringify({
        t: _pendingIdentityToken,
        s: _pendingAppleSub,
        p: _pendingApplePayload,
        n: _pendingRawNonce,        // W740 — survive the reload between authorize + completeSignIn
        e: Date.now() + PENDING_TTL_MS,
      }));
    } catch (_) {}
  }
  function _clearPending() {
    _pendingIdentityToken = null;
    _pendingAppleSub = null;
    _pendingApplePayload = null;
    _pendingRawNonce = null;
    try { localStorage.removeItem(PENDING_LS_KEY); } catch (_) {}
  }
  (function _restorePending() {
    try {
      const raw = localStorage.getItem(PENDING_LS_KEY);
      if (!raw) return;
      const obj = JSON.parse(raw);
      if (!obj || !obj.t) { _clearPending(); return; }
      if (typeof obj.e === 'number' && Date.now() > obj.e) { _clearPending(); return; }
      // W846 — a persisted record may carry the bridged "null" string; re-derive
      // from the token itself before giving up on the record.
      const _rs = _normSub(obj.s) || _subFromIdentityToken(obj.t);
      if (!_rs) { _clearPending(); return; }
      _pendingIdentityToken = obj.t;
      _pendingAppleSub      = _rs;
      _pendingApplePayload  = obj.p || null;
      _pendingRawNonce      = obj.n || null;
    } catch (_) {}
  })();

  // W740 — Sign-in-with-Apple nonce (identity-token replay defence). We generate a
  // random rawNonce, feed Apple the SHA-256 of it as the request `nonce` (Apple echoes
  // that hash verbatim into the token's `nonce` claim), and later send the rawNonce to
  // /v1/auth/verify so the backend can re-derive the hash and confirm the token was
  // minted for THIS sign-in. Returns null (→ sign in with no nonce, backend is
  // backward-compatible) if WebCrypto is unavailable, so hashing can never block login.
  function _randomHex(nBytes) {
    const a = new Uint8Array(nBytes);
    (self.crypto || window.crypto).getRandomValues(a);
    return Array.from(a).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  async function _makeAppleNonce() {
    try {
      const subtle = (self.crypto || window.crypto).subtle;
      if (!subtle) return null;
      const raw = _randomHex(32);
      const digest = await subtle.digest('SHA-256', new TextEncoder().encode(raw));
      const hashed = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      return { raw, hashed };
    } catch (_) {
      return null;
    }
  }

  // True when an Apple identity token has been received but the alias
  // hasn't been claimed yet. Used by the gate to allow the app to mount
  // (so the cinematic name screen can call completeSignIn() inline)
  // and by the cinematic to know when to make the backend call.
  // W846 — heal devices the pre-fix bug already poisoned: a purge that fired
  // with the bridged "null" sub also WROTE hb_state_owner="null", which would
  // false-purge (re-quarantine) the freshly restored state on the very next
  // real sign-in. Drop junk tags at boot; the next sign-in rewrites the real one.
  (function _healJunkOwnerTag() {
    try {
      const t = localStorage.getItem('hb_state_owner');
      if (t !== null && _normSub(t) === null) {
        localStorage.removeItem('hb_state_owner');
        console.warn('[auth] W846 — removed junk hb_state_owner tag:', JSON.stringify(t));
      }
    } catch (_) {}
  })();

  function isApplePending() {
    return !!_pendingIdentityToken && !!_pendingAppleSub;
  }
  function getPendingGivenName() {
    return (_pendingApplePayload && _pendingApplePayload.givenName) || null;
  }

  // Invokes the Apple Sign-In native flow. Returns the Apple plugin's
  // raw response on success (so the gate UI can pre-fill the alias
  // picker with Apple's givenName if available), or null on cancel.
  // Stores the identityToken in module memory for completeSignIn() to
  // POST to the backend.
  async function signInWithApple() {
    const plugin = getApplePlugin();
    if (!plugin) {
      // Web/PWA or plugin-not-registered. Real iOS hits the native
      // plugin; web/PWA users will see the gate UI's inline error.
      throw new Error('NATIVE_ONLY');
    }
    // W740 — mint a fresh nonce for this attempt; pass SHA256(raw) to Apple.
    const nonce = await _makeAppleNonce();
    let response;
    try {
      const result = await plugin.authorize({
        clientId: 'com.goallearner.awakened',
        redirectURI: '',
        scopes: 'name email',
        // CSRF state; opaque round-trip value (distinct from the nonce below).
        state: Math.random().toString(36).slice(2),
        // W740 — Apple echoes this hash into the token's `nonce` claim; the backend
        // re-derives it from the rawNonce we send to /v1/auth/verify. Omitted if
        // WebCrypto was unavailable (backend stays backward-compatible).
        ...(nonce ? { nonce: nonce.hashed } : {}),
      });
      response = result && result.response ? result.response : null;
    } catch (e) {
      return null;
    }
    if (!response || !response.user || !response.identityToken) return null;

    _pendingIdentityToken = response.identityToken;
    // W846 — repeat sign-ins can bridge user as the string "null"; the token's
    // sub claim is the authoritative fallback (present in every Apple token).
    _pendingAppleSub = _normSub(response.user) || _subFromIdentityToken(response.identityToken);
    _pendingRawNonce = nonce ? nonce.raw : null;
    _pendingApplePayload = {
      givenName:  response.givenName || null,
      familyName: response.familyName || null,
      email:      response.email || null,
    };
    // v3 Phase 1z.245 — persist so the alias claim survives the reload
    // into the main app / cinematic onboarding flow.
    _savePending();
    return response;
  }

  // POSTs the cached Apple identityToken + chosen alias to the backend
  // and writes the resulting session JWT to hb_user. Returns a typed
  // result object the gate UI can switch on:
  //
  //   { ok: true }                                   — signed in
  //   { ok: false, code: 'ALIAS_INVALID', reason }   — local validation
  //   { ok: false, code: 'ALIAS_TAKEN', suggested: [...] }
  //   { ok: false, code: 'NO_PENDING_TOKEN', reason } — must re-Apple
  //   { ok: false, code: 'APPLE_TOKEN_INVALID', reason }
  //   { ok: false, code: 'NETWORK', reason }
  //   { ok: false, code: 'BACKEND_ERROR', reason }
  //
  // The gate UI for each failure case: ALIAS_TAKEN renders the 3
  // suggestion chips below the input; NO_PENDING_TOKEN / APPLE_TOKEN_INVALID
  // reset to the Apple-sign-in step; ALIAS_INVALID surfaces inline;
  // NETWORK / BACKEND_ERROR show a generic retry message.
  async function completeSignIn(alias) {
    if (!validateAlias(alias)) {
      return {
        ok: false,
        code: 'ALIAS_INVALID',
        reason: '3–20 chars, letters/numbers/space/_/- only.',
      };
    }
    // W846 — re-derive the sub at use time; a bridged "null" STRING used to
    // pass this guard and reach the W689 purge compare as a bogus new owner.
    const _newSub = _normSub(_pendingAppleSub) || _subFromIdentityToken(_pendingIdentityToken);
    if (!_pendingIdentityToken || !_newSub) {
      return {
        ok: false,
        code: 'NO_PENDING_TOKEN',
        reason: 'Apple sign-in expired. Please sign in again.',
      };
    }

    let res;
    try {
      for (let attempt = 0; ; attempt++) {
        res = await fetch(BACKEND_URL + '/v1/auth/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            identityToken: _pendingIdentityToken,
            alias:         alias.trim(),
            // W740 — raw nonce; backend checks SHA256(it) === token's nonce claim.
            // Omitted when null so a no-nonce sign-in stays backward-compatible.
            ...(_pendingRawNonce ? { nonce: _pendingRawNonce } : {}),
          }),
        });
        // W1077 — the sign-in limit is per address: a wave of sign-ups behind one shared
        // network (a campus, a carrier) can trip it for a stranger. Wait, then once more.
        if (res.status !== 429 || attempt >= 1) break;
        await new Promise(function (r) { setTimeout(r, 3000); });
      }
    } catch (e) {
      return {
        ok: false,
        code: 'NETWORK',
        reason: 'Could not reach server. Check your connection.',
      };
    }

    let data;
    try { data = await res.json(); } catch (_) { data = null; }

    if (res.status === 200 && data && data.jwt) {
      writeUser({
        sub:            _newSub,
        alias:          data.alias,
        jwt:            data.jwt,
        jwt_expires_at: Date.now() + SESSION_TTL_MS,
        signed_in_date: deviceLocalDate(),
      });
      try { localStorage.setItem('hb_name', data.alias); } catch (_) {}
      // Clear pending state — identityToken has served its purpose and
      // Apple's tokens are single-use anyway. v3 Phase 1z.245 — also
      // removes the persisted PENDING_LS_KEY localStorage entry.
      _clearPending();
      // W689 — cross-account bleed guard (scale-audit HIGH). Local app state is
      // tagged with the Apple sub that owns it (hb_state_owner, written ONLY on
      // real sign-ins — guests never tag, so the guest→Apple upgrade keeps its
      // progress). If a DIFFERENT account signs in on this device, purge the
      // previous account's state and reboot clean: without this, CloudSync's
      // init push would upload account A's habits/souls/relics INTO account B's
      // cloud (both directions of contamination). Same-account re-login matches
      // the tag and keeps everything.
      try {
        // W846 — compare against the DERIVED sub (never a bridged junk string),
        // and treat a junk prev tag ("null" written by the pre-W846 bug) as
        // absent so it can't arm a second false purge.
        const prevOwner = _normSub(localStorage.getItem('hb_state_owner'));
        if (prevOwner && prevOwner !== _newSub) {
          // W818 — report every owner-mismatch purge to client_errors (we have
          // the fresh jwt in hand; keepalive survives the reload below). The
          // Ascent-wipe incident fired this branch on a false positive and we
          // only reconstructed it days later from D1 timestamps — never again.
          try {
            fetch(BACKEND_URL + '/v1/users/me/client-errors', {
              method: 'POST',
              keepalive: true,
              headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + data.jwt },
              body: JSON.stringify({
                message: 'W689 account-switch purge fired: prev=' + String(prevOwner).slice(0, 8) + ' new=' + String(_newSub).slice(0, 8) + ' isNewUser=' + !!data.isNewUser,
                path: 'auth/completeSignIn',
                build: (typeof window.__APP_BUILD_TAG === 'string') ? window.__APP_BUILD_TAG : 'unknown',
              }),
            }).catch(function () {});
          } catch (_) {}
          if (window && typeof window.__awakenedAccountSwitchPurge === 'function') {
            window.__awakenedAccountSwitchPurge(_newSub);
          }
          try { localStorage.setItem('hb_state_owner', _newSub); } catch (_) {}
          try { window.location.reload(); } catch (_) {}
        } else {
          localStorage.setItem('hb_state_owner', _newSub);
        }
      } catch (_) {}
      return { ok: true, alias: data.alias, isNewUser: !!data.isNewUser };
    }

    if (res.status === 409 && data && data.error === 'ALIAS_TAKEN') {
      return {
        ok: false,
        code: 'ALIAS_TAKEN',
        reason: data.detail || 'That alias is taken. Try one of these.',
        suggested: Array.isArray(data.suggested) ? data.suggested : [],
      };
    }

    if (res.status === 400 && data && data.error === 'ALIAS_INVALID') {
      return {
        ok: false,
        code: 'ALIAS_INVALID',
        reason: data.detail || 'Alias rejected by server.',
      };
    }

    if (res.status === 401) {
      // Apple token rejected by backend — clear in-memory cache,
      // gate UI returns to Apple step. (A fresh nonce is minted on the retry.)
      _pendingIdentityToken = null;
      _pendingAppleSub = null;
      _pendingApplePayload = null;
      _pendingRawNonce = null;
      return {
        ok: false,
        code: 'APPLE_TOKEN_INVALID',
        reason: (data && data.detail) || 'Sign in expired. Please sign in again.',
      };
    }

    return {
      ok: false,
      code: 'BACKEND_ERROR',
      reason: (data && data.detail) || ('Server responded ' + res.status + '.'),
    };
  }

  // Returns the cached Apple payload from signInWithApple() so the
  // alias picker can pre-fill with Apple's givenName if shared. null
  // if no pending Apple flow.
  function getPendingApplePayload() {
    return _pendingApplePayload;
  }

  // ── Leaderboard helpers (v2.1.0 Phase C) ─────────────────────
  // submitLeaderboardSnapshot + fetchLeaderboardTop POST/GET against
  // the live Cloudflare Worker. Both return typed result objects so
  // callers can switch on result.code without nested response parsing.
  //
  // Stub-user gating: PHASE_A_STUB and LOCALHOST_DEV_STUB never hit
  // the real backend — they'd either crash (stub JWT isn't a valid
  // JWT) or pollute prod state (dev users on the global leaderboard).
  // Both return { ok: false, code: 'STUB_USER' } so callers can render
  // empty state without touching the network.

  function _stubGate(u) {
    if (!u || !u.jwt) return { ok: false, code: 'NOT_SIGNED_IN' };
    if (u.jwt === LOCALHOST_DEV_STUB) return { ok: false, code: 'LOCAL_DEV_SKIP' };
    if (u.jwt === GUEST_STUB) return { ok: false, code: 'GUEST_SKIP' };   // W329
    if (u.jwt === 'PHASE_A_STUB') return { ok: false, code: 'STUB_USER' };
    return null; // proceed with real call
  }

  // POST /v1/leaderboard/submit. Upserts the user's (metric, value)
  // snapshot. Backend computes best_value via MAX preservation.
  // Returns the backend's response on success so the caller can log
  // the current/best for diagnostics.
  async function submitLeaderboardSnapshot(metric, currentValue, opts) {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    if (typeof metric !== 'string' || metric.length === 0) {
      return { ok: false, code: 'INVALID_METRIC', detail: 'metric required' };
    }
    if (!Number.isInteger(currentValue) || currentValue < 0) {
      return { ok: false, code: 'INVALID_VALUE', detail: 'value must be non-neg integer' };
    }

    // v3 Phase 1z.140 — optional `weeklySumSource` tag. When the
    // client passes a recognised source identifier (e.g.
    // 'client_sunday_utc_v2' for the w19+ Sunday-UTC-anchored weekly
    // sum), the backend uses it as a self-heal signal to override
    // 1z.131 monotonic MAX on the FIRST trusted submit for a
    // (user, metric) row — repairing rollover-contaminated values
    // automatically. Subsequent submits with the same tag use MAX.
    const body = { metric: metric, current_value: currentValue };
    const src = opts && opts.weeklySumSource;
    if (typeof src === 'string' && src.length > 0) {
      body.weekly_sum_source = src;
    }

    let res;
    try {
      res = await fetch(BACKEND_URL + '/v1/leaderboard/submit', {
        method:  'POST',
        headers: {
          'Authorization': 'Bearer ' + u.jwt,
          'Content-Type':  'application/json',
        },
        body: JSON.stringify(body),
      });
    } catch (e) {
      return { ok: false, code: 'NETWORK', detail: 'Could not reach server.' };
    }

    let data;
    try { data = await res.json(); } catch (_) { data = null; }

    if (res.status === 200) {
      return {
        ok: true,
        metric: data && data.metric,
        current_value: data && data.current_value,
        best_value: data && data.best_value,
      };
    }
    if (res.status === 401) {
      _clearUserOn401(u.jwt);   // W817 — no-op if a fresher session was written mid-flight
      return { ok: false, code: 'EXPIRED', detail: (data && data.detail) || 'Session expired.' };
    }
    if (res.status === 429) {
      return { ok: false, code: 'RATE_LIMITED', detail: (data && data.detail) || 'Slow down.' };
    }
    return {
      ok: false,
      code: 'ERROR',
      detail: (data && data.detail) || ('Server responded ' + res.status),
    };
  }

  // GET /v1/leaderboard/top?metric=X&limit=N. Returns top + caller's
  // rank+value (or me === null if caller hasn't submitted this
  // metric yet).
  // W321 — last week's final step standings (champion + caller placement).
  async function fetchLastWeekSteps(limit) {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    const lim = (Number.isInteger(limit) && limit > 0 && limit <= 100) ? limit : 50;
    const url = BACKEND_URL + '/v1/leaderboard/last-week?limit=' + lim;
    let res;
    try {
      res = await fetch(url, { method: 'GET', headers: { 'Authorization': 'Bearer ' + u.jwt } });
    } catch (e) {
      return { ok: false, code: 'NETWORK', detail: 'Could not reach server.' };
    }
    let data;
    try { data = await res.json(); } catch (_) { data = null; }
    if (res.status === 200 && data) {
      return {
        ok: true,
        weekStart: data.weekStart,
        weekEnd:   data.weekEnd,
        total:     data.total || 0,
        champion:  data.champion || null,
        me:        data.me || null,
        records:   Array.isArray(data.records) ? data.records : [],
        myTitle:   data.myTitle || null,
      };
    }
    if (res.status === 401) {
      _clearUserOn401(u.jwt);   // W817 — no-op if a fresher session was written mid-flight
      return { ok: false, code: 'EXPIRED', detail: (data && data.detail) || 'Session expired.' };
    }
    return { ok: false, code: (data && data.code) || 'SERVER', detail: (data && data.detail) || ('HTTP ' + res.status) };
  }

  // W657 — Week Recap ceremony payload: the finished week's final standings
  // (durable weekly_step_records merge, NOT the eroding snapshots) + the
  // caller's placement, movement baseline (prev week), own-history ordinal,
  // Step Crown, and the server-side seen flag.
  async function fetchWeekRecap() {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    let res;
    try {
      res = await fetch(BACKEND_URL + '/v1/leaderboard/recap', {
        method: 'GET', headers: { 'Authorization': 'Bearer ' + u.jwt },
      });
    } catch (e) {
      return { ok: false, code: 'NETWORK', detail: 'Could not reach server.' };
    }
    let data;
    try { data = await res.json(); } catch (_) { data = null; }
    if (res.status === 200 && data) {
      return {
        ok: true,
        eligible:  !!data.eligible,
        seen:      !!data.seen,
        week:      data.week,
        weekEnd:   data.weekEnd,
        total:     data.total || 0,
        records:   Array.isArray(data.records) ? data.records : [],
        me:        data.me || null,
        prev:      data.prev || null,
        myHistory: data.myHistory || null,
        myTitle:   data.myTitle || null,
      };
    }
    if (res.status === 401) {
      _clearUserOn401(u.jwt);   // W817 — no-op if a fresher session was written mid-flight
      return { ok: false, code: 'EXPIRED', detail: (data && data.detail) || 'Session expired.' };
    }
    if (res.status === 429) return { ok: false, code: 'RATE_LIMITED' };
    return { ok: false, code: (data && data.code) || 'SERVER', detail: (data && data.detail) || ('HTTP ' + res.status) };
  }

  // W657 — mark the Week Recap dismissed. Server keeps the high-water week;
  // stale/duplicate calls are no-ops. The recap persists until this succeeds.
  async function markWeekRecapSeen(week) {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    if (typeof week !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(week)) {
      return { ok: false, code: 'INVALID_WEEK' };
    }
    let res;
    try {
      res = await fetch(BACKEND_URL + '/v1/leaderboard/recap/seen', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + u.jwt, 'Content-Type': 'application/json' },
        body: JSON.stringify({ week: week }),
      });
    } catch (e) {
      return { ok: false, code: 'NETWORK', detail: 'Could not reach server.' };
    }
    let data;
    try { data = await res.json(); } catch (_) { data = null; }
    if (res.status === 200 && data) {
      return { ok: true, recapSeenWeek: data.recap_seen_week || week };
    }
    if (res.status === 401) { _clearUserOn401(u.jwt); return { ok: false, code: 'EXPIRED' }; }   // W817
    return { ok: false, code: (data && data.code) || 'SERVER', detail: (data && data.detail) || ('HTTP ' + res.status) };
  }

  // W658 — one finished week's FINAL Steps board (the archive week-flipper).
  // Server validates the key (Sunday, past-only, 8-week cap) and returns the
  // durable weekly_step_records merge + min_week/weeks_available bounds.
  async function fetchLeaderboardArchive(week) {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    if (typeof week !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(week)) {
      return { ok: false, code: 'INVALID_WEEK' };
    }
    let res;
    try {
      res = await fetch(BACKEND_URL + '/v1/leaderboard/archive?week=' + encodeURIComponent(week), {
        method: 'GET', headers: { 'Authorization': 'Bearer ' + u.jwt },
      });
    } catch (e) {
      return { ok: false, code: 'NETWORK', detail: 'Could not reach server.' };
    }
    let data;
    try { data = await res.json(); } catch (_) { data = null; }
    if (res.status === 200 && data) {
      return {
        ok: true,
        week:      data.week,
        weekEnd:   data.weekEnd,
        final:     !!data.final,
        records:   Array.isArray(data.records) ? data.records : [],
        me:        data.me || null,
        total:     data.total || 0,
        minWeek:   data.min_week || null,
        weeksAvailable: Array.isArray(data.weeks_available) ? data.weeks_available : [],
      };
    }
    if (res.status === 401) { _clearUserOn401(u.jwt); return { ok: false, code: 'EXPIRED' }; }   // W817
    if (res.status === 429) return { ok: false, code: 'RATE_LIMITED' };
    return { ok: false, code: (data && data.code) || 'SERVER', detail: (data && data.detail) || ('HTTP ' + res.status) };
  }

  // W320 — friends leaderboard read (steps this week among accepted friends).
  async function fetchFriendsLeaderboard(metric, limit) {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    const m = (typeof metric === 'string' && metric) ? metric : 'step_total';
    const lim = (Number.isInteger(limit) && limit > 0 && limit <= 100) ? limit : 50;
    const url = BACKEND_URL + '/v1/friends/leaderboard?metric=' + encodeURIComponent(m) + '&limit=' + lim;
    let res;
    try {
      res = await fetch(url, { method: 'GET', headers: { 'Authorization': 'Bearer ' + u.jwt } });
    } catch (e) {
      return { ok: false, code: 'NETWORK', detail: 'Could not reach server.' };
    }
    let data;
    try { data = await res.json(); } catch (_) { data = null; }
    if (res.status === 200 && data) {
      return {
        ok: true,
        metric:    data.metric,
        weekStart: data.weekStart,
        final:     !!data.final,   // W1120
        total:     data.total || 0,
        rows:      Array.isArray(data.rows) ? data.rows : [],
        me:        data.me || null,
      };
    }
    if (res.status === 401) {
      _clearUserOn401(u.jwt);   // W817 — no-op if a fresher session was written mid-flight
      return { ok: false, code: 'EXPIRED', detail: (data && data.detail) || 'Session expired.' };
    }
    return { ok: false, code: (data && data.code) || 'SERVER', detail: (data && data.detail) || ('HTTP ' + res.status) };
  }

  // W319 — "Hunters in your rank" cohort board read.
  async function fetchRankBand(limit) {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    const lim = (Number.isInteger(limit) && limit > 0 && limit <= 50) ? limit : 25;
    const url = BACKEND_URL + '/v1/leaderboard/rank-band?limit=' + lim;
    let res;
    try {
      res = await fetch(url, { method: 'GET', headers: { 'Authorization': 'Bearer ' + u.jwt } });
    } catch (e) {
      return { ok: false, code: 'NETWORK', detail: 'Could not reach server.' };
    }
    let data;
    try { data = await res.json(); } catch (_) { data = null; }
    if (res.status === 200 && data) {
      return {
        ok: true,
        tier:  data.tier || null,
        total: data.total || 0,
        top:   Array.isArray(data.top) ? data.top : [],
        me:    data.me || null,
        near:  Array.isArray(data.near) ? data.near : [],
      };
    }
    if (res.status === 401) {
      _clearUserOn401(u.jwt);   // W817 — no-op if a fresher session was written mid-flight
      return { ok: false, code: 'EXPIRED', detail: (data && data.detail) || 'Session expired.' };
    }
    return { ok: false, code: (data && data.code) || 'SERVER', detail: (data && data.detail) || ('HTTP ' + res.status) };
  }

  async function fetchLeaderboardTop(metric, limit) {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    if (typeof metric !== 'string' || metric.length === 0) {
      return { ok: false, code: 'INVALID_METRIC' };
    }
    const lim = (Number.isInteger(limit) && limit > 0 && limit <= 500) ? limit : 100;
    const url = BACKEND_URL + '/v1/leaderboard/top?metric=' + encodeURIComponent(metric) + '&limit=' + lim;

    let res;
    try {
      res = await fetch(url, {
        method: 'GET',
        headers: { 'Authorization': 'Bearer ' + u.jwt },
      });
    } catch (e) {
      return { ok: false, code: 'NETWORK', detail: 'Could not reach server.' };
    }

    let data;
    try { data = await res.json(); } catch (_) { data = null; }

    if (res.status === 200 && data) {
      return {
        ok: true,
        metric: data.metric,
        top:    Array.isArray(data.top) ? data.top : [],
        me:     data.me || null,
        final:  !!data.final,   // W1120 — Sunday morning: the finished week's standings
        week:   data.week || null,
      };
    }
    if (res.status === 401) {
      _clearUserOn401(u.jwt);   // W817 — no-op if a fresher session was written mid-flight
      return { ok: false, code: 'EXPIRED', detail: (data && data.detail) || 'Session expired.' };
    }
    if (res.status === 429) {
      return { ok: false, code: 'RATE_LIMITED', detail: (data && data.detail) || 'Slow down.' };
    }
    return {
      ok: false,
      code: 'ERROR',
      detail: (data && data.detail) || ('Server responded ' + res.status),
    };
  }

  // v3 Phase 1z.36 -- Weekly Steps Hall of Fame read endpoint.
  // GET /v1/leaderboard/hall-of-fame?metric=step_total&limit=N.
  // Returns the all-time top weekly step records plus caller's best.
  //
  //   { ok: true, metric, records: [...], me_best: {...} | null }
  //   { ok: false, code: 'EXPIRED' | 'RATE_LIMITED' | 'NETWORK' | 'ERROR' | 'INVALID_METRIC' }
  async function fetchLeaderboardHallOfFame(metric, limit) {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    if (typeof metric !== 'string' || metric.length === 0) {
      return { ok: false, code: 'INVALID_METRIC' };
    }
    // Backend caps at 100; client default at 50 matches the handler.
    const lim = (Number.isInteger(limit) && limit > 0 && limit <= 100) ? limit : 50;
    const url = BACKEND_URL + '/v1/leaderboard/hall-of-fame?metric=' + encodeURIComponent(metric) + '&limit=' + lim;

    let res;
    try {
      res = await fetch(url, {
        method: 'GET',
        headers: { 'Authorization': 'Bearer ' + u.jwt },
      });
    } catch (e) {
      return { ok: false, code: 'NETWORK', detail: 'Could not reach server.' };
    }

    let data;
    try { data = await res.json(); } catch (_) { data = null; }

    if (res.status === 200 && data) {
      return {
        ok: true,
        metric:  data.metric,
        records: Array.isArray(data.records) ? data.records : [],
        me_best: data.me_best || null,
      };
    }
    if (res.status === 401) {
      _clearUserOn401(u.jwt);   // W817 — no-op if a fresher session was written mid-flight
      return { ok: false, code: 'EXPIRED', detail: (data && data.detail) || 'Session expired.' };
    }
    if (res.status === 429) {
      return { ok: false, code: 'RATE_LIMITED', detail: (data && data.detail) || 'Slow down.' };
    }
    if (res.status === 400) {
      return { ok: false, code: 'INVALID_METRIC', detail: (data && data.detail) || 'Unsupported metric.' };
    }
    return {
      ok: false,
      code: 'ERROR',
      detail: (data && data.detail) || ('Server responded ' + res.status),
    };
  }

  // v3 Phase 1z.52 -- 100K Step Club roster.
  // GET /v1/leaderboard/step-100k-club?limit=N.
  // Returns the real-user roster of 100K Step Club members plus the
  // caller's own membership status. Sim users are excluded server-
  // side; this surface is real-users-only.
  //
  //   { ok: true, type, members: [...], me: {...} | null }
  //   { ok: false, code: 'EXPIRED' | 'RATE_LIMITED' | 'NETWORK' | 'ERROR' }
  // W1632 — the 8K Streak board: send this year's daily steps (the server counts the run), and read the board.
  async function _streak8k(init) {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    let res;
    try {
      res = await fetch(BACKEND_URL + '/v1/leaderboard/streak-8k', Object.assign({}, init, {
        headers: Object.assign({ 'Authorization': 'Bearer ' + u.jwt }, init.body ? { 'Content-Type': 'application/json' } : {}),
      }));
    } catch (e) {
      return { ok: false, code: 'NETWORK', detail: 'Could not reach server.' };
    }
    let data;
    try { data = await res.json(); } catch (_) { data = null; }
    if (res.status === 200 && data) return { ok: true, rows: Array.isArray(data.rows) ? data.rows : [], me: data.me || null };
    if (res.status === 401) { _clearUserOn401(u.jwt); return { ok: false, code: 'EXPIRED' }; }
    return { ok: false, code: res.status === 429 ? 'RATE_LIMITED' : 'ERROR' };
  }
  function submitStreak8k(today, days, more) { return _streak8k({ method: 'POST', body: JSON.stringify(Object.assign({ today: today, days: days }, more)) }); }   // more: { saved, first, tz } (W1635)
  function fetchStreak8k() { return _streak8k({ method: 'GET' }); }

  async function fetchStep100kClub(limit) {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    // W1522 — every member unless a smaller number is asked for (the club has no cap).
    const url = BACKEND_URL + '/v1/leaderboard/step-100k-club' + ((Number.isInteger(limit) && limit > 0) ? '?limit=' + limit : '');

    let res;
    try {
      res = await fetch(url, {
        method: 'GET',
        headers: { 'Authorization': 'Bearer ' + u.jwt },
      });
    } catch (e) {
      return { ok: false, code: 'NETWORK', detail: 'Could not reach server.' };
    }

    let data;
    try { data = await res.json(); } catch (_) { data = null; }

    if (res.status === 200 && data) {
      return {
        ok: true,
        type:    data.type,
        members: Array.isArray(data.members) ? data.members : [],
        me:      data.me || null,
      };
    }
    if (res.status === 401) {
      _clearUserOn401(u.jwt);   // W817 — no-op if a fresher session was written mid-flight
      return { ok: false, code: 'EXPIRED', detail: (data && data.detail) || 'Session expired.' };
    }
    if (res.status === 429) {
      return { ok: false, code: 'RATE_LIMITED', detail: (data && data.detail) || 'Slow down.' };
    }
    return {
      ok: false,
      code: 'ERROR',
      detail: (data && data.detail) || ('Server responded ' + res.status),
    };
  }

  // v3 Phase 1z.27 -- 100K Step Club + future accolade types.
  // GET /v1/users/me/accolades.
  //
  // Returns:
  //   { ok: true,  accolades: [...] }   (200 — may be empty array)
  //   { ok: false, code: 'EXPIRED' }    (401 — session gone, local cleared)
  //   { ok: false, code: 'RATE_LIMITED' | 'NETWORK' | 'ERROR' | ... }
  // W723 — members-only Weekly Insights percentile (the one figure the client
  // can't know: where you rank among other hunters). Returns { ok, me } where
  // me is { weekTotal, rankTier, global, cohort } | null. Non-members get 403
  // (the caller falls back to a local-only render / paywall).
  async function fetchInsightsWeekly() {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    let res;
    try {
      res = await fetch(BACKEND_URL + '/v1/insights/weekly', {
        method: 'GET',
        headers: { 'Authorization': 'Bearer ' + u.jwt },
      });
    } catch (e) {
      return { ok: false, code: 'NETWORK', detail: 'Could not reach server.' };
    }
    let data;
    try { data = await res.json(); } catch (_) { data = null; }
    if (res.status === 200 && data) return { ok: true, week: data.week, me: data.me || null };
    if (res.status === 401) { _clearUserOn401(u.jwt); return { ok: false, code: 'EXPIRED' }; }   // W817
    if (res.status === 403) return { ok: false, code: 'MEMBERS_ONLY' };
    if (res.status === 429) return { ok: false, code: 'RATE_LIMITED' };
    return { ok: false, code: 'ERROR', detail: (data && data.detail) || 'Insights unavailable.' };
  }

  async function fetchAccolades() {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    const url = BACKEND_URL + '/v1/users/me/accolades';

    let res;
    try {
      res = await fetch(url, {
        method: 'GET',
        headers: { 'Authorization': 'Bearer ' + u.jwt },
      });
    } catch (e) {
      return { ok: false, code: 'NETWORK', detail: 'Could not reach server.' };
    }

    let data;
    try { data = await res.json(); } catch (_) { data = null; }

    if (res.status === 200 && data) {
      return {
        ok:        true,
        accolades: Array.isArray(data.accolades) ? data.accolades : [],
      };
    }
    if (res.status === 401) {
      _clearUserOn401(u.jwt);   // W817 — no-op if a fresher session was written mid-flight
      return { ok: false, code: 'EXPIRED', detail: (data && data.detail) || 'Session expired.' };
    }
    if (res.status === 429) {
      return { ok: false, code: 'RATE_LIMITED', detail: (data && data.detail) || 'Slow down.' };
    }
    return {
      ok: false,
      code: 'ERROR',
      detail: (data && data.detail) || ('Server responded ' + res.status),
    };
  }

  // Hard-deletes the current user's backend account by POSTing to
  // /v1/account/delete with the active session JWT. On success the
  // backend cascade-deletes the user's row + all leaderboard
  // snapshots (FK ON DELETE CASCADE in migration 0001).
  //
  // Returns a typed result the caller switches on:
  //   { ok: true }                          — backend deleted; clear local + reload
  //   { ok: true, code: 'LOCAL_DEV_CLEARED' } — localhost dev path, no backend call
  //   { ok: false, code: 'NOT_SIGNED_IN' }  — no JWT to send (shouldn't happen if UI flow is correct)
  //   { ok: false, code: 'EXPIRED' }        — backend returned 401; session expired mid-modal
  //   { ok: false, code: 'NETWORK' }        — fetch threw (offline, DNS, etc.)
  //   { ok: false, code: 'BACKEND_ERROR' }  — 5xx or unexpected status
  //
  // Side effect on ok+EXPIRED: clears hb_user (the user is effectively
  // signed out). Side effect on NETWORK / BACKEND_ERROR: NOTHING —
  // backend may or may not have processed the delete; caller should
  // surface a retry prompt and preserve local state.
  async function deleteAccount() {
    const u = readUser();
    if (!u || !u.jwt) {
      return { ok: false, code: 'NOT_SIGNED_IN', detail: 'No active session.' };
    }

    // Localhost dev path: never call backend. Just clear local state
    // so the dev gate re-arms on next load.
    if (u.jwt === LOCALHOST_DEV_STUB) {
      clearUser();
      return { ok: true, code: 'LOCAL_DEV_CLEARED' };
    }

    let res;
    try {
      res = await fetch(BACKEND_URL + '/v1/account/delete', {
        method:  'POST',
        headers: { 'Authorization': 'Bearer ' + u.jwt },
      });
    } catch (e) {
      // Network failure — preserve local state so user can retry.
      return { ok: false, code: 'NETWORK', detail: 'Could not reach server.' };
    }

    let data;
    try { data = await res.json(); } catch (_) { data = null; }

    if (res.status === 200) {
      clearUser();
      // Defensive: clear leaderboard cache if Phase C lands one later.
      try { localStorage.removeItem('hb_lb_cache'); } catch (_) {}
      return { ok: true };
    }

    if (res.status === 401) {
      // Session expired between modal-open and Delete-Forever tap.
      // Clear hb_user since the JWT's worthless either way.
      clearUser();
      return {
        ok: false,
        code: 'EXPIRED',
        detail: (data && data.detail) || 'Session expired.',
      };
    }

    // 5xx or unexpected. Local state preserved — backend may or may
    // not have processed; if next sign-in shows the user still exists,
    // they can retry the delete.
    return {
      ok: false,
      code: 'BACKEND_ERROR',
      detail: (data && data.detail) || ('Server responded ' + res.status + '.'),
    };
  }

  // ── Localhost dev-bypass ─────────────────────────────────────
  // Phase A's mandatory sign-in gate calls SignInWithApple.authorize()
  // which only works under Capacitor's native iOS WebView. On a
  // localhost dev server (serve.ps1 → http://localhost:8080) the
  // Apple button is unreachable, leaving devs locked at the gate
  // with no way to test changes to the rest of the app.
  //
  // isLocalhostDev() detects "web browser AND localhost-shaped host"
  // AND explicitly excludes Capacitor native — which is critical
  // because Capacitor's iOS WebView ALSO uses 'localhost' as the
  // hostname (capacitor://localhost scheme). Without the
  // isNative() exclusion, this bypass would silently fire on
  // production iOS too — breaking the entire mandatory-gate
  // contract for real users.
  function isLocalhostDev() {
    try {
      if (isNative()) return false;
      const host = window.location.hostname;
      return host === 'localhost' ||
             host === '127.0.0.1' ||
             host === '0.0.0.0' ||
             host.endsWith('.local');
    } catch (_) {
      return false;
    }
  }

  // Writes a stable dev-user entry to localStorage so the sign-in
  // gate's `(user && user.alias)` check passes immediately on
  // localhost. No-op outside localhost. No-op if a real user is
  // already signed in (don't overwrite intentional state — devs
  // who tested with their own Apple ID keep that identity).
  //
  // Stable sub + alias means the dev user persists across reloads
  // and never hits the alias picker. LOCALHOST_DEV_STUB jwt marker
  // is intentionally distinct from PHASE_A_STUB so Phase B's
  // backend can reject dev-stub users at /v1/auth/verify and stop
  // them from polluting the prod user table.
  function devSignInIfLocalhost() {
    if (!isLocalhostDev()) return false;
    if (readUser()) return false; // respect existing user state
    writeUser({
      sub:            'localhost-dev-user',
      alias:          'DevUser',
      jwt:            LOCALHOST_DEV_STUB,
      // ~10-year expiry — well beyond any reasonable dev cycle
      jwt_expires_at: Date.now() + (1000 * 60 * 60 * 24 * 365 * 10),
      signed_in_date: deviceLocalDate(),
    });
    try { localStorage.setItem('hb_name', 'DevUser'); } catch (_) {}
    return true;
  }

  // W930 — startGuest() (W329 "Try it first") was deleted with its button:
  // every new install signs in with Apple. A guest session that already exists
  // on a device is still recognised by isGuest() (GUEST_STUB jwt, no alias) so
  // it keeps mounting locally and can claim an alias from Settings.
  function isGuest() {
    try { const u = readUser(); return !!(u && u.jwt === GUEST_STUB); } catch (_) { return false; }
  }

  // ── v2.1 Phase D — JSON export / import data safety net ──
  // localStorage is the source of truth for game state on iOS
  // (WKWebView). iOS does NOT preserve WKWebView storage when the
  // user deletes + reinstalls the app, and there's no iCloud auto-
  // backup of WKWebView local data. These helpers let the user
  // manually checkpoint their state to a JSON file (saved via the
  // iOS share sheet) and restore it later. Backend untouched —
  // identity + leaderboard remain server-side, game state stays
  // device-local. v2.2+ may add real cross-device sync.

  const BACKUP_VERSION = 1;
  const BACKUP_KEY_PREFIX = 'hb_';
  // W381 (security) — identity/session keys are NEVER exported or restored. A
  // backup file is shareable (iCloud/AirDrop/Mail); carrying hb_user would ship a
  // live backend JWT, letting whoever restores the file act as the exporter's
  // account — and would also defeat the documented force-re-auth on restore.
  // Mirrors the CloudSync allowlist, which already omits hb_user.
  const BACKUP_EXCLUDE_KEYS = [STORAGE_KEY, PENDING_LS_KEY];

  /**
   * Build the backup payload from the current localStorage state.
   * Returns the object directly — caller serializes / downloads.
   */
  function _buildBackupPayload() {
    const keys = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(BACKUP_KEY_PREFIX) && BACKUP_EXCLUDE_KEYS.indexOf(k) === -1) {
          keys[k] = localStorage.getItem(k);
        }
      }
    } catch (_) {}
    return {
      _backup_version: BACKUP_VERSION,
      _generated_at:   new Date().toISOString(),
      _app_version:    (window.__APP_VERSION || '2.1.0'),
      keys,
    };
  }

  /**
   * Serialize the current state to a JSON file and trigger the
   * browser/WKWebView download. On iOS this opens the share sheet
   * so the user can save to Files / iCloud Drive / AirDrop.
   */
  /**
   * Two code paths depending on runtime:
   *
   * 1. Capacitor native (iOS app via WKWebView) — the standard
   *    Blob+anchor-click pattern silently fails on iOS (confirmed
   *    TestFlight build 54). Use @capacitor/filesystem to write the
   *    JSON to the app's Documents/ directory, then @capacitor/share
   *    to open the native share sheet so the user can route the
   *    file to Files / iCloud Drive / AirDrop / Mail / etc.
   *
   * 2. Browser / PWA / localhost — the Blob+anchor-click pattern
   *    works fine outside Capacitor's WKWebView. Keep the existing
   *    logic as the fallback path.
   *
   * Returns { ok: true, channel: 'native' | 'web', filename }
   * or     { ok: false, error: '<msg>' }. Caller (app.js) reads
   * `channel` to pick the right toast copy.
   */
  async function exportToFile() {
    const payload  = _buildBackupPayload();
    const json     = JSON.stringify(payload, null, 2);
    const todayIso = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
    const filename = 'awakened-backup-' + todayIso + '.json';

    // ─── Native iOS path (Capacitor) ───
    const cap = window.Capacitor;
    const isNativePlatform = !!(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
    if (isNativePlatform) {
      try {
        const Filesystem = cap.Plugins && cap.Plugins.Filesystem;
        const Share      = cap.Plugins && cap.Plugins.Share;
        if (Filesystem && typeof Filesystem.writeFile === 'function') {
          // Directory.Documents is the string 'DOCUMENTS' in the
          // plugin's enum. Encoding.UTF8 is 'utf8'. We pass the
          // raw string literals so we don't need to import the
          // ES module (auth.js is loaded as a plain script).
          await Filesystem.writeFile({
            path:      filename,
            data:      json,
            directory: 'DOCUMENTS',
            encoding:  'utf8',
          });
          // Get the file:// URI for Share.share. getUri returns
          // { uri: 'file:///var/mobile/.../awakened-backup-...json' }
          let fileUri = null;
          try {
            const u = await Filesystem.getUri({ path: filename, directory: 'DOCUMENTS' });
            fileUri = u && u.uri;
          } catch (_) {}
          if (Share && typeof Share.share === 'function' && fileUri) {
            try {
              await Share.share({
                title:       'Awakened backup',
                url:         fileUri,
                dialogTitle: 'Save Awakened backup',
              });
            } catch (_) {
              // User cancelled the share sheet — that's a normal
              // flow, not an error. The file still exists in the
              // app's Documents/ dir.
            }
          }
          return { ok: true, channel: 'native', filename };
        }
        // Plugin not available — fall through to web path.
      } catch (e) {
        return { ok: false, error: String(e && e.message || e) };
      }
    }

    // ─── Web / PWA / localhost fallback ───
    try {
      const blob = new Blob([json], { type: 'application/json' });
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href     = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      // Small async cleanup — some browsers need the anchor + URL
      // to live briefly past the click to actually start the
      // download / share sheet.
      setTimeout(() => {
        try { document.body.removeChild(a); } catch (_) {}
        try { URL.revokeObjectURL(url); }    catch (_) {}
      }, 250);
      return { ok: true, channel: 'web', filename };
    } catch (e) {
      return { ok: false, error: String(e && e.message || e) };
    }
  }

  /**
   * Parse + validate a backup file's text. Returns:
   *   { ok: true,  data: <parsed payload> }   on success
   *   { ok: false, error: '<msg>' }           on any failure
   * Validation rules:
   *   - Must parse as JSON
   *   - Must be a plain object
   *   - _backup_version must === 1 (future migrations live here)
   *   - keys must be an object (may be empty, but must exist)
   *   - Every entry in keys must have an hb_ prefix
   */
  function parseBackupFile(text) {
    let data;
    try {
      data = JSON.parse(text);
    } catch (_) {
      return { ok: false, error: 'File is not valid JSON.' };
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { ok: false, error: 'File is not an Awakened backup.' };
    }
    if (data._backup_version !== BACKUP_VERSION) {
      return { ok: false, error: 'Backup format version not supported.' };
    }
    if (!data.keys || typeof data.keys !== 'object' || Array.isArray(data.keys)) {
      return { ok: false, error: 'Backup is missing the keys map.' };
    }
    for (const k of Object.keys(data.keys)) {
      if (!k.startsWith(BACKUP_KEY_PREFIX)) {
        return { ok: false, error: 'Backup contains unexpected keys.' };
      }
    }
    return { ok: true, data };
  }

  /**
   * Apply a previously-validated backup. Clears every hb_* key
   * (including hb_user — see comment below), then writes every key
   * from the backup. Caller is responsible for reloading the page
   * after this returns so all in-memory state is rebuilt fresh.
   *
   * Why we clear hb_user too: if the backup was taken under a
   * different signed-in identity, the stored JWT would not match
   * the apple_sub of the current user. Safer to force re-auth.
   * The restore modal copy warns the user about this.
   */
  function applyBackup(data) {
    // 1. Collect every hb_* key currently in storage
    const toDelete = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(BACKUP_KEY_PREFIX)) toDelete.push(k);
      }
    } catch (_) {}
    // 2. Delete them
    for (const k of toDelete) {
      try { localStorage.removeItem(k); } catch (_) {}
    }
    // 3. Write the backup's keys
    const keys = (data && data.keys) || {};
    for (const k of Object.keys(keys)) {
      // W381 (security) — never restore identity/session keys, even from older
      // backup files already in the wild, so a restore can't re-inject a foreign JWT.
      if (BACKUP_EXCLUDE_KEYS.indexOf(k) !== -1) continue;
      const v = keys[k];
      if (typeof v === 'string') {
        try { localStorage.setItem(k, v); } catch (_) {}
      }
    }
  }

  // ─────────────────────────────────────────────────────────
  // Cloud Sync v1 (v3 Phase 1w) — backend endpoint helpers.
  //
  // GET  /v1/users/me/state — fetchCloudState
  // POST /v1/users/me/state — uploadCloudState
  //
  // Both share the same error-handling shape as the leaderboard
  // helpers above: { ok: true, ... } on success; { ok: false,
  // code: 'NETWORK' | 'EXPIRED' | 'RATE_LIMITED' | 'ERROR', detail }
  // on failure. Callers in app.js' CloudSync module degrade
  // gracefully on any failure — local state remains authoritative.
  // ─────────────────────────────────────────────────────────
  async function fetchCloudState() {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    let res;
    try {
      res = await fetch(BACKEND_URL + '/v1/users/me/state', {
        method:  'GET',
        headers: { 'Authorization': 'Bearer ' + u.jwt },
      });
    } catch (e) {
      return { ok: false, code: 'NETWORK', detail: 'Could not reach server.' };
    }
    let data;
    try { data = await res.json(); } catch (_) { data = null; }
    if (res.status === 200) {
      // Backend returns { exists, state_version?, state?, ... }.
      return {
        ok:               true,
        exists:           !!(data && data.exists),
        state_version:    (data && data.state_version) || null,
        app_version:      (data && data.app_version)   || null,
        client_updated_at:(data && data.client_updated_at) || null,
        server_updated_at:(data && data.server_updated_at) || null,
        device_id:        (data && data.device_id)     || null,
        checksum:         (data && data.checksum)      || null,
        state:            (data && data.state)         || null,
        reason:           (data && data.reason)        || null,
      };
    }
    if (res.status === 401) {
      _clearUserOn401(u.jwt);   // W817 — no-op if a fresher session was written mid-flight
      return { ok: false, code: 'EXPIRED', detail: (data && data.detail) || 'Session expired.' };
    }
    if (res.status === 429) {
      return { ok: false, code: 'RATE_LIMITED', detail: (data && data.detail) || 'Slow down.' };
    }
    return {
      ok: false,
      code: 'ERROR',
      detail: (data && data.detail) || ('Server responded ' + res.status),
    };
  }

  async function uploadCloudState(payload, opts) {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    if (!payload || typeof payload !== 'object') {
      return { ok: false, code: 'INVALID_PAYLOAD', detail: 'payload must be an object.' };
    }
    // W1077 — the save travels gzip-encoded where the WebView can compress (iOS 16.4+):
    // the completion history is text that shrinks five to eight times, which keeps a
    // long-lived hunter under the server's ceiling and the upload short. Older systems
    // send the JSON as before; the server reads both.
    const json = JSON.stringify(payload);
    const headers = { 'Authorization': 'Bearer ' + u.jwt, 'Content-Type': 'application/json' };
    let body = json;
    if (typeof CompressionStream === 'function' && json.length > 16 * 1024) {
      try {
        const gz = await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
        if (gz && gz.byteLength > 0 && gz.byteLength < json.length) {
          body = gz;
          headers['Content-Type'] = 'application/octet-stream';
          headers['X-State-Encoding'] = 'gzip';
        }
      } catch (_) { body = json; }
    }
    let res;
    // W1700 — an answer within 30 s or none (an upload iOS froze used to hang and block the next); on the way out of the
    // app the request may outlive the page (keepalive, which takes 64 KB at most).
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const cut = ctl ? setTimeout(function () { try { ctl.abort(); } catch (_) {} }, 30 * 1000) : 0;
    const init = { method: 'POST', headers: headers, body: body };
    if (ctl) init.signal = ctl.signal;
    const size = body.byteLength || new Blob([body]).size;
    try {
      if (opts && opts.leaving && size < 60 * 1024) {
        try { res = await fetch(BACKEND_URL + '/v1/users/me/state', Object.assign({ keepalive: true }, init)); }
        catch (e) { if (ctl && ctl.signal.aborted) throw e; res = null; }
      }
      if (!res) res = await fetch(BACKEND_URL + '/v1/users/me/state', init);
    } catch (e) {
      return { ok: false, code: 'NETWORK', detail: 'Could not reach server.' };
    } finally {
      if (cut) clearTimeout(cut);
    }
    let data;
    try { data = await res.json(); } catch (_) { data = null; }
    if (res.status === 200) {
      return {
        ok:                true,
        state_version:     (data && data.state_version) || null,
        client_updated_at: (data && data.client_updated_at) || null,
        server_updated_at: (data && data.server_updated_at) || null,
        bytes:             (data && data.bytes) || null,
        unchanged:         !!(data && data.unchanged),   // W1077 — the server already held this exact save
      };
    }
    if (res.status === 401) {
      _clearUserOn401(u.jwt);   // W817 — no-op if a fresher session was written mid-flight
      return { ok: false, code: 'EXPIRED', detail: (data && data.detail) || 'Session expired.' };
    }
    if (res.status === 413) {
      return { ok: false, code: 'PAYLOAD_TOO_LARGE', detail: (data && data.detail) || 'Snapshot too large.' };
    }
    if (res.status === 409) {
      // W1102 — CLOUD_RICHER (W1101): the server kept a backup with far more history than this save.
      return { ok: false, code: (data && data.error) || 'CONFLICT', detail: (data && data.detail) || 'The backup has more progress.' };
    }
    if (res.status === 429) {
      return { ok: false, code: 'RATE_LIMITED', detail: (data && data.detail) || 'Slow down.' };
    }
    return {
      ok: false,
      code: 'ERROR',
      detail: (data && data.detail) || ('Server responded ' + res.status),
    };
  }

  // ─────────────────────────────────────────────────────────
  // Friends + legacy-duels-residual helpers
  // (v3 Phase 1x; trimmed by 1z.279 Duels permanent retirement).
  //
  // Same error shape as the leaderboard/cloud helpers above:
  //   { ok: true, ...payload } on success
  //   { ok: false, code, detail } on failure
  // Callers must wrap try/catch around UI rendering anyway; these
  // helpers themselves don't throw — network errors map to
  // { ok: false, code: 'NETWORK' }.
  //
  // The only duel-named helper that survived retirement is
  // submitVerifiedEvents, used by app.js's _drainVerifiedEventOutbox
  // to flush any pre-retirement queue contents on upgraded devices.
  // The 9 helpers wrapping the deleted POST /v1/duels / accept /
  // decline / cancel / progress / resolve / score routes were
  // removed because zero call sites remain in app.js.
  // ─────────────────────────────────────────────────────────
  // W1077 — sign out on the server too: every token this account holds (this phone's, an
  // old backup's, a stolen one) is refused from the next request on. Best effort: the
  // caller bounds the wait and clears the phone regardless.
  function revokeSession() {
    return _authedFetch('POST', '/v1/auth/sign-out');
  }

  async function _authedFetch(method, path, jsonBody, opts) {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    const init = {
      method:  method,
      headers: { 'Authorization': 'Bearer ' + u.jwt },
    };
    if (jsonBody !== undefined && jsonBody !== null) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(jsonBody);
    }
    // W1532 — an optional time limit (opts.timeoutMs). A request the phone never hears back from (the signal gone
    // mid-flight, the app suspended) ends as NETWORK instead of hanging, so its caller's in-flight flag clears and the
    // retry can run.
    let timer = null;
    const ms = opts && opts.timeoutMs;
    if (ms > 0 && typeof AbortController === 'function') {
      try { const ac = new AbortController(); init.signal = ac.signal; timer = setTimeout(function () { try { ac.abort(); } catch (_) {} }, ms); } catch (_) {}
    }
    let res;
    try {
      res = await fetch(BACKEND_URL + path, init);
    } catch (e) {
      if (timer) clearTimeout(timer);
      return { ok: false, code: 'NETWORK', detail: 'Could not reach server.' };
    }
    let data;
    try { data = await res.json(); } catch (_) { data = null; }
    if (timer) clearTimeout(timer);
    if (res.status >= 200 && res.status < 300) {
      // Trust the server payload; merge `ok: true` defensively.
      return Object.assign({ ok: true }, data || {});
    }
    if (res.status === 401) {
      _clearUserOn401(u.jwt);   // W817 — no-op if a fresher session was written mid-flight
      return { ok: false, code: 'EXPIRED', status: 401, detail: (data && data.detail) || 'Session expired.' };
    }
    if (res.status === 429) {
      // W750 — preserve the server's own 429 code + retry payload (EMOTE_COOLDOWN
      // carries retry_after_ms); every plain rate limit still reads RATE_LIMITED
      // because that IS the server's error string for RL 429s.
      return Object.assign(
        { ok: false, code: (data && data.error) || 'RATE_LIMITED', status: 429, detail: (data && data.detail) || 'Slow down.' },
        (data && typeof data.retry_after_ms === 'number') ? { retry_after_ms: data.retry_after_ms } : {}
      );
    }
    if (res.status === 404) {
      return { ok: false, code: (data && data.error) || 'NOT_FOUND', status: 404, detail: (data && data.detail) || 'Not found.' };
    }
    return {
      ok:     false,
      code:   (data && data.error)  || 'ERROR',
      status: res.status,
      detail: (data && data.detail) || ('Server responded ' + res.status),
    };
  }

  // v3 Phase 1z.191 — Friend rank badges client submit path.
  // PUTs the caller's preformatted public rank summary to the
  // backend (shipped in 1z.190). Backend stores rankPoints but
  // never returns it to friends. Callers must build the payload
  // via app.js' _publicRankSummary(totalPoints) so the formula
  // for rankSortValue stays in one place.
  function submitPublicProfileSummary(payload) {
    return _authedFetch('PUT', '/v1/users/me/public-profile-summary', payload, { timeoutMs: 20000 });   // W1532
  }

  // v3 Phase 1z.204 — Public friend activity events MVP-B client
  // submit path. POSTs a batch (1–10) of preformatted public
  // events (boss_kill / rank_up / step_milestone_bucket) to the
  // backend (shipped in 1z.200 / deployed 1z.203). Backend
  // dedupes on UNIQUE(user_id, client_event_id); resubmits are
  // a no-op. Caller builds the payload via app.js' public-event
  // queue so per-type label/value/regex contracts stay in one
  // place. Step milestones use BUCKETED values only (10000,
  // 20000, ..., 100000); raw step counts are NEVER submitted.
  function submitPublicAchievementEvents(events) {
    return _authedFetch('POST', '/v1/users/me/public-achievement-events', { events: events }, { timeoutMs: 20000 });   // W1532
  }

  // v3 Phase 1z.204 — Friend-scoped public event feed. Returns
  // accepted-friend (+ self) public events sorted newest-first
  // with alias + optional rankLabel joined. Used by the Guild
  // Activity → Guild mode renderer. Backend never returns
  // user_id, client_event_id, metadata_json, or rank_points.
  function fetchFriendsActivity(limit) {
    const n = (typeof limit === 'number' && Number.isFinite(limit) && limit > 0) ? Math.floor(limit) : 30;
    // W772 — same disk snapshot as fetchFriends: last-good feed paints instantly
    // on cold launch; the live fetch swaps in when the network answers.
    // W1229 — drops=1: every hunter's mythic drops come too, each its own row (W1230: never ultra-rares)
    return _authedFetch('GET', '/v1/friends/activity?limit=' + encodeURIComponent(n) + '&drops=1').then(function (res) {
      try { if (res && res.ok && Array.isArray(res.events)) localStorage.setItem('hb_friends_activity_cache_v1', JSON.stringify({ events: res.events, ts: Date.now() })); } catch (_) {}
      return res;
    });
  }

  // W1692 — every hunter's activity between two times (the owner's account only; the server refuses anyone else). Not cached.
  function fetchEveryonesActivity(from, to) { return _authedFetch('GET', '/v1/friends/activity?scope=all&from=' + Math.floor(from) + '&to=' + Math.floor(to)); }

  // W270 — The Hall of the Awakened. submitHallFinish records the caller
  // as a finisher of all 100 Ascent floors; the server assigns the eternal
  // global ordinal (once-ever — re-submits return the same ordinal).
  // fetchHall reads the roll (top finishers + the caller's neighbourhood).
  function submitHallFinish(clientFinishedAt) {
    return _authedFetch('POST', '/v1/users/me/hall-of-awakened',
      clientFinishedAt ? { clientFinishedAt: clientFinishedAt } : {});
  }
  function fetchHall(limit) {
    const n = (typeof limit === 'number' && Number.isFinite(limit) && limit > 0) ? Math.floor(limit) : 4;
    return _authedFetch('GET', '/v1/hall-of-awakened?limit=' + encodeURIComponent(n));
  }
  // W-next — public profile card for any user by alias (rank, power, boss
  // kills, avg steps/day, best floor, title, avatar). Real users only; sim
  // bots are synthesized client-side.
  function fetchPublicProfile(alias) {
    return _authedFetch('GET', '/v1/users/' + encodeURIComponent(alias) + '/profile');
  }

  // W772 — persist the last-good roster to disk so a COLD launch paints the
  // Friends tab instantly from cache (stale-while-revalidate) instead of holding
  // skeletons hostage to the network. app.js hydrates hb_friends_cache_v1 at
  // boot; the hb_ prefix rides the W689 sign-out purge automatically.
  function fetchFriends() {
    return _authedFetch('GET', '/v1/friends').then(function (res) {
      try { if (res && res.ok && Array.isArray(res.friends)) localStorage.setItem('hb_friends_cache_v1', JSON.stringify({ friends: res.friends, ts: Date.now() })); } catch (_) {}
      return res;
    });
  }
  function sendFriendRequest(alias)             { return _authedFetch('POST', '/v1/friends/request', { alias: alias }); }
  function acceptFriendRequest(friendshipId)    { return _authedFetch('POST', '/v1/friends/' + encodeURIComponent(friendshipId) + '/accept'); }
  function declineFriendRequest(friendshipId)   { return _authedFetch('POST', '/v1/friends/' + encodeURIComponent(friendshipId) + '/decline'); }
  function removeFriend(friendshipId)           { return _authedFetch('POST', '/v1/friends/' + encodeURIComponent(friendshipId) + '/remove'); }

  // W907 — THE COMMUNITY BOARD. Every call rides _authedFetch: guests get GUEST_SKIP,
  // 401 → EXPIRED, 4xx carry the server's error code in `code`. The untagged first
  // page snapshots to hb_board_cache_v1 so a cold launch paints the board instantly
  // (stale-while-revalidate, the W772 roster pattern; hb_ prefix rides the sign-out purge).
  // W913 — sort = latest | hot | unanswered (pinned topics lead the first page of every sort).
  function boardTopics(tag, cursor, sort) {
    var q = [];
    // W990 — the RESOLVED rail is a pseudo-tag on the client: on the wire it is state=resolved, no tag.
    if (tag === 'resolved') q.push('state=resolved');
    else if (tag) q.push('tag=' + encodeURIComponent(tag));
    if (sort && sort !== 'latest') q.push('sort=' + encodeURIComponent(sort));
    if (cursor) q.push('cursor=' + encodeURIComponent(cursor));
    return _authedFetch('GET', '/v1/board/topics' + (q.length ? '?' + q.join('&') : '')).then(function (res) {
      try {
        if (res && res.ok && !tag && !cursor && (!sort || sort === 'latest') && Array.isArray(res.topics)) {
          localStorage.setItem('hb_board_cache_v1', JSON.stringify({ topics: res.topics, me: res.me || null, counts: res.counts || null, ts: Date.now() }));
        }
      } catch (_) {}
      return res;
    });
  }
  function boardTopic(id, cursor)                { return _authedFetch('GET', '/v1/board/topics/' + encodeURIComponent(id) + (cursor ? '?cursor=' + encodeURIComponent(cursor) : '')); }
  function boardPostTopic(tag, title, body)      { return _authedFetch('POST', '/v1/board/topics', { tag: tag, title: title, body: body }); }
  function boardReply(topicId, body, parentId)   { return _authedFetch('POST', '/v1/board/topics/' + encodeURIComponent(topicId) + '/replies', parentId ? { body: body, parent_reply_id: parentId } : { body: body }); }   // W929 — parentId = answer a top-level reply
  function boardReport(kind, id, reason)         { return _authedFetch('POST', '/v1/board/report', { kind: kind, id: id, reason: reason }); }
  function boardBlock(userId)                    { return _authedFetch('POST', '/v1/board/block', { user_id: userId }); }
  function boardUnblock(userId)                  { return _authedFetch('POST', '/v1/board/unblock', { user_id: userId }); }
  function boardBlocks()                         { return _authedFetch('GET', '/v1/board/blocks'); }
  function boardConsent(version)                 { return _authedFetch('POST', '/v1/board/consent', { version: version }); }
  function boardModDeleteTopic(id)               { return _authedFetch('POST', '/v1/board/topics/' + encodeURIComponent(id) + '/delete'); }
  function boardModDeleteReply(id)               { return _authedFetch('POST', '/v1/board/replies/' + encodeURIComponent(id) + '/delete'); }
  function boardModHideTopic(id)                 { return _authedFetch('POST', '/v1/board/topics/' + encodeURIComponent(id) + '/hide'); }
  // W913 — upvote toggle (any hunter), pin toggle (moderators), LIKE toggle on a friend's feat.
  function boardVote(id)                         { return _authedFetch('POST', '/v1/board/topics/' + encodeURIComponent(id) + '/vote'); }
  // W929 — thread v4: upvote a reply (toggle), edit your own reply, follow a topic (toggle; pushed on new replies).
  function boardReplyVote(id)                    { return _authedFetch('POST', '/v1/board/replies/' + encodeURIComponent(id) + '/vote'); }
  function boardReplyEdit(id, body)              { return _authedFetch('POST', '/v1/board/replies/' + encodeURIComponent(id) + '/edit', { body: body }); }
  function boardTopicEdit(id, title, body)       { return _authedFetch('POST', '/v1/board/topics/' + encodeURIComponent(id) + '/edit', { title: title, body: body }); }   // W1001
  function boardFollow(id)                       { return _authedFetch('POST', '/v1/board/topics/' + encodeURIComponent(id) + '/follow'); }
  function boardModPinTopic(id)                  { return _authedFetch('POST', '/v1/board/topics/' + encodeURIComponent(id) + '/pin'); }
  function feedLike(eventId)                     { return _authedFetch('POST', '/v1/friends/activity/' + encodeURIComponent(eventId) + '/like'); }
  // W914 — spam guard moderator tools: lock a topic (toggle), purge a hunter's last N hours.
  function boardModLockTopic(id)                 { return _authedFetch('POST', '/v1/board/topics/' + encodeURIComponent(id) + '/lock'); }
  // W990 — resolve a topic (toggle): a fixed bug or a shipped idea leaves the open list.
  function boardModResolveTopic(id)              { return _authedFetch('POST', '/v1/board/topics/' + encodeURIComponent(id) + '/resolve'); }
  function boardModPurge(userId, hours)          { return _authedFetch('POST', '/v1/board/purge', { user_id: userId, hours: hours || 24 }); }
  // W921 — what is new for you on the Community tab since `since` (epoch ms): topics by others,
  // replies to YOUR topics, likes on YOUR feats. Feeds the badge on the tab icon.
  function communityUnseen(since)                { return _authedFetch('GET', '/v1/community/unseen' + (since ? '?since=' + encodeURIComponent(String(Math.floor(since))) : '')); }
  function boardModMute(userId, days, reason)    { return _authedFetch('POST', '/v1/board/mute', { user_id: userId, days: days, reason: reason || '' }); }
  function boardModUnmute(userId)                { return _authedFetch('POST', '/v1/board/unmute', { user_id: userId }); }
  function boardReports()                        { return _authedFetch('GET', '/v1/board/reports'); }
  function boardResolveReports(kind, id)         { return _authedFetch('POST', '/v1/board/reports/resolve', { kind: kind, id: id }); }
  // W1694 — the owner makes a friend a Founder for life, or takes that gift back. The server answers the owner only.
  function giftFounder(alias, remove)            { return _authedFetch('POST', remove ? '/v1/founders/gift/remove' : '/v1/founders/gift', { alias: alias }, { timeoutMs: 15000 }); }
  function boardModerators()                     { return _authedFetch('GET', '/v1/board/moderators'); }
  function boardGrantModerator(alias, remove)    { return _authedFetch('POST', remove ? '/v1/board/moderators/remove' : '/v1/board/moderators', { alias: alias }); }

  // W603/W604 — push notifications. Register this device's APNs token so the
  // backend can push a friend-request / co-op-invite the moment it happens
  // (app closed). environment: 'production' for TestFlight/App Store builds,
  // 'sandbox' for Xcode debug. No-ops (returns a gate) when not signed in.
  function registerPushToken(token, environment) {
    return _authedFetch('POST', '/v1/users/me/device-token', {
      token: token,
      platform: 'ios',
      environment: environment === 'sandbox' ? 'sandbox' : 'production',
    });
  }
  function unregisterPushToken(token) {
    return _authedFetch('DELETE', '/v1/users/me/device-token', { token: token });
  }

  // v3 Phase 1z.279 — Sole surviving duel-named auth helper. Used
  // by app.js _drainVerifiedEventOutbox to flush any pre-retirement
  // queued events on upgraded devices. The backend POST
  // /v1/verified-events endpoint is also preserved during the
  // transition window; both will be removed together in the future
  // cleanup PR (see backend/migrations/RETIREMENT_PLAN.md).
  // Batch-submit verified events (≤25 per call). Backend dedupes
  // via UNIQUE(user_id, client_event_id) so retries are safe.
  function submitVerifiedEvents(events) {
    if (!Array.isArray(events)) {
      return Promise.resolve({ ok: false, code: 'INVALID_PAYLOAD', detail: 'events must be an array.' });
    }
    return _authedFetch('POST', '/v1/verified-events', { events: events });
  }

  // Co-op Dungeon Bosses v1 (W370) — client API wrappers. The boss roster
  // + goal/reward are server-authoritative; these only drive the
  // create/join/decline/cancel/resolve lifecycle + list/detail reads.
  function coopBossList()      { return _authedFetch('GET',  '/v1/coop-boss'); }
  function coopBossKills()     { return _authedFetch('GET',  '/v1/coop-boss/kills'); }   // W1517 — co-op wins per boss, whole history
  // W1255 — The Muster's Raids tab: every live raid team (W1254).
  function coopRaidsLive()     { return _authedFetch('GET',  '/v1/coop-boss/raids/live'); }
  function coopBossGet(id)     { return _authedFetch('GET',  '/v1/coop-boss/' + encodeURIComponent(id)); }
  // W692 — N-hunter model: summon with an ARRAY of ally user_ids (1..4). The server
  // reads ally_user_ids[]; we also dual-write partner_user_id/partner2_user_id so an
  // older worker (mid-deploy) still accepts the create.
  // W695 — fillFromFinder: open the remaining seats to the raid finder ("Summon & Fill").
  function coopBossCreate(bossId, allyUserIds, fillFromFinder) {
    var allies = (Array.isArray(allyUserIds) ? allyUserIds : [allyUserIds]).filter(Boolean);
    var body = { boss_id: bossId, ally_user_ids: allies.slice() };
    if (allies[0]) body.partner_user_id = allies[0];
    if (allies[1]) body.partner2_user_id = allies[1];
    if (fillFromFinder) body.fill_from_finder = true;
    return _authedFetch('POST', '/v1/coop-boss', body);
  }
  // W695 — open ("Summon & Fill") hunt controls: the leader's early start, and the
  // forming-lobby poll (drives party merges + returns the freshest hunt view).
  function coopBossStart(id)    { return _authedFetch('POST', '/v1/coop-boss/' + encodeURIComponent(id) + '/start'); }
  function coopBossFillTick(id) { return _authedFetch('POST', '/v1/coop-boss/' + encodeURIComponent(id) + '/fill-tick'); }
  function coopBossJoin(id)    { return _authedFetch('POST', '/v1/coop-boss/' + encodeURIComponent(id) + '/join'); }
  function coopBossDecline(id) { return _authedFetch('POST', '/v1/coop-boss/' + encodeURIComponent(id) + '/decline'); }
  function coopBossCancel(id)  { return _authedFetch('POST', '/v1/coop-boss/' + encodeURIComponent(id) + '/cancel'); }
  // W747 — battle emote (Rally / Push on / Finish it). Enum key only; the server
  // owns the display text + pushes it to the rest of the party.
  function coopBossEmote(id, emote) { return _authedFetch('POST', '/v1/coop-boss/emote', { instanceId: id, emote: emote }); }
  function coopBossResolve(id) { return _authedFetch('POST', '/v1/coop-boss/' + encodeURIComponent(id) + '/resolve'); }
  function coopBossClaim(id)   { return _authedFetch('POST', '/v1/coop-boss/' + encodeURIComponent(id) + '/claim'); }   // W463.1 — atomic durable drop credit
  function coopPacts()         { return _authedFetch('GET',  '/v1/coop-boss/pacts'); }
  // W1094 — automatic friend hunts: switch one friend (a user id) or everything ('*') off / back on.
  function coopAutoOptOut(friendUserId) { return _authedFetch('POST',   '/v1/coop-boss/auto/optout', { friend_user_id: friendUserId }); }
  // W1269 — Auto Hunts (server W1268): the settings and what the manager draws; PUT saves { mode, targets, match, raid }.
  function coopAutoPrefs()          { return _authedFetch('GET', '/v1/coop-boss/auto/prefs'); }
  function coopAutoPrefsSave(body)  { return _authedFetch('PUT', '/v1/coop-boss/auto/prefs', body || {}); }
  function coopAutoOptIn(friendUserId)  { return _authedFetch('DELETE', '/v1/coop-boss/auto/optout', { friend_user_id: friendUserId }); }   // W664 Phase 2 — canonical per-friend daily-streak pacts (server-authoritative)
  // W694 — raid-finder matchmaking (the members raid). join is idempotent + doubles as
  // the poll tick: it returns {matched, instance} once a party forms, else {queued, waiting}.
  function raidQueueJoin(bossId)   { return _authedFetch('POST',   '/v1/raid-queue', { boss_id: bossId }); }
  function raidQueueLeave()        { return _authedFetch('DELETE', '/v1/raid-queue'); }
  function raidQueueStatus(bossId) { return _authedFetch('GET',    '/v1/raid-queue' + (bossId ? '?boss_id=' + encodeURIComponent(bossId) : '')); }

  // Expose on window for app.js + Settings interactions.
  // ── W297 — Skins IAP (RevenueCat) + entitlements ───────────────────
  // Real-money cosmetic skin purchases. DORMANT until IAP_ENABLED flips true,
  // which requires: (1) @revenuecat/purchases-capacitor installed + `npx cap
  // sync ios` on the Mac, (2) the 10 non-consumable products live in App Store
  // Connect + RevenueCat, (3) REVENUECAT_PUBLIC_SDK_KEY set below. Backend grants
  // ownership via the RevenueCat webhook; the client reads truth from GET
  // /v1/users/me/entitlements. Cosmetic only — never power. See SETUP_IAP.md.
  // W628 — GO-LIVE (2026-07-08): every gate verified before this flip — 11 IAPs in
  // ASC (Stardust = .sovereign id), RC App Store app + paste-verified public key
  // (W627), .p8 In-App Purchase Key "Valid credentials" in RC, Paid Apps agreement
  // ACTIVE (thru Apr 2027), webhook chain configured, first-100 grandfather deployed
  // (cf1bad73). Ships in build 393 WITH the 11 IAPs attached to the version's App
  // Review submission, so review sees a working purchase flow. Web stays inert
  // (iapAvailable also requires the native RC plugin, absent in browsers).
  const IAP_ENABLED = true;
  // W627 — real production key (RevenueCat → Awakened: Habit RPG (App Store) →
  // Public API Key, created 2026-07-08). A PUBLIC client key by design — safe to
  // commit; the secret key never goes in the repo. Inert until IAP_ENABLED flips.
  const REVENUECAT_PUBLIC_SDK_KEY = 'appl_phiMKPUJwIaixRkGliIxAfwOQVF';

  function _rcPlugin() {
    try { return (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Purchases) || null; }
    catch (_) { return null; }
  }
  function iapAvailable() {
    try {
      return !!(IAP_ENABLED && _rcPlugin() &&
        window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    } catch (_) { return false; }
  }
  // Backend user_id lives in the session JWT's `sub` claim (setSubject(userId)).
  // RevenueCat's appUserID MUST equal it so webhook grants land on this account.
  function getBackendUserId() {
    try {
      const u = readUser();
      if (!u || !u.jwt || u.jwt === LOCALHOST_DEV_STUB || u.jwt === 'PHASE_A_STUB') return null;
      const part = u.jwt.split('.')[1];
      if (!part) return null;
      const payload = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')));
      return (payload && typeof payload.sub === 'string' && payload.sub) ? payload.sub : null;
    } catch (_) { return null; }
  }
  // Configure RevenueCat AND identify the backend user as its appUserID.
  // W638 — THE grant-integrity fix. RevenueCat's configure() is meant to run
  // EXACTLY ONCE per process and does NOT reliably switch/identify the user on
  // later calls; logIn() is the API that (a) binds the SDK to a specific
  // appUserID and (b) ALIASES any purchases made under an anonymous id (e.g. a
  // getProducts that ran before identify, or a cached anon id from a prior
  // launch) onto that account. Without this, a "successful" purchase can land on
  // a stale/anonymous RevenueCat subscriber — so its webhook grant targets the
  // wrong account and the buyer is stuck (observed: purchases never reaching the
  // signed-in user's RC subscriber). Guarded so configure runs once and logIn
  // runs only when the identity needs to change. no-op while IAP off / off-device.
  let _rcConfigured = false;
  let _rcIdentifiedFor = null;
  let _rcSetUpFor = null;   // W1706
  // W642 — StoreProduct cache. getProductPrices (wardrobe open) fetches every
  // product for its price tile; stash the StoreProduct objects here so purchaseSkin
  // can open the StoreKit sheet WITHOUT a second getProducts round-trip on tap
  // (that delay is what read as an "unresponsive" purchase button in App Review).
  let _rcProductCache = {};
  async function configurePurchases() {
    if (!iapAvailable()) return { ok: false, code: 'IAP_DISABLED' };
    const uid = getBackendUserId();
    if (!uid) return { ok: false, code: 'NOT_SIGNED_IN' };
    const rc = _rcPlugin();
    try {
      if (!_rcConfigured) {
        await rc.configure({ apiKey: REVENUECAT_PUBLIC_SDK_KEY, appUserID: uid });
        _rcConfigured = true; _rcSetUpFor = uid;
      }
      if (_rcIdentifiedFor !== uid) {
        // logIn requires configure() first; aliases any anon-id purchases onto uid.
        // W1706 — a change of account that did not go through stops here: the purchase would have gone to the account before it.
        try { await rc.logIn({ appUserID: uid }); } catch (e) { if (_rcSetUpFor !== uid) return { ok: false, code: 'ERROR', detail: String((e && e.message) || e) }; }
        _rcSetUpFor = _rcIdentifiedFor = uid;
      }
      return { ok: true };
    } catch (e) { return { ok: false, code: 'ERROR', detail: String((e && e.message) || e) }; }
  }
  // Purchase a skin by App Store product id. On success RevenueCat fires the
  // backend webhook (server-side grant); the caller then refreshes entitlements.
  // W311 — v8 API VERIFIED against @revenuecat/purchases-capacitor source:
  // configure / getProducts({products}) / purchaseStoreProduct({product}) /
  // restorePurchases are UNCHANGED v7->v8 (the break was native-only: iOS SDK
  // v5 / StoreKit 2 + Android BillingClient 7, not the Capacitor JS API). The one
  // v8 fix: getProducts type defaults to SUBSCRIPTION, so a NON-CONSUMABLE must
  // pass NON_SUBSCRIPTION (ignored on iOS, REQUIRED on Android). StoreKit 2 also
  // needs an In-App Purchase Key set in the RevenueCat dashboard (see SETUP_IAP.md).
  // W643 — timeout for the PREP leg ONLY (configure/getProducts). The purchase
  // sheet is user-paced and must NEVER be timed out — timing it out would falsely
  // fail a real in-flight charge and skip the grant/equip (adversarial-review find).
  function _rcWithTimeout(promise, ms) {
    return Promise.race([
      Promise.resolve(promise),
      new Promise(function (_res, rej) { setTimeout(function () { rej(new Error('rc-timeout')); }, ms); }),
    ]);
  }
  async function purchaseSkin(productId) {
    const rc = _rcPlugin();
    let cfg;
    try { cfg = await _rcWithTimeout(configurePurchases(), 25000); }
    catch (_) { return { ok: false, code: 'TIMEOUT' }; }
    if (!cfg.ok) return cfg;
    try {
      // W642 — reuse the StoreProduct already fetched for the price tile so the
      // StoreKit sheet opens immediately on tap; fall back to a fresh fetch.
      let product = _rcProductCache[productId];
      if (!product) {
        const got = await _rcWithTimeout(rc.getProducts({ productIdentifiers: [productId], type: 'NON_SUBSCRIPTION' }), 25000);
        product = got && got.products && got.products[0];
        if (product) _rcProductCache[productId] = product;
      }
      if (!product) return { ok: false, code: 'NO_PRODUCT' };
      await rc.purchaseStoreProduct({ product });
      return { ok: true };
    } catch (e) {
      const msg = String((e && e.message) || e);
      const code = String((e && (e.code || e.errorCode)) || '');
      if (/rc-timeout/.test(msg)) return { ok: false, code: 'TIMEOUT' };   // W643 — prep-leg fetch timed out (not the sheet)
      if (e && (e.userCancelled || /cancel/i.test(msg))) return { ok: false, code: 'CANCELLED' };
      // W637 — the store reports the user ALREADY OWNS this non-consumable (bought
      // in a prior install/session that RevenueCat never captured, so a fresh
      // purchase is impossible). RESTORE instead: that pushes Apple's receipt to
      // RevenueCat, which then knows about the purchase — and the caller's
      // reconcileEntitlements() can grant it. Reported as success-needs-reconcile.
      // W637.1 — the RevenueCat Capacitor plugin rejects with a NUMERIC code STRING
      // ('6' = PRODUCT_ALREADY_PURCHASED, '7' = RECEIPT_ALREADY_IN_USE — the iOS
      // bridge does call.reject(msg, "\(error.code)")) and a description like
      // "already active"/"already in use" — NOT the symbolic names. Match the codes
      // FIRST (the reliable signal); keep the symbolic names (Android
      // ITEM_ALREADY_OWNED) + message wording as fallbacks.
      const alreadyOwned = code === '6' || code === '7'
        || /PRODUCT_ALREADY_PURCHASED|RECEIPT_ALREADY_IN_USE|ITEM_ALREADY_OWNED/i.test(code)
        || /already[\s_-]*(purchas|own|active|in[\s_-]*use)/i.test(msg);
      if (alreadyOwned) {
        try { await rc.restorePurchases(); } catch (_) {}
        return { ok: true, restored: true };
      }
      return { ok: false, code: 'ERROR', detail: msg };
    }
  }
  // W625 — batch localized price lookup for the shop tiles. Returns
  // { ok, prices: { <productId>: '<localizedPriceString>' } } — e.g.
  // { 'com.goallearner.awakened.skin.stardust.sovereign': '$4.99' }. Uses the
  // SAME getProducts call as purchaseSkin, so a product that resolves here is
  // guaranteed purchasable. Shows the STORE's price (region/currency-correct) —
  // never a hardcoded value. Gated on iapAvailable so it no-ops while dormant;
  // never throws.
  async function getProductPrices(productIds) {
    if (!iapAvailable()) return { ok: false, code: 'IAP_DISABLED' };
    if (!Array.isArray(productIds) || !productIds.length) return { ok: true, prices: {} };
    const cfg = await configurePurchases();
    if (!cfg.ok) return cfg;
    const rc = _rcPlugin();
    try {
      const got = await rc.getProducts({ productIdentifiers: productIds, type: 'NON_SUBSCRIPTION' });
      const list = (got && got.products) || [];
      const prices = {};
      for (const p of list) {
        if (p && p.identifier) {
          _rcProductCache[p.identifier] = p;   // W642 — reuse in purchaseSkin (instant sheet)
          if (p.priceString) prices[p.identifier] = String(p.priceString);
        }
      }
      return { ok: true, prices: prices };
    } catch (e) {
      return { ok: false, code: 'ERROR', detail: String((e && e.message) || e) };
    }
  }
  // Restore previously-purchased skins (App Store requirement). Webhook re-grants.
  // W638 — IDENTIFY first (configure + logIn), so the receipt is restored onto THIS
  // backend user's RC subscriber (not a stale/anonymous id), then reconcile picks it up.
  async function restorePurchases() {
    if (!iapAvailable()) return { ok: false, code: 'IAP_DISABLED' };
    const cfg = await configurePurchases();
    if (!cfg.ok) return cfg;
    try { await _rcPlugin().restorePurchases(); return { ok: true }; }
    catch (e) { return { ok: false, code: 'ERROR', detail: String((e && e.message) || e) }; }
  }
  // GET /v1/users/me/entitlements → owned cosmetic skin ids. Mirrors
  // fetchAccolades; the backend is the source of truth for ownership.
  async function fetchEntitlements() {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    const url = BACKEND_URL + '/v1/users/me/entitlements';
    let res;
    try { res = await fetch(url, { method: 'GET', headers: { 'Authorization': 'Bearer ' + u.jwt } }); }
    catch (e) { return { ok: false, code: 'NETWORK', detail: 'Could not reach server.' }; }
    let data; try { data = await res.json(); } catch (_) { data = null; }
    if (res.status === 200 && data) {
      if (isPaid() && !data.premium && !(Number(data.founder_seq) > 0) && iapAvailable()) {   // W1694 — it was paid a moment ago: a renewal may not have reached the server yet
        const again = await reconcileEntitlements();
        if (again && again.ok) return again;
      }
      _updateMemberCache(data);              // W651/W655 — membership (active premium subscription)
      return { ok: true, skins: Array.isArray(data.skins) ? data.skins : [], premium: !!data.premium, member: !!data.member, founderSeq: founderSeq() };
    }
    if (res.status === 401) { _clearUserOn401(u.jwt); return { ok: false, code: 'EXPIRED' }; }   // W817
    if (res.status === 429) return { ok: false, code: 'RATE_LIMITED' };
    return { ok: false, code: 'ERROR', detail: (data && data.detail) || ('HTTP ' + res.status) };
  }
  // W637 — SELF-HEALING grant. Asks the backend to reconcile ownership against
  // RevenueCat's authoritative REST record and grant anything missing locally.
  // Recovers a lost/delayed webhook, and — after purchaseSkin's restore-on-
  // already-owned — a purchase RevenueCat only just ingested. Same return shape
  // + member-cache side-effect as fetchEntitlements; `reconciled` = # newly
  // granted. Safe to call redundantly (server INSERT OR IGNORE is idempotent).
  async function reconcileEntitlements() {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    let res;
    try {
      res = await fetch(BACKEND_URL + '/v1/users/me/entitlements/reconcile', {
        method: 'POST', headers: { 'Authorization': 'Bearer ' + u.jwt },
      });
    } catch (e) { return { ok: false, code: 'NETWORK', detail: 'Could not reach server.' }; }
    let data; try { data = await res.json(); } catch (_) { data = null; }
    if (res.status === 200 && data) {
      _updateMemberCache(data);              // W651 — reconcile also refreshes the membership
      return { ok: true, skins: Array.isArray(data.skins) ? data.skins : [], premium: !!data.premium, member: !!data.member, founderSeq: founderSeq(), reconciled: (data.reconciled | 0) };
    }
    if (res.status === 401) { _clearUserOn401(u.jwt); return { ok: false, code: 'EXPIRED' }; }   // W817
    if (res.status === 429) return { ok: false, code: 'RATE_LIMITED' };
    return { ok: false, code: 'ERROR', detail: (data && data.detail) || ('HTTP ' + res.status) };
  }
  // W1098 — POST /v1/users/me/skins/earn. `claims` = top-tier skin ids this phone's own numbers
  // say are met; the server grants them (plus the two it counts itself: days opened, pact flames)
  // and answers with every owned skin, the ones newly granted, and its progress numbers.
  async function earnSkins(claims) {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    let res;
    try {
      res = await fetch(BACKEND_URL + '/v1/users/me/skins/earn', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + u.jwt, 'Content-Type': 'application/json' },
        body: JSON.stringify({ claims: Array.isArray(claims) ? claims.slice(0, 7) : [] }),
      });
    } catch (e) { return { ok: false, code: 'NETWORK', detail: 'Could not reach server.' }; }
    let data; try { data = await res.json(); } catch (_) { data = null; }
    if (res.status === 200 && data) {
      return { ok: true, skins: Array.isArray(data.skins) ? data.skins : [], granted: Array.isArray(data.granted) ? data.granted : [], progress: data.progress || {},
        acquired: (data.acquired && typeof data.acquired === 'object') ? data.acquired : null };   // W1106 — when and how each owned skin arrived
    }
    if (res.status === 401) { _clearUserOn401(u.jwt); return { ok: false, code: 'EXPIRED' }; }
    if (res.status === 429) return { ok: false, code: 'RATE_LIMITED' };
    return { ok: false, code: 'ERROR', detail: (data && data.detail) || ('HTTP ' + res.status) };
  }

  // The Holiday Gate (Christmas 2026). POST /v1/holiday/claim: a holiday boss's kill asks for its drop (one item the
  // hunter doesn't own yet, or souls once all four are owned); GET /v1/holiday/me: what is owned (a lost save restores).
  async function holidayClaim(bossId, day) {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    let res;
    try {
      res = await fetch(BACKEND_URL + '/v1/holiday/claim', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + u.jwt, 'Content-Type': 'application/json' },
        body: JSON.stringify({ boss_id: String(bossId || ''), day: String(day || '') }),
      });
    } catch (e) { return { ok: false, code: 'NETWORK' }; }
    let data; try { data = await res.json(); } catch (_) { data = null; }
    if (res.status === 200 && data) return { ok: true, item: data.item || null, souls: Number(data.souls) || 0, owned: Array.isArray(data.owned) ? data.owned : [] };
    if (res.status === 401) { _clearUserOn401(u.jwt); return { ok: false, code: 'EXPIRED' }; }
    return { ok: false, code: (data && data.error) || ('HTTP_' + res.status) };
  }
  async function holidayMe() {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    let res;
    try { res = await fetch(BACKEND_URL + '/v1/holiday/me', { headers: { 'Authorization': 'Bearer ' + u.jwt } }); }
    catch (e) { return { ok: false, code: 'NETWORK' }; }
    let data; try { data = await res.json(); } catch (_) { data = null; }
    if (res.status === 200 && data) return { ok: true, live: !!data.live, owned: Array.isArray(data.owned) ? data.owned : [] };
    if (res.status === 401) { _clearUserOn401(u.jwt); return { ok: false, code: 'EXPIRED' }; }
    return { ok: false, code: (data && data.error) || ('HTTP_' + res.status) };
  }

  // ── W651/W655 — "Awakened Premium" auto-renewable membership ─────────────
  // The membership, and since W655 the ONLY paid tier (the one-time Founder
  // pack was removed): no co-op entrance fees, unlimited concurrent hunts,
  // unlimited Ascent attempts. The backend derives `premium`/`member` from the
  // RevenueCat-webhook-maintained paid-through horizon; the client caches the
  // member flag for offline gating.
  const PREMIUM_PRODUCTS = {
    monthly: 'com.goallearner.awakened.premium.monthly',   // W1694 — the two products Apple approved long ago, at $3.99/mo now
    yearly:  'com.goallearner.awakened.premium.yearly',    // and $24.99/yr (the membership.* ones were never made)
    lifetime: 'com.goallearner.awakened.premium.lifetime', // W1705 — bought once, never renews
  };
  let _paidCache = null;   // W1676 — '1' / '0', null = not asked yet
  let _founderSeqCache = null; // W656 — own free Founder marker # (0 = none), cached for the hunter card
  function _updateMemberCache(data) {
    // W656 — cache the free Founder marker number so the OWN hunter card can show
    // it even before its public-profile fetch lands (cross-user cards read founderSeq
    // straight off the leaderboard/profile payload). Not gated by IAP — it's earned.
    const fs = (data && data.founder_seq != null) ? (data.founder_seq | 0) : 0;
    _founderSeqCache = fs > 0 ? fs : 0;
    try { localStorage.setItem('hb_founder_seq', String(_founderSeqCache)); } catch (_) {}
    // W1676 — who climbs past D I: a paying member, an early account given Premium for life, or a Founder. Not `member`,
    // which is true for everyone until membership starts.
    _paidCache = (!!(data && data.premium) || _founderSeqCache > 0) ? '1' : '0';
    try { localStorage.setItem('hb_paid_member', _paidCache); } catch (_) {}
    // W1694 — has membership started (the server's word), and until when is it paid (0 = for life)
    if (data && typeof data.live === 'boolean') { _liveCache = data.live ? '1' : '0'; try { localStorage.setItem('hb_mem_live', _liveCache); } catch (_) {} }
    _untilCache = (data && Number(data.expires_at) > 0) ? Number(data.expires_at) : 0;
    try { localStorage.setItem('hb_mem_until', String(_untilCache)); } catch (_) {}
    // W1706 — which plan ('monthly' | 'yearly' | 'lifetime', '' = a gift or an older server), and, after a check with the store, the
    // plan Apple will charge again: a Lifetime member who left one running is told about it.
    _planCache = (data && data.plan) || '';
    if (data && data.renewing !== undefined) _renewCache = data.renewing;
    try { localStorage.setItem('hb_mem_plan', _planCache); } catch (_) {}
    _sellsLifeCache = !!(data && data.lifetime === true);   // W1705 — a server that would not know the purchase never sells it
    try { window.dispatchEvent(new Event('aw-membership')); } catch (_) {}
  }
  // W1694 — membership (owner 2026-12-29, "like osrs"): free up to D I, members from C III. It starts when the server says so
  // (the moment the version that sells it is live); a guest has no server answer, so the date alone starts it for them.
  let _liveCache = null, _untilCache = null;
  const MEMBERS_START_MS = Date.UTC(2027, 0, 1, 8, 0, 0), OFFLINE_SLACK_MS = 3 * 86400000;
  function memberLive() {
    try {
      if (navigator.webdriver) return window.__freeCapOn === true;   // the test suite asks for it
      if (_liveCache === null) _liveCache = localStorage.getItem('hb_mem_live');
      if (_liveCache !== null) return _liveCache === '1';
      return !!_stubGate(readUser()) && Date.now() >= MEMBERS_START_MS;
    } catch (_) { return false; }
  }
  // A Founder for life, or paid up. The date is checked here too, so a phone kept offline does not stay a member for ever.
  function isPaid() {
    try {
      if (founderSeq() > 0) return true;
      if (_paidCache === null) _paidCache = localStorage.getItem('hb_paid_member');
      if (_paidCache !== '1') return false;
      if (_untilCache === null) _untilCache = Number(localStorage.getItem('hb_mem_until')) || 0;
      return !(_untilCache > 0) || Date.now() < _untilCache + OFFLINE_SLACK_MS;
    } catch (_) { return false; }
  }
  // W1705 — for life: a Founder, or a membership with no end date. And: may the Lifetime plan be sold right now?
  let _sellsLifeCache = false, _planCache = null, _renewCache;
  function memberPlan() { try { if (_planCache === null) _planCache = localStorage.getItem('hb_mem_plan') || ''; return isPaid() ? _planCache : ''; } catch (_) { return ''; } }
  function stillRenewing() { return _renewCache; }   // undefined = not asked
  function paidForLife() { return isPaid() && (founderSeq() > 0 || !(_untilCache > 0)); }
  function sellsLifetime() { return _sellsLifeCache; }
  // The test suite's stand-in for the server's answer (it does nothing on a phone).
  function _memberAnswer(data) { if (navigator.webdriver) _updateMemberCache(data); }
  // The server has answered for this account (a guest has no account to ask about: free).
  function paidKnown() {
    try { return isPaid() || _paidCache !== null || !!_stubGate(readUser()); } catch (_) { return false; }
  }
  // The ONE flag every membership perk gates on (co-op fees/cap, Ascent lives, the
  // members raid). W698 — a FOUNDER mark is an EARNED lifetime membership, so (like
  // founderSeq itself) it is NOT gated by the store flag: the first-20 founders are
  // members the moment they earn it, even before the paid subscription store is live.
  // A PREMIUM-subscription member still requires IAP to be live.
  // W1694 — before membership starts, everyone is one.
  function isMember() { return !memberLive() || isPaid(); }
  // W656 — the caller's OWN free Founder marker number (0 = none). NOT IAP-gated:
  // the marker is earned, not bought, and must render regardless of the store flag.
  function founderSeq() {
    try {
      if (_founderSeqCache === null) _founderSeqCache = (parseInt(localStorage.getItem('hb_founder_seq'), 10) || 0);
      return _founderSeqCache | 0;
    } catch (_) { return 0; }
  }
  // Buy a premium subscription. Same identify-first RevenueCat flow as skins,
  // but WITHOUT the NON_SUBSCRIPTION type override — these are auto-renewable
  // products, which is getProducts' default type. On success the webhook sets
  // the paid-through horizon; reconcile self-heals a lost delivery from RC's
  // REST record (subscriptions sweep, W650).
  async function purchasePremium(productId, trying) {
    const pid = productId || PREMIUM_PRODUCTS.monthly;
    // W1705 — a monthly member buying Lifetime is paid already (W1706: or moving to yearly, when the server names plans)
    const was = memberPlan();
    const landed = pid === PREMIUM_PRODUCTS.lifetime ? paidForLife : pid === PREMIUM_PRODUCTS.yearly && was === 'monthly' ? function () { return memberPlan() === 'yearly' || paidForLife(); } : isPaid;
    // W652 — the W643 lesson applies here too: timeout the PREP leg only
    // (configure/getProducts can hang on a flaky StoreKit fetch and would
    // latch the caller's busy guard forever); the purchase sheet itself is
    // user-paced and must never be timed out.
    let cfg;
    try { cfg = await _rcWithTimeout(configurePurchases(), 25000); }
    catch (_) { return { ok: false, code: 'TIMEOUT' }; }
    if (!cfg.ok) return cfg;
    // W1706 — never sell what they already have: this phone may not know yet of a plan bought on another one, or of a gift.
    try { const now = await _rcWithTimeout(fetchEntitlements(), 6000); if (now && now.code === 'EXPIRED') return { ok: false, code: 'NOT_SIGNED_IN' }; } catch (_) {}
    if (!trying && (paidForLife() || (memberPlan() && PREMIUM_PRODUCTS[memberPlan()] === pid))) return { ok: true, member: true, had: true };
    const rc = _rcPlugin();
    try {
      const got = await _rcWithTimeout(rc.getProducts({ productIdentifiers: [pid] }), 25000);
      const product = got && got.products && got.products[0];
      if (!product) return { ok: false, code: 'NO_PRODUCT' };
      await rc.purchaseStoreProduct({ product });
    } catch (e) {
      const msg = String((e && e.message) || e);
      const code = String((e && (e.code || e.errorCode)) || '');
      if (e && (e.userCancelled || /cancel/i.test(msg))) return { ok: false, code: 'CANCELLED' };
      if (code === '20' || /payment[\s_-]*(is[\s_-]*)?pending|deferred/i.test(msg)) return { ok: false, code: 'PENDING' };   // W1706 — Ask to Buy: a parent has to say yes first
      // Already-subscribed (codes 6/7, same numeric-string contract as skins):
      // restore so RevenueCat re-ingests the receipt, then fall through to the
      // reconcile below — it adopts the horizon from RC's REST record.
      const already = code === '6' || code === '7' || /already[\s_-]*(purchas|own|active|in[\s_-]*use)/i.test(msg);
      if (!already) return { ok: false, code: 'ERROR', detail: msg };
      try { await rc.restorePurchases(); } catch (_) {}
    }
    try {
      await reconcileEntitlements();
      if (!landed()) { await new Promise((res) => setTimeout(res, 1500)); await reconcileEntitlements(); }
    } catch (_) {}
    // W652 — HONEST result: ok = the flow completed, member = the entitlement
    // actually landed. The already-subscribed fallthrough can complete without
    // membership materializing (restore found nothing / reconcile offline) —
    // the caller must not celebrate on ok alone.
    return { ok: true, member: landed() };
  }
  // Localized subscription prices for the membership sheet. Separate from
  // getProductPrices because subscriptions must NOT pass NON_SUBSCRIPTION.
  async function getPremiumPrices() {
    if (!iapAvailable()) return { ok: false, code: 'IAP_DISABLED' };
    const cfg = await configurePurchases();
    if (!cfg.ok) return cfg;
    try {
      const got = await _rcPlugin().getProducts({ productIdentifiers: [PREMIUM_PRODUCTS.monthly, PREMIUM_PRODUCTS.yearly, PREMIUM_PRODUCTS.lifetime] });
      const prices = {}, amounts = {};
      for (const p of (got && got.products) || []) {
        if (p && p.identifier && p.priceString) { prices[p.identifier] = String(p.priceString); if (Number(p.price) > 0 && p.currencyCode) amounts[p.identifier] = { price: Number(p.price), currency: String(p.currencyCode) }; }
      }
      return { ok: true, prices: prices, amounts: amounts };
    } catch (e) {
      return { ok: false, code: 'ERROR', detail: String((e && e.message) || e) };
    }
  }

  // ── Per-user retention ping (W526) ──────────────────────────────────────
  // POST /v1/users/me/app-open on launch + foreground so the backend can compute
  // real D1/D7/D30 retention, independent of Apple's opt-in App Store Analytics.
  // FIRE-AND-FORGET: never awaited on a UI path, errors swallowed, and throttled
  // client-side to one call / 5 min (the backend ALSO dedups per UTC day + rate-
  // limits, so this is belt-and-suspenders). Skips guest / local-dev / not-signed-in
  // users via _stubGate (no real backend session to authenticate with).
  let _lastAppOpenReportMs = 0;
  let _lastOpenCountedMs = 0;
  function reportAppOpen(opts) {
    try {
      const u = readUser();
      if (_stubGate(u)) return;
      const now = Date.now();
      // W935 — opts.force sends the queued funnel events NOW instead of waiting
      // out the 5-minute throttle: the Apple Health answer is recorded in a new
      // hunter's first minutes, and most of them are gone by minute two. Safe to
      // repeat: app_opens is one row per user per UTC day, RL_APP_OPEN is 6/min.
      const force = !!(opts && opts.force);
      // W1127 — opts.open marks a real open (a launch or a return to the app). The server counts
      // every one (app_open_counts), so an open skips the 5-minute throttle; a 20 s guard folds a
      // launch's duplicate signals into one. Only an open the person can see counts: an Apple
      // Health background wake is not one.
      let open = !!(opts && opts.open);
      try { if (document.visibilityState === 'hidden') open = false; } catch (_) {}
      if (open && now - _lastOpenCountedMs < 20 * 1000) open = false;
      if (!force && !open && now - _lastAppOpenReportMs < 5 * 60 * 1000) return;
      if (open) _lastOpenCountedMs = now;
      _lastAppOpenReportMs = now;
      // W839 (Train 3, G2 client) — the ping now CARRIES data: the running
      // build tag (powers the W835 Monday-push version gate — users who
      // report a current build stop getting the update nudge) and up to 10
      // queued funnel events (G4; app.js's window.__funnelEmit appends to
      // hb_funnel_queue). The server's events_accepted count is the clear
      // contract: only accepted events leave the queue, so a rate-limited
      // or failed call keeps them for the next ping. The queue is
      // append-at-tail, so slicing the accepted count off the FRONT can
      // never drop an event that arrived mid-flight.
      var payload = { build: (typeof window.__APP_BUILD_TAG === 'string' ? window.__APP_BUILD_TAG : null), open: open };
      // W1195 — this phone's 14-day flights a day (app.js), for the automatic duo hunts' boss pick
      try { var fa = typeof window.__flightsAvg14 === 'function' ? window.__flightsAvg14() : null; if (typeof fa === 'number' && isFinite(fa)) payload.flights_avg = fa; } catch (_) {}
      // W1281 — nights with sleep over the last 7 (app.js), so sleep co-op bosses go only to hunters who track sleep
      try { var sn = typeof window.__sleepNights7 === 'function' ? window.__sleepNights7() : null; if (typeof sn === 'number' && isFinite(sn)) payload.sleep_nights7 = sn; } catch (_) {}
      // W1615 — the language the app is shown in (lang/lang.js)
      try { if (window.AWLang && window.AWLang.lang) payload.lang = window.AWLang.lang; } catch (_) {}
      try {
        var q = JSON.parse(localStorage.getItem('hb_funnel_queue') || '[]');
        if (Array.isArray(q) && q.length) payload.events = q.slice(0, 10);
      } catch (_) {}
      fetch(BACKEND_URL + '/v1/users/me/app-open', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + u.jwt, 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true,
      }).then(function (r) { return (r && r.ok) ? r.json() : null; })
        .then(function (j) {
          try {
            var n = (j && typeof j.events_accepted === 'number') ? j.events_accepted : 0;
            if (n > 0) {
              var rest = [];
              try { rest = JSON.parse(localStorage.getItem('hb_funnel_queue') || '[]') || []; } catch (_) { rest = []; }
              if (Array.isArray(rest)) localStorage.setItem('hb_funnel_queue', JSON.stringify(rest.slice(n)));
            }
          } catch (_) {}
        })
        .catch(function () { /* fire-and-forget — a metrics ping must never surface to the user */ });
    } catch (_) { /* never let retention tracking break the app */ }
  }

  // ── W843 (Train 4, G1) — universal-link invite loop ──────────────────────
  // Three thin authed helpers over the W842 endpoints. All return {ok:...}
  // envelopes in the house style; guests/stubs are gated out by _stubGate.
  async function fetchInviteCode() {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    try {
      const res = await fetch(BACKEND_URL + '/v1/users/me/invite-code', {
        method: 'GET',
        headers: { 'Authorization': 'Bearer ' + u.jwt },
      });
      const data = await res.json().catch(function () { return null; });
      if (res.status === 200 && data && data.ok) return { ok: true, code: data.code, url: data.url };
      return { ok: false, code: (data && data.error) || 'ERROR' };
    } catch (_) { return { ok: false, code: 'NETWORK' }; }
  }
  async function redeemInvite(inviteCode) {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    try {
      const res = await fetch(BACKEND_URL + '/v1/invites/redeem', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + u.jwt, 'content-type': 'application/json' },
        body: JSON.stringify({ code: inviteCode }),
      });
      const data = await res.json().catch(function () { return null; });
      if (res.status === 200 && data && data.ok) {
        return { ok: true, inviter_alias: data.inviter_alias, reward_souls: data.reward_souls, friendship_created: data.friendship_created };
      }
      return { ok: false, code: (data && data.error) || 'ERROR' };
    } catch (_) { return { ok: false, code: 'NETWORK' }; }
  }
  async function claimInviteRewards() {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    try {
      const res = await fetch(BACKEND_URL + '/v1/users/me/invite-rewards/claim', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + u.jwt },
      });
      const data = await res.json().catch(function () { return null; });
      if (res.status === 200 && data && data.ok) {
        return { ok: true, claimed: data.claimed | 0, souls: data.souls | 0, recruits: Array.isArray(data.recruits) ? data.recruits : [] };
      }
      return { ok: false, code: (data && data.error) || 'ERROR' };
    } catch (_) { return { ok: false, code: 'NETWORK' }; }
  }

  // W870 — THE TOWER REMEMBERS: shared Ascent memory.
  async function submitTowerEvent(kind, floor) {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    try {
      const res = await fetch(BACKEND_URL + '/v1/tower/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + u.jwt },
        body: JSON.stringify({ kind: kind, floor: floor }),
      });
      const data = await res.json().catch(function () { return null; });
      return (res.status === 200 && data && data.ok) ? { ok: true } : { ok: false, code: (data && data.error) || 'ERROR' };
    } catch (_) { return { ok: false, code: 'NETWORK' }; }
  }
  async function fetchTowerFriends() {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    try {
      const res = await fetch(BACKEND_URL + '/v1/tower/friends', {
        method: 'GET',
        headers: { 'Authorization': 'Bearer ' + u.jwt },
      });
      const data = await res.json().catch(function () { return null; });
      if (res.status === 200 && data && data.ok) return { ok: true, banners: data.banners || [], echoes: data.echoes || [], my_defeat: data.my_defeat || null, souls: data.avenge_souls || 40 };
      return { ok: false, code: (data && data.error) || 'ERROR' };
    } catch (_) { return { ok: false, code: 'NETWORK' }; }
  }
  async function avengeTowerDefeat(eventId) {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    try {
      const res = await fetch(BACKEND_URL + '/v1/tower/avenge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + u.jwt },
        body: JSON.stringify({ event_id: eventId }),
      });
      const data = await res.json().catch(function () { return null; });
      if (res.status === 200 && data && data.ok) return { ok: true, souls: data.souls || 40 };
      return { ok: false, code: (data && data.error) || 'ERROR' };
    } catch (_) { return { ok: false, code: 'NETWORK' }; }
  }

  // W871 — THE WORLDGATE: the whole server as one raid party.
  async function fetchWorldgate() {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    try {
      const res = await fetch(BACKEND_URL + '/v1/worldgate', {
        method: 'GET',
        headers: { 'Authorization': 'Bearer ' + u.jwt },
      });
      const data = await res.json().catch(function () { return null; });
      if (res.status === 200 && data && data.ok) return data;
      return { ok: false, code: (data && data.error) || 'ERROR' };
    } catch (_) { return { ok: false, code: 'NETWORK' }; }
  }
  async function claimWorldgate() {
    const u = readUser();
    const gate = _stubGate(u);
    if (gate) return gate;
    try {
      const res = await fetch(BACKEND_URL + '/v1/worldgate/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + u.jwt },
        body: '{}',
      });
      const data = await res.json().catch(function () { return null; });
      // W1283 — the bounty, the MVP bonus and its place, and the bounty's relic rolls ride along (the MVP card reads them)
      if (res.status === 200 && data && data.ok) {
        return { ok: true, first: !!data.first, souls: data.souls || 0, bounty: data.bounty || 0, mvp_bonus: data.mvp_bonus || 0,
          mvp_place: data.mvp_place || 0, drops: Array.isArray(data.drops) ? data.drops : [] };
      }
      return { ok: false, code: (data && data.error) || 'ERROR' };
    } catch (_) { return { ok: false, code: 'NETWORK' }; }
  }
  // W916 — the rally horn: once a day, every accepted friend is pushed about the gate.
  function rallyWorldgate() { return _authedFetch('POST', '/v1/worldgate/rally'); }
  // W1283 — the phone's flights and minutes asleep for each day of the week's three-bar gate.
  function postWorldgateEffort(body) { return _authedFetch('POST', '/v1/worldgate/effort', body); }

  window.Auth = {
    getCurrentUser,
    reportAppOpen,
    // W843 — universal-link invite loop
    fetchInviteCode,
    redeemInvite,
    claimInviteRewards,
    // W870 — the Tower Remembers
    submitTowerEvent,
    fetchTowerFriends,
    avengeTowerDefeat,
    // W871 — the Worldgate
    fetchWorldgate,
    claimWorldgate,
    rallyWorldgate,   // W916
    postWorldgateEffort,   // W1283
    getJwt,
    refreshSession,   // W815 — silent session renewal (also auto-fires at boot/foreground)
    revokeSession,    // W1077 — server-side sign-out (bumps the account's token version)
    clearUser,
    validateAlias,
    signInWithApple,
    completeSignIn,
    getPendingApplePayload,
    // v3 Phase 1z.245 — deferred alias claim
    isApplePending,
    getPendingGivenName,
    deleteAccount,
    submitLeaderboardSnapshot,
    fetchLeaderboardTop,
    fetchRankBand,
    fetchFriendsLeaderboard,
    fetchLastWeekSteps,
    // W657 — Week Recap ceremony (payload + server-side seen flag)
    fetchWeekRecap,
    markWeekRecapSeen,
    // W723 — members-only Weekly Insights percentile
    fetchInsightsWeekly,
    // W658 — archive week-flipper (one finished week's FINAL board)
    fetchLeaderboardArchive,
    // Weekly Steps Hall of Fame (v3 Phase 1z.36)
    fetchLeaderboardHallOfFame,
    // 100K Step Club roster (v3 Phase 1z.52)
    fetchStep100kClub,
    // W1632 — the 8K Streak board
    submitStreak8k,
    fetchStreak8k,
    // 100K Step Club + future accolades (v3 Phase 1z.27)
    fetchAccolades,
    // W297 — skins IAP (RevenueCat) + entitlements
    iapAvailable,
    getBackendUserId,
    // PvP (W404) — realtime duel transport needs the API origin for its own
    // fetch() + WebSocket calls (app.js owns no networking otherwise).
    getBackendBase,
    configurePurchases,
    purchaseSkin,
    getProductPrices,   // W625 — localized shop prices
    restorePurchases,
    fetchEntitlements,
    reconcileEntitlements,   // W637 — self-healing grant (recovers lost webhook / restored purchase)
    earnSkins,               // W1098 — earned top-tier skins
    holidayClaim,            // the Holiday Gate (Christmas 2026)
    holidayMe,
    // W651/W655 — Awakened Premium (auto-renewable membership; the only paid tier)
    purchasePremium,
    getPremiumPrices,
    isMember,
    memberLive, isPaid, paidKnown, _memberAnswer,   // W1694
    paidForLife, sellsLifetime,   // W1705
    memberPlan, stillRenewing,   // W1706
    founderSeq,   // W698 — own earned Founder # (0 = none); the earned-Founder claim reads this
    PREMIUM_PRODUCTS,
    // Cloud Sync v1 (v3 Phase 1w)
    fetchCloudState,
    uploadCloudState,
    // Friend rank badges (v3 Phase 1z.191) — public profile summary
    // submit. PUT /v1/users/me/public-profile-summary.
    submitPublicProfileSummary,
    // Public friend activity events MVP-B (v3 Phase 1z.204) —
    // batch submit + friend-scoped feed read.
    submitPublicAchievementEvents,
    fetchFriendsActivity,
    fetchEveryonesActivity,
    // The Hall of the Awakened (W270) — finish submit + roll read.
    submitHallFinish,
    fetchHall,
    // Profile card (W-next) — public profile by alias.
    fetchPublicProfile,
    // Friends (v3 Phase 1x)
    fetchFriends,
    sendFriendRequest,
    acceptFriendRequest,
    declineFriendRequest,
    removeFriend,
    // W907 — Community board
    boardTopics, boardTopic, boardPostTopic, boardReply, boardReport,
    boardBlock, boardUnblock, boardBlocks, boardConsent,
    boardModDeleteTopic, boardModDeleteReply, boardModHideTopic, boardModMute, boardModUnmute,
    boardReports, boardResolveReports, boardModerators, boardGrantModerator, giftFounder,
    boardVote, boardModPinTopic, feedLike,   // W913
    boardModLockTopic, boardModResolveTopic, boardModPurge,        // W914
    communityUnseen,                         // W921
    boardReplyVote, boardReplyEdit, boardFollow,   // W929
    boardTopicEdit,   // W1001
    // Push notifications (W603/W604) — device-token register/unregister.
    registerPushToken,
    unregisterPushToken,
    // v3 Phase 1z.279 — legacy outbox drain target (sole surviving
    // duel-named helper; the 9 other duel API wrappers were removed
    // along with the Duels subsystem).
    submitVerifiedEvents,
    // Co-op Dungeon Bosses v1 (W370)
    coopBossList,
    coopBossKills,   // W1517
    coopRaidsLive,   // W1255
    coopBossGet,
    coopBossCreate,
    coopBossJoin,
    coopBossDecline,
    coopBossCancel,
    coopBossEmote,   // W747
    coopBossResolve,
    coopBossClaim,
    coopBossStart,
    coopBossFillTick,
    coopPacts,
    coopAutoOptOut,   // W1094
    coopAutoOptIn,    // W1094
    coopAutoPrefs,      // W1269
    coopAutoPrefsSave,  // W1269
    raidQueueJoin,
    raidQueueLeave,
    raidQueueStatus,
    devSignInIfLocalhost,
    isLocalhostDev,
    isGuest,
    isNative,
    BACKEND_URL,
    // v2.1 Phase D — JSON export / import
    exportToFile,
    parseBackupFile,
    applyBackup,
  };
})();
