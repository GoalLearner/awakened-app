# listing.py — the 4.0 App Store text, every locale, in one place. Checks Apple's limits and writes
#   marketing/app-store-4.0.0-fields.txt, marketing/app-store-description-4.0.0.txt, marketing/app-store-notes-4.0.0.txt
#   and out/listing.json (read by the owner's report page).
#   python marketing/aso-4.0/listing.py
# 2026-12-02. The English fields come from the search test in this folder's README (score 37.8 vs 18.6 live).
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
MKT = os.path.dirname(HERE)

EN_DESC = """AWAKENED: A WALKING RPG WHERE YOUR STEPS BEAT THE BOSSES

Awakened is a walking RPG and step counter game for iPhone. Your real steps, stairs, workouts and sleep from Apple Health beat the bosses, and every boss you beat raises your rank from E to S.

Walk 2,000 steps and your first boss is beaten tonight.

WHO IT'S FOR
• Anyone who walks, trains or takes the stairs and wants it to count for something
• People who quit plain pedometers because a number alone felt like nothing
• Friends who want to keep each other moving
• RPG and anime fans who like ranks, loot and boss fights

HOW IT WORKS
1. Allow Apple Health. Steps, flights, active calories, sleep and workouts count by themselves.
2. Reach a boss's number and it is beaten, with XP, souls and relics to claim.
3. Choose what your wins train: Strength, Defense, Speed, or all three.
4. Climb from E rank to S+.

Bosses, hunts and leaderboards count only what Apple Health recorded. Numbers typed in by hand are left out.

BOSSES THAT ASK FOR REAL DAYS
Every boss asks for something real: 2,000 steps a day at E up to 7,000 at S, a full night's sleep, a workout, a few flights of stairs. Two- and three-day bosses count totals, so one slow day can be made up. Weekly bosses ask for your whole week.

THE ASCENT
A tower of turn-based fights. Read what the foe is about to do, answer it, fill your Surge and unleash an ultimate. What you have trained and the relics you wear decide how strong you are. Clear floor 100 and two more wait above it: two bosses at once, then a three-headed dragon.

HUNT TOGETHER
• A daily duo hunt with a friend, or a partner matched to you
• Duo and trio bosses where every hunter has to bring their share
• Pact Flames that grow every day you both show up
• The Worldgate: one giant boss the whole world fights each week with steps, flights and sleep
• Raids for teams of four to six

COMPETE
• A weekly Steps leaderboard that resets every Sunday
• The 100K Step Club and the raid Hall of Fame
• The Highest Floor board for the Ascent

YOUR DAYS
• Every boss your day can beat, on one screen
• A day streak that allows one day off a week
• A ledger of every week, month and year
• A morning briefing with yesterday's steps, flights, calories and sleep

QUESTIONS
Is it a step counter?
Yes, and a game. Awakened reads the steps your iPhone or watch already records in Apple Health and turns each day into boss fights.

Do I need an Apple Watch?
No. An iPhone counts steps and flights by itself, and there are bosses for them at every rank. Sleep comes from whatever records it in Apple Health, such as a watch, a ring or a sleep app.

Will my watch, ring or band count?
Most do, if their app writes to Apple Health. The device with the most steps that day counts. Devices are never added together.

Can I play alone?
Yes. Solo bosses, the Ascent and the boards need no one else.

I had habits here. Where are they?
Saved. Habits no longer earn XP, and everything you earned with them is still yours: rank, levels, souls, relics and streak.

Free to play."""

EN_NEW = """The whole game runs on your hunts now.

• Hunts pay XP: every boss you beat raises your rank. The harder the boss, the more it pays, and a boss far below you pays less.
• Choose what to train: Strength, Defense, Speed, or all three evenly. Your wins grow the one you pick.
• The Hunts tab: your steps, flights, calories, sleep and workouts, with every boss they beat standing on the road.
• The steps road now runs to S: three new bosses at 5,000, 6,000 and 7,000 steps.
• Three stats: Strength, Defense and Speed. Relics and sets read the same way. No level went down.
• Your streak: a day counts when you win a hunt, and one day off a week is fine. Perfect Days carried over.
• A new Ledger: every week, month and year of what you walked, climbed, slept and won.
• Thirteen new achievements for hunts, steps, flights, sleep and training.
• Your last 14 days of boss wins are paid when you update.
• Habits are gone. Your habit history is saved, and everything you earned is still yours."""

