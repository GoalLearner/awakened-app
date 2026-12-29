# 4.0.12 never reached players (rejected 2026-12-28 for "Free" on the first screenshot), so 4.0.13's What's New carries the 8K Streak too.
import json,io
a=json.load(open('C:/dev/awk-827/marketing/aso-4.3/out/listing.json',encoding='utf8')); b=json.load(open('out/listing.json',encoding='utf8'))
S={'ko':("2027년 챌린지: 8K 연속 기록.",["1월 1일부터 매일 8,000걸음을 걷고, 자정 전에 Awakened를 열어 저장하세요. 하루라도 빠지면 기록이 끝나고, 줄이 그어진 채 순위표에 남습니다.","한 번에 60일을 이어 가면 '예순 날 행군의 장화'를 받습니다. 누구도 살 수 없습니다."]),
'pt-BR':("O desafio de 2027: a Sequência 8K.",["A partir de 1º de janeiro, caminhe 8.000 passos todos os dias e abra o Awakened antes da meia-noite para salvar. Se falhar um dia, a sequência acaba e fica riscada no ranking, para todos verem.","Chegue a 60 dias em uma só sequência e ganhe as Botas da Marcha dos Sessenta Dias. Ninguém pode comprá-las."])}
ICON={'en':'A new app icon and loading screen.','es':'Un nuevo icono y una nueva pantalla de carga.','fr':'Une nouvelle icône et un nouvel écran de chargement.','de':'Ein neues App-Symbol und ein neuer Ladebildschirm.','ja':'新しいアプリアイコンとロード画面。','ko':'새 앱 아이콘과 로딩 화면.','pt':'Novo ícone do app e nova tela de carregamento.'}
bad=0
for k,d in b.items():
    g=k[:2]; dot='・' if g=='ja' else '• '
    L=[l[len(dot):] for l in d['new'].split('\n') if l.startswith(dot)]
    if g in ('ko','pt'): head,st=S[k]; rest=[L[0],L[1],L[2],L[3],L[6]]
    else: o=a[k]['new'].split('\n'); head=o[0]; st=[x[len(dot):] for x in o if x.startswith(dot)][:2]; rest=[L[0],L[1],L[2],L[5],L[6]]
    rest.insert(1 if g not in('ko','pt') else 2,ICON[g])
    d['new']=head+'\n\n'+'\n'.join(dot+x for x in st+rest)
    if len(d['new'])>4000: bad+=1
json.dump(b,open('out/listing-413.json','w',encoding='utf8'),ensure_ascii=False,indent=1); print(bad)
for k in ('en-US','ko','pt-BR','ja'): print(b[k]['new'],'\n')
