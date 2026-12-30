/**
 * W1655 — onboarding in the forge look (owner 2026-12-28: "yes build it"). His four new paintings stand behind the screens,
 * the moving effects land on them, and every screen fits on every iPhone in every language.
 */
import { test, expect, Page } from '@playwright/test';

async function open(page: Page, w: number, h: number, lang = 'en') {
  await page.setViewportSize({ width: w, height: h });
  await page.addInitScript(([lang, st]) => {
    (window as any).__holidayOff = true;
    if (!sessionStorage.getItem('__of')) { sessionStorage.setItem('__of', '1'); localStorage.setItem('hb_cloud_restore_dismissed', '1'); localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.setItem('hb_lang', lang); localStorage.removeItem('hb_habits'); }
    document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '#toast,[class*=toast],#awakened-splash,#upd-banner,#daily-insight-overlay,#daily-insight-sheet{display:none!important}:root{--ob4-st:' + st + '}'; document.head.appendChild(s); });
  }, [lang, h > 700 ? '59px' : '20px']);
  await page.goto('/');
  await expect(page.locator('#cin-onboarding .ob4-s-name')).toHaveClass(/is-on/, { timeout: 15_000 });
  await page.evaluate(() => {
    const w = window as any;
    w.Health.isAvailable = () => true; w.Health.permissionStatus = () => 'granted'; w.Health.requestPermissions = async () => 'granted';
    w.Health.getStepsBetween = async () => 48210; w.Health.getStepsToday = async () => 1240; w.Auth.reportAppOpen = () => {};
    w.Auth.coopBossList = async () => ({ ok: true, instances: [] });
    w.Auth.fetchLeaderboardTop = async () => ({ ok: true, metric: 'step_total', me: { alias: 'kael', rank: 24, current_value: 48210 },
      top: [['mara', 71204], ['soren', 58930], ['ilya', 50377], ['nadia', 46846], ['brom', 41052], ['yuki', 38871]].map((x, i) => ({ rank: i < 3 ? i + 21 : i + 22, alias: x[0], current_value: x[1], avatar_id: '' })) });
    Object.assign(w.__ob.D, { health: true, today: 1240, steps7: 48210 });
  });
}
const go = async (page: Page, name: string) => { await page.evaluate((n) => (window as any).__ob.go(n), name); await expect(page.locator('#cin-onboarding .ob4-s.is-on')).toHaveClass(new RegExp('ob4-s-' + name)); };
/** What sticks out of the screen, or runs into the button at its foot. */
const wrong = (page: Page) => page.evaluate(() => {
  const s = document.querySelector('#cin-onboarding .ob4-s.is-on') as HTMLElement, out: string[] = [], btn = Array.from(s.querySelectorAll('.ob4-foot .ob4-btn')).filter((b) => (b as HTMLElement).offsetParent)[0];
  const foot = btn ? btn.getBoundingClientRect() : null;
  if (foot && foot.bottom > innerHeight + 0.5) out.push('button off the screen');
  const w = document.createTreeWalker(s, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const p = n.parentElement!; if (!(n.textContent || '').trim() || !p.getClientRects().length || getComputedStyle(p).visibility === 'hidden' || p.closest('.ob4-relic-back')) continue;
    const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect(); if (!b.width) continue;
    if (b.left < -0.5 || b.right > innerWidth + 0.5 || b.top < 0) out.push('off the screen: ' + n.textContent);
    if (foot && !p.closest('.ob4-foot') && b.bottom > foot.top + 3 && b.top < foot.bottom) out.push('under the button: ' + n.textContent);
  }
  return out;
});

for (const [lang, w, h] of [['en', 430, 932], ['de', 393, 852], ['fr', 375, 667], ['es', 320, 568], ['ja', 375, 667], ['ko', 320, 568], ['pt', 320, 568], ['tl', 320, 568], ['it', 320, 568]] as const) {
  test(`every screen fits: ${lang} at ${w}x${h}`, async ({ page }) => {
    test.slow();
    await open(page, w, h, lang);
    const bad: Record<string, string[]> = {}, look = async (k: string) => { const x = await wrong(page); if (x.length) bad[k] = x; };
    await page.locator('#cin-nameField').fill('Kael the Everwalker');
    // the longest name stays clear of the rank crest on the license
    await page.evaluate(() => document.querySelector('#cin-onboarding .ob4-s-name .ob4-stamp')!.classList.add('is-on'));
    await page.waitForTimeout(450);
    const lic = await page.evaluate(() => { const b = (q: string) => document.querySelector('#cin-onboarding .ob4-s-name ' + q)!.getBoundingClientRect(); const last = Array.from(document.querySelectorAll('#cin-onboarding .ob4-s-name .ob4-ch')).pop()!.getBoundingClientRect(); return { name: last.right, crest: b('.ob4-stamp').left, box: b('.ob4-lic').height }; });
    expect(lic.name).toBeLessThanOrEqual(lic.crest + 1);
    expect(lic.box).toBeGreaterThan(100);
    // and so does the widest name there can be, while a short one keeps its full size
    const at = async (n: string) => { await page.locator('#cin-nameField').fill(n); await page.waitForTimeout(450); return page.evaluate(() => { const c = Array.from(document.querySelectorAll('#cin-onboarding .ob4-s-name .ob4-ch')).pop()!.getBoundingClientRect(); return { right: c.right, crest: document.querySelector('#cin-onboarding .ob4-s-name .ob4-stamp')!.getBoundingClientRect().left, set: (document.querySelector('#cin-onboarding .ob4-s-name .ob4-lic-name') as HTMLElement).style.fontSize }; }); };
    const wide = await at('WWWWWWWWWWWWWWWWWWWW'); expect(wide.right).toBeLessThanOrEqual(wide.crest + 1);
    expect((await at('kael')).set).toBe('');
    await at('Kael the Everwalker');
    await look('name');
    await go(page, 'witness'); await page.waitForTimeout(300); await look('witness');
    await go(page, 'reveal'); await expect(page.locator('#cn-strikeOne')).toBeEnabled({ timeout: 9_000 }); await look('reveal');
    await go(page, 'wolf'); await look('wolf');
    await page.locator('#cn-wolf').click(); await expect(page.locator('#cn-wolfNext')).toBeEnabled({ timeout: 9_000 }); await page.waitForTimeout(500); await look('struck');
    await go(page, 'board'); await expect(page.locator('#cn-gap')).toHaveClass(/is-on/, { timeout: 12_000 }); await look('board');
    await go(page, 'hunt'); await page.waitForTimeout(1000); await look('hunt');
    await go(page, 'ascent'); await look('ascent');
    await go(page, 'source'); await look('source');
    // the last question, its button included, shows without scrolling
    expect(await page.evaluate(() => { const s = document.querySelector('#cin-onboarding .ob4-s-source') as HTMLElement; return [s.scrollHeight - s.clientHeight, Math.max(0, s.querySelector('#cn-srcCont')!.getBoundingClientRect().bottom - innerHeight)]; })).toEqual([0, 0]);
    expect(bad).toEqual({});
  });
}

