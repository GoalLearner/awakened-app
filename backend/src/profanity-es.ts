/**
 * profanity-es.ts — W1593. Spanish for the Community board (owner 2026-12-23: "add Spanish bad words as well"). Whole words
 * only: disputa, computadora and reputación all hold one. Mild or friendly words stay (güey, pinche, marica, chingón, huevón,
 * carajo, culo), and so do words with an everyday meaning (perra, zorra, concha, coger, negro, retrasado, cono, ano).
 */
const WORDS = new RegExp('^(?:' + [
  // obscenities and insults
  '(?:re|hijode(?:la)?(?:gran)?|hijue|jue)?put(?:[ao]s?|it[ao]s?|on|ona|azos?|ead[ao]s?|ero|eros)', 'hij(?:ue|o)put[ae]s?', 'hijuep(?:uta)?', 'hdp', 'hdlgp', 'ptm', 'lptm',
  'mierd(?:a|as|er[oa]s?)', 'cabr(?:on|ona|ones|onas|onazo)', 'coñ(?:o|os|azo)', 'jod(?:er|ete|ido|ida|idos|idas|an|anse)', 'pendej(?:[oa]s?|ad[ao]s?|it[oa]s?)', 'gilipollas?', 'capull[oa]s?', 'soplapollas', 'comepollas', 'culer[oa]s?',
  'ching(?:a|ar|ad[ao]s?|an|as|ate|uen|atumadre|uentumadre)', 'verg(?:a|as|azo|udo)', 'mam(?:ad[ao]s?|aguev[oa]s?|ahuev[oa]s?|averga)', 'malparid[oa]s?', 'gonorreas?', 'carechimba', 'cul(?:iao|iaos|iad[oa]s?|ear|iar|iando)', 'qliaos?', 'ctm', 'csm', 'conchatumadre', 'conchetumare', 'conchesumadre', 'comemierdas?',
  // sexual
  'foll(?:ar|arte|arme|ando|ad[ao]s?|ame|emos)', 'cog(?:erte|eme|iendote)', 'porno', 'tetas', 'tetonas?', 'masturb(?:ar|arse|arte|andose|acion)', 'prostitut[ao]s?', 'viol(?:arte|arla|arlas|adora?|adores)',
  // slurs
  'maric(?:on|ones|onazo)', 'jot(?:o|os|it[oa]s?)', 'sudacas?', 'negratas?', 'mongolic[oa]s?', 'subnormal(?:es)?', 'sidos[oa]s?', 'bolleras?',
  // "die", said to a person
  'matate', 'suicidate', 'muerete', 'matense',
].join('|') + ')$');
const PHRASES = /\bconcha\s+(?:de\s+)?(?:tu|su|la)\s+(?:madre|hermana|lora)\b|\b(?:ojala\s+)?(?:te\s+mueras|que\s+te\s+mueras)\b|\bte\s+voy\s+a\s+(?:violar|matar)\b/;

const LEET: Readonly<Record<string, string>> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's' };
/** Accents off, ñ kept: "año" is not "ano", "coño" is not "cono". */
export function foldEs(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/n\u0303/g, 'ñ').replace(/[\u0300-\u036f]/g, '');
}
/** True when one word is a Spanish obscenity or slur. */
export function isProfaneEsWord(token: string): boolean {
  const f = foldEs(token);
  if (!/[a-z]/.test(f)) return false;
  const plain = f.replace(/[^a-zñ]/g, ''), leet = f.replace(/[013457@$]/g, (c) => LEET[c] ?? c).replace(/[^a-zñ]/g, '');
  for (const w of [plain, leet]) {
    // "puuuta": a run of three or more is one letter, or two (folllar)
    if (WORDS.test(w) || WORDS.test(w.replace(/(.)\1{2,}/g, '$1')) || WORDS.test(w.replace(/(.)\1{2,}/g, '$1$1'))) return true;
  }
  return false;
}
export function isProfaneEs(text: string): boolean {
  if (PHRASES.test(foldEs(text).replace(/\s+/g, ' '))) return true;
  // words joined by a slash, dash or dot are still words
  return text.split(/[\s/.,;:!?¡¿()"«»…—-]+/).some((w) => !!w && isProfaneEsWord(w));
}
