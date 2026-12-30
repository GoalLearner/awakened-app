/**
 * profanity-names.ts — usernames in the app's other languages (owner 2026-12-23: "make sure that no bad usernames or bad words get
 * through the filter"). Read by isProfane() in profanity.ts together with its English lists, so digits, repeats and separators
 * are undone the same way. A name allows only A-Z, 0-9, space, _ and -, so these are the plain spellings: "encule", "cono",
 * "scheisse", and Japanese as it is typed in Latin letters.
 *   NAMES_LONG   refused anywhere in the name. Nothing here sits inside an ordinary word or a real name (or NAMES_BENIGN has it).
 *   NAMES_SHORT  refused as a whole piece of the name: "puta", never "Caputa" or "Computadora".
 */
export const NAMES_LONG: ReadonlyArray<string> = [
  // Spanish
  'mierda', 'cabron', 'pendej', 'gilipoll', 'chingad', 'chingat', 'chingar', 'hijodeput', 'hijadeput', 'hijueput', 'hijoput', 'joputa', 'putamadre', 'putita', 'putito', 'deputa', 'culiao', 'culiado', 'culiad', 'qliao', 'malparid',
  'gonorrea', 'carechimba', 'conchatumadre', 'conchetumare', 'conchasumadre', 'conchatumare', 'mamaguev', 'mamahuev', 'mamaverga', 'chupaverga', 'chupapolla', 'chupapija', 'chupamela', 'vergudo', 'maricon', 'sudaca', 'negrata',
  'soplapoll', 'comepoll', 'follador', 'follarte', 'follart', 'prostitut', 'violador', 'masturb', 'tetona', 'suicidate',
  // French
  'putain', 'connard', 'connasse', 'merde', 'salope', 'salopard', 'encule', 'niquetam', 'niktam', 'niketam', 'niquelapol', 'niquetar', 'filsdeput', 'fildeput', 'filsdep', 'grossepute', 'salepute', 'tagueule', 'tagueul', 'fermetagueul', 'vatefairefoutre', 'vatfairefoutre',
  'bougnoul', 'chinetoque', 'niakou', 'tarlouz', 'tafiole', 'pouffiasse', 'petasse', 'trouduc', 'trouducul', 'enfoire', 'couille', 'branleur', 'branlette', 'partouze', 'sodomi', 'negresse', 'negrillon', 'violeur', 'suceuse', 'baisemoi', 'sucemabite', 'grossebite',
  // German
  'scheiss', 'scheise', 'schaiss', 'arschloch', 'arschfick', 'arschgeig', 'leckmich', 'hurensohn', 'hurensoehn', 'hurenkind', 'fotze', 'votze', 'wichser', 'wichsen', 'wixxer', 'wixxen', 'fickdich', 'ficktdich', 'fickeuch', 'gefickt', 'verfickt', 'mutterfick', 'kinderfick', 'ziegenfick', 'tierfick', 'fickfrosch',
  'schlampe', 'missgeburt', 'miststueck', 'miststuck', 'schwanzlutsch', 'schwuchtel', 'schwul', 'zigeuner', 'untermensch', 'judensau', 'judenschwein', 'juden', 'vergasen', 'vergast', 'vergewaltig', 'titten', 'pimmel', 'hodensack', 'kinderschaender', 'schlitzauge', 'kameltreiber', 'mongoloid', 'verpissdich',
  'derfuehrer', 'derfuhrer', 'meinfuehrer', 'meinfuhrer', 'arbeitmachtfrei', 'blutundehre', 'auschwitz', 'holocaust', 'endloesung', 'homosex',
  // Japanese in Latin letters
  'chinpo', 'chimpo', 'ochinchin', 'yariman', 'yarichin', 'paizuri', 'oppai', 'kintama', 'kusogaki', 'kusoyaro', 'kichigai', 'shinajin', 'burakumin', 'sekkusu', 'sekusu', 'lolicon', 'lolikon', 'rorikon', 'shotacon', 'shotakon', 'ferachio', 'reipu', 'shinekasu',
  // Portuguese
  'caralho', 'karalho', 'buceta', 'boceta', 'piroca', 'punheta', 'arrombad', 'cuzao', 'cuzinho', 'vaisefud', 'vaisefod', 'tomanocu', 'tomarnocu', 'filhadaput', 'filhodaput', 'filhodeput', 'putaquepariu', 'xoxota', 'xereca', 'viadinho', 'viadao', 'boiola', 'baitola', 'estuprador', 'estupro', 'pedofil', 'siririca', 'boqueteira', 'fodase', 'vagabunda',
  // Italian
  'cazzo', 'vaffancul', 'fanculo', 'stronz', 'coglion', 'puttana', 'puttane', 'puttanier', 'minchia', 'porcodio', 'porcoddio', 'diocane', 'dioporco', 'porcamadonna', 'pompino', 'pompinar', 'bocchinar', 'frocio', 'ricchione', 'recchione', 'sborra', 'mignotta', 'baldracca', 'sgualdrin', 'culattone', 'stuprator', 'figliodiputt', 'figliaditroia', 'figlioditroia', 'pezzodimerd', 'facciadimerd', 'testadicazz', 'succhiacazz', 'suicidati',
  // Filipino
  'putangina', 'potangina', 'tangina', 'tanginamo', 'tarantado', 'kantot', 'kantutan', 'pokpok', 'hindot', 'pekpek', 'punyeta', 'jakol', 'pukinginamo',
  // Korean in Latin letters
  'ssibal', 'sshibal', 'sibalnom', 'shibalnom', 'sibalnyeon', 'shibalnyeon', 'sibalnyon', 'shibalnyon', 'sibalsaekki', 'shibalsaekki', 'gaesaekki', 'gaesaeki', 'gaeseki', 'gaesekki', 'gaesaki', 'jotgat', 'jjokbari', 'jjangkkae', 'kkamdungi', 'changnyeo', 'ssangnyeon', 'neugeumma', 'nigeumma', 'nimireol',
];
export const NAMES_SHORT: ReadonlyArray<string> = [
  'puta', 'putas', 'puto', 'putos', 'puton', 'putona', 'putero', 'verga', 'vergas', 'culo', 'culos', 'culero', 'culera', 'culeros', 'polla', 'pollas', 'cono', 'conos', 'conazo', 'tetas', 'pene', 'penes', 'joto', 'jotos', 'jotito', 'pija', 'pijas', 'follar', 'follame', 'mamada', 'mamadas', 'violar', 'matate', 'muerete', 'bollera', 'sidoso', 'subnormal', 'judio', 'judios', 'hdp', 'ctm', 'hdlgp', 'lptm',
  'pute', 'putes', 'fdp', 'ntm', 'niquer', 'batard', 'batards', 'salop', 'pede', 'pedes', 'negre', 'negres', 'bicot', 'bicots', 'youpin', 'youpins', 'gouine', 'gouines', 'nichon', 'nichons', 'bamboula', 'juif', 'juifs', 'juive', 'feuj', 'violer',
  'arsch', 'hure', 'huren', 'huso', 'fotz', 'wichs', 'wichse', 'wixer', 'fick', 'fickt', 'ficken', 'ficker', 'ficke', 'nutte', 'nutten', 'schwanz', 'spast', 'spasti', 'spasten', 'neger', 'negern', 'negerin', 'kanake', 'kanaken', 'kanacke', 'kanacken', 'polacke', 'itaker', 'bumsen', 'behindert', 'behinderter', 'saujude',
  'manko', 'omanko', 'kuso', 'chinchin', 'onani', 'gaiji',
  'porra', 'bosta', 'foder', 'fodido', 'fodida', 'fudido', 'viado', 'viados', 'pqp', 'vsf', 'vtnc', 'corno', 'cornos', 'cuzudo', 'tesao', 'traveco', 'sapatao',
  'merda', 'merdoso', 'cazzi', 'troia', 'troie', 'troione', 'figa', 'fighe', 'zoccola', 'zoccole', 'froci', 'inculato', 'inculata', 'inculare', 'fottiti', 'fottuto', 'terrone', 'terroni', 'polentone', 'stupro', 'suca', 'fregna', 'ammazzati',
  'gago', 'gagong', 'ulol', 'burat', 'puki', 'tite', 'kupal', 'pakyu', 'pakshet', 'amputa', 'iyot', 'salsal', 'inutil',
  'sibal', 'shibal', 'byungsin', 'byungshin', 'byeongsin', 'byeongshin', 'jiral', 'jaji',
];
/** Real names, places and everyday words the lists (English ones too) would refuse. */
export const NAMES_BENIGN: ReadonlyArray<string> = [
  'merdeka', 'kintamani', 'lacono', 'cazzola', 'ligaya', 'cagayan', 'kagaya', 'gayahin',
  // English stems inside German, French, Spanish, Turkish and Japanese names and words
  'weniger', 'einiger', 'sonniger', 'koeniger', 'schoeniger', 'klang', 'tolgay', 'gayatri', 'nagaya', 'jewgeni', 'jewhen', 'therapeut', 'terapeut', 'pissarro', 'vandyke', 'japon', 'niigata', 'nigata', 'onigashima', 'hospici', 'perspicaz', 'suspicaz', 'kuntz', 'kunterbunt', 'slutsky', 'nightwatch', 'wrapped', 'rappel', 'frapp', 'attrap', 'konigreich', 'koenigreich', 'schwanken', 'dickmann', 'dickman', 'dickel', 'spickzettel',
];
/** What two of them become once doubled letters are folded, when that is an ordinary word: Conard (a surname), sopaipilla. */
export const NAMES_SKIP_COLLAPSED: ReadonlyArray<string> = ['conard', 'opai', 'sibal'];
/** A small word glued to the front: "elputo", "laputa", "lapute", "xpolla". */
export const NAMES_LEAD = /^(?:el|la|los|las|le|les|un|une|una|der|die|das|the|mr|x{1,3})(?=[a-z]{4})/;
/** 14/88, the neo-Nazi number, however it is spaced. "88" alone is a birth year. */
export const NAMES_NUMBER = /(?:^|[^0-9])14[ _-]?88(?![0-9])/;
