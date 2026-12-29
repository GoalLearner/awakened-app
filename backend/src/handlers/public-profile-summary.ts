/**
 * Public profile summary handler (v3 Phase 1z.190 + 1z.195).
 *
 *   PUT /v1/users/me/public-profile-summary
 *
 * Authenticated. Upserts the caller's row in `public_profile_summary`
 * with a preformatted public rank summary AND optional public
 * achievement summary fields (Global Friend Achievements MVP-A).
 * The backend NEVER recomputes rank or achievements from XP,
 * HealthKit, or the opaque `user_state_snapshots.state_json` blob —
 * derivation lives exclusively in the client (rank via
 * `getRankDivisionInfo`, achievement aggregates via locally-
 * computed counts of inventory + bosses + streak bands).
 *
 * Rank validation (1z.190):
 *   - rankTier ∈ {E, D, C, B, A, S, S+}
 *   - rankDivision ∈ {I, II, III, null}
 *   - if rankTier === 'S+'  then rankDivision === null
 *   - if rankTier !== 'S+'  then rankDivision ∈ {I, II, III}
 *   - rankLabel matches `<tier>` (S+) or `<tier> <division>`
 *   - rankSortValue is a finite integer in [0, 6_999_999_999]
 *   - rankPoints is a finite integer in [0, 999_999_999]
 *   - clientUpdatedAt parses as a finite Date
 *
 * Achievements validation (1z.195) — optional `achievements`
 * object on the body. When present:
 *   - bossesSlainTotal     : optional integer in [0, 999_999]
 *   - ultraRareDropsTotal  : optional integer in [0, 9_999]
 *   - verifiedStreakLabel  : optional string matching
 *       /^\d{1,4}-day (MR|LI|stat|habit) streak$/
 * Streak label uses the streak TYPE + LENGTH only — NEVER the
 * user's private habit name. Cumulative counts are aggregates;
 * we never receive per-event timestamps or item identities.
 *
 * Read path: handlers/friends.ts' serializeFriendRow LEFT JOINs
 * this table and merges optional rank + achievement fields onto
 * the friend row. `rank_points` and `metadata_json` are
 * intentionally withheld from the friends payload (privacy:
 * hides exact XP magnitude; metadata stays an opaque future
 * seam). Achievement fields leak out as cumulative counts only.
 *
 * Write semantics for achievements:
 *   - If the body omits `achievements` entirely, achievement
 *     columns and `achievements_updated_at` are preserved
 *     verbatim. The rank-only daily heartbeat is a true no-op
 *     for the achievement surface.
 *   - If the body contains `achievements: {}` (an empty object,
 *     or one with all-undefined fields), nothing changes — same
 *     preservation rule.
 *   - If the body contains at least one defined achievement
 *     field, ONLY those provided fields update; omitted ones
 *     are preserved via COALESCE. `achievements_updated_at` is
 *     set to Date.now().
 */
import type { Env } from '../env';
import type { SessionPayload } from '../session-jwt';
import { jsonOk, jsonError } from '../lib/responses';
import { maybeGrantFounderMark } from '../lib/founder-mark';
import { readEntitlements } from './iap-entitlements';
import { skinNeedsEntitlement } from '../lib/skin-products';
import { WEAPON_MOVES, MAX_STAT } from '../pvp/combat-core.js';   // W1075 — the weapon allowlist
import { sanitizeArmyAndUlt } from '../pvp/match-room';   // W1233
import { resolveOathsOnFirstKill } from './oaths';   // W867 — Oathbound fulfillment

// W706 — the member card-background catalog (ids only; art + achievement mapping
// live client-side). Server-side this is a WHITELIST so an unknown/retired id can
// never propagate cross-user, and equipping ANY of them requires membership
// (validated at write time in the PUT handler). Keep in sync with the client's
// CARD_BG_CATALOG.
const CARD_BG_IDS = [
  'bg-100k', 'bg-floor100', 'bg-srank', 'bg-splus', 'bg-boss500',
  'bg-arena', 'bg-mega', 'bg-streak365', 'bg-god', 'bg-founder',
  // W714 — six rank-Gate borders + three completion trophies (all-megas, full
  // Collection Log, 30-day walk-or-sleep streak). Unlock logic is client-side; the
  // server only allow-lists the ids + enforces membership on equip.
  'bg-egate', 'bg-dgate', 'bg-cgate', 'bg-bgate', 'bg-agate', 'bg-sgate',
  'bg-allmega', 'bg-collog', 'bg-streak30',
  // W1435 — The Gatewarden's card background (Co-op Gate 1 drop, 1 in 50)
  'bg-gatewarden',
  // The Holiday Gate (Christmas 2026): Silent Night, one of its four drops
  'bg-yuletide',
  // W1565 — floors 101-105, the boss drops, and the earned five
  'bg-floor101', 'bg-floor102', 'bg-floor103', 'bg-floor104', 'bg-floor105',
  'bg-cherry', 'bg-bloodmoon', 'bg-sunken', 'bg-army', 'bg-palace', 'bg-dragon', 'bg-frostgate',
] as const;

