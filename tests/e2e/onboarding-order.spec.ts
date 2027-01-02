/**
 * W1708 — owner 2027-01-01: "Sounds good...also no guest mode. Show me a mockup of the onboarding improvements" and "Yes make sure
 * music and sounds flow smoothly throughout the onboarding as well". A new hunter beats the Steel Wolf first and signs in to keep
 * it; the daily goal is the last screen; the song never breaks. The same day: "I wish this language option was on more screens" and
 * "Make sure that language picker option doesn't overlap with words on the screen".
 * Apple's sheet and the server are stood in for at their edges (the plugin, the network), so the app's own sign-in code runs.
 */
import { test, expect, Page } from '@playwright/test';

const OB = '#cin-onboarding';
type World = { today?: number; health?: 'granted' | 'denied'; account?: string; backup?: Record<string, string> | null; net?: string; size?: [number, number]; lang?: string; store?: Record<string, string> };
type Seen = { verify: string[]; uploads: number; pulls: number; net: string };
const DAY = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

/** A phone with nothing on it: a real signed-out boot. `account` is the username this Apple ID already has; `backup` its save. */
async function phone(page: Page, w: World = {}): Promise<Seen> {
  const seen: Seen = { verify: [], uploads: 0, pulls: 0, net: w.net || '' };
  const [vw, vh] = w.size || [393, 852]; await page.setViewportSize({ width: vw, height: vh });
  await page.route('**/awakened-backend**/**', async (r) => {
    const u = r.request().url(), m = r.request().method(), json = (status: number, body: unknown) => r.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }, body: JSON.stringify(body) });
    if (m === 'OPTIONS') return json(200, {});
    if (/auth\/verify/.test(u)) {
      if (seen.net === 'verify') return r.abort();
      const alias = JSON.parse(r.request().postData() || '{}').alias; seen.verify.push(alias);
      const jwt = ['e30', Buffer.from(JSON.stringify({ exp: 4e9 })).toString('base64url'), 'x'].join('.');
      if (w.account) return json(200, { jwt, alias: w.account, isNewUser: false });
      if (alias === 'System') return json(409, { error: 'ALIAS_TAKEN', suggested: [] });
      return json(200, { jwt, alias, isNewUser: true });
    }
    if (/users\/me\/state/.test(u)) {
      if (m === 'GET') { seen.pulls++; if (seen.net === 'pull') return r.abort(); return json(200, w.backup ? { exists: true, state_version: 1, state: { version: 1, keys: w.backup }, client_updated_at: new Date(Date.now() - 864e5).toISOString(), device_id: 'old-phone' } : { exists: false }); }
      seen.uploads++; return json(200, { ok: true });
    }
    return json(503, { error: 'X' });
  });
  await page.addInitScript((o) => {
    const win = window as any; win.__holidayOff = true;
    if (!sessionStorage.getItem('__p')) { sessionStorage.setItem('__p', '1'); ['hb_habits', 'hb_name', 'hb_user', 'hb_state_owner'].forEach((k) => localStorage.removeItem(k)); localStorage.setItem('hb_whats_new_seen', '99.99.99'); if (o.lang) localStorage.setItem('hb_lang', o.lang); Object.keys(o.store || {}).forEach((k) => localStorage.setItem(k, o.store[k])); }
    let auth: any, health: any;
    win.Capacitor = win.Capacitor || { Plugins: {} };
    win.Capacitor.Plugins.SignInWithApple = { authorize: async () => { win.__sheets = (win.__sheets || 0) + 1; if (win.__cancel) throw new Error('1001'); return { response: { user: 'apple-1', identityToken: 'a.' + btoa(JSON.stringify({ sub: 'apple-1' })) + '.c', givenName: 'Kael' } }; } };
    Object.defineProperty(window, 'Auth', { configurable: true, get: () => auth, set(v) { v.devSignInIfLocalhost = () => false; v.isNative = () => true; v.reportAppOpen = () => {}; v.coopBossList = async () => ({ ok: true, instances: [] }); v.fetchLeaderboardTop = async () => ({ ok: true, top: [], me: null }); auth = v; } });
    const on = o.health !== 'denied';
    const fix = () => { const H = win.Health; if (!H || H.__w) return; H.__w = 1; H.isAvailable = () => true; H.permissionStatus = () => (on ? 'granted' : 'denied'); H.requestPermissions = async () => (on ? 'granted' : 'denied');
      H.getStepsBetween = async (s: string, e: string) => (!on ? null : (new Date(e).getTime() - new Date(s).getTime()) / 864e5 > 1.5 ? 48210 : o.today); H.getStepsToday = async () => (on ? o.today : null); };
    setInterval(fix, 20);
    document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '#toast,[class*=toast],#awakened-splash,#upd-banner,#daily-insight-overlay,#daily-insight-sheet{display:none!important}:root{--ob4-st:' + (innerHeight > 700 ? '59px' : '20px') + '}'; document.head.appendChild(s); });
  }, { today: w.today ?? 2640, health: w.health || 'granted', lang: w.lang || '', store: w.store || {} });
  await page.goto('/');
  return seen;
}
const scr = (page: Page) => page.evaluate(() => { const o = (window as any).__ob; return (o && o.cur && o.cur.name) || null; });
const on = (page: Page, n: string) => expect.poll(() => scr(page), { timeout: 15_000, message: 'the screen that is up' }).toBe(n);
const width = (page: Page) => page.evaluate(() => parseFloat((document.querySelector('#cin-onboarding .ob4-seam-fill') as HTMLElement).style.width) || 0);
async function openGate(page: Page) { await on(page, 'gate'); await page.locator(OB + ' .ob4-mark').focus(); await page.keyboard.press('Enter'); await expect(page.locator(OB + ' .ob4-gate-enter')).toBeVisible({ timeout: 8_000 }); }
async function toWolf(page: Page) { await on(page, 'witness'); await page.locator('#cn-healthBtn').click(); await on(page, 'reveal'); await expect(page.locator('#cn-strikeOne')).toBeEnabled({ timeout: 9_000 }); await page.locator('#cn-strikeOne').click(); await on(page, 'wolf'); }
async function strike(page: Page) { await page.locator('#cn-wolf').click(); await expect(page.locator('#cn-wolfNext')).toBeEnabled({ timeout: 9_000 }); return page.locator(OB + ' .ob4-s-wolf').getAttribute('data-outcome'); }
async function toSign(page: Page) { await openGate(page); await page.locator(OB + ' .ob4-gate-enter').click(); await toWolf(page); const o = await strike(page); await page.locator('#cn-wolfNext').click(); await on(page, 'signin'); return o; }
async function toEnd(page: Page) {
  await on(page, 'hunt'); await page.locator('#cn-huntAlone').click(); await on(page, 'ascent'); await page.locator('#cn-ascentNext').click(); await on(page, 'source');
  await page.locator(OB + ' .ob4-s-source [data-v="friend"] .ob4-src-lab').click(); await page.locator('#cn-srcCont').click(); await on(page, 'goal');
}
async function finish(page: Page) {
  await page.locator('#cn-goalSet').click();
  await expect.poll(() => page.evaluate(() => { const b = document.getElementById('notif-explain-enable'); if (b && b.offsetParent) b.click(); return localStorage.getItem('hb_onboarding_first_xp_awarded_v1'); }), { timeout: 20_000 }).toBe('1');
  await expect(page.locator(OB)).toBeHidden({ timeout: 5_000 });
}
const store = (page: Page, k: string) => page.evaluate((k) => localStorage.getItem(k), k);

