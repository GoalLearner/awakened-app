/**
 * push-lang.ts — W1618: the server's notifications in the hunter's language (owner 2026-12-26: "are notifications in the
 * user's language as well?" / "yes translate the server notifications").
 *
 * The senders keep writing English. notifyUser (apns.ts) knows the language each hunter's app is shown in (app_opens.lang,
 * W1615) and passes the finished message through here. A row holds the English words with named slots, then Spanish, French,
 * German, Japanese, Korean, Brazilian Portuguese and Filipino. Title and body must both be known, or the hunter gets the English message whole: never half of each.
 *
 * What a person wrote stays as they wrote it: {who} and {others} are names, and board posts (board_reply), the moderators'
 * notices and the owner's one-off messages are not in the table at all.
 *
 * Changing a message in English? Change its row here too (push-lang.test.ts finds the ones that no longer match).
 * Boss names sit where no article or gender depends on them ("{boss}: ..."): their "El / Le / Der" is part of the name.
 */
import { awakenedWord } from './awakened-herald';

export type PushLang = 'es' | 'fr' | 'de' | 'ja' | 'ko' | 'pt' | 'tl' | 'it';
const COL: Record<PushLang, number> = { es: 0, fr: 1, de: 2, ja: 3, ko: 4, pt: 5, tl: 6, it: 7 };
type Said = readonly [string, string, string, string, string, string, string, string];

/** Fixed words that fill a slot: the same translations the app uses (lang/*.js). */
export const PUSH_NAMES: Record<string, Said> = {
  'The Twin Maw': ['Las Fauces Gemelas', 'La Double Gueule', 'Der Doppelschlund', '双顎の獣', '쌍두의 아귀', 'A Bocarra Gêmea', 'The Twin Maw', 'Le Fauci Gemelle'],
  'The Unresting March': ['La Marcha Incansable', 'La Marche sans repos', 'Der Rastlose Marsch', '休みなき行軍', '쉼 없는 행군', 'A Marcha Incansável', 'The Unresting March', 'La Marcia Senza Riposo'],
  'The Coursing Dread': ['El Terror Acechante', 'L’Effroi en chasse', 'Der Hetzende Schrecken', '追い立てる恐怖', '질주하는 공포', 'O Pavor Corredor', 'The Coursing Dread', 'Il Terrore in Corsa'],
  'The Hollow Monarch': ['El Monarca Hueco', 'Le Monarque creux', 'Der Hohle Monarch', '虚ろの君主', '공허한 군주', 'O Monarca Oco', 'The Hollow Monarch', 'Il Monarca Vuoto'],
  'The Gaunt Wardens': ['Los Guardianes Demacrados', 'Les Gardiens décharnés', 'Die Hageren Wächter', '痩せこけた番人たち', '수척한 감시자들', 'Os Guardiões Descarnados', 'The Gaunt Wardens', 'I Guardiani Scarni'],
  'The Sundered Choir': ['El Coro Quebrado', 'Le Chœur brisé', 'Der Zerrissene Chor', '引き裂かれた聖歌隊', '갈라진 합창단', 'O Coro Partido', 'The Sundered Choir', 'Il Coro Spezzato'],
  'The Cloven Titan': ['El Titán Hendido', 'Le Titan fendu', 'Der Gespaltene Titan', '両断の巨人', '쪼개진 타이탄', 'O Titã Fendido', 'The Cloven Titan', 'Il Titano Spaccato'],
  'The Yoked Wanderers': ['Los Errantes Uncidos', 'Les Errants sous le joug', 'Die Wanderer im Joch', '軛の放浪者', '멍에를 쓴 방랑자들', 'Os Andarilhos Jungidos', 'The Yoked Wanderers', 'I Viandanti Aggiogati'],
  'The Chained Ascendants': ['Los Ascendentes Encadenados', 'Les Ascendants enchaînés', 'Die Geketteten Aufsteiger', '鎖の昇天者', '사슬에 묶인 승천자들', 'Os Ascendentes Acorrentados', 'The Chained Ascendants', 'Gli Ascesi in Catene'],
  'The Bound Kings': ['Los Reyes Atados', 'Les Rois liés', 'Die Gebundenen Könige', '縛られた双王', '속박된 왕들', 'Os Reis Atados', 'The Bound Kings', 'I Re Vincolati'],
  'The Halved Seraph': ['El Serafín Partido', 'Le Séraphin scindé', 'Der Halbierte Seraph', '半身の熾天使', '반쪽 세라프', 'O Serafim Partido', 'The Halved Seraph', 'Il Serafino Dimezzato'],
  'The Crossroads Hound': ['El Sabueso de la Encrucijada', 'Le Molosse des carrefours', 'Der Kreuzweghund', '十字路の猟犬', '갈림길의 사냥개', 'O Cão da Encruzilhada', 'The Crossroads Hound', 'Il Segugio del Crocevia'],
  'The Threefold Court': ['La Corte Triple', 'La Triple Cour', 'Der Dreifache Hof', '三重の法廷', '삼중 법정', 'A Corte Tríplice', 'The Threefold Court', 'La Triplice Corte'],
  'The Triune Sentinel': ['El Centinela Trino', 'La Triple Sentinelle', 'Der Dreieinige Wächter', '三位の番兵', '삼위의 파수꾼', 'O Sentinela Trino', 'The Triune Sentinel', 'La Sentinella Trina'],
  'The Trinity Colossus': ['El Coloso de la Trinidad', 'Le Colosse trinitaire', 'Der Dreifaltige Koloss', '三位一体の巨像', '삼위일체 거상', 'O Colosso da Trindade', 'The Trinity Colossus', 'Il Colosso Trinità'],
  'The Sleepless Crown': ['La Corona Insomne', 'La Couronne sans sommeil', 'Die Schlaflose Krone', '眠らぬ王冠', '잠들지 않는 왕관', 'A Coroa Insone', 'The Sleepless Crown', 'La Corona Insonne'],
  'The Grinning God': ['El Dios Sonriente', 'Le Dieu au rictus', 'Der Grinsende Gott', '嗤う神', '웃는 신', 'O Deus Sorridente', 'The Grinning God', 'Il Dio Ghignante'],
  'The Gatewarden': ['El Guardián del Portal', 'Le Gardien du portail', 'Der Torwächter', '門の番人', '게이트워든', 'O Guardião do Portal', 'The Gatewarden', 'Il Custode del Portale'],
  // the battle cries
  'Rally to me': ['Conmigo', 'Ralliez-vous à moi', 'Sammelt euch bei mir', '集まれ', '내게 모여라', 'Venham comigo', 'Sumama sa akin', 'A me!'],
  'Push on': ['Sigue así', 'On continue', 'Weiter so', '押し切れ', '밀어붙이자', 'Vamos em frente', 'Sulong pa', 'Avanti'],
  'Finish it': ['Acábalo', 'Finissons-en', 'Bringen wir es zu Ende', 'とどめだ', '끝내자', 'Vamos acabar com isso', 'Tapusin na', 'Finiscilo'],
  'Update your app': ['Actualiza tu app', 'Mets ton app à jour', 'Aktualisier deine App', 'アプリを更新してね', '앱을 업데이트해 줘', 'Atualize seu app', 'I-update ang app mo', 'Aggiorna l’app'],
  'Good game': ['Bien jugado', 'Bien joué', 'Gut gespielt', 'おつかれさま', '수고했어', 'Bom jogo', 'Good game', 'Bella partita'],
  'Good luck': ['Buena suerte', 'Bonne chance', 'Viel Glück', '健闘を祈る', '행운을 빌어', 'Boa sorte', 'Good luck', 'Buona fortuna'],
  // what a sender says when it has no name to give
  'The raid': ['La incursión', 'Le raid', 'Der Raid', 'レイド', '레이드', 'A raid', 'Ang raid', 'Il raid'],
  'the raid boss': ['el jefe de la incursión', 'le boss du raid', 'der Raid-Boss', 'レイドのボス', '레이드 보스', 'o chefe da raid', 'ang raid boss', 'il boss del raid'],
  'the boss': ['el jefe', 'le boss', 'der Boss', 'ボス', '보스', 'o chefe', 'ang boss', 'il boss'],
  'the hunt': ['la cacería', 'la chasse', 'die Jagd', '討伐', '사냥', 'a caçada', 'ang hunt', 'la caccia'],
  'a co-op hunt': ['cacería cooperativa', 'chasse coop', 'Koop-Jagd', '共闘討伐', '협동 사냥', 'caçada co-op', 'isang co-op hunt', 'caccia co-op'],
  'Your co-op hunt': ['Tu cacería cooperativa', 'Ta chasse coop', 'Deine Koop-Jagd', '共闘討伐', '협동 사냥', 'Sua caçada co-op', 'Ang co-op hunt mo', 'La tua caccia co-op'],
  'Co-op Gates': ['Portales cooperativos', 'Portails coop', 'Koop-Tore', '共闘ゲート', '협동 게이트', 'Portais Co-op', 'Co-op Gates', 'Portali Co-op'],
  'A hunter': ['Un cazador', 'Un chasseur', 'Ein Jäger', 'ハンター', '헌터', 'Um caçador', 'Isang hunter', 'Un cacciatore'],
  'Your rookie': ['Tu novato', 'Ta recrue', 'Dein Neuling', 'あなたの新人', '신입 헌터', 'Seu novato', 'Ang rookie mo', 'La tua recluta'],
  'your ally': ['tu aliado', 'ton allié', 'dein Verbündeter', '仲間', '동료', 'seu aliado', 'ang kakampi mo', 'il tuo alleato'],
  'your friend': ['tu amigo', 'ton ami', 'dein Freund', 'フレンド', '친구', 'seu amigo', 'ang kaibigan mo', 'il tuo amico'],
  'your partner': ['tu compañero', 'ton partenaire', 'deinem Partner', '相棒', '파트너', 'seu parceiro', 'ang partner mo', 'il tuo compagno'],
  steps: ['pasos', 'pas', 'Schritte', '歩数', '걸음', 'passos', 'hakbang', 'passi'],
  flights: ['tramos', 'étages', 'Stockwerke', '階数', '계단', 'lances', 'hagdan', 'rampe'],
};