// W1146 — the Wardrobe's card look (the W1143 client catalogs): the medallion frame, the ink the
// name is written in, the aura around the medallion. Phone-claimed like the earned looks the phone
// claims; the server allow-lists the ids so an unknown one never propagates. null = the default.
const CARD_FRAME_IDS = ['gilded', 'rankforged', 'obsidian', 'runebound', 'eclipse'] as const;
const CARD_INK_IDS = ['ivory', 'gold', 'violet', 'teal', 'ember', 'rose', 'frost', 'dawn', 'void', 'stardust', 'yuletide'] as const;   // yuletide — the Holiday Gate's flashing ink
const CARD_AURA_IDS = ['none', 'motes', 'embers', 'storm', 'void', 'stardust'] as const;
// W1348 — the title's colour adds Flames (the reward for beating floor 102, the King Black Dragon): a title-only effect,
// not one of the name's inks.
const CARD_TITLE_INK_IDS = [...CARD_INK_IDS, 'flames'] as const;
// W1155 — the card's pins (up to two): the id names the badge, v the number it shows.
const CARD_PIN_IDS = ['steps1m', 'club100k', 'club200k', 'club300k', 'prestige', 'shadows', 'wgmvp', 'bestday', 'mythics', 'godslayer', 'weekly1', 'anomalies', 'everest', 'day20k'] as const;   // W1444 — the 20K Day pin (owner 2026-12-03);  W1312 — the Mythics pin (v = which weapons, one bit each); W1313 — God Slayer, Weekly Champion, Anomaly Hunter, Everest   // W1286 — the 200K and 300K week pins, their own pins in the Wardrobe (owner 2026-11-22)
// W1157 — bosses and summit dropped (the card's stats say them already), wgmvp added, before any client shipped; W1158 — the 100K Step Club seal and the Prestige pill became pins
const CARD_PINS_MAX = 2;

const ALLOWED_TIERS = ['E', 'D', 'C', 'B', 'A', 'S', 'S+'] as const;
const ALLOWED_DIVISIONS = ['I', 'II', 'III'] as const;

const RANK_LABEL_RE = /^(E|D|C|B|A|S|S\+)(?: (I|II|III))?$/;

// rank_sort_value ceiling matches the 1z.189 formula's maximum:
// tierWeight=6 (S+) * 1_000_000_000 + divWeight=3 * 1_000_000
// + points=999_999  →  6_003_999_999. We accept a slightly wider
// ceiling so an honest client can submit any monotonic encoding
// without us having to hardcode the exact formula on the server.
const SORT_VALUE_MAX = 6_999_999_999;
const RANK_POINTS_MAX = 999_999_999;
// W453 — Prestige star count (S+ endgame). Display-only, client-authoritative,
// stored verbatim like rank_points. The ceiling is pure anti-garbage: 100k
// stars would be ~1.2 billion XP, far above any real player.
const PRESTIGE_MAX = 100_000;

// v3 Phase 1z.195 — public achievement summary caps. Tight enough
// to defend against accidental client-side overflow without being
// so tight that a legitimate hardcore user hits the wall.
const BOSSES_SLAIN_MAX     = 999_999;
const ULTRA_RARE_DROPS_MAX = 9_999;
const POWER_MAX            = 1_000_000;   // display power cap (anti-garbage; well above any real build)
const AVG_STEPS_MAX        = 1_000_000;   // W304 — lifetime avg steps/day cap (anti-garbage)
const NET_WORTH_MAX        = 10_000_000_000;   // W1458 — the account's souls value (anti-garbage; far above any real account)
const COMBATANT_STAT_MAX   = MAX_STAT;    // W440 — per-stat cap · W1553 — the duel's own, so the two can't drift (it was 200)
const COMBATANT_KEYS       = ['STR', 'VIT', 'INT', 'FOCUS', 'WILL', 'WLT'] as const;
// Streak label allowlist: "<digits>-day <type> streak". Types are
// the four streak kinds the client tracks (Morning Routine, Locked-
// In, top stat, top habit). The user's private habit name is NEVER
// part of this label.
const STREAK_LABEL_RE = /^\d{1,4}-day (MR|LI|stat|habit) streak$/;

// W257 — equipped Arena title whitelist. The 14 fixed cosmetic title IDs the
// Ascent tower can award (10 boss titles + 4 rating milestones). Mirrors
// ARENA_TITLES in app.js — IDs only; display names resolve client-side.
// The server cannot verify a title is genuinely unlocked (the Arena is a
// client-side minigame); accepted cosmetic-only risk. This field can never
// grant power, currency, or progression.
const ARENA_TITLE_IDS = [
  // W266 — rating-milestone ladder (current clients)
  'rt_contender', 'rt_brawler', 'rt_duelist', 'rt_blade', 'rt_reaver',
  'rt_elite', 'rt_warbringer', 'rt_sovereign', 'rt_apex', 'rt_monarch',
  'rt_grandmaster',
  // W269 — the summit trophy "The Second Awakened" (clear all 100 floors; off
  // the rating ladder). Display name resolves client-side, same as the rest.
  'summit_second_awakened',
  // W1344 — "The King": beat the two claimants on floor 101 (past the summit)
  'beyond_the_king',
  // W1348 — "Dragon Slayer": beat the King Black Dragon on floor 102
  'beyond_dragon_slayer',
  // W1429 — "The Forbidden One": beat the Eternal Juggernaut on floor 103
  'beyond_forbidden_one',
  // W1552 — "Queen": floor 103's other half (The King or Queen; the hunter wears one)
  'beyond_queen',
  // W1532 — "HIM." / "HER.": beat the Alchemist on floor 104 (a pair; the hunter wears one)
  'beyond_him', 'beyond_her',
  // W1545 — beat the Architect on floor 105, the top of the tower (the name is a placeholder; the id stays)
  'beyond_architect',
  // W1435 — "GOAT" (W1440; was "The Blood-Red"): 50 kills of The Gatewarden (Co-op Gate 1)
  'gate_blood_red',
  // legacy W257-era ids — accepted from pre-W266 clients still in the wild;
  // the client remaps them forward on its next launch
  'asc_brawler', 'asc_wallbreaker', 'asc_ironbreaker', 'asc_edgewalker',
  'asc_duelist', 'asc_unbroken', 'asc_tyrantsbane', 'asc_siegebreaker',
  'asc_shadowcaller', 'asc_sovereign',
  'asc_rank_contender', 'asc_rank_duelist', 'asc_rank_elite', 'asc_rank_apex',
] as const;