test('a new hunter: the Wolf, then sign in to keep the relic, the username, and the daily goal last', async ({ page }) => {
  test.slow();
  const seen = await phone(page), bar: number[] = [], mark = async () => { bar.push(await width(page)); };
  await on(page, 'gate');
  await expect(page.locator('#signin-gate')).toBeHidden();
  await openGate(page); await mark();
  // the Gate asks for nothing: Enter, and the way in for a hunter who has an account. No Apple button, no guest, no skip.
  const gate = page.locator(OB + ' .ob4-s-gate');
  await expect(gate.locator('.ob4-apple')).toHaveCount(0);
  expect((await gate.locator('.ob4-gate-known').textContent())!.trim()).toBe('Already a hunter? Sign in');
  expect(await page.locator(OB).evaluate((e) => e.textContent)).not.toMatch(/guest|skip|not now|maybe later|try it first/i);
  await gate.locator('.ob4-gate-enter').click();
  await on(page, 'witness'); await mark();
  await page.locator('#cn-healthBtn').click(); await on(page, 'reveal'); await mark();
  await expect(page.locator('#cn-strikeOne')).toBeEnabled({ timeout: 9_000 }); await page.locator('#cn-strikeOne').click(); await on(page, 'wolf'); await mark();
  expect(await strike(page)).toBe('beaten');
  await page.waitForTimeout(600);
  const relic = await page.locator('#cn-pactBody .ob4-rn').textContent(), souls = await page.locator('#cn-pactBody .ob4-stat b').textContent();
  await page.locator('#cn-wolfNext').click();
  await on(page, 'signin'); await mark();
  const s = page.locator(OB + ' .ob4-s-signin');
  await expect(s.locator('.ob4-title')).toHaveText('Keep what you won.');
  await expect(s.locator('.ob4-low > .ob4-body')).toHaveText('Sign in to claim your relic and save your progress.');
  await expect(s.locator('.ob4-rn')).toHaveText(relic!); await expect(s.locator('.ob4-stat b')).toHaveText(souls!);   // the relic just won, not another
  await expect(s.locator('.ob4-gate-fine')).toHaveText('We send your hunter name and verified totals to power the boards, and keep a private backup so your progress follows you.');
  await expect(s.getByRole('button')).toHaveCount(1);   // one way on
  expect(await store(page, 'hb_habits')).toBeNull();
  const loads = await page.evaluate(() => { (window as any).__same = 1; return 1; }); expect(loads).toBe(1);
  await s.locator('.ob4-apple').click();
  await on(page, 'name'); await mark();
  expect(await page.evaluate(() => (window as any).__same)).toBe(1);   // the page never reloaded: the song went on
  await expect(page.locator('#cin-nameField')).toHaveValue('Kael'); await expect(page.locator('#cin-nameField')).not.toBeFocused();
  await page.locator('#cin-nameField').fill('Kael99'); await page.locator('#cin-nameConfirm').click();
  await on(page, 'hunt'); await mark();   // nobody else on this board: walked past
  expect(seen.verify).toEqual(['System', 'Kael99']);
  await toEnd(page); await mark();
  expect(bar.every((v, i) => i === 0 || v > bar[i - 1])).toBe(true); expect(bar[bar.length - 1]).toBe(100);
  const g = page.locator(OB + ' .ob4-s-goal');
  await expect(g.locator('.ob4-low > .ob4-body')).toHaveText('You walk about 6,900 steps a day.');
  await expect(g.locator('.ob4-goal-n')).toHaveText('7,500');
  await expect(g.locator('.ob4-rn')).toHaveText('The Twin Maw'); expect(await g.locator('.ob4-rr').last().textContent()).toBe('4,000 steps together');
  await g.locator('[data-by="1"]').click(); await expect(g.locator('.ob4-goal-n')).toHaveText('8,000');
  for (let i = 0; i < 12; i++) await g.locator('[data-by="-1"]').click();
  await expect(g.locator('.ob4-goal-n')).toHaveText('2,000'); await expect(g.locator('[data-by="-1"]')).toBeDisabled();
  await g.locator('[data-by="1"]').click();
  expect(await store(page, 'hb_step_goal')).toBeNull();
  await finish(page);
  expect(JSON.parse((await store(page, 'hb_step_goal'))!)).toEqual([{ d: DAY(), g: 2500 }]);
  expect(await store(page, 'hb_name')).toBe('Kael99');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('hb_bosses')!).the_steel_wolf.kill_count)).toBe(1);
  expect([await store(page, 'hb_ob_won'), await store(page, 'hb_ob_restore_due')]).toEqual([null, null]);
  // and the next launch opens the app
  await page.reload(); await page.waitForTimeout(2500); expect(await scr(page)).toBeNull(); await expect(page.locator('#app')).toBeVisible();
});

