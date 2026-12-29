/**
 * Awakened — the app in Korean. What every language shares is pinned in spanish.spec.ts; this is what Korean does its own way.
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page, lang?: string) {
  await page.addInitScript((lang) => {
    if (sessionStorage.getItem('__ko')) return; sessionStorage.setItem('__ko', '1');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99');
    if (lang) localStorage.setItem('hb_lang', lang);
  }, lang);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Arena && !!document.querySelector('#tab-profile'));
}

test.describe('a phone set to Korean', () => {
  test.use({ locale: 'ko-KR' });
  test('starts in Korean, with only the Korean phrases loaded', async ({ page }) => {
    const asked: string[] = []; page.on('request', (r) => { const m = /lang\/(\w\w)\.js/.exec(r.url()); if (m) asked.push(m[1]); });
    await boot(page);
    await expect(page.locator('#tab-habits')).toContainText('사냥');
    await expect(page.locator('h1.awakened-wordmark')).toHaveText('Awakened');
    expect(asked).toEqual(['ko']);
  });
});

test('dates, times, counts and quotes the Korean way', async ({ page }) => {
  await boot(page, 'ko');
  const say: Record<string, string> = {
    'Dec 20 – 26': '12월 20일~26일', 'Sat, Dec 26': '12월 26일(토)', '7:00 PM': '오후 7:00', '12:30 AM PST': '오전 12:30(PST)',
    '3h 20m left': '3시간 20분 남음', '2d 4h left': '2일 4시간 남음', '5m ago': '5분 전', '12,400 steps': '12,400걸음',
    'You passed Julius': 'Julius 님을 앞질렀습니다', 'The Bleak Shade used CLEAVE!': '황량한 그늘이 가르기를 사용했습니다!',
    'A line nobody has put into Korean, and the day is long': 'A line nobody has put into Korean, and the day is long',
  };
  expect(await page.evaluate((k) => k.map((s) => (window as any).AWLang.t(s)), Object.keys(say))).toEqual(Object.values(say));
});

test('names, posts and the word to type stay as written; nothing saved is in Korean', async ({ page }) => {
  await boot(page, 'ko');
  const r = await page.evaluate(async () => {
    const d = document.createElement('div');
    d.innerHTML = '<p class="board-ptext">Close 2h</p><span class="lb-rank-name">Friends</span><i class="y">2h ago</i>';
    document.body.appendChild(d); await new Promise((r) => setTimeout(r, 50));
    const word = document.querySelector('#da-confirm-input') as HTMLInputElement;
    return [d.querySelector('.board-ptext')!.textContent, d.querySelector('.lb-rank-name')!.textContent, d.querySelector('.y')!.textContent, word.placeholder, word.parentElement!.querySelector('strong')!.textContent];
  });
  expect(r).toEqual(['Close 2h', 'Friends', '2시간 전', 'DELETE', 'DELETE']);
  for (const t of ['habits', 'quests', 'items', 'social', 'profile']) { await page.evaluate((t) => document.getElementById('tab-' + t)!.click(), t); await page.waitForTimeout(300); }
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /[\uac00-\ud7a3]/.test(localStorage.getItem(k) || '')))).toEqual([]);
});

test('no label is too small to read, no letter is slanted, and a small phone does not break its numbers', async ({ page }) => {
  await page.setViewportSize({ width: 350, height: 700 });
  await boot(page, 'ko');
  const r = await page.evaluate(() => {
    const small: string[] = [], slant: string[] = [];
    document.querySelectorAll('#profile-panel *, header *, nav *').forEach((e) => {
      const t = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join('').trim();
      if (!/[\uac00-\ud7a3]/.test(t) || !e.getClientRects().length) return;
      const s = getComputedStyle(e); if (parseFloat(s.fontSize) < 9.5) small.push(t); if (s.fontStyle !== 'normal') slant.push(t);
    });
    return { small, slant, mark: Math.round(document.querySelector('h1.awakened-wordmark')!.getBoundingClientRect().height) < 50 };
  });
  expect(r).toEqual({ small: [], slant: [], mark: true });
});

test('the small word after a name fits its last letter, and none is left undecided', async ({ page }) => {
  await boot(page, 'ko');
  const r = await page.evaluate(() => {
    const w = window as any, W = Object.keys(w.AW_PHRASES), P = /\(를\)|\(가\)|\(는\)|\(으\)|\([와과]\)/;
    const left: string[] = [];
    for (const k of W) if (P.test(w.AW_PHRASES[k])) for (const v of ['7', '3', 'Emma', 'The Steel Wolf', 'Erebus']) { const t = w.AWLang.t(k.replace(/\{\d\}/g, v)); if (P.test(t)) left.push(k + ' => ' + t); }
    return left;
  });
  expect(r).toEqual([]);
});
