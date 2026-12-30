/**
 * W1621 -- the Ascent in the forge look (owner approved the mockup 2026-12-26: "make sure all important information and
 * functional buttons are there as well"). Everything the old screen showed is still there and still taps, on every phone.
 */
import { test, expect, Page } from '@playwright/test';

async function tower(page: Page, w: number, h: number, st: { hc: number; bc: number; lang?: string; title?: string }) {
  await page.setViewportSize({ width: w, height: h });
  await page.addInitScript((st) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,#aw-notice,.arise-overlay,#fa-coachmark-overlay{display:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_fm_pointer_seen',
      'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99');
    if (st.lang) localStorage.setItem('hb_lang', st.lang);
    if (st.title) localStorage.setItem('hb_arena_title', st.title);
    const p = { pts: 2400 }; localStorage.setItem('hb_stats', JSON.stringify({ STR: p, VIT: p, INT: p, FOCUS: p, WILL: p, WLT: p }));
    localStorage.setItem('hb_arena_v2', JSON.stringify({ rating: 1000, bestRating: 1000, currentFloor: Math.min(100, st.hc + 1), highestCleared: st.hc, beyondCleared: st.bc, wins: 100, losses: 0, streak: 0, bestStreak: 0,
      dailyDate: '', dailyLosses: 0, reclaimDate: '', reclaimFloors: [], reclaimSouls: 0 }));
  }, st);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Arena && !!document.querySelector('[data-tab="profile"]'));
  await page.evaluate(async () => { (document.querySelector('[data-tab="profile"]') as HTMLElement).click(); await new Promise((r) => setTimeout(r, 400)); (document.getElementById('sc-arena-btn') as HTMLElement).click(); });
  await expect(page.locator('#arena-body .tw--forge.ready')).toBeVisible();
  await page.waitForTimeout(900);
}
const T = '#arena-body .tw--forge ';

for (const [w, h, lang] of [[320, 568, 'en'], [375, 667, 'de'], [393, 852, 'fr'], [393, 852, 'ja'], [375, 667, 'ko'], [320, 568, 'pt'], [320, 568, 'tl'], [320, 568, 'it'], [440, 956, 'es']] as [number, number, string][])
  test(`${lang} at ${w}x${h}: everything fits; nothing covers the tower or the top bar; FIGHT is on the first screen`, async ({ page }) => {
    await tower(page, w, h, { hc: 100, bc: 105, lang, title: 'beyond_architect' });
    const m = await page.evaluate(() => {
      const q = (s: string) => document.querySelector('#arena-body .tw--forge ' + s)!.getBoundingClientRect(), sc = document.getElementById('tw-scroll')!;
      const exit = document.getElementById('arena-close')!.getBoundingClientRect(), chip = q('.tw-chip'), lives = q('.tw-lives'), box = q('.tw-r2'), nm = document.querySelector('#arena-body .tw-ult .nm')!;
      return { side: sc.scrollWidth - sc.clientWidth, chip: chip.right <= exit.left, cut: (() => { const e = document.querySelector('#arena-body .tw-chip')!; return e.scrollWidth - e.clientWidth; })(), lives: lives.right <= box.right, nm: nm.scrollWidth - nm.clientWidth, rail: q('.tw-hero').right <= q('.tw-rb').right - q('.tw-rb').width / 2 - 8,
        fight: q('.tw-fight').bottom <= innerHeight, foot: q('.tw-rail').bottom <= innerHeight };
    });
    expect(m).toEqual({ side: 0, chip: true, cut: 0, lives: true, nm: 0, rail: true, fight: true, foot: true });
  });

test('every fact and every button of the old screen is there, and each still opens its own screen', async ({ page }) => {
  await tower(page, 393, 852, { hc: 100, bc: 105, title: 'beyond_architect' });
  await expect(page.locator(T + '.tw-hl')).toHaveText('Beyond the Summit · Floor 105 · Cleared');
  await expect(page.locator(T + '.tw-fname')).toHaveText('The Architect');
  await expect(page.locator(T + '.tw-style')).toHaveText('Architect + Foundry · Apex-class');
  await expect(page.locator(T + '.tw-read p')).toHaveText('Favors Ruin Shot');
  await expect(page.locator(T + '.tw-read .pct')).toHaveText(/^Odds ≈\d+%$/);
  await expect(page.locator(T + '.tw-rail .num')).toHaveText('105');
  await expect(page.locator(T + '.tw-chip')).toContainText('Final Boss');
  await expect(page.locator(T + '.tw-lives .inf')).toHaveText('∞');
  await expect(page.locator(T + '.tw-band')).toHaveCount(11);
  await expect(page.locator(T + '.tw-band--beyond .tw-floor[data-ar="fight"]')).toHaveCount(5);
  await expect(page.locator(T + '[data-ar="rematch"]')).toHaveCount(100);
  // each control is the top element where it is drawn (the frames over them take no taps)
  const free = () => page.evaluate(() => ['[data-ar="titles"]', '[data-ar="powerinfo"]', '[data-ar="ults"]', '[data-ar="tips"]', '[data-ar="fight"]', '[data-ar="hall"]', '.tw-band--beyond [data-ar="twband"]'].filter((s) => {
    const e = document.querySelector('#arena-body .tw--forge ' + s)!; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return !e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }));
  expect(await free()).toEqual([]);
  // a section of the tower opens its realm; the head closes it
  await page.locator(T + '.tw-rb[data-b="4"]').click();
  await expect(page.locator(T + '.tw-band[data-b="4"]')).toHaveClass(/open/);
  await page.waitForTimeout(700);
  await page.locator(T + '.tw-band[data-b="4"] .tw-bhead').click();
  await expect(page.locator(T + '.tw-band[data-b="4"]')).not.toHaveClass(/open/);
  // FIGHT goes to the matchup, which wears the same carved top bar (W1622)
  await page.evaluate(() => { document.getElementById('tw-scroll')!.scrollTop = 0; });
  await page.locator(T + '.tw-fight').click();
  await expect(page.locator('#arena-body .mx-odds')).toBeVisible();
  await expect(page.locator('#arena-body .mx--forge')).toBeVisible();
  await expect(page.locator('#arena-overlay')).toHaveClass(/ar--tw/);
});

