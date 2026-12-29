import { describe, it, expect } from 'vitest';
import { textIsClean } from './handlers/board';

describe('W1594 — the board reads French', () => {
  it.each(['putain', 'PUTAIN de boss', 'merde', 'connard', 'connasse', 'salope', 'enculé', 'fils de pute', 'nique ta mère', 'niquer', 'FDP', 'ntm', 'va te faire foutre', 'ta gueule', 'tue-toi', 'suicide toi', 'va mourir', 'pédé', 'sale pede', 'espece de pede', 'pede', 'sale con', 'n3gre', 'bougnoule', 'putaaain', 'you retard', 'retarded', 'violeur'])
    ('refuses %s', (t) => expect(textIsClean(t)).toBe(false));
  it.each(['je suis en retard', 'Tu as du retard', 'il retarde la chasse', 'une dispute', 'le député', 'ma réputation', 'un concours', 'conquis', 'le boss est mort', 'j’ai tué le Loup d’acier', 'je vais tuer le boss', 'ma chatte dort', 'la queue du dragon', 'une amende de 3 €', 'la Mongolie', 'zut alors', 'quel content', 'je vais mourir contre ce boss', 'le bâton', 'dix étages en négociation', 'bite de shark est anglais'])
    ('allows %s', (t) => expect(textIsClean(t)).toBe(true));
});