interface PutBody {
  rankTier?: unknown;
  rankDivision?: unknown;
  rankLabel?: unknown;
  rankSortValue?: unknown;
  rankPoints?: unknown;
  prestige?: unknown;   // W453 — Prestige star count (S+ only)
  clientUpdatedAt?: unknown;
  achievements?: unknown;
  arenaTitle?: unknown;
  avatarId?: unknown;
  cardBg?: unknown;   // W706 — member card background id (null clears)
  cardFrame?: unknown;   // W1146 — card look ids (null = default; omitted = preserve)
  cardInk?: unknown;
  cardAura?: unknown;
  cardQuote?: unknown;      // W1362 — the id of one of the app's own quotes ('q12'); null = none. Never words.
  netWorth?: unknown;       // W1458 — the account's souls value, shown on the card as NET WORTH (omitted = preserve)
  cardTitleInk?: unknown;   // W1315 — the Ascent title's colour: one of the name's inks (null = the title's own tier colour)
  cardPins?: unknown;    // W1155 — up to two {id, v} pins (null = none; omitted = preserve)
  power?: unknown;
  avgStepsPerDay?: unknown;
  combatant?: unknown;   // W440 — loadout snapshot for "Duel a Friend's Echo" (6 stats + weapon)
}

// Per-field "was this key present in the achievements object?"
// distinguishes "omitted → preserve existing column" from
// "explicit value supplied → overwrite". Crucial for the null
// case: a null verifiedStreakLabel from the client is a deliberate
// "clear my streak" signal, while omitting the key entirely
// preserves whatever's already in D1.
interface AchField<T> { set: boolean; value: T | null }
interface ValidatedAchievements {
  bossesSlainTotal:     AchField<number>;
  ultraRareDropsTotal:  AchField<number>;
  verifiedStreakLabel:  AchField<string>;
  hasAny:               boolean;
}

interface Validated {
  rankTier: string;
  rankDivision: string | null;
  rankLabel: string;
  rankSortValue: number;
  rankPoints: number;
  prestige: number;   // W453 — coerced to 0 for non-S+ tiers
  clientUpdatedAt: string;
  achievements: ValidatedAchievements;
  // W257 — equipped Arena title. Same set/clear/preserve semantics as
  // verifiedStreakLabel: omitted key → preserve existing column; null →
  // deliberate "unequipped" clear; string → must be a whitelisted ID.
  arenaTitle: AchField<string>;
  cardBg: AchField<string>;   // W706 — member card background (write-gated on membership)
  cardFrame: AchField<string>;   // W1146 — card look, same set/clear/preserve semantics
  cardInk: AchField<string>;
  cardAura: AchField<string>;
  cardTitleInk: AchField<string>;   // W1315
  cardQuote: AchField<string>;   // W1362
  netWorth: AchField<number>;    // W1458
  cardPins: AchField<string>;    // W1155 — JSON array of {id, v}, at most two
  // Profile card (W-next) — same set/clear/preserve semantics.
  avatarId: AchField<string>;
  power: AchField<number>;
  avgStepsPerDay: AchField<number>;
  // W440 — combatant loadout snapshot (stored as a validated JSON string in combatant_json).
  combatant: AchField<string>;
}

function isAllowedTier(v: unknown): v is (typeof ALLOWED_TIERS)[number] {
  return typeof v === 'string' && (ALLOWED_TIERS as readonly string[]).includes(v);
}

function isAllowedDivision(v: unknown): v is (typeof ALLOWED_DIVISIONS)[number] {
  return typeof v === 'string' && (ALLOWED_DIVISIONS as readonly string[]).includes(v);
}

function isSafeInt(v: unknown, min: number, max: number): v is number {
  return (
    typeof v === 'number' &&
    Number.isFinite(v) &&
    Number.isInteger(v) &&
    v >= min &&
    v <= max
  );
}

