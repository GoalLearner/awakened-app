/**
 * W1706 (owner 2026-12-31: "Make sure there's no malfunctions or repeated celebration screens or any celebrations that overlap with
 * old celebrations or anything. Want the celebrations to be as smooth as possible.") — the medium wins: the best day of steps, day 45
 * of the 8K Challenge, a look earned, an Ascent boss. One screen at a time, each win once. The real fights are in smoke (W1064) and
 * boss-music; the wardrobe's own rounds in wardrobe-earn.
 */
import { test, expect, Page } from '@playwright/test';

const RONIN = 'avatar-skin-ronin.png';
async function boot(page: Page, o: { w?: number; h?: number; lang?: string; past?: number[]; member?: boolean } = {}) {
  await page.setViewportSize({ width: o.w || 390, height: o.h || 844 });
  await page.addInitScript(([lang, past]) => {
    (window as any).__shared = [];
    (window as any).__shadowDice = () => 1;   // no shadow by chance: its own test below asks for one
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(navigator, 'share', { configurable: true, value: async (d: any) => { const f = d.files && d.files[0]; (window as any).__shared.push({ name: f && f.name, size: f && f.size }); } });
    if (localStorage.getItem('__mw')) return; localStorage.setItem('__mw', '1');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_fm_pointer_seen',
      'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1', 'hb_bosses_engagement_migrated', 'hb_v4_letter', 'hb_board_consent_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_v4', '{"at":1,"fresh":1}'); localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
    localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 })); localStorage.setItem('hb_name', 'Kael'); localStorage.setItem('hb_earn_bg_seen_v1', '[]');
    localStorage.setItem('hb_best_day_steps_v1', '0');
    const daily: Record<string, number> = {};
    (past as number[]).forEach((s, i) => { const d = new Date(); d.setDate(d.getDate() - i - 1); daily[d.toLocaleDateString('en-CA')] = s; });
    localStorage.setItem('hb_leaderboard', JSON.stringify({ steps_daily: daily }));
    if (lang) localStorage.setItem('hb_lang', lang as string);
  }, [o.lang || '', o.past || []] as any);
  await page.goto('/');
  await ready(page, !!o.member);
}
async function ready(page: Page, member = false) {
  await page.waitForFunction(() => !!(window as any).__medWin && !!(window as any).__booted && !!(window as any).__sk8);
  await page.addStyleTag({ content: '#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important}' });
  await page.evaluate((member) => { document.getElementById('awakened-splash')?.remove(); const A = (window as any).Auth; A.isMember = () => member; }, member);
}
// Other wins the same steps bring (a daily gate, its drop, a division up) stand in front of these: tap them through.
const OTHERS = '#boss-result-overlay:not(.hidden) .hr-frame, #reveal-overlay:not(.hidden) #reveal-keep:not(.hidden), #reveal-overlay:not(.hidden), #divup-screen:not(.hidden), #statup-ov.statup-ov--on, #goal-won button, #sk-pop .sk-later';
const passOthers = (page: Page) => page.evaluate((s) => { const e = document.querySelector(s) as HTMLElement | null; if (e) e.click(); return !!e; }, OTHERS);
async function settle(page: Page) {   // until only one of ours, or nothing, is up
  for (let quiet = 0, i = 0; i < 80 && quiet < 6; i++) { quiet = (await passOthers(page)) ? 0 : quiet + 1; await page.waitForTimeout(250); }
}
const steps = (page: Page, n: number) => page.evaluate((n) => (window as any).__sk8.steps(n), n);
const today = (page: Page) => page.evaluate(() => new Date().toLocaleDateString('en-CA'));
const C = '#med-win', WEEK = [15940, 9000, 8200, 7000, 12000, 6400, 9900, 3000];