test('mid-climb: the fire is out, the floors above are dark, and the floor number stands at its own cell', async ({ page }) => {
  await tower(page, 393, 852, { hc: 37, bc: 0 });
  await expect(page.locator(T + '.tw-rb .c.on')).toHaveCount(37);
  const m = await page.evaluate(() => {
    const c = (s: string) => { const r = document.querySelector('#arena-body ' + s)!.getBoundingClientRect(); return r.top + r.height / 2; };
    return { off: Math.abs(c('#tw-rail-num') - c('.tw-rb .c.now')), fire: getComputedStyle(document.querySelector('#arena-body .tw-spire')!).filter };
  });
  expect(m.off).toBeLessThan(2);
  expect(m.fire).toContain('grayscale');
});

// ── W1622 — the matchup in the forge look (owner 2026-12-26: "Yes build the matchup screen") ──
const M = '#arena-body .mx--forge ';
async function matchup(page: Page, w: number, h: number, st: { hc: number; bc: number; lang?: string }) {
  await page.addInitScript(() => {
    localStorage.setItem('hb_shadows_v1', JSON.stringify({ extracted: { the_insomniac: { at: 1 }, the_carouser: { at: 2 } }, active: ['the_insomniac'], windows: {}, pending: {} }));
    localStorage.setItem('hb_hunter_build', JSON.stringify({ slots: ['crown_of_eternal_night', null, null, 'nightfall_blade', null, null, null, 'signet_of_the_second_awakened'] }));
  });
  await tower(page, w, h, st);
  await page.evaluate(() => (document.querySelector('#arena-body .tw-fight') as HTMLElement).click());
  await expect(page.locator(M)).toBeVisible();
  await page.waitForTimeout(900);
}

for (const [w, h, lang, hc, bc] of [[320, 568, 'en', 100, 104], [375, 667, 'de', 100, 100], [393, 852, 'fr', 100, 102], [393, 852, 'ja', 59, 0], [375, 667, 'ko', 100, 104], [320, 568, 'pt', 100, 104], [320, 568, 'tl', 100, 104], [320, 568, 'it', 100, 104], [440, 956, 'es', 37, 0], [430, 932, 'en', 100, 105], [430, 932, 'en', 100, 103], [440, 956, 'en', 100, 105]] as [number, number, string, number, number][])
  test(`matchup, ${lang} at ${w}x${h}, floor ${bc ? Math.min(105, bc + 1) : hc + 1}: nothing is cut or covered, and the big button is on the first screen`, async ({ page }) => {
    await matchup(page, w, h, { hc, bc, lang });
    const m = await page.evaluate(() => {
      const el = (s: string) => document.querySelector('#arena-body .mx--forge ' + s)!, r = (s: string) => el(s).getBoundingClientRect(), b = document.getElementById('arena-body')!;
      const hero = r('.mx-hero'), nm = r('.mx-fighter.foe .mx-name'), vs = r('.mx-vs'), tag = document.querySelector('#arena-body .mx-taunt'), p = r('.mx-power');
      const wide = ['.mx-ribbon', '.mx-fight', '.mx-odds', '.mx-ldt-h', '.mx-pw-row'].filter((s) => el(s).scrollWidth > el(s).clientWidth + 1);
      const label = r('.mx-pw.foe .l'), mine = r('.mx-pw.you .l');
      return { side: b.scrollWidth - b.clientWidth, wide, name: nm.top >= hero.top && nm.right <= hero.right && nm.left >= hero.left, exit: r('.mx-ribbon').right <= document.getElementById('arena-close')!.getBoundingClientRect().left,
        quote: !tag || (tag as HTMLElement).scrollHeight <= tag.clientHeight + 2, labels: mine.right <= vs.left && label.left >= vs.right, power: p.top > hero.bottom, fight: r('.mx-fight').bottom <= innerHeight };
    });
    expect(m).toEqual({ side: 0, wide: [], name: true, exit: true, quote: true, labels: true, power: true, fight: true });
  });

