# Co-op Gates — prototype spec (W1434+, branch `coop-tower`, worktree C:\dev\awakened-coop)

Owner, 2026-12-03: "I want it to be live friends." Then: "gates instead of floors", "Every floor is a different boss",
"brutally hard for two hunters ... one person will get obliterated ... these are going to be the most difficult" (think
early God Wars boss fights in OSRS: we take what made them fun, danger, learnable patterns, roles, the drop, never Jagex's
bosses), "No rank letters ... these gates are like bosses that give good drops". Then: "there is no other gates besides
gate 1". Gate 1 is the only gate; the next ones are designed one at a time, from the owner's own ideas.

A FEASIBILITY PROTOTYPE on a side branch. Nothing is deployed, pushed, merged or built for TestFlight. No money is spent
without the owner's word. Solo play (the Ascent, PvP, co-op hunts) does not change. Internal names stay from the tower
prototype: `floor`, `/v1/coop-tower/*`, the `coop_tower_*` tables, the `ct-` prefix in app.js.

Build stages (one at a time, screenshots before any commit, commit on the owner's OK):
1. **Gates and the fight** (this stage): the rename, Gate 1, Hold, downed / revive / out, Alone, the bag and its
   items in the engine, brutal tuning, engine tests, the screens with a mock bag.
2. Toll, the supplies shop and bag picker, the risk card, win / wipe outcome on the bag (planned).
3. **Loot on every kill** (W1435, §8): the server roll, the kill rows in 0087, client grants, kill counts, the title.
4. Boss portraits (prompts shown first), unique art, unique weapons (planned).

## 0. Shape
- **One gate: Gate 1, The Gatewarden.** 2 live friends vs the boss, fought as often as a pair can pay the toll. No rank
  letters anywhere on screen. The ten-gate draft of 12/03 (nine more bosses) was cut on the owner's word; a copy is in
  `C:\dev\awakened-coop-backups\ten-gates-2026-12-03` (not in git).
- Home: the Arena card's right tile "CO-OP / Gates" (app.js `_scArenaMergedHtml`, `#sc-coop-btn`), behind `COOP_TOWER_ON`.
- **The server runs every round** (Durable Object `CoopRoom`). Phones only render state + events; there is no client
  copy of the co-op engine, so nothing can drift.
- Live friends only (accepted friend rows, no board block either way).
- **Fixed bosses** (owner 2026-12-03: "fixed strength"; then "at least the strength of floor 103", meaning its
  difficulty): a gate with a `line` is the same boss for every pair, a gear check where a weak hunter can be one-tapped.
  Gate 1 is fixed (attack 843, defense 1,389, edge 449, 3,096 HP): two maxed hunters with the standard bag do no better
  than one maxed hunter on floor 103, shadow count for shadow count. A later gate may be fixed or scale to the pair
  (the engine does both). Co-op keeps a maxed hunter whole (300 a stat, 1,500 in all; PvP's 120 / 480 would cut one to ~73%).

## 1. The round
1. Start of round: each foe commits an **intent** (badge + move + **target**: hunter 0, hunter 1, or both).
2. Both hunters pick. **A hunter sees the partner's choice the moment it is locked.** Picks change freely until LOCK.
3. Both locked (or the 40 s deadline: the server AI picks for the missing hunter) → the round resolves: Hold / Cover
   first, then a Link Strike, then everyone by move priority, then edge (Speed). Items go up with stances (first).
4. End of round: damage over time, ticks, enrage, a downed hunter not lifted goes out, form checks. Round cap 40 = a loss.

## 2. Co-op rules
- **Target calls**: every single-target boss move names its target on the badge ("HEAVY → Julius").
- **Cover** (cooldown 2): the blow aimed at the partner this round lands on the coverer at 50%. +25 Link.
- **Hold** (cooldown 3): this round and the next, every single-target boss move goes to the holder, at 70%. The partner
  hits freely. Doom is not redirected. Cover still beats Hold for one blow.
- **Link meter** (0–100): +15 both damage the boss in one round, +20 a clean read, +25 a Cover. At 100 a **Link Strike**
  fires only if BOTH pick it: one combined hit (×2.2, no armor, no miss), the boss staggers, the meter empties. One alone
  holds (no action, meter kept).
- **Reads**: HEAVY / DOOM vs guard-type −80%; CURSE vs cleanse / ward negated; CHARGE interrupted by a landed hit.
- **Downed**: a hunter at 0 HP is DOWN for 2 rounds: no action, never targeted. The partner's revive item lifts them;
  not lifted in time = OUT for the fight. Both down or out at once = a wipe (a loss).
- **Alone**: while the partner is down or out, the boss's blows on the last hunter are ×1.6 (before the per-hit cap;
  ~1.4× measured on Gate 1).
- **Bond** (per pair): +1 per win together. Bond 3 / 6 / 10 start the Link meter at 10 / 20 / 30.

## 3. The bag (supplies)
Using an item is the hunter's turn and goes up first in the round. Consumed on use; a stunned hunter loses the turn
and keeps the item. A revive item is usable only while the partner is down (not out).
Food, Healing Potion and Full Restore go on you or on your standing ally (owner 2026-12-03: "Let healing items work on
my ally too"); the heal is a share of the target's max HP. The pick's `target` is the ally's id (`h0` / `h1`); none, or
your own id, is you. A foe, a stranger or a downed ally is BAD_TARGET; a downed ally needs a revive item. If the ally
is down when the heal goes up, the item stays in the bag. Tonics are yours (a target is ignored). The AI heals a low
ally (under 30%) only when that ally has no heal of their own left and the AI is at half health or better.

| Item | Effect | Price (souls) |
|---|---|---|
| Food | heal 15% | 100 |
| Healing Potion | heal 35% | 250 |
| Attack Tonic | +30% attack, 5 rounds | 400 |
| Guard Tonic | 30% less damage taken, 5 rounds | 400 |
| Revive | lift the downed partner at 30% | 600 |
| Full Restore | heal 100% (at most 1 in a bag) | 2,500 |
| Full Revival | lift the downed partner at 100% | 5,000 |

A standard bag costs 1,600 souls, about one Gate 1 kill (1,500), so a wipe costs a kill's worth. A premium bag costs 8,400.

- Clamped server-side (`_sanitizeBag`): known ids only, the first 40 entries read, **5 slots**, at most 1 Full Restore,
  at most **1 revive item** (a Revive or a Full Revival), so a pair can lift each other at most twice a fight.
- The AI that plays an away or timed-out hunter (`coopAutoMove(..., { safeItems: true })`) spends only Food, Healing
  Potion and Revive: never a tonic or a premium item that the player paid for.
- Trust: the bag is claimed by the phone and clamped by the server (like stats today). A server-side bag is needed before
  this ships.

## 4. The gate (`COOP_FLOORS` in coop-core.js; toll / souls are starting numbers)
The boss turns harder at half HP (it cannot be pushed past half in phase 1; the change sheds its debuffs).

| Gate | Boss | Phase 1 | Phase 2 | Toll | Kill souls |
|---|---|---|---|---|---|
| 1 | The Gatewarden | target calls (Sentinel) | heavy blows come faster (Unbarred) | 100 | 1,500 |

XP uses a hidden tier for the app's boss XP table (Gate 1 pays as A; never shown).

The engine keeps a twist toolbox for later gates: armor, doom, summons, adapt, tether, enrage, twins, storm, three forms.
No gate uses one yet. The tests run each on a draft gate (`coopStart(n, hunters, seed, { draft })`,
`backend/src/coop/coop-drafts.fixture.js`); a draft is not a gate and the server never starts one.

### Difficulty (backend/src/coop/coop-sim.mjs, 1200 seeds; table in SIM_RESULTS.txt)
Win % for a coordinating AI pair. Std bag = Revive, 2 Healing Potions, Food, Attack Tonic; premium = Full Revival, Full
Restore, 2 Healing Potions, Attack Tonic.

Gate 1 (fixed), two maxed hunters (sets, maxed relics, the execute) by shadows marching, std bag, against one maxed
hunter alone on floor 103:

| Pair | 0 | 10 | 19 | every shadow | premium bag, every shadow |
|---|---|---|---|---|---|
| Nightfall + Nightfall | 0 | 0 | 0.5 | 39.0 | 82.8 |
| floor 103 solo, Nightfall | 0 | 0.3 | 6.5 | 41.7 | — |
| Nightfall + Duskforge | 0 | 0.5 | 5.3 | 56.5 | 91.0 |
| floor 103 solo, Duskforge | 0 | 2.0 | 16.0 | 57.8 | — |

Sim checks (all pass): no bag is 26.8 points harder than the standard bag; an attack-only pair wins 3.7%; one hunter
alone 0%; median fight 14 rounds; no round-cap losses. Open (owner): the premium bag (82.8% with every shadow) is far
easier than floor 103 solo (41.7%); it costs 8,400 souls, so an easy win is an expensive one.

## 5. Engine API — `backend/src/coop/coop-core.js` (ESM, pure, deterministic, no I/O; types in coop-core.d.ts)
Reuses `backend/src/pvp/combat-core.js` by swapping the acting hunter into slot `p` and the foe into `b`. combat-core.js
is untouched (`node backend/src/pvp/combat-core.parity.mjs`: 15/15).
```
COOP_FLOORS, COOP_RULES, COOP_ITEMS
coopStart(floor, [combatantA, combatantB] /* PvP shape + bag?: string[] */, seed, opts?) -> sess
coopIntent(sess)       -> [{ foeId, moveId, name, badge, target: 0|1|'both'|null }]
coopLegalMoves(sess,i) -> [{ id, name, kind, cd, targets? }]   // kit + cover + hold + item:<id> (count, partner?; a heal: targets [you, standing ally]) + ultimate + link
coopResolveRound(sess, [pickA, pickB]) -> { ok: true, events } | { ok: false, code }
coopAutoMove(sess, i, { partner?, safeItems? }) -> { moveId, target? }
coopView(sess)         -> public state (+ toll, souls, boss; hunters' bag, down, out, hold, alone)
coopResult(sess)       -> { done, won, rounds, floor, capped, stats, bags, used }
coopReplay(floor, hunters, seed, history, opts?) -> sess   // rebuild = start + resolve each round
// opts: { bond?, draft? }  draft = a gate still being designed (tests and the sim only)
```
Events: `hit miss skip cover read link linkStrike hold taunt stagger armor summon doom form enrage storm adapt tether heal
dot fx item revive ko (downed) out intent end`. Tests: `backend/src/coop/coop-core.test.ts` (47) + coop-tower.test.ts (22).

## 6. Server — CoopRoom Durable Object + routes (unchanged from the tower prototype, gate wording)
- `CoopRoom`: hibernating WebSockets by seat, HTTP fallback, one alarm for deadlines, state rebuilt by `coopReplay`.
  Phases `lobby` → `active` → `ended`. A missing pick at the deadline or an away hunter → the AI (safe items only).
  Both gone 5 min → `abandoned`. Seats carry the clamped bag.
- Routes: `POST /v1/coop-tower/invite {friend, floor, combatant}` (push "Co-op Gates" / "X invites you to Gate N · Boss"),
  `join`, `state`, `pick`, `lock`, `leave`, `invites`, `me`, `board`, `ws`. Gate 1 is open to every pair; any other gate
  is `BAD_FLOOR`. (The rule g ≤ min(both hunters' best gate) + 1 opens later gates when there are some.)
- Invites (owner 2026-12-03, "fix all gaps"):
  - Who: an accepted friend, no block, not seated in a fight (BUSY), one open invite per host, 15 minutes to answer.
  - Only to a friend whose app has Co-op Gates. `coop_tower_seen` is stamped when an app calls `invites` / `me` / `invite`
    (an older build never does), at most once a day. Without that row: `NEEDS_UPDATE`, no invite row, no push.
    `me.ready` lists those friends; the picker greys the rest ("Needs the update").
  - The push: at most one per pair per 10 minutes, type `coop_tower_invite`, data `{ code, floor }`.
    - A tap opens that invite's card over the current screen (no tab change); an ended invite shows "That invite has ended."
    - Arriving while the app is open (no iOS banner), it shows the card at once, unless a fight or another card is up.
  - The app also checks for invites: 6 s after opening, on returning to the front, once a minute while open (for a friend
    with notifications off), and every 20 s on the Co-op Gates screen.
  - The friend's "Not now" is a decline (`leave` before joining). The host's lobby is told at once ("<friend> said not now.")
    and goes back to the friends list.
- D1 (migration 0087): progress, clears, bonds, rewards (first clear per gate per hunter, once, one guarded batch).
  First clear pays the hidden-tier XP once (Gate 1: 60 XP). Every kill pays 1,500 souls and rolls the loot (§8); every
  kill counts (KILLS).
- `backend/src/coop/coop-room.itest.mjs` against local `wrangler dev`: the bot carries a bag and wins Gate 1 within 8
  tries (59 checks; one round heals the ally through the room; an older build gets NEEDS_UPDATE; a decline reaches the host).

## 7. App screens (app.js co-op module, styles.css `.ct-*`; tests/e2e/coop-tower.spec.ts, CT_SHOTS=1 for screenshots)
- Co-op Gates screen: "CO-OP GATES", POWER and KILLS, Gate 1 as the hero ("GATE 1", the boss, its twist, REC power,
  INVITE A FRIEND), the Supply Store card under it, BOARD (fewest rounds). No list of gates while there is one.
- Lobby and invite card: "GATE N · BOSS NAME" (JOIN / Not now; Not now declines).
- Battle: the boss with its intent badge + target; phase pips (2); "PHASE II ·
  Unbarred" on a phase change; both plates with chips (DOWN n, OUT, HOLD n, ALONE, DOOM n...); the Link meter; the kit;
  Cover / Hold / Bag in one row; the bag opens over the kit (a revive greyed until the ally is down) and closes on its
  pick; USE ON (You | ally) over the bag while a heal can reach the ally, kept while a heal is picked, back to You each
  round; the Bag card reads "For <ally>"; "Locked: Healing Potion on you" on the partner line; LOCK. You down: no moves, "DOWN · n rounds to be lifted".
- Result: "GATE N · BOSS SLAIN" / "<boss> is broken", or "GATE N · DEFEAT" / "The gate holds".
- No emoji, never "fell / felled" in copy, no instructions for the obvious, nothing vibe coded.

## 8. Loot (W1435; owner 2026-12-03: "build all the gate 1 loot", "be more generous with drop percentages ... Do a simulation")
Gate 1 is hard on purpose (for hunters who know the game). The rates come from a cost/reward simulation: the real engine
plays two maxed hunters (every shadow) with each bag for 2,000 seeds, then 4,000 simulated hunters farm until they own
everything. Rolls are per hunter (each hunter rolls their own), independent, and seeded per fight + hunter.

| Drop | Odds per kill | Once? | Notes |
|---|---|---|---|
| 1,500 souls | every kill | no | on the kill row |
| The Gatewarden's Helm (mythic helm, untradeable) | 1 in 20 | once | always fully upgraded (56 stat points) |
| His shadow (mythic shadow, +3% power) | 1 in 4 | once | marches in its own slot, never takes an army slot |
| An S relic: Crown of Eternal Night, Mantle of the Shadow Sovereign, Greaves of the Umbral Throne, Grips of the Third Night, Striders of the Waking March | 1 in 4 (each 1 in 20) | no | duplicates stack or sell as any relic |
| His card background ("The Warden's Galaxy") | 1 in 50 | once | lb-bg-gatewarden.webp: a painted spiral galaxy (Seedream 4.5, videoforge awk-gate1-galaxy-paint.mjs, paint_1 of 3) with the painting's own stars twinkling, a 3 s looping animated WebP (awk-gate1-galaxy-twinkle.py) |
| Title "GOAT" (was "The Blood-Red"; the id stays gate_blood_red) | 50 kills | once | the kill count is the server's |

With the standard bag (37.7% win, ~4,150 souls a kill in tolls and supplies, 1,500 back) the median hunter has the
shadow in 3 kills, the helm in 14 (the unlucky tenth by 45), the background in ~35, all five relics in ~41, the title at
50 (W1439, owner: "a bit more generous"; it was helm 21, background ~52). Every mythic in the game now comes fully
upgraded (the Signet included; the live change refunds as W1427 did).

- Server: `GATE_LOOT` + `rollGateLoot` in coop-tower-db.ts. `persistWin` rolls before the guarded batch from what each
  hunter owns, writes `coop_gate_kills` (fight, user, souls, loot JSON) and `coop_gate_once` (user, item: helm / bg /
  shadow; PK user+item) in the same batch, and reads back this fight's rows: a replay pays what the first try rolled, a
  once-ever item shows only when its once row is this fight's (never twice). The end frame's rewards:
  `{ first, souls, xp, tier, kills, loot: [{ kind, id }] }`. `/me` adds `owned` (the once-ever items) and `loot` (the table).
- App: `_ctGrant` pays the souls and the drops once per room code (relics like the Worldgate's drops: stack caps, the
  ledger, the reveal; the helm maxed; the background into the Wardrobe's earned moment; the shadow into the Arise
  ceremony); `_ctKillsSeen` announces the title on crossing 50; `/me`'s `owned` gives back what a lost save dropped. The
  drop table sits under the boss (OWNED once you have it); the result shows DROPS with the kill number.
- Account delete erases both tables. The title and background are on the server's allowlists (profile summary, feed).
