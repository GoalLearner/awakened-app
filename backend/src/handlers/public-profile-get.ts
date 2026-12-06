/**
 * GET /v1/users/:alias/profile — public profile card data (W-next).
 *
 * Returns the bundle the tap-a-name profile card renders, for ANY user by
 * alias (case-insensitive): rank, power, avatar, equipped title, boss kills,
 * ultra-rare drops, verified streak, avg steps/day (latest week ÷ 7), and
 * best Ascent floor. All already-public or cosmetic — exact rank_points (XP)
 * is deliberately NOT selected, matching the friends-read privacy line.
 *
 * Data is client-authoritative (same trust model as the leaderboard/titles).
 * 404 when no user owns that alias. Sim bots have no row here — the client
 * synthesizes their card from bot personality instead of calling this.
 */
import type { Env } from '../env';
import type { SessionPayload } from '../session-jwt';
import { jsonOk, jsonError } from '../lib/responses';
import { blockedBetween } from './board';

interface ProfileRow {
  board_role?: string | null;   // W912
  user_id?: string;             // W1075 — for the block check
  alias: string;
  rank_label: string | null;
  rank_tier: string | null;
  prestige: number | null;   // W453 — Prestige star count (S+ endgame)
  power: number | null;
  avatar_id: string | null;
  card_bg: string | null;   // W706 — member card background
  card_frame: string | null;   // W1146 — the Wardrobe's frame / ink / aura (null = default)
  card_ink: string | null;
  card_aura: string | null;
  card_title_ink: string | null;   // W1315 — the title's colour (null = its tier colour)
  card_quote?: string | null;      // W1362 — the id of one of the app's quotes (null = none)
  card_pins: string | null;    // W1155 — JSON array of {id, v}, at most two
  founder_seq: number | null;   // W656 — free Founder marker number (null = none)
  arena_title: string | null;
  bosses_slain_total: number | null;
  ultra_rare_drops_total: number | null;
  net_worth?: number | null;   // W1458 — the account's souls value (null = never published)
  verified_streak_label: string | null;
  step_week: number | null;
  avg_steps_per_day: number | null;
  best_floor: number | null;
  club_100k_repeat: number | null;
  club_100k_best: number | null;
  combatant_json: string | null;
  arena_elo: number | null;
  arena_pg: number | null;          // placement_games this season (placed once >= 5)
  arena_above: number | null;       // # of placed hunters above this ELO → global rank = +1
}

const PVP_PLACEMENT_GAMES = 5;      // a hunter is "placed" (shows a rank) once placement_games hits this

// W1155 — the card's pins column is a JSON array of {id, v}; anything else reads as no pins.
function parseCardPins(raw: string | null | undefined): Array<{ id: string; v: number }> | null {
  if (!raw) return null;   // W1158 — NULL = never chose: the client wears the Step Club + Prestige defaults; '[]' = chose none
  try {
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return [];
    const out: Array<{ id: string; v: number }> = [];
    for (const item of arr.slice(0, 2)) {
      const o = (item && typeof item === 'object') ? item as { id?: unknown; v?: unknown } : null;
      if (!o || typeof o.id !== 'string') continue;
      out.push({ id: o.id, v: typeof o.v === 'number' && Number.isFinite(o.v) ? o.v : 0 });
    }
    return out;
  } catch {
    return [];
  }
}