const BACKUP = { hb_habits: '[]', hb_points: '640', hb_bosses: JSON.stringify({ the_steel_wolf: { kill_count: 41 } }), hb_souls: '900', hb_v4: '{"at":1,"fresh":1}', hb_v4_letter: '1', hb_welcomed: '1', hb_hunter_name_claimed: '1', hb_win_days: JSON.stringify({ '2026-12-01': 3 }), hb_tier_xp_v3: '1' };
const mine = (page: Page) => page.evaluate(() => [localStorage.getItem('hb_name'), localStorage.getItem('hb_points'), (JSON.parse(localStorage.getItem('hb_bosses') || '{}').the_steel_wolf || {}).kill_count, localStorage.getItem('hb_ob_restore_due')]);

test('a hunter with an account signs in on the Gate and gets their own progress back', async ({ page }) => {
  test.slow();
  const seen = await phone(page, { account: 'mara', backup: BACKUP });
  await openGate(page); await page.locator(OB + ' .ob4-gate-in').click();
  await expect.poll(() => mine(page), { timeout: 20_000 }).toEqual(['mara', '640', 41, null]);
  await expect(page.locator(OB)).toBeHidden(); await expect(page.locator('#app')).toBeVisible();
  expect(await scr(page)).toBeNull(); expect(seen.verify).toEqual(['System']);
});

