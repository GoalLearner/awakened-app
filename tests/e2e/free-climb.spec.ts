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
    await expect(page.locator('#mb-stage')).toHaveCount(0);
  });

  test('W1701: the offer comes by itself once, with what they did, both prices and the terms', async ({ page }) => {
    await boot(page, { points: 1190, ls: { hb_bosses: { the_steel_wolf: { kill_count: 64 } } } });
    const calm = () => page.evaluate(() => document.getElementById('fa-coachmark-overlay')?.classList.add('hidden'));   // a first-days card: the screen waits behind it
    const t = setInterval(() => { calm().catch(() => {}); }, 400);
    await win(page, 'the_cloven_titan');
    const st = page.locator('#mb-stage');
    await expect(st).toBeVisible({ timeout: 15_000 });
    for (const s of ['C rank is one win away', '1,199', '64', 'XP and stats climb again', 'You reach C rank', 'Hunt The Marathon Wraith', 'Save 58%', '$24.99', '$2.08 a month', '$4.99', 'Membership is $4.99/month or $24.99/year', 'renews automatically', 'Restore Purchases', 'Terms of Use', 'Privacy Policy']) await expect(st).toContainText(s);
    await st.locator('[data-mb-close]').click();
    await expect(st).toHaveCount(0);
    await win(page, 'the_steel_wolf');
    await page.waitForTimeout(3500);
    clearInterval(t);
    await expect(st).toHaveCount(0);
    await expect(page.locator('#founder-sheet')).toBeHidden();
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

test.describe('W1701 — the offer, the welcome and the card on Hunts', () => {
  const stage = (page: Page) => page.locator('#mb-stage');
  const day = (n: number) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const buys = (page: Page, r: unknown) => page.evaluate((r) => { const w = window as any; w.__bought = []; w.Auth.purchasePremium = async (id: string) => { w.__bought.push(id); if ((r as any).member) w.Auth._memberAnswer({ premium: true, live: true, expires_at: Date.now() + 30 * 86400000 }); return r; }; }, r);

  for (const [plan, id] of [['yearly', 'com.goallearner.awakened.premium.yearly'], ['monthly', 'com.goallearner.awakened.premium.monthly']]) {
    test('buying ' + plan + ' takes the plan that is marked, then welcomes; Continue leads back to the hunts and XP counts', async ({ page }) => {
      await boot(page, { points: 1199, ls: { hb_free_cap_seen: '1' } });
      await buys(page, { ok: true, member: true });
      await page.evaluate(() => { document.getElementById('awakened-splash')?.remove(); (window as any).__mem.offer(); });
      await stage(page).locator('[data-mb-plan="' + plan + '"]').click();
      await expect(stage(page).locator('[aria-checked="true"]')).toHaveCount(1);
      await stage(page).locator('[data-mb-buy]').click();
      await expect(stage(page)).toContainText('Welcome, member');
      await expect(stage(page)).toContainText('XP counts again. C rank is one win away.');
      expect(await page.evaluate(() => (window as any).__bought)).toEqual([id]);
      await stage(page).locator('.mb-go').click();
      await expect(stage(page)).toHaveCount(0);
      await expect(page.locator('#tab-habits')).toHaveClass(/active/);
      await win(page, 'the_cloven_titan');
      expect((await state(page)).xp).toBeGreaterThanOrEqual(1200);
    });
  }

  test('cancelling the purchase stays on the offer, ready to try again; nothing is welcomed', async ({ page }) => {
    await boot(page, { points: 1199, ls: { hb_free_cap_seen: '1' } });
    await buys(page, { ok: false, code: 'CANCELLED' });
    await page.evaluate(() => { document.getElementById('awakened-splash')?.remove(); (window as any).__mem.offer(); });
    await stage(page).locator('[data-mb-buy]').click();
    await expect(stage(page).locator('[data-mb-buy]')).toBeEnabled();
    await expect(stage(page)).toContainText('C rank is one win away');
  });

  test('a purchase that lands later is welcomed when it lands, once', async ({ page }) => {
    await boot(page, { points: 1199, ls: { hb_free_cap_seen: '1' } });
    await buys(page, { ok: true, member: false });
    await page.evaluate(() => { document.getElementById('awakened-splash')?.remove(); document.getElementById('fa-coachmark-overlay')?.remove(); (window as any).__mem.offer(); });
    await stage(page).locator('[data-mb-buy]').click();
    await page.waitForTimeout(800);
    await expect(stage(page)).not.toContainText('Welcome, member');
    await paid(page, true);
    await expect(stage(page)).toContainText('Welcome, member', { timeout: 10_000 });
    await stage(page).locator('.mb-go').click();
    await expect(stage(page)).toHaveCount(0);
    await paid(page, false);
    await paid(page, true);
    await page.waitForTimeout(1500);
    await expect(stage(page)).toHaveCount(0);
  });

  test('the welcome shows C+ gear they own, never E or D; a member who came back at C or higher goes to the C gate', async ({ page }) => {
    await boot(page, { points: 5000 });
    await paid(page, true);
    await page.evaluate((c) => { const w = window as any; ['the_long_pursuit', 'the_gaunt_mantle'].forEach((x) => { w.Drops.state.cards[x] = { ...c }; });
      const e = Object.keys(w.Drops.CARDS).find((x) => w.Drops.CARDS[x].tier === 'E')!; w.Drops.state.cards[e] = { ...c }; w.__e = w.Drops.CARDS[e].name; document.getElementById('awakened-splash')?.remove(); w.__mem.welcome(); }, card());
    await expect(stage(page)).toContainText('You earned these. Now wear them.');
    await expect(stage(page).locator('.mb-items img')).toHaveCount(2);
    await expect(stage(page)).not.toContainText(await page.evaluate(() => (window as any).__e));
    await stage(page).locator('[data-mb-gate]').click();
    await expect(stage(page)).toHaveCount(0);
    await expect(page.locator('#tab-quests')).toHaveClass(/active/);
  });

  test('XP won at the cap is counted, a day never above 100, and the card says it: one day a week, gone with its X', async ({ page }) => {
    await boot(page, { points: 1199, ls: { hb_free_cap_seen: '1', hb_xp_uncounted: { [day(2)]: 100, [day(9)]: 100 } } });
    for (let i = 0; i < 9; i++) await win(page, 'the_cloven_titan');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('hb_xp_uncounted')!))).toEqual({ [day(2)]: 100, [day(0)]: 100 });
    expect((await state(page)).xp).toBe(1199);
    await page.evaluate(() => document.getElementById('tab-habits')!.click());   // a first-days card may stand in front of the tabs
    const c = page.locator('#hunt-board .mb-card'), draw = () => page.evaluate(() => (window as any).__mem.board());
    await draw();
    await expect(c).toContainText('200 XP went uncounted this week');
    await draw();
    await expect(c).toBeVisible();                                   // the whole day
    await page.evaluate(() => (document.querySelector('.mb-card [data-mb-x]') as HTMLElement).click());
    await expect(c).toHaveCount(0);
    for (const [ago, n] of [[1, 0], [6, 0], [7, 1]]) {
      await page.evaluate((d) => { localStorage.setItem('hb_cap_card', JSON.stringify({ d, x: 1 })); }, day(ago));
      await draw();
      await expect(c).toHaveCount(n);
    }
    await page.evaluate(() => (document.querySelector('.mb-card [data-mb-see]') as HTMLElement).click());
    await expect(stage(page)).toContainText('C rank is one win away');
  });

  test('no card for a member, below the cap, before membership starts, or on the day of the full screen', async ({ page }) => {
    const ls = { hb_free_cap_seen: '1', hb_xp_uncounted: { [day(1)]: 50 } };
    await boot(page, { points: 1199, ls });
    const n = () => page.evaluate(() => { (window as any).__mem.board(); return document.querySelectorAll('#hunt-board .mb-card').length; });
    expect(await n()).toBe(1);
    await page.evaluate((d) => localStorage.setItem('hb_cap_card', JSON.stringify({ d, x: 1 })), day(0));
    expect(await n()).toBe(0);
    await page.evaluate(() => { localStorage.removeItem('hb_cap_card'); (window as any).__freeCapOn = false; });
    expect(await n()).toBe(0);
    await page.evaluate(() => { (window as any).__freeCapOn = true; });
    await paid(page, true);
    expect(await n()).toBe(0);
  });

  test('a member who left sees that the climb is paused, with their own gear', async ({ page }) => {
    await boot(page, { points: 5000, ls: { hb_free_cap_seen: '1' } });
    await page.evaluate((c) => { const w = window as any; w.Drops.state.cards.the_long_pursuit = c; document.getElementById('awakened-splash')?.remove(); w.__mem.offer(); }, card());
    await expect(stage(page)).toContainText('Your climb is paused');
    for (const s of ['Wear The Long Pursuit', 'XP and stats climb again', 'Hunt The Ashen Courier', 'Join and climb on']) await expect(stage(page)).toContainText(s);
    await expect(stage(page)).not.toContainText('one win away');
  });

  test('all nine languages, small and large phones: nothing runs off, every button can be reached', async ({ page }) => {
    test.setTimeout(120_000);
    for (const lang of ['en', 'de', 'es', 'fr', 'it', 'ja', 'ko', 'pt', 'tl']) {
      await page.goto('about:blank');
      const p = await page.context().newPage();
      await boot(p, { points: 1199, lang, ls: { hb_free_cap_seen: '1' } });
      await p.evaluate(() => document.getElementById('awakened-splash')?.remove());
      for (const [w, h] of [[320, 568], [375, 667], [430, 932]]) {
        await p.setViewportSize({ width: w, height: h });
        for (const k of ['offer', 'item', 'welcome']) {
          await p.evaluate((k) => { const m = (window as any).__mem; if (k === 'item') m.offer({ k: 'card', id: 'ten_thousand_step_blade', look: 1 }); else m[k](); }, k);
          await p.waitForTimeout(700);
          const out = await p.evaluate(() => [...document.querySelectorAll('#mb-stage .mb-in *')].filter((e) => { const q = e.getBoundingClientRect(); return q.width > 0 && (q.right > innerWidth + 1 || q.left < -1); }).map((e) => e.className + ' ' + e.textContent!.slice(0, 30)));
          expect([lang, w, k, out]).toEqual([lang, w, k, []]);
          const last = p.locator('#mb-stage button').last(); await last.scrollIntoViewIfNeeded(); await expect(last).toBeInViewport();
        }
      }
      await p.close();
    }
  });
});

