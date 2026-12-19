/**
 * Awakened — the duel matchup (W1554). Owner 2026-12-19: "Remove the platinum and elo because this ranked feature is
 * closed" and "I wish this showed more relevant information for battle such as shadows, total power". His pick: design A.
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page, init: Record<string, string> = {}) {
  await page.addInitScript((extra) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => {
      const root = document.head || document.documentElement;
      if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); }
    };
    inject();
    document.addEventListener('DOMContentLoaded', inject);
    try {
      if (sessionStorage.getItem('__duel')) return; sessionStorage.setItem('__duel', '1');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
        'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
      localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
      Object.keys(extra).forEach((k) => localStorage.setItem(k, extra[k]));
    } catch (_) { /* noop */ }
  }, init);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Arena && !!(window as any).__pvpDemo && !!document.querySelector('[data-tab="profile"]'));
}

const vs = (page: Page, o: any = {}) => page.evaluate((x) => (window as any).__pvpVs(x), o);

test.describe('The duel matchup (W1554)', () => {
  test('shows both hunters\' power, shadows, roles, weapon, special and ultimate, and no rank', async ({ page }) => {
    await boot(page);
    await vs(page);
    const ed = page.locator('.ed');
    await expect(ed.locator('.ed-top')).toHaveText('ECHO BATTLE');
    await expect(ed.locator('.ed-names > div')).toHaveText(['Richie', 'galilea']);   // _dn: the name as the app shows it everywhere
    await expect(ed.locator('.ed-power .n')).toHaveText(['10,557', '10,309']);
    await expect(ed.locator('.ed-power .s')).toHaveText(['8,671 +1,886 shadows', '7,855 +2,454 shadows']);
    await expect(ed.locator('.ed-row .k')).toHaveText(['SHADOWS', 'STRENGTH', 'DEFENSE', 'SPEED']);
    await expect(ed.locator('.ed-row').first()).toContainText('17+21.75%');
    await expect(ed.locator('.ed-row').first()).toContainText('+31.25%23');
    await expect(ed.locator('.ed-row > .f small', { hasText: 'Hits first' })).toHaveCount(1);
    await expect(ed.locator('.ed-row > .y small', { hasText: 'Hits first' })).toHaveCount(0);
    await expect(ed.locator('.ed-gear')).toHaveText(['DuskforgeWeaponVigil', 'ReckoningSpecialPiercing Shot', 'Eternal FormUltimateHeartpiercer Rain']);
    // each hunter's three roles sum to the power above them
    const sums = await ed.evaluate((el) => ['.y', '.f'].map((s) => [...el.querySelectorAll('.ed-row')].slice(1).reduce((a, r) => a + Number(r.querySelector(':scope > ' + s + ' > b')!.textContent!.replace(/,/g, '')), 0)));
    expect(sums).toEqual([10557, 10309]);
    await expect(ed).not.toContainText(/elo|platinum|silver|gold|rank|unrated/i);
  });

  test('a near tie in speed names nobody; no shadows on either side drops the row', async ({ page }) => {
    await boot(page);
    await vs(page, { me: { shadows: 0, sheet: { shadowPct: 0, base: 1055.7, spd: 420 } }, foe: { shadows: 0, sheet: { shadowPct: 0, base: 1030.9 } } });
    await expect(page.locator('.ed-row .k')).toHaveText(['STRENGTH', 'DEFENSE', 'SPEED']);
    await expect(page.locator('.ed')).not.toContainText('Hits first');
    await expect(page.locator('.ed-power .s')).toHaveCount(0);
  });

  test('a server without the numbers still shows the hunters and their weapons; a person is a DUEL', async ({ page }) => {
    await boot(page);
    await vs(page, { noSheet: true, human: true });
    await expect(page.locator('.ed-top')).toHaveText('DUEL');
    await expect(page.locator('.ed-power, .ed-row')).toHaveCount(0);
    await expect(page.locator('.ed-gear')).toHaveText(['DuskforgeWeaponVigil', 'Eternal FormUltimateHeartpiercer Rain']);
    await expect(page.locator('.ed')).not.toContainText(/NaN|undefined/);
  });

  test('FIGHT starts the battle', async ({ page }) => {
    await boot(page);
    await vs(page);
    await page.locator('.ed-fight').click();
    await expect(page.locator('.pkb2')).toBeVisible();
    await expect(page.locator('.ed')).toHaveCount(0);
  });

  // W1555 — owner 2026-12-19: "we don't need a timer because this a NPC fight"
  test('an Echo has no clock: the matchup waits, and the fight shows none even if a server sends one', async ({ page }) => {
    await page.clock.install();
    await boot(page);
    await vs(page);
    await page.clock.runFor(60000);
    await expect(page.locator('.ed-fight')).toBeVisible();
    await page.locator('.ed-fight').click();
    await page.clock.runFor(6000);
    await expect(page.locator('.pvp-status-txt')).toHaveText('Your move');
    await expect(page.locator('.pvp-timer')).toBeHidden();
  });

  test('a person still has the 45-second turn: the matchup moves on by itself and the clock shows', async ({ page }) => {
    await page.clock.install();
    await boot(page);
    await vs(page, { human: true });
    await page.clock.runFor(31000);
    await expect(page.locator('.ed')).toHaveCount(0);
    await page.clock.runFor(6000);
    await expect(page.locator('.pvp-timer')).toHaveText(/^\d+s$/);
  });

  test('the matchup and the fight ask for their own music, not the menu or the tower', async ({ page }) => {
    await boot(page);
    await vs(page);
    const theme = () => page.evaluate(() => (window as any).__duelTheme());
    expect(await theme()).toBe('duel_vs_loop');
    await page.locator('.ed-fight').click();
    await expect.poll(theme).toBe('duel_loop');
  });

  for (const [w, h] of [[375, 667], [402, 874], [440, 956]]) {
    test('everything fits at ' + w + 'x' + h + ', FIGHT included', async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await boot(page);
      // the longest names the game has room for
      await vs(page, { opp: 'ShadowMonarch99', me: { weaponName: 'Wraithwind, the Unseen Bow' } });
      await page.waitForTimeout(450);
      const m = await page.evaluate(() => {
        const b = document.getElementById('arena-body')!, f = document.querySelector('.ed-fight')!.getBoundingClientRect();
        const cut = [...document.querySelectorAll('.ed *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.left < -0.5 || r.right > innerWidth + 0.5); }).map((e) => e.className);
        const lap = [...document.querySelectorAll('.ed-row')].filter((r) => { const k = r.querySelector('.k')!, g = document.createRange(); g.selectNodeContents(k); const c = g.getBoundingClientRect(); return [...r.querySelectorAll(':scope > .y > *, :scope > .f > *')].some((x) => { const q = x.getBoundingClientRect(); return q.left < c.right && q.right > c.left; }); }).length;
        const nh = [...document.querySelectorAll('.ed-names > div')].map((e) => e.getBoundingClientRect().height);
        return { nh, over: b.scrollHeight - b.clientHeight, bottom: innerHeight - f.bottom, cut, lap };
      });
      expect(m.over).toBeLessThanOrEqual(1);
      expect(m.bottom).toBeGreaterThanOrEqual(0);
      expect(Math.max(...m.nh)).toBeLessThan(28);   // a 15-letter name stays on one line
      expect(m.cut).toEqual([]);
      expect(m.lap).toBe(0);
    });
  }
});
