/**
 * POST /v1/users/me/app-open — record that the caller opened the app today.
 *
 * Per-user retention tracking (owner-requested; see migration 0027_app_opens).
 * Append-light: a single UPSERT of one row per (user, UTC day), so repeated
 * foregrounds the same day touch the same row. Fire-and-forget on the client —
 * NO reads on the hot path, returns 200 immediately, idempotent.
 *
 * W834 (Train 3, G2) — the request body is now READ (it was ignored):
 *   { build?: string, events?: [{ e: string, d?: string }] }
 *   - build → app_opens.build (the day-row keeps the latest non-null value).
 *     Latest-row build per user powers the R1b Monday-push version gate.
 *   - events → funnel_events (≤10 per call, name/detail clamped, 90-day
 *     inline self-prune). The response carries events_accepted so the client
 *     only clears its local queue for events that actually landed — a
 *     rate-limited call reports 0 and the client retries on the next ping.
 * A missing/malformed body stays a plain lifecycle ping (never an error).
 *
 * W1123 — an `arise_extracted` event naming a solo boss also writes that hunter's shadow_drop to
 * Hunter Activity. Builds before 3.0.20 dropped shadow_drop in the client queue (W1117), so no
 * shadow had ever reached the feed; this signal comes from every build. Same pinned row as the
 * client's own POST, so whichever lands second is a no-op on UNIQUE(user_id, client_event_id).
 *
 * W1127 — `open` (boolean, 3.0.22+) feeds app_open_counts, one counter per hunter per Pacific
 * day: true adds 1, false adds 0, absent (older builds) adds 1. See migration 0071.
 *
 * W1195 — `flights_avg` (number, 3.0.24-w1195+): the phone's mean flights a day over its last 14
 * complete days. Kept on the day row (latest non-null wins) for the automatic duo hunts' boss
 * pick (coop-auto.ts); never shown or sent back. Anything that is not a number from 0 to 200 is
 * dropped. See migration 0075.
 *
 * W1281 — `sleep_nights7` (integer 0-7, 3.0.29-w1281+): how many of the last 7 nights Apple Health has sleep for, kept
 * on the day row like flights_avg (latest non-null wins), so a sleep co-op boss is only made for two hunters who both track
 * sleep. Anything else is dropped. See migration 0081.
 *
 * W1615 — `lang` (en / es / fr / de / ja): the language the app is shown in, kept on the day row like the build. Anything else
 * is dropped. See migration 0091 (it holds the query that counts accounts by language).
 *
 * Auth: required. user_id is ALWAYS the verified session `sub`; clients cannot
 * specify or override it (date_utc is derived server-side from the Worker clock,
 * not from the request body, so the table can't be back/forward-dated by a client).
 */
import type { Env } from '../env';
import type { SessionPayload } from '../session-jwt';
import { jsonOk } from '../lib/responses';
import { SHADOW_BOSS_NAMES } from './public-achievement-events';
import { ptDayKey } from '../lib/pact-streak';
import { postOfficialFame } from '../lib/fame-posts';

const EVENTS_MAX_PER_CALL = 10;
const EVENT_NAME_RE = /^[a-z0-9_.-]{1,40}$/i;
const FUNNEL_RETENTION_MS = 90 * 24 * 60 * 60 * 1000; // 90 days
// W1040 SECURITY — one account could add 60 rows a minute for ever (no per-user ceiling, no
// dedupe). The real client emits a few events a day; 300 is far above any honest hunter.
const FUNNEL_MAX_PER_USER_PER_DAY = 300;
// W1040 — the prune ran on EVERY event-carrying ping, and until migration 0067 adds the
// created_at index it is a full table scan. One ping in twenty is plenty for a 90-day window.
const FUNNEL_PRUNE_ONE_IN = 20;
/** Test seam for the sampled prune. */
export const _sample = { roll: (): number => Math.random() };

/** W1195 — a flights-a-day average from the phone: 0–200, one decimal; anything else is null. */
export function readFlightsAvg(v: unknown): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 200) return null;
  return Math.round(v * 10) / 10;
}

function clamp(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  if (t.length === 0) return null;
  return t.length > max ? t.slice(0, max) : t;
}

