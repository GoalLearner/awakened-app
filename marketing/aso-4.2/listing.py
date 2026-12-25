# listing.py — App Store text for every language, checked against Apple's limits. Writes out/listing.json.
#   python marketing/aso-4.2/listing.py
# 2026-12-24. Words come from Apple's own search suggestions per country (C:/dev/awakened-aso/data/hints-*.json) and the
# top-10 strength check (comp-{jp,fr,de,mx}.json, all complete; Spain itself was not checked, it follows Mexico).
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
L = {}

L['ja'] = dict(
    label='Japanese', where='Japan',
    name='Awakened: 歩いてレベルアップ 歩数計RPG',
    subtitle='散歩・筋トレ・運動でボスを倒す育成ゲーム',
    keywords='万歩計,ウォーキング,フィットネス,歩く,歩数,育てる,自分,ターン制,ダンジョン,アニメ,冒険,協力,友達,レベル上げ,階段,睡眠,健康,ジム,バトル,歩数計ゲーム,筋トレゲーム,rpgゲーム',
    promo='今日2,000歩あるいて、最初のボスを倒そう。歩数・階段・運動・睡眠でランクはEからSへ。友達と共闘し、全105層の塔を登れ。',
    description="""歩いた分だけ、強くなる。

Awakenedは、毎日の歩数でボスを倒すフィットネスRPGです。Appleヘルスケアに記録された歩数・階段・ワークアウト・睡眠が、そのまま攻撃になります。ボスを倒すたびにランクが上がり、EからSを目指します。

まずは2,000歩。今日、最初のボスを倒せます。

完全無料。サブスクリプションもアプリ内課金もありません。

■ 遊び方
1. ヘルスケアへのアクセスを許可。歩数、階段、カロリー、睡眠、ワークアウトが自動で反映されます。
2. ボスの条件を達成すると討伐完了。XP、ソウル、遺物が手に入ります。
3. 鍛える能力を選択。力、防御、速さ、または3つすべて。
4. EランクからS+ランクへ。

数えるのはヘルスケアに記録された数値だけ。手入力の数値は対象外です。

■ 覚醒の塔
全105層のターン制バトル。敵の次の動きを読み、技で応え、奥義を放て。鍛えた能力と装備した遺物が、あなたの強さになります。

■ 友達と共闘
・友達と、または自動で組まれた相手と挑む毎日の共闘討伐
・全員の歩数が必要な2人・3人用のボス
・世界中のハンターが毎週挑む巨大ボス「ワールドゲート」
・4〜6人のレイド

■ 競う
・毎週更新の歩数ランキング
・塔の最高到達層ランキング

■ よくある質問
Apple Watchは必要？
いいえ。iPhoneだけで歩数と階段を記録できます。睡眠は、ウォッチやリング、睡眠アプリなどがヘルスケアに記録したものを使います。

ひとりでも遊べる？
はい。ひとり用のボスも塔も、ひとりで遊べます。

日本語、英語、スペイン語、フランス語、ドイツ語に対応。""",
    new="""日本語に対応しました。

・ゲーム全体が日本語で遊べます。iPhoneの言語に合わせて自動で切り替わり、設定からいつでも変更できます。
・1日の目標歩数を自分で決められます。達成するとボーナスXP。今週の歩数はグラフで見られます。
・スペイン語、フランス語、ドイツ語にも対応。どの言語のハンターとも、同じ世界で遊べます。
・掲示板の投稿をワンタップで翻訳。自動翻訳をオンにすると、すべての投稿を自分の言語で読めます（iOS 18以降）。
・はじめたその日に、最初の共闘相手が見つかるようになりました。
・覚醒の塔に新しい音楽を追加しました。""")