test('the steps cards: one at a time, buttons wake after it lands, Share gives a picture, Continue closes', async ({ page }) => {
  const errs: string[] = []; page.on('pageerror', (e) => errs.push(String(e)));
  await boot(page);
  for (const [kind, d, says] of [['best', { steps: 17312, before: 15940 }, ['17,312', 'steps today', 'Best Day Ever', '15,940']], ['day45', { days: 45 }, ['8K Challenge', '45 Days in a Row', '15 more days and the boots are yours.']]] as [string, unknown, string[]][]) {
    expect(await page.evaluate(([k, d]) => [(window as any).__medWin.steps(k, d, { preview: true }), (window as any).__medWin.steps(k, d, { preview: true })], [kind, d] as any)).toEqual([true, false]);
    await page.keyboard.press('Escape'); await expect(page.locator(C)).not.toHaveClass(/mw-done/);
    expect(await page.locator(C + ' .mw-b').evaluate((e) => getComputedStyle(e).pointerEvents)).toBe('none');
    await expect(page.locator(C)).toHaveClass(/mw-done/);
    for (const t of says) await expect(page.locator(C)).toContainText(t);
    await page.locator(C + ' [data-mw-share]').click();
    await expect.poll(() => page.evaluate(() => (window as any).__shared.length)).toBe(1);
    const s = await page.evaluate(() => (window as any).__shared.pop());
    expect(s.name).toBe('awakened.png'); expect(s.size).toBeGreaterThan(150_000);
    await page.locator(C + ' [data-mw-on]').click(); await expect(page.locator('.mw')).toHaveCount(0);
  }
  expect(errs).toEqual([]);
});

test('the best day: against the days before it, once a day, never twice', async ({ page }) => {
  await boot(page, { past: WEEK });
  await steps(page, 9000); await settle(page); await expect(page.locator('.mw')).toHaveCount(0);
  await steps(page, 16500); await settle(page);
  await expect(page.locator(C)).toContainText('Best Day Ever', { timeout: 8000 });
  await expect(page.locator(C + ' .mw-bars')).toHaveText('Before15,940Today16,500');
  await page.locator(C + ' [data-mw-on]').click(); await expect(page.locator('.mw')).toHaveCount(0);
  await steps(page, 17400); await settle(page); await expect(page.locator('.mw')).toHaveCount(0);
  await page.reload(); await ready(page);
  await steps(page, 18800); await settle(page); await expect(page.locator('.mw')).toHaveCount(0);
});

for (const first of ['card', 'shadow']) test('a shadow rising and the best day never share the screen: the ' + first + ' first', async ({ page }) => {
  await boot(page, { past: WEEK });
  const arise = page.locator('.arise-overlay'), card = page.locator('.mw');
  const kill = () => page.evaluate(() => { const w = window as any; w.__shadowDice = () => 0; w.__shadowKill('the_glass_strider'); w.__shadowDice = () => 1; });
  await steps(page, 9000); await settle(page);
  if (first === 'card') {
    await steps(page, 16500); await settle(page); await expect(page.locator(C)).toContainText('Best Day Ever', { timeout: 8000 });
    await kill(); await page.waitForTimeout(2500); await expect(arise).toHaveCount(0);
    await page.locator(C + ' [data-mw-on]').click();
    await expect(arise).toHaveCount(1, { timeout: 10_000 }); await expect(card).toHaveCount(0);
  } else {
    await kill(); for (let i = 0; i < 40 && !(await arise.count()); i++) { await passOthers(page); await page.waitForTimeout(250); }   // a boss result may still stand in front of it
    await expect(arise).toHaveCount(1);
    await steps(page, 16500); await page.waitForTimeout(4000); await expect(card).toHaveCount(0);
    for (let i = 0; i < 40 && await arise.count(); i++) { await page.evaluate(() => (document.querySelector('.arise-overlay') as HTMLElement | null)?.click()); await page.waitForTimeout(250); }
    await settle(page); await expect(page.locator(C)).toContainText('Best Day Ever', { timeout: 8000 }); await expect(arise).toHaveCount(0);
  }
});

test('the best day keeps quiet with less than a week behind it', async ({ page }) => {
  await boot(page, { past: [9000, 8000, 7000] });
  await steps(page, 16500); await settle(page); await expect(page.locator('.mw')).toHaveCount(0);
});

test('day 45: on the day, once a streak; a new streak earns it again', async ({ page }) => {
  await boot(page);
  const d = await today(page), at = (current: number, end = d) => page.evaluate((m) => (window as any).__medWin.day45(m), { current, end });
  for (const [n, end] of [[44, d], [60, d], [46, '2026-01-05']] as [number, string][]) { await at(n, end); await page.waitForTimeout(700); await expect(page.locator('.mw')).toHaveCount(0); }
  await at(59); await expect(page.locator(C)).toContainText('1 more day and the boots are yours.', { timeout: 6000 });
  await page.locator(C + ' [data-mw-on]').click(); await expect(page.locator('.mw')).toHaveCount(0);
  await at(59); await page.waitForTimeout(1200); await expect(page.locator('.mw')).toHaveCount(0);
  await at(45); await expect(page.locator(C)).toContainText('45 Days in a Row', { timeout: 6000 });
});

