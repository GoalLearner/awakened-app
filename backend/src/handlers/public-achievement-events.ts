/**
 * Public achievement events handler (v3 Phase 1z.200).
 *
 *   POST /v1/users/me/public-achievement-events
 *     - Authenticated. Batch write of 1–10 allowlisted public
 *       events. The backend NEVER recomputes event labels — every
 *       label is preformatted client-side under a strict per-type
 *       regex. Duplicates collapse via UNIQUE (user_id,
 *       client_event_id) + ON CONFLICT DO NOTHING.
 *
 *   GET /v1/friends/activity?scope=all&from=<ms>&to=<ms>   (W1692: THE OWNER ONLY, checked here against
 *     board_moderators; every hunter's events of up to three days, for the Everyone tab)
 *
 *   GET /v1/friends/activity?limit=30   (W1306: every event of the last 24 hours, plus the newest `limit` before that)
 *     - Authenticated. Returns newest events across accepted
 *       friends + the viewer themselves, joined to alias +
 *       rankLabel so the client can render in one roundtrip.
 *       Strangers, pending requests, and removed users are
 *       excluded, except that every hunter's shadow_drop reaches
 *       everyone (W1118). user_id, client_event_id, metadata_json,
 *       and rank_points are NEVER returned.
 *
 * Allowed event types in v1 (locked in 1z.199 audit):
 *
 *   boss_kill            "defeated The Glass Strider"
 *   rank_up              "reached D II"
 *   step_milestone_bucket "crossed 10,000 steps today"  ← BUCKETED
 *
 * Hard-rejected in v1:
 *
 *   ultra_rare_drop  → defer; leaks loot identity
 *   card_drop        → too frequent; defer entirely
 *   sleep_quality_7h → health-sensitive; defer
 *   habit_streak     → leaks habit names; defer
 *   friend_added     → roster event, not an achievement
 *   "crossed 15,319 steps today" → exact step counts NEVER allowed
 */
import type { Env } from '../env';
import { FAME_FROM_MS } from '../lib/fame-posts';
import type { SessionPayload } from '../session-jwt';
import { jsonOk, jsonError } from '../lib/responses';

const ALLOWED_EVENT_TYPES = [
  'boss_kill',
  'rank_up',
  'step_milestone_bucket',
  // v3 Phase 1z.223A — generic public ultra-rare drop event.
  // The eventLabel is hard-pinned to a single privacy-safe
  // string ("looted an ultra-rare item"); we NEVER accept the
  // card/item name, the cardId, the inventory identity, the
  // pity counter state, or any free-text label. Hunter mode
  // continues to render the local card_name surface privately
  // via _guildhallRowHtml; this entry only powers Guild-mode
  // friend feed visibility.
  'ultra_rare_drop',
  // v3 Phase 1z.226A — generic public rare-tier item drop. As
  // with ultra_rare_drop, the label is a single fixed string
  // ("found a rare item") and the eventKey is fixed ("rare").
  // Card name, card id, slot, and pity state are NEVER
  // accepted. Intentionally distinct from the `card_drop`
  // event type used in local Hunter activity — that type
  // carries the card name and remains rejected forever.
  'rare_item_drop',
  // v3 Phase 1z.226A — one-shot prestige unlock for the
  // existing 100K Step Club accolade. eventValue is the
  // canonical 100,000 marker; eventLabel is a single fixed
  // string. Distinct from step_milestone_bucket — the latter
  // fires once per bucket crossing across a day; this fires
  // ONCE per accolade lifetime.
  'step_100k_club_unlocked',
  // v3 Phase 1z.226A — generic verified-streak milestone.
  // The label is a fixed band-keyed phrase ("reached a 30-day
  // verified streak") with NO habit name, NO habit category,
  // NO completion detail. eventValue carries the band integer;
  // eventKey carries `verified_streak:<band>` so backend can
  // sanity-cross-check the trio at write time.
  'verified_streak',
  // v3 Phase 1z.256 — generic verified-workout event. Fires at
  // most once per device-local day (eventKey carries the date).
  // Label is the single fixed string "completed a verified
  // workout". The whole point of this event is to celebrate
  // that a user finished a verified Apple Health workout
  // WITHOUT leaking workout type, duration, calories, heart
  // rate, distance, pace, or location. Any unknown extra field
  // on the payload is silently dropped by the validator (it
  // reads only the named fields), and the test suite locks
  // that behavior in for known HealthKit smuggling vectors.
  'verified_workout',
  // v3 Phase 1z.256 — verified sleep over 7 hours. Fires at
  // most once per sleep-night-date (eventKey carries the date).
  // Label is the single fixed string "slept over 7 hours last
  // night". eventValue is null because the threshold is already
  // encoded in the eventType + label; we never accept raw sleep
  // hours, sleep score, bedtime/wake time, or sleep stages.
  'verified_sleep_7h',
  // v3 Phase 1z.256 — bucketed flights-climbed milestone. Same
  // shape as step_milestone_bucket, but the allowed buckets are
  // {10, 25, 50, 100} flights. The exact non-bucketed flight
  // count is rejected so a public feed event can never leak
  // raw daily flights.
  'flights_milestone_bucket',
  // W258 — Arena title earned (cosmetic Ascent-tower prestige). The label is
  // server-anchored per title id (ARENA_TITLE_LABELS below) so no free text
  // ever travels; clientEventId is pinned to "arena_title:<id>" which, with
  // the UNIQUE(user_id, client_event_id) constraint, makes each title
  // announce ONCE EVER per user — re-clears and soft resets stay silent.
  'arena_title_earned',
  // W469 — Perfect Day streak milestone (N consecutive days with every
  // scheduled habit completed). Band-keyed like verified_streak — eventValue
  // carries the milestone day {7,14,21,30,60,100}; eventLabel / eventKey /
  // clientEventId are all server-anchored per band so NO habit name, habit
  // category, completion detail, or free text ever travels. clientEventId is
  // pinned to "perfect_day:<band>" so the UNIQUE(user_id, client_event_id)
  // constraint makes each band a once-ever announcement per user (a streak that
  // breaks and is rebuilt to the same band stays silent the second time).
  'perfect_day',
  // W1093 — a boss's shadow joining a hunter's army. The label is "claimed the
  // Shadow of <Boss>" under the boss-name character class; the key is the boss
  // id; the clientEventId is pinned to "shadow:<bossId>" so a hunter announces
  // each shadow once, ever (UNIQUE(user_id, client_event_id)).
  'shadow_drop',
  // W1229 (owner 2026-11-16: "Make sure mythics have their own announcement as well on hunter
  // activity") — a mythic weapon dropping. It reaches every hunter, so nothing of the client's own
  // rides on it: the key is one of the three mythic ids (MYTHIC_DROP_NAMES), the label is "found
  // <that weapon's name>", the clientEventId is "mythic:<nonce>" (a second copy is a second drop).
  'mythic_drop',
] as const;
type AllowedEventType = (typeof ALLOWED_EVENT_TYPES)[number];

const ALLOWED_BOSS_RANKS  = ['E', 'D', 'C', 'B', 'A', 'S', 'S+'] as const;