// v3 Phase 1z.195 — validate the optional achievements object.
// Returns:
//   { ok: true, value }     — all present fields are valid;
//                             value.hasAny=false means the object
//                             was present but every field was
//                             undefined (no-op for the upsert).
//   { ok: false, code, ... }— at least one defined field failed
//                             validation. We surface a 400 so the
//                             client can fix the payload.
//
// Per spec: a missing `achievements` key entirely means "preserve
// every achievement column verbatim, do NOT churn
// achievements_updated_at". The caller decides what to do with
// `hasAny=false` (treat it the same as a fully-missing object).
function validateAchievements(raw: unknown):
  | { ok: true; value: ValidatedAchievements }
  | { ok: false; code: string; detail: string } {
  const blank: ValidatedAchievements = {
    bossesSlainTotal:    { set: false, value: null },
    ultraRareDropsTotal: { set: false, value: null },
    verifiedStreakLabel: { set: false, value: null },
    hasAny:              false,
  };
  if (raw === undefined) return { ok: true, value: blank };
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      ok: false,
      code: 'INVALID_ACHIEVEMENTS',
      detail: 'achievements must be an object when present.',
    };
  }
  const obj = raw as Record<string, unknown>;
  const out: ValidatedAchievements = {
    bossesSlainTotal:    { set: false, value: null },
    ultraRareDropsTotal: { set: false, value: null },
    verifiedStreakLabel: { set: false, value: null },
    hasAny:              false,
  };

  if ('bossesSlainTotal' in obj) {
    if (!isSafeInt(obj.bossesSlainTotal, 0, BOSSES_SLAIN_MAX)) {
      return {
        ok: false,
        code: 'INVALID_BOSSES_SLAIN_TOTAL',
        detail: `bossesSlainTotal must be an integer in [0, ${BOSSES_SLAIN_MAX}].`,
      };
    }
    out.bossesSlainTotal = { set: true, value: obj.bossesSlainTotal };
    out.hasAny = true;
  }

  if ('ultraRareDropsTotal' in obj) {
    if (!isSafeInt(obj.ultraRareDropsTotal, 0, ULTRA_RARE_DROPS_MAX)) {
      return {
        ok: false,
        code: 'INVALID_ULTRA_RARE_DROPS_TOTAL',
        detail: `ultraRareDropsTotal must be an integer in [0, ${ULTRA_RARE_DROPS_MAX}].`,
      };
    }
    out.ultraRareDropsTotal = { set: true, value: obj.ultraRareDropsTotal };
    out.hasAny = true;
  }

  if ('verifiedStreakLabel' in obj) {
    // Null is a deliberate "clear my streak label" signal.
    if (obj.verifiedStreakLabel === null) {
      out.verifiedStreakLabel = { set: true, value: null };
      out.hasAny = true;
    } else if (typeof obj.verifiedStreakLabel === 'string'
            && STREAK_LABEL_RE.test(obj.verifiedStreakLabel)) {
      out.verifiedStreakLabel = { set: true, value: obj.verifiedStreakLabel };
      out.hasAny = true;
    } else {
      return {
        ok: false,
        code: 'INVALID_VERIFIED_STREAK_LABEL',
        detail: 'verifiedStreakLabel must match "<digits>-day (MR|LI|stat|habit) streak" or be null.',
      };
    }
  }

  return { ok: true, value: out };
}