test('a hunter with an account who beat the Wolf again first still gets their own progress, not the fresh start', async ({ page }) => {
  test.slow();
  const seen = await phone(page, { account: 'mara', backup: BACKUP });
  expect(await toSign(page)).toBe('beaten');
  await page.locator('#signin-apple-btn').click();
  await expect.poll(() => mine(page), { timeout: 20_000 }).toEqual(['mara', '640', 41, null]);
  await expect(page.locator(OB)).toBeHidden(); await expect(page.locator('#app')).toBeVisible();
  expect(seen.uploads).toBe(0);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /^hb_kill_reward_|hb_ob_won/.test(k)))).toEqual([]);   // today's Wolf is theirs to win
});

test('no connection while the saved progress is fetched: it says so, uploads nothing, and the same button tries again', async ({ page }) => {
  test.slow();
  const seen = await phone(page, { account: 'mara', backup: BACKUP, net: 'pull' });
  await toSign(page);
  const b = page.locator('#signin-apple-btn'), err = page.locator('#signin-apple-error');
  await b.click(); await expect(err).toHaveText('No connection. Try again.'); await expect(b).toBeEnabled(); expect(await scr(page)).toBe('signin');
  expect(await page.evaluate(() => (window as any).CloudSync.pushNow('manual').then((r: any) => r.code))).toBe('RESTORE_DUE');
  // closed and opened again, still without a connection: nothing goes up over their save
  await page.reload(); await page.waitForTimeout(3500);
  expect(seen.uploads).toBe(0); expect(await store(page, 'hb_ob_restore_due')).toBe('1');
  seen.net = ''; await page.reload();
  await expect.poll(() => mine(page), { timeout: 20_000 }).toEqual(['mara', '640', 41, null]); expect(seen.uploads).toBe(0);
});

