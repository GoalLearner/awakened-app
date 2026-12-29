// shoot.mjs — capture the REAL 4.0 app's screens for the 4.0 App Store set.
//   node marketing/aso-4.0/shoot.mjs [name ...]   -> marketing/aso-4.0/raw/<name>.png (1320×2691)
// Boots the app from this repo on its own port (8091), seeds a demo hunter "Kael" (made-up allies Mara and Soren, never a
// real alias), drives each scene through the app's own preview / QA hooks, and screenshots at iPhone 16 Pro Max size
// (440 wide at 3×, below the status bar). frames.mjs then frames these with the headlines.
// 4.0: no habits. The roads, the rank and the fights come from Apple Health numbers (seeded in hb_leaderboard).
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const LANG = process.env.AWLANG || 'en';   // AWLANG=ja node marketing/aso-4.4/shoot.mjs
const RAW = join(HERE, 'raw-' + LANG);
const PORT = Number(process.env.PORT || 8091);
const URL = `http://localhost:${PORT}/`;
const H = 3600e3;

const day = (off) => new Date(Date.now() - off * 86400000).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });

// Thirty lived-in days: steps, stairs, calories, sleep. Today is mid-afternoon.
function health(today, past = 30) {
  const steps = {}, flights = {}, energy = {}, sleep = {}, workout = {};
  for (let i = 1; i <= past; i++) {
    steps[day(i)] = 3800 + ((i * 1777) % 5200);
    flights[day(i)] = 3 + ((i * 7) % 9);
    energy[day(i)] = 280 + ((i * 53) % 420);
    sleep[day(i)] = 6.4 + ((i * 3) % 13) / 10;
  }
  steps[day(0)] = today.steps; flights[day(0)] = today.flights; energy[day(0)] = today.energy; sleep[day(0)] = today.sleep;
  return JSON.stringify({ steps_daily: steps, flights_daily: flights, energy_daily: energy, sleep_hours_daily: sleep, workout_daily: workout });
}
function winDays() {
  const d = {}, led = {};
  for (let i = 0; i <= 26; i++) if (i % 9 !== 5) { d[day(i)] = 2 + (i % 3); led[day(i)] = { raw: 60 + (i * 13) % 70, co: {}, top: 100 }; }
  return [JSON.stringify(d), JSON.stringify(led)];
}

function seedScript() {
  return ([ex]) => {
    try {
      if (sessionStorage.getItem('__shoot')) return; sessionStorage.setItem('__shoot', '1');
      localStorage.clear();
      const set = (k, v) => localStorage.setItem(k, v);
      const d = new Date(); const ymd = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_bosses_engagement_migrated', 'hb_first_completion_bonus_v1',
        'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_tour_quests_v1', 'hb_tour_items_v1',
        'hb_healthkit_prompted', 'hb_asc_nudge_v1', 'hb_v4_letter'].forEach((k) => set(k, '1'));
      set('hb_whats_new_seen', '99.99.99'); set('hb_fri_banner_' + ymd, '1'); set('hb_daily_insight_last_shown', ymd);
      set('hb_onboarding_first_xp_date', '2026-07-01');
      set('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
      set('hb_v4', '{"at":1,"fresh":1}');
      set('hb_habits', '[]');
      set('hb_name', 'Kael');
      set('hb_lang', (ex && ex.__lang) || 'en');
      // signed in as Kael (the localhost stub), so the profile never reads "DevUser"; the starter checklist is put away
      set('hb_user', JSON.stringify({ sub: 'localhost-dev-user', alias: 'Kael', jwt: 'LOCALHOST_DEV_STUB', jwt_expires_at: Date.now() + 864e8, signed_in_date: ymd }));
      set('hb_first_steps_v1', JSON.stringify({ claimed: {}, dismissed: true }));
      set('hb_points', '2400');                                       // C rank (each scene may override)
      set('hb_training', 'balanced');
      set('hb_stats', JSON.stringify({ STR: { pts: 1900 }, VIT: { pts: 1700 }, INT: { pts: 1500 }, FOCUS: { pts: 1800 }, WILL: { pts: 1600 }, WLT: { pts: 900 } }));
      set('hb_bosses', JSON.stringify({ the_steel_wolf: { kill_count: 14 }, the_glass_strider: { kill_count: 6 }, the_insomniac: { kill_count: 9 }, the_carouser: { kill_count: 11 },
        the_dream_tyrant: { kill_count: 3 }, the_iron_warden: { kill_count: 2 }, the_patient_flame: { kill_count: 2 } }));
      const o = new Date(Date.now() - 47 * 86400000);
      set('hb_origin_beginning', JSON.stringify({ migrated: true, text: 'Kael was nothing yet. But on this day he made the only choice that matters: to begin.',
        dateISO: o.getFullYear() + '-' + String(o.getMonth() + 1).padStart(2, '0') + '-' + String(o.getDate()).padStart(2, '0'),
        dateDisplay: o.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) }));
      set('hb_souls', JSON.stringify({ balance: 4860, totalEarned: 9400, totalSpent: 4540, lastDailyBonusDate: ymd }));
      set('hb_lb_cache_step_total', JSON.stringify({ fetched_at: Date.now(), top: [], me: { rank: 12, current_value: 38420, alias: 'Kael' } }));
      Object.keys(ex || {}).forEach((k) => set(k, ex[k]));
    } catch (_) {}
  };
}

