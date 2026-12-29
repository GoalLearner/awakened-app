/**
 * profanity-fr.ts — W1594. French for the Community board. Whole words only: "dispute", "député", "réputation" and
 * "concours" all hold one. Words with an
 * everyday meaning stay (chatte, queue, chienne, baiser, "bite", which is English too), and so do mild ones (zut, crétin).
 */
import { foldEs } from './profanity-es';

const WORDS = new RegExp('^(?:' + [
  'put(?:e|es|ain|ains|asse|asses)', 'ptn', 'ptain', 'fils?dep(?:ute)?', 'fdp', 'ntm', 'tg', 'merd(?:e|es|ique|eux|euse|ier)', 'emmerd(?:e|er|es|eur|eurs|ant)', 'connard(?:s|e|es)?', 'conard(?:s|e|es)?', 'connass(?:e|es)', 'conass(?:e|es)', 'conneries?',
  'salop(?:e|es|ard|ards|erie|eries)', 'encul(?:e|es|er|ee|ees|ade|eur|eurs)', 'nique(?:r|s|z|ta|tamere)?', 'niqu(?:ee|es|ez)', 'bata?rds?', 'couill(?:e|es|on|ons)', 'branl(?:er|eur|eurs|euse|ette)', 'bordel', 'trouduc(?:ul)?', 'enfoir(?:e|es|ee|ees)', 'petasses?', 'pouffiasses?', 'poufiasses?', 'chiantes?', 'ducon',
  // sexual
  'porno', 'baise(?:z|e|ur|urs|r?moi)', 'suceuses?', 'bites', 'nichons?', 'partouzes?', 'sodomi(?:e|ser)', 'violeurs?', 'masturb(?:er|ation)',
  // slurs
  'negres?', 'negresses?', 'bougnoul(?:e|es)?', 'bicots?', 'youpins?', 'chinetoques?', 'niakoues?', 'pedes?', 'pedales?', 'tarlouzes?', 'tafioles?', 'gouines?', 'mongol(?:ien|iens|ienne)', 'gogols?', 'travelos?', 'romanos',
].join('|') + ')$');
const PHRASES = /\b(?:va|allez) (?:te faire (?:foutre|voir|mettre|enculer)|mourir|crever)\b|\b(?:tue|suicide|pends)[ -]toi\b|\bje vais te (?:tuer|violer|buter)\b|\bferme ta gueule\b|\bta gueule\b|\btrou du cul\b|\b(?:sale|gros|quel) con(?:ne)?\b|\bfils de (?:pute|chienne)\b|\bnique ta\b/;

/** French "retard" is "late"; the English list reads it as a slur. Only after a French small word, or in the verb. */
export function frLate(text: string): string {
  return text.replace(/\b(en|du|de|le|un|ton|mon|son|ce|sans|leur|notre|votre|au|aucun|quel|beaucoup de|gros|petit) retards?\b/gi, '$1 late').replace(/\bretard(?:e|es|er|ent|ez|ons|ait|ataires?)\b/gi, 'late');
}
/** Portuguese "pede" (asks for: "o chefe pede 2.000 passos") is not "pédé": without its accents it counts only where French would say it of someone. */
const PEDE = /(^|[^\p{L}])pedes?(?!\p{L})/giu, PEDE_FR = /(?:\b(?:sales?|gros|petits?|un|les|des|quel|bande de|esp[eè]ce de|tu es|t.?es)\s+|^\s*)$/i;
export function isProfaneFr(text: string): boolean {
  text = text.replace(PEDE, (m: string, p: string, i: number, all: string) => (PEDE_FR.test(all.slice(0, i + p.length)) ? m : p + '_'));
  const f = foldEs(text).replace(/œ/g, 'oe').replace(/[’`]/g, "'").replace(/\s+/g, ' ');
  if (PHRASES.test(f)) return true;
  return f.split(/[^a-zñ0-9@$]+/).some((w) => {
    const l = w.replace(/3/g, 'e').replace(/[4@]/g, 'a').replace(/0/g, 'o').replace(/1/g, 'i').replace(/[5$]/g, 's');
    return WORDS.test(w) || WORDS.test(l) || WORDS.test(l.replace(/(.)\1{2,}/g, '$1'));
  });
}