export async function handleAppOpenPost(
  request: Request,
  env: Env,
  session: SessionPayload,
): Promise<Response> {
  // Cheap throttle. The day's row already exists after the first call, so
  // dropping bursts is correct — and we return 200 either way (this is a
  // fire-and-forget lifecycle ping; we never want a metrics write to surface
  // an error to the app). Throttled calls accept no events (events_accepted: 0
  // tells the client to hold them for the next ping).
  const rl = await env.RL_APP_OPEN.limit({ key: session.userId });
  if (!rl.success) {
    return jsonOk({ ok: true, deduped: true, events_accepted: 0 });
  }

  // Tolerant body parse — the pre-W834 client sends no body at all.
  let body: Record<string, unknown> | null = null;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    body = null;
  }
  const build = clamp(body?.build, 40);
  const flightsAvg = readFlightsAvg(body?.flights_avg);
  const sleepNights = readSleepNights(body?.sleep_nights7);   // W1281
  const lang = readLang(body?.lang);   // W1615

  const nowMs = Date.now();
  const nowSec = Math.floor(nowMs / 1000);
  const dateUtc = new Date(nowSec * 1000).toISOString().slice(0, 10); // 'YYYY-MM-DD' (UTC)

  await env.DB.prepare(
    `INSERT INTO app_opens (user_id, opened_at, date_utc, build, flights_avg, sleep_nights, lang)
       VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, date_utc) DO UPDATE SET
       opened_at    = excluded.opened_at,
       build        = COALESCE(excluded.build, app_opens.build),
       flights_avg  = COALESCE(excluded.flights_avg, app_opens.flights_avg),
       sleep_nights = COALESCE(excluded.sleep_nights, app_opens.sleep_nights),
       lang         = COALESCE(excluded.lang, app_opens.lang)`,
  )
    .bind(session.userId, nowSec, dateUtc, build, flightsAvg, sleepNights, lang)
    .run();

  // ── W1127 — count every open (migration 0071) ──
  // 3.0.22+ says whether this ping is an open (a launch or a return, screen visible). Older
  // builds don't say, and each of their pings (≤1 per 5 min, on launch and return) is one.
  const opened = body && typeof body.open === 'boolean' ? (body.open ? 1 : 0) : 1;
  const dayPt = ptDayKey(nowMs);
  if (opened > 0 && dayPt) {
    try {
      // W1250 — last_open_at: when this hunter last REALLY opened the app (a background wake never reaches here),
      // read by the raid stand-in rule (migration 0078).
      await env.DB.prepare(
        `INSERT INTO app_open_counts (user_id, day_pt, opens, last_open_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(user_id, day_pt) DO UPDATE SET opens = app_open_counts.opens + excluded.opens,
           last_open_at = excluded.last_open_at`,
      ).bind(session.userId, dayPt, opened, nowMs).run();
    } catch { /* a counter must never fail the ping */ }
    // W1199 — a second day in the app can make the week official: announce what it earned
    await postOfficialFame(env, session.userId, nowMs);
  }

  // ── W834 — funnel events (optional, batched) ──
  let accepted = 0;
  const rawEvents = body && Array.isArray(body.events) ? body.events : [];
  if (rawEvents.length > 0) {
    // W1040 — how much of today's per-user allowance is left (uses idx_funnel_events_user_time).
    let room = FUNNEL_MAX_PER_USER_PER_DAY;
    try {
      const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM funnel_events WHERE user_id = ? AND created_at >= ?')
        .bind(session.userId, nowMs - 86_400_000).first<{ n: number }>();
      room -= Number(c?.n ?? 0);
    } catch { /* the count is a guard, never a reason to fail a ping */ }
    const stmts = [];
    let offered = 0;
    let stored = 0;
    for (const raw of rawEvents.slice(0, EVENTS_MAX_PER_CALL)) {
      const r = raw as Record<string, unknown> | null;
      const name = clamp(r?.e, 40);
      if (!name || !EVENT_NAME_RE.test(name)) continue; // skip junk, accept the rest
      const detail = clamp(r?.d, 200);
      offered += 1;
      if (stored >= room) continue;   // over the daily allowance: acknowledged, not stored
      stored += 1;
      stmts.push(
        env.DB.prepare(
          'INSERT INTO funnel_events (user_id, created_at, event, detail, build) VALUES (?, ?, ?, ?, ?)',
        ).bind(session.userId, nowMs, name, detail, build),
      );
      // W1123 — the shadow's announcement; only a listed boss id, so no client text reaches the feed.
      if (name === 'arise_extracted' && detail && Object.prototype.hasOwnProperty.call(SHADOW_BOSS_NAMES, detail)) {
        stmts.push(
          env.DB.prepare(
            `INSERT INTO public_achievement_events (
                id, user_id, event_type, event_key, event_label,
                event_value, rarity,
                client_event_id, client_created_at, server_created_at,
                metadata_json
              ) VALUES (?, ?, 'shadow_drop', ?, ?, NULL, NULL, ?, ?, ?, NULL)
              ON CONFLICT(user_id, client_event_id) DO NOTHING`,
          ).bind(
            crypto.randomUUID(), session.userId, detail, 'claimed the Shadow of ' + SHADOW_BOSS_NAMES[detail],
            'shadow:' + detail, new Date(nowMs).toISOString(), nowMs,
          ),
        );
      }
    }
    // Self-bounding retention, same posture as client_errors: inline so the table can
    // never outgrow the window even if crons stall — now on a sample of pings.
    // W1133 — except the onboarding's "How did you find the Gate?" answers (ob_source, one row per
    // new hunter): the owner wants them kept as long-term data (2026-11-06: "keep track of this").
    if (stmts.length > 0 && _sample.roll() * FUNNEL_PRUNE_ONE_IN < 1) {
      stmts.push(
        env.DB.prepare("DELETE FROM funnel_events WHERE created_at < ? AND event <> 'ob_source'").bind(
          nowMs - FUNNEL_RETENTION_MS,
        ),
      );
    }
    if (stmts.length > 0) await env.DB.batch(stmts);
    // Every well-formed event is reported accepted, stored or not, so the client clears
    // its queue instead of re-sending what the allowance will only drop again.
    accepted = offered;
  }

  return jsonOk({ ok: true, date_utc: dateUtc, events_accepted: accepted });
}

/** W1615 — a language the app speaks (LANGS in lang/lang.js; a new one there needs adding here), or null. */
const APP_LANGS = new Set(['en', 'es', 'fr', 'de', 'ja', 'ko', 'pt', 'tl', 'it']);
export function readLang(v: unknown): string | null {
  return typeof v === 'string' && APP_LANGS.has(v) ? v : null;
}

/** W1281 — the phone's nights with sleep over the last 7 (an integer 0-7), or null. */
export function readSleepNights(v: unknown): number | null {
  const n = typeof v === 'number' ? v : NaN;
  return Number.isInteger(n) && n >= 0 && n <= 7 ? n : null;
}