/** English, then es / fr / de / ja / ko / pt / tl / it. Titles and bodies together, by the push's type. */
type Row = readonly [string, string, string, string, string, string, string, string, string];
export const PUSH_ROWS: Record<string, readonly Row[]> = {
  coop_invite: [
    ['Co-op Summons', 'Llamado cooperativo', 'Appel coop', 'Koop-Ruf', '共闘の呼びかけ', '협동 소환', 'Chamado co-op', 'Co-op Summons', 'Chiamata co-op'],
    ['{who} summoned you to a co-op hunt.', '{who} te llamó a una cacería cooperativa.', '{who} t’appelle pour une chasse coop.', '{who} ruft dich zu einer Koop-Jagd.', '{who}から共闘討伐の呼びかけが届きました。', '{who} 님이 협동 사냥에 불렀습니다.', '{who} chamou você para uma caçada co-op.', '{who}: tinatawag ka sa isang co-op hunt.', '{who} ti ha chiamato a una caccia co-op.'],
    ['The Party Waits', 'El grupo espera', 'Le groupe attend', 'Die Gruppe wartet', 'パーティが待っています', '파티가 기다립니다', 'O grupo espera', 'Naghihintay ang Grupo', 'Il gruppo aspetta'],
    ['{n}/{m} have answered {boss} — your seat is still open.', '{boss}: ya respondieron {n}/{m} — tu lugar sigue libre.', '{boss} : {n}/{m} ont répondu — ta place est toujours libre.', '{boss}: {n}/{m} haben zugesagt – dein Platz ist noch frei.', '{boss}：{n}/{m}人が応答済み。あなたの席はまだ空いています。', '{boss}: {n}/{m}명이 응답했습니다. 당신의 자리는 아직 비어 있습니다.', '{boss}: {n}/{m} já responderam — sua vaga continua livre.', '{boss}: {n}/{m} na ang sumagot — bukas pa ang puwesto mo.', '{boss}: hanno risposto in {n}/{m} — il tuo posto è ancora libero.'],
    ['The Summons Still Stands', 'El llamado sigue en pie', 'L’appel tient toujours', 'Der Ruf gilt noch', '呼びかけはまだ続いています', '소환은 아직 유효합니다', 'O chamado continua de pé', 'Bukas Pa ang Tawag', 'La chiamata è ancora valida'],
    ['{who} summoned you to {boss} a day ago — your seat is still open.', '{boss}: {who} te llamó hace un día — tu lugar sigue libre.', '{boss} : l’appel de {who} attend depuis un jour — ta place est toujours libre.', '{boss}: {who} hat dich vor einem Tag gerufen – dein Platz ist noch frei.', '{boss}：{who}の呼びかけから1日。あなたの席はまだ空いています。', '{boss}: {who} 님이 하루 전에 불렀습니다. 당신의 자리는 아직 비어 있습니다.', '{boss}: {who} chamou você há um dia — sua vaga continua livre.', '{boss}: isang araw na mula nang tawagin ka ni {who} — bukas pa ang puwesto mo.', '{boss}: {who} ti ha chiamato un giorno fa — il tuo posto è ancora libero.'],
    ['The Hunt Nears Its End', 'La cacería está por terminar', 'La chasse touche à sa fin', 'Die Jagd geht zu Ende', '討伐の終わりが近づいています', '사냥이 끝나 갑니다', 'A caçada está no fim', 'Malapit Nang Matapos ang Hunt', 'La caccia sta per finire'],
    ['{boss} is at {n}% with under 30 minutes left — open the hunt and drive your {unit} home.', '{boss}: {n}% completado y quedan menos de 30 minutos — abre la cacería y registra tus {unit}.', '{boss} : {n} % accomplis, moins de 30 minutes restantes — ouvre la chasse et apporte tes {unit}.', '{boss}: {n} % geschafft, weniger als 30 Minuten übrig – öffne die Jagd und bring deine {unit} ein.', '{boss}：達成{n}%、残り30分を切りました。討伐を開いて、{unit}を届けましょう。', '{boss}: {n}% 달성, 30분도 남지 않았습니다. 사냥을 열고 {unit}을 보태 주세요.', '{boss}: {n}% concluído e faltam menos de 30 minutos — abra a caçada e registre seus {unit}.', '{boss}: {n}% na at wala nang 30 minuto ang natitira — buksan ang hunt at ihabol ang {unit} mo.', '{boss}: {n}% completato e mancano meno di 30 minuti — apri la caccia e registra i progressi ({unit}).'],
  ],
  coop_joined: [
    ['The Hunt Begins', 'Comienza la cacería', 'La chasse commence', 'Die Jagd beginnt', '討伐開始', '사냥 시작', 'A caçada começa', 'Simula na ng Hunt', 'La caccia comincia'],
    ['{who} answered the summons — the hunt is on.', '{who} respondió al llamado — la cacería está en marcha.', '{who} a répondu à l’appel — la chasse est lancée.', '{who} ist dem Ruf gefolgt – die Jagd läuft.', '{who}が呼びかけに応じました。討伐の始まりです。', '{who} 님이 소환에 응답했습니다. 사냥이 시작됩니다.', '{who} respondeu ao chamado — a caçada começou.', '{who}: sumagot na sa tawag — simula na ng hunt.', '{who} ha risposto alla chiamata — la caccia è iniziata.'],
    ['Ally Answered', 'Un aliado respondió', 'Un allié a répondu', 'Antwort auf deinen Ruf', '仲間が応答しました', '동료가 응답했습니다', 'Um aliado respondeu', 'May Sumagot na Kakampi', 'Un alleato ha risposto'],
    ['{who} answered your summons — waiting on one more ally.', '{who} respondió a tu llamado — falta un aliado más.', '{who} a répondu à ton appel — il manque encore un allié.', '{who} ist deinem Ruf gefolgt – eine Zusage fehlt noch.', '{who}が呼びかけに応じました。あと1人です。', '{who} 님이 소환에 응답했습니다. 한 명만 더 기다리면 됩니다.', '{who} respondeu ao seu chamado — falta mais um aliado.', '{who}: sumagot na sa tawag mo — isang kakampi na lang ang hinihintay.', '{who} ha risposto alla tua chiamata — manca ancora un alleato.'],
    ['{who} answered your summons — waiting on {n} more allies.', '{who} respondió a tu llamado — faltan {n} aliados más.', '{who} a répondu à ton appel — il manque encore {n} alliés.', '{who} ist deinem Ruf gefolgt – {n} Zusagen fehlen noch.', '{who}が呼びかけに応じました。あと{n}人です。', '{who} 님이 소환에 응답했습니다. {n}명을 더 기다립니다.', '{who} respondeu ao seu chamado — faltam mais {n} aliados.', '{who}: sumagot na sa tawag mo — {n} pang kakampi ang hinihintay.', '{who} ha risposto alla tua chiamata — mancano ancora {n} alleati.'],
    ['Party Found', 'Grupo encontrado', 'Groupe trouvé', 'Gruppe gefunden', 'パーティが見つかりました', '파티 결성', 'Grupo encontrado', 'May Grupo Na', 'Gruppo trovato'],
    ['Your raid party is assembled — the hunt is on.', 'Tu grupo de incursión está completo — la cacería está en marcha.', 'Ton groupe de raid est au complet — la chasse est lancée.', 'Deine Raid-Gruppe ist vollzählig – die Jagd läuft.', 'レイドパーティがそろいました。討伐の始まりです。', '레이드 파티가 모였습니다. 사냥이 시작됩니다.', 'Seu grupo de raid está completo — a caçada começou.', 'Kumpleto na ang raid party mo — simula na ng hunt.', 'Il tuo gruppo raid è al completo — la caccia è iniziata.'],
    ['You joined a forming raid party.', 'Te uniste a un grupo de incursión en formación.', 'Tu as rejoint un groupe de raid en formation.', 'Du bist einer Raid-Gruppe beigetreten, die sich gerade bildet.', '募集中のレイドパーティに参加しました。', '모집 중인 레이드 파티에 참가했습니다.', 'Você entrou em um grupo de raid em formação.', 'Sumali ka sa isang raid party na binubuo pa.', 'Sei entrato in un gruppo raid in formazione.'],
    ['The Raid Begins', 'Comienza la incursión', 'Le raid commence', 'Der Raid beginnt', 'レイド開始', '레이드 시작', 'A raid começa', 'Simula na ng Raid', 'Il raid comincia'],
    ['Your party is assembled — the hunt is on.', 'Tu grupo está completo — la cacería está en marcha.', 'Ton groupe est au complet — la chasse est lancée.', 'Deine Gruppe ist vollzählig – die Jagd läuft.', 'パーティがそろいました。討伐の始まりです。', '파티가 모였습니다. 사냥이 시작됩니다.', 'Seu grupo está completo — a caçada começou.', 'Kumpleto na ang grupo mo — simula na ng hunt.', 'Il tuo gruppo è al completo — la caccia è iniziata.'],
    ['Parties United', 'Grupos unidos', 'Groupes réunis', 'Gruppen vereint', 'パーティ合流', '파티 합류', 'Grupos unidos', 'Nagsanib ang mga Grupo', 'Gruppi uniti'],
    ['Your party joined forces with another — the raid fills.', 'Tu grupo se unió a otro — la incursión se llena.', 'Ton groupe s’est allié à un autre — le raid se remplit.', 'Deine Gruppe hat sich mit einer anderen vereint – der Raid füllt sich.', '別のパーティと合流しました。レイドの席が埋まっていきます。', '다른 파티와 힘을 합쳤습니다. 레이드 자리가 채워지고 있습니다.', 'Seu grupo se uniu a outro — a raid está enchendo.', 'Nakipagsanib ang grupo mo sa iba — napupuno na ang raid.', 'Il tuo gruppo si è unito a un altro — il raid si riempie.'],
    ['A Hunter Answers', 'Un cazador responde', 'Un chasseur répond', 'Ein Jäger antwortet', 'ハンターが参加しました', '헌터가 참가했습니다', 'Um caçador responde', 'May Hunter na Sumagot', 'Un cacciatore risponde'],
    ['The raid finder filled a seat in your party.', 'El buscador de incursiones ocupó un lugar en tu grupo.', 'La recherche de raid a comblé une place dans ton groupe.', 'Die Raid-Suche hat einen Platz in deiner Gruppe besetzt.', 'レイド検索で、パーティの席がひとつ埋まりました。', '레이드 찾기가 파티의 빈자리를 채웠습니다.', 'A busca de raid preencheu uma vaga no seu grupo.', 'Pinunan ng raid finder ang isang puwesto sa grupo mo.', 'La ricerca raid ha riempito un posto nel tuo gruppo.'],
    ['Raid Party Found', 'Grupo de incursión encontrado', 'Groupe de raid trouvé', 'Raid-Gruppe gefunden', 'レイドパーティが見つかりました', '레이드 파티 결성', 'Grupo de raid encontrado', 'May Raid Party Na', 'Gruppo raid trovato'],
    ['{boss}: you and {n} hunters have {h} hours for {goal} together.', '{boss}: tú y {n} cazadores tienen {h} horas para sumar {goal} entre todos.', '{boss} : toi et {n} chasseurs avez {h} heures pour cumuler {goal} ensemble.', '{boss}: Du und {n} Jäger habt {h} Stunden für zusammen {goal}.', '{boss}：あなたと{n}人のハンターで、{h}時間以内に合計{goal}を目指します。', '{boss}: 당신과 헌터 {n}명이 {h}시간 안에 함께 {goal}을 채워야 합니다.', '{boss}: você e {n} caçadores têm {h} horas para somar {goal} juntos.', '{boss}: ikaw at {n} hunter, may {h} oras kayo para sa {goal} nang magkakasama.', '{boss}: tu e {n} cacciatori avete {h} ore per fare {goal} insieme.'],
    ['{boss}: a raid under way needs you. {h} hours left for {goal}, and your steps since it began count.', '{boss}: una incursión en curso te necesita. Quedan {h} horas para {goal}, y cuentan tus pasos desde que empezó.', '{boss} : un raid en cours a besoin de toi. Il reste {h} heures pour {goal}, et tes pas depuis le début comptent.', '{boss}: Ein laufender Raid braucht dich. Noch {h} Stunden für {goal}, und deine Schritte seit dem Start zählen mit.', '{boss}：進行中のレイドがあなたを必要としています。{goal}まで残り{h}時間。開始後のあなたの歩数も数えます。', '{boss}: 진행 중인 레이드가 당신을 필요로 합니다. {goal}까지 {h}시간 남았고, 시작한 뒤의 걸음도 인정됩니다.', '{boss}: uma raid em andamento precisa de você. Faltam {h} horas para {goal}, e seus passos desde o início contam.', '{boss}: kailangan ka ng isang raid na nagsimula na. {h} oras na lang para sa {goal}, at bilang ang mga hakbang mo mula nang magsimula ito.', '{boss}: un raid in corso ha bisogno di te. Restano {h} ore per {goal}, e contano i tuoi passi dall’inizio.'],
    ['New Raid Team', 'Nuevo equipo de incursión', 'Nouvelle équipe de raid', 'Neues Raid-Team', '新しいレイドチーム', '새 레이드 팀', 'Nova equipe de raid', 'Bagong Raid Team', 'Nuova squadra raid'],
    ['{boss}: you joined a team that needed walkers. {h} hours left for {goal}, and your steps came with you.', '{boss}: te uniste a un equipo que necesitaba caminantes. Quedan {h} horas para {goal}, y tus pasos vinieron contigo.', '{boss} : tu as rejoint une équipe qui manquait de marcheurs. Il reste {h} heures pour {goal}, et tes pas t’ont suivi.', '{boss}: Du bist in einem Team, das Leute zum Gehen brauchte. Noch {h} Stunden für {goal}, und deine Schritte sind mitgekommen.', '{boss}：歩く仲間を探していたチームに参加しました。{goal}まで残り{h}時間。あなたの歩数も引き継がれます。', '{boss}: 걸을 사람이 필요한 팀에 참가했습니다. {goal}까지 {h}시간 남았고, 지금까지의 걸음도 함께 옮겨졌습니다.', '{boss}: você entrou em uma equipe que precisava de gente para caminhar. Faltam {h} horas para {goal}, e seus passos vieram junto.', '{boss}: sumali ka sa team na nangangailangan ng maglalakad. {h} oras na lang para sa {goal}, at kasama mong dumating ang mga hakbang mo.', '{boss}: sei in una squadra che cercava chi cammina. Restano {h} ore per {goal}, e i tuoi passi sono venuti con te.'],
    ['Raid Team Change', 'Cambio de equipo de incursión', 'Changement d’équipe de raid', 'Änderung im Raid-Team', 'レイドチームの変更', '레이드 팀 변경', 'Mudança na equipe de raid', 'Pagbabago sa Raid Team', 'Cambio di squadra raid'],
    ['{boss}: your team was too short to finish, so it was broken up. You\'re free for the next team that needs a walker, or the next raid that forms.', '{boss}: a tu equipo le faltaban cazadores para terminar, así que se disolvió. Quedas libre para el próximo equipo que necesite a alguien o la próxima incursión.', '{boss} : ton équipe manquait de monde pour finir, elle a donc été dissoute. Tu es libre pour la prochaine équipe qui cherche quelqu’un, ou le prochain raid.', '{boss}: Deinem Team fehlten Leute zum Beenden, deshalb wurde es aufgelöst. Du bist frei für das nächste Team, das jemanden braucht, oder den nächsten Raid.', '{boss}：人数が足りず完了できないため、チームは解散しました。次に仲間を探すチームか、次のレイドに参加できます。', '{boss}: 팀 인원이 부족해 끝낼 수 없어 해산되었습니다. 이제 다음 팀이나 새로 결성되는 레이드에 참가할 수 있습니다.', '{boss}: faltava gente na sua equipe para terminar, então ela foi desfeita. Você está livre para a próxima equipe que precisar de alguém ou para a próxima raid.', '{boss}: kulang ang team mo para matapos ito, kaya binuwag na. Puwede ka na sa susunod na team na nangangailangan ng maglalakad, o sa susunod na raid.', '{boss}: la tua squadra era troppo piccola per finire, quindi è stata sciolta. Sei libero per la prossima squadra che cerca qualcuno o per il prossimo raid.'],
    ['{boss}: you joined a team waiting for hunters. Its clock starts again once there are four of you walking, with {h} hours for {goal}.', '{boss}: te uniste a un equipo que espera cazadores. Su reloj vuelve a correr cuando sean cuatro caminando, con {h} horas para {goal}.', '{boss} : tu as rejoint une équipe qui attend des chasseurs. Le chrono repart dès que vous êtes quatre à marcher, avec {h} heures pour {goal}.', '{boss}: Du bist in einem Team, das auf Jäger wartet. Die Uhr läuft weiter, sobald ihr zu viert geht, mit {h} Stunden für {goal}.', '{boss}：ハンターを待つチームに参加しました。歩く仲間が4人になると時計が動き出し、{h}時間で{goal}を目指します。', '{boss}: 헌터를 기다리는 팀에 참가했습니다. 네 명이 걷기 시작하면 시간이 다시 흐르며, {h}시간 안에 {goal}을 채워야 합니다.', '{boss}: você entrou em uma equipe que espera caçadores. O relógio volta a correr quando quatro estiverem caminhando, com {h} horas para {goal}.', '{boss}: sumali ka sa team na naghihintay ng mga hunter. Tatakbo ulit ang oras kapag apat na kayong naglalakad, may {h} oras para sa {goal}.', '{boss}: sei in una squadra che aspetta cacciatori. Il tempo riparte quando sarete in quattro a camminare, con {h} ore per {goal}.'],
    ['{boss}: your team has {n} hunters now, so the clock is running again. {h} hours left for {goal}.', '{boss}: tu equipo ya tiene {n} cazadores, así que el reloj corre de nuevo. Quedan {h} horas para {goal}.', '{boss} : ton équipe compte maintenant {n} chasseurs, le chrono tourne à nouveau. Il reste {h} heures pour {goal}.', '{boss}: Dein Team hat jetzt {n} Jäger, die Uhr läuft also wieder. Noch {h} Stunden für {goal}.', '{boss}：チームが{n}人になり、時計がまた動き出しました。{goal}まで残り{h}時間です。', '{boss}: 팀의 헌터가 {n}명이 되어 시간이 다시 흐릅니다. {goal}까지 {h}시간 남았습니다.', '{boss}: sua equipe agora tem {n} caçadores, então o relógio voltou a correr. Faltam {h} horas para {goal}.', '{boss}: {n} na ang hunter sa team mo, kaya tumatakbo na ulit ang oras. {h} oras na lang para sa {goal}.', '{boss}: la tua squadra ora ha {n} cacciatori, quindi il tempo è ripartito. Restano {h} ore per {goal}.'],
  ],
  coop_complete: [
    ['Raid Complete', 'Incursión completada', 'Raid réussi', 'Raid geschafft', 'レイド達成', '레이드 완료', 'Raid concluída', 'Tapos na ang Raid', 'Raid completato'],
    ['Your raid party brought down {boss}.', 'Victoria de tu grupo de incursión: {boss}.', 'Victoire de ton groupe de raid : {boss}.', 'Sieg für deine Raid-Gruppe: {boss}.', 'レイドパーティが{boss}を倒しました。', '레이드 파티의 승리: {boss}.', 'Vitória do seu grupo de raid: {boss}.', 'Panalo ang raid party mo: {boss}.', 'Vittoria del tuo gruppo raid: {boss}.'],
    ['Hunt Complete', 'Cacería completada', 'Chasse réussie', 'Jagd geschafft', '討伐完了', '사냥 완료', 'Caçada concluída', 'Tapos na ang Hunt', 'Caccia completata'],
    ['You and {others} brought down your {rank}-rank quarry.', 'Tú y {others} vencieron a su presa de rango {rank}.', 'Toi et {others} avez vaincu votre proie de rang {rank}.', 'Du und {others} habt eure Beute erlegt (Rang {rank}).', 'あなたと{others}で、{rank}ランクの獲物を倒しました。', '{others} 님과 함께 {rank}랭크 사냥감을 쓰러뜨렸습니다.', 'Você e {others} venceram sua presa de rank {rank}.', 'Ikaw at {others}: natalo ninyo ang {rank}-rank na target ninyo.', 'Tu e {others} avete sconfitto la vostra preda di rango {rank}.'],
    ['You and {others} brought down {boss}.', 'Tú y {others} ganaron la cacería: {boss}.', 'Toi et {others} avez gagné la chasse : {boss}.', 'Du und {others} habt die Jagd gewonnen: {boss}.', 'あなたと{others}で、{boss}を倒しました。', '{others} 님과 함께 승리했습니다: {boss}.', 'Você e {others} venceram a caçada: {boss}.', 'Ikaw at {others}: panalo kayo sa hunt, {boss}.', 'Tu e {others} avete vinto la caccia: {boss}.'],
  ],
  coop_lost: [
    ['The Hunt Ends', 'La cacería termina', 'La chasse prend fin', 'Die Jagd ist vorbei', '討伐終了', '사냥 종료', 'A caçada termina', 'Tapos na ang Hunt', 'La caccia finisce'],
    ['The {rank}-rank quarry slipped away this time. Your pact held — the flame still burns. Rally and strike again.', 'La presa de rango {rank} escapó esta vez. Su pacto resistió — la llama sigue encendida. Reúnanse y ataquen de nuevo.', 'La proie de rang {rank} s’est échappée cette fois. Votre pacte a tenu — la flamme brûle encore. Ralliez-vous et frappez à nouveau.', 'Die Beute (Rang {rank}) ist diesmal entkommen. Euer Pakt hat gehalten – die Flamme brennt noch. Sammelt euch und schlagt wieder zu.', '{rank}ランクの獲物は、今回は逃げました。契りは守られ、炎はまだ燃えています。集まって、もう一度挑みましょう。', '이번에는 {rank}랭크 사냥감을 놓쳤습니다. 서약은 지켜졌고 불꽃은 아직 타오릅니다. 다시 모여 도전하세요.', 'A presa de rank {rank} escapou desta vez. O pacto de vocês resistiu — a chama continua acesa. Reúnam-se e ataquem de novo.', 'Nakatakas ang {rank}-rank na target ngayon. Buo pa ang pact ninyo — nagliliyab pa ang apoy. Magtipon at umatake ulit.', 'Stavolta la preda di rango {rank} è fuggita. Il vostro patto ha retto — la fiamma arde ancora. Radunatevi e colpite di nuovo.'],
  ],
  coop_emote: [
    ['Battle Cry', 'Grito de batalla', 'Cri de guerre', 'Schlachtruf', '雄叫び', '함성', 'Grito de batalha', 'Sigaw ng Laban', 'Grido di battaglia'],
    ['{who}: 「{cry}」', '{who}: «{cry}»', '{who} : « {cry} »', '{who}: „{cry}“', '{who}「{cry}」', '{who}: “{cry}”', '{who}: “{cry}”', '{who}: “{cry}”', '{who}: «{cry}»'],
  ],
  coop_tower_invite: [
    ['Co-op Gates', 'Portales cooperativos', 'Portails coop', 'Koop-Tore', '共闘ゲート', '협동 게이트', 'Portais Co-op', 'Co-op Gates', 'Portali Co-op'],
    ['{who} invites you to Gate {n} · {boss}', '{who} te invita al Portal {n} · {boss}', '{who} t’invite au Portail {n} · {boss}', '{who} lädt dich zu Tor {n} ein · {boss}', '{who}からゲート{n}への招待 · {boss}', '{who} 님이 게이트 {n}(으)로 초대합니다 · {boss}', '{who} convida você para o Portal {n} · {boss}', '{who}: iniimbitahan ka sa Gate {n} · {boss}', '{who} ti invita al Portale {n} · {boss}'],
  ],
  friend_accepted: [
    ['Guild Request Accepted', 'Solicitud de gremio aceptada', 'Demande de guilde acceptée', 'Gildenanfrage angenommen', 'ギルド申請が承認されました', '길드 신청 수락됨', 'Pedido de guilda aceito', 'Tinanggap ang Guild Request', 'Richiesta di gilda accettata'],
    ['{who} accepted your request — you\'re now in the same guild.', '{who} aceptó tu solicitud — ahora están en el mismo gremio.', '{who} a accepté ta demande — vous êtes maintenant dans la même guilde.', '{who} hat deine Anfrage angenommen – ihr seid jetzt in derselben Gilde.', '{who}が申請を承認しました。これで同じギルドの仲間です。', '{who} 님이 신청을 수락했습니다. 이제 같은 길드입니다.', '{who} aceitou seu pedido — agora vocês são da mesma guilda.', '{who}: tinanggap ang request mo — magkasama na kayo sa guild.', '{who} ha accettato la tua richiesta — ora siete nella stessa gilda.'],
  ],
  friend_request: [
    ['Guild Request', 'Solicitud de gremio', 'Demande de guilde', 'Gildenanfrage', 'ギルド申請', '길드 신청', 'Pedido de guilda', 'Guild Request', 'Richiesta di gilda'],
    ['{who} wants to join your guild.', '{who} quiere unirse a tu gremio.', '{who} veut rejoindre ta guilde.', '{who} möchte deiner Gilde beitreten.', '{who}がギルドへの参加を希望しています。', '{who} 님이 길드에 들어오고 싶어 합니다.', '{who} quer entrar na sua guilda.', '{who}: gustong sumali sa guild mo.', '{who} vuole entrare nella tua gilda.'],
  ],
  invite_redeemed: [
    ['Your call was answered', 'Respondieron a tu llamado', 'On a répondu à ton appel', 'Dein Ruf wurde gehört', '招待に応えがありました', '부름에 응답이 왔습니다', 'Seu chamado foi atendido', 'May sumagot sa tawag mo', 'Hanno risposto alla tua chiamata'],
    ['{who} entered through your Gate. +{n} souls await — and their guild request.', '{who} entró por tu Portal. Te esperan +{n} almas — y su solicitud de gremio.', '{who} a franchi ton Portail. +{n} âmes t’attendent — et sa demande de guilde.', '{who} kam durch dein Tor. +{n} Seelen warten – und eine Gildenanfrage.', '{who}があなたのゲートから入りました。+{n}ソウルと、ギルド申請が届いています。', '{who} 님이 당신의 게이트로 들어왔습니다. +{n}소울과 길드 신청이 기다립니다.', '{who} entrou pelo seu Portal. +{n} almas esperam por você — e um pedido de guilda.', '{who}: pumasok sa Gate mo. +{n} souls ang naghihintay — at ang guild request nila.', '{who} è entrato dal tuo Portale. Ti aspettano +{n} anime — e una richiesta di gilda.'],
  ],
  oath_sworn: [
    ['An oath was sworn over you', 'Hicieron un juramento por ti', 'Un serment a été prêté pour toi', 'Für dich wurde ein Eid geschworen', 'あなたのために誓いが立てられました', '당신을 위한 맹세가 세워졌습니다', 'Fizeram um juramento por você', 'May nangako para sa iyo', 'Hanno giurato su di te'],
    ['{who} believes your first kill comes within 14 days. Prove them right.', '{who} cree que lograrás tu primera victoria en 14 días. Demuéstrale que tiene razón.', '{who} croit que ta première victoire viendra d’ici 14 jours. Donne-lui raison.', '{who} glaubt an deinen ersten Sieg in den nächsten 14 Tagen. Zeig, dass es stimmt.', '{who}は、14日以内にあなたが最初の討伐を果たすと信じています。証明しましょう。', '{who} 님은 당신이 14일 안에 첫 처치를 해낼 것이라 믿습니다. 옳았음을 보여 주세요.', '{who} acredita que seu primeiro abate vem em até 14 dias. Mostre que é verdade.', '{who}: naniniwalang makukuha mo ang unang kill mo sa loob ng 14 araw. Patunayan mong tama sila.', '{who} crede che la tua prima uccisione arriverà entro 14 giorni. Dimostra che è vero.'],
  ],
  oath_fulfilled: [
    ['The oath is fulfilled', 'El juramento se cumplió', 'Le serment est tenu', 'Der Eid ist erfüllt', '誓いは果たされました', '맹세가 이루어졌습니다', 'O juramento foi cumprido', 'Natupad ang pangako', 'Il giuramento è compiuto'],
    ['{who} took their first kill. The Oathkeeper reward waits in Awakened.', '{who} logró su primera victoria. Tu recompensa por el juramento espera en Awakened.', '{who} a remporté sa première victoire. Ta récompense de serment t’attend dans Awakened.', '{who} hat den ersten Sieg geholt. Deine Eid-Belohnung wartet in Awakened.', '{who}が最初の討伐を果たしました。誓いの報酬がAwakenedで待っています。', '{who} 님이 첫 처치를 해냈습니다. 맹세의 보상이 Awakened에서 기다립니다.', '{who} conseguiu o primeiro abate. Sua recompensa pelo juramento espera no Awakened.', '{who}: nakuha na ang unang kill. Naghihintay sa Awakened ang reward mo.', '{who} ha ottenuto la prima uccisione. La ricompensa del giuramento ti aspetta in Awakened.'],
  ],
  tower_avenged: [
    ['You were avenged', 'Te vengaron', 'Vengeance accomplie', 'Du wurdest gerächt', '雪辱が果たされました', '설욕이 이루어졌습니다', 'Você foi vingado', 'Naipaghiganti ka', 'Sei stato vendicato'],
    ['{who} brought down Floor {n} in your name.', '{who} venció el Piso {n} en tu nombre.', '{who} a vaincu l’étage {n} en ton nom.', '{who} hat Etage {n} in deinem Namen bezwungen.', '{who}が、あなたに代わって第{n}層を突破しました。', '{who} 님이 당신을 대신해 {n}층을 돌파했습니다.', '{who} venceu o Andar {n} em seu nome.', '{who}: natalo ang Floor {n} para sa iyo.', '{who} ha superato il Piano {n} in tuo nome.'],
  ],
  worldgate_rally: [
    ['The Worldgate', 'El Portal del Mundo', 'Le Portail-Monde', 'Das Weltentor', 'ワールドゲート', '월드게이트', 'O Portal do Mundo', 'The Worldgate', 'Il Portale del Mondo'],
    ['{who} sounds the horn: the Worldgate is DOWN this week. Come collect your share.', '{who} toca el cuerno: el Portal del Mundo CAYÓ esta semana. Ven por tu parte.', '{who} sonne le cor : le Portail-Monde est TOMBÉ cette semaine. Viens chercher ta part.', '{who} bläst das Horn: Das Weltentor ist diese Woche GEFALLEN. Hol dir deinen Anteil.', '{who}の角笛：今週のワールドゲートは陥落しました。報酬を受け取りましょう。', '{who} 님의 뿔나팔: 이번 주 월드게이트가 무너졌습니다. 당신의 몫을 받으러 오세요.', '{who} toca a trompa: o Portal do Mundo CAIU esta semana. Venha buscar sua parte.', '{who}: BAGSAK na ang Worldgate ngayong linggo! Halika at kunin ang parte mo.', '{who} suona il corno: il Portale del Mondo è CADUTO questa settimana. Vieni a prendere la tua parte.'],
    ['{who} rallies you: the Worldgate is {n}% down. Every step, flight and hour of sleep is a strike.', '{who} te convoca: el Portal del Mundo ya perdió {n}%. Cada paso, tramo y hora de sueño es un golpe.', '{who} t’appelle : le Portail-Monde est abattu à {n} %. Chaque pas, étage et heure de sommeil est un coup.', '{who} ruft dich: Das Weltentor ist zu {n} % geschlagen. Jeder Schritt, jedes Stockwerk und jede Stunde Schlaf ist ein Treffer.', '{who}からの招集：ワールドゲートを{n}%削りました。歩数、階段、睡眠のすべてが一撃になります。', '{who} 님의 소집: 월드게이트를 {n}% 무너뜨렸습니다. 모든 걸음과 계단과 수면 시간이 일격이 됩니다.', '{who} convoca você: o Portal do Mundo já perdeu {n}%. Cada passo, lance de escada e hora de sono é um golpe.', '{who}: tinatawag ka! {n}% na ang bawas sa Worldgate. Bawat hakbang, hagdan at oras ng tulog ay isang tama.', '{who} ti chiama: il Portale del Mondo ha già perso il {n}%. Ogni passo, rampa e ora di sonno è un colpo.'],
    ['{who} rallies you: the Worldgate is {n}% down. Every verified step you walk is a strike.', '{who} te convoca: el Portal del Mundo ya perdió {n}%. Cada paso verificado es un golpe.', '{who} t’appelle : le Portail-Monde est abattu à {n} %. Chaque pas vérifié est un coup.', '{who} ruft dich: Das Weltentor ist zu {n} % geschlagen. Jeder bestätigte Schritt ist ein Treffer.', '{who}からの招集：ワールドゲートを{n}%削りました。確認された一歩一歩が、一撃になります。', '{who} 님의 소집: 월드게이트를 {n}% 무너뜨렸습니다. 인증된 모든 걸음이 일격이 됩니다.', '{who} convoca você: o Portal do Mundo já perdeu {n}%. Cada passo verificado é um golpe.', '{who}: tinatawag ka! {n}% na ang bawas sa Worldgate. Bawat verified na hakbang ay isang tama.', '{who} ti chiama: il Portale del Mondo ha già perso il {n}%. Ogni passo verificato è un colpo.'],
  ],
  pact_flame_risk: [
    ['The Pact Flame gutters', 'La Llama de Pacto se apaga', 'La Flamme de pacte vacille', 'Die Paktflamme flackert', '契りの炎が揺らいでいます', '서약의 불꽃이 흔들립니다', 'A Chama do Pacto vacila', 'Humihina ang Pact Flame', 'La Fiamma del Patto vacilla'],
    ['{n} days strong with {who} — the flame dies at midnight unless you enter a hunt together tonight.', 'Llevas {n} días con {who} — la llama se apaga a medianoche si no entran juntos a una cacería esta noche.', '{n} jours avec {who} — la flamme s’éteint à minuit si vous n’entrez pas ensemble dans une chasse ce soir.', '{n} Tage mit {who} – die Flamme erlischt um Mitternacht, wenn ihr heute Abend keine gemeinsame Jagd beginnt.', '{who}と{n}日連続。今夜いっしょに討伐を始めないと、炎は真夜中に消えてしまいます。', '{who} 님과 {n}일째입니다. 오늘 밤 함께 사냥에 들어가지 않으면 자정에 불꽃이 꺼집니다.', 'São {n} dias com {who} — a chama se apaga à meia-noite se vocês não entrarem juntos em uma caçada hoje.', '{n} araw na kayo ni {who} — mamamatay ang apoy sa hatinggabi kung hindi kayo papasok sa hunt nang magkasama ngayong gabi.', '{n} giorni con {who} — la fiamma si spegne a mezzanotte se stasera non entrate insieme in una caccia.'],
  ],
  update_reminder: [
    ['System Update', 'Actualización del Sistema', 'Mise à jour du système', 'System-Update', 'システム更新', '시스템 업데이트', 'Atualização do Sistema', 'May System Update', 'Aggiornamento del Sistema'],
    ['A new version has awakened — the App Store won’t update on its own.', 'Una nueva versión ha despertado — la App Store no se actualiza sola.', 'Une nouvelle version s’est éveillée — l’App Store ne la mettra pas à jour tout seul.', 'Eine neue Version ist erwacht – der App Store aktualisiert sie nicht von selbst.', '新しいバージョンが目覚めました。App Storeでは自動で更新されません。', '새 버전이 깨어났습니다. App Store는 저절로 업데이트하지 않습니다.', 'Uma nova versão despertou — a App Store não atualiza sozinha.', 'May bagong bersyon na — hindi kusang mag-a-update ang App Store.', 'Una nuova versione si è risvegliata — l’App Store non la aggiorna da solo.'],
  ],
  win_back: [
    ['The Gate remembers', 'El Portal recuerda', 'Le Portail se souvient', 'Das Tor erinnert sich', 'ゲートは覚えています', '게이트는 기억합니다', 'O Portal se lembra', 'Naaalala ka ng Gate', 'Il Portale ricorda'],
    ['Your hunts are waiting, {who}. One win tonight rekindles the climb.', 'Tus cacerías te esperan, {who}. Una victoria esta noche reaviva el ascenso.', 'Tes chasses t’attendent, {who}. Une victoire ce soir relance l’ascension.', 'Deine Jagden warten, {who}. Ein Sieg heute Abend entfacht den Aufstieg neu.', '{who}、討伐が待っています。今夜の1勝で、また登り始めましょう。', '{who} 님, 사냥이 기다립니다. 오늘 밤 한 번의 승리로 다시 오르기 시작하세요.', 'Suas caçadas esperam, {who}. Uma vitória hoje à noite reacende a subida.', 'Naghihintay ang mga hunt mo, {who}. Isang panalo ngayong gabi at tuloy ulit ang pag-akyat.', 'Le tue cacce ti aspettano, {who}. Una vittoria stasera riaccende la scalata.'],
    ['{who}. The System logged your absence and nothing else. One verified day closes it.', '{who}. El Sistema registró tu ausencia y nada más. Un día verificado la cierra.', '{who}. Le Système a noté ton absence, rien d’autre. Un jour vérifié suffit à l’effacer.', '{who}. Das System hat nur deine Abwesenheit vermerkt. Ein bestätigter Tag beendet sie.', '{who}、システムが記録したのは不在だけです。確認された1日で、それも終わります。', '{who} 님. 시스템이 기록한 것은 당신의 부재뿐입니다. 인증된 하루면 지워집니다.', '{who}. O Sistema registrou sua ausência e nada mais. Um dia verificado encerra isso.', '{who}. Pagkawala mo lang ang naitala ng System. Isang verified na araw at sarado na iyon.', '{who}. Il Sistema ha registrato la tua assenza e nient’altro. Un giorno verificato la chiude.'],
    ['Rank {rank} does not decay', 'El rango {rank} no se pierde', 'Le rang {rank} ne se perd pas', 'Rang {rank} verfällt nicht', '{rank}ランクは失われません', '{rank}랭크는 사라지지 않습니다', 'O rank {rank} não se perde', 'Hindi nababawasan ang Rank {rank}', 'Il rango {rank} non si perde'],
    ['The tower kept your floor, {who}. It will not keep it forever.', 'La torre guardó tu piso, {who}. No lo guardará para siempre.', 'La tour a gardé ton étage, {who}. Elle ne le gardera pas éternellement.', 'Der Turm hat deine Etage gehalten, {who}. Für immer tut er das nicht.', '{who}、塔はあなたの階層を残しています。いつまでも、とは限りません。', '{who} 님, 탑은 당신의 층을 남겨 두었습니다. 영원히는 아닙니다.', 'A torre guardou seu andar, {who}. Não vai guardar para sempre.', 'Itinabi ng tore ang floor mo, {who}. Hindi nito itatabi habambuhay.', 'La torre ha tenuto il tuo piano, {who}. Non lo terrà per sempre.'],
    ['A gate opened without you', 'Un portal se abrió sin ti', 'Un portail s’est ouvert sans toi', 'Ein Tor hat sich ohne dich geöffnet', 'あなた抜きでゲートが開きました', '당신 없이 게이트가 열렸습니다', 'Um portal se abriu sem você', 'May gate na bumukas nang wala ka', 'Un portale si è aperto senza di te'],
    ['A hidden gate has opened inside your first dungeon. Three commandments wait — the first is 4,000 steps.', 'Se abrió un portal oculto en tu primera mazmorra. Te esperan tres mandamientos — el primero son 4,000 pasos.', 'Un portail caché s’est ouvert dans ton premier donjon. Trois commandements t’attendent — le premier : 4 000 pas.', 'In deinem ersten Dungeon hat sich ein verborgenes Tor geöffnet. Drei Gebote warten – das erste: 4.000 Schritte.', '最初のダンジョンに隠されたゲートが開きました。三つの戒律が待っています。最初は4,000歩です。', '첫 던전 안에 숨겨진 게이트가 열렸습니다. 세 가지 계명이 기다립니다. 첫 번째는 4,000걸음입니다.', 'Um portal oculto se abriu na sua primeira masmorra. Três mandamentos esperam — o primeiro são 4.000 passos.', 'May nakatagong gate na bumukas sa una mong dungeon. Tatlong utos ang naghihintay — 4,000 hakbang ang una.', 'Un portale nascosto si è aperto nel tuo primo dungeon. Ti aspettano tre comandamenti — il primo: 4.000 passi.'],
  ],
  awakened_summit: [
    ['The {ord} Awakened', '{ord}', '{ord}', '{ord}', '{ord}', '{ord}', '{ord}', '{ord}', '{ord}'],
    ['{who} cleared floor 100 of the Ascent. No hunter had ever done it.', '{who} completó el piso 100 del Ascenso. Ningún cazador lo había logrado.', '{who} a réussi l’étage 100 de l’Ascension. Aucun chasseur ne l’avait jamais fait.', '{who} hat Etage 100 des Aufstiegs geschafft. Das war noch niemandem gelungen.', '{who}が覚醒の塔の第100層を突破しました。史上初の快挙です。', '{who} 님이 승천의 탑 100층을 돌파했습니다. 지금까지 해낸 헌터는 아무도 없었습니다.', '{who} concluiu o andar 100 da Ascensão. Nenhum caçador tinha conseguido.', '{who}: na-clear ang floor 100 ng Ascent. Wala pang hunter na nakagawa nito.', '{who} ha superato il piano 100 dell’Ascesa. Nessun cacciatore ci era mai riuscito.'],
    ['{who} cleared floor 100 of the Ascent. Only {n} hunters ever have.', '{who} completó el piso 100 del Ascenso. Solo {n} cazadores lo han logrado.', '{who} a réussi l’étage 100 de l’Ascension. Seuls {n} chasseurs l’ont fait.', '{who} hat Etage 100 des Aufstiegs geschafft. Das haben erst {n} Jäger erreicht.', '{who}が覚醒の塔の第100層を突破しました。達成したハンターは{n}人だけです。', '{who} 님이 승천의 탑 100층을 돌파했습니다. 해낸 헌터는 {n}명뿐입니다.', '{who} concluiu o andar 100 da Ascensão. Só {n} caçadores conseguiram.', '{who}: na-clear ang floor 100 ng Ascent. {n} hunter pa lang ang nakagawa nito.', '{who} ha superato il piano 100 dell’Ascesa. Ci sono riusciti solo {n} cacciatori.'],
  ],
};