L['fr'] = dict(
    label='French', where='France, Belgium, Switzerland (and paste the same into French (Canada))',
    name='Awakened: RPG Fitness & Marche',
    subtitle='Compteur de pas, jeu de boss',
    keywords='podometre,leveling,musculation,sport,anime,donjon,aventure,niveau,amis,defi,marcher,coop,salle,tour',
    promo='Fais 2 000 pas et bats ton premier boss dès aujourd’hui. Pas, étages, sport et sommeil font monter ton rang de E à S. Chasse entre amis et grimpe la tour.',
    description="""PLUS TU MARCHES, PLUS TU DEVIENS FORT.

Awakened est un RPG fitness où tes pas battent les boss. Tes vrais pas, étages, entraînements et heures de sommeil, lus dans Apple Santé, deviennent tes attaques. Chaque boss vaincu fait monter ton rang, de E à S.

Commence par 2 000 pas : ton premier boss peut tomber aujourd’hui.

Gratuit. Sans abonnement et sans achats intégrés.

COMMENT ÇA MARCHE
1. Autorise Apple Santé. Pas, étages, calories actives, sommeil et entraînements comptent tout seuls.
2. Atteins l’objectif d’un boss et il est vaincu. Tu gagnes de l’XP, des âmes et des reliques.
3. Choisis ce que tu entraînes : Force, Défense, Vitesse, ou les trois.
4. Monte du rang E au rang S+.

Seul ce qu’Apple Santé a enregistré compte. Les chiffres saisis à la main sont ignorés.

L’ASCENSION
Une tour de 105 étages et des combats au tour par tour. Lis le prochain coup de l’ennemi, réponds, puis lance ton ultime. Ton entraînement et tes reliques font ta force.

CHASSE ENTRE AMIS
• Une chasse coop chaque jour, avec un ami ou un partenaire trouvé pour toi
• Des boss à deux et à trois où chacun doit marcher
• Le Portail-Monde : un boss géant que le monde entier affronte chaque semaine
• Des raids de quatre à six

COMPARE-TOI
• Un classement de pas remis à zéro chaque semaine
• Le classement de l’étage le plus haut

QUESTIONS
Faut-il une Apple Watch ?
Non. L’iPhone compte déjà les pas et les étages. Le sommeil vient de ce qui l’enregistre dans Apple Santé : une montre, une bague ou une app de sommeil.

Est-ce un podomètre ?
Oui, et un jeu. Awakened lit les pas que ton iPhone enregistre déjà et transforme ta journée en combats.

Peut-on jouer seul ?
Oui. Les boss en solo et toute la tour se jouent sans personne.

Disponible en français, anglais, espagnol, allemand et japonais.""",
    new="""Awakened parle français.

• Tout le jeu est en français. Il suit la langue de ton iPhone, et tu peux en changer dans les réglages.
• Fixe ton propre objectif de pas par jour. L’atteindre rapporte de l’XP en plus, et un graphique montre ta semaine.
• Aussi en espagnol, en allemand et en japonais. Tout le monde joue dans le même monde.
• Traduis un message du forum d’un simple toucher, ou active la traduction auto pour tout lire dans ta langue (iOS 18 ou plus).
• Les nouveaux chasseurs trouvent un premier partenaire de coop dès le premier jour.
• De nouvelles musiques dans l’Ascension.""")

