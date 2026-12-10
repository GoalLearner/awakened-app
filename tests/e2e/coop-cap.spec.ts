/**
 * Awakened — the co-op cap (2026-12-02). Owner: "I want the co-op to cap at 60% and xp to just split evenly." No hunter's
 * part of a goal counts past 60% of it (the server decides the kill; the app counts the same for the bar, the shares and
 * the MVP), and a won hunt's XP is split evenly between the hunters who did something. Stubbed hunt list (coop-half-each).
 */
import { test, expect, Page } from '@playwright/test';

const H = 3_600_000;

function inst(o: { id: string; boss: string; rank: string; goal: number; mine: number; theirs: number; status?: string; result?: string | null; flights?: boolean; award?: { owed: boolean; claimed: boolean } }): Record<string, unknown> {
  const now = Date.now();
  const status = o.status ?? 'active';
  const live = status === 'active';
  return {
    id: o.id,
    boss_id: o.boss,
    boss_rank: o.rank,
    metric: o.flights ? 'flights' : 'steps',
    status,
    result: o.result ?? null,
    role: 'challenger',
    auto: false,
    ...(o.award ? { award: o.award } : {}),
    goal_steps: o.goal,
    reward_souls: o.rank === 'S' ? 800 : 400,
    party_size: 2,
    party: [
      { user_id: 'me', alias: 'richie', role: 'challenger', steps: o.mine, joined: true },
      { user_id: 'f1', alias: 'anthony', role: 'ally', steps: o.theirs, joined: true },
    ],
    combined_steps: Math.min(o.mine, Math.ceil(o.goal * 0.6)) + Math.min(o.theirs, Math.ceil(o.goal * 0.6)),   // the server counts each part up to 60%
    part_cap: Math.ceil(o.goal * 0.6),
    challenger: { user_id: 'me', alias: 'richie', steps: o.mine },
    partner: { user_id: 'f1', alias: 'anthony', steps: o.theirs },
    starts_at: new Date(now - 6 * H).toISOString(),
    ends_at: new Date(now + (live ? 18 : -1) * H).toISOString(),
    time_remaining_ms: live ? 18 * H : null,
    resolved_at: live ? null : new Date(now - 0.5 * H).toISOString(),
    created_at: '2026-11-27 08:00:00',
    updated_at: '2026-11-27 08:00:00',
  };
}

async function boot(page: Page, instances: Record<string, unknown>[], rankXp = 0) {
  await page.addInitScript((a: { instances: Record<string, unknown>[]; xp: number }) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => {
      const root = document.head || document.documentElement;
      if (root && !document.getElementById('e2e-splash-kill')) {
        const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s);
      }
    };
    inject();
    document.addEventListener('DOMContentLoaded', inject);
    (window as any).__shadowDice = () => 1;
    (window as any).__weekJackpotDice = () => 1;
    try {
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_coop_ever'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
      localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01'); localStorage.setItem('hb_v4', '{"at":1,"fresh":1}'); localStorage.setItem('hb_v4_letter', '1');
      if (a.xp) localStorage.setItem('hb_points', String(a.xp));
    } catch (_) { /* noop */ }
    const calls = { resolve: [] as string[] };
    (window as any).__coopCalls = calls;
    const patch = (au: any) => {
      if (!au || au.__w1340Patched) return;
      au.__w1340Patched = true;
      au.getBackendUserId = () => 'me';
      au.isMember = () => true;
      au.coopBossList = async () => ({ ok: true, instances: a.instances, auto_off: [] });
      au.coopBossGet = async (id: string) => ({ ok: true, instance: a.instances.find((i: any) => i.id === id) });
      au.coopBossResolve = async (id: string) => {
        calls.resolve.push(id);
        const it: any = a.instances.find((i: any) => i.id === id);
        // like the server (W1339): the kill only when EVERY hunter reached their own share
        const won = it && it.status === 'active' && it.party.every((p: any) => p.steps >= it.share_goal);
        return { ok: true, resolved: !!won, instance: won ? { ...it, status: 'completed', result: 'success', time_remaining_ms: null } : it };
      };
      au.coopBossClaim = async () => ({ ok: true, first: true });
      au.submitVerifiedEvents = async () => ({ ok: true });
      au.coopPacts = async () => ({ ok: true, day: '', pacts: {} });
      au.coopBossEmote = async () => ({ ok: true });
    };
    let real: any;
    Object.defineProperty(window, 'Auth', {
      configurable: true,
      get() { return real; },
      set(v) { real = v; try { patch(v); } catch (_) { /* noop */ } },
    });
  }, { instances, xp: rankXp });
  await page.goto('/');
  await expect(page.locator('#tab-profile')).toBeVisible({ timeout: 15_000 });
}