const ORDINAL: readonly Said[] = [
  ['El Primer Despertado', 'Le Premier Éveillé', 'Der Erste Erwachte', '最初の覚醒者', '첫 번째 각성자', 'O Primeiro Despertado', 'Ang Unang Awakened', 'Il Primo Risvegliato'],
  ['El Segundo Despertado', 'Le Deuxième Éveillé', 'Der Zweite Erwachte', '第二の覚醒者', '두 번째 각성자', 'O Segundo Despertado', 'Ang Ikalawang Awakened', 'Il Secondo Risvegliato'],
  ['El Tercer Despertado', 'Le Troisième Éveillé', 'Der Dritte Erwachte', '第三の覚醒者', '세 번째 각성자', 'O Terceiro Despertado', 'Ang Ikatlong Awakened', 'Il Terzo Risvegliato'],
];

/** 40,000 is 40 000 in French and 40.000 in German and Portuguese; Spanish (Latin America), Japanese, Korean and Filipino write it as we do. */
function num(s: string, lang: PushLang): string {
  return lang === 'fr' ? s.replace(/,/g, '\u202f') : lang === 'de' || lang === 'pt' || lang === 'it' ? s.replace(/,/g, '.') : s;
}

/** What goes into a slot, in the hunter's language. null = not something we know how to say. */
function fill(slot: string, v: string, lang: PushLang, names?: readonly string[]): string | null {
  const c = COL[lang];
  const known = (s: string): string | undefined => (Object.prototype.hasOwnProperty.call(PUSH_NAMES, s) ? PUSH_NAMES[s]![c] : undefined);
  switch (slot) {
    case 'who': return known(v) ?? v;
    case 'others': return (names && names.length ? names : [v]).map((x) => known(x) ?? x).join([' y ', ' et ', ' und ', 'と', ', ', ' e ', ' at ', ' e '][c]!);
    case 'boss': case 'cry': case 'unit': return known(v) ?? null;
    case 'goal': {   // "40,000 steps" / "40,000 steps and 50 flights"
      const m = /^([\d,]+) steps(?: and ([\d,]+) flights)?$/.exec(v);
      if (!m) return null;
      const steps = num(m[1]!, lang) + [' pasos', ' pas', ' Schritte', '歩', '걸음', ' passos', ' hakbang', ' passi'][c]!;
      return m[2] ? steps + [' y ', ' et ', ' und ', 'と', '과 ', ' e ', ' at ', ' e '][c]! + num(m[2], lang) + [' tramos', ' étages', ' Stockwerke', '階分', '층', ' lances', ' hagdan', ' rampe'][c]! : steps;
    }
    case 'ord': {   // the Hall's place: "Third", "21st"
      for (let n = 1; n <= 9999; n++) {
        if (awakenedWord(n) !== v) continue;
        return ORDINAL[n - 1]?.[c] ?? [`El Despertado n.º ${n}`, `L’Éveillé n° ${n}`, `Der ${n}. Erwachte`, `${n}人目の覚醒者`, `${n}번째 각성자`, `O ${n}º Despertado`, `Ang Ika-${n} na Awakened`, `Il ${n}º Risvegliato`][c]!;
      }
      return null;
    }
    default: return /^[\d,]+$/.test(v) ? num(v, lang) : slot === 'rank' && /^[A-Z+]{1,8}$/i.test(v) ? v : null;   // n m h rank
  }
}

