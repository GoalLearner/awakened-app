/**
 * profanity-de.ts — German for the Community board (owner 2026-12-23: "no bad usernames or bad words get through the filter").
 * Whole words and their compounds only: Marsch and Warschau both hold one. Mild words stay (Mist, verdammt, Idiot, Kacke), and so
 * do words with an everyday meaning (Schwanz, Maul, Muschi, blasen, stirb, behindert).
 */
const WORDS = new RegExp('^(?:' + [
  // obscenities and insults
  '(?:be|an|voll|ver|ab)?sch(?:ei|ai)s{1,2}(?:e|en|er|t|egal|dreck|haus|kerl|typ|laden|spiel|boss|ding|verein|haufen)?', 'schei(?:ss|s)[a-z]*', 'beschiss(?:en|ene[rnsm]?)', 'gschissen',
  'arsch(?:loch|locher|loecher|er|es|geigen?|kriecher|lecker|gesicht|krampe|backen?|fick[a-z]*)?', 'oarsch',
  'hurens(?:ohn|ohne|oehne|ohns)?', 'huren(?:kind|kinder|tochter|bock)?', 'hure', 'huansohn', 'fotzen?', 'votzen?', 'fotz', '(?:hack|dreck|miss|mist)fresse',
  'wi(?:chs|x|xx)(?:er|ers|en|e|t|a|vorlage)', '(?:ge|ver|durch|be|rum|herum|mutter|kinder|ziegen|tier|arsch)?fick(?:en|er|ern|ers|t|te|ten|st|e|dich|euch|frosch|fehler|end|s)?', 'verfickte[rnsm]?', 'gefickte[rnsm]?',
  'schlampen?', 'nutten?', 'nuttensohn', 'miss?geburt(?:en)?', 'mistst(?:u|ue)ck(?:e)?', 'schwanzlutscher', 'schwanzlos', 'hodensack', 'pimmel', 'titten', 'moesen?', 'verpiss(?:t|en)?',
  // sexual
  'pornos?', 'wichsvorlage', 'vergewaltig(?:en|er|t|te|e|ung|ungen)', 'kinderschander', 'kinderschaender', 'analsex', 'gangbang', 'blowjob', 'bumsen',
  // slurs
  'schwuchteln?', 'schwuchtel[a-z]*', 'kampflesben?', 'neger(?:n|s|in|innen|lein|kuss|sau)?', 'kanac?ken?', 'zigeuner(?:n|s|in|pack)?', 'spast(?:i|is|en|iker|isch)?', 'mongos?', 'mongoloid[a-z]*', 'schlitzaugen?', 'kameltreiber', 'kummelturken?', 'kuemmeltuerken?', 'polacken?', 'itaker', 'judensau', 'judenschweine?', 'judenpack', 'saujuden?', 'transen', 'untermensch(?:en)?', 'krupp?el', 'krueppel',
  // hate
  'vergas(?:en|t|te)', 'siegheil', 'heilhitler', 'arbeitmachtfrei',
].join('|') + ')$');
const PHRASES = /\bsieg heil\b|\bheil hitler\b|\b(?:fick|verpiss|piss|erhang|erhaeng|erschiess) (?:dich|euch)\b|\b(?:bring|haeng|hang|stech|schlitz) (?:dich|euch) (?:um|auf|ab)\b|\b(?:toe?te|vergewaltige) (?:dich|euch)\b|\bich (?:bring|mach|stech) dich (?:um|kalt|ab)\b|\b(?:geh|geht) (?:sterben|verrecken|dich aufhaengen|dich aufhangen)\b|\bverrecke?\b|\bleck(?:t)? mich\b|\bleck meine?n? (?:eier|schwanz|arsch)\b|\bhalt'?s? (?:maul|die fresse|deine fresse|die schnauze|dein maul|deine schnauze|das maul|fresse)\b|\bdeine mutter (?:ist (?:eine |ne )?(?:hure|nutte|schlampe)|fickt)\b|\bbist (?:du )?(?:behindert|schwul)\b|\bdu (?:schwuler|schwule|jude|behinderter)\b/;

/** Accents off and ß as ss, so "Scheiße", "Scheisse" and "Miststück", "Miststueck" read alike. */
function foldDe(s: string): string {
  return s.normalize('NFKC').toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}
/**
 * Everyday German that the English list reads as a slur: weniger, einiger, Reiniger, sonniger ("niger") and dicke, dicker, dickes
 * (fat). "Dick" itself only after a German small word: "zu dick", "ist dick".
 */
export function deEveryday(text: string): string {
  return text.normalize('NFC').replace(/(^|[^a-zäöüß])(?:[a-zäöüß]*(?:we|ei|on|in|or|ör|eh))niger(?:e[rnsm]?|n|s|ma(?:ß|ss)en)?(?![a-zäöüß])/gi, '$1viel')
    .replace(/(^|[^a-zäöüß])(?:ver)?dick(?:e[nsmr]?|icht|häuter|haeuter|köpfig|koepfig|flüssig)(?![a-zäöüß])/gi, '$1gross')
    .replace(/(^|[^a-zäöüß])(zu|so|sehr|ist|echt|ganz|richtig|genauso|nicht|zentimeter|cm) dick(?![a-zäöüß])/gi, '$1$2 gross');
}
/** True when one word is a German obscenity or slur. */
export function isProfaneDeWord(token: string): boolean {
  const f = foldDe(token);
  if (!/[a-z]/.test(f)) return false;
  const plain = f.replace(/[^a-z]/g, '');
  const leet = f.replace(/3/g, 'e').replace(/[4@]/g, 'a').replace(/0/g, 'o').replace(/[1!]/g, 'i').replace(/[5$]/g, 's').replace(/7/g, 't').replace(/[^a-z]/g, '');
  for (const w of [plain, leet]) {
    // "fiiicken", "Schlaaampe": a run of three or more is one letter, or two ("Nuttte")
    if (WORDS.test(w) || WORDS.test(w.replace(/(.)\1{2,}/g, '$1')) || WORDS.test(w.replace(/(.)\1{2,}/g, '$1$1'))) return true;
  }
  return false;
}
export function isProfaneDe(text: string): boolean {
  const f = foldDe(text).replace(/[’`´]/g, "'");
  if (PHRASES.test(f.replace(/[^a-z0-9']+/g, ' '))) return true;
  // words joined by a slash, dash or dot are still words
  return text.split(/[\s/.,;:!?()"„“”»«…–—_-]+/).some((w) => !!w && isProfaneDeWord(w));
}