test('the paintings are his: every screen shows its own and all of them load', async ({ page }) => {
  await open(page, 430, 932);
  const r = await page.evaluate(async () => {
    const im = Array.from(document.querySelectorAll('#cin-onboarding img')).filter((i) => /forge\/ob-/.test(i.getAttribute('src') || '')) as HTMLImageElement[];
    await Promise.all(im.map((i) => i.complete ? 0 : new Promise((res) => { i.onload = i.onerror = res; })));
    return im.map((i) => [i.getAttribute('src')!.replace(/.*ob-|\.webp/g, ''), i.naturalWidth > 0] as [string, boolean]);
  });
  expect(r.every((x) => x[1])).toBe(true);
  expect([...new Set(r.map((x) => x[0]))].sort()).toEqual(['gate', 'hall', 'loot', 'maw', 'rank', 'road', 'tower', 'wolf']);
});

test('the lanterns light up the road with the count', async ({ page }) => {
  await open(page, 430, 932);
  const bg = () => page.evaluate(() => getComputedStyle(document.querySelector('#cin-onboarding .ob4-road-dark')!).backgroundImage);
  await go(page, 'reveal');
  const early = await bg();
  await expect(page.locator('#cn-strikeOne')).toBeEnabled({ timeout: 9_000 });
  expect(await bg()).not.toBe(early);
  expect(await page.evaluate(() => (document.querySelector('#cin-onboarding .ob4-s-reveal') as HTMLElement).style.getPropertyValue('--ob4-p'))).toBe('1.000');
});

for (const [w, h] of [[430, 932], [375, 667]]) test(`the effects land on the paintings at ${w}x${h}: the burst on the rune, the glow on the eyes`, async ({ page }) => {
  await open(page, w, h);
  // the rig itself is not drawn here: only where it is laid
  await page.evaluate(() => { const w = window as any; w.__at = {}; const RR = w.RewardRive; RR.momentOn = () => true; });
  await page.evaluate(() => (window as any).__obGatePreview(''));
  await expect(page.locator('#signin-gate .ob4-s-gate')).toHaveClass(/is-on/);
  await page.waitForTimeout(300);
  const g = await page.evaluate(() => { const b = (q: string) => document.querySelector('#signin-gate ' + q)!.getBoundingClientRect(); const a = b('.ob4-gate-art'), m = b('.ob4-mark'); return { rune: a.top + a.height * 0.204, mark: m.top + m.height / 2, mid: m.left + m.width / 2, bottom: a.bottom, top: a.top }; });
  expect(Math.abs(g.mark - g.rune)).toBeLessThan(6);   // the tap lands on the painted rune
  expect(Math.abs(g.mid - w / 2)).toBeLessThan(1);
  expect(g.bottom).toBeGreaterThanOrEqual(h - 1);      // no bare strip under the painting
  const eyes = await page.evaluate(() => {
    const art = document.querySelector('#cin-onboarding .ob4-wolf-art') as HTMLElement; (window as any).__ob.go('wolf');
    const im = art.querySelector('img') as HTMLImageElement, k = im.offsetWidth / 752, o = art.getBoundingClientRect(), left = o.left + im.offsetLeft - 84 * k, top = o.top + im.offsetTop + 108 * k, u = 1012 * k / 1000;
    return [[293, 420, 212, 533], [464, 411, 385, 523]].map(([rx, ry, px, py]) => Math.hypot(left + rx * u - (o.left + im.offsetLeft + px * k), top + ry * u - (o.top + im.offsetTop + py * k)));
  });
  eyes.forEach((d) => expect(d).toBeLessThan(5));
});

test('a rank keeps its capital letter in Spanish and French', async ({ page }) => {
  await open(page, 393, 852, 'es');
  await go(page, 'wolf');
  await expect(page.locator('#cin-onboarding .ob4-wolf-top .ob4-kicker')).toHaveText('Rango E');
  expect(await page.evaluate(() => ['A-rank', 'S+-rank', 'Rare · weapon'].map((x) => (window as any).AWLang.t(x)))).toEqual(['Rango A', 'Rango S+', 'Rara · arma']);
});