function validate(body: PutBody):
  | { ok: true; value: Validated }
  | { ok: false; code: string; detail: string } {
  if (!isAllowedTier(body.rankTier)) {
    return {
      ok: false,
      code: 'INVALID_TIER',
      detail: 'rankTier must be one of E, D, C, B, A, S, S+.',
    };
  }
  const rankTier = body.rankTier;

  let rankDivision: string | null;
  if (rankTier === 'S+') {
    if (body.rankDivision !== null && body.rankDivision !== undefined) {
      return {
        ok: false,
        code: 'INVALID_DIVISION',
        detail: 'rankDivision must be null when rankTier is S+.',
      };
    }
    rankDivision = null;
  } else {
    if (!isAllowedDivision(body.rankDivision)) {
      return {
        ok: false,
        code: 'INVALID_DIVISION',
        detail: 'rankDivision must be one of I, II, III for non-S+ tiers.',
      };
    }
    rankDivision = body.rankDivision;
  }

  if (typeof body.rankLabel !== 'string') {
    return { ok: false, code: 'INVALID_LABEL', detail: 'rankLabel must be a string.' };
  }
  const labelMatch = body.rankLabel.match(RANK_LABEL_RE);
  if (!labelMatch) {
    return {
      ok: false,
      code: 'INVALID_LABEL',
      detail: 'rankLabel must match "<tier>" (S+) or "<tier> <division>" (e.g. "D II").',
    };
  }
  // Cross-check label vs tier/division. Defends against a client
  // that submits mismatched fields (tier=D, division=II, label="C I").
  const labelTier = labelMatch[1];
  const labelDiv = labelMatch[2] ?? null;
  if (labelTier !== rankTier || labelDiv !== rankDivision) {
    return {
      ok: false,
      code: 'INVALID_LABEL',
      detail: 'rankLabel must agree with rankTier and rankDivision.',
    };
  }

  if (!isSafeInt(body.rankSortValue, 0, SORT_VALUE_MAX)) {
    return {
      ok: false,
      code: 'INVALID_SORT_VALUE',
      detail: `rankSortValue must be an integer in [0, ${SORT_VALUE_MAX}].`,
    };
  }
  if (!isSafeInt(body.rankPoints, 0, RANK_POINTS_MAX)) {
    return {
      ok: false,
      code: 'INVALID_POINTS',
      detail: `rankPoints must be an integer in [0, ${RANK_POINTS_MAX}].`,
    };
  }

  // W453 — Prestige star count. Optional (pre-W453 clients omit it → 0) and
  // only meaningful at S+, so coerce to 0 for every lower tier.
  let prestige = 0;
  if (body.prestige !== undefined && body.prestige !== null) {
    if (!isSafeInt(body.prestige, 0, PRESTIGE_MAX)) {
      return {
        ok: false,
        code: 'INVALID_PRESTIGE',
        detail: `prestige must be an integer in [0, ${PRESTIGE_MAX}].`,
      };
    }
    prestige = body.prestige;
  }
  if (rankTier !== 'S+') prestige = 0;

  if (typeof body.clientUpdatedAt !== 'string') {
    return {
      ok: false,
      code: 'INVALID_TIMESTAMP',
      detail: 'clientUpdatedAt must be an ISO string.',
    };
  }
  const ts = Date.parse(body.clientUpdatedAt);
  if (!Number.isFinite(ts)) {
    return {
      ok: false,
      code: 'INVALID_TIMESTAMP',
      detail: 'clientUpdatedAt must be a valid ISO timestamp.',
    };
  }

  // v3 Phase 1z.195 — validate the optional achievements block.
  // A failure here surfaces as a 400 with the specific field code
  // so the client can correct the payload without resubmitting
  // the entire rank block.
  const achCheck = validateAchievements(body.achievements);
  if (!achCheck.ok) {
    return { ok: false, code: achCheck.code, detail: achCheck.detail };
  }

  // W257 — validate the optional equipped Arena title. Omitted →
  // preserve; null → clear ("unequipped"); string → whitelist only.
  let arenaTitle: AchField<string> = { set: false, value: null };
  if ('arenaTitle' in body && body.arenaTitle !== undefined) {
    if (body.arenaTitle === null) {
      arenaTitle = { set: true, value: null };
    } else if (
      typeof body.arenaTitle === 'string' &&
      (ARENA_TITLE_IDS as readonly string[]).includes(body.arenaTitle)
    ) {
      arenaTitle = { set: true, value: body.arenaTitle };
    } else {
      return {
        ok: false,
        code: 'INVALID_ARENA_TITLE',
        detail: 'arenaTitle must be a known Arena title id or null.',
      };
    }
  }

  // W-next — profile card display fields. Omitted → preserve existing column.
  let avatarId: AchField<string> = { set: false, value: null };
  if ('avatarId' in body && body.avatarId !== undefined) {
    if (body.avatarId === null) {
      avatarId = { set: true, value: null };
    } else if (typeof body.avatarId === 'string' && /^[A-Za-z0-9._-]{1,64}$/.test(body.avatarId)) {
      avatarId = { set: true, value: body.avatarId };
    } else {
      return { ok: false, code: 'INVALID_AVATAR_ID', detail: 'avatarId must be a short id string or null.' };
    }
  }
  // W706 — member card background. String must be a catalog id; null clears back
  // to the basic card. Membership itself is checked in the handler (needs env) —
  // a non-member's non-null value is coerced to null there, never a 4xx (an old
  // client heartbeating a stale flex must not break the whole rank submit).
  let cardBg: AchField<string> = { set: false, value: null };
  if ('cardBg' in body && body.cardBg !== undefined) {
    if (body.cardBg === null) {
      cardBg = { set: true, value: null };
    } else if (typeof body.cardBg === 'string' && (CARD_BG_IDS as readonly string[]).includes(body.cardBg)) {
      cardBg = { set: true, value: body.cardBg };
    } else {
      return { ok: false, code: 'INVALID_CARD_BG', detail: 'cardBg must be a known background id or null.' };
    }
  }
  // W1146 — the card look: each slot is set/clear/preserve like cardBg; a string must be a catalog id.
  const look = {
    cardFrame: { set: false, value: null } as AchField<string>,
    cardInk: { set: false, value: null } as AchField<string>,
    cardAura: { set: false, value: null } as AchField<string>,
    cardTitleInk: { set: false, value: null } as AchField<string>,   // W1315 — the title's colour, from the same inks
  };
  const lookIds: Record<keyof typeof look, readonly string[]> = { cardFrame: CARD_FRAME_IDS, cardInk: CARD_INK_IDS, cardAura: CARD_AURA_IDS, cardTitleInk: CARD_TITLE_INK_IDS };   // W1348
  const lookCodes: Record<keyof typeof look, string> = { cardFrame: 'INVALID_CARD_FRAME', cardInk: 'INVALID_CARD_INK', cardAura: 'INVALID_CARD_AURA', cardTitleInk: 'INVALID_CARD_TITLE_INK' };
  for (const key of ['cardFrame', 'cardInk', 'cardAura', 'cardTitleInk'] as const) {
    const raw = body[key];
    if (!(key in body) || raw === undefined) continue;
    if (raw === null) { look[key] = { set: true, value: null }; continue; }
    if (typeof raw === 'string' && lookIds[key].includes(raw)) { look[key] = { set: true, value: raw }; continue; }
    return { ok: false, code: lookCodes[key], detail: key + ' must be a known id or null.' };
  }
  // W1362 — the card's quote: an id, never text. The list lives in the app (QUOTES); a phone shows nothing for an id it
  // does not have, so the shape is all the server checks and a new quote needs no deploy.
  let cardQuote: AchField<string> = { set: false, value: null };
  if ('cardQuote' in body && body.cardQuote !== undefined) {
    if (body.cardQuote === null) cardQuote = { set: true, value: null };
    else if (typeof body.cardQuote === 'string' && /^q[1-9]\d{0,3}$/.test(body.cardQuote)) cardQuote = { set: true, value: body.cardQuote };
    else return { ok: false, code: 'INVALID_CARD_QUOTE', detail: 'cardQuote must be a quote id or null.' };
  }
  // W1155 — the card's pins: up to two {id, v}; the id must be a known pin, v is clamped to a sane count;
  // stored as a JSON string. null clears; omitted preserves (like the look slots).
  let cardPins: AchField<string> = { set: false, value: null };
  if ('cardPins' in body && body.cardPins !== undefined) {
    if (body.cardPins === null) {
      cardPins = { set: true, value: null };
    } else if (Array.isArray(body.cardPins) && body.cardPins.length <= CARD_PINS_MAX) {
      const pins: Array<{ id: string; v: number }> = [];
      for (const raw of body.cardPins as unknown[]) {
        const o = (raw && typeof raw === 'object') ? raw as { id?: unknown; v?: unknown } : null;
        if (!o || typeof o.id !== 'string' || !(CARD_PIN_IDS as readonly string[]).includes(o.id)) {
          return { ok: false, code: 'INVALID_CARD_PINS', detail: 'cardPins: unknown pin id.' };
        }
        if (pins.some((p) => p.id === o.id)) return { ok: false, code: 'INVALID_CARD_PINS', detail: 'cardPins: a pin repeats.' };
        const v = (typeof o.v === 'number' && Number.isFinite(o.v)) ? Math.max(0, Math.min(100_000_000, Math.floor(o.v))) : 0;
        pins.push({ id: o.id, v });
      }
      cardPins = { set: true, value: JSON.stringify(pins) };   // W1158 — '[]' = chose none; NULL (never sent) = the card wears its defaults (Step Club, Prestige)
    } else {
      return { ok: false, code: 'INVALID_CARD_PINS', detail: 'cardPins must be an array of at most two pins, or null.' };
    }
  }
  // W1458 — NET WORTH (owner 2026-12-06): the phone sums its souls, its gear at shop price, upgrade souls, Mega-Rares and
  // Co-op supplies; client-computed like power, so the server only bounds it.
  let netWorth: AchField<number> = { set: false, value: null };
  if ('netWorth' in body && body.netWorth !== undefined) {
    if (isSafeInt(body.netWorth, 0, NET_WORTH_MAX)) netWorth = { set: true, value: body.netWorth };
    else return { ok: false, code: 'INVALID_NET_WORTH', detail: 'netWorth must be an integer in [0, ' + NET_WORTH_MAX + '].' };
  }
  let power: AchField<number> = { set: false, value: null };
  if ('power' in body && body.power !== undefined) {
    if (isSafeInt(body.power, 0, POWER_MAX)) {
      power = { set: true, value: body.power };
    } else {
      return { ok: false, code: 'INVALID_POWER', detail: `power must be an integer in [0, ${POWER_MAX}].` };
    }
  }

  let avgStepsPerDay: AchField<number> = { set: false, value: null };
  if ('avgStepsPerDay' in body && body.avgStepsPerDay !== undefined) {
    if (isSafeInt(body.avgStepsPerDay, 0, AVG_STEPS_MAX)) {
      avgStepsPerDay = { set: true, value: body.avgStepsPerDay };
    } else {
      return { ok: false, code: 'INVALID_AVG_STEPS', detail: 'avgStepsPerDay must be an integer in [0, ' + AVG_STEPS_MAX + '].' };
    }
  }

  // W440 — combatant loadout snapshot for "Duel a Friend's Echo". Validated to the
  // sanitizeCombatant shape (6 stats clamped, weapon/name/avatar bounded) and stored as an
  // opaque JSON string. Carries NO progression/currency/rank; the DO re-sanitizes it
  // authoritatively when it builds the Echo bot, so this is just an anti-garbage first pass.
  let combatant: AchField<string> = { set: false, value: null };
  if ('combatant' in body && body.combatant !== undefined) {
    if (body.combatant === null) {
      combatant = { set: true, value: null };
    } else if (typeof body.combatant === 'object') {
      const c = body.combatant as Record<string, unknown>;
      const src = (c.stats && typeof c.stats === 'object') ? c.stats as Record<string, unknown> : {};
      const stats: Record<string, number> = {};
      for (const k of COMBATANT_KEYS) {
        let v = Number(src[k]);
        if (!Number.isFinite(v) || v < 0) v = 0;
        stats[k] = Math.min(COMBATANT_STAT_MAX, Math.round(v));
      }
      const av = typeof c.avatar === 'string' && /^avatar[a-z0-9_-]{0,40}\.png$/i.test(c.avatar) ? c.avatar : '';
      // W1075 — a weapon the kit table does not own ("constructor" included) is published as
      // unarmed; a friend's Spar-Echo used to crash on it.
      const weaponRaw = String(c.weaponId || 'unarmed').slice(0, 40);
      const clean = {
        name: String(c.name || 'Hunter').slice(0, 40),
        weaponId: Object.prototype.hasOwnProperty.call(WEAPON_MOVES, weaponRaw) ? weaponRaw : 'unarmed',
        weaponName: String(c.weaponName || '').slice(0, 60),
        avatar: av,
        stats,
        ...(c.exeMax === true ? { exeMax: true } : {}),   // W1232 — a friend's Echo keeps the special attack they earned
        ...sanitizeArmyAndUlt(c),                          // W1233 — and fights with their ultimate and shadows
      };
      combatant = { set: true, value: JSON.stringify(clean) };
    } else {
      return { ok: false, code: 'INVALID_COMBATANT', detail: 'combatant must be an object or null.' };
    }
  }

  return {
    ok: true,
    value: {
      rankTier,
      rankDivision,
      rankLabel: body.rankLabel,
      rankSortValue: body.rankSortValue,
      rankPoints: body.rankPoints,
      prestige,
      clientUpdatedAt: body.clientUpdatedAt,
      achievements: achCheck.value,
      arenaTitle,
      avatarId,
      cardBg,
      cardFrame: look.cardFrame,   // W1146
      cardInk: look.cardInk,
      cardAura: look.cardAura,
      cardTitleInk: look.cardTitleInk,   // W1315
      cardQuote,   // W1362
      netWorth,    // W1458
      cardPins,                    // W1155
      power,
      avgStepsPerDay,
      combatant,
    },
  };
}