test.describe('the 60% cap', () => {
  test('on the Hunts tab: the hunt row says my part is done at 60%, and what is left; the list says it too', async ({ page }) => {
    await boot(page, [inst({ id: 'c1', boss: 'the_twin_maw', rank: 'E', goal: 4000, mine: 4000, theirs: 500 })]);
    await page.locator('#tab-habits').dispatchEvent('click');
    const row = page.locator('#hunt-row');
    await expect(row.locator('.hunt-row-line')).toHaveText('Your part is done · 1,100 steps to go', { timeout: 10_000 });   // 2,400 of mine + 500 of 4,000
    const w = await row.locator('.hunt-row-bar i').evaluate((e) => parseFloat((e as HTMLElement).style.width)); expect(w).toBeGreaterThan(72); expect(w).toBeLessThan(74);   // 2,900 of 4,000
  });
  test('a hunt the server does not cap (started before the cap) reads as it always did', async ({ page }) => {
    const i = inst({ id: 'c0', boss: 'the_twin_maw', rank: 'E', goal: 4000, mine: 3000, theirs: 500 });
    delete (i as any).part_cap; (i as any).combined_steps = 3500;
    await boot(page, [i]);
    await page.locator('#tab-habits').dispatchEvent('click');
    await expect(page.locator('#hunt-row .hunt-row-line')).toHaveText('3,500 / 4,000 steps together', { timeout: 10_000 });
    expect(await page.evaluate((x) => (window as any).__coopMyShare(x), i)).toBeCloseTo(3000 / 3500, 3);
  });
  test('Auto Hunts is one tap from the hunt row: the list, then Chasing / Change', async ({ page }) => {
    await boot(page, [inst({ id: 'a1', boss: 'the_twin_maw', rank: 'E', goal: 4000, mine: 800, theirs: 500 })]);
    await page.locator('#tab-habits').dispatchEvent('click');
    await page.locator('#hunt-row').click({ timeout: 10_000 });
    await expect(page.locator('.hunt-list-sheet')).toBeVisible();
    await expect(page.locator('.hunt-list-sheet .ah-status')).toHaveCount(1);
    await page.locator('.hunt-list-sheet .ah-status').click();
    await expect(page.locator('#ah-overlay')).toBeVisible({ timeout: 8000 });
  });
  test('with no hunt running, the idle row still opens the list, and Auto Hunts', async ({ page }) => {
    await boot(page, []);
    await page.locator('#tab-habits').dispatchEvent('click');
    await expect(page.locator('#hunt-row .hunt-row-idle-text')).toHaveText('No hunt running · Auto Hunts', { timeout: 10_000 });
    await page.locator('#hunt-row').click();
    await expect(page.locator('.hunt-list-sheet .ah-status')).toHaveCount(1);
  });
  test('the hunt screen says it: each hunter counts up to 60%, and a hunter at the cap reads max', async ({ page }) => {
    await boot(page, [inst({ id: 'c3', boss: 'the_twin_maw', rank: 'E', goal: 4000, mine: 4100, theirs: 500 })]);
    await page.evaluate(() => (window as any).__coopOpenDashboard());
    await page.locator('[data-coop-hunt="c3"]').click();
    await expect(page.locator('.chd-battle')).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('.chd-log > .chd-log-line').first()).toHaveText('Each hunter counts up to 60% · 2,400 steps');   // the chat box's first line
    await expect(page.locator('.chd-big b')).toHaveText('2,900');                       // 2,400 of my 4,100 counts, + their 500
    await expect(page.locator('.chd-row .chd-val')).toHaveText(['2,400', '500']);
    await expect(page.locator('.chd-row .chd-share')).toHaveText(['60% · max', '13% of the goal']);
    await page.locator('.chd-emote[data-emote="luck"]').click();                         // a cry redraws the box: the line stays first
    await expect(page.locator('.chd-log > .chd-log-line').nth(1)).toContainText('Good luck');
    await expect(page.locator('.chd-log > .chd-log-line').first()).toHaveText('Each hunter counts up to 60% · 2,400 steps');
  });
  test('a hunt begun before the cap: no cap line, and the shares are of the damage as before', async ({ page }) => {
    const i = inst({ id: 'c4', boss: 'the_twin_maw', rank: 'E', goal: 4000, mine: 3000, theirs: 500 });
    delete (i as any).part_cap; (i as any).combined_steps = 3500;
    await boot(page, [i]);
    await page.evaluate(() => (window as any).__coopOpenDashboard());
    await page.locator('[data-coop-hunt="c4"]').click();
    await expect(page.locator('.chd-battle')).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('.chd-log-rule')).toHaveCount(0);
    await expect(page.locator('.chd-row .chd-share')).toHaveText(['86% of damage', '14% of damage']);
  });
  test('a trio counts each hunter up to 40%: the chat box says so, and a hunter at it reads max', async ({ page }) => {
    const i: any = inst({ id: 't1', boss: 'the_crossroads_hound', rank: 'D', goal: 9000, mine: 161, theirs: 7305 });
    i.party_size = 3; i.party.push({ user_id: 'f2', alias: 'galilea', role: 'ally', steps: 0, joined: true });
    i.part_cap = 3600; i.combined_steps = 161 + 3600;
    await boot(page, [i]);
    expect(await page.evaluate((x) => (window as any).__coopCapRate(x), i)).toBe(0.4);
    await page.evaluate(() => (window as any).__coopOpenDashboard());
    await page.locator('[data-coop-hunt="t1"]').click();
    await expect(page.locator('.chd-battle')).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('.chd-log > .chd-log-line').first()).toHaveText('Each hunter counts up to 40% · 3,600 steps');
    await expect(page.locator('.chd-row .chd-val')).toHaveText(['161', '3,600', '0']);
    await expect(page.locator('.chd-row .chd-share')).toHaveText(['2% of the goal', '40% · max', '0% of the goal']);
  });
  // W1455 — owner 2026-12-04: "Investigate why it shows over the 60% cap". His Threefold Court win read 28,618 / 12,000 with
  // Julius alone at 17,953. The win and loss screens count each hunter up to the cap, as the hunt screen does. Real rows.
  test('W1455: the win screen counts each hunter up to the cap: the Threefold Court reads 16,799 / 12,000, not 28,618', async ({ page }) => {
    await boot(page, []);
    const tc = { id: '2eba21ba', boss_id: 'the_threefold_court', boss_rank: 'C', status: 'completed', result: 'success', goal_steps: 12000, part_cap: 7200, combined_steps: 16799,
      party: [{ user_id: 'u-j', alias: 'Julius', steps: 17953 }, { user_id: 'u-r', alias: 'RenDIESEL', steps: 8266 }, { user_id: 'me', alias: 'richie', steps: 2399 }],
      starts_at: '2026-12-04T08:39:20.016Z', resolved_at: '2026-12-05 06:12:19' };
    const out = await page.evaluate((i) => {
      const w = window as any, ov = document.getElementById('boss-result-overlay')!;
      const coop = w.__hr.coop(i, {});
      w.__hr.show(ov, w.__hr.data({ outcome: 'victory', bossId: 'the_threefold_court', bossName: 'The Threefold Court', rank: 'C', souls: 66, xp: 1, coop }), { onClose() {} });
      ov.classList.remove('hidden');
      const to = (sel: string) => [...ov.querySelectorAll(sel)].map((e) => Number(e.getAttribute('data-to')));
      const widths = [...ov.querySelectorAll('.hr-goal .hr-sg')].map((e) => parseFloat((e as HTMLElement).style.getPropertyValue('--w')));
      return { s: coop.party.map((p: any) => p.s), rows: to('.hr-party .hr-cnt'), line: to('.hr-goal .hr-gl .hr-cnt'), widths };
    }, tc);
    expect(out.s).toEqual([7200, 7200, 2399]);
    expect(out.rows).toEqual([7200, 7200, 2399]);
    expect(out.line).toEqual([16799, 140]);   // 16,799 / 12,000 steps · 140%
    expect(out.widths.map((x) => Math.round(x))).toEqual([43, 43, 14]);   // the bar's parts are the counted parts
  });
  test('W1455: a lost capped hunt says how far the counted steps got; a steps-and-flights hunt caps the flights too', async ({ page }) => {
    await boot(page, []);
    const loss = { id: 'l1', boss_id: 'the_twin_maw', status: 'expired', result: 'defeat', goal_steps: 4000, part_cap: 2400, combined_steps: 2900,
      party: [{ user_id: 'me', alias: 'richie', steps: 3900 }, { user_id: 'u-a', alias: 'anthony', steps: 500 }],
      starts_at: new Date(Date.now() - 20 * H).toISOString(), resolved_at: new Date(Date.now() - H).toISOString() };
    const d = await page.evaluate((i) => (window as any).__hr.coop(i, {}), loss);
    expect(d.party.map((p: any) => p.s)).toEqual([2400, 500]);   // 73% of the goal, not 110%
    const both = await page.evaluate(() => (window as any).__hr.coop({ boss_id: 'the_gaunt_wardens', goal_steps: 20000, goal_flights: 15, part_cap: 12000,
      challenger: { user_id: 'u-a', alias: 'anthony', steps: 15000, flights: 12 }, partner: { user_id: 'me', alias: 'richie', steps: 9000, flights: 7 },
      starts_at: '2026-12-04T14:00:00.000Z', resolved_at: '2026-12-04 20:30:00' }, {}));
    expect(both.party.map((p: any) => [p.s, p.f])).toEqual([[12000, 9], [9000, 7]]);   // flights up to 60% of 15 = 9
    const old = await page.evaluate(() => (window as any).__hr.coop({ boss_id: 'the_twin_maw', goal_steps: 4000,
      party: [{ user_id: 'me', alias: 'richie', steps: 3900 }, { user_id: 'u-a', alias: 'anthony', steps: 500 }] }, {}));
    expect(old.party.map((p: any) => p.s)).toEqual([3900, 500]);   // a hunt the server does not cap reads as it always did
  });
  // 2026-12-06 — owner's screenshot: the Myrmidon King (steps AND sleep) lost on sleep but read "99% of the goal · 47,296 / 42,000 steps ·
  // -5,296 short" with no sleep anywhere. Real rows (c5bf3153): RenDIESEL 30,117 steps + 19h 46m sleep, Richie 17,179 steps + no sleep.
  test('a steps-and-sleep loss shows the sleep bar, names sleep as the miss, and never a negative short', async ({ page }) => {
    await boot(page, []);
    const mk = { id: 'c5bf3153', boss_id: 'the_sleepless_crown', metric: 'steps_sleep', status: 'expired', result: 'defeat', goal_steps: 42000, goal_flights: 2340, goal_sleep_minutes: 2340, part_cap: 25200,
      party: [{ user_id: 'me', alias: 'RenDIESEL', steps: 30117, sleep_minutes: 1186 }, { user_id: 'u-r', alias: 'Richie', steps: 17179, sleep_minutes: 0 }],
      starts_at: '2026-12-02T21:41:45.869Z', resolved_at: '2026-12-06 05:42:54' };
    const out = await page.evaluate((i) => {
      const w = window as any, ov = document.getElementById('boss-result-overlay')!;
      const coop = w.__hr.coop(i, {});
      w.__hr.show(ov, w.__hr.data({ outcome: 'failed', bossId: 'the_sleepless_crown', bossName: 'The Myrmidon King', rank: 'S', coop }), { onClose() {} });
      ov.classList.remove('hidden');
      const tx = (sel: string) => [...ov.querySelectorAll(sel)].map((e) => (e.textContent || '').trim());
      return { sz: coop.party.map((p: any) => [p.s, p.z]), sub: tx('.hr-sub'), pct: Number(ov.querySelector('.hr-pctbig .hr-cnt')!.getAttribute('data-to')), lab: tx('.hr-pctbig .hr-lab'),
        bars: ov.querySelectorAll('.hr-goal').length, short: tx('.hr-short'), gaps: ov.querySelectorAll('.hr-gap').length };
    }, mk);
    expect(out.sz).toEqual([[25200, 1186], [17179, 0]]);   // steps up to 60%; sleep up to 60% of 39h (1,404 min) as the server counts
    expect(out.sub).toEqual(['Sleep came up short']);
    expect(out.pct).toBe(51);                               // 1,186 of 2,340 minutes
    expect(out.lab).toEqual(['of the sleep goal']);
    expect(out.bars).toBe(2);                               // steps and sleep
    expect(out.gaps).toBe(1);                               // only sleep has the gap
    expect(out.short).toEqual(['19h 14m short']);           // the steps goal was met: no "-5,296 short"
  });
  test('the shares count each hunter up to the cap', async ({ page }) => {
    await boot(page, []);
    const s = await page.evaluate((i) => (window as any).__coopMyShare(i), inst({ id: 'c2', boss: 'the_twin_maw', rank: 'E', goal: 4000, mine: 4000, theirs: 500 }));
    expect(s).toBeCloseTo(2400 / 2900, 3);
  });
});