test('closing Apple\'s sheet, or no connection, leaves the hunter where they are', async ({ page }) => {
  test.slow();
  const seen = await phone(page, { net: 'verify' });
  await toSign(page);
  const b = page.locator('#signin-apple-btn'), err = page.locator('#signin-apple-error');
  await page.evaluate(() => { (window as any).__cancel = true; }); await b.click(); await expect(b).toBeEnabled(); await expect(err).toHaveText(''); expect(await scr(page)).toBe('signin');
  await page.evaluate(() => { (window as any).__cancel = false; }); await b.click(); await expect(err).toHaveText('No connection. Try again.');
  const sheets = await page.evaluate(() => (window as any).__sheets); seen.net = '';
  await b.click(); await on(page, 'name'); expect(await page.evaluate(() => (window as any).__sheets)).toBe(sheets);   // Apple is not asked twice
  expect(await store(page, 'hb_ob_restore_due')).toBeNull();
});

test('an account without a saved game, and one that was reset on purpose, carry on under their own name', async ({ page }) => {
  test.slow();
  const seen = await phone(page, { account: 'mara', backup: BACKUP, store: { hb_cloud_fresh_start_v1: '1' } });
  await toSign(page); await page.locator('#signin-apple-btn').click();
  await on(page, 'hunt'); expect(seen.pulls).toBe(0); expect(await store(page, 'hb_name')).toBe('mara'); expect(await store(page, 'hb_ob_restore_due')).toBeNull();
  await toEnd(page); await finish(page); expect(await store(page, 'hb_name')).toBe('mara');
});

test('closed after the win and opened again: the Gate, then straight to keeping it', async ({ page }) => {
  test.slow();
  await phone(page); await toSign(page);
  const relic = await page.locator(OB + ' .ob4-s-signin .ob4-rn').textContent();
  await page.reload(); await openGate(page); await page.locator(OB + ' .ob4-gate-enter').click(); await on(page, 'signin');
  await expect(page.locator(OB + ' .ob4-s-signin .ob4-rn')).toHaveText(relic!);
  await page.locator('#signin-apple-btn').click(); await on(page, 'name'); await page.locator('#cin-nameConfirm').click(); await on(page, 'hunt');
  await toEnd(page); await expect(page.locator(OB + ' .ob4-goal-n')).toHaveText('7,500');   // their week was read again
});

test('the sign-in screen says what really happened: steps left, nothing walked, Health closed', async ({ page }) => {
  test.slow();
  await phone(page, { today: 1240 }); expect(await toSign(page)).toBe('bleeds');
  const s = page.locator(OB + ' .ob4-s-signin');
  await expect(s.locator('.ob4-title')).toHaveText('The Steel Wolf still stands.'); await expect(s.locator('.ob4-low > .ob4-body')).toHaveText('760 steps left. Sign in to finish the hunt.');
  await expect(s.locator('.ob4-walk')).toContainText('1,240 / 2,000');
  await expect(s.locator('.ob4-gate-art')).toHaveAttribute('src', /ob-wolf/);   // the Wolf itself stands behind the words
  // 0 steps, and Health closed
  await page.evaluate(() => { const o = (window as any).__ob; o.D.health = null; });
  const q = await page.context().newPage(); await phone(q, { health: 'denied' }); await openGate(q); await q.locator(OB + ' .ob4-gate-enter').click(); await on(q, 'witness');
  await q.locator('#cn-healthBtn').click(); await expect(q.locator('#cn-healthBtn')).toHaveText('Carry on'); await q.locator('#cn-healthBtn').click(); await on(q, 'wolf'); await q.locator('#cn-wolfNext').click(); await on(q, 'signin');
  await expect(q.locator(OB + ' .ob4-s-signin .ob4-title')).toHaveText('Your hunt starts here.'); await expect(q.locator(OB + ' .ob4-s-signin .ob4-framed')).toBeHidden();
  await q.locator('#signin-apple-btn').click(); await on(q, 'name'); await q.locator('#cin-nameConfirm').click(); await on(q, 'hunt'); await toEnd(q);
  await expect(q.locator(OB + ' .ob4-s-goal .ob4-low > .ob4-body').first()).toBeHidden(); await expect(q.locator(OB + ' .ob4-goal-n')).toHaveText('5,000');
});