// Label regex allowlists. Tight on purpose — every label is
// client-preformatted under the same rules we expect at submit
// time, so a leak vector via free-text labels is impossible.
// W1117 — the comma is for "Erebus, the Shadow Sovereign". Without it his kill failed the whole
// batch (validation is all-or-nothing), taking any event queued beside it down too.
const RE_BOSS_KILL_LABEL    = /^defeated [A-Za-z0-9 ,'\-]+$/;
// W1118 — a shadow_drop reaches every hunter, so its label cannot be free text: a tampered client
// could otherwise put any words matching a character class in front of all of them. Every solo boss
// (app.js BOSSES without coopOnly), one per line; tests/e2e/shadow-drop-feed.spec.ts fails if the two
// lists drift, so a new solo boss lands here and deploys before the client that can claim it.
// W1123 — app-open.ts reads it too: it announces the shadows that builds before 3.0.20 never sent.
export const SHADOW_BOSS_NAMES: Readonly<Record<string, string>> = {
  the_insomniac: "The Insomniac",
  the_steel_wolf: "The Steel Wolf",
  the_carouser: "The Carouser",
  the_iron_warden: "The Iron Warden",
  the_glass_strider: "The Glass Strider",
  the_dream_tyrant: "The Dream Tyrant",
  the_marathon_wraith: "The Marathon Wraith",
  the_furnace_knight: "The Furnace Knight",
  the_ascendant_colossus: "The Ascendant Colossus",
  the_gray_pilgrim: "The Gray Pilgrim",
  the_forge_of_ten_thousand_days: "The Forge of Ten Thousand Days",
  the_vow_keeper: "The Vow Keeper",
  the_patient_flame: "The Patient Flame",
  the_tideless_marcher: "The Tideless Marcher",
  the_sleepless_ascent: "The Sleepless Ascent",
  the_unbroken_anvil: "The Unbroken Anvil",
  erebus_the_shadow_sovereign: "Erebus, the Shadow Sovereign",
  the_starved_sentinel: "The Starved Sentinel",
  the_worldspine: "The Worldspine",
  the_footsore_herald: "The Footsore Herald",
  the_milestone_hound: "The Milestone Hound",
  the_wayfarer_knight: "The Wayfarer Knight",
  the_seven_league_stalker: "The Seven-League Stalker",
  the_unending_road: "The Unending Road",
  the_sevenfold_colossus: "The Sevenfold Colossus",
  the_lullaby_wraith: "The Lullaby Wraith",
  the_moonwell_keeper: "The Moonwell Keeper",
  the_oracle_of_deep_hours: "The Oracle of Deep Hours",
  the_seventh_night: "The Seventh Night",
  // W1227 — the calorie bosses (deployed before the 3.0.26 build that can raise them)
  the_sweat_imp: "The Sweat Imp",
  the_ember_glutton: "The Ember Glutton",
  the_burn_warden: "The Burn Warden",
  the_furnace_hydra: "The Furnace Hydra",
  the_inferno_devourer: "The Inferno Devourer",
  the_calorie_colossus: "The Calorie Colossus",
  // 2026-12-02 — the steps road past the Wraith (deployed before the 4.0 build that can raise them)
  the_ashen_courier: "The Ashen Courier",
  gate_gatewarden: "The Gatewarden",   // W1435 — the first mythic shadow (Co-op Gate 1, 1 in 4, once); not a solo boss
  the_pale_outrider: "The Pale Outrider",
  the_horizon_eater: "The Horizon Eater",
};
// W1229 — the mythic weapons a mythic_drop may name, as app.js CARDS names them;
// tests/e2e/feed-drops.spec.ts fails if the two lists drift.
export const MYTHIC_DROP_NAMES: Readonly<Record<string, string>> = {
  nightfall_blade: "Nightfall, Blade of the Shadow Sovereign",
  reverie_staff: "Reverie, Staff of the Dreaming Court",   // W1705 — retired: only a version older than 4.0.17 can still find it
  sunbreaker_mantle: "Sunbreaker, Mantle of the Myrmidon King",
  vigil_bow: "Vigil, Bow of the Sleepless Watch",
};
const RE_MYTHIC_DROP_CID = /^mythic:[A-Za-z0-9_\-]{4,64}$/;
const RE_RANK_UP_LABEL     = /^reached (E|D|C|B|A|S|S\+)( III| II| I)?$/;
const RE_STEP_BUCKET_LABEL  = /^crossed (10,000|20,000|30,000|40,000|50,000|60,000|70,000|80,000|90,000|100,000) steps today$/;

// v3 Phase 1z.223A — ultra-rare drop label is a single fixed
// canonical string. Anchored equality — anything else (including
// "looted Crown of Deep Rest", "looted an ultra rare item"
// without the hyphen, "Looted ..." capitalized, trailing
// whitespace, etc.) is rejected.
const ULTRA_RARE_DROP_LABEL = 'looted an ultra-rare item';
// v3 Phase 1z.223A — fixed eventKey for ultra-rare drops. Pinning
// to a single string blocks the client from smuggling card_id
// out via the key field.
const ULTRA_RARE_DROP_KEY   = 'ultra_rare';

// v3 Phase 1z.226A — rare-tier drop. Same shape as
// ultra_rare_drop: every field hard-pinned. Card name / card id
// / slot / rarity tier are NEVER accepted.
const RARE_ITEM_DROP_LABEL = 'found a rare item';
const RARE_ITEM_DROP_KEY   = 'rare';
// W1307 — a rare past its stack cap is sold on the spot, and its post carries the souls it sold for (owner 2026-11-24:
// "it would give hunters more information as they play the game"). A whole number in a sane band; the card itself
// still never travels. (The dearest rare sells for about 3,000 today.)
const RARE_ITEM_SOLD_SOULS_MAX = 100_000;

// v3 Phase 1z.226A — 100K Step Club accolade unlock. Single
// canonical event per accolade lifetime. The value 100000 is the
// marker, not a step count.
const STEP_100K_CLUB_LABEL = 'joined the 100K Step Club';
const STEP_100K_CLUB_KEY   = 'step_100k_club';
const STEP_100K_CLUB_VALUE = 100000;

// W258 — the 14 fixed Arena titles (mirrors ARENA_TITLES in app.js and the
// W257 whitelist in public-profile-summary.ts). id → exact display name; the
// event label must equal 'earned the title "<name>"' verbatim, so no free
// text ever reaches the feed.
const ARENA_TITLE_LABELS: Record<string, string> = {
  // W266 — rating-milestone ladder (current clients)
  rt_contender:       'Contender',
  rt_brawler:         'Brawler',
  rt_duelist:         'Duelist',
  rt_blade:           'Blade',
  rt_reaver:          'Reaver',
  rt_elite:           'Elite',
  rt_warbringer:      'Warbringer',
  rt_sovereign:       'Sovereign',
  rt_apex:            'Apex',
  rt_monarch:         'Monarch',
  rt_grandmaster:     'Master',        // W1314 — renamed from Grandmaster (owner 2026-11-25)
  summit_second_awakened: 'Grandmaster', // W1314 — the floor-100 title (was 'The Second Awakened', never listed here)
  beyond_the_king:    'DEITY',         // W1344 — floor 101, the two claimants (past the summit; never rated); W1535 renamed from The King (owner 2026-12-11)
  beyond_dragon_slayer: 'Dragon Slayer', // W1348 — floor 102, the King Black Dragon (past the summit; never rated)
  beyond_forbidden_one: 'The King',  // W1429 — floor 103, the Eternal Juggernaut; W1532 renamed from The Forbidden One to DEITY, W1535 to The King (owner 2026-12-11: the names of 101 and 103 swapped)
  beyond_queen:       'Queen',       // W1552 — floor 103's other half (owner 2026-12-18): The King or Queen, the hunter picks one
  beyond_him:         'HIM.',        // W1532 — floor 104, the Alchemist: a pair, the hunter picks one
  beyond_her:         'HER.',        // W1532 — the other half
  beyond_architect:   'Final Boss',   // W1545 — floor 105, the Architect, the top of the tower (owner 2026-12-13 named it)
  gate_blood_red:     'GOAT',          // W1435 — 50 kills of The Gatewarden, Co-op Gate 1 (no floor: never suppressed); W1440 renamed from The Blood-Red
  // legacy W257-era ids — events from pre-W266 clients still validate
  asc_brawler:        'Brawler',
  asc_wallbreaker:    'Wallbreaker',
  asc_ironbreaker:    'Ironbreaker',
  asc_edgewalker:     'Edgewalker',
  asc_duelist:        'Reaver',
  asc_unbroken:       'Unbroken',
  asc_tyrantsbane:    'Tyrantsbane',
  asc_siegebreaker:   'Siegebreaker',
  asc_shadowcaller:   'Shadowcaller',
  asc_sovereign:      'The Second Awakened',
  asc_rank_contender: 'Ranked Contender',
  asc_rank_duelist:   'Ranked Blade',
  asc_rank_elite:     'Ranked Elite',
  asc_rank_apex:      'Apex',
};

// W1314 — the names clients up to 3.0.31 still send for the two renamed titles. Accepted, then stored under the
// current name, so an older app's batch is not refused (one bad event refuses the whole batch) and the feed reads right.
// W1532 — titles earned as a pair (floor 104's HIM. / HER.): the shared client event id, "arena_title:<this>".
// W1552 — floor 103's The King / Queen share The King's own id, so a hunter who announced The King is not announced again.
const ARENA_TITLE_PAIRS: Record<string, string> = {
  beyond_him: 'pair_104', beyond_her: 'pair_104',
  beyond_forbidden_one: 'beyond_forbidden_one', beyond_queen: 'beyond_forbidden_one',
};

const ARENA_TITLE_OLD_NAMES: Record<string, string[]> = {
  rt_grandmaster:         ['Grandmaster'],
  summit_second_awakened: ['The Second Awakened'],
  beyond_the_king:        ['The King'],                   // W1535 — apps up to 4.0.7 build 780
  beyond_forbidden_one:   ['The Forbidden One', 'DEITY'],  // W1532 — apps up to 4.0.6; W1535 — builds 779-780 sent DEITY
};

// W389 — required Ascent floor for each CURRENT (rt_*) arena title. These unlock
// STRICTLY by floor (app.js _arenaTitleUnlocked: highestCleared >= t.floor;
// "W280 — unlock by Ascent floor, rating wiped"), so an 'earned the title' feed
// event is only truthful if the hunter's floor_best supports it. Mirrors the
// floors in app.js ARENA_TITLES. Legacy asc_* ids are intentionally ABSENT —
// their original unlock was rating-based, so they fail open (never suppressed).
const ARENA_TITLE_FLOORS: Record<string, number> = {
  rt_contender: 5,  rt_brawler: 10,  rt_duelist: 15,  rt_blade: 20,
  rt_reaver: 30,    rt_elite: 40,    rt_warbringer: 50, rt_sovereign: 60,
  rt_apex: 70,      rt_monarch: 80,  rt_grandmaster: 90,
  summit_second_awakened: 100,
  beyond_the_king: 100,   // W1344 — floor 101 is never rated, so floor_best stops at 100: the summit is what the server can see
  beyond_dragon_slayer: 100,   // W1348 — the same for floor 102 (the title's post can land before the board hears 102)
  beyond_forbidden_one: 100,   // W1429 — the same for floor 103
  beyond_queen: 100,           // W1552 — and its other half
  beyond_him: 100, beyond_her: 100,   // W1532 — and floor 104
  beyond_architect: 100,   // W1545 — and floor 105
};

// v3 Phase 1z.226A — verified streak milestone bands. Allowlist
// is { 7, 14, 30, 100, 365 } only. Every other length rejected.
// Label/key/value are cross-validated so a client cannot post
// `label: "30-day"` with `value: 7` and have it persist.
const VERIFIED_STREAK_BANDS = new Set([7, 14, 30, 100, 365]);
const VERIFIED_STREAK_LABEL_FOR_BAND: Record<number, string> = {
  7:   'reached a 7-day verified streak',
  14:  'reached a 14-day verified streak',
  30:  'reached a 30-day verified streak',
  100: 'reached a 100-day verified streak',
  365: 'reached a 365-day verified streak',
};
const VERIFIED_STREAK_KEY_FOR_BAND: Record<number, string> = {
  7:   'verified_streak:7',
  14:  'verified_streak:14',
  30:  'verified_streak:30',
  100: 'verified_streak:100',
  365: 'verified_streak:365',
};

// W469 — Perfect Day milestone bands. Mirrors the client
// PERFECT_STREAK_MILESTONES day set {7,14,21,30,60,100}. The repeating
// post-100 "UNSTOPPABLE" milestones (130, 160, ...) are intentionally NOT
// public bands — they would re-spam the feed every 30 days forever, so the
// public announce caps at the 100-day Century milestone. label / key /
// clientEventId are all derived per band so the trio is internally consistent
// and tamper-proof; no habit name or completion detail is ever accepted.
const PERFECT_DAY_BANDS = new Set([7, 14, 21, 30, 60, 100]);
const PERFECT_DAY_LABEL_FOR_BAND: Record<number, string> = {
  7:   'sealed a 7-day Perfect streak',
  14:  'sealed a 14-day Perfect streak',
  21:  'sealed a 21-day Perfect streak',
  30:  'sealed a 30-day Perfect streak',
  60:  'sealed a 60-day Perfect streak',
  100: 'sealed a 100-day Perfect streak',
};
const PERFECT_DAY_KEY_FOR_BAND: Record<number, string> = {
  7:   'perfect_day:7',
  14:  'perfect_day:14',
  21:  'perfect_day:21',
  30:  'perfect_day:30',
  60:  'perfect_day:60',
  100: 'perfect_day:100',
};

const ALLOWED_STEP_BUCKETS = new Set([10000, 20000, 30000, 40000, 50000, 60000, 70000, 80000, 90000, 100000]);

// v3 Phase 1z.256 — verified workout. Same hard-pin posture as
// the 1z.226A ultra/rare/100K-club events: label and key shape
// are both fixed; eventValue and rarity must be null. The key is
// date-scoped so dedupe naturally caps the public feed at one
// event per device-local day.
const VERIFIED_WORKOUT_LABEL = 'completed a verified workout';
const RE_VERIFIED_WORKOUT_KEY = /^verified_workout:\d{4}-\d{2}-\d{2}$/;

// v3 Phase 1z.256 — verified sleep ≥ 7 hours. Threshold lives in
// the event type, not the value. We accept null only — sending
// the raw hours (or anything else) is rejected so the public
// surface can never carry exact sleep duration.
const VERIFIED_SLEEP_7H_LABEL = 'slept over 7 hours last night';
const RE_VERIFIED_SLEEP_7H_KEY = /^verified_sleep_7h:\d{4}-\d{2}-\d{2}$/;

// v3 Phase 1z.256 — bucketed flights-climbed milestone. Mirrors
// step_milestone_bucket but with a much smaller bucket set so
// the feed isn't dominated by stair-day spam. Label / key /
// value all carry the bucket; the validator cross-checks the
// trio for internal consistency so a client cannot publish
// "climbed 100 flights" while binding eventValue=10.
const FLIGHTS_BUCKET_VALUES = new Set([10, 25, 50, 100]);
const RE_FLIGHTS_BUCKET_LABEL = /^climbed (10|25|50|100) flights today$/;
const RE_FLIGHTS_BUCKET_KEY = /^flights_milestone_bucket:\d{4}-\d{2}-\d{2}:(10|25|50|100)$/;

// v3 Phase 1z.226A — colon allowed so verified_streak band keys
// like "verified_streak:30" pass the cross-cutting key gate.
// boss_kill / rank_up / step_milestone_bucket / ultra_rare_drop /
// rare_item_drop / step_100k_club_unlocked keys do not contain
// colons, so widening this regex is purely additive.
const EVENT_KEY_RE         = /^[A-Za-z0-9_:\-]+$/;
const CLIENT_EVENT_ID_RE   = /^[A-Za-z0-9_:\-]+$/;

const MAX_BATCH_SIZE       = 10;
const MIN_BATCH_SIZE       = 1;
const MAX_EVENT_KEY_LEN    = 64;
const MAX_CLIENT_EVENT_ID  = 128;
const MAX_LABEL_LEN        = 200;
// W1075 — "defeated " plus a boss name: the longest in the roster is under 40 characters;
// 200 let any sentence into every friend's feed.
const BOSS_KILL_LABEL_MAX  = 72;
// W1076 — per hunter per day (a full day of kills, ranks and milestones is a few dozen);
// past it events are acknowledged and dropped. Rows older than the retention are pruned on
// a sample of submits (idx_pae_time, 0068), and the feed reads only the last FEED_LOOKBACK_MS
// so its sort is bounded however long a friendship lasts.
export const EVENTS_PER_USER_PER_DAY = 100;
const EVENTS_RETENTION_MS  = 180 * 24 * 60 * 60 * 1000;
const EVENTS_PRUNE_ONE_IN  = 50;
const FEED_LOOKBACK_MS     = 90 * 24 * 60 * 60 * 1000;
export const _sample = { roll: (): number => Math.random() };

// Time bounds for clientCreatedAt. 7 days back is enough for the
// client to retry / backfill after a deploy; 5 minutes ahead
// allows for normal clock skew between device and server.
const STALE_MAX_AGE_MS     = 7 * 24 * 60 * 60 * 1000;
const FUTURE_MAX_SKEW_MS   = 5 * 60 * 1000;

const RANK_SORT_VALUE_MAX  = 6_999_999_999;
const BOSS_KILL_COUNT_MAX  = 999_999;

// Default + bounds for the friend-feed read query.
const FEED_DEFAULT_LIMIT   = 30;
const FEED_MIN_LIMIT       = 1;
const FEED_MAX_LIMIT       = 50;
// W1118 — shadows from every hunter, read on top of the limit so they never push a friend's feats out.
const FEED_PUBLIC_SHADOWS_MAX = 20;
// W1229 — mythic drops from every hunter, read on top of the limit the same way.
const FEED_PUBLIC_DROPS_MAX = 30;
// W1306 — the last 24 hours come WHOLE (owner 2026-11-23, after one hunter's late burst of 28 feats pushed every other
// friend's boss kills out of the 30-newest window: "Why is there a limit? Can we make it unlimited for the day?").
// 24 hours covers "today" in every time zone. `limit` now counts only the older events (yesterday and back). The cap is
// a safety net, not a product limit: each hunter can post at most EVENTS_PER_USER_PER_DAY (100) a day.
const FEED_DAY_MS  = 24 * 60 * 60 * 1000;
const FEED_DAY_MAX = 500;
// D1 takes at most 100 bound parameters a query; the likes lookup reads the feed's ids in chunks below that.
const LIKES_IDS_PER_QUERY = 90;
const FEED_SELECT = `SELECT e.id                AS id,
            e.user_id           AS user_id,
            e.event_type        AS event_type,
            e.event_key         AS event_key,
            e.event_label       AS event_label,
            e.event_value       AS event_value,
            e.rarity            AS rarity,
            e.server_created_at AS server_created_at,
            u.alias             AS alias,
            p.rank_label        AS rank_label,
            (SELECT best_value FROM leaderboard_snapshots
              WHERE user_id = e.user_id AND metric = 'floor_best' LIMIT 1) AS floor_best
       FROM public_achievement_events e
       JOIN users u ON u.id = e.user_id
       LEFT JOIN public_profile_summary p ON p.user_id = e.user_id`;

interface RawEvent {
  eventType?: unknown;
  eventKey?: unknown;
  eventLabel?: unknown;
  eventValue?: unknown;
  rarity?: unknown;
  clientEventId?: unknown;
  clientCreatedAt?: unknown;
}

interface ValidEvent {
  eventType:        AllowedEventType;
  eventKey:         string;
  eventLabel:       string;
  eventValue:       number | null;
  rarity:           string | null;
  clientEventId:    string;
  clientCreatedAt:  string;
}

interface PostBody {
  events?: unknown;
}

function isInt(v: unknown, min: number, max: number): v is number {
  return (
    typeof v === 'number'
    && Number.isFinite(v)
    && Number.isInteger(v)
    && v >= min
    && v <= max
  );
}

function isAllowedType(v: unknown): v is AllowedEventType {
  return typeof v === 'string' && (ALLOWED_EVENT_TYPES as readonly string[]).includes(v);
}

function validateEvent(
  raw: RawEvent,
  now: number,
):
  | { ok: true; value: ValidEvent }
  | { ok: false; code: string; detail: string } {
  if (!isAllowedType(raw.eventType)) {
    return {
      ok: false,
      code: 'INVALID_EVENT_TYPE',
      detail: `eventType must be one of ${ALLOWED_EVENT_TYPES.join(', ')}.`,
    };
  }
  const eventType = raw.eventType;

  if (typeof raw.eventKey !== 'string'
      || raw.eventKey.length === 0
      || raw.eventKey.length > MAX_EVENT_KEY_LEN
      || !EVENT_KEY_RE.test(raw.eventKey)) {
    return {
      ok: false,
      code: 'INVALID_EVENT_KEY',
      detail: `eventKey must be 1..${MAX_EVENT_KEY_LEN} chars matching [A-Za-z0-9_-].`,
    };
  }
  const eventKey = raw.eventKey;

  if (typeof raw.eventLabel !== 'string'
      || raw.eventLabel.length === 0
      || raw.eventLabel.length > MAX_LABEL_LEN) {
    return {
      ok: false,
      code: 'INVALID_EVENT_LABEL',
      detail: 'eventLabel must be a non-empty string.',
    };
  }
  let eventLabel = raw.eventLabel;   // W1314 — an old title name is rewritten to the current one

  if (typeof raw.clientEventId !== 'string'
      || raw.clientEventId.length === 0
      || raw.clientEventId.length > MAX_CLIENT_EVENT_ID
      || !CLIENT_EVENT_ID_RE.test(raw.clientEventId)) {
    return {
      ok: false,
      code: 'INVALID_CLIENT_EVENT_ID',
      detail: `clientEventId must be 1..${MAX_CLIENT_EVENT_ID} chars matching [A-Za-z0-9_:\\-].`,
    };
  }
  const clientEventId = raw.clientEventId;

  if (typeof raw.clientCreatedAt !== 'string') {
    return {
      ok: false,
      code: 'INVALID_CLIENT_CREATED_AT',
      detail: 'clientCreatedAt must be an ISO string.',
    };
  }
  const ts = Date.parse(raw.clientCreatedAt);
  if (!Number.isFinite(ts)) {
    return {
      ok: false,
      code: 'INVALID_CLIENT_CREATED_AT',
      detail: 'clientCreatedAt must be a valid ISO timestamp.',
    };
  }
  if (now - ts > STALE_MAX_AGE_MS) {
    return {
      ok: false,
      code: 'EVENT_STALE',
      detail: 'clientCreatedAt is older than 7 days.',
    };
  }
  if (ts - now > FUTURE_MAX_SKEW_MS) {
    return {
      ok: false,
      code: 'EVENT_FUTURE',
      detail: 'clientCreatedAt is more than 5 minutes in the future.',
    };
  }
  const clientCreatedAt = raw.clientCreatedAt;

  // Per-type label + value + rarity validation.
  let eventValue: number | null = null;
  let rarity: string | null = null;

  if (eventType === 'boss_kill') {
    if (!RE_BOSS_KILL_LABEL.test(eventLabel) || eventLabel.length > BOSS_KILL_LABEL_MAX) {
      return { ok: false, code: 'INVALID_EVENT_LABEL', detail: 'boss_kill label must match "defeated <bossName>".' };
    }
    if (!isInt(raw.eventValue, 1, BOSS_KILL_COUNT_MAX)) {
      return { ok: false, code: 'INVALID_EVENT_VALUE', detail: `boss_kill eventValue must be integer in [1, ${BOSS_KILL_COUNT_MAX}].` };
    }
    eventValue = raw.eventValue;
    if (typeof raw.rarity !== 'string' || !(ALLOWED_BOSS_RANKS as readonly string[]).includes(raw.rarity)) {
      return { ok: false, code: 'INVALID_RARITY', detail: 'boss_kill rarity must be one of E, D, C, B, A, S, S+.' };
    }
    rarity = raw.rarity;
  } else if (eventType === 'shadow_drop') {
    // W1093 — every field pinned: the key is a solo boss id (W1118), the label is that boss's name,
    // the clientEventId is "shadow:<bossId>", nothing else rides.
    if (!Object.prototype.hasOwnProperty.call(SHADOW_BOSS_NAMES, eventKey)) {
      return { ok: false, code: 'INVALID_EVENT_KEY', detail: 'shadow_drop eventKey must be a solo boss id.' };
    }
    if (eventLabel !== 'claimed the Shadow of ' + SHADOW_BOSS_NAMES[eventKey]) {
      return { ok: false, code: 'INVALID_EVENT_LABEL', detail: 'shadow_drop label must be "claimed the Shadow of <bossName>".' };
    }
    if (clientEventId !== 'shadow:' + eventKey) {
      return { ok: false, code: 'INVALID_CLIENT_EVENT_ID', detail: 'shadow_drop clientEventId must be "shadow:<bossId>".' };
    }
    if (raw.eventValue !== undefined && raw.eventValue !== null) {
      return { ok: false, code: 'INVALID_EVENT_VALUE', detail: 'shadow_drop eventValue must be null.' };
    }
    eventValue = null;
    if (raw.rarity !== undefined && raw.rarity !== null) {
      return { ok: false, code: 'INVALID_RARITY', detail: 'shadow_drop rarity must be null.' };
    }
    rarity = null;
  } else if (eventType === 'mythic_drop') {
    // W1229 — every field pinned to the weapon: the key is a mythic id, the label is its name.
    if (!Object.prototype.hasOwnProperty.call(MYTHIC_DROP_NAMES, eventKey)) {
      return { ok: false, code: 'INVALID_EVENT_KEY', detail: 'mythic_drop eventKey must be a mythic weapon id.' };
    }
    if (eventLabel !== 'found ' + MYTHIC_DROP_NAMES[eventKey]) {
      return { ok: false, code: 'INVALID_EVENT_LABEL', detail: 'mythic_drop label must be "found <weapon name>".' };
    }
    if (!RE_MYTHIC_DROP_CID.test(clientEventId)) {
      return { ok: false, code: 'INVALID_CLIENT_EVENT_ID', detail: 'mythic_drop clientEventId must be "mythic:<nonce>".' };
    }
    if (raw.eventValue !== undefined && raw.eventValue !== null) {
      return { ok: false, code: 'INVALID_EVENT_VALUE', detail: 'mythic_drop eventValue must be null.' };
    }
    eventValue = null;
    if (raw.rarity !== undefined && raw.rarity !== null) {
      return { ok: false, code: 'INVALID_RARITY', detail: 'mythic_drop rarity must be null.' };
    }
    rarity = null;
  } else if (eventType === 'rank_up') {
    if (!RE_RANK_UP_LABEL.test(eventLabel)) {
      return { ok: false, code: 'INVALID_EVENT_LABEL', detail: 'rank_up label must match "reached <tier>[ <division>]".' };
    }
    if (raw.eventValue === null || raw.eventValue === undefined) {
      eventValue = null;
    } else if (isInt(raw.eventValue, 0, RANK_SORT_VALUE_MAX)) {
      eventValue = raw.eventValue;
    } else {
      return { ok: false, code: 'INVALID_EVENT_VALUE', detail: `rank_up eventValue must be null or integer in [0, ${RANK_SORT_VALUE_MAX}].` };
    }
    if (raw.rarity !== undefined && raw.rarity !== null) {
      return { ok: false, code: 'INVALID_RARITY', detail: 'rank_up rarity must be null.' };
    }
    rarity = null;
  } else if (eventType === 'step_milestone_bucket') {
    if (!RE_STEP_BUCKET_LABEL.test(eventLabel)) {
      return { ok: false, code: 'INVALID_EVENT_LABEL', detail: 'step_milestone_bucket label must match the bucket allowlist.' };
    }
    if (!isInt(raw.eventValue, 10000, 100000) || !ALLOWED_STEP_BUCKETS.has(raw.eventValue)) {
      return { ok: false, code: 'INVALID_EVENT_VALUE', detail: 'step_milestone_bucket eventValue must be one of the allowlisted bucket integers.' };
    }
    eventValue = raw.eventValue;
    if (raw.rarity !== undefined && raw.rarity !== null) {
      return { ok: false, code: 'INVALID_RARITY', detail: 'step_milestone_bucket rarity must be null.' };
    }
    rarity = null;
  } else if (eventType === 'ultra_rare_drop') {
    // v3 Phase 1z.223A — ultra_rare_drop. Strict allowlist with
    // ZERO degrees of freedom on label or key. The whole point
    // of this event is "something rare just happened" without
    // revealing what. eventKey, eventLabel, and rarity are
    // fully fixed; eventValue must be null. The client can
    // only vary the clientEventId (for idempotency) and the
    // clientCreatedAt timestamp.
    if (eventLabel !== ULTRA_RARE_DROP_LABEL) {
      return {
        ok: false,
        code: 'INVALID_EVENT_LABEL',
        detail: `ultra_rare_drop label must be exactly "${ULTRA_RARE_DROP_LABEL}".`,
      };
    }
    if (eventKey !== ULTRA_RARE_DROP_KEY) {
      return {
        ok: false,
        code: 'INVALID_EVENT_KEY',
        detail: `ultra_rare_drop eventKey must be exactly "${ULTRA_RARE_DROP_KEY}".`,
      };
    }
    if (raw.eventValue !== undefined && raw.eventValue !== null) {
      return {
        ok: false,
        code: 'INVALID_EVENT_VALUE',
        detail: 'ultra_rare_drop eventValue must be null.',
      };
    }
    eventValue = null;
    if (raw.rarity !== undefined && raw.rarity !== null) {
      return {
        ok: false,
        code: 'INVALID_RARITY',
        detail: 'ultra_rare_drop rarity must be null.',
      };
    }
    rarity = null;
  } else if (eventType === 'rare_item_drop') {
    // v3 Phase 1z.226A — rare-tier item drop. Same posture as
    // ultra_rare_drop: every field hard-pinned. Card identity is
    // never accepted. Intentionally distinct from the local
    // `card_drop` event type (which carries the card name and
    // remains rejected forever via INVALID_EVENT_TYPE above).
    if (eventLabel !== RARE_ITEM_DROP_LABEL) {
      return {
        ok: false,
        code: 'INVALID_EVENT_LABEL',
        detail: `rare_item_drop label must be exactly "${RARE_ITEM_DROP_LABEL}".`,
      };
    }
    if (eventKey !== RARE_ITEM_DROP_KEY) {
      return {
        ok: false,
        code: 'INVALID_EVENT_KEY',
        detail: `rare_item_drop eventKey must be exactly "${RARE_ITEM_DROP_KEY}".`,
      };
    }
    // W1307 — null, or the souls a rare past its cap sold for.
    if (raw.eventValue === undefined || raw.eventValue === null) {
      eventValue = null;
    } else if (isInt(raw.eventValue, 1, RARE_ITEM_SOLD_SOULS_MAX)) {
      eventValue = raw.eventValue;
    } else {
      return {
        ok: false,
        code: 'INVALID_EVENT_VALUE',
        detail: `rare_item_drop eventValue must be null or the souls it sold for (1..${RARE_ITEM_SOLD_SOULS_MAX}).`,
      };
    }
    if (raw.rarity !== undefined && raw.rarity !== null) {
      return {
        ok: false,
        code: 'INVALID_RARITY',
        detail: 'rare_item_drop rarity must be null.',
      };
    }
    rarity = null;
  } else if (eventType === 'step_100k_club_unlocked') {
    // v3 Phase 1z.226A — one-shot accolade unlock event. Label
    // and key are hard-pinned. eventValue must equal the
    // canonical 100,000 marker so the value cannot be smuggled
    // to disclose actual step counts.
    if (eventLabel !== STEP_100K_CLUB_LABEL) {
      return {
        ok: false,
        code: 'INVALID_EVENT_LABEL',
        detail: `step_100k_club_unlocked label must be exactly "${STEP_100K_CLUB_LABEL}".`,
      };
    }
    if (eventKey !== STEP_100K_CLUB_KEY) {
      return {
        ok: false,
        code: 'INVALID_EVENT_KEY',
        detail: `step_100k_club_unlocked eventKey must be exactly "${STEP_100K_CLUB_KEY}".`,
      };
    }
    if (raw.eventValue !== STEP_100K_CLUB_VALUE) {
      return {
        ok: false,
        code: 'INVALID_EVENT_VALUE',
        detail: `step_100k_club_unlocked eventValue must equal ${STEP_100K_CLUB_VALUE}.`,
      };
    }
    eventValue = STEP_100K_CLUB_VALUE;
    if (raw.rarity !== undefined && raw.rarity !== null) {
      return {
        ok: false,
        code: 'INVALID_RARITY',
        detail: 'step_100k_club_unlocked rarity must be null.',
      };
    }
    rarity = null;
  } else if (eventType === 'verified_streak') {
    // v3 Phase 1z.226A — verified_streak. Band must be in
    // {7,14,30,100,365}; label / key / value are cross-checked
    // so the trio is internally consistent. No habit name, no
    // habit category, no completion detail accepted.
    // v3 Phase 1z.256 — promoted from fallthrough `else` to an
    // explicit branch so the three new HealthKit-backed types
    // below can each own their own validation block.
    if (!isInt(raw.eventValue, 7, 365) || !VERIFIED_STREAK_BANDS.has(raw.eventValue)) {
      return {
        ok: false,
        code: 'INVALID_EVENT_VALUE',
        detail: 'verified_streak eventValue must be one of 7, 14, 30, 100, 365.',
      };
    }
    const band = raw.eventValue;
    const expectedLabel = VERIFIED_STREAK_LABEL_FOR_BAND[band];
    if (eventLabel !== expectedLabel) {
      return {
        ok: false,
        code: 'INVALID_EVENT_LABEL',
        detail: `verified_streak label must be exactly "${expectedLabel}" for eventValue ${band}.`,
      };
    }
    const expectedKey = VERIFIED_STREAK_KEY_FOR_BAND[band];
    if (eventKey !== expectedKey) {
      return {
        ok: false,
        code: 'INVALID_EVENT_KEY',
        detail: `verified_streak eventKey must be exactly "${expectedKey}" for eventValue ${band}.`,
      };
    }
    eventValue = band;
    if (raw.rarity !== undefined && raw.rarity !== null) {
      return {
        ok: false,
        code: 'INVALID_RARITY',
        detail: 'verified_streak rarity must be null.',
      };
    }
    rarity = null;
  } else if (eventType === 'verified_workout') {
    // v3 Phase 1z.256 — verified workout. Label hard-pinned; key
    // is date-scoped so the feed is naturally capped at one per
    // day per user. eventValue and rarity must be null. Unknown
    // extra fields on the payload (workoutType, calories,
    // heartRate, distance, pace, location, duration) are
    // silently dropped by the validator — the test suite locks
    // that behavior in for the known HealthKit smuggling
    // vectors.
    if (eventLabel !== VERIFIED_WORKOUT_LABEL) {
      return {
        ok: false,
        code: 'INVALID_EVENT_LABEL',
        detail: `verified_workout label must be exactly "${VERIFIED_WORKOUT_LABEL}".`,
      };
    }
    if (!RE_VERIFIED_WORKOUT_KEY.test(eventKey)) {
      return {
        ok: false,
        code: 'INVALID_EVENT_KEY',
        detail: 'verified_workout eventKey must match "verified_workout:<YYYY-MM-DD>".',
      };
    }
    if (raw.eventValue !== undefined && raw.eventValue !== null) {
      return {
        ok: false,
        code: 'INVALID_EVENT_VALUE',
        detail: 'verified_workout eventValue must be null.',
      };
    }
    eventValue = null;
    if (raw.rarity !== undefined && raw.rarity !== null) {
      return {
        ok: false,
        code: 'INVALID_RARITY',
        detail: 'verified_workout rarity must be null.',
      };
    }
    rarity = null;
  } else if (eventType === 'verified_sleep_7h') {
    // v3 Phase 1z.256 — verified sleep ≥ 7 hours. Threshold is
    // encoded in the eventType + label; eventValue MUST be null
    // so raw sleep duration, sleep score, bedtime/wake time,
    // or sleep stages can never appear on the public surface.
    // Unknown extra fields (sleepHours, asleepHours, sleepScore,
    // bedtime, wakeTime, sleepStages, deepSleep, remSleep) are
    // silently dropped by the validator — tests lock this in.
    if (eventLabel !== VERIFIED_SLEEP_7H_LABEL) {
      return {
        ok: false,
        code: 'INVALID_EVENT_LABEL',
        detail: `verified_sleep_7h label must be exactly "${VERIFIED_SLEEP_7H_LABEL}".`,
      };
    }
    if (!RE_VERIFIED_SLEEP_7H_KEY.test(eventKey)) {
      return {
        ok: false,
        code: 'INVALID_EVENT_KEY',
        detail: 'verified_sleep_7h eventKey must match "verified_sleep_7h:<YYYY-MM-DD>".',
      };
    }
    if (raw.eventValue !== undefined && raw.eventValue !== null) {
      return {
        ok: false,
        code: 'INVALID_EVENT_VALUE',
        detail: 'verified_sleep_7h eventValue must be null.',
      };
    }
    eventValue = null;
    if (raw.rarity !== undefined && raw.rarity !== null) {
      return {
        ok: false,
        code: 'INVALID_RARITY',
        detail: 'verified_sleep_7h rarity must be null.',
      };
    }
    rarity = null;
  } else if (eventType === 'flights_milestone_bucket') {
    // v3 Phase 1z.256 — flights_milestone_bucket (W258: was the chain's
    // terminal else-fallthrough; made explicit when arena_title_earned
    // joined the allowlist). Bucket must be one of
    // {10,25,50,100}; label / key / value are cross-checked so
    // the trio is internally consistent. Exact non-bucket
    // flights values are rejected.
    if (!isInt(raw.eventValue, 10, 100) || !FLIGHTS_BUCKET_VALUES.has(raw.eventValue)) {
      return {
        ok: false,
        code: 'INVALID_EVENT_VALUE',
        detail: 'flights_milestone_bucket eventValue must be one of 10, 25, 50, 100.',
      };
    }
    const bucket = raw.eventValue;
    if (!RE_FLIGHTS_BUCKET_LABEL.test(eventLabel)) {
      return {
        ok: false,
        code: 'INVALID_EVENT_LABEL',
        detail: 'flights_milestone_bucket label must match "climbed <N> flights today" for N in {10,25,50,100}.',
      };
    }
    if (!RE_FLIGHTS_BUCKET_KEY.test(eventKey)) {
      return {
        ok: false,
        code: 'INVALID_EVENT_KEY',
        detail: 'flights_milestone_bucket eventKey must match "flights_milestone_bucket:<YYYY-MM-DD>:<bucket>".',
      };
    }
    // Cross-check that label bucket, key bucket, and eventValue
    // all agree. Without this, a client could publish a "100
    // flights" label while binding eventValue=10 and the row
    // would order incorrectly in any future leaderboard derived
    // from the feed.
    const labelBucket = parseInt((eventLabel.match(/^climbed (\d+) flights today$/) ?? [, ''])[1] || '0', 10);
    const keyBucket = parseInt((eventKey.match(/:(\d+)$/) ?? [, ''])[1] || '0', 10);
    if (labelBucket !== bucket || keyBucket !== bucket) {
      return {
        ok: false,
        code: 'INVALID_EVENT_VALUE',
        detail: 'flights_milestone_bucket label / key / eventValue bucket must all agree.',
      };
    }
    eventValue = bucket;
    if (raw.rarity !== undefined && raw.rarity !== null) {
      return {
        ok: false,
        code: 'INVALID_RARITY',
        detail: 'flights_milestone_bucket rarity must be null.',
      };
    }
    rarity = null;
  } else if (eventType === 'arena_title_earned') {
    // W258 — Arena title earned. Strictest posture: the eventKey must be one
    // of the 14 known title ids, the label must equal the server-known
    // 'earned the title "<name>"' for THAT id (tamper-proof — no free text),
    // and the clientEventId is pinned to "arena_title:<id>" so the
    // UNIQUE(user_id, client_event_id) constraint makes every title a
    // once-ever announcement per user (re-clears / soft resets stay silent).
    const titleName = ARENA_TITLE_LABELS[eventKey];
    if (!titleName) {
      return {
        ok: false,
        code: 'INVALID_EVENT_KEY',
        detail: 'arena_title_earned eventKey must be a known Arena title id.',
      };
    }
    const expectedLabel = 'earned the title "' + titleName + '"';
    const oldNames = ARENA_TITLE_OLD_NAMES[eventKey] || [];
    if (oldNames.some((n) => eventLabel === 'earned the title "' + n + '"')) eventLabel = expectedLabel;
    if (eventLabel !== expectedLabel) {
      return {
        ok: false,
        code: 'INVALID_EVENT_LABEL',
        detail: 'arena_title_earned label must exactly match the title id.',
      };
    }
    // W1532 — the two halves of a pair (HIM. / HER.) share one id, so the feed hears the pair once, as the one first worn
    const pairOf = ARENA_TITLE_PAIRS[eventKey];
    if (clientEventId !== 'arena_title:' + (pairOf || eventKey)) {
      return {
        ok: false,
        code: 'INVALID_CLIENT_EVENT_ID',
        detail: 'arena_title_earned clientEventId must be "arena_title:<id>".',
      };
    }
    if (raw.eventValue !== undefined && raw.eventValue !== null) {
      return {
        ok: false,
        code: 'INVALID_EVENT_VALUE',
        detail: 'arena_title_earned eventValue must be null.',
      };
    }
    eventValue = null;
    if (raw.rarity !== undefined && raw.rarity !== null) {
      return {
        ok: false,
        code: 'INVALID_RARITY',
        detail: 'arena_title_earned rarity must be null.',
      };
    }
    rarity = null;
  } else if (eventType === 'perfect_day') {
    // W469 — Perfect Day streak milestone. Band-keyed like verified_streak
    // (eventValue carries the milestone day; label + key cross-checked so the
    // trio is internally consistent), with the arena_title posture of pinning
    // clientEventId to "perfect_day:<band>" so the UNIQUE(user_id,
    // client_event_id) constraint makes each band a once-ever announcement per
    // user. No habit name / category / completion detail is ever accepted.
    if (!isInt(raw.eventValue, 7, 100) || !PERFECT_DAY_BANDS.has(raw.eventValue)) {
      return {
        ok: false,
        code: 'INVALID_EVENT_VALUE',
        detail: 'perfect_day eventValue must be one of 7, 14, 21, 30, 60, 100.',
      };
    }
    const band = raw.eventValue;
    const expectedLabel = PERFECT_DAY_LABEL_FOR_BAND[band];
    if (eventLabel !== expectedLabel) {
      return {
        ok: false,
        code: 'INVALID_EVENT_LABEL',
        detail: `perfect_day label must be exactly "${expectedLabel}" for eventValue ${band}.`,
      };
    }
    const expectedKey = PERFECT_DAY_KEY_FOR_BAND[band];
    if (eventKey !== expectedKey) {
      return {
        ok: false,
        code: 'INVALID_EVENT_KEY',
        detail: `perfect_day eventKey must be exactly "${expectedKey}" for eventValue ${band}.`,
      };
    }
    if (clientEventId !== expectedKey) {
      return {
        ok: false,
        code: 'INVALID_CLIENT_EVENT_ID',
        detail: 'perfect_day clientEventId must be "perfect_day:<band>".',
      };
    }
    eventValue = band;
    if (raw.rarity !== undefined && raw.rarity !== null) {
      return {
        ok: false,
        code: 'INVALID_RARITY',
        detail: 'perfect_day rarity must be null.',
      };
    }
    rarity = null;
  }

  return {
    ok: true,
    value: {
      eventType,
      eventKey,
      eventLabel,
      eventValue,
      rarity,
      clientEventId,
      clientCreatedAt,
    },
  };
}

export async function handlePublicAchievementEventsPost(
  request: Request,
  env: Env,
  session: SessionPayload,
): Promise<Response> {
  const rl = await env.RL_PUBLIC_EVENTS_WRITE.limit({ key: session.userId });
  if (!rl.success) {
    return jsonError(429, 'RATE_LIMITED', 'Too many public event submissions. Try again in a minute.');
  }

  let body: PostBody;
  try {
    body = (await request.json()) as PostBody;
  } catch {
    return jsonError(400, 'INVALID_BODY', 'Request body must be valid JSON.');
  }
  if (!body || !Array.isArray(body.events)) {
    return jsonError(400, 'INVALID_BODY', 'Body must be { events: [...] }.');
  }
  const rawEvents = body.events as RawEvent[];
  if (rawEvents.length < MIN_BATCH_SIZE || rawEvents.length > MAX_BATCH_SIZE) {
    return jsonError(400, 'INVALID_BATCH_SIZE', `events must contain between ${MIN_BATCH_SIZE} and ${MAX_BATCH_SIZE} entries.`);
  }

  const now = Date.now();
  const valid: ValidEvent[] = [];
  for (let i = 0; i < rawEvents.length; i++) {
    const check = validateEvent(rawEvents[i] ?? {}, now);
    if (!check.ok) {
      return jsonError(400, check.code, `events[${i}]: ${check.detail}`);
    }
    valid.push(check.value);
  }

  // W1076 — the daily allowance (idx_pae_user_time). Events past it are acknowledged as
  // duplicates so the client clears its queue instead of re-sending them.
  const todayRow = await env.DB.prepare(
    'SELECT COUNT(*) AS n FROM public_achievement_events WHERE user_id = ? AND server_created_at > ?',
  ).bind(session.userId, now - 86_400_000).first<{ n: number }>();
  let room = Math.max(0, EVENTS_PER_USER_PER_DAY - (Number(todayRow?.n) || 0));

  // Insert one row per valid event with ON CONFLICT DO NOTHING.
  // Duplicates (same user_id + client_event_id) collapse silently
  // and count toward duplicateCount; new rows count toward
  // insertedCount. metadata_json stored as NULL in v1.
  let insertedCount = 0;
  let duplicateCount = 0;
  for (const ev of valid) {
    // W1199 — the server announces the 100K Step Club itself, once the week is official (fame-posts.ts);
    // a phone's own post is acknowledged and dropped, so old builds stop retrying it.
    if (ev.eventType === 'step_100k_club_unlocked') { duplicateCount++; continue; }
    if (room <= 0) { duplicateCount++; continue; }
    room -= 1;
    const id = crypto.randomUUID();
    const result = await env.DB.prepare(
      `INSERT INTO public_achievement_events (
          id, user_id, event_type, event_key, event_label,
          event_value, rarity,
          client_event_id, client_created_at, server_created_at,
          metadata_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
        ON CONFLICT(user_id, client_event_id) DO NOTHING`,
    )
      .bind(
        id,
        session.userId,
        ev.eventType,
        ev.eventKey,
        ev.eventLabel,
        ev.eventValue,
        ev.rarity,
        ev.clientEventId,
        ev.clientCreatedAt,
        now,
      )
      .run();
    const changes = (result.meta && typeof result.meta.changes === 'number') ? result.meta.changes : 0;
    if (changes > 0) insertedCount++;
    else duplicateCount++;
  }

  // W1076 — the age prune, on a sample of submits.
  if (insertedCount > 0 && _sample.roll() * EVENTS_PRUNE_ONE_IN < 1) {
    try {
      // W1565 — workout days and 7-hour nights stay: the Phoenix Monk, the Star Judge and the Star Palace count them all
      await env.DB.prepare("DELETE FROM public_achievement_events WHERE server_created_at < ? AND event_type NOT IN ('verified_workout', 'verified_sleep_7h')")
        .bind(now - EVENTS_RETENTION_MS).run();
    } catch (err) {
      console.error('public-achievement-events prune failed:', err);
    }
  }

  return jsonOk({
    ok: true,
    insertedCount,
    duplicateCount,
  });
}

interface FeedRow {
  id: string;
  user_id: string;
  event_type: string;
  event_key: string;
  event_label: string;
  event_value: number | null;
  rarity: string | null;
  server_created_at: number;
  alias: string;
  rank_label: string | null;
  // W389 — the hunter's sticky-MAX Ascent floor (floor_best best_value), used to
  // suppress floor-contradicting 'earned the title' orphans. Null = no floor row.
  floor_best: number | null;
}

/** The feed's public shape: nothing that names an account (no user_id, no client_event_id). */
function toEvents(rows: FeedRow[], strangerIds: Set<string>) {
  return rows
    // W389 — drop floor-contradicting 'earned the title' orphans: a write-once
    // arena_title_earned event whose required Ascent floor exceeds the hunter's
    // current floor_best (e.g. a reinstall / multi-device desync — the exact
    // case where a floor-2 hunter's feed claimed "earned the title Contender",
    // floor 5). Keeps the guild feed consistent with the profile's BEST FLOOR.
    // Only the current rt_* ladder is gated; unknown/legacy ids fail open.
    .filter((r) => {
      if (r.event_type !== 'arena_title_earned') return true;
      const need = ARENA_TITLE_FLOORS[r.event_key];
      if (need === undefined) return true;
      return Number(r.floor_best ?? 0) >= need;
    })
    .map(r => ({
    id:          r.id,
    // user_id is INTENTIONALLY omitted from the response. The
    // viewer already knows their friends; surfacing user_id adds
    // no UI signal and creates a needless identity-disclosure
    // vector. If a future product surface needs cross-event
    // grouping per-user, derive a per-user cohort here.
    alias:       r.alias,
    rankLabel:   r.rank_label ?? null,
    eventType:   r.event_type,
    eventKey:    r.event_key,
    eventLabel:  r.event_label,
    eventValue:  r.event_value,
    rarity:      r.rarity,
    createdAt:   new Date(r.server_created_at).toISOString(),
    ...(strangerIds.has(r.id) ? { stranger: true } : {}),   // W1220
  }));
}

// W1692 (owner 2026-12-29: "since I am the developer I want to see the userbase and I want to have access to all user activity
// in my feed", then "add that everyone's activity ONLY to me") — the Everyone tab. The owner row of board_moderators is the
// only key: a moderator, a friend or a changed app gets 403. Read only; the phone asks for whole days of its own clock, so a
// day's count is the whole day. `more` says an older day exists.
const ALL_WINDOW_MAX_MS = 3 * FEED_DAY_MS;
const ALL_ROWS_MAX = 2000;
async function everyonesActivity(url: URL, env: Env, session: SessionPayload): Promise<Response> {
  const me = await env.DB.prepare("SELECT 1 AS ok FROM board_moderators WHERE user_id = ? AND role = 'owner' LIMIT 1").bind(session.userId).first();
  if (!me) return jsonError(403, 'NOT_OWNER', 'Not available.');
  const from = Number(url.searchParams.get('from')), to = Number(url.searchParams.get('to'));
  if (!Number.isInteger(from) || !Number.isInteger(to) || from <= 0 || to <= from || to - from > ALL_WINDOW_MAX_MS) {
    return jsonError(400, 'INVALID_WINDOW', 'from and to must be milliseconds, at most three days apart.');
  }
  const rows = await env.DB.prepare(
    `${FEED_SELECT}
      WHERE e.server_created_at >= ? AND e.server_created_at < ?
        AND u.apple_sub NOT LIKE 'sim_test_%'
        AND NOT (e.client_event_id = 'step_100k_club' AND e.server_created_at >= ${FAME_FROM_MS})
      ORDER BY e.server_created_at DESC
      LIMIT ?`,
  ).bind(from, to, ALL_ROWS_MAX).all<FeedRow>();
  const older = await env.DB.prepare('SELECT 1 AS ok FROM public_achievement_events WHERE server_created_at < ? LIMIT 1').bind(from).first();
  // W1693 (owner 2026-12-29) — the day each of these hunters made their account, by name. In this answer only.
  const made = await env.DB.prepare(
    'SELECT alias, created_at FROM users WHERE id IN (SELECT user_id FROM public_achievement_events WHERE server_created_at >= ? AND server_created_at < ?)',
  ).bind(from, to).all<{ alias: string | null; created_at: number }>();
  const joined: Record<string, number> = {};
  for (const u of made.results ?? []) if (u.alias) joined[u.alias.toLowerCase()] = u.created_at;
  return jsonOk({ ok: true, events: toEvents(rows.results ?? [], new Set()), joined, more: !!older });
}

export async function handleFriendsActivityGet(
  request: Request,
  env: Env,
  session: SessionPayload,
): Promise<Response> {
  const rl = await env.RL_PUBLIC_EVENTS_READ.limit({ key: session.userId });
  if (!rl.success) {
    return jsonError(429, 'RATE_LIMITED', 'Too many activity reads. Try again in a minute.');
  }

  const url = new URL(request.url);
  if (url.searchParams.get('scope') === 'all') return everyonesActivity(url, env, session);   // W1692
  const rawLimit = url.searchParams.get('limit');
  let limit = FEED_DEFAULT_LIMIT;
  if (rawLimit !== null) {
    const parsed = Number.parseInt(rawLimit, 10);
    if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < FEED_MIN_LIMIT || parsed > FEED_MAX_LIMIT) {
      return jsonError(400, 'INVALID_LIMIT', `limit must be an integer in [${FEED_MIN_LIMIT}, ${FEED_MAX_LIMIT}].`);
    }
    limit = parsed;
  }

  // Friend scope: accepted-friend IDs union'd with the viewer's
  // own user_id. This produces a "your guild's recent activity"
  // feed (viewer + accepted friends) rather than "strangers'
  // activity." Self inclusion keeps solo users from seeing an
  // empty feed.
  //
  // The JOIN against users + public_profile_summary picks up the
  // friend's current alias and (optional) rankLabel so the
  // client renders in one roundtrip. rank_points + metadata_json
  // are never selected.
  // W1306 — two windows in one read: every event of the last 24 hours (up to the safety cap), then the newest `limit`
  // events before that. Same friend scope in both; the rows are merged and re-sorted below.
  const FEED_SCOPE = `(e.user_id = ?
         OR e.user_id IN (
             SELECT CASE WHEN f.requester_user_id = ?
                         THEN f.recipient_user_id
                         ELSE f.requester_user_id END
               FROM friends f
              WHERE f.status = 'accepted'
                AND (f.requester_user_id = ? OR f.recipient_user_id = ?)
           ))
        AND NOT (e.client_event_id = 'step_100k_club' AND e.server_created_at >= ${FAME_FROM_MS})`;
  const dayFrom = Date.now() - FEED_DAY_MS;
  const results = await env.DB.prepare(
    `SELECT * FROM (${FEED_SELECT}
      WHERE ${FEED_SCOPE}
        AND e.server_created_at > ?
      ORDER BY e.server_created_at DESC
      LIMIT ?)
     UNION ALL
     SELECT * FROM (${FEED_SELECT}
      WHERE ${FEED_SCOPE}
        AND e.server_created_at > ? AND e.server_created_at <= ?
      ORDER BY e.server_created_at DESC
      LIMIT ?)`,
  )
    .bind(
      session.userId, session.userId, session.userId, session.userId,
      dayFrom,
      FEED_DAY_MAX,
      session.userId, session.userId, session.userId, session.userId,
      Date.now() - FEED_LOOKBACK_MS,
      dayFrom,
      limit,
    )
    .all<FeedRow>();

  // W1118 — owner 2026-10-31: a risen shadow is announced to every hunter, not only friends. A block
  // hides it both ways, as on every other public read, and sims never appear.
  const publicShadows = await env.DB.prepare(
    `${FEED_SELECT}
      WHERE (e.event_type = 'shadow_drop' OR e.client_event_id LIKE 'official:%')   -- W1199 — the record books reach everyone
        AND e.server_created_at > ?
        AND u.apple_sub NOT LIKE 'sim_test_%'
        AND e.user_id NOT IN (SELECT blocked_id FROM board_blocks WHERE blocker_id = ?)
        AND e.user_id NOT IN (SELECT blocker_id FROM board_blocks WHERE blocked_id = ?)
      ORDER BY e.server_created_at DESC
      LIMIT ?`,
  )
    .bind(Date.now() - FEED_LOOKBACK_MS, session.userId, session.userId, FEED_PUBLIC_SHADOWS_MAX)
    .all<FeedRow>();

  // W1229 (owner 2026-11-16: "Make sure mythics have their own announcement as well on hunter
  // activity") — a mythic drop reaches every hunter. W1230 (owner: "I didn't want ultra rares to
  // appear only mythics") — ultra-rares stay friends-only. Only a phone that gives a mythic its own
  // row asks for them (?drops=1).
  let publicDropRows: FeedRow[] = [];
  if (url.searchParams.get('drops') === '1') {
    const publicDrops = await env.DB.prepare(
      `${FEED_SELECT}
        WHERE e.event_type = 'mythic_drop'
          AND e.server_created_at > ?
          AND u.apple_sub NOT LIKE 'sim_test_%'
          AND e.user_id NOT IN (SELECT blocked_id FROM board_blocks WHERE blocker_id = ?)
          AND e.user_id NOT IN (SELECT blocker_id FROM board_blocks WHERE blocked_id = ?)
        ORDER BY e.server_created_at DESC
        LIMIT ?`,
    )
      .bind(Date.now() - FEED_LOOKBACK_MS, session.userId, session.userId, FEED_PUBLIC_DROPS_MAX)
      .all<FeedRow>();
    publicDropRows = publicDrops.results ?? [];
  }

  const friendRows = results.results ?? [];
  const friendIds = new Set(friendRows.map((r) => r.id));
  const publicOnly = (publicShadows.results ?? []).concat(publicDropRows).filter((r) => {
    if (friendIds.has(r.id)) return false;
    friendIds.add(r.id);   // W1229 — a row in both public reads appears once
    return true;
  });
  // W1220 (owner 2026-11-16: "Group up the stranger shadow drop posts in one so that it doesn't flood
  // people's updates") — a public post from someone who is neither the viewer nor an accepted friend
  // carries stranger: true, so the phone can fold strangers' shadows into one row. The friend list is
  // read only when such a post is in the feed.
  const strangerIds = new Set<string>();
  if (publicOnly.some((r) => r.user_id !== session.userId)) {
    const fr = await env.DB.prepare(
      `SELECT CASE WHEN requester_user_id = ?1 THEN recipient_user_id ELSE requester_user_id END AS fid
         FROM friends
        WHERE status = 'accepted' AND (requester_user_id = ?1 OR recipient_user_id = ?1)`,
    ).bind(session.userId).all<{ fid: string }>();
    const friends = new Set((fr.results ?? []).map((r) => r.fid));
    for (const r of publicOnly) if (r.user_id !== session.userId && !friends.has(r.user_id)) strangerIds.add(r.id);
  }
  const rows = friendRows
    .concat(publicOnly)
    .sort((a, b) => b.server_created_at - a.server_created_at);
  const events = toEvents(rows, strangerIds);

  // W913 — LIKES: count, whether the caller liked it, and the first likers'
  // aliases (oldest first) so "multiple people like a person's achievement"
  // is visible in one roundtrip.
  // W921 — your OWN feats carry every liker (up to LIKERS_OWN_MAX) plus the
  // newest like's time, so the client can show "who liked this" and mark the
  // ones you have not seen yet. Friends' feats keep the short list.
  const ownIds = new Set(rows.filter((r) => r.user_id === session.userId).map((r) => r.id));
  const likeInfo = await feedLikes(env, session.userId, events.map((e) => e.id), ownIds);
  const out = events.map((e) => {
    const l = likeInfo.get(e.id);
    return { ...e, likes: l ? l.n : 0, liked: !!(l && l.mine), likers: l ? l.likers : [], likedAt: l ? l.latest : null };
  });
  return jsonOk({ ok: true, events: out });
}