EN = {
    'name': 'Awakened: Fitness Walking RPG',
    'subtitle': 'Step Counter & Boss Battles',
    'keywords': 'game,gamify,life,gym,tracker,friends,habit,challenge,workout,quest,real,gamified,walk,up,rank,level',
    'promo': 'Walk 2,000 steps and beat your first boss tonight. Your steps, stairs, workouts and sleep raise your rank from E to S. Hunt with friends and climb the tower.',
    'description': EN_DESC,
    'whatsnew': EN_NEW,
}

ES_DESC = """AWAKENED: EL RPG DONDE TUS PASOS VENCEN A LOS JEFES

Awakened es un juego de caminar y un contador de pasos para iPhone. Tus pasos, escaleras, entrenamientos y sueño reales de Apple Health vencen a los jefes, y cada jefe que vences sube tu rango de E a S.

Camina 2,000 pasos y vence a tu primer jefe hoy.

CÓMO FUNCIONA
1. Permite Apple Health. Pasos, pisos, calorías activas, sueño y entrenamientos cuentan solos.
2. Llega al número de un jefe y queda vencido, con XP, almas y reliquias.
3. Elige qué entrenan tus victorias: Fuerza, Defensa, Velocidad o las tres.
4. Sube del rango E al S+.

Solo cuenta lo que registró Apple Health. Los números escritos a mano no cuentan.

LA TORRE
Combates por turnos. Lee el siguiente movimiento del enemigo, respóndelo, llena tu Surge y lanza tu ataque definitivo. Tu entrenamiento y tus reliquias deciden tu fuerza.

CAZA CON AMIGOS
• Cacerías en dúo y en trío
• El Worldgate: un jefe gigante que todo el mundo enfrenta cada semana
• Raids para equipos de cuatro a seis

COMPITE
• Tabla semanal de pasos
• La tabla del piso más alto de la torre

¿Necesito un Apple Watch?
No. El iPhone cuenta pasos y pisos solo.

La app está en inglés.

Gratis para jugar."""

ES_NEW = """Awakened 4.0: ahora todo el juego funciona con tus cacerías.

• Cada jefe que vences da XP y sube tu rango.
• Elige qué entrenar: Fuerza, Defensa, Velocidad o las tres.
• La pestaña Hunts: tus pasos, pisos, calorías, sueño y entrenamientos, con cada jefe en el camino.
• El camino de pasos llega a S: tres jefes nuevos de 5,000, 6,000 y 7,000 pasos.
• Un nuevo Ledger de cada semana, mes y año.
• Los hábitos se fueron. Tu historial está guardado y todo lo que ganaste sigue siendo tuyo."""

ES = {
    'name': 'Awakened: Juego de Caminar RPG',
    'subtitle': 'Contador de Pasos y Batallas',
    # Spanish first; the English words reach US searches the English listing cannot (the US store reads es-MX too)
    'keywords': 'podometro,cuenta,ejercicio,amigos,nivel,rango,reto,tower,game,pedometer,fitness,leveling,anime,step',
    'promo': 'Camina 2,000 pasos y vence a tu primer jefe hoy. Tus pasos, escaleras, entrenamientos y sueño suben tu rango de E a S. Caza con amigos y sube la torre.',
    'description': ES_DESC,
    'whatsnew': ES_NEW,
}

NB_DESC = """AWAKENED: ET GÅ-RPG DER SKRITTENE DINE SLÅR BOSSENE

Awakened er et gåspill og en skritteller for iPhone. Dine ekte skritt, trapper, treningsøkter og søvn fra Apple Health slår bossene, og hver boss du slår, løfter rangen din fra E til S.

Gå 2 000 skritt, og du slår din første boss i kveld.

SLIK FUNGERER DET
1. Gi tilgang til Apple Health. Skritt, etasjer, aktive kalorier, søvn og treningsøkter teller av seg selv.
2. Nå bossens tall, så er den slått, med XP, sjeler og relikvier.
3. Velg hva seirene dine trener: Styrke, Forsvar, Fart eller alle tre.
4. Klatre fra rang E til S+.

Bare det Apple Health har registrert, teller. Tall som er skrevet inn for hånd, teller ikke.

TÅRNET
Turbaserte kamper. Les fiendens neste trekk, svar på det, fyll Surge og slipp løs et superangrep. Treningen og relikviene dine avgjør hvor sterk du er.

JAKT SAMMEN
• Jakt i par og i trio med venner
• Worldgate: én kjempeboss hele verden kjemper mot hver uke
• Raid for lag på fire til seks

KONKURRER
• Ukentlig skrittliste
• Listen over høyeste etasje i tårnet

Trenger jeg Apple Watch?
Nei. iPhone teller skritt og etasjer av seg selv.

Appen er på engelsk.

Gratis å spille."""