test('the language can be changed on any screen, and the same screen comes back in it', async ({ page }) => {
  test.slow();
  await phone(page);
  const pick = async (l: string) => { await page.locator(OB + ' .aw-lang-btn').click(); await Promise.all([page.waitForEvent('load'), page.locator(OB + ' [data-lang="' + l + '"]').click()]); };
  await openGate(page); await pick('es'); await on(page, 'gate'); await expect(page.locator(OB + ' .ob4-gate-enter')).toHaveText('Entrar', { timeout: 8_000 }); await expect(page.locator(OB + ' .ob4-gate-enter')).toBeVisible();
  await page.locator(OB + ' .ob4-gate-enter').click(); await toWolf(page); expect(await strike(page)).toBe('beaten'); await page.waitForTimeout(500);
  const souls = await page.locator('#cn-pactBody .ob4-stat b').textContent();
  await pick('fr'); await on(page, 'wolf'); await expect(page.locator('#cn-wolfNext')).toBeEnabled(); await expect(page.locator('#cn-pactBody .ob4-stat b')).toHaveText(souls!);   // what the strike did, not a second strike
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('hb_bosses')!).the_steel_wolf.kill_count)).toBe(1);
  await page.locator('#cn-wolfNext').click(); await on(page, 'signin'); await pick('en'); await on(page, 'signin'); await expect(page.locator(OB + ' .ob4-s-signin .ob4-stat b')).toHaveText(souls!);
  await page.locator('#signin-apple-btn').click(); await on(page, 'name'); await page.locator('#cin-nameField').fill('Typed Name'); await page.locator('[data-ob-look="ranger"]').click(); await page.waitForTimeout(700);
  await pick('de'); await on(page, 'name'); await expect(page.locator('#cin-nameField')).toHaveValue('Typed Name'); await expect(page.locator('[data-ob-look="ranger"]')).toHaveAttribute('aria-checked', 'true');
  await page.locator('#cin-nameConfirm').click(); await on(page, 'hunt'); await toEnd(page); await page.locator(OB + ' [data-by="1"]').click();
  await pick('en'); await on(page, 'goal'); await expect(page.locator(OB + ' .ob4-goal-n')).toHaveText('8,000'); await finish(page);
  expect(JSON.parse((await store(page, 'hb_step_goal'))!)[0].g).toBe(8000);
});

/** Words under the language button, the progress line or the note, and words or buttons off the screen. */
const clash = (page: Page) => page.evaluate(() => {
  const root = document.querySelector('#cin-onboarding .ob4-root') as HTMLElement, s = root.querySelector('.ob4-s.is-on') as HTMLElement, out: string[] = [];
  const box = (q: string) => root.querySelector(q)!.getBoundingClientRect(), top = [['language', box('.aw-lang-btn')], ['line', box('.ob4-seam-track')], ['note', box('.ob4-mus svg')]] as [string, DOMRect][];
  const lang = top[0][1], plate = { left: lang.left, right: lang.right, top: lang.top + 7, bottom: lang.bottom - 7 };
  const hit = (a: any, b: any) => a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
  if (!lang.width || getComputedStyle(root.querySelector('.aw-lang-btn')!).visibility === 'hidden') out.push('no language button');
  if (lang.left < 0 || lang.right > innerWidth) out.push('language off the screen');
  if (hit(plate, top[1][1]) || hit(plate, top[2][1])) out.push('language on the bar');
  if (top[1][1].width < 60) out.push('no room for the progress line: ' + top[1][1].width);
  const w = document.createTreeWalker(s, NodeFilter.SHOW_TEXT), rects: [string, DOMRect, Element][] = [];
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const p = n.parentElement!; if (!(n.textContent || '').trim() || !p.getClientRects().length || !(p as any).checkVisibility({ opacityProperty: true, visibilityProperty: true }) || p.closest('.ob4-relic-back')) continue;
    const r = document.createRange(); r.selectNodeContents(n); for (const b of Array.from(r.getClientRects())) if (b.width) rects.push([n.textContent!.trim(), b as DOMRect, p]);
  }
  rects.forEach(([t, b]) => { if (hit(plate, b)) out.push('language over: ' + t + ' by ' + Math.round((plate.bottom - b.top) * 10) / 10); if (hit(top[1][1], b)) out.push('line over: ' + t); if (b.left < -0.5 || b.right > innerWidth + 0.5 || b.top < 0 || b.bottom > innerHeight + 0.5) out.push('off the screen: ' + t); });
  const btn = Array.from(s.querySelectorAll('.ob4-foot .ob4-btn,.ob4-low > button,.ob4-gate-enter')).filter((b) => (b as HTMLElement).offsetParent).map((b) => [b, b.getBoundingClientRect()] as [Element, DOMRect]);
  btn.forEach(([b, r]) => { if (r.bottom > innerHeight + 0.5) out.push('button off the screen'); rects.forEach(([t, x, p]) => { if (!b.contains(p) && hit(r, x)) out.push('under the button: ' + t); }); });
  return Array.from(new Set(out));
});

