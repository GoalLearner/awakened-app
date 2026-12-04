// coop-room.itest.mjs — local integration test for the Co-op Tower's CoopRoom Durable Object (docs/COOP_TOWER_SPEC.md §5,
// in the client protocol the app speaks). LOCAL ONLY: requires `wrangler dev` on :8787 with backend/.dev.vars
// (JWT_SIGNING_KEY below + COOP_TURN_MS=3000) and the local D1 migrated (`npx wrangler d1 migrations apply awakened-db
// --local`). Seeds its hunters, friendships and one Bond into the LOCAL D1, and reads the reward rows back from it.
//   node backend/src/coop/coop-room.itest.mjs
//
// Two WebSocket hunters play floor 1 to the end; a round where one never picks (the AI at the 3 s deadline); the partner
// sees "picked" at once and the move once it is locked; a disconnect mid-fight (the AI plays the seat at once) and a
// rejoin; Link Strike needs both (bond 10 starts the meter at 30); the rewards rows are written once (re-reading the end
// changes nothing; a second win pays nothing but adds Bond); a non-friend cannot join.
import { SignJWT } from 'jose';
import { execSync } from 'node:child_process';
import { writeFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const BASE = 'http://localhost:8787';
const WS_BASE = 'ws://localhost:8787';
const KEY = new TextEncoder().encode('test-local-signing-key-0123456789abcdef0123456789abcdef0123456789');
const BACKEND = fileURLToPath(new URL('../../', import.meta.url));
const TURN_MS = 3000;

async function mint(sub, alias) {
  const now = Math.floor(Date.now() / 1000);
  return await new SignJWT({ alias }).setProtectedHeader({ alg: 'HS256' })
    .setSubject(sub).setIssuer('awakened-backend').setAudience('awakened-app')
    .setIssuedAt(now).setExpirationTime(now + 3600).sign(KEY);
}
async function api(token, method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { Authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await res.json().catch(() => ({}));
  return { status: res.status, ...j };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function d1(sql) {
  const out = execSync('npx wrangler d1 execute awakened-db --local --json --command "' + sql + '"', { cwd: BACKEND, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
  return JSON.parse(out)[0].results;
}

// The premium bag: the gates are tuned brutal, and this simple bot wins Gate 1 ~2% bare, ~18% with a standard bag and
// ~75% with this one (engine sim, 600 seeds), so eight tries miss a win about 1 time in 70,000.
const BAG = ['full_revival', 'full_restore', 'potion', 'potion', 'atk_tonic'];
// Maxed hunters with every shadow: Gate 1 is a fixed boss tuned against them (smaller builds are one-tapped)
const COMB_A = { name: 'Alice', weaponId: 'nightfall_blade', weaponName: 'Nightfall', exeMax: true, shadows: 29, shadowPct: 54.3, stats: { STR: 122, VIT: 168, INT: 75, FOCUS: 143, WILL: 129, WLT: 20 }, bag: BAG };
const COMB_B = { name: 'Bob', weaponId: 'duskforge_greatblade', weaponName: 'Duskforge', exeMax: true, shadows: 29, shadowPct: 54.3, stats: { STR: 117, VIT: 167, INT: 72, FOCUS: 140, WILL: 126, WLT: 20 }, bag: BAG };

let pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) { pass++; console.log('  OK   ' + name); } else { fail++; console.error('  FAIL ' + name, extra !== undefined ? JSON.stringify(extra) : ''); } }

// ── a hunter's socket: records every frame, waits for frames, and (when auto) plays like a sensible human ──
const isAtk = (m) => m.kind === 'attack' || m.kind === 'curse' || m.kind === 'struggle' || m.kind === 'ultimate';
function choose(v, opts) {
  const me = v.you, moves = v.moves || [];
  if (!moves.length) return null;
  const item = (id) => moves.find((m) => m.id === 'item:' + id);
  const rv = item('revive') || item('full_revival'); if (rv) return { moveId: rv.id };   // lift a downed partner
  const mine = v.hunters && v.hunters[me], pal = v.hunters && v.hunters[1 - me];
  if (mine && mine.hp / mine.max < 0.4) { const p = item('potion') || item('full_restore') || item('food'); if (p) return { moveId: p.id }; }
  const link = moves.find((m) => m.id === 'link');
  if (link && opts.link !== false) return { moveId: 'link', target: link.targets && link.targets[0] };
  const its = (v.intent || []).filter((x) => !x.stunned);
  const heavyOnMe = its.some((x) => x.target === me && (x.badge === 'HEAVY' || x.badge === 'DOOM'));
  if (heavyOnMe && !opts.noRead) { const g = moves.find((m) => m.kind === 'guard' || m.kind === 'cleanse' || m.kind === 'dodge'); if (g) return { moveId: g.id }; }
  const heavyOnPal = its.some((x) => x.target === 1 - me && (x.badge === 'HEAVY' || x.badge === 'DOOM'));
  if (heavyOnPal && !heavyOnMe && moves.find((m) => m.id === 'cover')) return { moveId: 'cover' };
  if (pal && pal.alive && mine && pal.hp / pal.max < 0.45 && mine.hp / mine.max > 0.7 && its.some((x) => x.target === 1 - me) && moves.find((m) => m.id === 'hold')) return { moveId: 'hold' };
  const ult = moves.find((m) => m.kind === 'ultimate');
  if (ult) return { moveId: ult.id, target: ult.targets && ult.targets[0] };
  const lastMove = v.hunters && v.hunters[me] && v.hunters[me].lastMove;
  const atks = moves.filter(isAtk);
  const a = atks.find((m) => m.id !== lastMove) || atks[0] || moves.find((m) => m.id !== 'cover') || moves[0];
  return a.targets && a.targets.length ? { moveId: a.id, target: a.targets[0] } : { moveId: a.id };
}
class Hunter {
  constructor(name, token) { this.name = name; this.token = token; this.frames = []; this.waiters = []; this.view = null; this.auto = false; this.opts = {}; this.sent = 0; this.ws = null; }
  open(code) {
    this.code = code;
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(WS_BASE + '/v1/coop-tower/ws?code=' + code, ['awakened', 'jwt.' + this.token]);
      this.ws = ws;
      const to = setTimeout(() => reject(new Error(this.name + ' ws open timeout')), 8000);
      ws.addEventListener('message', (ev) => {
        let m; try { m = JSON.parse(ev.data); } catch { return; }
        m.at = Date.now();
        this.frames.push(m);
        if (m.view) this.view = m.view;
        if (m.type === 'state') { clearTimeout(to); resolve(m); }
        this.waiters = this.waiters.filter((w) => { if (w.pred(m)) { w.res(m); return false; } return true; });
        if (this.auto) this.play();
      });
      ws.addEventListener('error', () => { clearTimeout(to); reject(new Error(this.name + ' ws error')); });
      ws.addEventListener('close', () => { clearTimeout(to); });
    });
  }
  play() {
    const v = this.view;
    if (!v || v.phase !== 'active' || v.done || (v.mine && v.mine.locked) || this.sent === v.round) return;
    const p = this.opts.choose ? this.opts.choose(v) : choose(v, this.opts);
    if (!p) return;
    this.sent = v.round;
    this.send({ type: 'pick', round: v.round, ...p });
    this.send({ type: 'lock', round: v.round });
  }
  send(o) { try { this.ws.send(JSON.stringify(o)); } catch { /* */ } }
  waitFor(pred, ms = 8000, since = 0) {
    const hit = this.frames.slice(since).find(pred);
    if (hit) return Promise.resolve(hit);
    return new Promise((res) => {
      const w = { pred, res };
      this.waiters.push(w);
      setTimeout(() => { this.waiters = this.waiters.filter((x) => x !== w); res(null); }, ms);
    });
  }
  close() { try { this.ws.close(); } catch { /* */ } }
}

// ── the local D1: hunters, friendships, a Bond of 10 for the link pair; earlier runs' tower rows cleared ──
const U = {
  a: ['ct-a', 'CtAlice'], b: ['ct-b', 'CtBob'], c: ['ct-c', 'CtCara'], d: ['ct-d', 'CtDev'], e: ['ct-e', 'CtEve'], f: ['ct-f', 'CtFinn'],
  x: ['ct-x', 'CtStranger'], y: ['ct-y', 'CtOtherFriend'], z: ['ct-z', 'CtOldPhone'],
};
function seed() {
  const ids = Object.values(U).map(([id]) => "'" + id + "'").join(',');
  const sql = [
    ...Object.values(U).map(([id, alias]) => `INSERT OR REPLACE INTO users (id, apple_sub, alias, created_at, updated_at) VALUES ('${id}','as-${id}','${alias}',0,0);`),
    `DELETE FROM friends WHERE requester_user_id IN (${ids}) OR recipient_user_id IN (${ids});`,
    "INSERT INTO friends (id, requester_user_id, recipient_user_id, status) VALUES ('ct-fr-ab','ct-a','ct-b','accepted');",
    "INSERT INTO friends (id, requester_user_id, recipient_user_id, status) VALUES ('ct-fr-cd','ct-d','ct-c','accepted');",
    "INSERT INTO friends (id, requester_user_id, recipient_user_id, status) VALUES ('ct-fr-ef','ct-e','ct-f','accepted');",
    "INSERT INTO friends (id, requester_user_id, recipient_user_id, status) VALUES ('ct-fr-ay','ct-a','ct-y','accepted');",
    "INSERT INTO friends (id, requester_user_id, recipient_user_id, status) VALUES ('ct-fr-az','ct-z','ct-a','accepted');",
    // whose app has Co-op Gates: everyone but the stranger and CtOldPhone (an older build)
    `DELETE FROM coop_tower_seen WHERE user_id IN (${ids});`,
    "INSERT INTO coop_tower_seen (user_id, seen_at) VALUES ('ct-a',0), ('ct-b',0), ('ct-c',0), ('ct-d',0), ('ct-e',0), ('ct-f',0), ('ct-y',0);",
    `DELETE FROM coop_tower_invites WHERE host_id IN (${ids}) OR guest_id IN (${ids});`,
    `DELETE FROM coop_tower_rewards WHERE user_id IN (${ids});`,
    `DELETE FROM coop_tower_progress WHERE user_id IN (${ids});`,
    `DELETE FROM coop_tower_clears WHERE user_lo IN (${ids}) OR user_hi IN (${ids});`,
    `DELETE FROM coop_tower_bonds WHERE user_lo IN (${ids}) OR user_hi IN (${ids});`,
    `DELETE FROM coop_gate_kills WHERE user_id IN (${ids});`,
    `DELETE FROM coop_gate_once WHERE user_id IN (${ids});`,
    "INSERT INTO coop_tower_bonds (user_lo, user_hi, clears, best_floor, best_rounds, best_at, updated_at) VALUES ('ct-e','ct-f',10,0,NULL,NULL,0);",
    // the link pair has cleared Gate 1 before (bond 10)
    "INSERT INTO coop_tower_progress (user_id, best_floor, clears, updated_at) VALUES ('ct-e',1,1,0), ('ct-f',1,1,0);",
  ].join('\n');
  const path = BACKEND + '.coop-seed.sql';
  writeFileSync(path, sql);
  try { execSync('npx wrangler d1 execute awakened-db --local --file .coop-seed.sql', { cwd: BACKEND, stdio: 'ignore' }); }
  finally { rmSync(path, { force: true }); }
}

const T = {};
async function room(hostKey, guestKey, floor = 1) {
  const inv = await api(T[hostKey], 'POST', '/v1/coop-tower/invite', { friend: U[guestKey][0], floor, combatant: COMB_A });
  if (!inv.ok) throw new Error('invite failed ' + JSON.stringify(inv));
  const H = new Hunter(U[hostKey][1], T[hostKey]), G = new Hunter(U[guestKey][1], T[guestKey]);
  await H.open(inv.code);
  const joined = await api(T[guestKey], 'POST', '/v1/coop-tower/join', { code: inv.code, combatant: COMB_B });
  if (!joined.ok) throw new Error('join failed ' + JSON.stringify(joined));
  await G.open(inv.code);
  await H.waitFor((m) => m.type === 'state' && m.view && m.view.phase === 'active');
  return { code: inv.code, H, G, inv, joined };
}
async function playToEnd(r, ms = 30000) {
  r.H.auto = true; r.G.auto = true; r.H.play(); r.G.play();
  const [eh, eg] = await Promise.all([r.H.waitFor((m) => m.type === 'end', ms), r.G.waitFor((m) => m.type === 'end', ms)]);
  return { eh, eg };
}

// ── 1. floor 1 to the end over two sockets, until a win; the win pays both, once ──
async function playFloorOne() {
  console.log('\n[1] Two WebSocket hunters play floor 1 to the end');
  let first = null, tries = 0, losses = 0;
  while (!first && tries++ < 8) {
    const r = await room('a', 'b');
    if (tries === 1) {
      ok('invite -> { code } (friend = user id)', /^[A-Z0-9]{6}$/.test(r.code), r.inv);
      ok('the joiner is seat 1, the host seat 0', r.joined.view && r.joined.view.you === 1 && r.H.view.you === 0, { g: r.joined.view && r.joined.view.you, h: r.H.view && r.H.view.you });
      const v = r.G.view;
      ok('the view: engine view + you, moves, phase, code, deadlineMs, hunters[].connected', !!(v && v.phase === 'active' && v.code === r.code && Array.isArray(v.moves) && v.moves.length && v.deadlineMs > Date.now() && v.hunters.length === 2 && v.hunters.every((h) => typeof h.connected === 'boolean') && Array.isArray(v.foes) && Array.isArray(v.intent) && typeof v.link === 'number'), v && Object.keys(v));
    }
    const { eh, eg } = await playToEnd(r);
    ok('both hunters receive end (try ' + tries + ')', !!(eh && eg), { eh: !!eh, eg: !!eg });
    if (!eh || !eg) { r.H.close(); r.G.close(); break; }
    if (tries === 1) {
      ok('they agree on the outcome and the rounds', eh.won === eg.won && eh.rounds === eg.rounds && eh.floor === 1, { eh, eg });
      const rounds = r.H.frames.filter((m) => m.type === 'round');
      ok('every round frame: { round, events, view } with the next round\'s view', rounds.length > 0 && rounds.every((m) => Array.isArray(m.events) && m.view && (m.view.round === m.round + 1)), rounds.slice(0, 2).map((m) => ({ round: m.round, next: m.view && m.view.round })));
    }
    if (eh.won) {
      first = { r, eh, eg };
      ok('a first clear pays both: rewards { first, souls 1500, xp 60, tier A, kills 1, loot [] }', eh.rewards.first === true && eg.rewards.first === true && eh.rewards.souls === 1500 && eh.rewards.xp === 60 && eh.rewards.tier === 'A' && eh.rewards.kills === 1 && Array.isArray(eh.rewards.loot) && Array.isArray(eg.rewards.loot), { h: eh.rewards, g: eg.rewards });
      ok('Bond { level 1, gained 1 }', eh.bond && eh.bond.level === 1 && eh.bond.gained === 1 && eg.bond.level === 1, eh.bond);
    } else losses++;
    r.H.close(); r.G.close();
  }
  console.log('     tries to the first win:', tries, 'losses:', losses);
  ok('a win at Gate 1 within eight tries', !!first);
  if (!first) return;
  const { r } = first;
  // re-reading the end (HTTP state, a socket resync) shows the same end and writes nothing
  const before = d1("SELECT (SELECT COUNT(*) FROM coop_tower_rewards WHERE user_id IN ('ct-a','ct-b')) AS rw, (SELECT COUNT(*) FROM coop_tower_clears WHERE user_lo='ct-a' AND user_hi='ct-b') AS cl, (SELECT clears FROM coop_tower_bonds WHERE user_lo='ct-a' AND user_hi='ct-b') AS bond")[0];
  ok('the win wrote 2 reward rows, 1 clear, Bond 1', before.rw === 2 && before.cl === 1 && before.bond === 1, before);
  const kr = d1("SELECT user_id, souls, loot FROM coop_gate_kills WHERE user_id IN ('ct-a','ct-b') ORDER BY user_id");
  ok('the win wrote a kill row per hunter: 1,500 souls and the loot the end frame showed', kr.length === 2 && kr.every((k) => k.souls === 1500) && kr[0].loot === JSON.stringify(first.eh.rewards.loot) && kr[1].loot === JSON.stringify(first.eg.rewards.loot), { kr, h: first.eh.rewards.loot, g: first.eg.rewards.loot });
  const st = await api(T.b, 'GET', '/v1/coop-tower/state?code=' + r.code);
  ok('GET /state after the end -> { view (ended), end } with the same rewards', st.ok && st.view.phase === 'ended' && st.end && st.end.rewards.first === true && st.end.rewards.souls === 1500 && JSON.stringify(st.end.rewards.loot) === JSON.stringify(first.eg.rewards.loot), st.end);
  const re = new Hunter('Alice2', T.a);
  await re.open(r.code);
  re.send({ type: 'resync' });
  const again = await re.waitFor((m) => m.type === 'end', 4000);
  ok('a resync re-sends the end (same rewards)', !!(again && again.won && again.rewards.first === true), again);
  re.close();
  const after = d1("SELECT (SELECT COUNT(*) FROM coop_tower_rewards WHERE user_id IN ('ct-a','ct-b')) AS rw, (SELECT COUNT(*) FROM coop_tower_clears WHERE user_lo='ct-a' AND user_hi='ct-b') AS cl, (SELECT clears FROM coop_tower_bonds WHERE user_lo='ct-a' AND user_hi='ct-b') AS bond")[0];
  ok('replaying the end does not double (rows unchanged)', after.rw === before.rw && after.cl === before.cl && after.bond === before.bond, { before, after });
  ok('...nor the kill rows', d1("SELECT COUNT(*) AS n FROM coop_gate_kills WHERE user_id IN ('ct-a','ct-b')")[0].n === 2);
  // a second win on the same floor: no reward, Bond +1
  let second = null, n = 0;
  while (!second && n++ < 6) {
    const r2 = await room('a', 'b');
    const { eh } = await playToEnd(r2);
    r2.H.close(); r2.G.close();
    if (eh && eh.won) second = eh;
  }
  ok('a second win on floor 1 (rematch)', !!second);
  if (second) {
    ok('the rematch pays the kill only: rewards { first: false, souls 1500, xp 0, tier A, kills 2 }', second.rewards.first === false && second.rewards.souls === 1500 && second.rewards.xp === 0 && second.rewards.tier === 'A' && second.rewards.kills === 2, second.rewards);
    ok('the rematch still adds Bond (level 2)', second.bond.level === 2 && second.bond.gained === 1, second.bond);
    const rows = d1("SELECT (SELECT COUNT(*) FROM coop_tower_rewards WHERE user_id IN ('ct-a','ct-b')) AS rw, (SELECT COUNT(*) FROM coop_tower_clears WHERE user_lo='ct-a' AND user_hi='ct-b') AS cl")[0];
    ok('reward rows still 2 (once per hunter per floor); clears 2', rows.rw === 2 && rows.cl === 2, rows);
    const once = d1("SELECT user_id, item FROM coop_gate_once WHERE user_id IN ('ct-a','ct-b')");
    ok('kill rows 4; every once-ever row is unique per hunter', d1("SELECT COUNT(*) AS n FROM coop_gate_kills WHERE user_id IN ('ct-a','ct-b')")[0].n === 4 && new Set(once.map((o) => o.user_id + o.item)).size === once.length, once);
  }
  const me = await api(T.a, 'GET', '/v1/coop-tower/me');
  ok('/me -> bestFloor 1, one gate in floors[] (recPower in display units), active null', me.ok && me.bestFloor === 1 && me.floors.length === 1 && me.floors[0].recPower === 13000 && me.active === null, { bestFloor: me.bestFloor, f0: me.floors && me.floors[0], active: me.active });
  const ownA = d1("SELECT item FROM coop_gate_once WHERE user_id = 'ct-a' ORDER BY item").map((o) => o.item);
  ok('/me -> owned (the once-ever drops) and the loot table (1,500 souls, helm 1 in 30)', JSON.stringify(me.owned) === JSON.stringify(ownA) && me.loot && me.loot.souls === 1500 && me.loot.helm.oneIn === 30, { owned: me.owned, ownA, loot: me.loot });
  const board = await api(T.x, 'GET', '/v1/coop-tower/board');
  const line = board.pairs && board.pairs.find((p) => p.aliases.includes('CtAlice') && p.aliases.includes('CtBob'));
  ok('/board lists the pair by alias (best floor 1, rounds)', !!(line && line.bestFloor === 1 && line.rounds > 0 && !JSON.stringify(board).includes('ct-a')), line);
}

// ── 2. the partner sees a pick, then the locked move; a round where one hunter never picks (the AI at the deadline) ──
// ── 3. a disconnect mid-fight (the AI plays the seat at once), then a rejoin ──
async function timeoutAndRejoin() {
  console.log('\n[2] Partner transparency + a round where one hunter never picks (deadline ' + TURN_MS + ' ms)');
  const r = await room('c', 'd');
  const { H: C, G: D } = r;
  const v = C.view;
  const atk = v.moves.find(isAtk);
  const mark = D.frames.length;
  C.send({ type: 'pick', round: 1, moveId: atk.id, target: atk.targets && atk.targets[0] });
  const seen = await D.waitFor((m) => m.type === 'partner' && m.picked, 3000, mark);
  ok('the partner sees "picked" at once, without the move', !!(seen && seen.picked === true && seen.locked === false && seen.moveId === undefined && seen.round === 1), seen);
  const t0 = Date.now();
  C.send({ type: 'lock', round: 1 });
  const locked = await D.waitFor((m) => m.type === 'partner' && m.locked, 3000, mark);
  ok('...and the move (moveId + name) once it is locked', !!(locked && locked.moveId === atk.id && locked.name === atk.name && locked.connected === true), locked);
  const rd = await C.waitFor((m) => m.type === 'round' && m.round === 1, TURN_MS + 4000);
  const late = rd ? rd.at - v.deadlineMs : null;   // vs the round's own deadline (armed when the friend joined)
  ok('the round waits for the silent hunter, then resolves at the deadline', !!rd && late >= -300 && late < 3000, { late, lockToRound: rd ? rd.at - t0 : null });
  ok('the silent hunter was played by the AI (hunters[1].auto, events by h1)', !!(rd && rd.view.hunters[1].auto === true && rd.events.some((e) => e.who === 'h1')), rd && { auto: rd.view.hunters.map((h) => h.auto), whos: [...new Set(rd.events.map((e) => e.who))] });
  ok('the next view is round 2, picks cleared', !!(rd && rd.view.round === 2 && rd.view.mine === null && rd.view.partner && rd.view.partner.picked === false), rd && rd.view.round);

  console.log('\n[3] A disconnect mid-fight (the AI plays the seat), then a rejoin');
  const mC = C.frames.length;
  D.close();
  const gone = await C.waitFor((m) => m.type === 'partner' && m.connected === false, 4000, mC);
  ok('the partner is told: connected false', !!gone, gone);
  const v2 = C.view;
  const a2 = v2.moves.find(isAtk);
  const t1 = Date.now();
  C.send({ type: 'pick', round: 2, moveId: a2.id, target: a2.targets && a2.targets[0] });
  C.send({ type: 'lock', round: 2 });
  const rd2 = await C.waitFor((m) => m.type === 'round' && m.round === 2, TURN_MS + 4000, mC);
  ok('the away seat is played by the AI at once (no deadline wait)', !!rd2 && rd2.at - t1 < TURN_MS - 1000 && rd2.view.hunters[1].auto === true && rd2.view.hunters[1].connected === false, rd2 && { took: rd2.at - t1, h1: { auto: rd2.view.hunters[1].auto, connected: rd2.view.hunters[1].connected } });
  const D2 = new Hunter('CtDev2', T.d);
  const mC2 = C.frames.length;
  const back = await D2.open(r.code);
  ok('the rejoin gets the running fight (you 1, round 3, active)', !!(back.view && back.view.you === 1 && back.view.round === 3 && back.view.phase === 'active' && back.view.hunters[1].connected === true), back.view && { you: back.view.you, round: back.view.round, phase: back.view.phase });
  const here = await C.waitFor((m) => m.type === 'partner' && m.connected === true, 3000, mC2);
  ok('the partner is told: connected true', !!here, here);
  // both play round 3 by hand: it resolves with no AI on either seat
  const pickLock = (h) => { const p = choose(h.view, {}); h.send({ type: 'pick', round: 3, ...p }); h.send({ type: 'lock', round: 3 }); };
  pickLock(C); pickLock(D2);
  const rd3 = await C.waitFor((m) => m.type === 'round' && m.round === 3, TURN_MS + 3000);
  ok('after the rejoin both seats play again (auto false, false)', !!(rd3 && rd3.view.hunters[0].auto === false && rd3.view.hunters[1].auto === false), rd3 && rd3.view.hunters.map((h) => h.auto));
  // a stale round and an illegal move are refused
  const mE = D2.frames.length;
  D2.send({ type: 'pick', round: 1, moveId: a2.id });
  const stale = await D2.waitFor((m) => m.type === 'error', 3000, mE);
  ok('a stale round is refused (error STALE_ROUND)', !!(stale && stale.code === 'STALE_ROUND'), stale);
  const mF = D2.frames.length;
  D2.send({ type: 'pick', round: D2.view.round, moveId: 'not_a_move' });
  const bad = await D2.waitFor((m) => m.type === 'error', 3000, mF);
  ok('an illegal move is refused (error ILLEGAL_MOVE)', !!(bad && bad.code === 'ILLEGAL_MOVE'), bad);
  // a heal on the ally: its targets are you and your standing ally; the boss is refused; the ally sees it locked on them
  const heals2 = (h) => (h.view.moves || []).find((m) => m.kind === 'item' && Array.isArray(m.targets) && m.targets.length === 2);
  const healer = [D2, C].find((h) => h.view.hunters[h.view.you].alive && h.view.hunters[1 - h.view.you].alive && heals2(h));
  ok('a heal item offers you and your standing ally', !!healer, [D2, C].map((h) => (h.view.moves || []).filter((m) => m.kind === 'item').map((m) => [m.id, m.targets])));
  if (healer) {
    const other = healer === D2 ? C : D2, hv = healer.view, R = hv.round, hm = heals2(healer), allyId = 'h' + (1 - hv.you), meId = 'h' + hv.you;
    const mH = healer.frames.length;
    healer.send({ type: 'pick', round: R, moveId: hm.id, target: 'f0' });
    const bt = await healer.waitFor((m) => m.type === 'error', 3000, mH);
    ok('a heal aimed at the boss is refused (error BAD_TARGET)', !!(bt && bt.code === 'BAD_TARGET'), bt);
    const mO = other.frames.length, mH2 = healer.frames.length;
    healer.send({ type: 'pick', round: R, moveId: hm.id, target: allyId }); healer.send({ type: 'lock', round: R });
    const lk = await other.waitFor((m) => m.type === 'partner' && m.locked, 3000, mO);
    ok('the ally sees the heal locked on them (target = their id)', !!(lk && lk.moveId === hm.id && lk.target === allyId), lk);
    const op = choose(other.view, {}); other.send({ type: 'pick', round: R, ...op }); other.send({ type: 'lock', round: R });
    const rdH = await healer.waitFor((m) => m.type === 'round' && m.round === R, TURN_MS + 3000, mH2);
    const iev = rdH && rdH.events.find((e) => e.t === 'item');
    ok('the heal lands on the ally (item event: who you, target the ally; out of your bag)', !!(iev && iev.who === meId && iev.target === allyId && iev.item === hm.item &&
      rdH.view.hunters[hv.you].bag.filter((x) => x === hm.item).length === hv.hunters[hv.you].bag.filter((x) => x === hm.item).length - 1), rdH && { iev, bag: rdH.view.hunters[hv.you].bag });
  }
  // finish it so the pair is free again
  const { eh } = await playToEnd({ H: C, G: D2 });
  ok('the fight still ends normally', !!eh, eh);
  C.close(); D2.close();
}

// ── 5. Link Strike needs both ──
async function linkNeedsBoth() {
  console.log('\n[5] Link Strike needs both (bond 10 starts the meter at 30; Gate 1)');
  let E = null, F = null, ready = null;
  for (let tries = 1; tries <= 3 && !ready; tries++) {
    const r = await room('e', 'f', 1);
    E = r.H; F = r.G;
    if (tries === 1) ok('Bond 10 starts the Link meter at 30', E.view.link === 30 && E.view.bond === 10, { link: E.view.link, bond: E.view.bond });
    // fill the meter: both play (no Link) until it is ready; auto-play stops itself at a full meter so the test drives it
    const fillOnly = { choose: (x) => (x.linkReady ? null : choose(x, { link: false })) };
    E.opts = fillOnly; F.opts = fillOnly;
    E.auto = true; F.auto = true; E.play(); F.play();
    ready = await E.waitFor((m) => (m.view && m.view.linkReady && m.view.phase === 'active') || m.type === 'end', 60000);
    if (ready && ready.type === 'end') {   // the fight ended before the meter filled: another fight
      console.log('     try ' + tries + ': the fight ended at Link ' + (E.view && E.view.link) + ', again');
      ready = null; await F.waitFor((m) => m.type === 'end', 5000); E.close(); F.close();
    }
  }
  ok('the meter fills (linkReady)', !!ready, E && E.view && { link: E.view.link, round: E.view.round, phase: E.view.phase, done: E.view.done });
  if (!ready) { E.close(); F.close(); return; }
  await sleep(300);
  let v = E.view;
  const R = v.round, boss = (v.foes.find((f) => f.kind === 'main' && f.alive) || { id: 'f0' }).id;
  // round R: only E picks Link Strike -> E holds, the meter is kept
  E.send({ type: 'pick', round: R, moveId: 'link', target: boss }); E.send({ type: 'lock', round: R });
  const fp = choose(F.view, { link: false }); F.send({ type: 'pick', round: R, ...fp }); F.send({ type: 'lock', round: R });
  const one = await E.waitFor((m) => m.type === 'round' && m.round === R, TURN_MS + 3000);
  ok('one Link pick = a hold (no Link Strike), the meter kept', !!(one && one.events.some((e) => e.t === 'hold' && e.who === 'h0') && !one.events.some((e) => e.t === 'linkStrike') && (one.view.link >= 100 || one.view.done)), one && { ev: one.events.map((e) => e.t), link: one.view.link });
  v = E.view;
  if (!v || v.phase !== 'active' || !v.linkReady) { ok('the meter still full for the both-pick round', false, v && { phase: v.phase, link: v.link }); E.close(); F.close(); return; }
  // round R+1: both pick it -> the combined strike, the stagger, the meter spent
  E.send({ type: 'pick', round: R + 1, moveId: 'link', target: boss }); E.send({ type: 'lock', round: R + 1 });
  F.send({ type: 'pick', round: R + 1, moveId: 'link', target: boss }); F.send({ type: 'lock', round: R + 1 });
  const both = await E.waitFor((m) => m.type === 'round' && m.round === R + 1, TURN_MS + 3000);
  ok('both pick it = Link Strike + stagger, the meter spent', !!(both && both.events.some((e) => e.t === 'linkStrike') && both.events.some((e) => e.t === 'stagger') && (both.view.link < 100)), both && { ev: both.events.map((e) => e.t), link: both.view.link });
  E.opts = {}; F.opts = {};
  const { eh } = await playToEnd({ H: E, G: F }, 60000);
  ok('the link fight ends', !!eh);
  E.close(); F.close();
}

// ── 6. a non-friend cannot join (nor invite, nor open the socket); only the invitee takes the seat ──
async function gates() {
  console.log('\n[6] Gates: a non-friend cannot join');
  const inv = await api(T.a, 'POST', '/v1/coop-tower/invite', { friend: U.b[0], floor: 1, combatant: COMB_A });
  ok('invite ok', inv.ok === true, inv);
  const pending = await api(T.b, 'GET', '/v1/coop-tower/invites');
  ok('/invites shows it to the invitee ({ code, floor, from: { alias } })', !!(pending.invites || []).find((i) => i.code === inv.code && i.floor === 1 && i.from && i.from.alias === 'CtAlice'), pending);
  ok('a second invite from the same host -> ALREADY_IN_ROOM', (await api(T.a, 'POST', '/v1/coop-tower/invite', { friend: U.y[0], floor: 1, combatant: COMB_A })).code === 'ALREADY_IN_ROOM');
  const nf = await api(T.x, 'POST', '/v1/coop-tower/join', { code: inv.code, combatant: COMB_B });
  ok('a non-friend cannot join (NOT_FRIENDS)', nf.status === 403 && nf.code === 'NOT_FRIENDS', nf);
  const nf2 = await api(T.x, 'POST', '/v1/coop-tower/invite', { friend: U.a[0], floor: 1, combatant: COMB_B });
  ok('a non-friend cannot invite (NOT_FRIENDS)', nf2.status === 403 && nf2.code === 'NOT_FRIENDS', nf2);
  const other = await api(T.y, 'POST', '/v1/coop-tower/join', { code: inv.code, combatant: COMB_B });
  ok('a friend who was not invited cannot take the seat (ROOM_FULL)', other.status === 403 && other.code === 'ROOM_FULL', other);
  const noGate = await api(T.a, 'POST', '/v1/coop-tower/invite', { friend: U.y[0], floor: 2, combatant: COMB_A });
  ok('there is no Gate 2 (BAD_FLOOR: Gate 1 is the only gate)', noGate.status === 400 && noGate.code === 'BAD_FLOOR', noGate);
  let wsRefused = false;
  try { const h = new Hunter('X', T.x); await h.open(inv.code); h.close(); } catch { wsRefused = true; }
  ok('a non-participant cannot open the room\'s socket', wsRefused);
  const st = await api(T.x, 'GET', '/v1/coop-tower/state?code=' + inv.code);
  ok('nor read its state (NOT_PARTICIPANT)', st.ok === false && st.code === 'NOT_PARTICIPANT', st);
  const cancel = await api(T.a, 'POST', '/v1/coop-tower/leave', { code: inv.code });
  ok('the host cancels the lobby (phase cancelled)', cancel.ok && cancel.view && cancel.view.phase === 'cancelled', cancel.view && cancel.view.phase);
  const late = await api(T.b, 'POST', '/v1/coop-tower/join', { code: inv.code, combatant: COMB_B });
  ok('a cancelled invite cannot be joined (EXPIRED)', late.ok === false && late.code === 'EXPIRED', late);

  console.log('\n[7] An older build gets no invite; the invited friend\'s "Not now" tells the host');
  const old = await api(T.a, 'POST', '/v1/coop-tower/invite', { friend: U.z[0], floor: 1, combatant: COMB_A });
  ok('a friend whose app has no Co-op Gates yet -> NEEDS_UPDATE, no invite row (so no push)', old.status === 409 && old.code === 'NEEDS_UPDATE' &&
    d1("SELECT COUNT(*) AS n FROM coop_tower_invites WHERE guest_id = 'ct-z'")[0].n === 0, old);
  const me1 = await api(T.a, 'GET', '/v1/coop-tower/me');
  ok('/me ready: the friends whose app has it (CtBob, CtOtherFriend), not CtOldPhone', Array.isArray(me1.ready) && me1.ready.includes('ct-b') && me1.ready.includes('ct-y') && !me1.ready.includes('ct-z'), me1.ready);
  await api(T.z, 'GET', '/v1/coop-tower/invites');   // the update arrives: the app asks for its invites
  const me2 = await api(T.a, 'GET', '/v1/coop-tower/me');
  ok('...once CtOldPhone opens the new build, ready includes them', Array.isArray(me2.ready) && me2.ready.includes('ct-z'), me2.ready);
  const inv2 = await api(T.a, 'POST', '/v1/coop-tower/invite', { friend: U.z[0], floor: 1, combatant: COMB_A });
  ok('and the invite goes through', inv2.ok === true, inv2);
  const H2 = new Hunter('CtAlice', T.a);
  await H2.open(inv2.code);
  const mark = H2.frames.length;
  const no = await api(T.z, 'POST', '/v1/coop-tower/leave', { code: inv2.code });
  ok('"Not now" (leave before joining) declines', no.ok && no.view && no.view.phase === 'cancelled' && no.view.reason === 'declined', no.view && { phase: no.view.phase, reason: no.view.reason });
  const told = await H2.waitFor((m) => m.type === 'state' && m.view && m.view.phase === 'cancelled', 4000, mark);
  ok('the waiting host is told at once (state: cancelled, reason declined)', !!(told && told.view.reason === 'declined'), told && told.view);
  ok('the invite row is closed', d1(`SELECT status FROM coop_tower_invites WHERE code = '${inv2.code}'`)[0].status === 'closed');
  H2.close();
}

(async () => {
  let up = false;
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(BASE + '/health'); if (r.ok) { up = true; break; } } catch {}
    await sleep(500);
  }
  if (!up) { console.error('worker not reachable at ' + BASE + ' — is `wrangler dev` running?'); process.exit(2); }
  console.log('worker is up at ' + BASE);
  seed();
  for (const [k, [id, alias]] of Object.entries(U)) T[k] = await mint(id, alias);
  const steps = [playFloorOne, timeoutAndRejoin, linkNeedsBoth, gates];
  for (const s of steps) {
    try { await s(); } catch (e) { ok(s.name + ' (threw)', false, String(e && e.stack || e)); }
  }
  console.log('\nCo-op Tower integration: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