const compiled = new Map<Row, { re: RegExp; slots: string[] }>();
function pattern(row: Row): { re: RegExp; slots: string[] } {
  let p = compiled.get(row);
  if (!p) {
    const slots: string[] = [];
    const src = row[0].split(/(\{\w+\})/).map((s) => {
      const m = /^\{(\w+)\}$/.exec(s);
      if (!m) return s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
      slots.push(m[1]!);
      return '([\\s\\S]+?)';
    }).join('');
    p = { re: new RegExp('^' + src + '$'), slots };
    compiled.set(row, p);
  }
  return p;
}

/** Korean: "게이트 3(으)로" is "게이트 3으로", "게이트 2로". A number is read aloud: 1, 7 and 8 end in ㄹ. */
function particle(s: string, lang: PushLang): string {
  return lang === 'ko' ? s.replace(/(\d)\(으\)로/g, (_, c: string) => c + ('036'.includes(c) ? '으로' : '로')) : s;
}

function say(rows: readonly Row[], text: string, lang: PushLang, names?: readonly string[]): string | null {
  for (const row of rows) {
    const { re, slots } = pattern(row);
    const m = re.exec(text);
    if (!m) continue;
    const parts: Record<string, string> = {};
    let ok = true;
    slots.forEach((s, i) => { const v = fill(s, m[i + 1]!, lang, names); if (v === null) ok = false; else parts[s] = v; });
    if (ok) return particle(row[COL[lang] + 1]!.replace(/\{(\w+)\}/g, (_, s: string) => parts[s] ?? ''), lang);
  }
  return null;
}

/** The message in `lang`, or the same English message when any part of it is not in the table. */
export function pushInLang<T extends { title: string; body: string; type: string; names?: readonly string[] }>(notif: T, lang: string | null | undefined): T {
  if (!lang || !Object.prototype.hasOwnProperty.call(COL, lang) || !Object.prototype.hasOwnProperty.call(PUSH_ROWS, notif.type)) return notif;
  const rows = PUSH_ROWS[notif.type]!;
  const title = say(rows, notif.title, lang as PushLang);
  const body = say(rows, notif.body, lang as PushLang, notif.names);
  return title === null || body === null ? notif : { ...notif, title, body };
}