for (const [lang, w, h] of [['en', 393, 852], ['es', 320, 568], ['fr', 375, 667], ['de', 320, 568], ['ja', 320, 568], ['ko', 375, 667], ['pt', 320, 568], ['tl', 320, 568], ['it', 320, 568]] as const) {
  test(`the language button is on every screen, clear of the words: ${lang} at ${w}x${h}`, async ({ page }) => {
    test.slow();
    const bad: Record<string, string[]> = {}, look = async (k: string) => { await page.waitForTimeout(700); const x = await clash(page); if (x.length) bad[k] = x; };
    await phone(page, { lang, size: [w, h], today: 2640 });
    await openGate(page); await page.waitForTimeout(900); await look('gate');
    await page.locator(OB + ' .ob4-gate-enter').click(); await on(page, 'witness'); await look('witness');
    await page.locator('#cn-healthBtn').click(); await on(page, 'reveal'); await expect(page.locator('#cn-strikeOne')).toBeEnabled({ timeout: 9_000 }); await look('reveal');
    await page.locator('#cn-strikeOne').click(); await on(page, 'wolf'); await look('wolf'); await strike(page); await look('struck');
    await page.locator('#cn-wolfNext').click(); await on(page, 'signin'); await look('signin');
    await page.evaluate(() => { (document.querySelector('#signin-apple-error') as HTMLElement).textContent = (window as any).AWLang.t('Sign-in expired. Please sign in again.'); }); await look('signin, expired');
    await page.locator('#signin-apple-btn').click(); await on(page, 'name'); await look('name');
    await page.evaluate(() => { (window as any).Auth.fetchLeaderboardTop = async () => ({ ok: true, metric: 'step_total', me: { rank: 24, current_value: 48210 }, top: [['mara', 71204], ['soren', 58930], ['ilya', 50377], ['nadia', 46846], ['brom', 41052]].map((x, i) => ({ rank: i + 21, alias: x[0], current_value: x[1], avatar_id: '' })) }); });
    await page.locator('#cin-nameConfirm').click(); await on(page, 'board'); await look('board'); await page.locator('#cn-boardNext').click();
    await on(page, 'hunt'); await page.waitForTimeout(900); await look('hunt'); await page.locator('#cn-huntAlone').click(); await on(page, 'ascent'); await look('ascent');
    await page.locator('#cn-ascentNext').click(); await on(page, 'source'); await look('source');
    await page.locator(OB + ' .ob4-s-source [data-v="friend"] .ob4-src-lab').click(); await page.locator('#cn-srcCont').click(); await on(page, 'goal'); await look('goal');
    expect(bad).toEqual({});
    if (lang !== 'en' && lang !== 'tl') expect(await page.evaluate(() => Array.from(document.querySelectorAll('.ob4-s-signin,.ob4-s-goal,.ob4-gate-copy')).map((e) => e.textContent).join(' '))).not.toMatch(/Keep what|Sign in to|Set your|You walk|Your next|opens at|Set my|Already a|steps a day/);
  });
}

