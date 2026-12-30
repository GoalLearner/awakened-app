# new415.py - App Store text for 4.0.15 (Italian + Filipino, the New Year welcome, awakenedrpg.com). python marketing/aso-4.4/new415.py
# Starts from the 4.0.14 text that is live (out/listing-414.json). No price words in What's New.
import json, io, sys
B = json.load(io.open(sys.argv[1], encoding='utf8')); IT = json.load(io.open('out/listing-it.json', encoding='utf8'))['it']
def n(head, *l, dot='• '): return head + '\n\n' + '\n'.join(dot + x for x in l)
en = n('Awakened now speaks Italian and Filipino.', 'The whole game in 9 languages. Switch any time in Settings.', 'The 8K Challenge begins January 1: 8,000 steps a day, every day. Start by January 10 and your days since January 1 count.', 'Your weekly recap no longer uses an outside AI service.')
fr = n('Awakened parle maintenant italien et filipino.', 'Tout le jeu en 9 langues. Change de langue quand tu veux dans les Réglages.', 'Le Défi 8K commence le 1er janvier : 8 000 pas par jour, tous les jours. Commence d’ici le 10 janvier et tes jours depuis le 1er janvier comptent.', 'Ton bilan de la semaine n’utilise plus de service d’IA externe.')
def es(x): return n('Awakened ahora habla italiano y filipino.', 'Todo el juego en 9 idiomas. Cambia de idioma cuando quieras en Ajustes.', f'El Reto 8K empieza el 1 de enero: {x} pasos al día, todos los días. Empieza antes del 11 de enero y cuentan tus días desde el 1 de enero.', 'Tu resumen semanal ya no usa un servicio de IA externo.')
N = {'fr': fr, 'fr-CA': fr, 'es-MX': es('8,000'), 'es-ES': es('8.000'),
 'de': n('Awakened spricht jetzt Italienisch und Filipino.', 'Das ganze Spiel in 9 Sprachen. Wechsle jederzeit in den Einstellungen.', 'Die 8K-Challenge beginnt am 1. Januar: 8.000 Schritte am Tag, jeden Tag. Steig bis zum 10. Januar ein, dann zählen deine Tage seit dem 1. Januar.', 'Dein Wochenrückblick nutzt keinen externen KI-Dienst mehr.'),
 'ja': n('イタリア語とフィリピノ語に対応しました。', 'ゲーム全体が9言語に。設定からいつでも切り替えられます。', '「8千歩チャレンジ」は1月1日スタート。毎日8,000歩。1月10日までに始めれば、1月1日からの日数も数えられます。', '週間まとめは、外部のAIサービスを使わなくなりました。', dot='・'),
 'ko': n('이제 이탈리아어와 필리핀어를 지원합니다.', '게임 전체를 9개 언어로 즐길 수 있습니다. 설정에서 언제든 바꾸세요.', '8K 챌린지는 1월 1일에 시작합니다. 매일 8,000걸음. 1월 10일까지 시작하면 1월 1일부터의 날이 인정됩니다.', '주간 요약은 더 이상 외부 AI 서비스를 사용하지 않습니다.'),
 'pt-BR': n('O Awakened agora fala italiano e filipino.', 'O jogo inteiro em 9 idiomas. Troque quando quiser nos Ajustes.', 'O Desafio 8 Mil começa em 1º de janeiro: 8.000 passos por dia, todos os dias. Comece até 10 de janeiro e seus dias desde 1º de janeiro contam.', 'Seu resumo da semana não usa mais um serviço de IA externo.'),
 'no': n('Awakened snakker nå italiensk og filipino.', 'Hele spillet på 9 språk. Bytt når du vil i innstillingene.', '8K Challenge starter 1. januar: 8 000 skritt om dagen, hver dag. Start innen 10. januar, så teller dagene dine siden 1. januar.', 'Ukesoppsummeringen bruker ikke lenger en ekstern KI-tjeneste.')}
L = [('ポルトガル語（ブラジル）に対応', 'ポルトガル語（ブラジル）、イタリア語、フィリピノ語に対応'), ('portugais, japonais et coréen', 'portugais, italien, filipino, japonais et coréen'), ('Portugiesisch, Japanisch und Koreanisch', 'Portugiesisch, Italienisch, Filipino, Japanisch und Koreanisch'),
 ('portugués, japonés y coreano', 'portugués, italiano, filipino, japonés y coreano'), ('포르투갈어(브라질)를 지원', '포르투갈어(브라질), 이탈리아어, 필리핀어를 지원'), ('alemão, japonês e coreano', 'alemão, italiano, filipino, japonês e coreano')]
B['it'] = IT; OUT = {}
for k, v in B.items():
    d = v['description'].replace('https://heartfelt-froyo-54ffa1.netlify.app/', 'https://awakenedrpg.com/privacy/')
    for a, b in L: d = d.replace(a, b)
    OUT[v['label']] = dict(description=d, whatsNew=IT['new'] if k == 'it' else N.get(k, en), **(dict(promotionalText=IT['promo'], keywords=IT['keywords']) if k == 'it' else {}))
    assert len(d) <= 4000 and 'netlify' not in d and 'awakenedrpg.com/privacy/' in d and len(OUT[v['label']]['whatsNew']) <= 4000, k
    print(k, v['label'], len(d), len(OUT[v['label']]['whatsNew']))
LAB = {'en-AU': 'English (Australia)', 'en-CA': 'English (Canada)', 'fr-CA': 'French (Canada)'}
OUT = {LAB.get(k, k): v for k, v in OUT.items()}
site = {'French': 'fr', 'French (Canada)': 'fr', 'German': 'de', 'Japanese': 'ja', 'Korean': 'ko', 'Portuguese (Brazil)': 'pt', 'Spanish (Mexico)': 'es', 'Spanish (Spain)': 'es', 'Italian': 'it'}
for k in OUT: OUT[k]['supportUrl'] = 'https://awakenedrpg.com/support/'; OUT[k]['marketingUrl'] = 'https://awakenedrpg.com/' + (site[k] + '/' if k in site else '')
io.open('out/listing-415.json', 'w', encoding='utf8').write(json.dumps(OUT, ensure_ascii=False, indent=1))