interface LikeAgg { n: number; mine: boolean; likers: string[]; latest: number | null }
const LIKERS_MAX = 3;
const LIKERS_OWN_MAX = 12;   // W921

async function feedLikes(env: Env, userId: string, ids: string[], ownIds?: Set<string>): Promise<Map<string, LikeAgg>> {
  const out = new Map<string, LikeAgg>();
  if (!ids.length) return out;
  // W1306 — a whole day of feats can pass D1's 100-bind limit: read the likes in chunks (oldest like first in each,
  // and one event's likes always sit in one chunk, so the order per event holds).
  const likeRows: Array<{ event_id: string; user_id: string; alias: string; created_at?: number }> = [];
  for (let i = 0; i < ids.length; i += LIKES_IDS_PER_QUERY) {
    const part = ids.slice(i, i + LIKES_IDS_PER_QUERY);
    const rows = await env.DB.prepare(
      `SELECT l.event_id AS event_id, l.user_id AS user_id, u.alias AS alias, l.created_at AS created_at
         FROM feed_likes l
         JOIN users u ON u.id = l.user_id
        WHERE l.event_id IN (${part.map(() => '?').join(',')})
        ORDER BY l.created_at ASC`,
    ).bind(...part).all<{ event_id: string; user_id: string; alias: string; created_at?: number }>();
    for (const r of rows.results ?? []) likeRows.push(r);
  }
  for (const r of likeRows) {
    const agg = out.get(r.event_id) || { n: 0, mine: false, likers: [], latest: null };
    agg.n += 1;
    if (r.user_id === userId) agg.mine = true;
    const cap = ownIds && ownIds.has(r.event_id) ? LIKERS_OWN_MAX : LIKERS_MAX;
    if (agg.likers.length < cap) agg.likers.push(r.alias);
    const at = Number(r.created_at);
    if (Number.isFinite(at) && at > 0 && (agg.latest === null || at > agg.latest)) agg.latest = at;
    out.set(r.event_id, agg);
  }
  return out;
}

