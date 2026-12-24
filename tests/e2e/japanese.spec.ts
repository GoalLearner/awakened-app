/**
 * Awakened — the app in Japanese (W1591). What every language shares is pinned in spanish.spec.ts; this is what Japanese does its own way.
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page, lang?: string) {
  await page.addInitScript((lang) => {
    if (sessionStorage.getItem('__ja')) return; sessionStorage.setItem('__ja', '1');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99');
    if (lang) localStorage.setItem('hb_lang', lang);
  }, lang);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Arena && !!document.querySelector('#tab-profile'));
}

test.describe('a phone set to Japanese', () => {
  test.use({ locale: 'ja-JP' });
  test('starts in Japanese, with only the Japanese phrases loaded', async ({ page }) => {
    const asked: string[] = []; page.on('request', (r) => { const m = /lang\/(\w\w)\.js/.exec(r.url()); if (m) asked.push(m[1]); });
    await boot(page);
    await expect(page.locator('#tab-habits')).toContainText('討伐');
    await expect(page.locator('h1.awakened-wordmark')).toHaveText('Awakened');
    expect(asked).toEqual(['ja']);
  });
});

test('dates, times, counts and quotes the Japanese way', async ({ page }) => {
  await boot(page, 'ja');
  const say: Record<string, string> = {
    'Dec 20 – 26': '12月20日〜26日', 'Sat, Dec 26': '12月26日(土)', '7:00 PM': '午後7:00', '12:30 AM PST': '午前0:30（PST）',
    '3h 20m left': '残り3時間20分', '2d 4h left': '残り2日4時間', '5m ago': '5分前', '3 letters': '手紙3通',
    'BEYOND THE SUMMIT · FLOOR 105': '頂の彼方 · 第105層', 'Win: Floor 8': '勝利で第8層へ', 'E-RANK SHADOW · +0.75%': 'Eランクの影 · +0.75%',
    'You passed Julius': 'Juliusを抜きました', 'The Bleak Shade used CLEAVE!': '荒涼たる亡影の「クリーヴ」！',
    'A line nobody has put into Japanese, and the day is long': 'A line nobody has put into Japanese, and the day is long',
  };
  expect(await page.evaluate((k) => k.map((s) => (window as any).AWLang.t(s)), Object.keys(say))).toEqual(Object.values(say));
});

test('names, posts and the word to type stay as written; nothing saved is in Japanese', async ({ page }) => {
  await boot(page, 'ja');
  const r = await page.evaluate(async () => {
    const d = document.createElement('div');
    d.innerHTML = '<p class="board-ptext">Close 2h</p><span class="lb-rank-name">Friends</span><i class="y">2h ago</i>';
    document.body.appendChild(d); await new Promise((r) => setTimeout(r, 50));
    const word = document.querySelector('#da-confirm-input') as HTMLInputElement;
    return [d.querySelector('.board-ptext')!.textContent, d.querySelector('.lb-rank-name')!.textContent, d.querySelector('.y')!.textContent, word.placeholder, word.parentElement!.querySelector('strong')!.textContent];
  });
  expect(r).toEqual(['Close 2h', 'Friends', '2時間前', 'DELETE', 'DELETE']);
  for (const t of ['habits', 'quests', 'items', 'social', 'profile']) { await page.evaluate((t) => document.getElementById('tab-' + t)!.click(), t); await page.waitForTimeout(300); }
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /[\u3040-\u30ff\u4e00-\u9fff]/.test(localStorage.getItem(k) || '')))).toEqual([]);
});

test('no label is too small to read, no kanji is slanted, and a small phone does not break its numbers', async ({ page }) => {
  await page.setViewportSize({ width: 350, height: 700 });
  await boot(page, 'ja');
  const r = await page.evaluate(() => {
    const small: string[] = [], slant: string[] = [];
    document.querySelectorAll('#profile-panel *, header *, nav *').forEach((e) => {
      const t = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join('').trim();
      if (!/[\u3040-\u30ff\u4e00-\u9fff]/.test(t) || !e.getClientRects().length) return;
      const s = getComputedStyle(e); if (parseFloat(s.fontSize) < 9.5) small.push(t); if (s.fontStyle !== 'normal') slant.push(t);
    });
    return { small, slant, mark: Math.round(document.querySelector('h1.awakened-wordmark')!.getBoundingClientRect().height) < 50 };
  });
  expect(r).toEqual({ small: [], slant: [], mark: true });
});
