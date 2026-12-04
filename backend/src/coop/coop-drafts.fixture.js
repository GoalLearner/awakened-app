// Test gates for the engine's twist toolbox (armor, doom, summons, adapt, tether, enrage, twins, storm, three forms).
// Only Gate 1 exists in the game (owner 2026-12-03: "there is no other gates besides gate 1"); later gates are designed
// one at a time. These drafts are not gates: coop-core.test.ts runs each twist on one, through
// coopStart(n, hunters, seed, { draft }). They are numbered 2-10 only so the tests keep their old numbers.
// Same shape as FLOOR_DEFS in coop-core.js (a draft scales to the pair: tough / fero, no fixed line).
const ARMOR = { mult: 0.3, rounds: 3 };
const HALF = [0.5];
export const DRAFTS = {
  2: { floor: 2, toll: 200, souls: 500, name: 'Armor', recPower: 34, tough: 3.7, fero: 1.329, boss: true, formAt: HALF,
    foes: [{ name: 'Armor' }],
    forms: [
      { form: 1, name: 'Form 1', fero: 1.0, mech: { armor: ARMOR }, cycle: ['oathstrike', 'slash', 'crush', 'slash'] },
      { form: 2, name: 'Form 2', fero: 1.0, mech: { armor: ARMOR, enrage: { step: 0.05, cut: 3 } }, cycle: ['crush', 'oathstrike', 'slash'] },
    ] },
  3: { floor: 3, toll: 300, souls: 750, name: 'Doom', recPower: 38, tough: 3.0, fero: 2.24, boss: true, formAt: HALF,
    foes: [{ name: 'Doom' }],
    forms: [
      { form: 1, name: 'Form 1', fero: 1.0, mech: { doom: { every: 4, delay: 2, frac: 0.55 } }, cycle: ['cleave', 'slash', 'oathstrike', 'willbreak'] },
      { form: 2, name: 'Form 2', fero: 1.0, mech: { doom: { every: 3, delay: 2, frac: 0.65 } }, cycle: ['oathstrike', 'cleave', 'willbreak'] },
    ] },
  4: { floor: 4, toll: 400, souls: 1000, name: 'Summons', recPower: 42, tough: 2.4, fero: 2.067, boss: true, formAt: HALF,
    foes: [{ name: 'Summons' }],
    forms: [
      { form: 1, name: 'Form 1', fero: 1.0, mech: { summon: { every: 3, heal: 0.06, cap: 2, tough: 0.2 } }, cycle: ['ember', 'cleave', 'slash', 'oathstrike'] },
      { form: 2, name: 'Form 2', fero: 1.0, mech: { summon: { every: 3, heal: 0.06, cap: 2, tough: 0.15 } }, cycle: ['cleave', 'ember', 'oathstrike'] },
    ] },
  5: { floor: 5, toll: 500, souls: 1250, name: 'Adapt', recPower: 46, tough: 3.6, fero: 1.975, boss: true, formAt: HALF,
    foes: [{ name: 'Adapt' }],
    forms: [
      { form: 1, name: 'Form 1', fero: 1.0, mech: { adapt: { back: 0.4 } }, cycle: ['oathstrike', 'slash', 'cleave', 'sunder'] },
      { form: 2, name: 'Form 2', fero: 1.0, mech: { adapt: { back: 0.8 }, doom: { every: 4, delay: 2, frac: 0.5 } }, cycle: ['cleave', 'oathstrike', 'sunder'] },
    ] },
  6: { floor: 6, toll: 600, souls: 1500, name: 'Tether', recPower: 50, tough: 3.6, fero: 2.404, boss: true, formAt: HALF,
    foes: [{ name: 'Tether' }],
    forms: [
      { form: 1, name: 'Form 1', fero: 1.0, mech: { tether: { share: 0.5 } }, cycle: ['cleave', 'oathstrike', 'quake', 'crush'] },
      { form: 2, name: 'Form 2', fero: 1.0, mech: { tether: { share: 0.5 }, storm: { every: 3, power: 0.6, guard: 0.5 } }, cycle: ['crush', 'oathstrike', 'cleave'] },
    ] },
  7: { floor: 7, toll: 700, souls: 1750, name: 'Enrage', recPower: 54, tough: 3.3, fero: 1.343, boss: true, formAt: HALF,
    foes: [{ name: 'Enrage' }],
    forms: [
      { form: 1, name: 'Form 1', fero: 1.0, mech: { enrage: { step: 0.08, cut: 4 } }, cycle: ['oathstrike', 'slash', 'cleave', 'crush'] },
      { form: 2, name: 'Form 2', fero: 1.0, mech: { enrage: { step: 0.12, cut: 4 } }, cycle: ['cleave', 'oathstrike', 'crush'] },
    ] },
  8: { floor: 8, toll: 800, souls: 2000, name: 'Two foes', recPower: 58, tough: 4.0, fero: 1.617, boss: true, mech: { twin: { enrage: 1.35 } },
    foes: [{ name: 'Blade A', cycle: ['cleave', 'slash', 'oathstrike'], tough: 0.8, fero: 0.6 },
           { name: 'Blade B', cycle: ['thousand', 'immolate', 'flurry'], tough: 0.45, fero: 0.9 }] },
  9: { floor: 9, toll: 900, souls: 2250, name: 'Storm', recPower: 62, tough: 3.8, fero: 1.884, boss: true, formAt: HALF,
    foes: [{ name: 'Storm' }],
    forms: [
      { form: 1, name: 'Form 1', fero: 1.0, mech: { storm: { every: 3, power: 0.5, guard: 0.5 } }, cycle: ['cataclysm', 'shatterhex', 'forcewave'] },
      { form: 2, name: 'Form 2', fero: 1.0, mech: { storm: { every: 2, power: 0.6, guard: 0.5 }, doom: { every: 4, delay: 2, frac: 0.5 } }, cycle: ['cataclysm', 'forcewave', 'shatterhex'] },
    ] },
  10: { floor: 10, toll: 1000, souls: 2500, name: 'Three forms', recPower: 66, tough: 2.7, fero: 1.975, boss: true, formAt: [0.66, 0.33],
    foes: [{ name: 'Three forms' }],
    forms: [
      { form: 1, name: 'Form 1', fero: 1.0, mech: { armor: ARMOR }, cycle: ['oathstrike', 'slash', 'temper', 'cleave'] },
      { form: 2, name: 'Form 2', fero: 1.0, mech: { armor: ARMOR, summon: { every: 4, heal: 0.05, cap: 2, tough: 0.38 }, doom: { every: 5, delay: 2, frac: 0.5 } },
        cycle: ['cleave', 'oathstrike', 'willbreak'] },
      { form: 3, name: 'Form 3', fero: 1.0, mech: { armor: ARMOR, summon: { every: 5, heal: 0.05, cap: 2, tough: 0.38 }, doom: { every: 6, delay: 2, frac: 0.5 },
        enrage: { step: 0.06, cut: 2 }, storm: { every: 4, power: 1.0, guard: 0.5 } }, cycle: ['oathstrike', 'cleave', 'crush'] },
    ] },
};
