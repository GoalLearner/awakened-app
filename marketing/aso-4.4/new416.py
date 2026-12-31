# new416.py - App Store text for 4.0.16 (= the 4.0.15 text, better keywords, the backup line). python marketing/aso-4.4/new416.py
# Checked 2026-12-30: US rank 3 for "walking rpg", 18 "walk rpg", 28-38 for step/steps/fitness/workout/real life rpg, so names and subtitles stay.
# Apple treats step/steps as one word. Australia and New Zealand get both the AU and the UK page: the two carry different words.
import json, io
EN = 'gamify,gamified,leveling,quest,step,counter,walk,game,gym,workout,boss,challenge,pedometer,tracker'
FR = 'podometre,compteur,boss,gamifier,leveling,level,up,irl,quete,musculation,sport,marcher,defi,niveau'
K = {'en-US': EN, 'en-CA': EN, 'en-GB': EN, 'en-AU': 'step,counter,tracker,game,gym,exercise,hiking,adventure,hero,dungeon,monster,anime,fantasy,health',
 'fr-FR': FR, 'fr-CA': FR, 'de-DE': 'schritte,gehen,laufen,gamify,gamification,leveling,level,up,irl,quest,boss,challenge,streak,vorsätze',
 'es-MX': 'contador,fitness,podometro,gamificar,subir,nivel,irl,leveling,quest,reto,racha,gym,jefes,andar,meta',
 'pt-BR': 'contador,pedometro,fitness,academia,treino,gamificar,subir,nivel,leveling,caminhar,up,desafio,metas',
 'ko': '만보,걸음수,걷기게임,운동rpg,홈트,헬스,산책,챌린지,갓생,던전,헌터,각성,게임화,계단,수면,다이어트,친구,러닝,목표,피트니스,현실rpg,걷기앱,건강,워킹,알피지,육성,성장'}
en = 'Your progress now backs up even after a short visit.'
B = {'en-US': en, 'en-CA': en, 'en-GB': en, 'en-AU': en,
 'fr-FR': 'Ta progression est sauvegardée même après une courte visite.', 'fr-CA': 'Ta progression est sauvegardée même après une courte visite.',
 'de-DE': 'Dein Fortschritt wird jetzt auch nach einem kurzen Besuch gesichert.',
 'es-MX': 'Tu progreso ahora se guarda incluso después de una visita corta.', 'es-ES': 'Tu progreso ahora se guarda incluso después de una visita corta.',
 'it': 'I tuoi progressi ora vengono salvati anche dopo una visita breve.', 'pt-BR': 'Seu progresso agora é salvo mesmo depois de uma visita rápida.',
 'no': 'Fremgangen din blir nå lagret selv etter et kort besøk.', 'ko': '잠깐만 접속해도 진행 상황이 백업됩니다.', 'ja': '短い時間でも、進行状況がバックアップされるようになりました。'}
for k, v in K.items():
    w = v.split(','); assert len(v) <= 100 and len(w) == len(set(w)), (k, len(v)); print(k, len(v))
json.dump({k: dict(kw=K.get(k), line=('・' if k == 'ja' else '• ') + B[k]) for k in B}, io.open('out/listing-416.json', 'w', encoding='utf8'), ensure_ascii=False, indent=0)
