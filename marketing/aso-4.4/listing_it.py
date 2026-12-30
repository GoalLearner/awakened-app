# listing_it.py - App Store text in Italian (build 841, after Filipino). python marketing/aso-4.4/listing_it.py
# Same offers and rules as the 4.0.14 text (free to D rank, members C to S+); no price words in name, subtitle, keywords or What's New.
import json, os
HERE = os.path.dirname(os.path.abspath(__file__))
IT = dict(label='Italian', where='Italy (new page)', name='Awakened: RPG di Camminata', subtitle='Gioco di Passi e Vita Reale',
 keywords='contapassi,camminare,pedometro,fitness,palestra,allenamento,livello,leveling,level,irl,sfida,salute',
 promo='Sali di livello nella vita reale. Fai 8.000 passi al giorno: con 60 giorni di fila vinci stivali mega-rari che nessuno può comprare.',
 new="""Awakened ora parla italiano.

• Tutta l’app in italiano: boss, oggetti, luoghi e notifiche. Cambia lingua quando vuoi nelle Impostazioni.
• I post della Community in un’altra lingua si traducono da soli. Puoi disattivarlo.""",
 description="""PIÙ CAMMINI, PIÙ DIVENTI FORTE.

Awakened trasforma la tua vita reale in un RPG, e il personaggio sei tu. I tuoi passi sconfiggono i boss. Passi, scale, allenamenti e sonno veri, da Apple Salute, diventano attacchi. Ogni boss sconfitto fa salire il tuo rango, da E a S.

Comincia con 2.000 passi: puoi sconfiggere il tuo primo boss oggi.

LA SFIDA 8K 2027
Dal 1º gennaio fai 8.000 passi ogni giorno e apri Awakened prima di mezzanotte per salvarli. Se salti un giorno, la serie finisce. Con 60 giorni di fila vinci gli Stivali della Marcia dei Sessanta Giorni. Nessuno può comprarli.

Gratis fino al rango D. I membri salgono fino a S+.

COME FUNZIONA
1. Consenti l’accesso ad Apple Salute. Passi, rampe di scale, calorie attive, sonno e allenamenti contano da soli.
2. Raggiungi l’obiettivo di un boss ed è sconfitto. Guadagni XP, anime e reliquie.
3. Scegli cosa allenare: Forza, Difesa, Velocità o tutte e tre.
4. Sali dal rango E a S+.

Conta solo ciò che Apple Salute ha registrato. I numeri scritti a mano non contano.

L’ASCESA
Una torre di 105 piani con combattimenti a turni. Leggi la prossima mossa del nemico, rispondi e scatena la tua suprema. Il tuo allenamento e le tue reliquie decidono la tua forza.

CACCIA CON GLI AMICI
• Una caccia co-op al giorno, con un amico o con un compagno che troviamo per te
• Boss per due e per tre in cui tutti devono camminare
• Il Portale del Mondo: un boss gigante che tutto il mondo affronta ogni settimana
• Raid da quattro a sei

GAREGGIA
• Una classifica dei passi che riparte ogni settimana
• La classifica del piano più alto

DOMANDE
Che cosa è gratis?
I ranghi E e D sono gratis per tutto il tempo che vuoi: i loro boss e il loro equipaggiamento, i 105 piani dell’Ascesa, il Portale del Mondo e tutte le classifiche. I membri hanno tutti i ranghi da C a S+, con boss, equipaggiamento e look, più i Portali Co-op e i raid. Chiunque può vincere gli stivali dei 60 giorni; per indossarli serve l’abbonamento.

Mi serve un Apple Watch?
No. L’iPhone conta da solo passi e rampe di scale. Il sonno arriva da ciò che lo registra in Apple Salute: un orologio, un anello o un’app per il sonno.

È un contapassi?
Sì, e un gioco. Awakened legge i passi che il tuo iPhone già registra e trasforma la tua giornata in lotte contro i boss.

Posso giocare da solo?
Sì. I boss in solitaria e tutta la torre si giocano senza nessun altro.

In italiano, inglese, spagnolo, francese, tedesco, portoghese, filippino, giapponese e coreano.

ABBONAMENTO
Mensile o annuale. Si rinnova da solo finché non lo annulli, almeno 24 ore prima del rinnovo, nelle impostazioni del tuo account Apple.
Termini: https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
Privacy: https://heartfelt-froyo-54ffa1.netlify.app/""")
for k, n in (('name', 30), ('subtitle', 30), ('keywords', 100), ('promo', 170), ('new', 4000), ('description', 4000)):
    assert len(IT[k]) <= n, (k, len(IT[k]))
    print(k, len(IT[k]), '/', n)
words = set((IT['name'] + ' ' + IT['subtitle']).lower().replace(':', '').split())
assert not words & set(IT['keywords'].split(',')), words & set(IT['keywords'].split(','))
json.dump({'it': IT}, open(os.path.join(HERE, 'out', 'listing-it.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