/**
 * W913 — POST /v1/friends/activity/:id/like — toggle the caller's LIKE on a
 * friend's public achievement event. Only events inside the caller's feed
 * scope (an accepted friend's, or W1118 any unblocked hunter's shadow) can be
 * liked; your own feats cannot. W1231 (owner 2026-11-17, a stranger's Hall of
 * Fame post answered "That feat is not in your feed anymore"): the scope is the
 * feed's public read, so the official:% record-book posts (W1199) are likeable.
 */
export async function handleFeedLikePost(
  _request: Request,
  env: Env,
  session: SessionPayload,
  eventId: string,
): Promise<Response> {
  const rl = await env.RL_PUBLIC_EVENTS_WRITE.limit({ key: session.userId });
  if (!rl.success) return jsonError(429, 'RATE_LIMITED', 'Too many likes. Try again in a minute.');
  const ev = await env.DB.prepare(
    `SELECT e.id AS id, e.user_id AS user_id
       FROM public_achievement_events e
      WHERE e.id = ?
        AND (e.user_id IN (
             SELECT CASE WHEN f.requester_user_id = ?
                         THEN f.recipient_user_id
                         ELSE f.requester_user_id END
               FROM friends f
              WHERE f.status = 'accepted'
                AND (f.requester_user_id = ? OR f.recipient_user_id = ?)
           )
         OR ((e.event_type IN ('shadow_drop', 'mythic_drop') OR e.client_event_id LIKE 'official:%')   -- W1229/W1230 + W1231: every hunter sees these, the record books (W1199) too
             AND e.user_id NOT IN (SELECT blocked_id FROM board_blocks WHERE blocker_id = ?)
             AND e.user_id NOT IN (SELECT blocker_id FROM board_blocks WHERE blocked_id = ?)))
      LIMIT 1`,
  ).bind(eventId, session.userId, session.userId, session.userId, session.userId, session.userId).first<{ id: string; user_id: string }>();
  if (!ev) return jsonError(404, 'NOT_FOUND', 'No such feat in your feed.');
  if (ev.user_id === session.userId) return jsonError(400, 'SELF_LIKE', 'You cannot like your own feat.');
  const ins = await env.DB.prepare('INSERT OR IGNORE INTO feed_likes (event_id, user_id, created_at) VALUES (?, ?, ?)')
    .bind(eventId, session.userId, Date.now()).run();
  let liked = true;
  if (!(ins.meta && ins.meta.changes)) {
    await env.DB.prepare('DELETE FROM feed_likes WHERE event_id = ? AND user_id = ?').bind(eventId, session.userId).run();
    liked = false;
  }
  const info = await feedLikes(env, session.userId, [eventId]);
  const agg = info.get(eventId);
  return jsonOk({ ok: true, liked, likes: agg ? agg.n : 0, likers: agg ? agg.likers : [] });
}