test.describe('W1704 — a tap on what they earned shows that very thing, and joining puts it on', () => {
  const stage = (page: Page) => page.locator('#mb-stage');
  const BLADE = 'ten_thousand_step_blade', RONIN = 'avatar-skin-ronin.png';
  const ls = { hb_free_cap_seen: '1', hb_inventory: { cards: { [BLADE]: card() } } };
  const buys = (page: Page, r: any) => page.evaluate((r) => { const w = window as any; w.Auth.purchasePremium = async () => { if (r.member) w.Auth._memberAnswer({ premium: true, live: true, expires_at: Date.now() + 30 * 86400000 }); return r; }; }, r);
  const calm = (page: Page) => page.evaluate(() => { document.getElementById('awakened-splash')?.remove(); document.getElementById('fa-coachmark-overlay')?.remove(); });
  const own = (page: Page) => page.evaluate(([id, c]) => { (window as any).Drops.state.cards[id as string] = c; }, [BLADE, card()] as const);
  const worn = (page: Page) => page.evaluate((id) => (window as any).__mem.build().slots.includes(id), BLADE);

  test('gear: the item is on the screen, buying wears it and the welcome says so', async ({ page }) => {
    await boot(page, { points: 1199, ls }); await calm(page); await own(page);
    await buys(page, { ok: true, member: true });
    await page.evaluate((id) => (window as any).__mem.ask({ k: 'card', id }), BLADE);
    for (const s of ['Ten-Thousand Step Blade', 'You earned it. Members wear it.', '$24.99', '$4.99', 'renews automatically', 'Restore Purchases']) await expect(stage(page)).toContainText(s);
    await expect(page.locator('#founder-sheet')).toBeHidden();
    expect(await worn(page)).toBe(false);
    await stage(page).locator('[data-mb-buy]').click();
    await expect(stage(page)).toContainText('Now worn');
    expect(await worn(page)).toBe(true);
  });

  test('cancelled: nothing is worn, and a later purchase from the other screen wears nothing', async ({ page }) => {
    await boot(page, { points: 1199, ls }); await calm(page); await own(page);
    await buys(page, { ok: false, code: 'CANCELLED' });
    await page.evaluate((id) => (window as any).__mem.ask({ k: 'card', id }), BLADE);
    await stage(page).locator('[data-mb-buy]').click();
    await expect(stage(page).locator('[data-mb-buy]')).toBeEnabled();
    await expect.poll(() => page.evaluate(() => localStorage.getItem('hb_mb_wear'))).toBeNull();
    await buys(page, { ok: true, member: true });
    await page.evaluate(() => (window as any).__mem.offer());
    await stage(page).locator('[data-mb-buy]').click();
    await expect(stage(page)).toContainText('Welcome, member');
    await expect(stage(page)).not.toContainText('Now worn');
    expect(await worn(page)).toBe(false);
  });

  test('a purchase that lands later still wears it', async ({ page }) => {
    await boot(page, { points: 1199, ls }); await calm(page); await own(page);
    await buys(page, { ok: true, member: false });
    await page.evaluate((id) => (window as any).__mem.ask({ k: 'card', id }), BLADE);
    await stage(page).locator('[data-mb-buy]').click();
    await page.waitForTimeout(600);
    expect(await worn(page)).toBe(false);
    await paid(page, true);
    await expect(stage(page)).toContainText('Now worn', { timeout: 10_000 });
    expect(await worn(page)).toBe(true);
  });

  test('a skin in the Wardrobe: a real tap opens it, joining puts it on', async ({ page }) => {
    await boot(page, { points: 1199, ls: { ...ls, hb_skins_owned_cache: { skins: [RONIN] } } }); await calm(page);
    await buys(page, { ok: true, member: true });
    await page.evaluate(() => (window as any).__openWardrobe());
    await page.locator('#wd-sheet [data-sk="ronin"]').first().evaluate((e: HTMLElement) => e.click());
    await expect(stage(page)).toContainText('You earned it. Members wear it.');
    await expect(stage(page).locator('.mb-art img')).toHaveAttribute('src', /ronin/);
    await stage(page).locator('[data-mb-buy]').click();
    await expect(stage(page)).toContainText('Now worn');
    expect(await page.evaluate(() => localStorage.getItem('hb_avatar_skin'))).toBe(RONIN);
    await expect(page.locator('#wd-sheet')).toBeHidden();
  });

  test('something they do not own opens the membership page, never "You earned it"', async ({ page }) => {
    await boot(page, { points: 1199, ls: { hb_free_cap_seen: '1' } }); await calm(page);
    await page.evaluate(() => (window as any).__mem.ask({ k: 'card', id: 'crown_of_eternal_night' }));
    await expect(page.locator('#founder-sheet')).toBeVisible();
    await expect(stage(page)).toHaveCount(0);
  });

  test('the saving is worked out from the store\'s own prices, and left out when there is none', async ({ page }) => {
    await boot(page, { points: 1199, ls }); await calm(page);
    const at = (y: number, m: number) => page.evaluate(([y, m]) => { const w = window as any, P = w.Auth.PREMIUM_PRODUCTS;
      w.Auth.getProductPrices = async () => ({ ok: false });
      w.Auth.getPremiumPrices = async () => ({ ok: true, prices: { [P.yearly]: '€' + y, [P.monthly]: '€' + m }, amounts: { [P.yearly]: { price: y, currency: 'EUR' }, [P.monthly]: { price: m, currency: 'EUR' } } }); w.__mem.offer(); }, [y, m]);
    await at(29.99, 4.99);
    await expect(stage(page)).toContainText('€29.99');
    await expect(stage(page)).toContainText('Save 49%');
    await at(59.88, 4.99);
    await expect(stage(page)).toContainText('€59.88');
    await expect(stage(page)).not.toContainText('Save');
  });
});

