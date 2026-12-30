// Type declarations for coop-core.js (the Co-op Gates battle engine, docs/COOP_TOWER_SPEC.md §4).
// The .js is the source of truth; these types let the CoopRoom Durable Object and the tests consume it safely.

/** A hunter as the client sends it: the PvP combatant shape (match-room.ts RawCombatant). Clamped on the way in. */
export interface CoopHunterInput {
  name?: string;
  weaponId?: string;
  weaponName?: string;
  stats?: Partial<Record<'STR' | 'VIT' | 'INT' | 'FOCUS' | 'WILL' | 'WLT', number>>;
  avatar?: string;
  exeMax?: boolean;
  ultId?: string;
  shadows?: number;
  shadowPct?: number;
  /** the Co-op Gates bag: supply ids (COOP_ITEMS keys); clamped to 5 slots, one Full Restore, one revive item */
  bag?: string[];
  [k: string]: unknown;
}
export type CoopItemId = 'food' | 'potion' | 'atk_tonic' | 'guard_tonic' | 'revive' | 'full_restore' | 'full_revival';
export interface CoopItem {
  readonly id: CoopItemId; readonly name: string;
  /** share of max HP restored (Food, Healing Potion, Full Restore) */
  readonly heal?: number;
  /** share of max HP a downed partner comes back with (Revive, Full Revival) */
  readonly revive?: number;
  /** a timed buff in combat-core's mod shape (the tonics) */
  readonly mod?: Readonly<{ k: 'atk' | 'def'; kind: string; mag: number; dur: number }>;
  /** at most this many in one bag */
  readonly max?: number;
}
export const COOP_ITEMS: Readonly<Record<CoopItemId, CoopItem>>;

export type CoopBadge = 'HEAVY' | 'CURSE' | 'CHARGE' | 'STRIKE' | 'GUARD' | 'AOE' | 'SUMMON' | 'DOOM';
export type CoopHunterIndex = 0 | 1;
export type CoopId = string;   // 'h0' | 'h1' hunters, 'f0' | 'f1' monsters, 's<n>' spawns

export interface CoopMech {
  armor?: { mult: number; rounds: number };
  doom?: { every: number; delay: number; frac: number };
  summon?: { every: number; heal: number; cap: number; tough: number };
  adapt?: { back: number };
  tether?: { share: number };
  enrage?: { step: number; cut: number };
  twin?: { enrage: number };
  storm?: { every: number; power: number; guard: number };
}
export interface CoopFoeDef { name: string; art?: string; cycle?: readonly string[]; tough?: number; fero?: number }
export interface CoopFormDef { form: number; name: string; fero: number; mech: CoopMech; cycle: readonly string[] }
export interface CoopFloor {
  readonly floor: number;
  readonly name: string;
  readonly art: string;
  readonly twist: string;
  readonly tagline: string;
  readonly recPower: number;
  /** foe defense = the pair's mean (attack × attune) × tough (× per-foe factor); absent on a fixed gate */
  readonly tough?: number;
  /** foe attack = the pair's mean defense × fero (× per-foe / per-form factor); absent on a fixed gate */
  readonly fero?: number;
  /** a fixed gate: the boss's own stat line, the same for every pair (owner 2026-12-03) */
  readonly line?: { readonly attack: number; readonly defense: number; readonly edge: number };
  readonly badgeNames: Readonly<Record<string, string>>;
  readonly mech: Readonly<CoopMech>;
  readonly foes: readonly CoopFoeDef[];
  readonly forms?: readonly CoopFormDef[];
  /** the HP shares where the boss turns to its next form (default COOP_RULES.formAt) */
  readonly formAt?: readonly number[];
  readonly boss?: boolean;
  /** souls each hunter pays to enter (spent win or lose) */
  readonly toll: number;
  /** souls a kill pays each hunter */
  readonly souls: number;
}
export const COOP_FLOORS: readonly CoopFloor[];

export const COOP_RULES: Readonly<{
  roundCap: number;
  linkMax: number; linkBoth: number; linkRead: number; linkCover: number; linkPower: number;
  coverCd: number; coverMult: number; heavyReadMult: number; stancePrio: number;
  threatW: number; lowW: number;
  bondLink: ReadonlyArray<readonly [number, number]>;
  formAt: readonly number[];
  spawnHpFrac: number;
  holdCd: number; holdRounds: number; holdMult: number;
  downRounds: number; aloneMult: number;
  bagSlots: number; bagLifts: number;
}>;