test('a new look: a free player keeps it but cannot wear it, a member wears it', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => { const A = (window as any).Auth; A.memberLive = () => true; A.isPaid = () => false; });
  const play = () => page.evaluate(() => { (window as any).__r = null; (window as any).__earnPlay([{ t: 'sk', id: 'ronin' }]).then((v: boolean) => { (window as any).__r = v; }); });
  await play();
  await expect(page.locator('#earn-ce')).toContainText('Members can wear it.');
  await expect(page.locator('#earn-ce .ex-b-eq')).toHaveCount(0);
  await page.locator('#earn-ce [data-ex-on]').click(); await expect(page.locator('.mw')).toHaveCount(0);
  expect(await page.evaluate(() => [(window as any).__r, localStorage.getItem('hb_avatar_skin')])).not.toContain(RONIN);
  expect(await page.evaluate(() => (window as any).__r)).toBe(true);   // seen: it does not come back
});

// The one that matters: five wins land in the same moment.
test('five wins at once: one screen at a time, the biggest first, each once', async ({ page }) => {
  test.setTimeout(90_000);
  const errs: string[] = []; page.on('pageerror', (e) => errs.push(String(e)));
  await boot(page, { past: WEEK, member: true });
  await page.evaluate((ronin) => {
    const w = window as any, SEE: Record<string, string> = { boss: '#boss-result-overlay:not(.hidden) .hr-frame', big: '#big-win', earn: '#earn-ce', day45: '.mw-day45', best: '.mw-best', streak: '#sk-pop', goal: '#goal-won', reveal: '#reveal-overlay:not(.hidden)', div: '#divup-screen:not(.hidden)' };
    w.__seen = []; w.__two = [];
    let was: string[] = [];
    const look = () => {
      const on = Object.keys(SEE).filter((k) => { const e = document.querySelector(SEE[k]); return !!e && (e as HTMLElement).getClientRects().length > 0; });
      if (on.length > 1) w.__two.push(on.join('+'));
      on.filter((k) => !was.includes(k)).forEach((k) => w.__seen.push(k)); was = on; requestAnimationFrame(look);
    };
    look();
    const A = w.Auth, day = new Date().toLocaleDateString('en-CA');
    A.getBackendUserId = () => 'me'; A.fetchEntitlements = async () => ({ ok: true, skins: [ronin], premium: true, member: true });
    A.earnSkins = async () => ({ ok: true, skins: [ronin], granted: w.__given ? [] : ((w.__given = 1), [ronin]), progress: { opened: { best: 3, current: 3 }, flame: { best: 0 } } });
    w.__sk8.steps(17400); w.__earn.tick(true); w.__medWin.day45({ current: 45, end: day });
    w.__queueBossResult({ bossId: 'the_steel_wolf', bossName: 'The Steel Wolf', rank: 'E', kill_count: 901, conditionLabel: 'Walk 6,000+ steps in a single day', souls: 120, drop: null, mercy: null });
    w.__bigWin.queue('week100k', { total: 104200, days: [14000, 11200, 17300, 9100, 16400, 20600, 15600] });
  }, RONIN);
  // close whatever is up until nothing is left
  for (let quiet = 0, i = 0; i < 140 && quiet < 10; i++) {
    const hit = await page.evaluate(() => {
      const b = document.querySelector('#big-win.bw-done [data-bw-on], #earn-ce.mw-done .ex-b-eq, .mw.mw-done [data-mw-on]') as HTMLElement | null;
      if (b) b.click(); return !!b || !!document.querySelector('.mw,#big-win');
    });
    quiet = (await passOthers(page)) || hit ? 0 : quiet + 1; await page.waitForTimeout(300);
  }
  const r = await page.evaluate(() => ({ seen: (window as any).__seen as string[], two: (window as any).__two, left: (window as any).__stage.keys() }));
  expect(r.two).toEqual([]);   // never two at once
  for (const k of ['boss', 'big', 'earn', 'day45', 'best']) expect([k, r.seen.filter((x) => x === k).length]).toEqual([k, k === 'best' ? 0 : k === 'boss' ? expect.any(Number) : 1]);   // the best day waits for the next reading: another steps card has just been up
  const at = (k: string) => r.seen.indexOf(k);
  expect(at('boss')).toBeGreaterThanOrEqual(0);
  expect([at('boss') < at('big'), at('big') < at('earn')]).toEqual([true, true]);   // day 45 may open first: nothing else was up yet
  expect(r.left.filter((k) => k !== 'ach')).toEqual([]);
  expect(errs).toEqual([]);
});