// A duo hunt for the co-op scene, served by a stubbed Auth (no network, no real hunters).
function coopStub() {
  return () => {
    const now = Date.now(), H = 3600e3;
    const inst = {
      id: 'shoot1', boss_id: 'the_coursing_dread', boss_rank: 'C', metric: 'steps', status: 'active', result: null, role: 'challenger', auto: false,
      goal_steps: 12000, reward_souls: 400, party_size: 2,
      party: [{ user_id: 'me', alias: 'Kael', role: 'challenger', steps: 5210, joined: true }, { user_id: 'm1', alias: 'Mara', role: 'ally', steps: 4380, joined: true }],
      combined_steps: 9590, part_cap: 7200,
      challenger: { user_id: 'me', alias: 'Kael', steps: 5210 }, partner: { user_id: 'm1', alias: 'Mara', steps: 4380 },
      starts_at: new Date(now - 7 * H).toISOString(), ends_at: new Date(now + 17 * H).toISOString(), time_remaining_ms: 17 * H, resolved_at: null,
      created_at: '2026-12-02 15:00:00', updated_at: '2026-12-02 15:00:00',
    };
    const patch = (au) => {
      if (!au || au.__shootPatched) return; au.__shootPatched = true;
      au.getBackendUserId = () => 'me'; au.isMember = () => true;
      au.coopBossList = async () => ({ ok: true, instances: [inst], auto_off: [] });
      au.coopBossGet = async () => ({ ok: true, instance: inst });
      au.coopBossResolve = async () => ({ ok: true, resolved: false, instance: inst });
      au.coopBossClaim = async () => ({ ok: true, first: true });
      au.submitVerifiedEvents = async () => ({ ok: true });
      au.coopPacts = async () => ({ ok: true, day: '', pacts: {} });
      au.coopBossEmote = async () => ({ ok: true });
    };
    let real;
    Object.defineProperty(window, 'Auth', { configurable: true, get() { return real; }, set(v) { real = v; try { patch(v); } catch (_) {} } });
  };
}

async function boot(browser, extra, init, at) {
  const ctx = await browser.newContext({
    viewport: { width: 440, height: 897 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
    serviceWorkers: 'block', timezoneId: 'America/Los_Angeles', colorScheme: 'dark',
  });
  const page = await ctx.newPage();
  if (init) await page.addInitScript(init);
  // a celebration that a seeded rank sets off would cover the screen: keep them out (and the results screen, but in the victory scene)
  await page.addInitScript((css) => { const add = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('shoot-k')) { const st = document.createElement('style'); st.id = 'shoot-k'; st.textContent = css; r.appendChild(st); } }; add(); document.addEventListener('DOMContentLoaded', add); },
    '.arise-overlay,.ach-popup,#ach-popup,#achievement-popup,#rankup-screen,#divup-screen,#awakened-splash,#upd-banner' + (extra && extra.__keepResults ? '' : ',#boss-result-overlay') + '{display:none!important}');
  await page.addInitScript(seedScript(), [{ ...(extra || {}), __lang: LANG }]);
  if (at) await page.clock.setFixedTime(new Date(at));
  await page.goto(URL);
  await page.waitForSelector('#tab-profile', { timeout: 20000 });
  await page.waitForTimeout(2600);
  await page.evaluate(() => {
    const s = document.getElementById('awakened-splash'); if (s) s.remove();
    ['wn-overlay', 'wn-modal', 'modal-overlay', 'welcome-overlay', 'fri-challenge-modal', 'cin-onboarding', 'fa-coachmark-overlay', 'v4-letter'].forEach((id) => {
      const el = document.getElementById(id); if (el && !el.classList.contains('hidden')) el.classList.add('hidden');
    });
  });
  return { ctx, page };
}