export interface CoopPick { moveId: string; target?: CoopId | null }

export interface CoopIntent {
  foe: number;
  foeId: CoopId;
  moveId: string;
  name: string;
  badge: CoopBadge;
  target: CoopHunterIndex | 'both' | null;
  stunned?: boolean;
}

export interface CoopLegalMove {
  id: string;
  name: string;
  kind: 'attack' | 'curse' | 'guard' | 'cleanse' | 'dodge' | 'setup' | 'heal' | 'other' | 'struggle' | 'cover' | 'ultimate' | 'link' | 'hold' | 'item';
  /** the cooldown this move imposes when used (0 = none) */
  cd: number;
  /** ids it may be aimed at (attacks, the ultimate, Link Strike; a heal item: you or your standing ally); omitted for self moves */
  targets?: CoopId[];
  /** kind 'item': the supply ('item:<id>' is the move id), how many are in the bag, and whether it lifts the partner */
  item?: CoopItemId; count?: number; partner?: boolean;
}

/** Events, in resolution order. Hunters are 'h0' / 'h1', monsters 'f0' / 'f1', spawns 's<n>'. */
export type CoopEvent =
  | { t: 'hit'; who: CoopId; target: CoopId; amt: number; moveId: string; move: string; crit: boolean; exe?: boolean; ult?: boolean;
      badge?: CoopBadge; covered?: boolean; read?: boolean; armored?: boolean; aoe?: boolean; guarded?: boolean; held?: boolean; alone?: boolean }
  | { t: 'miss'; who: CoopId; target: CoopId; moveId: string; move: string; dodged?: boolean; badge?: CoopBadge; covered?: boolean; aoe?: boolean }
  | { t: 'fx'; who: CoopId; target: CoopId; fx: string; kind?: string; resisted?: boolean }
  | { t: 'heal'; who: CoopId; target: CoopId; amt: number }
  | { t: 'dot'; target: CoopId; amt: number; kind: string }
  | { t: 'skip'; who: CoopId; why: 'stunned' | 'staggered'; moveId?: string }
  | { t: 'cover'; phase: 'raise' | 'absorb'; who: CoopId; target: CoopId; by?: CoopId }
  | { t: 'read'; who: CoopId; kind: 'guard' | 'ward' | 'interrupt' | 'doom'; badge: CoopBadge; by: CoopId; moveId?: string; move?: string }
  | { t: 'link'; amt: number; total: number; why: 'both' | 'read' | 'cover' | 'spent'; ready?: boolean }
  | { t: 'linkStrike'; who: 'both'; target: CoopId; amt: number; parts: [number, number] }
  | { t: 'stagger'; who: 'both'; target: CoopId }
  | { t: 'hold'; who: CoopId }   // a lone Link Strike pick: that hunter holds (no action)
  | { t: 'taunt'; who: CoopId; rounds: number }   // the Hold move: the boss turns on this hunter
  | { t: 'item'; who: CoopId; target: CoopId; item: CoopItemId; name: string; amt?: number; fx?: 'atkUp' | 'defUp' }
  | { t: 'revive'; who: CoopId; target: CoopId; item: CoopItemId; name: string; amt: number; hp: number }
  | { t: 'out'; target: CoopId }
  | { t: 'armor'; who: CoopId; state: 'break' | 'up'; rounds?: number }
  | { t: 'summon'; who: CoopId; target: CoopId; hp: number }
  | { t: 'doom'; phase: 'mark' | 'land' | 'blocked' | 'fizzle'; who: CoopId; target: CoopId; lands?: number; amt?: number; by?: CoopId; name?: string }
  | { t: 'form'; who: CoopId; form: number; name: string }
  | { t: 'enrage'; who: CoopId; stacks?: number; cut?: boolean; twin?: boolean; mult?: number }
  | { t: 'storm'; who: CoopId; name: string }
  | { t: 'adapt'; who: CoopId; target: CoopId; amt: number; moveId: string }
  | { t: 'tether'; who: CoopId; target: CoopId; amt: number }
  | { t: 'ko'; target: CoopId; why?: 'unbound'; downed?: boolean; rounds?: number }
  | { t: 'end'; won: boolean; capped?: boolean; rounds: number }
  | { t: 'intent'; who: CoopId; moveId: string; name: string; badge: CoopBadge; target: CoopId | 'both' | null; stunned?: boolean };