L['de'] = dict(
    label='German', where='Germany, Austria, Switzerland',
    name='Awakened: Fitness RPG Spiel',
    subtitle='Schrittzähler & Bosskämpfe',
    keywords='schritte,gehen,spazieren,sammeln,rundenbasiert,level,up,life,leveling,challenge,anime,treppen,koop',
    promo='Geh 2.000 Schritte und besiege heute deinen ersten Boss. Schritte, Treppen, Training und Schlaf heben deinen Rang von E bis S. Jage mit Freunden.',
    description="""JE MEHR DU GEHST, DESTO STÄRKER WIRST DU.

Awakened ist ein Fitness-RPG, in dem deine Schritte Bosse besiegen. Deine echten Schritte, Stockwerke, Trainings und dein Schlaf aus Apple Health werden zu Angriffen. Jeder besiegte Boss hebt deinen Rang, von E bis S.

Fang mit 2.000 Schritten an: Deinen ersten Boss kannst du noch heute besiegen.

Kostenlos. Kein Abo und keine In-App-Käufe.

SO FUNKTIONIERT ES
1. Erlaube Apple Health. Schritte, Stockwerke, aktive Kalorien, Schlaf und Trainings zählen von selbst.
2. Erreiche das Ziel eines Bosses und er ist besiegt. Du bekommst XP, Seelen und Relikte.
3. Wähle, was du trainierst: Stärke, Abwehr, Tempo oder alle drei.
4. Steig von Rang E bis Rang S+ auf.

Es zählt nur, was Apple Health aufgezeichnet hat. Von Hand eingetragene Werte zählen nicht.

DER AUFSTIEG
Ein Turm mit 105 Etagen und rundenbasierten Kämpfen. Lies den nächsten Zug des Gegners, antworte und setz deine Ultimate ein. Dein Training und deine Relikte machen dich stark.

JAGE MIT FREUNDEN
• Jeden Tag eine Koop-Jagd, mit einem Freund oder einem Partner, der für dich gefunden wird
• Bosse für zwei und drei, bei denen jeder gehen muss
• Das Weltentor: ein riesiger Boss, gegen den jede Woche die ganze Welt kämpft
• Raids für vier bis sechs

MISS DICH
• Eine Schritte-Rangliste, die jede Woche neu beginnt
• Die Rangliste der höchsten Etage

FRAGEN
Brauche ich eine Apple Watch?
Nein. Das iPhone zählt Schritte und Stockwerke von selbst. Der Schlaf kommt von dem, was ihn in Apple Health aufzeichnet: eine Uhr, ein Ring oder eine Schlaf-App.

Ist das ein Schrittzähler?
Ja, und ein Spiel. Awakened liest die Schritte, die dein iPhone ohnehin aufzeichnet, und macht aus deinem Tag Bosskämpfe.

Kann ich allein spielen?
Ja. Die Solo-Bosse und der ganze Turm gehen allein.

Auf Deutsch, Englisch, Spanisch, Französisch und Japanisch.""",
    new="""Awakened spricht Deutsch.

• Das ganze Spiel ist auf Deutsch. Es folgt der Sprache deines iPhones, und du kannst sie in den Einstellungen ändern.
• Setz dir dein eigenes Schrittziel für den Tag. Erreichst du es, gibt es Bonus-XP, und ein Diagramm zeigt deine Woche.
• Auch auf Spanisch, Französisch und Japanisch. Alle spielen in derselben Welt.
• Übersetze Beiträge im Forum mit einem Tipp, oder schalte die Auto-Übersetzung ein und lies alles in deiner Sprache (ab iOS 18).
• Neue Jäger finden schon am ersten Tag einen Koop-Partner.
• Neue Musik im Aufstieg.""")

ES_DESC = """MIENTRAS MÁS CAMINAS, MÁS FUERTE TE VUELVES.

Awakened es un RPG fitness donde tus pasos vencen a los jefes. Tus pasos, escaleras, entrenamientos y sueño reales de Apple Salud se convierten en ataques. Cada jefe vencido sube tu rango, de E a S.

Empieza con 2,000 pasos: puedes vencer a tu primer jefe hoy.

Gratis. Sin suscripción y sin compras dentro de la app.

CÓMO FUNCIONA
1. Permite Apple Salud. Pasos, pisos, calorías activas, sueño y entrenamientos cuentan solos.
2. Llega a la meta de un jefe y queda vencido. Ganas XP, almas y reliquias.
3. Elige qué entrenas: Fuerza, Defensa, Velocidad o las tres.
4. Sube del rango E al S+.

Solo cuenta lo que registró Apple Salud. Los números escritos a mano no cuentan.

EL ASCENSO
Una torre de 105 pisos con combates por turnos. Lee el siguiente movimiento del enemigo, respóndelo y lanza tu definitiva. Tu entrenamiento y tus reliquias deciden tu fuerza.

CAZA CON AMIGOS
• Una cacería cooperativa cada día, con un amigo o con una pareja que buscamos por ti
• Jefes para dos y para tres donde todos tienen que caminar
• El Portal del Mundo: un jefe gigante que todo el mundo enfrenta cada semana
• Incursiones de cuatro a seis

COMPITE
• Una tabla de pasos que se reinicia cada semana
• La tabla del piso más alto

PREGUNTAS
¿Necesito un Apple Watch?
No. El iPhone cuenta pasos y pisos solo. El sueño viene de lo que lo registre en Apple Salud: un reloj, un anillo o una app de sueño.

¿Es un contador de pasos?
Sí, y un juego. Awakened lee los pasos que tu iPhone ya registra y convierte tu día en peleas contra jefes.

¿Puedo jugar solo?
Sí. Los jefes en solitario y toda la torre se juegan sin nadie más.

En español, inglés, francés, alemán y japonés."""
ES_NEW = """Awakened ahora habla español.

• Todo el juego está en español. Sigue el idioma de tu iPhone y puedes cambiarlo en los ajustes.
• Fija tu propia meta de pasos al día. Alcanzarla da XP extra, y una gráfica muestra tu semana.
• También en francés, alemán y japonés. Todos juegan en el mismo mundo.
• Traduce las publicaciones de la comunidad con un toque, o activa Autotraducir y léelas todas en tu idioma (iOS 18 o posterior).
• Los cazadores nuevos encuentran a su primera pareja de cacería desde el primer día.
• Nueva música en El Ascenso."""
ES_PROMO = 'Camina 2,000 pasos y vence a tu primer jefe hoy. Tus pasos, escaleras, entrenamientos y sueño suben tu rango de E a S. Caza con amigos y sube la torre.'

