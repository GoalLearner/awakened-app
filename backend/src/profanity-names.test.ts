import { describe, it, expect } from 'vitest';
import { isProfane, isReservedAlias } from './profanity';

describe('W1595 — usernames in every language the app speaks', () => {
  it.each(['mierda', 'M13rda', 'Cabron99', 'ElPuto', 'elputo', 'LaPuta', 'laputa', 'puta_madre', 'HijoDePuta', 'hijueputa', 'Pendejo', 'P3ndejo', 'gilipollas', 'culero', 'verga', 'La Verga', 'maricon', 'Mar1c0n', 'joto', 'malparido', 'conchatumadre', 'chingatumadre', 'Chingada', 'culiao', 'HDP', 'chupapollas', 'Sudaca', 'cono', 'p_u_t_a', 'puuuta'])
    ('refuses Spanish %s', (n) => expect(isProfane(n)).toBe(true));
  it.each(['putain', 'Putain2Merde', 'merde', 'M3rde', 'connard', 'Connasse', 'salope', 'encule', 'Encul3', 'FDP', 'NTM', 'nique ta mere', 'NiqueTaMere', 'fils de pute', 'pute', 'LaPute', 'batard', 'bougnoule', 'youpin', 'pede', 'negre', 'gouine', 'tafiole', 'ta gueule', 'trouduc', 'petasse', 'couilles'])
    ('refuses French %s', (n) => expect(isProfane(n)).toBe(true));
  it.each(['Scheisse', 'Sch3isse', 'scheiss boss', 'Arschloch', '4rschloch', 'Arsch', 'Hurensohn', 'Hur3nsohn', 'Hure', 'Fotze', 'Wichser', 'W1chser', 'Wixxer', 'fick dich', 'FickDich', 'Ficker', 'ficken', 'Schlampe', 'Nutte', 'Missgeburt', 'Schwuchtel', 'schwul', 'Kanake', 'Neger', 'Zigeuner', 'Spasti', 'Judensau', 'Juden Raus', 'DerFuehrer', 'Auschwitz', '1488', 'Wolf1488', '14_88', 'Titten', 'Pimmel'])
    ('refuses German %s', (n) => expect(isProfane(n)).toBe(true));
  it.each(['chinko', 'Chinpo', 'manko', 'omanko', 'kusoyaro', 'oppai', '0ppai', 'yariman', 'kintama', 'lolicon', 'kichigai', 'hentai'])
    ('refuses Japanese in Latin letters %s', (n) => expect(isProfane(n)).toBe(true));

  it.each(['ssibal', 'Ssibal', 'sibal', 'shibal', 'sshibalnom', 'gaesaekki', 'Gaeseki', 'byungsin', 'jiral', 'jjangkkae'])
    ('refuses Korean in Latin letters %s', (n) => expect(isProfane(n)).toBe(true));

  it.each(['caralho', 'C4ralho', 'buceta', 'Piroca', 'punheta', 'arrombado', 'cuzao', 'vai se foder', 'VaiSeFuder', 'filho da puta', 'porra', 'viado', 'VTNC', 'pqp', 'fodase', 'estuprador'])
    ('refuses Portuguese %s', (n) => expect(isProfane(n)).toBe(true));

  it.each(['cazzo', 'C4zzo', 'vaffanculo', 'stronzo', 'Str0nza', 'coglione', 'puttana', 'figlio di puttana', 'minchia', 'porco dio', 'PorcoDio', 'dio cane', 'frocio', 'troia', 'merda', 'pompino', 'sborra', 'mignotta', 'terrone'])
    ('refuses Italian %s', (n) => expect(isProfane(n)).toBe(true));

  it.each(['putangina', 'Tangina Mo', 'P0tangina', 'gago', 'G4go', 'ulol', 'tarantado', 'kantot', 'Pokpok', 'pekpek', 'burat', 'kupal', 'pakyu', 'punyeta'])
    ('refuses Filipino %s', (n) => expect(isProfane(n)).toBe(true));

  // names, places and ordinary words of every one of these languages
  it.each([
    // Spanish and Latin American
    'Concha', 'Montenegro', 'Negrete', 'Caputo', 'Caputa', 'Computadora', 'Disputa', 'Reputacion', 'Maputo', 'Vergara', 'Virginia', 'Marica', 'Loca', 'Penelope', 'Pilar', 'Culiacan', 'Jose Luis', 'Santiago', 'Guadalupe', 'Consuelo', 'Chiquita', 'Pollo Loco', 'Apollo', 'Terapeuta', 'Hospicio', 'Falcao', 'Mamani', 'Icono', 'Economia', 'Conor', 'Tetra', 'Hidalgo', 'Lobo Solitario', 'Sebastian', 'Analia', 'Violeta', 'Violant', 'Matador', 'Matias', 'Cabrera',
    // French
    'Dominique', 'Monique', 'Unique', 'Conard', 'Merdeka', 'Depute', 'Dispute', 'Pedro', 'Impede', 'Velocipede', 'Gouin', 'Pissarro', 'Thierry', 'Chatelain', 'Baptiste', 'Loup Garou', 'Batardeau', 'Negresco', 'Coulomb', 'Salomon', 'Bordeaux', 'Therapeute', 'Japon',
    // German
    'Weniger', 'Reiniger', 'Heiniger', 'Steiniger', 'Klang', 'Klangmeister', 'Marsch', 'Warschau', 'Karsch', 'Harsch', 'Huesser', 'Schwarzenegger', 'Tolgay', 'Jewgeni', 'Kuntz', 'Kunterbunt', 'Dickmann', 'Jude', 'Jude Bellingham', 'Fuchs', 'Fischer', 'Wichmann', 'Wichita', 'Schwanzer', 'Schwalbe', 'Schlager', 'Scheer', 'Scheidt', 'Schulze', 'Hurley', 'Nuttall', 'Nutter', 'Hoeneger', 'Traffic', 'Trafficker', 'Fickle', 'Spaetzle', 'Sebastian Vettel', 'Wolf1988', 'Emma88', 'Leo2014', '1948', 'Therapeut',
    // Japanese
    'Nagayama', 'Niigata', 'Onigashima', 'Shinji', 'Shine', 'Sunshine', 'Kintamani', 'Kusanagi', 'Kusakabe', 'Mankoff', 'Chinatsu', 'Sakura', 'Takeshi', 'Gaijin', 'Oniichan', 'Gintama', 'Romanko', 'Donani', 'Haruto', 'Yamamoto', 'Opaline', 'Sopaipilla',
    // Korean
    'Sibala', 'Minjun', 'Seoyeon', 'Jihoon', 'Byungho', 'Byunghun', 'Haneul', 'Jonna', 'Boji', 'Sibling', 'Saebyeok', 'Horangi', 'Gaeul', 'Jirisan',
    // Portuguese
    'Joao', 'Thiago', 'Vinicius', 'Cuca', 'Cuiaba', 'Curitiba', 'Cunha', 'Bostelmann', 'Pinto', 'Paulo', 'Rolando', 'Xavier', 'Vitoria', 'Cacula', 'Cornelio', 'Corneta', 'Porrada', 'Caramba', 'Cacador', 'Mestre', 'Raposa', 'Veado Real', 'Bocejo', 'Estudante',
    // Italian
    'Giovanni', 'Francesca', 'Cazzola', 'Negri', 'Palazzo', 'Ragazzo', 'Pazzo', 'Cacciatore', 'Lupo Solitario', 'Finocchio', 'Figaro', 'Vinculum', 'Merdan', 'Terrore', 'Colosseo', 'Pisello', 'Ferocia', 'Dio Ghignante', 'Porcospino', 'Diomede', 'Stupore', 'Peperoncino', 'Analisi', 'Scopello',
    // Filipino
    'Bayani', 'Dalisay', 'Magsaysay', 'Makisig', 'Tala', 'Ligaya', 'Mayumi', 'Putik', 'Puting Lobo', 'Kanto', 'Dimagiba', 'Bagong Buhay', 'Tanggol', 'Bughaw', 'Titan', 'Agila', 'Kidlat', 'Bagyo', 'Pilipinas', 'Pinoy Hunter', 'Manila', 'Cebu', 'Cagayan', 'Maganda', 'Gagamba',
    // the app
    'Nightwatcher', 'Wrapped', 'Rappel', 'Frappe', 'Attrape', 'Koenigreich', 'Hunter 12', 'Schattenjaeger', 'Cazador', 'Chasseur', 'Aufstieg', 'Steel Wolf', 'Juggernaut', 'Computer', 'Marathon Man', 'Verdun', 'Iconic', 'Second Wind', 'Analyst', 'Assassin'])
    ('lets %s through', (n) => expect(isProfane(n)).toBe(false));
  it('an allowed word does not shield a bad one next to it', () => {
    for (const n of ['NightwatchMierda', 'RappelPutain', 'FrappeNeger', 'Koenigreich Hure', 'wrapped rape', 'frapperape', 'RapeLover', 'thatrapist', 'raaape']) expect(isProfane(n), n).toBe(true);
  });
  it('three more names nobody can take', () => {
    for (const n of ['Eichmann', 'Heydrich', 'Goering']) expect(isReservedAlias(n)).toBe(true);
    expect(isReservedAlias('Eichmannsdorf')).toBe(false);
  });
});
