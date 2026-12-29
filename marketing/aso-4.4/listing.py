# listing.py - App Store text for 4.0.13: Korean and Brazilian Portuguese join. python marketing/aso-4.4/listing.py
# 2026-12-28. Apple's own suggestions and the top results in both stores: "walking RPG", "real life RPG" and "workout RPG" are led by apps
# with 0-80 ratings; plain "step counter" by apps with 10,000+. So the names go for the first group, the keywords hold the second.
import contextlib, io, json, os, re, runpy, sys
HERE = os.path.dirname(os.path.abspath(__file__))
with contextlib.redirect_stdout(io.StringIO()):
    try: runpy.run_path(os.path.join(HERE, '..', 'aso-4.3', 'listing.py'), run_name='x')
    except SystemExit: pass
L = json.load(open(os.path.join(HERE, '..', 'aso-4.3', 'out', 'listing.json'), encoding='utf-8'))
sys.path.insert(0, HERE)
from new413 import N
L['ko'] = dict(label='Korean', where='South Korea', name='Awakened: 걷기 RPG 만보기 운동 게임', subtitle='현실에서 레벨업! 걸음으로 보스를 잡는 퀘스트',
 keywords='만보,걸음수,걷기게임,운동rpg,홈트,헬스,산책,챌린지,갓생,던전,헌터,각성,게임화,계단,수면,다이어트,친구,러닝,목표,피트니스,현실rpg,걷기앱,건강,워킹,알피지',
 promo='현실에서 레벨업하세요. 1월 1일부터 매일 8,000걸음, 8K 연속 기록이 시작됩니다. 60일을 이어 가면 돈으로는 살 수 없는 메가 희귀 장화를 받습니다. 첫 보스는 2,000걸음이면 쓰러집니다.',
 description="""인생을 RPG로. 주인공은 바로 당신입니다.
걸을수록 강해집니다.

Awakened는 걸음 수로 보스를 쓰러뜨리는 걷기 RPG입니다. Apple 건강에 기록된 걸음, 계단, 운동, 수면이 그대로 공격이 됩니다. 보스를 쓰러뜨릴 때마다 랭크가 E에서 S까지 올라갑니다.

■ 2027년의 도전: 8K 연속 기록
1월 1일부터 매일 8,000걸음을 걷고, 자정 전에 앱을 열어 저장하세요. 하루라도 빠지면 기록이 끝납니다. 60일을 이어 가면 '예순 날 행군의 장화'를 받습니다. 누구도 살 수 없는 장비입니다.

먼저 2,000걸음. 오늘 바로 첫 보스를 쓰러뜨릴 수 있습니다.

완전 무료. 구독도, 앱 내 구입도 없습니다.

■ 하는 방법
1. Apple 건강 접근을 허용하세요. 걸음, 계단, 칼로리, 수면, 운동이 자동으로 반영됩니다.
2. 보스의 목표를 채우면 처치 완료. XP, 소울, 유물을 얻습니다.
3. 무엇을 단련할지 고르세요. 힘, 방어, 속도, 또는 셋 다.
4. E랭크에서 S+랭크까지 올라가세요.

Apple 건강이 기록한 수치만 셉니다. 손으로 입력한 수치는 세지 않습니다.

■ 승천의 탑
105층의 턴제 전투. 적의 다음 수를 읽고, 맞받아치고, 궁극기를 터뜨리세요. 단련한 능력과 착용한 유물이 당신의 힘을 정합니다.

■ 친구와 함께 사냥
• 친구 또는 자동으로 연결된 헌터와 매일 떠나는 협동 사냥
• 모두가 걸어야 이기는 2인, 3인 보스
• 전 세계 헌터가 매주 함께 맞서는 거대 보스, 월드게이트
• 4~6인 레이드

■ 경쟁
• 매주 새로 시작하는 걸음 순위
• 탑의 최고 층 순위

■ 자주 묻는 질문
Apple Watch가 필요한가요?
아니요. iPhone만으로 걸음과 계단이 기록됩니다. 수면은 워치, 링, 수면 앱처럼 Apple 건강에 기록하는 기기나 앱에서 가져옵니다.

만보기인가요?
네, 그리고 게임입니다. iPhone이 이미 세고 있는 걸음을 읽어 하루를 보스전으로 바꿉니다.

혼자서도 할 수 있나요?
네. 솔로 보스와 탑 전체를 혼자 즐길 수 있습니다.

한국어, 영어, 일본어, 스페인어, 프랑스어, 독일어, 포르투갈어(브라질)를 지원합니다.""")
L['pt-BR'] = dict(label='Portuguese (Brazil)', where='Brazil', name='Awakened: RPG de Caminhada', subtitle='Jogo de Passos da Vida Real',
 keywords='contador,pedometro,fitness,academia,treino,gamificar,subir,nivel,leveling,level,up,irl,desafio,metas',
 promo='Suba de nível na vida real. A partir de 1º de janeiro, caminhe 8.000 passos por dia. Com 60 dias seguidos, você ganha botas mega-raras que ninguém pode comprar.',
 description="""QUANTO MAIS VOCÊ CAMINHA, MAIS FORTE VOCÊ FICA.

Awakened transforma a sua vida real em um RPG, e o personagem é você. Seus passos vencem os chefes. Seus passos, escadas, treinos e sono de verdade, do Apple Saúde, viram ataques. Cada chefe vencido sobe o seu rank, de E a S.

Comece com 2.000 passos: você pode vencer o seu primeiro chefe hoje.

O DESAFIO DE 2027: A SEQUÊNCIA 8 MIL
A partir de 1º de janeiro, caminhe 8.000 passos todos os dias e abra o Awakened antes da meia-noite para salvar. Se falhar um dia, a sequência acaba. Com 60 dias seguidos, você ganha as Botas da Marcha dos Sessenta Dias. Ninguém pode comprá-las.

Grátis. Sem assinatura e sem compras dentro do app.

COMO FUNCIONA
1. Permita o Apple Saúde. Passos, lances de escada, calorias ativas, sono e treinos contam sozinhos.
2. Alcance a meta de um chefe e ele está vencido. Você ganha XP, almas e relíquias.
3. Escolha o que treinar: Força, Defesa, Velocidade ou as três.
4. Suba do rank E ao S+.

Só conta o que o Apple Saúde registrou. Números digitados à mão não contam.

A ASCENSÃO
Uma torre de 105 andares com combates por turnos. Leia o próximo golpe do inimigo, responda e solte a sua suprema. O seu treino e as suas relíquias decidem a sua força.

CACE COM AMIGOS
• Uma caçada cooperativa por dia, com um amigo ou com uma dupla que achamos para você
• Chefes para dois e para três em que todos precisam caminhar
• O Portal do Mundo: um chefe gigante que o mundo inteiro enfrenta toda semana
• Raids de quatro a seis

DISPUTE
• Um ranking de passos que recomeça toda semana
• O ranking do andar mais alto

PERGUNTAS
Preciso de um Apple Watch?
Não. O iPhone conta passos e lances de escada sozinho. O sono vem do que o registra no Apple Saúde: um relógio, um anel ou um app de sono.

É um contador de passos?
Sim, e um jogo. O Awakened lê os passos que o seu iPhone já registra e transforma o seu dia em lutas contra chefes.

Posso jogar sozinho?
Sim. Os chefes solo e a torre inteira se jogam sem mais ninguém.

Em português, inglês, espanhol, francês, alemão, japonês e coreano.""")
LANGS = {
 'fr': ('Disponible en français, anglais, espagnol, allemand et japonais.', 'Disponible en français, anglais, espagnol, allemand, portugais, japonais et coréen.'),
 'de': ('Auf Deutsch, Englisch, Spanisch, Französisch und Japanisch.', 'Auf Deutsch, Englisch, Spanisch, Französisch, Portugiesisch, Japanisch und Koreanisch.'),
   # the line that lists the languages gains the two new ones
 'es': ('En español, inglés, francés, alemán y japonés.', 'En español, inglés, francés, alemán, portugués, japonés y coreano.'),
 'ja': ('日本語、英語、スペイン語、フランス語、ドイツ語に対応。', '日本語、英語、韓国語、スペイン語、フランス語、ドイツ語、ポルトガル語（ブラジル）に対応。'),
}
LIM = dict(name=30, subtitle=30, keywords=100, promo=170, description=4000, new=4000)
BAN = re.compile(r'\b(fell|felled|habit\w*|vow\w*|solo leveling|h[aá]bito\w*|gewohnheit\w*)\b|習慣|俺だけ|습관|맹세|나 ?혼자만', re.I)
bad = 0
for k, d in L.items():
    g = k[:2]; d['new'] = N[g].replace('8,000', '8.000') if k in ('es-ES', 'pt-BR') else N[g]
    if g in LANGS: assert LANGS[g][0] in d['description'], k; d['description'] = d['description'].replace(*LANGS[g])
    for f, m in LIM.items():
        if len(d[f]) > m: bad += 1; print('TOO LONG', k, f, len(d[f]), '/', m)
        if BAN.search(d[f]): bad += 1; print('BANNED', k, f, BAN.search(d[f]).group(0))
    kw = d['keywords'].split(','); head = set(re.split(r'[^\w]+', (d['name'] + ' ' + d['subtitle']).lower()))
    if len(set(kw)) != len(kw): bad += 1; print('REPEATED', k)
    if [w for w in kw if w.lower() in head]: bad += 1; print('ALREADY IN NAME', k, [w for w in kw if w.lower() in head])
    print(k.ljust(6), {f: len(d[f]) for f in LIM}, d['description'].strip().split('\n')[-1][:90] if g == 'en' else '')
EV = {   # In-App Event "8K Streak January 2027": name 30, short 50, long 120
 'ko': ('8K 연속 걷기 챌린지', '하루 8,000걸음. 하루도 빠지지 마세요.', '1월 1일부터 매일 8,000걸음을 걸으세요. 60일을 이어 가면 누구도 살 수 없는 메가 희귀 장화를 받습니다.'),
 'pt-BR': ('Sequência 8 Mil: Desafio', 'Caminhe 8.000 passos por dia, sem falhar.', 'A partir de 1º de janeiro, caminhe 8.000 passos por dia. Com 60 dias seguidos, ganhe botas que ninguém pode comprar.'),
}
for k, e in EV.items():
    for t, m in zip(e, (30, 50, 120)):
        if len(t) > m: bad += 1; print('EVENT TOO LONG', k, len(t), '/', m, t)
    L[k]['event'] = dict(name=e[0], short=e[1], long=e[2])
os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
json.dump(L, open(os.path.join(HERE, 'out', 'listing.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
sys.exit(1 if bad else 0)