test.describe('W1705 — three plans: Lifetime, Yearly, Monthly', () => {
  const stage = (page: Page) => page.locator('#mb-stage'), sheet = (page: Page) => page.locator('#founder-sheet');
  const LIFE = 'com.goallearner.awakened.premium.lifetime', ls = { hb_free_cap_seen: '1' };
  // the store has all three; `knows`: the server knows the Lifetime product
  const store = (page: Page, knows: boolean, o: { life?: boolean; paid?: number | null } = {}) => page.evaluate(([knows, life, paid]) => {
    const w = window as any, A = w.Auth, P = A.PREMIUM_PRODUCTS; w.__bought = [];
    document.getElementById('awakened-splash')?.remove(); document.getElementById('fa-coachmark-overlay')?.remove();
    A.getProductPrices = async () => ({ ok: false });
    A.getPremiumPrices = async () => ({ ok: true, prices: { [P.yearly]: '$24.99', [P.monthly]: '$4.99', ...(life ? { [P.lifetime]: '$79.99' } : {}) },
      amounts: { [P.yearly]: { price: 24.99, currency: 'USD' }, [P.monthly]: { price: 4.99, currency: 'USD' } } });
    A.purchasePremium = async (id: string) => { w.__bought.push(id); A._memberAnswer({ premium: true, live: true, expires_at: null, lifetime: true }); return { ok: true, member: true }; };
    A._memberAnswer({ premium: paid !== null, live: true, expires_at: paid, lifetime: knows });
  }, [knows, o.life !== false, o.paid ?? null] as const);
  const offer = (page: Page) => page.evaluate(() => (window as any).__mem.offer());

  test('Lifetime is first, Yearly is picked; picking Lifetime says it never renews, and buys that one', async ({ page }) => {
    await boot(page, { points: 1199, ls });
    await store(page, true); await offer(page);
    await expect(stage(page).locator('.mb-plan')).toHaveCount(3);
    expect(await stage(page).locator('.mb-plan').evaluateAll((e) => e.map((x) => x.getAttribute('data-mb-plan')))).toEqual(['lifetime', 'yearly', 'monthly']);
    await expect(stage(page).locator('[aria-checked="true"]')).toHaveAttribute('data-mb-plan', 'yearly');
    for (const s of ['$79.99', 'Pay once', 'Save 58%', 'Cancel anytime.', 'Membership is $4.99/month, $24.99/year or $79.99 once.', 'Monthly and yearly renew automatically']) await expect(stage(page)).toContainText(s);
    await stage(page).locator('[data-mb-plan="lifetime"]').click();
    await expect(stage(page).locator('.mb-safe')).toHaveText('One payment. It never renews.');
    await stage(page).locator('[data-mb-plan="monthly"]').click();
    await expect(stage(page).locator('.mb-safe')).toContainText('Cancel anytime.');
    await stage(page).locator('[data-mb-plan="lifetime"]').click();
    await stage(page).locator('[data-mb-buy]').click();
    await expect(stage(page)).toContainText('Welcome, member');
    expect(await page.evaluate(() => (window as any).__bought)).toEqual([LIFE]);
    await page.evaluate(() => (window as any).__openFounder());
    await expect(sheet(page)).toContainText('Member for life');
    await expect(sheet(page)).not.toContainText('cancel');   // no older plan, nothing to cancel
  });

  for (const [why, knows, life] of [['the server does not know it yet', false, true], ['the store does not have it yet', true, false]] as const) {
    test('no Lifetime plan while ' + why, async ({ page }) => {
      await boot(page, { points: 1199, ls });
      await store(page, knows, { life }); await offer(page);
      await expect(stage(page)).toContainText('Save 58%');
      await expect(stage(page).locator('.mb-plan')).toHaveCount(2);
      await expect(stage(page)).toContainText('Membership is $4.99/month or $24.99/year.');
      await page.evaluate(() => (window as any).__openFounder());
      await expect(page.locator('[data-premium-buy]')).toHaveCount(2);
    });
  }

  // W1706 — moving between plans
  const member = (page: Page, plan: string, o: { renewing?: string | null; after?: string | null; days?: number } = {}) => page.evaluate(([plan, renewing, after, days]) => {
    const w = window as any, A = w.Auth, P = A.PREMIUM_PRODUCTS, end = Date.now() + Number(days) * 86400000;
    w.__open = []; w.open = (u: string) => { w.__open.push(u); return null; };
    let now: any = { premium: true, live: true, expires_at: plan === 'lifetime' ? null : end, lifetime: true, plan };
    A.reconcileEntitlements = async () => { A._memberAnswer(now = { ...now, renewing: after }); return { ok: true, premium: true }; };
    A.purchasePremium = async (id: string) => { w.__bought.push(id); const life = id === P.lifetime;
      A._memberAnswer(now = { premium: true, live: true, expires_at: life ? null : Date.now() + 365 * 86400000, lifetime: true, plan: life ? 'lifetime' : 'yearly', renewing }); return { ok: true, member: true }; };
    A._memberAnswer(now);
  }, [plan, o.renewing ?? null, o.after === undefined ? (o.renewing ?? null) : o.after, o.days ?? 20] as const);
  const open = (page: Page) => page.evaluate(() => (window as any).__openFounder());

  test('a monthly member can go Lifetime, is told before and after that the old plan goes on, until it is cancelled', async ({ page }) => {
    await boot(page, { points: 5000, ls });
    await store(page, true); await member(page, 'monthly', { renewing: 'monthly', after: null });
    await open(page);
    await expect(sheet(page)).toContainText('Monthly member');
    const b = page.locator('[data-premium-buy="lifetime"]');
    await expect(b).toHaveText('Lifetime — $79.99 once');
    await expect(sheet(page)).toContainText('Your current plan is not refunded and keeps renewing until you cancel it.');
    await b.click();
    await expect(sheet(page)).toContainText('Member for life');
    await expect(sheet(page)).toContainText('Your monthly plan is still on. Cancel it so Apple stops charging you.');
    await sheet(page).getByText('Cancel the old plan').click();
    expect(await page.evaluate(() => (window as any).__open)).toEqual(['https://apps.apple.com/account/subscriptions']);
    await expect(stage(page)).toHaveCount(0);
    await page.locator('#founder-close').click(); await open(page);   // cancelled meanwhile: the store says so, the note goes
    await expect(sheet(page)).not.toContainText('still on');
    await expect(page.locator('[data-premium-buy]')).toHaveCount(0);
  });

  test('a monthly member can move to yearly: one tap, no second welcome; a yearly member is not offered yearly again', async ({ page }) => {
    await boot(page, { points: 5000, ls });
    await store(page, true); await member(page, 'monthly');
    await open(page);
    await expect(sheet(page)).toContainText('Starts today. Apple refunds the unused days of your month.');
    expect(await page.locator('[data-premium-buy]').evaluateAll((e) => e.map((x) => x.getAttribute('data-premium-buy')))).toEqual(['yearly', 'lifetime']);
    await page.locator('[data-premium-buy="yearly"]').click();
    await expect(sheet(page)).toContainText('Yearly member');
    expect(await page.evaluate(() => (window as any).__bought)).toEqual(['com.goallearner.awakened.premium.yearly']);
    expect(await page.locator('[data-premium-buy]').evaluateAll((e) => e.map((x) => x.getAttribute('data-premium-buy')))).toEqual(['lifetime']);
    await expect(sheet(page)).not.toContainText('still on');
    await expect(stage(page)).toHaveCount(0);
    await sheet(page).getByText('Change or cancel your plan').click();
    expect(await page.evaluate(() => (window as any).__open)).toEqual(['https://apps.apple.com/account/subscriptions']);
  });

  test('a member of an older server answer (no plan named) is never offered yearly by mistake', async ({ page }) => {
    await boot(page, { points: 5000, ls });
    await store(page, true, { paid: Date.now() + 20 * 86400000 }); await open(page);
    await expect(sheet(page)).toContainText('Membership active');
    expect(await page.locator('[data-premium-buy]').evaluateAll((e) => e.map((x) => x.getAttribute('data-premium-buy')))).toEqual(['lifetime']);
  });

  test('the real purchase: a plan already owned is never charged again, and Ask to Buy waits', async ({ page }) => {
    let ans: any = {};
    // the made-up sign-in must not reach the real server: its 401 signs the hunter out halfway through the test
    await page.route('**/v1/**', (r) => r.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, json: { error: 'TEST' } }));
    await page.route('**/v1/users/me/entitlements**', (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, json: ans }));
    await page.exposeFunction('__serverSays', (a: unknown) => { ans = a; });
    await boot(page, { points: 1199, ls });
    const r = await page.evaluate(async () => {
      const w = window as any, A = w.Auth, P = A.PREMIUM_PRODUCTS, out: any = {};
      let code = ''; const sheets: string[] = [];
      w.Capacitor = Object.assign(w.Capacitor || {}, { isNativePlatform: () => true, getPlatform: () => 'ios' });
      w.Capacitor.Plugins = Object.assign(w.Capacitor.Plugins || {}, { Purchases: {
        configure: async () => {}, logIn: async () => ({}), setLogLevel: async () => {}, restorePurchases: async () => ({}),
        getProducts: async (o: any) => ({ products: o.productIdentifiers.map((identifier: string) => ({ identifier })) }),
        purchaseStoreProduct: async (o: any) => { sheets.push(o.product.identifier); if (code) throw Object.assign(new Error('x'), { code }); } } });
      localStorage.setItem('hb_user', JSON.stringify({ sub: 'u', user_id: 'u', id: 'u', alias: 'Kael', jwt: 'a.' + btoa(JSON.stringify({ sub: '11111111-1111-4111-8111-111111111111' })) + '.c', jwt_expires_at: Date.now() + 9e9 }));
      const base = { skins: [], premium: true, member: true, live: true, expires_at: null, lifetime: true, plan: 'lifetime' };
      await w.__serverSays(base);
      out.avail = A.iapAvailable();
      out.life = await A.purchasePremium(P.monthly); out.s1 = sheets.length;            // for life, on a phone that did not know
      await A.purchasePremium(P.monthly, true); out.s1t = sheets.length;                   // the owner's own test purchase still opens Apple's sheet
      await w.__serverSays({ ...base, plan: 'monthly', expires_at: Date.now() + 9e8 }); out.same = await A.purchasePremium(P.monthly); out.s2 = sheets.length;
      await w.__serverSays({ ...base, premium: false, plan: null }); code = '20'; out.ask = await A.purchasePremium(P.yearly); out.s3 = sheets.length;
      code = '1'; out.cancel = await A.purchasePremium(P.yearly).then((x: any) => x.ok);
      return out;
    });
    expect(r).toMatchObject({ life: { ok: true, member: true, had: true }, s1: 0, s1t: 1, same: { ok: true, had: true }, s2: 1, ask: { ok: false, code: 'PENDING' }, s3: 2, cancel: false });
  });

  test('it fits: 320, 375 and 430 wide, English and German; the button is on the first screen at 375 and up', async ({ page }) => {
    await boot(page, { points: 1199, ls });
    for (const lang of ['en', 'de']) {
      if (lang === 'de') { await page.evaluate(() => localStorage.setItem('hb_lang', 'de')); await page.reload(); await expect(page.locator('#tab-profile')).toBeVisible({ timeout: 15_000 }); await page.evaluate(() => { (window as any).Auth.iapAvailable = () => true; }); }
      await store(page, true);
      for (const [w, h] of [[320, 568], [375, 667], [430, 932]]) {
        await page.setViewportSize({ width: w, height: h });
        await offer(page);
        await expect(stage(page).locator('.mb-plan')).toHaveCount(3);
        await page.waitForTimeout(500);
        const r = await stage(page).evaluate((s) => ({ out: [...s.querySelectorAll('button,p,h2,b,u,em')].filter((e) => { const q = e.getBoundingClientRect(); return q.width > 0 && (q.right > innerWidth + 1 || q.left < -1); }).length,
          go: s.querySelector('.mb-go')!.getBoundingClientRect().bottom <= innerHeight }));
        expect([lang, w, r.out, w < 375 || r.go]).toEqual([lang, w, 0, true]);
      }
    }
  });
});