test('the song goes on from screen to screen: one source, no break at the sign-in, back from where it was', async ({ page }) => {
  test.slow();
  await phone(page);
  const mus = () => page.evaluate(() => { const m = (window as any).__ob.mus, c = (window as any).__cinSfxCtx; return { slot: m.slot, state: c && c.state, vol: m.g ? m.g.gain.value : 0, off: m.off }; });
  const plays = (s: string) => expect.poll(async () => (await mus()).slot, { timeout: 15_000 }).toBe(s);
  await page.evaluate(() => { const A = (window as any).AudioContext.prototype, real = A.createBufferSource; (window as any).__starts = []; A.createBufferSource = function () { const s = real.call(this), st = s.start; s.start = function (at: number, off: number) { if (s.loop) (window as any).__starts.push(off || 0); return st.apply(s, arguments as any); }; return s; }; });
  await openGate(page); await plays('onb_gate');
  await page.locator(OB + ' .ob4-gate-enter').click(); await on(page, 'witness'); await page.locator('#cn-healthBtn').click(); await on(page, 'reveal'); await plays('onb_gate');
  expect(await page.evaluate(() => (window as any).__starts.length)).toBe(1);   // the Gate, Health and the week: one unbroken song
  await expect(page.locator('#cn-strikeOne')).toBeEnabled({ timeout: 9_000 }); await page.locator('#cn-strikeOne').click(); await plays('onb_wolf');
  await strike(page); await plays('onb_gate');
  const back = await page.evaluate(() => (window as any).__starts); expect(back.length).toBe(3); expect(back[2]).toBeGreaterThan(1);   // not from its first note again
  // it swells while they read what they won, and the sign-in does not touch it
  await page.locator('#cn-wolfNext').click(); await on(page, 'signin'); await page.waitForTimeout(3500); expect((await mus()).vol).toBeGreaterThan(0.12);
  // Apple's sheet stops the phone's sound; it comes back by itself
  await page.evaluate(() => (window as any).__cinSfxCtx.suspend()); await expect.poll(async () => (await mus()).state, { timeout: 5_000 }).toBe('running');
  await page.locator('#signin-apple-btn').click(); await on(page, 'name'); await page.locator('#cin-nameConfirm').click(); await on(page, 'hunt');
  expect(await page.evaluate(() => (window as any).__starts.length)).toBe(3);
  await page.locator('#cn-huntAlone').click(); await on(page, 'ascent'); await plays('onb_tower'); await page.locator('#cn-ascentNext').click(); await on(page, 'source');
  await page.locator(OB + ' .ob4-s-source [data-v="friend"] .ob4-src-lab').click(); await page.locator('#cn-srcCont').click(); await on(page, 'goal'); await plays('onb_tower');
  expect(await page.evaluate(() => (window as any).__starts.length)).toBe(4);
});

// W1711 (owner 2027-01-01): the mark is the one bright thing on the first screen, with no ring around it, and the words stay at the bottom.
test('the mark is bright, has no ring, and "Tap the mark" stays at the bottom', async ({ page }) => {
  await phone(page, {}); await on(page, 'gate');
  const r = await page.evaluate((OB) => {
    const q = (s: string) => document.querySelector(OB + ' ' + s) as HTMLElement, lit = getComputedStyle(q('.ob4-gate-lit')), glow = getComputedStyle(q('.ob4-mark'), '::before'), p = q('.ob4-mark-prompt').getBoundingClientRect();
    return { dims: lit.animationName, bright: lit.filter, ring: glow.borderTopWidth + getComputedStyle(q('.ob4-mark')).borderTopWidth, catches: glow.pointerEvents, low: p.top / innerHeight };
  }, OB);
  expect(r.dims).toBe('none'); expect(r.bright).toContain('brightness(1.6)'); expect(r.ring).toBe('0px0px'); expect(r.catches).toBe('none'); expect(r.low).toBeGreaterThan(0.8);
});