test.describe('the XP, split evenly', () => {
  test('half each in a duo, whoever walked more; nothing done, nothing paid', async ({ page }) => {
    await boot(page, []);
    const x = (o: any) => page.evaluate((i) => (window as any).__coopXpShare(i), inst(o));
    expect(await x({ id: 'x1', boss: 'the_twin_maw', rank: 'E', goal: 4000, mine: 3000, theirs: 1000 })).toBe(0.5);
    expect(await x({ id: 'x2', boss: 'the_twin_maw', rank: 'E', goal: 4000, mine: 400, theirs: 3600 })).toBe(0.5);
    expect(await x({ id: 'x3', boss: 'the_twin_maw', rank: 'E', goal: 4000, mine: 0, theirs: 4000 })).toBe(0);
  });
  // W1515 — owner 2026-12-10: "raid's should always pay 100 xp instead of once per month". The raid is not split: all of it
  // to a hunter who did something, however little; nothing done, nothing paid.
  test('the raid pays its whole to each hunter who helped', async ({ page }) => {
    await boot(page, []);
    const r = (o: any) => page.evaluate((i) => (window as any).__coopRaidXpShare(i), inst(o));
    expect(await r({ id: 'r1', boss: 'the_grinning_god', rank: 'S', goal: 200000, mine: 3000, theirs: 197000 })).toBe(1);
    expect(await r({ id: 'r2', boss: 'the_grinning_god', rank: 'S', goal: 200000, mine: 150000, theirs: 50000 })).toBe(1);
    expect(await r({ id: 'r3', boss: 'the_grinning_god', rank: 'S', goal: 200000, mine: 0, theirs: 200000 })).toBe(0);
  });
});
