// W1354 — who did how much of a raid, shared by the Hall of Fame (coop-auto.ts) and the raid-win post (coop-boss.ts).
// Owner 2026-11-28: "MVP is most contributed by % - flights + steps".
/** Share of the clear: (steps / team steps + flights / team flights) / 2, whole % by largest remainder so the six sum to
 *  100; top share first (that one is the MVP). A measure the six did none of drops out of the average. */
export function clearShares(crew: { id: string; steps: number; flights: number }[]): { id: string; pct: number }[] {
  const S = crew.reduce((n, m) => n + m.steps, 0), F = crew.reduce((n, m) => n + m.flights, 0);
  const parts = (S > 0 ? 1 : 0) + (F > 0 ? 1 : 0);
  const rows = crew.map((m) => {
    const q = parts ? (((S > 0 ? m.steps / S : 0) + (F > 0 ? m.flights / F : 0)) / parts) * 100 : 0;
    return { id: m.id, q, pct: Math.floor(q + 1e-9) };
  }).sort((a, b) => b.q - a.q);
  const left = parts ? 100 - rows.reduce((n, m) => n + m.pct, 0) : 0;
  [...rows].sort((a, b) => (b.q - b.pct) - (a.q - a.pct)).slice(0, Math.max(0, left)).forEach((m) => { m.pct += 1; });
  return rows.map(({ id, pct }) => ({ id, pct }));
}