NB_NEW = """Awakened 4.0: hele spillet går nå på jaktene dine.

• Hver boss du slår, gir XP og løfter rangen din.
• Velg hva du trener: Styrke, Forsvar, Fart eller alle tre.
• Hunts-fanen: skritt, etasjer, kalorier, søvn og trening, med hver boss langs veien.
• Skrittveien når S: tre nye bosser på 5 000, 6 000 og 7 000 skritt.
• En ny Ledger for hver uke, måned og år.
• Vanene er borte. Historikken din er lagret, og alt du har tjent, er fortsatt ditt."""

NB = {
    'name': 'Awakened: Skritteller RPG',
    'subtitle': 'Gåspill med bosskamper',
    'keywords': 'skritt,gå,gåtur,turgåing,trening,spill,venner,nivå,rang,anime,søvn,trapper,helse,utfordring,teller',
    'promo': 'Gå 2 000 skritt og slå din første boss i kveld. Skritt, trapper, trening og søvn løfter rangen din fra E til S. Jakt med venner og klatre i tårnet.',
    'description': NB_DESC,
    'whatsnew': NB_NEW,
}

JA_DESC = """AWAKENED：歩いてボスを倒すウォーキングRPG

Awakenedは、iPhone向けのウォーキングRPG兼歩数計ゲームです。Apple Healthに記録された実際の歩数・階段・ワークアウト・睡眠でボスを倒し、倒すたびにランクがEからSへ上がります。

今日2,000歩あるけば、最初のボスを倒せます。

遊び方
1. Apple Healthへのアクセスを許可。歩数、上った階数、アクティブカロリー、睡眠、ワークアウトが自動で反映されます。
2. ボスの目標に届けば撃破。XP、ソウル、レリックが手に入ります。
3. 勝利で鍛える能力を選択：筋力、防御、スピード、または3つすべて。
4. ランクEからS+を目指そう。

Apple Healthに記録された数値だけが対象です。手入力の数値は含まれません。

塔（The Ascent）
ターン制バトル。敵の次の行動を読んで対応し、サージをためて必殺技を放とう。鍛えた能力と装備したレリックが強さを決めます。

仲間と狩る
・フレンドとのデュオ・トリオ狩り
・ワールドゲート：世界中のハンターが毎週挑む巨大ボス
・4〜6人のレイド

競う
・毎週の歩数ランキング
・塔の最高到達階ランキング

Apple Watchは必要？
いいえ。iPhoneだけで歩数と階数を記録できます。

アプリは英語表示です。

基本プレイ無料。"""

JA_NEW = """Awakened 4.0：ゲームのすべてが狩りで進むようになりました。

・ボスを倒すとXPが入り、ランクが上がります。
・鍛える能力を選択：筋力、防御、スピード、または3つすべて。
・Huntsタブ：歩数、階数、カロリー、睡眠、ワークアウトと、その道に立つボスを一画面で。
・歩数の道がSランクまで：5,000歩、6,000歩、7,000歩の新ボス3体。
・新しいLedger：毎週・毎月・毎年の記録。
・習慣機能は終了しました。履歴は保存され、獲得したものはすべてそのままです。"""

JA = {
    'name': 'Awakened: 歩いて戦う歩数計RPG',
    'subtitle': 'ウォーキングでボスを倒す万歩計ゲーム',
    'keywords': '歩数計ゲーム,ウォーキングゲーム,散歩,運動,筋トレ,フィットネス,レベルアップ,ランク,バトル,友達,睡眠,階段,アニメ,冒険,ダンジョン,タワー,ボス戦,ターン制,協力,育成,レイド',
    'promo': '今日2,000歩あるいて最初のボスを倒そう。歩数・階段・運動・睡眠でランクがEからSへ。仲間と狩りに出て、塔を登ろう。',
    'description': JA_DESC,
    'whatsnew': JA_NEW,
}

EVENT = {
    'name': 'Your Steps Now Beat Bosses',
    'short': 'Walk 2,000 steps. Beat your first boss tonight.',
    'long': 'Awakened 4.0 turns your steps, stairs and sleep into boss fights. Every win raises your rank, and new bosses wait at S.',
    'badge': 'Major Update',
    'purpose': 'Appropriate for all users',
    'priority': 'High',
}