const tab = async (page, id) => { await page.locator('#' + id).dispatchEvent('click'); await page.waitForTimeout(1400); };
const skip = (page) => page.mouse.click(30, 30);
const SCENES = {
  async hunts(page) { await tab(page, 'tab-habits'); },
  async victory(page) {
    await page.evaluate(() => window.__queueBossResult({ bossId: 'the_marathon_wraith', bossName: 'The Marathon Wraith', rank: 'C', kill_count: 1,
      conditionLabel: 'Walk 4,000+ steps in a single day', souls: 260, drop: { cardId: 'x', name: 'Greaves of the Endless Road', rarity: 'ultra_rare', wasFirst: true }, mercy: null }));
    await page.waitForSelector('#boss-result-overlay .hr-frame', { timeout: 8000 });
    await page.waitForTimeout(600); await skip(page); await page.waitForTimeout(1800);
  },
  async status(page) { await tab(page, 'tab-profile'); },
  async coop(page) {
    await page.waitForFunction(() => typeof window.__coopOpenDashboard === 'function', null, { timeout: 15000 });
    await page.evaluate(() => window.__coopOpenDashboard());
    await page.waitForSelector('[data-coop-hunt="shoot1"]', { timeout: 10000 });
    await page.locator('[data-coop-hunt="shoot1"]').dispatchEvent('click');
    await page.waitForSelector('.chd-battle', { timeout: 10000 });
    await page.waitForTimeout(1600);
  },
  async streak(page) {   // the 8K Streak board on January 13, with made-up hunters
    await page.evaluate(() => {
      const A = window.Auth, me = (A.getCurrentUser() || {}).alias || 'Kael', saved = {};
      for (let i = 0; i < 12; i++) saved['2027-01-' + String(i + 1).padStart(2, '0')] = 8200 + (i * 977) % 5200;
      { const old = JSON.parse(localStorage.getItem('hb_leaderboard') || '{}'); localStorage.setItem('hb_leaderboard', JSON.stringify({ ...old, steps_daily: { ...(old.steps_daily || {}), ...saved, '2027-01-13': 5120 } })); }
      localStorage.setItem('hb_streak_8k_saved', JSON.stringify({ u: (A.getCurrentUser() || {}).sub || '', first: '2027-01-01', d: saved, h: {} }));
      const mine = { rank: 4, days: 12, steps: 128400, current: 12, end: null, alive: true };
      A.submitStreak8k = async () => ({ ok: true, rows: [], me: mine });
      const N = [['Mara', 12, 171204, 1], ['Soren', 12, 158930, 1], ['Ilya', 12, 140377, 1], [me, 12, 128400, 1], ['Nadia', 12, 119846, 1], ['Bram', 11, 133052, 0], ['Yuki', 11, 104871, 1], ['Tomas', 9, 96240, 0], ['Freya', 9, 88115, 1], ['Oren', 8, 79460, 1], ['Lena', 7, 71902, 0], ['Dario', 7, 66018, 1]];
      A.fetchStreak8k = async () => ({ ok: true, me: mine, rows: N.map((r, i) => ({ rank: i + 1, alias: r[0], days: r[1], steps: r[2], alive: !!r[3] })) });
      A.fetchLeaderboardTop = async () => ({ ok: true, top: [], me: { rank: 12, current_value: 38420, alias: 'Kael' } }); A.fetchLastWeekSteps = async () => ({ ok: true, records: [] });
      A.fetchLeaderboardArchive = async (week) => ({ ok: true, week, records: [], me: null, weeksAvailable: [week] });
      A.fetchStep100kClub = async () => ({ ok: true, members: [], me: null }); A.fetchLeaderboardHallOfFame = async () => ({ ok: true, records: [], me_best: null });
      localStorage.setItem('hb_lb_tap_tip_v1', '1'); window.openLeaderboardRanking('step_total');
    });
    await page.locator('[data-lb-tab="streak-8k"]').click(); await page.waitForSelector('.sk8-r:not(.sk8-h)', { timeout: 10000 }); await page.waitForTimeout(1500);
  },
  async friends(page) { await tab(page, 'tab-quests'); await page.waitForTimeout(1500); },
  async battle(page) {
    await tab(page, 'tab-profile');
    await page.evaluate(() => document.getElementById('sc-arena-btn').click());
    await page.waitForTimeout(2500);
    await page.evaluate(() => document.querySelector('#arena-body [data-ar="fight"][data-floor="38"]').click());
    await page.waitForSelector('#arena-body [data-ar="introgo"]', { timeout: 8000 });
    await page.click('#arena-body [data-ar="introgo"]');
    await page.waitForTimeout(1200);
    if (await page.$('#arena-body .pkb2-intro')) await page.click('#arena-body .pkb2-intro');
    await page.waitForSelector('#arena-body .ar-bmoves:not(.lock) [data-ar="move"]', { timeout: 15000 });
    await page.waitForFunction(() => { const s = window.__bfx && window.__bfx.state(); return !!s && s.lib === 'ready' && Object.values(s.json).every((v) => v === 'ready'); }, null, { timeout: 15000 });
    await page.evaluate(() => { const s = window.Arena._live.sess(); s._surge = 1; s.rng = () => 0.5; window.Arena._live.paint(); });
    await page.click('#pkb-surge');
    await page.waitForSelector('#pkb-stage [data-bfx="thunder-element"]', { timeout: 12000 });
    await page.waitForSelector('#arena-body .ar-bmoves:not(.lock) [data-ar="move"]', { timeout: 15000 }); await page.waitForTimeout(1200);   // the boss in full view
  },
  async tower(page) {
    await tab(page, 'tab-profile');
    await page.evaluate(() => document.getElementById('sc-arena-btn').click());
    await page.waitForTimeout(3000);
  },
  async relics(page) {
    await tab(page, 'tab-items');
    await page.evaluate(() => {
      const t = (k) => document.querySelector('[data-section-toggle="' + k + '"]');
      const m = t('mythic'); if (m && m.getAttribute('aria-expanded') === 'true') m.click();
      const u = t('ultra_rare'); if (u && u.getAttribute('aria-expanded') !== 'true') u.click();
    });
    await page.waitForTimeout(900);
    await page.evaluate(() => { const sec = document.querySelector('.pokedex-section--mythic'); if (sec) sec.scrollIntoView({ block: 'start' }); });
    await page.waitForTimeout(1200);
  },
  async worldgate(page) {
    await page.evaluate(() => window.__wgm.show({ boss: 'The Drowned Abbot', hunters: 41, pool: 1284000, fell: 'Sat 26 Sep',
      mvps: [{ alias: 'Kael', rank: 'C', steps: 48210 }, { alias: 'Mara', rank: 'B', steps: 41377 }, { alias: 'Soren', rank: 'D', steps: 36902 }],
      you: 1, meSteps: 48210, mePos: 1, bonus: [150, 100, 50], bounty: 200 }));
    await page.waitForTimeout(5200);
  },
  async briefing(page) {
    await page.evaluate(() => window.__previewTodaysBriefing());
    await page.waitForTimeout(3200);
  },
  async ledger(page) {
    await tab(page, 'tab-habits');
    await page.locator('[data-vows-view="ledger"]').first().dispatchEvent('click');
    await page.waitForTimeout(1400);
  },
};

