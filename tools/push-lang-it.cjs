// tools/push-lang-it.cjs - puts the Italian column at the end of every row of backend/src/lib/push-lang.ts.
// Kept because another language edits the same long rows: after a merge, take the other side's file and run this again.
//   node tools/push-lang-it.cjs      (does nothing if Italian is already there)
const fs = require('fs'), path = require('path');
const F = path.join(__dirname, '../backend/src/lib/push-lang.ts');
let s = fs.readFileSync(F, 'utf8').replace(/\r\n/g, '\n');
if (/'it'/.test(s)) { console.log('Italian is already there'); process.exit(0); }

const NAMES = {
  'The Twin Maw': 'Le Fauci Gemelle', 'The Unresting March': 'La Marcia Senza Riposo', 'The Coursing Dread': 'Il Terrore in Corsa', 'The Hollow Monarch': 'Il Monarca Vuoto',
  'The Gaunt Wardens': 'I Guardiani Scarni', 'The Sundered Choir': 'Il Coro Spezzato', 'The Cloven Titan': 'Il Titano Spaccato', 'The Yoked Wanderers': 'I Viandanti Aggiogati',
  'The Chained Ascendants': 'Gli Ascesi in Catene', 'The Bound Kings': 'I Re Vincolati', 'The Halved Seraph': 'Il Serafino Dimezzato', 'The Crossroads Hound': 'Il Segugio del Crocevia',
  'The Threefold Court': 'La Triplice Corte', 'The Triune Sentinel': 'La Sentinella Trina', 'The Trinity Colossus': 'Il Colosso Trinità', 'The Sleepless Crown': 'La Corona Insonne',
  'The Grinning God': 'Il Dio Ghignante', 'The Gatewarden': 'Il Custode del Portale',
  'Rally to me': 'A me!', 'Push on': 'Avanti', 'Finish it': 'Finiscilo', 'Update your app': 'Aggiorna l’app', 'Good game': 'Bella partita', 'Good luck': 'Buona fortuna',
  'The raid': 'Il raid', 'the raid boss': 'il boss del raid', 'the boss': 'il boss', 'the hunt': 'la caccia', 'a co-op hunt': 'caccia co-op', 'Your co-op hunt': 'La tua caccia co-op',
  'Co-op Gates': 'Portali Co-op', 'A hunter': 'Un cacciatore', 'Your rookie': 'La tua recluta', 'your ally': 'il tuo alleato', 'your friend': 'il tuo amico', 'your partner': 'il tuo compagno',
  steps: 'passi', flights: 'rampe',
};
const ROWS = {
  'Co-op Summons': 'Chiamata co-op',
  '{who} summoned you to a co-op hunt.': '{who} ti ha chiamato a una caccia co-op.',
  'The Party Waits': 'Il gruppo aspetta',
  '{n}/{m} have answered {boss} — your seat is still open.': '{boss}: hanno risposto in {n}/{m} — il tuo posto è ancora libero.',
  'The Summons Still Stands': 'La chiamata è ancora valida',
  '{who} summoned you to {boss} a day ago — your seat is still open.': '{boss}: {who} ti ha chiamato un giorno fa — il tuo posto è ancora libero.',
  'The Hunt Nears Its End': 'La caccia sta per finire',
  '{boss} is at {n}% with under 30 minutes left — open the hunt and drive your {unit} home.': '{boss}: {n}% completato e mancano meno di 30 minuti — apri la caccia e registra i progressi ({unit}).',
  'The Hunt Begins': 'La caccia comincia',
  '{who} answered the summons — the hunt is on.': '{who} ha risposto alla chiamata — la caccia è iniziata.',
  'Ally Answered': 'Un alleato ha risposto',
  '{who} answered your summons — waiting on one more ally.': '{who} ha risposto alla tua chiamata — manca ancora un alleato.',
  '{who} answered your summons — waiting on {n} more allies.': '{who} ha risposto alla tua chiamata — mancano ancora {n} alleati.',
  'Party Found': 'Gruppo trovato',
  'Your raid party is assembled — the hunt is on.': 'Il tuo gruppo raid è al completo — la caccia è iniziata.',
  'You joined a forming raid party.': 'Sei entrato in un gruppo raid in formazione.',
  'The Raid Begins': 'Il raid comincia',
  'Your party is assembled — the hunt is on.': 'Il tuo gruppo è al completo — la caccia è iniziata.',
  'Parties United': 'Gruppi uniti',
  'Your party joined forces with another — the raid fills.': 'Il tuo gruppo si è unito a un altro — il raid si riempie.',
  'A Hunter Answers': 'Un cacciatore risponde',
  'The raid finder filled a seat in your party.': 'La ricerca raid ha riempito un posto nel tuo gruppo.',
  'Raid Party Found': 'Gruppo raid trovato',
  '{boss}: you and {n} hunters have {h} hours for {goal} together.': '{boss}: tu e {n} cacciatori avete {h} ore per fare {goal} insieme.',
  '{boss}: a raid under way needs you. {h} hours left for {goal}, and your steps since it began count.': '{boss}: un raid in corso ha bisogno di te. Restano {h} ore per {goal}, e contano i tuoi passi dall’inizio.',
  'New Raid Team': 'Nuova squadra raid',
  '{boss}: you joined a team that needed walkers. {h} hours left for {goal}, and your steps came with you.': '{boss}: sei in una squadra che cercava chi cammina. Restano {h} ore per {goal}, e i tuoi passi sono venuti con te.',
  'Raid Team Change': 'Cambio di squadra raid',
  "{boss}: your team was too short to finish, so it was broken up. You're free for the next team that needs a walker, or the next raid that forms.": '{boss}: la tua squadra era troppo piccola per finire, quindi è stata sciolta. Sei libero per la prossima squadra che cerca qualcuno o per il prossimo raid.',
  '{boss}: you joined a team waiting for hunters. Its clock starts again once there are four of you walking, with {h} hours for {goal}.': '{boss}: sei in una squadra che aspetta cacciatori. Il tempo riparte quando sarete in quattro a camminare, con {h} ore per {goal}.',
  '{boss}: your team has {n} hunters now, so the clock is running again. {h} hours left for {goal}.': '{boss}: la tua squadra ora ha {n} cacciatori, quindi il tempo è ripartito. Restano {h} ore per {goal}.',
  'Raid Complete': 'Raid completato',
  'Your raid party brought down {boss}.': 'Vittoria del tuo gruppo raid: {boss}.',
  'Hunt Complete': 'Caccia completata',
  'You and {others} brought down your {rank}-rank quarry.': 'Tu e {others} avete sconfitto la vostra preda di rango {rank}.',
  'You and {others} brought down {boss}.': 'Tu e {others} avete vinto la caccia: {boss}.',
  'The Hunt Ends': 'La caccia finisce',
  'The {rank}-rank quarry slipped away this time. Your pact held — the flame still burns. Rally and strike again.': 'Stavolta la preda di rango {rank} è fuggita. Il vostro patto ha retto — la fiamma arde ancora. Radunatevi e colpite di nuovo.',
  'Battle Cry': 'Grido di battaglia',
  '{who}: 「{cry}」': '{who}: «{cry}»',
  'Co-op Gates': 'Portali Co-op',
  '{who} invites you to Gate {n} · {boss}': '{who} ti invita al Portale {n} · {boss}',
  'Guild Request Accepted': 'Richiesta di gilda accettata',
  "{who} accepted your request — you're now in the same guild.": '{who} ha accettato la tua richiesta — ora siete nella stessa gilda.',
  'Guild Request': 'Richiesta di gilda',
  '{who} wants to join your guild.': '{who} vuole entrare nella tua gilda.',
  'Your call was answered': 'Hanno risposto alla tua chiamata',
  '{who} entered through your Gate. +{n} souls await — and their guild request.': '{who} è entrato dal tuo Portale. Ti aspettano +{n} anime — e una richiesta di gilda.',
  'An oath was sworn over you': 'Hanno giurato su di te',
  '{who} believes your first kill comes within 14 days. Prove them right.': '{who} crede che la tua prima uccisione arriverà entro 14 giorni. Dimostra che è vero.',
  'The oath is fulfilled': 'Il giuramento è compiuto',
  '{who} took their first kill. The Oathkeeper reward waits in Awakened.': '{who} ha ottenuto la prima uccisione. La ricompensa del giuramento ti aspetta in Awakened.',
  'You were avenged': 'Sei stato vendicato',
  '{who} brought down Floor {n} in your name.': '{who} ha superato il Piano {n} in tuo nome.',
  'The Worldgate': 'Il Portale del Mondo',
  '{who} sounds the horn: the Worldgate is DOWN this week. Come collect your share.': '{who} suona il corno: il Portale del Mondo è CADUTO questa settimana. Vieni a prendere la tua parte.',
  '{who} rallies you: the Worldgate is {n}% down. Every step, flight and hour of sleep is a strike.': '{who} ti chiama: il Portale del Mondo ha già perso il {n}%. Ogni passo, rampa e ora di sonno è un colpo.',
  '{who} rallies you: the Worldgate is {n}% down. Every verified step you walk is a strike.': '{who} ti chiama: il Portale del Mondo ha già perso il {n}%. Ogni passo verificato è un colpo.',
  'The Pact Flame gutters': 'La Fiamma del Patto vacilla',
  '{n} days strong with {who} — the flame dies at midnight unless you enter a hunt together tonight.': '{n} giorni con {who} — la fiamma si spegne a mezzanotte se stasera non entrate insieme in una caccia.',
  'System Update': 'Aggiornamento del Sistema',
  'A new version has awakened — the App Store won’t update on its own.': 'Una nuova versione si è risvegliata — l’App Store non la aggiorna da solo.',
  'The Gate remembers': 'Il Portale ricorda',
  'Your hunts are waiting, {who}. One win tonight rekindles the climb.': 'Le tue cacce ti aspettano, {who}. Una vittoria stasera riaccende la scalata.',
  '{who}. The System logged your absence and nothing else. One verified day closes it.': '{who}. Il Sistema ha registrato la tua assenza e nient’altro. Un giorno verificato la chiude.',
  'Rank {rank} does not decay': 'Il rango {rank} non si perde',
  'The tower kept your floor, {who}. It will not keep it forever.': 'La torre ha tenuto il tuo piano, {who}. Non lo terrà per sempre.',
  'A gate opened without you': 'Un portale si è aperto senza di te',
  'A hidden gate has opened inside your first dungeon. Three commandments wait — the first is 4,000 steps.': 'Un portale nascosto si è aperto nel tuo primo dungeon. Ti aspettano tre comandamenti — il primo: 4.000 passi.',
  'The {ord} Awakened': '{ord}',
  '{who} cleared floor 100 of the Ascent. No hunter had ever done it.': '{who} ha superato il piano 100 dell’Ascesa. Nessun cacciatore ci era mai riuscito.',
  '{who} cleared floor 100 of the Ascent. Only {n} hunters ever have.': '{who} ha superato il piano 100 dell’Ascesa. Ci sono riusciti solo {n} cacciatori.',
};
const q = (t) => "'" + t.replace(/'/g, "\\'") + "'";
const lost = [];
const at = s.indexOf('export const PUSH_ROWS'), end = s.indexOf('const ORDINAL');
let names = s.slice(0, at), rows = s.slice(at, end), rest = s.slice(end);
names = names.replace(/^  (?:'((?:\\'|[^'])+)'|(\w+)): \[(.*)\],$/gm, (l, a, b, body) => { const k = a || b, v = NAMES[k.replace(/\\'/g, "'")]; if (!v) { lost.push(k); return l; } return l.replace(/\],$/, () => ', ' + q(v) + '],'); });
rows = rows.replace(/^    \[(.*)\],$/gm, (l) => { const en = eval(l.trim().slice(0, -1))[0], v = ROWS[en]; if (!v) { lost.push(en); return l; } return l.replace(/\],$/, () => ', ' + q(v) + '],'); });
const must = (t, re, by) => { if (!re.test(t)) { lost.push('pattern ' + re); return t; } return t.replace(re, by); };
// the type, the column, the length of a row
const n = (/type Said = readonly \[([^\]]*)\]/.exec(names) || ['', ''])[1].split(',').length;
names = must(names, /(export type PushLang = [^;]*);/, "$1 | 'it';");
names = must(names, /(const COL[^{]*\{[^}]*?) \}/, `$1, it: ${n} }`);
names = must(names, /(type Said = readonly \[[^\]]*)\]/, '$1, string]');
names = must(names, /(type Row = readonly \[[^\]]*)\]/, '$1, string]');
names = must(names, /(\/\*\* English, then [^.]*)\./, '$1 / it.');
// ordinals and the small words between moving parts
const ORD = ['Il Primo Risvegliato', 'Il Secondo Risvegliato', 'Il Terzo Risvegliato'];
let i = 0;
const cut = rest.indexOf('];');
rest = rest.slice(0, cut).replace(/^  \[(.*)\],$/gm, (l) => l.replace(/\],$/, () => ', ' + q(ORD[i++]) + '],')) + rest.slice(cut);
rest = must(rest, /lang === 'pt'(?: \|\| lang === '\w+')* \? s\.replace\(\/,\/g, '\.'\)/, (m) => m.replace(' ?', " || lang === 'it' ?"));
rest = must(rest, /(join\(\[' y '[^\]]*)\]/, "$1, ' e ']");
rest = must(rest, /(\[' pasos'[^\]]*)\]/, "$1, ' passi']");
rest = must(rest, /(\+ \[' y '[^\]]*)\]\[c\]! \+ num/, "$1, ' e '][c]! + num");
rest = must(rest, /(\[' tramos'[^\]]*)\]/, "$1, ' rampe']");
rest = must(rest, /(`El Despertado n\.º[\s\S]*?)\]\[c\]!/, '$1, `Il ${n}º Risvegliato`][c]!');
if (lost.length) { console.log('NOT SAVED, no Italian for:', lost); process.exit(1); }
fs.writeFileSync(F, names + rows + rest);
console.log('Italian added, column', n);
