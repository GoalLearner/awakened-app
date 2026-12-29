import { describe, it, expect } from 'vitest';
import { isProfanePt } from './profanity-pt';
import { textIsClean } from './handlers/board';

describe('the board reads Portuguese', () => {
  it.each(['que merda', 'MERDAAAA', 'm3rda', 'caralho', 'c4ralho!', 'porra, perdi', 'vai se foder', 'vai tomar no cu', 'toma no cu', 'filho da puta', 'filha de uma puta', 'puta que pariu', 'pqp', 'vtnc', 'VSF', 'cuzão', 'seu arrombado', 'buceta', 'piroca', 'punheta', 'viado', 'boiola', 'foda-se', 'fodeu', 'bosta de chefe', 'estupro', 'chupa meu pau', 'vai se matar', 'se mate', 'vou te matar', 'tomara que você morra'])
    ('refuses %s', (t) => { expect(isProfanePt(t)).toBe(true); expect(textIsClean(t)).toBe(false); });
  it.each(['Consegui 8.000 passos hoje!', 'meu computador travou', 'uma disputa boa', 'boa reputação', 'matei o chefe', 'vou matar o Lobo de Aço', 'vai tomar café e caminhar', 'vou tomar banho', 'que droga, perdi', 'chefe desgraçado de difícil', 'galera, alguém joga co-op?', 'perdi a sequência, que saco', 'esse chefe é louco', 'levei uma porrada', 'o chefe se mata sozinho?', 'cuidado com o Guardião', 'um pau de selfie', 'o veado da floresta', 'faca nas costas', 'subi 10 lances de escada', 'escudo e espada', 'dá para jogar em dupla?', 'Paulo Pinto entrou na guilda', 'a masmorra dos amaldiçoados', 'o servidor caiu', 'Cuiabá e Curitiba', 'recuperar o ritmo'])
    ('allows %s', (t) => { expect(isProfanePt(t)).toBe(false); expect(textIsClean(t)).toBe(true); });
});