test('matchup: every fact and button of the old screen is there and still works', async ({ page }) => {
  await matchup(page, 393, 852, { hc: 100, bc: 105 });
  await expect(page.locator(M + '.mx-ribbon')).toHaveText('Floor 105The final floor');
  await expect(page.locator(M + '.mx-name')).toHaveText([/.+/, 'The Architect']);
  await expect(page.locator(M + '.mx-taunt')).toContainText('I drew every floor of this tower.');
  await expect(page.locator(M + '#mx-you')).toHaveText(/^\d{1,3}(,\d{3})*$/);
  await expect(page.locator(M + '.mx-pw.foe .n')).toHaveText('32,338');
  await expect(page.locator(M + '.mx-odds')).toHaveText(/^Tough\s*Odds ≈\d+%$/);
  await expect(page.locator(M + '.mx-fight')).toHaveText('ChallengeFloor 105 · The top');
  await expect(page.locator(M + '.mx-stakes')).toHaveText('No stakes');
  await expect(page.locator(M + '.mx-row-l')).toHaveText(['Strength', 'Defense', 'Speed']);
  await expect(page.locator(M + '.mx-ldt-h .mx-rl')).toHaveCount(8);
  await expect(page.locator(M + '.mx-ldt-h .mx-rl img')).toHaveCount(3);
  await expect(page.locator(M + '.mx-ldt-h')).toContainText('3 relics');
  // the boosts panel, and a shadow told to march
  await page.locator(M + '.mx-marks').click();
  await expect(page.locator('#arena-body .mx--forge')).toHaveClass(/mx-panel-open/);
  await page.waitForTimeout(400);
  await page.locator(M + '.mx-sh[data-id="the_insomniac"]').click();   // one slot at this rank: the first one rests, then the other marches
  await expect(page.locator(M + '.mx-sh[data-id="the_insomniac"] .st')).toHaveText('At rest');
  await page.locator(M + '.mx-sh[data-id="the_carouser"]').click();
  await expect(page.locator(M + '.mx-sh[data-id="the_carouser"] .st')).toHaveText('Marching');
  await page.locator(M + '.mx-x').click();
  await expect(page.locator('#arena-body .mx--forge')).not.toHaveClass(/mx-panel-open/);
  await page.waitForTimeout(400);
  // a stat row opens, then the loadout and one relic
  await page.locator(M + '.mx-row').nth(0).click();
  await expect(page.locator(M + '.mx-row').nth(0).locator('.mx-brk')).toBeVisible();
  await page.locator(M + '.mx-ldt-h').click();
  await page.locator(M + '.mx-cell').nth(3).click();
  await expect(page.locator(M + '.mx-detail')).toContainText('Nightfall');
  await expect(page.locator(M + '.mx-arm')).toBeVisible();
  // the top bar stays while the page scrolls under it
  await page.evaluate(() => { document.getElementById('arena-body')!.scrollTop = 9999; });
  expect(await page.evaluate(() => { const e = document.getElementById('arena-close')!, r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) && document.querySelector('#arena-body .mx-top')!.getBoundingClientRect().top === 0; })).toBe(true);
  await page.evaluate(() => { document.getElementById('arena-body')!.scrollTop = 0; });
  await page.locator(M + '.mx-fight').click();
  await expect(page.locator('#arena-body .mx--forge')).toHaveCount(0);
});

test('German nouns carry one capital, never two', async ({ page }) => {
  await matchup(page, 393, 852, { hc: 100, bc: 105, lang: 'de' });
  await expect(page.locator(M + '.mx-ldt-h')).toContainText('Deine Ausrüstung');
  expect(await page.locator('#arena-body .mx--forge').textContent()).not.toMatch(/(^|[^A-ZÄÖÜ])[A-ZÄÖÜ]{2}[a-zäöüß]{3}/);
});

// W1624 — owner 2026-12-26: "In the matchup screen I can go to the right and left instead of a fixed screen."
test('the tower and the matchup scroll up and down only, the loadout open too', async ({ page }) => {
  await matchup(page, 430, 932, { hc: 100, bc: 105 });
  await page.locator(M + '.mx-ldt-h').click();
  await page.waitForTimeout(300);
  const x = (sel: string) => page.evaluate((sel) => { const e = document.querySelector(sel)!, s = getComputedStyle(e); return [e.scrollWidth - e.clientWidth, s.overflowX, s.touchAction]; }, sel);
  expect(await x('#arena-body')).toEqual([0, 'hidden', 'pan-y']);
  await page.setViewportSize({ width: 393, height: 852 });
  await tower(page, 430, 932, { hc: 100, bc: 105 });
  expect(await x('#arena-body')).toEqual([0, 'hidden', 'pan-y']);
  expect(await x('#tw-scroll')).toEqual([0, 'hidden', 'pan-y']);
});