export interface CoopStatusView { stun: number; guard: number; mods: Array<{ k: string; kind: string; mag: number; dur: number }> }
export interface CoopHunterView {
  id: CoopId; name: string; avatar: string; weaponName: string;
  hp: number; max: number; alive: boolean;
  surge: number; ult: string; ultId: string;
  cd: Record<string, number>; status: CoopStatusView; lastMove: string | null;
  doom: { lands: number; inRounds: number } | null;
  bag: CoopItemId[];
  /** rounds left to lift a downed hunter (0 = up or out) */
  down: number;
  out?: boolean;
  /** rounds of Hold left (0 = not holding) */
  hold: number;
  /** the last hunter standing */
  alone?: boolean;
}
export interface CoopFoeView {
  id: CoopId; kind: 'main' | 'spawn'; name: string; art: string; mother?: CoopId;
  hp: number; max: number; alive: boolean;
  form?: number; forms?: number;
  armor?: { up: boolean; brokenFor: number };
  enrage?: number; enraged?: boolean;
  status: CoopStatusView;
}
export interface CoopView {
  floor: number; toll: number; souls: number; boss: boolean; name: string; art: string; twist: string; tagline: string;
  round: number; roundCap: number; done: boolean; won: boolean; capped: boolean;
  link: number; linkMax: number; linkReady: boolean; bond: number;
  hunters: [CoopHunterView, CoopHunterView];
  foes: CoopFoeView[];
  intent: CoopIntent[];
}
export interface CoopResult {
  done: boolean; won: boolean; rounds: number; floor: number; capped: boolean;
  stats: { linkStrikes: number; covers: number; reads: number; holds: number; taunts: number; items: number; downs: number; revives: number };
  /** what each hunter has left in the bag, and what they used (in order) */
  bags: [CoopItemId[], CoopItemId[]];
  used: [CoopItemId[], CoopItemId[]];
}

/** The live fight. Opaque to callers: read it through coopView / coopIntent / coopResult. The RNG is not enumerable. */
export interface CoopSession {
  readonly floor: number;
  round: number;
  done: boolean;
  won: boolean;
  capped: boolean;
  link: number;
  bond: number;
  history: Array<[CoopPick | null, CoopPick | null]>;
  [k: string]: any;
}

/** draft = a gate still being designed (FLOOR_DEFS shape): the tests and the sim only, the server never passes one. */
export interface CoopStartOpts { bond?: number; draft?: Partial<CoopFloor> & { foes: CoopFloor['foes'] } }

/** Throws COOP_BAD_FLOOR / COOP_BAD_HUNTERS on bad input (the room validates first). */
/** The build a co-op fight takes: own-key weapon, stats rounded and bounded (300 a stat, 1,500 in all), army / ultimate bounded. */
export function coopPower(raw: unknown): number;
export function coopSanitize(raw: unknown): CoopHunterInput & { name: string; weaponId: string; weaponName: string; avatar: string;
  stats: Record<'STR' | 'VIT' | 'INT' | 'FOCUS' | 'WILL' | 'WLT', number> };
export function coopStart(floor: number, hunters: [CoopHunterInput, CoopHunterInput], seed: number, opts?: CoopStartOpts): CoopSession;
export function coopIntent(sess: CoopSession): CoopIntent[];
export function coopLegalMoves(sess: CoopSession, i: CoopHunterIndex): CoopLegalMove[];
/** W1457 — Cover or Hold (one guard at a time between the two hunters). */
export function coopIsGuard(id: string): boolean;
/** A downed or out hunter's pick is ignored (may be null). Codes: DONE, BAD_PICKS, BAD_MOVE_<i>, BAD_TARGET_<i>, NO_SESSION. */
export function coopResolveRound(sess: CoopSession, picks: [CoopPick | null, CoopPick | null]):
  { ok: true; events: CoopEvent[] } | { ok: false; code: string };
/** The smart policy, for a timed-out / disconnected hunter. opts.partner = the partner's visible pick, if any. */
export function coopAutoMove(sess: CoopSession, i: CoopHunterIndex, opts?: { partner?: { moveId: string } | null; safeItems?: boolean }): CoopPick;
export function coopView(sess: CoopSession): CoopView;
export function coopResult(sess: CoopSession): CoopResult;
/** start + resolve each recorded round; throws COOP_REPLAY_BAD_ROUND on an illegal recorded round. */
export function coopReplay(floor: number, hunters: [CoopHunterInput, CoopHunterInput], seed: number,
  history: Array<[CoopPick | null, CoopPick | null]>, opts?: CoopStartOpts): CoopSession;
