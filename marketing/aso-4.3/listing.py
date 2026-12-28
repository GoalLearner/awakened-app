# listing.py - App Store text for 4.0.12 (the 2027 challenge), every language. python marketing/aso-4.3/listing.py
# 2026-12-27. Starts from aso-4.2 (names and subtitles stay: they are days old and need time to rank). New: promo text, a
# challenge section on top of each description, What's New, and the weakest keywords swapped for January searches that Apple's
# own suggestions showed on 12/27 (streak, 30-day challenge, resolution) and whose top results have few ratings.
import contextlib, io, json, os, re, runpy, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.argv = ['x']
with contextlib.redirect_stdout(io.StringIO()):
    try: runpy.run_path(os.path.join(HERE, '..', 'aso-4.2', 'listing.py'), run_name='x')
    except SystemExit: pass
L = json.load(open(os.path.join(HERE, '..', 'aso-4.2', 'out', 'listing.json'), encoding='utf-8'))
KW = {
 'en-US': 'game,leveling,level,up,life,gym,workout,tracker,friends,challenge,pedometer,streak,resolution,anime',
 'en-GB': 'pedometer,leveling,level,up,life,game,workout,gym,challenge,friends,tracker,anime,streak,resolution',
 'ja': '万歩計,ウォーキング,フィットネス,歩く,歩数,育てる,自分,ターン制,ダンジョン,アニメ,友達,レベル上げ,階段,睡眠,30日,チャレンジ,連続,ジム,歩数計ゲーム,筋トレゲーム,rpgゲーム',
 'fr': 'podometre,leveling,musculation,sport,anime,donjon,niveau,amis,defi,30,jours,marcher,resolution,salle',
 'de': 'schritte,gehen,spazieren,sammeln,30,tage,challenge,freunde,streak,vorsätze,level,up,life,leveling',
 'es-MX': 'podometro,subir,nivel,reto,30,dias,racha,propositos,amigos,gym,gimnasio,leveling,anime,game,jefes',
 'es-ES': 'podometro,andar,subir,nivel,reto,30,dias,racha,propositos,amigos,gym,gimnasio,leveling,anime,jefes',
}
PROMO = {
 'en': 'New Year, new streak. From January 1, walk 8,000 steps every day. Do it 60 days in a row and earn Mega-Rare boots nobody can buy. Your first boss is 2,000 steps away.',
 'ja': '新年の挑戦「8千歩連続」。1月1日から毎日8,000歩。60日連続でメガレアのブーツを獲得。お金では買えません。最初のボスは2,000歩で倒せます。',
 'fr': 'Nouvelle année, nouvelle série. Dès le 1er janvier, fais 8 000 pas par jour. Après 60 jours de suite, gagne des bottes que personne ne peut acheter.',
 'de': 'Neues Jahr, neue Serie. Geh ab dem 1. Januar täglich 8.000 Schritte. 60 Tage in Folge bringen dir megaseltene Stiefel, die niemand kaufen kann.',
 'es': 'Año nuevo, racha nueva. Desde el 1 de enero, camina 8,000 pasos cada día. Con 60 días seguidos ganas unas botas megarraras que nadie puede comprar.',
}
SEC = {
 'en': """THE 2027 CHALLENGE: THE 8K STREAK
From January 1, walk 8,000 steps every day and open Awakened before midnight to save it. Miss one day and your streak ends. Reach 60 days in a row and earn the Boots of the Sixty-Day March. Nobody can buy them.""",
 'ja': """■ 2027年の挑戦「8千歩連続」
1月1日から毎日8,000歩を歩き、夜12時までにアプリを開いて保存。1日逃すと連続は終わります。60日連続で「六十日行軍のブーツ」を獲得。買うことはできません。""",
 'fr': """LE DÉFI 2027 : LA SÉRIE 8K
Dès le 1er janvier, fais 8 000 pas chaque jour et ouvre Awakened avant minuit pour les enregistrer. Un jour manqué et la série s’arrête. Après 60 jours de suite, gagne les Bottes de la Marche des soixante jours. Personne ne peut les acheter.""",
 'de': """DIE HERAUSFORDERUNG 2027: DIE 8K-SERIE
Geh ab dem 1. Januar jeden Tag 8.000 Schritte und öffne Awakened vor Mitternacht, um den Tag zu sichern. Ein verpasster Tag beendet die Serie. 60 Tage in Folge bringen dir die Stiefel des Sechzig-Tage-Marsches. Niemand kann sie kaufen.""",
 'es': """EL RETO DE 2027: LA RACHA 8K
Desde el 1 de enero, camina 8,000 pasos cada día y abre Awakened antes de medianoche para guardarlos. Si fallas un día, la racha termina. Con 60 días seguidos ganas las Botas de la Marcha de Sesenta Días. Nadie puede comprarlas.""",
}
sys.path.insert(0, HERE)
from whatsnew import N   # {'en','ja','fr','de','es'}
LIVE = os.path.join(HERE, 'live-en-description.txt')
LIM = dict(name=30, subtitle=30, keywords=100, promo=170, description=4000, new=4000)
BAN = re.compile(r'\b(fell|felled|habit\w*|vow\w*|solo leveling|h[aá]bito\w*|gewohnheit\w*)\b|習慣|俺だけ', re.I)
bad = 0
for k, d in L.items():
    g = k[:2]; es = k == 'es-ES'; pt = (lambda s: s.replace('8,000', '8.000').replace('2,000', '2.000')) if es else (lambda s: s)
    old = set(d['keywords'].split(','))
    d['keywords'] = KW[k]; d['promo'] = pt(PROMO[g]); d['new'] = pt(N[g])
    base = open(LIVE, encoding='utf-8').read().strip() if g == 'en' else d['description']
    p = base.split('\n\n'); cut = 2 if g in ('en', 'ja') else 3
    if SEC[g].split('\n')[0] not in base: base = '\n\n'.join(p[:cut] + [pt(SEC[g])] + p[cut:])
    d['description'] = base
    for f, m in LIM.items():
        if len(d[f]) > m: bad += 1; print('TOO LONG', k, f, len(d[f]), '/', m)
        if BAN.search(d[f]): bad += 1; print('BANNED', k, f, BAN.search(d[f]).group(0))
    kw = d['keywords'].split(','); head = set(re.split(r'[^\w]+', (d['name'] + ' ' + d['subtitle']).lower()))
    if len(set(kw)) != len(kw): bad += 1; print('REPEATED', k)
    dup = [w for w in kw if w.lower() in head]
    if dup: bad += 1; print('ALREADY IN NAME', k, dup)
    print(k.ljust(6), {f: len(d[f]) for f in LIM}, '| in:', ','.join(w for w in kw if w not in old), '| out:', ','.join(w for w in old if w not in kw))
os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
json.dump(L, open(os.path.join(HERE, 'out', 'listing.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
sys.exit(1 if bad else 0)
