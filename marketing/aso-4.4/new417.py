# new417.py - App Store text for 4.0.17 (What's New in 14 store languages + the membership line, which now names Lifetime). python marketing/aso-4.4/new417.py
import json, io
old = json.load(io.open('out/listing-415.json', encoding='utf8'))
L = {  # headline, big wins, cape, background, rarer
 'English': ('Big wins now feel big.',
  'Reach S rank, clear floor 105 or walk 100,000 steps in a week and get a moment of your own, with a picture to share.',
  'New Mega-Rare cape: Sunbreaker, Mantle of the Myrmidon King.', 'A new background for clearing floor 102 of the Ascent: The Broken Crown.',
  'New shadows and boss backgrounds are rarer. Everything you have stays yours.'),
 'French': ('Les grandes victoires se fêtent enfin.',
  'Atteins le rang S, termine l’étage 105 ou fais 100 000 pas en une semaine : tu as droit à ton propre moment, avec une image à partager.',
  'Nouvelle cape Mega-Rare : Brise-soleil, Mante du Roi Myrmidon.', 'Un nouveau fond pour avoir terminé l’étage 102 de l’Ascension : La Couronne brisée.',
  'Les nouvelles ombres et les fonds de boss sont plus rares. Tout ce que tu as reste à toi.'),
 'German': ('Große Siege fühlen sich jetzt groß an.',
  'Erreiche Rang S, schaffe Etage 105 oder gehe 100.000 Schritte in einer Woche und erlebe deinen eigenen Moment, mit einem Bild zum Teilen.',
  'Neuer Mega-Rare-Umhang: Sonnenbrecher, Mantel des Myrmidonenkönigs.', 'Ein neuer Hintergrund für Etage 102 des Aufstiegs: Die Zerbrochene Krone.',
  'Neue Schatten und Boss-Hintergründe sind seltener. Alles, was du hast, bleibt dir.'),
 'Spanish': ('Las grandes victorias ahora se sienten grandes.',
  'Llega al rango S, supera el piso 105 o camina 100,000 pasos en una semana y vive tu propio momento, con una imagen para compartir.',
  'Nueva capa Mega-Rare: Rompesoles, Manto del Rey Mirmidón.', 'Un fondo nuevo por superar el piso 102 del Ascenso: La Corona Rota.',
  'Las sombras nuevas y los fondos de jefes son más raros. Todo lo que ya tienes sigue siendo tuyo.'),
 'Portuguese': ('As grandes vitórias agora parecem grandes.',
  'Chegue ao rank S, vença o andar 105 ou caminhe 100.000 passos em uma semana e tenha um momento só seu, com uma imagem para compartilhar.',
  'Nova capa Mega-Rara: Quebra-Sol, Manto do Rei Mirmidão.', 'Um novo fundo por vencer o andar 102 da Ascensão: A Coroa Quebrada.',
  'Sombras novas e fundos de chefes estão mais raros. Tudo o que você já tem continua seu.'),
 'Italian': ('Le grandi vittorie ora si sentono.',
  'Raggiungi il rango S, supera il piano 105 o fai 100.000 passi in una settimana e avrai un momento tutto tuo, con un’immagine da condividere.',
  'Nuovo mantello Mega-Rare: Spezzasole, Manto del Re Mirmidone.', 'Un nuovo sfondo per chi supera il piano 102 dell’Ascesa: La Corona Spezzata.',
  'Le nuove ombre e gli sfondi dei boss sono più rari. Tutto ciò che hai resta tuo.'),
 'Norwegian': ('Store seire føles nå store.',
  'Nå rang S, klar etasje 105 eller gå 100 000 skritt på en uke og få ditt eget øyeblikk, med et bilde du kan dele.',
  'Ny Mega-Rare-kappe: Sunbreaker, Mantle of the Myrmidon King.', 'En ny bakgrunn for å klare etasje 102 i the Ascent: The Broken Crown.',
  'Nye skygger og boss-bakgrunner er sjeldnere. Alt du har, beholder du.'),
 'Japanese': ('大きな勝利に、ふさわしい瞬間を。',
  'Sランク到達、105層突破、1週間で10万歩。達成すると専用の画面が現れ、画像をシェアできます。',
  '新しいMega-Rareの外套「蟻人の王の外套、サンブレイカー」が登場。', '覚醒の塔102層を突破すると、新しい背景「砕けた王冠」を獲得。',
  '新しい影とボスの背景は、より希少になりました。すでに持っているものはそのままです。'),
 'Korean': ('큰 승리를 더 특별하게.',
  'S랭크 달성, 105층 돌파, 일주일 10만 걸음. 이루는 순간 나만의 화면이 나타나고 이미지를 공유할 수 있습니다.',
  '새로운 Mega-Rare 망토: 선브레이커, 미르미돈의 왕의 망토.', '승천의 탑 102층을 돌파하면 새 배경 "부서진 왕관"을 얻습니다.',
  '새로운 그림자와 보스 배경이 더 희귀해졌습니다. 이미 가진 것은 그대로 유지됩니다.'),
}
M = {  # membership line: (old, new)
 'English': ('Monthly or yearly. Renews by itself unless you', 'Monthly, yearly or Lifetime. The first two renew unless you'),
 'French': ('Mensuel ou annuel. Il se renouvelle tout seul, sauf si tu l’annules', 'Mensuel, annuel ou à vie. Les deux premiers se renouvellent tout seuls, sauf si tu les annules'),
 'German': ('Monatlich oder jährlich. Sie verlängert sich von selbst, bis du sie', 'Monatlich, jährlich oder lebenslang. Die ersten beiden verlängern sich von selbst, bis du sie'),
 'Spanish': ('Mensual o anual. Se renueva sola hasta que la canceles', 'Mensual, anual o de por vida. Las dos primeras se renuevan solas hasta que las canceles'),
 'Portuguese': ('Mensal ou anual. Renova sozinha até você cancelar', 'Mensal, anual ou vitalícia. As duas primeiras renovam sozinhas até você cancelar'),
 'Italian': ('Mensile o annuale. Si rinnova da solo finché non lo annulli', 'Mensile, annuale o a vita. I primi due si rinnovano da soli finché non li annulli'),
 'Norwegian': ('Månedlig eller årlig. Fornyes automatisk hvis', 'Månedlig, årlig eller livstid. De to første fornyes automatisk hvis'),
 'Japanese': ('月額または年額。更新日の', '月額、年額、または永久。月額と年額は、更新日の'),
 'Korean': ('월간 또는 연간. 갱신일', '월간, 연간 또는 평생. 월간과 연간은 갱신일'),
}
IT8 = '• La Sfida 8K comincia il 1º gennaio: 8.000 passi al giorno, ogni giorno. Inizia entro il 10 gennaio e i tuoi giorni dal 1º gennaio contano.'
out = {}
for k, v in old.items():
    g = k.split(' (')[0]; b = '・' if g == 'Japanese' else '• '
    eight = [x for x in v['whatsNew'].split('\n') if x.startswith(b[0]) and ('8K' in x or '8千' in x or '8 Mil' in x)] or [IT8 if g == 'Italian' else None]
    h, *r = L[g]; r = [b + x for x in r]
    if k == 'Spanish (Spain)': r[0] = r[0].replace('100,000', '100.000')
    if eight[0]: r.insert(2, eight[0])
    a, n = M[g]; assert v['description'].count(a) == 1, k
    assert eight[0], k
    d = v['description'].replace(a, n); assert len(d) <= 4000, (k, len(d))
    out[k] = dict(whatsNew=h + '\n\n' + '\n'.join(r), find=a, put=n)
    print('==', k, len(d)); print(out[k]['whatsNew'] if k in ('English (U.S.)', 'French', 'Korean', 'Norwegian', 'Spanish (Mexico)', 'German', 'Portuguese (Brazil)', 'Italian') else '')
json.dump(out, io.open('out/listing-417.json', 'w', encoding='utf8'), ensure_ascii=False, indent=0)