LIMITS = {'name': 30, 'subtitle': 30, 'keywords': 100, 'promo': 170, 'description': 4000, 'whatsnew': 4000}
EV_LIMITS = {'name': 30, 'short': 50, 'long': 120}
LOCALES = [('en-US (also en-GB, en-AU, en-CA)', EN), ('es-MX', ES), ('nb', NB), ('ja', JA)]
BANNED = re.compile(r'\b(fell|felled|fallen|cheap|discount|sale|price|\$|android|habitica|fitbit|strava|pokemon|pikmin)\b', re.I)


def toks(s):
    return [w for w in re.split(r'[^\wÀ-ÿ]+', s.lower()) if w]


problems = []
for label, L in LOCALES:
    for k, lim in LIMITS.items():
        n = len(L[k])
        if n > lim: problems.append(f'{label} {k} {n} > {lim}')
        if BANNED.search(L[k]) and not (k == 'description' and 'Free to play' in L[k] and not BANNED.search(L[k].replace('Free to play', ''))):
            problems.append(f'{label} {k} has a banned word: {BANNED.search(L[k]).group(0)}')
    if ' ' in L['keywords'] and label.startswith('en'): problems.append(label + ' keywords have spaces')
    kw = L['keywords'].split(',')
    if len(set(kw)) != len(kw): problems.append(label + ' repeats a keyword')
    ns = set(toks(L['name']) + toks(L['subtitle']))
    dup = [w for w in kw if w in ns]
    if dup: problems.append(f'{label} keywords repeat name/subtitle words: {dup}')
for k, lim in EV_LIMITS.items():
    if len(EVENT[k]) > lim: problems.append(f'event {k} {len(EVENT[k])} > {lim}')

for label, L in LOCALES:
    print(label)
    for k in LIMITS: print(f'  {k:12} {len(L[k]):5} / {LIMITS[k]}')
print('event', {k: len(EVENT[k]) for k in EV_LIMITS})
if problems:
    print('\nPROBLEMS:\n  ' + '\n  '.join(problems)); sys.exit(1)

# ---- write the repo files
def block(label, L):
    return (f"== {label} ==\n\nName ({len(L['name'])}/30)\n{L['name']}\n\nSubtitle ({len(L['subtitle'])}/30)\n{L['subtitle']}\n\n"
            f"Keywords ({len(L['keywords'])}/100)\n{L['keywords']}\n\nPromotional text ({len(L['promo'])}/170)\n{L['promo']}\n\n"
            f"What's New\n{L['whatsnew']}\n\nDescription\n{L['description']}\n")

head = ("APP STORE FIELDS FOR 4.0.0 (written 2026-12-02; paste when 4.0.0 is submitted)\n"
        "Source of truth: marketing/aso-4.0/listing.py (it checks Apple's limits). Screenshots, header, search and\n"
        "event art: marketing/aso-4.0/out. Name, subtitle and keywords change together, with the version.\n"
        "Ratings: choose KEEP.\n\n")
ev = (f"== In-App Event (default locale only) ==\nName ({len(EVENT['name'])}/30): {EVENT['name']}\nShort description ({len(EVENT['short'])}/50): {EVENT['short']}\n"
      f"Long description ({len(EVENT['long'])}/120): {EVENT['long']}\nBadge: {EVENT['badge']}  ·  Purpose: {EVENT['purpose']}  ·  Priority: {EVENT['priority']}\n"
      "Media: out/event-card.png (16:9) and out/event-page.png (9:16). Starts the day 4.0 is live, runs 14 days.\n")
with open(os.path.join(MKT, 'app-store-4.0.0-fields.txt'), 'w', encoding='utf-8', newline='\n') as f:
    f.write(head + '\n\n'.join(block(l, L) for l, L in LOCALES) + '\n' + ev)
    f.write('\n\n' + open(os.path.join(HERE, 'community-post.txt'), encoding='utf-8').read())   # the pre-launch post, kept from the old draft
with open(os.path.join(MKT, 'app-store-description-4.0.0.txt'), 'w', encoding='utf-8', newline='\n') as f:
    f.write(EN_DESC + '\n')
with open(os.path.join(MKT, 'app-store-notes-4.0.0.txt'), 'w', encoding='utf-8', newline='\n') as f:
    f.write(EN_NEW + '\n')
os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
with open(os.path.join(HERE, 'out', 'listing.json'), 'w', encoding='utf-8') as f:
    json.dump({'locales': [{'label': l, **L} for l, L in LOCALES], 'event': EVENT}, f, ensure_ascii=False, indent=1)
print('\nwrote app-store-4.0.0-fields.txt, app-store-description-4.0.0.txt, app-store-notes-4.0.0.txt, out/listing.json')