L['es-MX'] = dict(
    label='Spanish (Mexico)', where='All of Latin America. Also searched in the United States',
    name='Awakened: Juego de Caminar RPG',
    subtitle='Contador de Pasos y Fitness',
    keywords='podometro,subir,nivel,mazmorras,turnos,reto,amigos,gym,gimnasio,leveling,anime,battle,game,jefes',
    promo=ES_PROMO, description=ES_DESC, new=ES_NEW)
L['es-ES'] = dict(
    label='Spanish (Spain)', where='Spain (new page)',
    name='Awakened: Juego de Caminar RPG',
    subtitle='Contador de Pasos y Fitness',
    keywords='podometro,andar,subir,nivel,mazmorras,turnos,reto,amigos,gym,gimnasio,leveling,anime,jefes,calorias',
    promo=ES_PROMO.replace('2,000', '2.000'), description=ES_DESC.replace('2,000', '2.000').replace('MIENTRAS MÁS CAMINAS', 'CUANTO MÁS CAMINAS'), new=ES_NEW)

EN_NEW = """Set your own daily step goal.

• Pick your number of steps. Reaching it pays bonus XP, and a graph shows your week, day by day.
• Awakened now speaks five languages: English, Spanish, Japanese, French and German. It follows your iPhone's language, and you can change it in Settings.
• Everyone still plays in the same world, whatever language they read.
• Translate a Community post with one tap, or turn on Auto-translate and read them all in your language (iOS 18 or later).
• New hunters are matched with a first co-op partner on day one.
• New music in the Ascent."""
EN = dict(
    promo='Walk 2,000 steps and beat your first boss tonight. Your steps, stairs, workouts and sleep raise your rank from E to S. Hunt with friends and climb the tower.',
    description='(keep the English description that is live now)', new=EN_NEW)
L['en-US'] = dict(label='English (U.S.)', where='United States. Also searched in Japan',
    name='Awakened: Fitness Walking RPG', subtitle='Step Counter & Boss Battles',
    keywords='game,gamified,leveling,level,up,life,gym,workout,tracker,friends,challenge,pedometer,rank,anime,walk', **EN)
L['en-GB'] = dict(label='English (U.K.)', where='United Kingdom. Also searched in France, Germany, Spain and Latin America',
    name='Awakened: Fitness Walking RPG', subtitle='Step Counter & Boss Battles',
    keywords='pedometer,leveling,level,up,life,game,workout,gym,challenge,friends,tracker,anime,dungeon,turn,based', **EN)

LIM = dict(name=30, subtitle=30, keywords=100, promo=170, description=4000, new=4000)
BAN = re.compile(r'\b(fell|felled|habit\w*|vow\w*|solo leveling|h[aá]bito\w*|gewohnheit\w*)\b|習慣|俺だけ', re.I)
bad = 0
for k, d in L.items():
    for f, m in LIM.items():
        if len(d[f]) > m: bad += 1; print('TOO LONG', k, f, len(d[f]), '/', m)
        if BAN.search(d[f]): bad += 1; print('BANNED', k, f, BAN.search(d[f]).group(0))
    kw = d['keywords'].split(',')
    if len(set(kw)) != len(kw) or ', ' in d['keywords']: bad += 1; print('KEYWORDS repeated or spaced', k)
    head = set(re.split(r'[^\w]+', (d['name'] + ' ' + d['subtitle']).lower()))
    dup = [w for w in kw if w.lower() in head]
    if dup: bad += 1; print('ALREADY IN NAME/SUBTITLE', k, dup)
    print(k.ljust(6), 'name', len(d['name']), '| subtitle', len(d['subtitle']), '| keywords', len(d['keywords']), '| promo', len(d['promo']), '| description', len(d['description']))
os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
json.dump(L, open(os.path.join(HERE, 'out', 'listing.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
sys.exit(1 if bad else 0)
