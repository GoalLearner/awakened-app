/**
 * metrics.test.ts — registry sanity, focused on W274's floor_best.
 */
import { describe, expect, it } from 'vitest';
import { METRICS, METRIC_CAPS, isValidMetric, isWeeklyMetric, WEEKLY_METRICS } from './metrics';

describe('metric registry', () => {
  it('every metric has a cap', () => {
    for (const m of METRICS) expect(typeof METRIC_CAPS[m]).toBe('number');
  });

  it('W274 — floor_best is registered, capped at 105 (W1344 floor 101, W1348 floor 102, W1429 floor 103, W1532 floor 104, W1545 floor 105, past the summit), and NOT weekly', () => {
    expect(isValidMetric('floor_best')).toBe(true);
    expect(METRIC_CAPS.floor_best).toBe(105);   // W1545 - floor 105
    expect(isWeeklyMetric('floor_best')).toBe(false);
    expect(WEEKLY_METRICS.has('floor_best')).toBe(false);
  });

  it('W622 — relics_collected is registered, capped at 200, and NOT weekly', () => {
    // NOT weekly matters doubly here: it keeps the board all-time AND routes
    // submits through the plain-overwrite ELSE branch of the upsert — the
    // count can legitimately DECREASE (selling the last copy of a relic
    // reverts it to undiscovered client-side, W204).
    expect(isValidMetric('relics_collected')).toBe(true);
    expect(METRIC_CAPS.relics_collected).toBe(200);
    expect(isWeeklyMetric('relics_collected')).toBe(false);
    expect(WEEKLY_METRICS.has('relics_collected')).toBe(false);
  });

  it('rejects unknown metrics', () => {
    expect(isValidMetric('floor')).toBe(false);
    expect(isValidMetric(42)).toBe(false);
  });
});
