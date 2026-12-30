/**
 * Awakened — the app in Filipino. What every language shares is pinned in spanish.spec.ts; this is what Filipino does its own way:
 * bosses, items and moves keep their English names, and "ang The Steel Wolf" is "ang Steel Wolf".
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page, lang?: string) {
  await page.addInitScript((lang) => {
    if (sessionStorage.getItem('__tl')) return; sessionStorage.setItem('__tl', '1');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99');
    if (lang) localStorage.setItem('hb_lang', lang);
  }, lang);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Arena && !!document.querySelector('#tab-profile'));
}

for (const locale of ['fil-PH', 'tl']) test.describe('a phone set to ' + locale, () => {
  test.use({ locale });
  test('starts in Filipino, with only the Filipino phrases loaded', async ({ page }) => {
    const asked: string[] = []; page.on('request', (r) => { const m = /lang\/(\w\w)\.js/.exec(r.url()); if (m) asked.push(m[1]); });
    await boot(page);
    expect(await page.evaluate(() => (window as any).AWLang.lang)).toBe('tl');
    await expect(page.locator('h1.awakened-wordmark')).toHaveText('Awakened');
    expect(asked).toEqual(['tl']);
  });
});

test('dates, numbers and names the Filipino way', async ({ page }) => {
  await boot(page, 'tl');
  const say: Record<string, string> = {
    'Dec 20 – 26': 'Dis 20 – 26', 'Sat, Dec 26': 'Sab, Dis 26', '7:00 PM': '7:00 PM', '3h 20m left': '3h 20m na lang', '5m ago': '5m ang nakalipas',
    '12,400 steps': '12,400 hakbang', 'E Rank': 'E Rank', '4.0.11': '4.0.11',
    'Shadow of The Steel Wolf': 'Shadow ng Steel Wolf', 'The Steel Wolf hits you for 1,250': '1,250 ang tama sa iyo ng Steel Wolf',
    'Drops from Erebus in Co-op Gate 3 and from The Worldspine': 'Drop mula kay Erebus sa Co-op Gate 3 at mula sa Worldspine',
    'FIGHT THE IRON WARDEN': 'LABANAN ANG IRON WARDEN',
    'A line nobody has put into Filipino, and the day is long': 'A line nobody has put into Filipino, and the day is long',
  };
  expect(await page.evaluate((k) => k.map((s) => (window as any).AWLang.t(s)), Object.keys(say))).toEqual(Object.values(say));
});

test('no name keeps its "The" after a small word', async ({ page }) => {
  await boot(page, 'tl');
  expect(await page.evaluate(() => {
    const w = window as any, left: string[] = [];
    for (const k of Object.keys(w.AW_PHRASES)) if (/\{0\}/.test(k)) { const t = w.AWLang.t(k.replace(/\{\d\}/g, 'The Steel Wolf')); if (/(?:^|[^A-Za-z])(?:ang|ng|sa|si|ni|kay|mga) the (?=[A-Z])/i.test(t)) left.push(t); }
    return left;
  })).toEqual([]);
});

test('names, posts and the word to type stay as written; English and mixed posts are not foreign, a Spanish one is', async ({ page }) => {
  await boot(page, 'tl');
  const r = await page.evaluate(async () => {
    const d = document.createElement('div');
    d.innerHTML = '<p class="board-ptext">Close 2h</p><span class="lb-rank-name">Friends</span><i class="y">2h ago</i>';
    document.body.appendChild(d); await new Promise((r) => setTimeout(r, 50));
    return [d.querySelector('.board-ptext')!.textContent, d.querySelector('.lb-rank-name')!.textContent, d.querySelector('.y')!.textContent, (document.querySelector('#da-confirm-input') as HTMLInputElement).placeholder];
  });
  expect(r).toEqual(['Close 2h', 'Friends', '2h ang nakalipas', 'DELETE']);
  const posts = ['Naka-8,000 hakbang ako ngayon, salamat sa inyong lahat', 'Thanks sa tulong guys, nice game talaga', 'How do I beat this boss?', 'Hoy hice 8.000 pasos, gracias a todos', '今日は8000歩'];
  expect(await page.evaluate((p) => p.map((t) => (window as any).__board.foreign(t)), posts)).toEqual([false, false, false, true, true]);
});

test('a Filipino post has no Translate for anyone: the iPhone cannot read it', async ({ page }) => {
  for (const l of ['en', 'es', 'ja', 'ko']) {
    const p = await page.context().newPage(); await p.addInitScript(() => sessionStorage.clear()); await boot(p, l);
    expect(await p.evaluate(() => (window as any).__board.foreign('Naka-8,000 hakbang ako ngayon, salamat sa inyong lahat')), l).toBe(false);
    await p.close();
  }
});