for (const [w, h, lang] of [[320, 568, ''], [375, 667, 'de'], [390, 844, 'ja'], [430, 932, 'es']] as const) test(`they fit ${w} x ${h}${lang ? ' in ' + lang : ''}`, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await boot(page, { w, h, lang, member: true });
  const run: [string, string][] = [["__medWin.steps('best',{steps:17312,before:15940},{preview:true})", '[data-mw-on]'], ["__medWin.steps('day45',{days:45},{preview:true})", '[data-mw-on]'],
    ["void __earnPlay([{t:'sk',id:'ronin'}],{preview:true})", '.ex-b-lt'], ["void __earnPlay([{t:'sk',id:'ronin'},{t:'sk',id:'verdant'},{t:'sk',id:'stardust'},{t:'bg',id:'bg-floor102'},{t:'bg',id:'bg-floor105'},{t:'bg',id:'bg-founder'},{t:'bg',id:'bg-floor101'}],{preview:true})", '.ex-b-lt'],
    ['__bcPreview(90)', '']];
  for (const [js, close] of run) {
    await page.evaluate((js) => { (0, eval)('window.' + js.replace(/^void /, '')); }, js);
    await expect(page.locator('.mw.mw-done')).toHaveCount(1); await page.waitForTimeout(150);
    const r = await page.evaluate(() => {
      const box = document.querySelector('.mw-c')!.getBoundingClientRect();
      const out = [...document.querySelectorAll('.mw-tx > *, .mw-b button, .mw-pl, .mw-tl button')].filter((e) => { const x = e.getBoundingClientRect(); return x.left < 0 || x.right > innerWidth + 0.5 || x.bottom > innerHeight + 0.5 || x.top < 0 || (e as HTMLElement).scrollWidth > (e as HTMLElement).clientWidth + 1; }).map((e) => e.className || e.tagName);
      return { top: box.top >= -1, bottom: box.bottom <= innerHeight + 1, out, still: getComputedStyle(document.querySelector('.mw-c')!).animationName, text: (document.querySelector('.mw-tx') as HTMLElement).innerText };
    });
    expect([js, r.top, r.bottom, r.out, r.still]).toEqual([js, true, true, [], 'none']);
    if (lang) expect(r.text).not.toMatch(/\b(New|Share|Continue|Wear|Later|today|Best Day|Days in|Keep climbing|Leave)\b/);
    if (close) { await page.locator('.mw ' + close).click(); await expect(page.locator('.mw')).toHaveCount(0); }
  }
});

// W1710 — owner 2027-01-01: "Investigate why the frame went missing on his" (the co-op win on his iPhone). Safari does not count a
// border picture as something to draw: a frame on a layer of its own whose border colour is fully transparent is left out. Every
// frame keeps a colour nobody can see instead, and this finds the next one that does not.
test('no painted frame has a fully transparent border: an iPhone would not draw it', async ({ page }) => {
  await boot(page);
  const bad = await page.evaluate(() => {
    const out: string[] = []; let seen = 0;
    const walk = (rules: CSSRuleList) => [...rules].forEach((r: any) => {
      if (r.cssRules && !r.selectorText) return walk(r.cssRules);
      if (!r.style || !/url\(|var\(/.test(r.style.borderImageSource || r.style.borderImage || '')) return;
      seen++; if (/transparent|rgba\(0, 0, 0, 0\)/.test(r.style.borderTopColor)) out.push(r.selectorText);
    });
    [...document.styleSheets].forEach((s) => { try { walk(s.cssRules); } catch (_) {} });
    return { seen, out };
  });
  expect(bad.seen).toBeGreaterThan(150); expect(bad.out).toEqual([]);
});
