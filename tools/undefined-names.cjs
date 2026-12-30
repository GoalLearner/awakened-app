// Finds names the app uses but nobody defines (W1694: a call to a removed function broke every strike on the Hunts tab).
// node tools/undefined-names.cjs   exits 1 when there is a new one. Needs backend's node_modules (typescript).
const path = require('path');
const root = path.join(__dirname, '..');
let ts;
try { ts = require(path.join(root, 'backend/node_modules/typescript')); }
catch (_) { console.log('undefined names: skipped, typescript is not installed here'); process.exit(0); }
// Set by another script or the phone, or only ever read behind a typeof / window check.
const KNOWN = new Set(['Auth', 'Capacitor', 'AwakenedEconomy', 'AwakenedDrops', 'RewardRive', 'BATTLE_FEEL', '_bcLB', 'Haptics', '_workoutDurationMinutes', '_arAlchGuard',
  'FighterRive', 'BattleFeel', '_viewerAliasLower', 'MegaForge', 'updateStatusPills', 'getBoss', 'showTab', 'composeDigestTitle', 'showToast', 'Drops', 'getCurrentDayName',
  'AWLang', 'SimulatedLeaderboard']);
const bad = [];
for (const name of ['app.js', 'auth.js', 'lib/economy.js']) {
  const file = path.join(root, name).replace(/\\/g, '/');
  const p = ts.createProgram([file], { allowJs: true, checkJs: true, noEmit: true, target: 99, lib: ['lib.esnext.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'], types: [], noResolve: true, skipLibCheck: true });
  const sf = p.getSourceFile(file);
  for (const d of p.getSemanticDiagnostics(sf)) {
    if (d.code !== 2304 && d.code !== 2552) continue;
    const n = sf.text.substr(d.start, d.length);
    if (!KNOWN.has(n)) bad.push(name + ':' + (sf.getLineAndCharacterOfPosition(d.start).line + 1) + '  ' + n);
  }
}
console.log(bad.length ? 'Not defined anywhere:\n' + bad.join('\n') : 'undefined names: none');
process.exit(bad.length ? 1 : 0);