export async function handlePublicProfileGet(
  request: Request,
  env: Env,
  session: SessionPayload,
  alias: string,
): Promise<Response> {
  const rl = await env.RL_FRIENDS_READ.limit({ key: session.userId });
  if (!rl.success) {
    return jsonError(429, 'RATE_LIMITED', 'Too many requests. Slow down.');
  }

  const decoded = (() => { try { return decodeURIComponent(alias); } catch (_) { return alias; } })();
  if (!decoded || decoded.length > 40) {
    return jsonError(400, 'INVALID_ALIAS', 'alias missing or too long.');
  }

  const row = await env.DB.prepare(
    `SELECT u.alias AS alias, u.id AS user_id,
            pps.rank_label AS rank_label, pps.rank_tier AS rank_tier,
            pps.prestige_level AS prestige,
            pps.power AS power, pps.avatar_id AS avatar_id, pps.card_bg AS card_bg, pps.arena_title AS arena_title,
            pps.card_frame AS card_frame, pps.card_ink AS card_ink, pps.card_aura AS card_aura, pps.card_pins AS card_pins, pps.card_title_ink AS card_title_ink, pps.card_quote AS card_quote,
            pps.founder_seq AS founder_seq,
            pps.bosses_slain_total AS bosses_slain_total,
            pps.ultra_rare_drops_total AS ultra_rare_drops_total,
            pps.net_worth AS net_worth,
            pps.verified_streak_label AS verified_streak_label,
            pps.avg_steps_per_day AS avg_steps_per_day,
            pps.combatant_json AS combatant_json,
            (SELECT current_value FROM leaderboard_snapshots
              WHERE user_id = u.id AND metric = 'step_total'
              ORDER BY week_start DESC LIMIT 1) AS step_week,
            (SELECT best_value FROM leaderboard_snapshots
              WHERE user_id = u.id AND metric = 'floor_best' LIMIT 1) AS best_floor,
            (SELECT repeat_count FROM user_accolades
              WHERE user_id = u.id AND accolade_type = 'step_100k_club' LIMIT 1) AS club_100k_repeat,
            (SELECT best_value FROM user_accolades
              WHERE user_id = u.id AND accolade_type = 'step_100k_club' LIMIT 1) AS club_100k_best,
            bm.role AS board_role,
            pr.elo AS arena_elo,
            pr.placement_games AS arena_pg,
            (SELECT COUNT(*) FROM pvp_ratings r2
              WHERE r2.elo > pr.elo AND r2.placement_games >= ${PVP_PLACEMENT_GAMES}) AS arena_above
     FROM users u
     LEFT JOIN public_profile_summary pps ON pps.user_id = u.id
     LEFT JOIN pvp_ratings pr ON pr.user_id = u.id
     LEFT JOIN board_moderators bm ON bm.user_id = u.id
     WHERE LOWER(u.alias) = LOWER(?)
     LIMIT 1`,
  )
    .bind(decoded)
    .first<ProfileRow>();

  if (!row) {
    return jsonError(404, 'NOT_FOUND', 'No hunter with that alias.');
  }
  // W1075 — a block hides the card both ways, worded exactly like a missing hunter.
  if (row.user_id && row.user_id !== session.userId && (await blockedBetween(env, session.userId, row.user_id))) {
    return jsonError(404, 'NOT_FOUND', 'No hunter with that alias.');
  }

  const stepWeek = Number(row.step_week || 0);
  // W440 — the published loadout snapshot powers "Duel a Friend's Echo". Null when unpublished
  // (older client / not yet synced) → the profile card hides the Spar-Echo button.
  let combatant: unknown = null;
  try { if (row.combatant_json) combatant = JSON.parse(row.combatant_json); } catch (_) { /* corrupt → no echo */ }
  // W444 — Arena Rating row (ClaudeDesign Hunter Profile refresh). Server-authoritative from
  // pvp_ratings (no client publish). Only surfaced once the hunter is PLACED this season, so an
  // unplaced/never-dueled hunter shows no rank line. Client derives tier/progress/to-next from elo.
  const arenaElo = row.arena_elo != null ? Number(row.arena_elo) : null;
  const arenaPlaced = arenaElo != null && Number(row.arena_pg || 0) >= PVP_PLACEMENT_GAMES;
  const arena = arenaPlaced
    ? { elo: arenaElo, global: Number(row.arena_above || 0) + 1, season: 1 }
    : null;
  return jsonOk({
    alias: row.alias,
    combatant,
    canEcho: !!combatant,
    arena,
    rankLabel: row.rank_label,
    rankTier: row.rank_tier,
    prestige: row.prestige ?? 0,
    power: row.power ?? 0,
    avatarId: row.avatar_id,                       // null → client falls back to class default
    cardBg: row.card_bg ?? null,   // W706 — member card background
    cardFrame: row.card_frame ?? null,   // W1146 — the card look (the client keeps its defaults for an unknown id)
    cardInk: row.card_ink ?? null,
    cardAura: row.card_aura ?? null,
    cardTitleInk: row.card_title_ink ?? null,   // W1315
    cardQuoteId: row.card_quote ?? null,   // W1362
    cardPins: parseCardPins(row.card_pins),   // W1155 — the published pins; W1158 — null = never chose, [] = chose none
    founderSeq: row.founder_seq ?? null,           // W656 — Founder # (prestige badge)
    // W912 — the developer / moderator crown (board_moderators role), shown on the card.
    boardRole: row.board_role === 'owner' || row.board_role === 'mod' ? row.board_role : null,
    arenaTitle: row.arena_title,
    bossesSlain: row.bosses_slain_total ?? 0,
    ultraRareDrops: row.ultra_rare_drops_total ?? 0,   // still read by builds before W1458
    netWorth: row.net_worth ?? null,                    // W1458 — the card's NET WORTH (null = a dash)
    verifiedStreakLabel: row.verified_streak_label,
    avgStepsPerDay: row.avg_steps_per_day || Math.round(stepWeek / 7),
    bestFloor: row.best_floor ?? 0,
    club100k: row.club_100k_repeat != null
      ? { repeatCount: Number(row.club_100k_repeat) || 1, best: Number(row.club_100k_best) || 0 }
      : null,
  });
}
