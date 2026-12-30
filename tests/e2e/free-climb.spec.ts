/**
 * W1694 — membership ("like osrs", owner 2026-12-29). Free ends at D I: XP and stats stop there and what is won past it is LOST
 * ("no xp will be gained unless they become a member"). C and up is for members: bosses, gear, looks ("one thing that I don't
 * want happening is a person subscribes and they get C level and then they unsubscribe thinking they will still be able to use
 * their C gear plus and fight C level bosses").
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page, o: { points?: number; paid?: string | null; until?: number; founder?: number; on?: boolean; lang?: string; ls?: Record<string, unknown> } = {}) {
  await page.addInitScript((o) => {
    const w = window as any;
    w.__freeCapOn = o.on !== false;
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_v4_letter',
      'hb_tour_quests_v1', 'hb_tour_items_v1', 'hb_tour_stats_v1', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1',
    ].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]');
    localStorage.setItem('hb_whats_new_seen', '99.99.99');
    localStorage.setItem('hb_tier_xp_v3', '0');
    localStorage.setItem('hb_v4', JSON.stringify({ at: 1, wins: 0, xp: 0 }));
    localStorage.setItem('hb_points', String(o.points ?? 1180));
    if (o.lang) localStorage.setItem('hb_lang', o.lang);
    if (o.paid !== null) localStorage.setItem('hb_paid_member', o.paid ?? '0');
    if (o.until) localStorage.setItem('hb_mem_until', String(o.until));
    if (o.founder) localStorage.setItem('hb_founder_seq', String(o.founder));
    Object.keys(o.ls || {}).forEach((k) => localStorage.setItem(k, typeof o.ls![k] === 'string' ? String(o.ls![k]) : JSON.stringify(o.ls![k])));
  }, o as any);
  await page.goto('/');
  await expect(page.locator('#tab-profile')).toBeVisible({ timeout: 15_000 });
  await page.evaluate(() => { const A = (window as any).Auth; A.iapAvailable = () => true; A.getPremiumPrices = async () => ({ ok: false }); });
}
const win = (page: Page, id: string, rank = 'D') => page.evaluate((a) => (window as any).__v4.payWin('multi', a[0], a[1]), [id, rank]);
const state = (page: Page) => page.evaluate(() => {
  const st = JSON.parse(localStorage.getItem('hb_stats') || '{}');
  return { xp: Number(localStorage.getItem('hb_points')), str: Number(st.STR?.pts) || 0 };
});
// the server's answer, as the app hears it
const paid = (page: Page, on: boolean, until = Date.now() + 30 * 86400000) => page.evaluate(([v, u]) => (window as any).Auth._memberAnswer({ premium: v, live: true, expires_at: v ? u : null }), [on, until] as const);
const card = (n = 1) => ({ discovered: true, count: n, first_acquired_date: '2027-01-02', upgrade_level: 0 });

test.describe('W1694 — free ends at D I', () => {
  test('XP and stats stop at 1,199, and what is won past it is lost, joining later does not bring it back', async ({ page }) => {
    await boot(page);
    const a = await state(page);
    expect(await win(page, 'the_cloven_titan')).toBe(19);   // only what fits
    const b = await state(page);
    expect(b.xp).toBe(1199);
    expect(b.str).toBeGreaterThan(a.str);
    expect(await win(page, 'the_steel_wolf')).toBe(0);
    expect(await state(page)).toEqual(b);
    await paid(page, true);
    await page.waitForTimeout(500);
    expect(await state(page)).toEqual(b);                    // nothing was saved up
    expect(await win(page, 'the_pack_leader')).toBe(25);      // and from here it climbs again
    expect((await state(page)).xp).toBeGreaterThanOrEqual(1224);
  });

  test('a paying member and a Founder climb on', async ({ page }) => {
    await boot(page, { paid: '0', founder: 7 });
    await win(page, 'the_cloven_titan');
    expect((await state(page)).xp).toBeGreaterThanOrEqual(1205);
  });

  test('a member who leaves keeps the rank; XP and stats stand still', async ({ page }) => {
    await boot(page, { points: 5000 });
    const a = await state(page);
    expect(await win(page, 'the_cloven_titan')).toBe(0);
    expect(await state(page)).toEqual(a);
  });

  test('before it starts nothing is locked and nothing stops', async ({ page }) => {
    await boot(page, { on: false, points: 1199 });
    expect(await win(page, 'the_cloven_titan')).toBe(25);
    expect(await page.evaluate(() => { const w = window as any; w.Drops.state.cards.crown_of_eternal_night = { discovered: true, count: 1, upgrade_level: 0 };
      return [w.__mem.equip(0, 'crown_of_eternal_night').ok, w.isGateUnlocked('C')]; })).toEqual([true, true]);
  });

  test('a phone that is offline keeps a paid membership 3 days past its date, then it ends by itself', async ({ page }) => {
    await boot(page, { points: 5000 });
    const open = () => page.evaluate(() => (window as any).isGateUnlocked('C'));
    await paid(page, true, Date.now() - 2 * 86400000);
    expect(await open()).toBe(true);
    await paid(page, true, Date.now() - 4 * 86400000);
    expect(await open()).toBe(false);
  });

  test('before the server has answered nothing is sold', async ({ page }) => {
    await boot(page, { points: 1199, paid: null });
    await page.evaluate(() => { (window as any).Auth.paidKnown = () => false; });
    await win(page, 'the_cloven_titan');
    await page.waitForTimeout(3500);
    expect((await state(page)).xp).toBe(1199);
    await expect(page.locator('#founder-sheet')).toBeHidden();
  });

  test('the sheet opens by itself once, with the price and the terms', async ({ page }) => {
    await boot(page, { points: 1190 });
    const calm = () => page.evaluate(() => document.getElementById('fa-coachmark-overlay')?.classList.add('hidden'));   // a first-days card: the sheet waits behind it
    const t = setInterval(() => { calm().catch(() => {}); }, 400);
    await win(page, 'the_cloven_titan');
    const sh = page.locator('#founder-sheet');
    await expect(sh).toBeVisible({ timeout: 15_000 });
    for (const s of ['You’ve reached the top of the free ranks.', 'Every rank to S+', 'Every boss', 'Every weapon, armor and look', 'Membership is $3.99/month or $24.99/year', '$3.99/month', '$24.99/year · SAVE 47%', 'renews automatically', 'Terms of Use', 'Privacy Policy', 'Restore Purchases']) await expect(sh).toContainText(s);
    await expect(sh).not.toContainText('saved');
    await page.locator('#founder-close').click();
    await win(page, 'the_steel_wolf');
    await page.waitForTimeout(3500);
    clearInterval(t);
    await expect(sh).toBeHidden();
  });

  test('the rank sheet says it and leads to the membership', async ({ page }) => {
    await boot(page, { points: 1199 });
    await page.evaluate(() => { localStorage.setItem('hb_free_cap_seen', '1'); (document.querySelector('.metric-card--rank') as HTMLElement)?.click(); });
    await expect(page.locator('#rp-tonext')).toHaveText('Free rank complete');
    await page.evaluate(() => (document.querySelector('.rp-join') as HTMLElement).click());
    await expect(page.locator('#founder-sheet')).toBeVisible();
  });
});

test.describe('W1694 — C and up is for members', () => {
  test('every one of the 76 C+ items: a free hunter who owns it can not wear, buy or upgrade it; all 36 E and D ones they can wear', async ({ page }) => {
    await boot(page, { points: 1199, ls: { hb_souls: { balance: 9e6, totalEarned: 9e6, totalSpent: 0, history: [] } } });
    const r = await page.evaluate((c) => {
      const w = window as any, D = w.Drops, ids = Object.keys(D.CARDS), out = { locked: 0, open: 0, bad: [] as string[] };
      ids.forEach((id) => { D.state.cards[id] = { ...c }; });
      ids.forEach((id) => {
        const free = D.CARDS[id].tier === 'E' || D.CARDS[id].tier === 'D';
        const codes = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const x = w.__mem.equip(i, id); return x.ok ? 'OK' : x.code; });
        const worn = w.__mem.build().slots.includes(id), buy = w.canBuyRelic(id), up = w.canUpgradeRelic(id);
        if (free) { out.open++; if (!codes.includes('OK') || buy.reason === 'members' || up.reason === 'members') out.bad.push(id + ' ' + codes); }
        else { out.locked++; if (codes.some((x) => x !== 'MEMBERS') || worn || buy.ok || up.ok) out.bad.push(id + ' ' + codes + buy.ok + up.ok); }
      });
      return out;
    }, card(3));
    expect(r).toEqual({ locked: 76, open: 36, bad: [] });
  });

  const C_KILL = (page: Page) => page.evaluate(() => (window as any).__mem.bosses().filter((b: any) => b.rank === 'C' && !b.coop).map((b: any) => b.id));
  test('subscribe, reach S, get the gear, beat C bosses, unsubscribe: gear off, gates shut, the running hunt stops. Joining again brings it all back', async ({ page }) => {
    await boot(page, { points: 17000 });
    await paid(page, true);
    const cs = await C_KILL(page);
    const before = await page.evaluate(([c, ids]) => {
      const w = window as any, D = w.Drops, best: Record<number, string> = {};
      Object.keys(D.CARDS).forEach((id) => { D.state.cards[id] = { ...(c as object) }; });
      Object.keys(D.CARDS).filter((id) => D.CARDS[id].tier === 'S').forEach((id) => { for (let i = 0; i < 8; i++) if (!best[i] && w.__mem.equip(i, id).ok) { best[i] = id; break; } });
      localStorage.setItem('hb_bosses', JSON.stringify(Object.fromEntries((ids as string[]).map((id, i) => [id, { engaged: i === 0, engaged_at: new Date().toISOString(), kill_count: 4, streak: 1 }]))));
      return { slots: w.__mem.build().slots.slice(), pwr: w.Arena._statline(), gates: ['C', 'B', 'A', 'S'].map(w.isGateUnlocked) };
    }, [card(), cs] as const);
    expect(before.slots.filter(Boolean).length).toBe(8);
    expect(before.gates).toEqual([true, true, true, true]);
    await page.evaluate(() => localStorage.setItem('hb_inventory', JSON.stringify((window as any).Drops.state)));

    await paid(page, false);
    const look = () => page.evaluate((ids) => {
      const w = window as any, D = w.Drops, slots = w.__mem.build().slots;
      return { slots: slots.slice(), tiers: slots.map((id: string) => id && D.CARDS[id].tier), gates: ['E', 'D', 'C', 'B', 'A', 'S', 'S+'].map(w.isGateUnlocked), engage: w.__mem.bosses().filter((b: any) => !b.coop && !['E', 'D', 'H'].includes(b.rank)).filter((b: any) => w.__mem.engage(b.id)).length,
        running: ids.filter((id: string) => (JSON.parse(localStorage.getItem('hb_bosses') || '{}')[id] || {}).engaged === true).length, owned: Object.keys(D.state.cards).length, saved: JSON.parse(localStorage.getItem('hb_hunter_build')!).slots };
    }, cs);
    const off = await look();
    expect(off.tiers.every((t: string) => t === 'E' || t === 'D')).toBe(true);   // their best E and D went on
    expect(off.gates).toEqual([true, true, false, false, false, false, false]);
    expect(off.engage).toBe(0);
    expect(off.running).toBe(0);
    expect(off.saved).toEqual(off.slots);
    expect(off.owned).toBeGreaterThanOrEqual(112);                                 // nothing is deleted

    // putting the old build back by hand (a cloud restore, an edited save) does not help: it comes off at the next start
    await page.evaluate((s) => { localStorage.setItem('hb_hunter_build', JSON.stringify({ slots: s })); }, before.slots);
    await page.reload();
    await expect(page.locator('#tab-profile')).toBeVisible({ timeout: 15_000 });
    expect((await look()).tiers.every((t: string) => t === 'E' || t === 'D')).toBe(true);

    await paid(page, true);
    const back = await page.evaluate(() => { const w = window as any; return { slots: w.__mem.build().slots, gates: ['C', 'B', 'A', 'S'].map(w.isGateUnlocked) }; });
    expect(back).toEqual({ slots: before.slots, gates: before.gates });
  });

  test('the shadow army: two march, E and D only', async ({ page }) => {
    await boot(page, { points: 17000 });
    const r = await page.evaluate(() => {
      const w = window as any, bs = w.__mem.bosses().filter((b: any) => !b.coop && b.rank !== 'H'), ids = bs.map((b: any) => b.id);
      localStorage.setItem('hb_shadows_v1', JSON.stringify({ extracted: Object.fromEntries(ids.map((id: string) => [id, { at: 1, name: id }])), active: ids, rested: [], windows: {}, pending: {} }));
      return { ranks: w.__mem.march().map((id: string) => bs.find((b: any) => b.id === id).rank), slots: w.__shadowSlots() };
    });
    expect(r.slots).toBe(2);
    expect(r.ranks.length).toBe(2);
    expect(r.ranks.every((x: string) => x === 'E' || x === 'D')).toBe(true);
  });

  test('looks: an earned skin and a C+ background rest, a bought skin and the free ones stay', async ({ page }) => {
    await boot(page, { points: 17000 });
    const r = await page.evaluate(() => { const L = (window as any).__mem.look; return [L('bg', 'bg-egate'), L('bg', 'bg-dgate'), L('bg', 'bg-founder'), L('bg', 'bg-cgate'), L('bg', 'bg-sgate'), L('skin', ''), L('pin', 'x')]; });
    expect(r).toEqual([false, false, false, true, true, false, false]);
    await paid(page, true);
    expect(await page.evaluate(() => (window as any).__mem.look('bg', 'bg-sgate'))).toBe(false);
  });

  test('a C+ item in the shop and a C+ gate say Members and open the membership', async ({ page }) => {
    await boot(page, { points: 1199, ls: { hb_free_cap_seen: '1' } });
    await page.click('#tab-items');
    const chip = page.locator('.market-trade--mem').first();
    await expect(chip).toHaveText('Members', { timeout: 10_000 });
    await chip.evaluate((el: HTMLElement) => el.click());
    await expect(page.locator('#founder-sheet')).toBeVisible();
    await page.locator('#founder-close').click();
    await page.click('#tab-quests');
    await page.locator('.gate-cell[data-gate-rank="C"]').first().evaluate((el: HTMLElement) => el.click());
    await expect(page.locator('#founder-sheet')).toBeVisible();
  });

  test('every language has the sheet', async ({ page }) => {
    for (const [lang, w] of [['ko', '무료 랭크의 정상에 도달했습니다.'], ['pt', 'Você chegou ao topo dos ranks grátis.'], ['it', 'Hai raggiunto la cima dei ranghi gratuiti.'], ['tl', 'Narating mo na ang tuktok ng mga libreng rank.'], ['es', 'Llegaste a lo más alto de los rangos gratis.'], ['ja', '無料ランクの頂点に到達しました。'], ['fr', 'Tu as atteint le sommet des rangs gratuits.'], ['de', 'Du hast die Spitze der freien Ränge erreicht.']]) {
      const p = await page.context().newPage();
      await p.addInitScript(() => sessionStorage.clear());
      await boot(p, { points: 1199, lang });
      await p.evaluate(() => (window as any).__openFounder());
      await expect(p.locator('#founder-body')).toContainText(w);
      const t = await p.locator('#founder-body').innerText();
      expect(lang === 'tl' ? t.replace(/Membership/g, '') : t, lang).not.toMatch(/\((?:月|월)\)|\blun\b|seg,|Mo, |Every |Wear all|Membership|Premium|renews automatically|Monthly|Yearly/);
      await p.close();
    }
  });
});

test.describe('W1694 — the screens', () => {
  const sheet = (page: Page) => page.locator('#founder-sheet');

  test('C, B, A, S and the raid say Members in gold, without a lock; E and D stay open; each one opens the page', async ({ page }) => {
    await boot(page, { points: 1199, ls: { hb_free_cap_seen: '1' } });
    await page.click('#tab-quests');
    for (const k of ['[data-gate-rank="C"]', '[data-gate-rank="B"]', '[data-gate-rank="A"]', '[data-gate-rank="S"]', '[data-gate-special="members"]']) {
      const g = page.locator('.gate-cell' + k).first();
      await expect(g.locator('.gate-cell-lock-label')).toHaveText('Members');
      expect(await g.innerText()).not.toMatch(/🔒|Reach/);
      await g.click();
      await expect(sheet(page)).toBeVisible();
      await page.locator('#founder-close').click();
      await expect(sheet(page)).toBeHidden();
    }
    await expect(page.locator('.gate-cell--mem')).toHaveCount(5);
    await paid(page, true);
    await page.click('#tab-quests');
    await expect(page.locator('.gate-cell--mem')).toHaveCount(0);
    await expect(page.locator('.gate-cell[data-gate-rank="C"] .gate-cell-lock-label')).toHaveText('Reach C rank');
  });

  test('before it starts the gates speak of ranks, not of members', async ({ page }) => {
    await boot(page, { on: false, points: 1199 });
    await page.click('#tab-quests');
    await expect(page.locator('.gate-cell[data-gate-rank="C"] .gate-cell-lock-label')).toHaveText('Reach C rank');
    await expect(page.locator('.gate-cell--mem')).toHaveCount(0);
  });

  test('the page opens from Settings before it starts too, so what is sold can be found and bought', async ({ page }) => {
    await boot(page, { on: false, points: 300 });
    await page.evaluate(() => { document.getElementById('awakened-splash')?.remove(); (document.getElementById('settings-btn') as HTMLElement).click(); });
    const row = page.locator('#settings-founder-row');
    await row.scrollIntoViewIfNeeded();
    await row.click();
    await expect(sheet(page)).toBeVisible();
    await expect(sheet(page)).toContainText('C rank and up will be for members.');
    await expect(page.locator('[data-premium-buy]')).toHaveCount(2);
    expect(await page.evaluate(() => (window as any).isGateUnlocked('E') && (window as any).Auth.isMember())).toBe(true);
  });

  test('a Founder sees the thank you; no prices', async ({ page }) => {
    await boot(page, { points: 5000, founder: 1 });
    await page.evaluate(() => { document.getElementById('awakened-splash')?.remove(); (window as any).__openFounder(); });
    await expect(sheet(page)).toContainText('Member for life');
    await expect(page.locator('[data-premium-offer]')).toHaveCount(0);
    await expect(page.locator('[data-premium-buy]')).toHaveCount(0);
  });

  test('a member who left: the page and the rank sheet do not call it the top of the free ranks', async ({ page }) => {
    await boot(page, { points: 5000, ls: { hb_free_cap_seen: '1' } });
    await page.evaluate(() => (window as any).__openFounder());
    await expect(sheet(page)).toContainText('C rank and up is for members.');
    await page.locator('#founder-close').click();
    await page.evaluate(() => (document.querySelector('.metric-card--rank') as HTMLElement)?.click());
    await expect(page.locator('#rp-tonext')).toHaveText('XP is paused');
  });

  test('at the cap no hunt promises XP; the roads show C without a lock', async ({ page }) => {
    await boot(page, { points: 1199, ls: { hb_free_cap_seen: '1' } });
    await page.click('#tab-habits');
    const board = page.locator('#hunt-board');
    await expect(board.locator('.b5').first()).toBeVisible();
    expect(await board.innerText()).not.toMatch(/\+\d+ XP|\+0/);
    expect(await board.locator('.b5-rk svg').count()).toBe(0);
  });

  test('the page fits: 320, 375 and 430 wide, nothing runs off, both prices and Close in reach, above every other sheet', async ({ page }) => {
    await boot(page, { points: 1199, ls: { hb_free_cap_seen: '1' } });
    for (const [w, h] of [[320, 568], [375, 667], [430, 932]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.evaluate(() => (window as any).__openFounder());
      await page.waitForTimeout(600);   // the sheet slides in
      await page.evaluate(() => document.getElementById('awakened-splash')?.remove());   // the loading screen, still up this early in a test
      const r = await page.evaluate(() => {
        const s = document.getElementById('founder-sheet')!, b = document.getElementById('founder-body')!, W = innerWidth;
        const out = [...s.querySelectorAll('*')].filter((e) => { const q = e.getBoundingClientRect(); return q.width > 0 && (q.right > W + 1 || q.left < -1); }).length;
        const c = document.getElementById('founder-close')!.getBoundingClientRect(), top = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2);
        return { out, wide: b.scrollWidth > b.clientWidth + 1, close: top && top.closest('#founder-close') ? true : (top ? top.id + '.' + top.className + ' in ' + (top.closest('[id]') || {}).id : 'none') };
      });
      expect([w, r]).toEqual([w, { out: 0, wide: false, close: true }]);
      for (const k of ['monthly', 'yearly']) { const c = page.locator('[data-premium-buy="' + k + '"]'); await c.scrollIntoViewIfNeeded(); await expect(c).toBeInViewport(); }
      await page.locator('#founder-close').click();
    }
  });
});
