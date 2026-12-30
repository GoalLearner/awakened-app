/**
 * W1609 — owner 2026-12-26: the Kill Log and the History in the carved look, "make sure that they are expandable and
 * collapsable as well". A tap on a rank or a day shuts it and a second tap opens it; a shut rank stays shut the next
 * time. Every row carries its boss's own painting, and nothing spills out of its row.
 */
import { test, expect, Page } from '@playwright/test';

async function open(page: Page, width: number, lang = 'en') {
  await page.setViewportSize({ width, height: 800 });
  await page.addInitScript((lang) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.habit-toast,.ob4-host,#cin-onboarding,#signin-gate{display:none!important}';
    const put = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('k')) { const s = document.createElement('style'); s.id = 'k'; s.textContent = css; r.appendChild(s); } };
    put(); document.addEventListener('DOMContentLoaded', put);
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_lang', lang);
    const now = Date.now(), day = 86400000;
    localStorage.setItem('hb_coop_kills', JSON.stringify({ the_grinning_god: { count: 4, last: '2026-12-20T10:00:00Z' }, the_twin_maw: { count: 2, last: '2026-12-20T10:00:00Z' } }));
    localStorage.setItem('hb_hunt_history', JSON.stringify([
      { mode: 'solo', boss_id: 'the_starved_sentinel', bossName: 'The Starved Sentinel', rank: 'S', result: 'win', souls: 5200, drop: { name: 'Crown of the Last Hour', rarity: 'mythic' }, ts: now },
      { mode: 'solo', boss_id: 'the_worldspine', bossName: 'The Worldspine', rank: 'S', result: 'loss', ts: now - 3 * day },
    ]));
    localStorage.setItem('hb_coop_history', JSON.stringify([{ boss_id: 'the_grinning_god', bossName: 'The Grinning God', rank: 'S', result: 'win', souls: 9000, partners: ['ricin', 'emma'], ts: now - 3 * day - 60000 }]));
  }, lang);
  await page.goto('/');
  await expect(page.locator('#tab-profile')).toBeVisible({ timeout: 15_000 });
  await page.evaluate(() => (window as any).openBossesSlainSheet());
  await expect(page.locator('#guild-bosses-sheet')).toBeVisible();
}

test('a rank shuts and opens with a tap, and stays shut the next time', async ({ page }) => {
  await open(page, 393);
  const heads = page.locator('#guild-bosses-list .guild-bosses-group-head');
  expect(await heads.count()).toBeGreaterThanOrEqual(7);
  for (const h of await heads.all()) await expect(h).toHaveAttribute('aria-expanded', 'true');   // everything starts open
  const s = page.locator('.guild-bosses-group--rank-s'), head = s.locator('.guild-bosses-group-head');
  await expect(s.locator('.guild-bosses-row').first()).toBeVisible();
  await head.click();
  await expect(head).toHaveAttribute('aria-expanded', 'false');
  await expect(s.locator('.guild-bosses-row').first()).toBeHidden();
  await expect(page.locator('.guild-bosses-group--raid .guild-bosses-row')).toBeVisible();        // only that rank
  await page.evaluate(() => { (window as any).closeBossesSlainSheet(); (window as any).openBossesSlainSheet(); });
  await expect(s.locator('.guild-bosses-row').first()).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem('hb_kill_log_shut'))).toBe('["S"]');
  await head.click();
  await expect(s.locator('.guild-bosses-row').first()).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('hb_kill_log_shut'))).toBe('[]');
});

test('the History folds by day, and a filter keeps a shut day shut', async ({ page }) => {
  await open(page, 393);
  await page.locator('#gb-tab-hist').click();
  const days = page.locator('#guild-hunt-history-list .ghh-day');
  await expect(days).toHaveCount(2);
  await expect(page.locator('.ghh-row')).toHaveCount(3);
  await expect(page.locator('.ghh-row').first()).toContainText('Crown of the Last Hour');
  await days.nth(1).click();
  await expect(days.nth(1)).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('.ghh-row:visible')).toHaveCount(1);
  await page.locator('[data-ghh-filter="coop"]').click();
  await expect(days).toHaveCount(1);
  await expect(page.locator('.ghh-row:visible')).toHaveCount(0);
  await days.first().click();
  await expect(page.locator('.ghh-row:visible')).toHaveText(/The Grinning God.*ricin & emma/);
});

test('every boss has its painting, and it loads', async ({ page }) => {
  await open(page, 393);
  const bad = await page.evaluate(async () => {
    const rows = Array.from(document.querySelectorAll('#guild-bosses-list .guild-bosses-row')) as HTMLElement[];
    const r = await Promise.all(rows.map(async (el) => { const i = el.querySelector('.kl-art img') as HTMLImageElement; if (!i) return el.dataset.bossId; const x = await fetch(i.getAttribute('src')!); return x.ok && /image/.test(x.headers.get('content-type') || '') ? '' : el.dataset.bossId; }));
    return r.filter(Boolean);
  });
  expect(bad).toEqual([]);
});

for (const [lang, width] of [['en', 320], ['en', 430], ['de', 320], ['fr', 320], ['es', 320], ['ja', 320], ['ko', 320], ['pt', 320], ['tl', 320], ['it', 320]] as [string, number][]) {
  test(`no name or count spills out of its row (${lang}, ${width})`, async ({ page }) => {
    await open(page, width, lang);
    const spill = () => page.evaluate(() => {
      const out: string[] = [];
      document.querySelectorAll('#guild-bosses-sheet :is(.gb-tab,.ghh-chip,.guild-bosses-ledger-lbl,.guild-bosses-title,.ghh-name,.ghh-right,.guild-bosses-group-head,.ghh-day)').forEach((e) => {
        const h = e as HTMLElement; if (!h.offsetParent || h.matches('.gb-tab.active')) return;
        if (h.scrollWidth > h.clientWidth + 1) out.push(h.className + ': ' + h.textContent);
      });
      document.querySelectorAll('#guild-bosses-sheet :is(.guild-bosses-row,.ghh-row)').forEach((r) => {
        if (!(r as HTMLElement).offsetParent) return; const b = r.getBoundingClientRect();
        r.querySelectorAll('.guild-bosses-title,.guild-bosses-capsule,.guild-bosses-row-share,.ghh-main,.ghh-right').forEach((c) => { const k = c.getBoundingClientRect(); if (k.right > b.right || k.top < b.top || k.bottom > b.bottom) out.push('outside: ' + r.textContent); });
      });
      return out;
    });
    await page.waitForTimeout(400);
    expect(await spill()).toEqual([]);
    await page.locator('#gb-tab-hist').click();
    await page.waitForTimeout(200);
    expect(await spill()).toEqual([]);
  });
}