const [WD, WL] = winDays();
const BASE = { hb_win_days: WD, hb_win_ledger: WL };
const OWNED = ['trail_worn_boots', 'pendant_of_the_wakeful', 'sleepwalkers_cloak', 'alphas_mantle', 'titan_oathblade', 'crown_of_deep_rest',
  'glass_path_boots', 'wardens_plate', 'crown_of_the_ascendant', 'greaves_of_the_endless_road', 'ashen_monarchs_cape', 'keystone_pendant',
  'ten_thousand_step_blade', 'amulet_of_the_kept_word', 'gauntlets_of_ten_thousand_days', 'boots_of_the_long_road'];
const ARENA = JSON.stringify({ rating: 1000, bestRating: 1000, currentFloor: 38, highestCleared: 37, wins: 41, losses: 6, streak: 5, bestStreak: 9,
  dailyDate: '', dailyLosses: 0, reclaimDate: '', reclaimFloors: [], reclaimSouls: 0 });
const STRONG = JSON.stringify({ STR: { pts: 2400 }, VIT: { pts: 2200 }, INT: { pts: 1900 }, FOCUS: { pts: 2100 }, WILL: { pts: 2000 }, WLT: { pts: 1500 } });
const SEEDS = {
  hunts: { ...BASE, hb_leaderboard: health({ steps: 3420, flights: 6, energy: 310, sleep: 7.2 }) },                      // C: three plates, two beaten
  victory: { ...BASE, __keepResults: '1', hb_leaderboard: health({ steps: 0, flights: 0, energy: 0, sleep: 0 }, 0) },   // no numbers: nothing else is struck before it
  status: { ...BASE, hb_arena_v2: ARENA, hb_ascent_opening_seen_v1: '1', hb_points: '8400', hb_stats: STRONG, hb_leaderboard: health({ steps: 6240, flights: 9, energy: 520, sleep: 7.6 }) },   // A
  coop: { ...BASE, hb_leaderboard: health({ steps: 5210, flights: 6, energy: 310, sleep: 7.2 }) },
  battle: { ...BASE, hb_ascent_opening_seen_v1: '1', hb_dev_ults: '1', hb_ult_choice: 'storm', hb_ult_owned: JSON.stringify(['feast', 'hellfire', 'storm', 'arise']),
    hb_hunter_build: JSON.stringify({ slots: [null, null, null, 'titan_oathblade', null, null, null, null] }),
    hb_inventory: JSON.stringify({ cards: { titan_oathblade: { discovered: true, count: 1, first_acquired_date: '2026-09-20' } } }), hb_arena_v2: ARENA, hb_stats: STRONG },
  tower: { ...BASE, hb_ascent_opening_seen_v1: '1', hb_arena_v2: ARENA, hb_stats: STRONG },
  relics: { ...BASE, hb_inventory: JSON.stringify({ cards: Object.fromEntries(OWNED.map((id, i) => [id, { discovered: true, count: 1, first_acquired_date: '2026-09-' + String(10 + (i % 18)).padStart(2, '0') }])) }) },
  worldgate: { ...BASE },
  briefing: { ...BASE, hb_leaderboard: health({ steps: 820, flights: 1, energy: 60, sleep: 7.4 }) },
  ledger: { ...BASE, hb_leaderboard: health({ steps: 3420, flights: 6, energy: 310, sleep: 7.2 }) },
};
SEEDS.streak = { ...BASE, hb_leaderboard: health({ steps: 5120, flights: 6, energy: 310, sleep: 7.2 }) }; SEEDS.friends = { ...BASE, hb_leaderboard: health({ steps: 5210, flights: 6, energy: 310, sleep: 7.2 }) };
const INIT = { coop: coopStub(), friends: coopStub() };

async function main() {
  mkdirSync(RAW, { recursive: true });
  const server = spawn(process.execPath, [join(ROOT, 'serve.mjs')], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 900));
  let browser;
  for (const channel of ['msedge', 'chrome', undefined]) {
    try { browser = await chromium.launch({ channel, headless: true }); break; } catch (_) { /* next */ }
  }
  try {
    const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SCENES);
    for (const name of names) {
      const { ctx, page } = await boot(browser, SEEDS[name], INIT[name], name === 'streak' ? '2027-01-13T21:41:00Z' : null);
      try {
        await SCENES[name](page);
        await page.screenshot({ path: join(RAW, name + '.png') });
        console.log('saved raw/' + name + '.png');
      } catch (e) { console.log('SCENE FAILED ' + name + ': ' + String(e.message || e).split('\n')[0]); }
      await ctx.close();
    }
  } finally {
    await browser.close();
    server.kill();
  }
}
main().catch((e) => { console.error('SHOOT FAILED:', e); process.exit(1); });