export async function handlePublicProfileSummaryPut(
  request: Request,
  env: Env,
  session: SessionPayload,
): Promise<Response> {
  const rl = await env.RL_PUBLIC_PROFILE_WRITE.limit({ key: session.userId });
  if (!rl.success) {
    return jsonError(
      429,
      'RATE_LIMITED',
      'Too many public profile updates. Try again in a minute.',
    );
  }

  let body: PutBody;
  try {
    body = (await request.json()) as PutBody;
  } catch {
    return jsonError(400, 'INVALID_BODY', 'Request body must be valid JSON.');
  }
  if (!body || typeof body !== 'object') return jsonError(400, 'INVALID_BODY', 'Request body must be a JSON object.');   // W1674 — `null` was a 500

  const check = validate(body);
  if (!check.ok) {
    return jsonError(400, check.code, check.detail);
  }
  const v = check.value;

  const serverUpdatedAt = Date.now();
  const ach = v.achievements;
  // v3 Phase 1z.195 — only stamp achievements_updated_at when the
  // client actually submitted at least one defined achievement
  // field. Rank-only daily heartbeats must NOT churn this column.
  const achievementsUpdatedAt = ach.hasAny ? serverUpdatedAt : null;

  // Upsert by user_id. The PRIMARY KEY conflict path updates rank
  // fields verbatim. Achievement columns use COALESCE so:
  //   - omitted achievement field → preserve existing row value
  //   - present achievement field → overwrite with the new value
  //     (null is also a valid "clear my streak label" signal)
  // metadata_json stays NULL in v1; reserved for genuinely future-
  // unstable fields. Backend NEVER recomputes any of these from
  // XP / HealthKit / user_state_snapshots.state_json.
  //
  // INSERT path (first-ever submission for this user): the four
  // new achievement columns fall back to the table's DEFAULT 0 /
  // NULL when the client omitted them. The corresponding bind
  // value is the validated number/null/null, so a first-time
  // achievements-only submission still records correctly.
  // Per-field "set" flags drive the CASE WHEN selectors on the
  // ON CONFLICT path so omitted achievement fields preserve
  // existing column values verbatim. On the INSERT path (first
  // submission for this user) COALESCE falls back to DEFAULT 0
  // for the integer counts and explicit NULL for the streak
  // label. INSERT is straight from the bound values; UPDATE uses
  // per-field CASE WHEN to honor preservation.
  const bossesSet = ach.bossesSlainTotal.set ? 1 : 0;
  const dropsSet  = ach.ultraRareDropsTotal.set ? 1 : 0;
  const streakSet = ach.verifiedStreakLabel.set ? 1 : 0;
  const achSet    = ach.hasAny ? 1 : 0;
  // W257 — equipped Arena title: same set/preserve sentinel pattern.
  const titleSet  = v.arenaTitle.set ? 1 : 0;
  const avatarSet = v.avatarId.set ? 1 : 0;
  const powerSet  = v.power.set ? 1 : 0;
  const avgStepsSet = v.avgStepsPerDay.set ? 1 : 0;
  const combatantSet = v.combatant.set ? 1 : 0;

  // W706 — the card background is a MEMBER perk, enforced server-side at write
  // time: a non-member's non-null cardBg is coerced to a CLEAR (never a 4xx — the
  // heartbeat must survive a lapsed subscription / stale client). Membership =
  // premium OR Founder via the same readEntitlements every other perk gates on.
  // Achievement eligibility for a SPECIFIC design stays client-side (same
  // client-reported trust model as rank — cosmetic, no revenue exposure).
  // W739 SECURITY — a PREMIUM skin (avatar-skin-*) displayed on the PUBLIC card / PvP
  // combatant must be OWNED. avatar_id/combatant.avatar are client-set and were never
  // checked against skin_entitlements, so a non-owner could flex a paid skin on
  // leaderboards/friends (the cross-user value of the purchase). Same coercion model as
  // cardBg membership: read entitlements ONCE, quietly coerce an unowned/non-member
  // value to the default — never a 4xx (a stale heartbeat must not break the submit).
  // W1055 — the free starter skins (FREE_STARTER_SKINS) need no entitlement.
  const _avatarNeedsCheck =
    v.avatarId.set && typeof v.avatarId.value === 'string' && skinNeedsEntitlement(v.avatarId.value);
  const _combatantNeedsCheck =
    v.combatant.set && typeof v.combatant.value === 'string' && /"avatar":"avatar-skin-/i.test(v.combatant.value);
  if (_avatarNeedsCheck || _combatantNeedsCheck) {
    const ent = await readEntitlements(env, session.userId);
    // W1098 — backgrounds are free for every hunter now (owner 2026-10-26: "make them all free
    // to the public"); the membership coercion is gone. CARD_BG_IDS validation above stays.
    if (_avatarNeedsCheck && !ent.skins.includes(v.avatarId.value as string)) {
      v.avatarId = { set: true, value: null };   // unowned paid skin → class default
    }
    if (_combatantNeedsCheck) {
      try {
        const cj = JSON.parse(v.combatant.value as string);
        if (cj && typeof cj.avatar === 'string' && skinNeedsEntitlement(cj.avatar) && !ent.skins.includes(cj.avatar)) {
          cj.avatar = '';
          v.combatant = { set: true, value: JSON.stringify(cj) };
        }
      } catch { /* malformed JSON wouldn't have validated; leave as-is */ }
    }
  }
  const cardBgSet = v.cardBg.set ? 1 : 0;

  await env.DB.prepare(
    `INSERT INTO public_profile_summary (
        user_id, rank_tier, rank_division, rank_label,
        rank_sort_value, rank_points,
        client_updated_at, server_updated_at, metadata_json,
        bosses_slain_total, ultra_rare_drops_total,
        verified_streak_label, achievements_updated_at,
        arena_title, avatar_id, power, avg_steps_per_day, combatant_json,
        prestige_level, card_bg
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL,
        COALESCE(?, 0), COALESCE(?, 0), ?, ?, ?, ?, COALESCE(?, 0), COALESCE(?, 0), ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        rank_tier         = excluded.rank_tier,
        rank_division     = excluded.rank_division,
        rank_label        = excluded.rank_label,
        rank_sort_value   = excluded.rank_sort_value,
        rank_points       = excluded.rank_points,
        prestige_level    = excluded.prestige_level,
        client_updated_at = excluded.client_updated_at,
        server_updated_at = excluded.server_updated_at,
        bosses_slain_total      = CASE WHEN ? = 1
                                       THEN ?
                                       ELSE public_profile_summary.bosses_slain_total END,
        ultra_rare_drops_total  = CASE WHEN ? = 1
                                       THEN ?
                                       ELSE public_profile_summary.ultra_rare_drops_total END,
        verified_streak_label   = CASE WHEN ? = 1
                                       THEN ?
                                       ELSE public_profile_summary.verified_streak_label END,
        achievements_updated_at = CASE WHEN ? = 1
                                       THEN ?
                                       ELSE public_profile_summary.achievements_updated_at END,
        arena_title             = CASE WHEN ? = 1
                                       THEN ?
                                       ELSE public_profile_summary.arena_title END,
        avatar_id               = CASE WHEN ? = 1 THEN ? ELSE public_profile_summary.avatar_id END,
        power                   = CASE WHEN ? = 1 THEN ? ELSE public_profile_summary.power END,
        avg_steps_per_day       = CASE WHEN ? = 1 THEN ? ELSE public_profile_summary.avg_steps_per_day END,
        combatant_json          = CASE WHEN ? = 1 THEN ? ELSE public_profile_summary.combatant_json END,
        card_bg                 = CASE WHEN ? = 1 THEN ? ELSE public_profile_summary.card_bg END`,
  )
    .bind(
      // INSERT bindings (positional with the VALUES clause)
      session.userId,
      v.rankTier,
      v.rankDivision,
      v.rankLabel,
      v.rankSortValue,
      v.rankPoints,
      v.clientUpdatedAt,
      serverUpdatedAt,
      ach.bossesSlainTotal.value,
      ach.ultraRareDropsTotal.value,
      ach.verifiedStreakLabel.value,
      achievementsUpdatedAt,
      v.arenaTitle.value,
      v.avatarId.value,
      v.power.value,
      v.avgStepsPerDay.value,
      v.combatant.value,
      v.prestige,   // W453 — appended with the table's newer columns
      v.cardBg.value,   // W706 — card_bg (INSERT; member-gated above)
      // ON CONFLICT CASE WHEN sentinels (sentinel, then value)
      bossesSet, ach.bossesSlainTotal.value,
      dropsSet,  ach.ultraRareDropsTotal.value,
      streakSet, ach.verifiedStreakLabel.value,
      achSet,    achievementsUpdatedAt,
      titleSet,  v.arenaTitle.value,
      avatarSet, v.avatarId.value,
      powerSet,  v.power.value,
      avgStepsSet, v.avgStepsPerDay.value,
      combatantSet, v.combatant.value,
      cardBgSet, v.cardBg.value,   // W706 — card_bg CASE sentinel + value
    )
    .run();

  // W1146 — the card look (frame / ink / aura) rides its own statement so the main upsert's bind
  // shape stays put; it runs only when the client set at least one slot (set or clear), and a slot
  // the client omitted is preserved by its CASE sentinel.
  if (v.cardFrame.set || v.cardInk.set || v.cardAura.set || v.cardPins.set || v.cardTitleInk.set) {
    await env.DB.prepare(
      `UPDATE public_profile_summary SET
          card_frame = CASE WHEN ? = 1 THEN ? ELSE card_frame END,
          card_ink   = CASE WHEN ? = 1 THEN ? ELSE card_ink END,
          card_aura  = CASE WHEN ? = 1 THEN ? ELSE card_aura END,
          card_pins  = CASE WHEN ? = 1 THEN ? ELSE card_pins END,
          card_title_ink = CASE WHEN ? = 1 THEN ? ELSE card_title_ink END
        WHERE user_id = ?`,
    )
      .bind(
        v.cardFrame.set ? 1 : 0, v.cardFrame.value,
        v.cardInk.set ? 1 : 0, v.cardInk.value,
        v.cardAura.set ? 1 : 0, v.cardAura.value,
        v.cardPins.set ? 1 : 0, v.cardPins.value,   // W1155
        v.cardTitleInk.set ? 1 : 0, v.cardTitleInk.value,   // W1315
        session.userId,
      )
      .run();
  }

  // W1362 — the card's quote, in its own statement: a set or a clear, only when the phone sent one
  if (v.cardQuote.set) {
    await env.DB.prepare('UPDATE public_profile_summary SET card_quote = ? WHERE user_id = ?').bind(v.cardQuote.value, session.userId).run();
  }
  // W1458 — the card's NET WORTH, in its own statement so the main upsert's binds stay put; omitted = preserved
  if (v.netWorth.set) {
    await env.DB.prepare('UPDATE public_profile_summary SET net_worth = ? WHERE user_id = ?').bind(v.netWorth.value, session.userId).run();
  }

  // W656/W698 — grant/refresh the Founder marker for a now-eligible account (>= 50
  // boss kills, first 20 only) and stamp its number onto the row we just wrote
  // (cross-user leaderboard/profile reads pick it up). W698 makes the mark an EARNED
  // lifetime membership, so this grant is what unlocks member perks; it is awaited
  // BEFORE we respond so the client's post-submit entitlements refetch sees it.
  // Never throws; fast-path is a single query once granted.
  await maybeGrantFounderMark(env, session.userId);

  // W867 — THE OATHBOUND: a rookie's first kill just landed on the mirror →
  // fulfill any live oath over them (single indexed read; no-op for the 99%).
  if ((ach.bossesSlainTotal.value ?? 0) > 0) {
    await resolveOathsOnFirstKill(env, session.userId);
  }

  return jsonOk({
    ok: true,
    rankLabel: v.rankLabel,
    rankSortValue: v.rankSortValue,
    rankUpdatedAt: new Date(serverUpdatedAt).toISOString(),
    achievementsUpdatedAt: achievementsUpdatedAt !== null
      ? new Date(achievementsUpdatedAt).toISOString()
      : null,
  });
}
