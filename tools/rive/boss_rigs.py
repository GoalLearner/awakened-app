"""The Ascent's bosses of floors 10 to 90 for build_rig.py (batches B and C): one rig per picture
(assets/arena/boss_N.webp, cut by split_foes.py), animated with move_lib.py. Each has the battle contract and one
animation per move of its archetype's kit (app.js ARCH_MOVES), mv_<move id>, which lib/fighterRive.js fires when
the boss uses the move.

  boss_10 The Hollow Footman  (aggressor)   mv_cleave mv_sunder mv_slash mv_focus       sword low, war banner
  boss_20 The Pale Sentinel   (sentinel)    mv_arcanebolt mv_manaward mv_dispel mv_siphon  see-through shield, lit hand
  boss_30 The Iron Revenant   (juggernaut)  mv_forcewave mv_manaward mv_dispel mv_shatterhex  great fist, bone arm
  boss_40 The Wraith Outcast  (trickster)   mv_arrowvolley mv_snapshot mv_tumble mv_flamearrow  long blade held low
  boss_50 The Ashen Reaver    (glasscannon) mv_oathstrike mv_cleave mv_slash mv_temper     greatsword across him
  boss_60 The Vow-Eater       (aggressor)   mv_cleave mv_sunder mv_slash mv_focus       the pointing arm
  boss_70 The Gilded Tyrant   (balanced)    mv_slash mv_guard mv_focus mv_lunge         greatsword point-down, train
  boss_80 The Silent Warden   (sentinel)    mv_arcanebolt mv_manaward mv_dispel mv_siphon  the gauntlet
  boss_90 The Dread Harbinger (trickster)   mv_arrowvolley mv_snapshot mv_tumble mv_flamearrow  lantern, crook

Every painting's weapon reaches toward the picture's edge on the hunter's side, so strikes wind back across the
body and land on the painted pose (W1493's lesson); halos and the ground circle stay painted in the body.
Directions: move_lib.py.
"""
from move_lib import K, P, chain, common, lunge, plain, sc, shake

KITS = {
    'aggressor': ['cleave', 'sunder', 'slash', 'focus'],
    'glasscannon': ['oathstrike', 'cleave', 'slash', 'temper'],
    'sentinel': ['arcanebolt', 'manaward', 'dispel', 'siphon'],
    'juggernaut': ['forcewave', 'manaward', 'dispel', 'shatterhex'],
    'trickster': ['arrowvolley', 'snapshot', 'tumble', 'flamearrow'],
    'balanced': ['slash', 'guard', 'focus', 'lunge'],
}


def _mesh(poly, bones, cols, step=24, blend=50, margin=6):
    return dict(poly=poly, bones=bones, cols=cols, step=step, blend=blend, margin=margin)


def _posed(feet, inner):
    return [('node', 'pose', [('node', 'pose_in', inner, (-feet[0], -feet[1]))], feet)]


def _body(feet, hips, chest, cols=9):
    return _mesh([feet, hips, chest], ['legs', 'spine'], cols, 30, 70)


PAD = (0.15, 0.1, 0.15)   # W1497: left, top, right, fractions of the picture


def _spec(feet, hips, chest, bones, spine_kids, meshes, kit, legs_kids=(), body_cols=9):
    b = {'legs': (None, 'root', feet, hips), 'spine': ('legs', 'bone', hips, chest)}
    b.update(bones)
    m = {'body': _body(feet, hips, chest, body_cols)}
    m.update(meshes)
    return dict(bones=b, tree=_posed(feet, [('bone', 'legs', [('bone', 'spine', list(spine_kids) + [('img', 'body')])] + list(legs_kids))]),
                meshes=m, facing=-1, moves=KITS[kit], crop=True,
                # W1497: the health input (0 to 100) and the three reactions the fight now asks of him
                inputs={'hp': 100}, extra_triggers=['intro', 'brace', 'taunt'],
                pad=PAD,   # room to be thrown back and to rise (the manifest's "pad" says the same to the game)
                idle2_on=('hp', 'lessThanOrEqual', 34), idle2_off=('hp', 'greaterThan', 34))


RIGS = {
  'boss_10': _spec((330, 880), (300, 500), (300, 190), {
      'neck':    ('spine', 'root', (300, 165), (300, 40)),
      'upper_f': ('spine', 'root', (395, 255), (405, 455)),
      'fore_f':  ('upper_f', 'bone', (405, 455), (470, 600)),
      'pole':    ('spine', 'root', (118, 318), (100, 100)),
    }, [
      ('bone', 'upper_f', [('img', 'arm_f'), ('bone', 'fore_f', [('img', 'sword_f')])]),
      ('bone', 'neck', [('img', 'head')]),
      ('bone', 'pole', [('img', 'banner'), ('img', 'pole')]),
    ], {}, 'aggressor'),
  'boss_20': _spec((330, 870), (300, 480), (310, 190), {
      'neck':   ('spine', 'root', (300, 120), (300, 20)),
      'hand':   ('spine', 'root', (320, 290), (250, 290)),
      'shield': ('spine', 'root', (200, 400), (200, 150)),
      'cloak1': ('spine', 'root', (400, 480), (470, 640)),
      'cloak2': ('cloak1', 'bone', (470, 640), (560, 790)),
    }, [
      ('bone', 'hand', [('img', 'hand')]),
      ('bone', 'shield', [('img', 'shield')]),
      ('bone', 'neck', [('img', 'head')]),
      ('bone', 'cloak1', [('bone', 'cloak2', [])]),
      ('img', 'cloak'),
    ], {'cloak': _mesh([(400, 480), (470, 640), (560, 790)], ['cloak1', 'cloak2'], 4, 24, 40)}, 'sentinel'),
  'boss_30': _spec((280, 860), (270, 480), (260, 150), {
      'neck':  ('spine', 'root', (370, 130), (370, 20)),
      'arm_n': ('spine', 'root', (80, 200), (80, 560)),
      'arm_f': ('spine', 'root', (405, 255), (500, 540)),
    }, [
      ('bone', 'arm_n', [('img', 'arm_n')]),
      ('bone', 'neck', [('img', 'head')]),
      ('bone', 'arm_f', [('img', 'arm_f')]),
    ], {}, 'juggernaut', body_cols=11),
  'boss_40': _spec((270, 870), (300, 480), (320, 200), {
      'neck':  ('spine', 'root', (320, 150), (320, 10)),
      'sword': ('spine', 'root', (280, 415), (80, 610)),
      'arm_f': ('spine', 'root', (405, 305), (415, 470)),
    }, [
      ('bone', 'sword', [('img', 'hand'), ('img', 'sword')]),
      ('bone', 'neck', [('img', 'head')]),
      ('bone', 'arm_f', [('img', 'arm_f')]),
    ], {}, 'trickster'),
  'boss_50': _spec((300, 880), (290, 480), (290, 200), {
      'neck':  ('spine', 'root', (260, 190), (260, 60)),
      'arm_f': ('spine', 'root', (370, 210), (368, 490)),
      'sword': ('arm_f', 'bone', (368, 490), (5, 805)),
    }, [
      ('bone', 'arm_f', [('bone', 'sword', [('img', 'sword')]), ('img', 'arm_f')]),
      ('bone', 'neck', [('img', 'head')]),
    ], {}, 'glasscannon'),
  'boss_60': _spec((320, 840), (300, 520), (290, 200), {
      'neck':  ('spine', 'root', (290, 165), (290, 30)),
      'arm_n': ('spine', 'root', (225, 255), (20, 300)),
    }, [
      ('bone', 'arm_n', [('img', 'arm_n')]),
      ('bone', 'neck', [('img', 'head')]),
    ], {}, 'aggressor'),
  'boss_70': _spec((330, 880), (310, 500), (310, 220), {
      'neck':  ('spine', 'root', (300, 210), (300, 30)),
      'sword': ('spine', 'root', (185, 425), (40, 885)),
      'cape1': ('spine', 'root', (405, 560), (480, 700)),
      'cape2': ('cape1', 'bone', (480, 700), (580, 860)),
    }, [
      ('bone', 'sword', [('img', 'hand'), ('img', 'guard'), ('img', 'sword')]),
      ('bone', 'neck', [('img', 'head')]),
      ('bone', 'cape1', [('bone', 'cape2', [])]),
      ('img', 'cape'),
    ], {'cape': _mesh([(405, 560), (480, 700), (580, 860)], ['cape1', 'cape2'], 4, 24, 40)}, 'balanced'),
  'boss_80': _spec((300, 880), (290, 500), (290, 230), {
      'neck':  ('spine', 'root', (300, 245), (300, 30)),
      'arm_n': ('spine', 'root', (215, 365), (215, 600)),
    }, [
      ('bone', 'arm_n', [('img', 'arm_n')]),
      ('bone', 'neck', [('img', 'head')]),
    ], {}, 'sentinel'),
  'boss_90': _spec((260, 870), (250, 500), (240, 250), {
      'neck':    ('spine', 'root', (240, 230), (240, 20)),
      'lantern': ('spine', 'root', (44, 140), (44, 395)),
      'crook':   ('spine', 'root', (378, 215), (410, 20)),
    }, [
      ('bone', 'lantern', [('img', 'lantern')]),
      ('bone', 'crook', [('img', 'crook')]),
      ('bone', 'neck', [('img', 'head')]),
    ], {}, 'trickster'),
}


# ---------------------------------------------------------------------------------------------------------------
def tremble(t0, t1, base, amp=1.2, every=2):
    """a held pose that shakes a little (x), from t0 to t1, around base"""
    return [(t0 + every * k, base + (amp if k % 2 else -amp), 'lin') for k in range((t1 - t0) // every)]


def boss_10():
    A = bcommon(arms=('pole', 'upper_f'), arm_k=(0.25, 0.6))
    A['idle']['tracks'][('pole', 'r')] = K((0, 0), (70, -0.012), (150, 0))
    A['idle']['tracks'][('fore_f', 'r')] = K((0, 0), (80, 0.02), (150, 0))
    # Slash: the low sword cocks back and whips forward across his legs. The blow lands at frame 13
    A['mv_slash'] = dict(frames=36, tracks={
        (P, 'x'): lunge(9, 13, 5, 8, 36),
        ('spine', 'r'): K((0, 0), (9, 0.04, 'in'), (13, -0.07, 'out'), (22, -0.05), (36, 0)),
        ('neck', 'r'): K((0, 0), (9, 0.02, 'in'), (13, -0.05, 'out'), (36, 0)),
        ('upper_f', 'r'): K((0, 0), (9, -0.08, 'in'), (13, 0.32, 'out'), (22, 0.26), (36, 0)),
        ('fore_f', 'r'): K((0, 0), (9, -0.06, 'in'), (13, 0.2, 'out'), (36, 0)),
        ('pole', 'r'): K((0, 0), (13, 0.02, 'out'), (24, -0.01), (36, 0)),
    })
    # Cleave: a long step and a wide sweep of the sword, the banner swaying back with it. The blow lands at frame 24
    A['mv_cleave'] = dict(frames=58, tracks={
        (P, 'x'): lunge(18, 24, 10, 8, 58),
        (P, 'sy'): K((0, 1), (18, 0.975, 'in'), (24, 1.015, 'out'), (34, 1), (58, 1)),
        ('spine', 'r'): K((0, 0), (18, 0.08, 'in'), (24, -0.1, 'out'), (34, -0.08), (58, 0)),
        ('neck', 'r'): K((0, 0), (18, 0.04, 'in'), (24, -0.06, 'out'), (58, 0)),
        ('upper_f', 'r'): K((0, 0), (18, -0.1, 'in'), (24, 0.46, 'out'), (34, 0.4), (58, 0)),
        ('fore_f', 'r'): K((0, 0), (18, -0.08, 'in'), (24, 0.26, 'out'), (58, 0)),
        ('pole', 'r'): K((0, 0), (18, -0.02), (26, 0.03, 'out'), (40, -0.01), (58, 0)),
    })
    # Sunder: he heaves the banner up and drives its pole down into the floor, dropping his weight on it.
    # The blow lands at frame 27
    A['mv_sunder'] = dict(frames=62, tracks={
        (P, 'y'): K((0, 0), (20, -8, 'in'), (27, 8, 'out'), (40, 5), (62, 0)),
        (P, 'sy'): K((0, 1), (20, 1.025, 'in'), (27, 0.96, 'out'), (40, 0.975), (62, 1)),
        (P, 'x'): K((0, 0), (20, 4, 'in'), (27, -6, 'out'), (40, -4), (62, 0)),
        ('spine', 'r'): K((0, 0), (20, 0.05, 'in'), (27, -0.1, 'out'), (40, -0.07), (62, 0)),
        ('neck', 'r'): K((0, 0), (20, 0.05, 'in'), (27, -0.08, 'out'), (62, 0)),
        ('pole', 'y'): K((0, 0), (20, -26, 'in'), (27, 2, 'out'), (34, 0), (62, 0)),
        ('pole', 'r'): K((0, 0), (20, 0.03, 'in'), (27, -0.03, 'out'), (40, 0.01), (62, 0)),
        ('upper_f', 'r'): K((0, 0), (20, -0.06), (27, 0.12, 'out'), (62, 0)),
    })
    # Focus: he plants the banner and stands still, breathing in once, hard
    A['mv_focus'] = dict(frames=70, tracks={
        (P, 'y'): K((0, 0), (16, 6, 'out'), (54, 6), (70, 0)),
        (P, 'sy'): K((0, 1), (16, 0.98, 'out'), (34, 0.988), (54, 0.98), (70, 1)),
        (P, 'x'): [(0, 0, 'lin')] + shake(22, 50, 0.5, 1.5, every=2)[1:] + [(70, 0, 'io')],
        ('spine', 'sx'): K((0, 1), (16, 1), (34, 1.03), (54, 1.015), (70, 1)),
        ('neck', 'r'): K((0, 0), (16, -0.06, 'out'), (34, 0.03), (54, -0.05), (70, 0)),
        ('upper_f', 'r'): K((0, 0), (16, -0.05, 'out'), (54, -0.05), (70, 0)),
        ('pole', 'r'): K((0, 0), (16, 0.015), (54, 0.015), (70, 0)),
    })
    return finish(A, 'mv_slash', 'mv_cleave', 'mv_focus')


def boss_20():
    A = bcommon(cape=('cloak1', 'cloak2'), heavy=0.9, arms=('hand', 'shield'), arm_k=(0.3, 0.12))
    cloak = lambda keys: chain(('cloak1', 'cloak2'), K(*keys), (1, 1.6))
    # Arcane Bolt: the lit hand drives forward past the shield's rim and snaps back. The bolt leaves at frame 14
    A['mv_arcanebolt'] = dict(frames=44, tracks={
        (P, 'x'): lunge(8, 14, 4, 6, 44),
        ('spine', 'r'): K((0, 0), (8, 0.04, 'in'), (14, -0.06, 'out'), (24, -0.04), (44, 0)),
        ('neck', 'r'): K((0, 0), (8, 0.02, 'in'), (14, -0.05, 'out'), (44, 0)),
        ('hand', 'x'): K((0, 0), (8, 8, 'in'), (14, -22, 'out'), (24, -18), (44, 0)),
        ('hand', 'y'): K((0, 0), (8, 2, 'in'), (14, -6, 'out'), (44, 0)),
        ('shield', 'r'): K((0, 0), (8, 0.01), (14, 0.025, 'out'), (44, 0)),
        **cloak([(0, 0), (14, -0.04, 'out'), (28, 0.015), (44, 0)]),
    })
    # Mana Ward: the shield comes square in front of him and he sets his feet behind it, the hand drawn in
    A['mv_manaward'] = dict(frames=56, tracks={
        (P, 'y'): K((0, 0), (12, 6, 'out'), (42, 6), (56, 0)),
        (P, 'sy'): K((0, 1), (12, 0.975, 'out'), (42, 0.975), (56, 1)),
        ('spine', 'r'): K((0, 0), (12, 0.04, 'out'), (42, 0.04), (56, 0)),
        ('neck', 'r'): K((0, 0), (12, 0.06, 'out'), (42, 0.06), (56, 0)),
        ('shield', 'x'): K((0, 0), (12, 8, 'out'), (42, 8), (56, 0)),
        ('shield', 'r'): K((0, 0), (12, -0.03, 'out'), (30, -0.025), (42, -0.03), (56, 0)),
        ('hand', 'x'): K((0, 0), (12, 10, 'out'), (42, 10), (56, 0)),
        **cloak([(0, 0), (12, 0.03), (42, 0.02), (56, 0)]),
    })
    # Dispel: a sweep of the shield out and back, the hand flung open behind it. The wave breaks at frame 18
    A['mv_dispel'] = dict(frames=50, tracks={
        (P, 'x'): K((0, 0), (10, 4), (18, -6, 'out'), (30, -3), (50, 0)),
        ('spine', 'r'): K((0, 0), (10, 0.04, 'in'), (18, -0.06, 'out'), (30, 0.015), (50, 0)),
        ('shield', 'r'): K((0, 0), (10, 0.04, 'in'), (18, -0.05, 'out'), (30, 0.015), (50, 0)),
        ('shield', 'x'): K((0, 0), (10, 6, 'in'), (18, -4, 'out'), (50, 0)),
        ('hand', 'x'): K((0, 0), (10, 6, 'in'), (18, -16, 'out'), (30, -6), (50, 0)),
        ('hand', 'y'): K((0, 0), (10, 4), (18, -8, 'out'), (50, 0)),
        **cloak([(0, 0), (10, 0.03), (20, -0.05, 'out'), (34, 0.02), (50, 0)]),
    })
    # Siphon: he leans back behind the shield, the lit hand pulling in to his chest, which swells with it
    A['mv_siphon'] = dict(frames=60, tracks={
        (P, 'x'): K((0, 0), (16, 6, 'out'), (44, 5), (60, 0)),
        ('spine', 'r'): K((0, 0), (16, 0.06, 'out'), (44, 0.05), (60, 0)),
        ('spine', 'sx'): K((0, 1), (16, 1), (30, 1.035), (44, 1.025), (60, 1)),
        ('neck', 'r'): K((0, 0), (16, 0.07, 'out'), (30, 0.09), (60, 0)),
        ('hand', 'x'): K((0, 0), (16, 14, 'out'), (44, 12), (60, 0)),
        ('shield', 'r'): K((0, 0), (16, 0.02, 'out'), (44, 0.015), (60, 0)),
    })
    return finish(A, 'mv_arcanebolt', 'mv_dispel', 'mv_siphon')


def boss_30():
    A = bcommon(heavy=0.7, arms=('arm_n', 'arm_f'), arm_k=(-0.35, 0.5))
    A['idle']['tracks'][('spine', 'sx')] = K((0, 1), (75, 1.018), (150, 1))
    # Force Wave: the great fist swings back and up, and he brings it down into the floor with all his weight.
    # The blow lands at frame 26
    A['mv_forcewave'] = dict(frames=64, tracks={
        (P, 'y'): K((0, 0), (20, -6, 'in'), (26, 10, 'out'), (38, 7), (64, 0)),
        (P, 'sy'): K((0, 1), (20, 1.02, 'in'), (26, 0.95, 'out'), (40, 0.97), (64, 1)),
        (P, 'x'): [(0, 0, 'lin'), (20, 0, 'in'), (26, -3, 'lin')] + shake(28, 40, 3, 0.5, every=2)[1:] + [(64, 0, 'io')],
        ('spine', 'r'): K((0, 0), (20, 0.07, 'in'), (26, -0.1, 'out'), (40, -0.07), (64, 0)),
        ('neck', 'r'): K((0, 0), (20, 0.05, 'in'), (26, -0.07, 'out'), (64, 0)),
        ('arm_n', 'r'): K((0, 0), (20, -0.42, 'in'), (26, 0.02, 'out'), (40, 0.01), (64, 0)),
        ('arm_f', 'r'): K((0, 0), (20, -0.08), (26, 0.1, 'out'), (64, 0)),
    })
    # Mana Ward: he hunches, arms drawn in before him, and holds there like a shut gate
    A['mv_manaward'] = dict(frames=56, tracks={
        (P, 'y'): K((0, 0), (12, 8, 'out'), (42, 8), (56, 0)),
        (P, 'sy'): K((0, 1), (12, 0.97, 'out'), (42, 0.97), (56, 1)),
        ('spine', 'r'): K((0, 0), (12, -0.05, 'out'), (42, -0.05), (56, 0)),
        ('neck', 'r'): K((0, 0), (12, -0.06, 'out'), (42, -0.06), (56, 0)),
        ('arm_n', 'r'): K((0, 0), (12, -0.16, 'out'), (42, -0.16), (56, 0)),
        ('arm_f', 'r'): K((0, 0), (12, 0.18, 'out'), (42, 0.18), (56, 0)),
    })
    # Dispel: the bone arm rakes across in front of him. The rake lands at frame 18
    A['mv_dispel'] = dict(frames=48, tracks={
        (P, 'x'): K((0, 0), (10, 4), (18, -6, 'out'), (30, -3), (48, 0)),
        ('spine', 'r'): K((0, 0), (10, 0.05, 'in'), (18, -0.07, 'out'), (30, -0.03), (48, 0)),
        ('arm_f', 'r'): K((0, 0), (10, -0.12, 'in'), (18, 0.42, 'out'), (30, 0.3), (48, 0)),
        ('arm_n', 'r'): K((0, 0), (10, -0.04), (18, -0.1, 'out'), (48, 0)),
        ('neck', 'r'): K((0, 0), (18, -0.05, 'out'), (48, 0)),
    })
    # Shatterhex: both arms, the bone rake then the fist, hammered down one after the other. Blows at 16 and 30
    A['mv_shatterhex'] = dict(frames=66, tracks={
        (P, 'x'): K((0, 0), (10, 4), (16, -5, 'out'), (22, -2), (30, -7, 'out'), (44, -4), (66, 0)),
        (P, 'y'): K((0, 0), (24, -4, 'in'), (30, 8, 'out'), (44, 5), (66, 0)),
        (P, 'sy'): K((0, 1), (24, 1.015, 'in'), (30, 0.96, 'out'), (44, 0.975), (66, 1)),
        ('spine', 'r'): K((0, 0), (10, 0.04, 'in'), (16, -0.06, 'out'), (24, 0.06, 'in'), (30, -0.1, 'out'), (44, -0.06), (66, 0)),
        ('arm_f', 'r'): K((0, 0), (10, -0.1, 'in'), (16, 0.38, 'out'), (26, 0.3), (40, 0.1), (66, 0)),
        ('arm_n', 'r'): K((0, 0), (16, -0.1), (24, -0.4, 'in'), (30, 0.02, 'out'), (44, 0.01), (66, 0)),
        ('neck', 'r'): K((0, 0), (16, -0.04, 'out'), (24, 0.04), (30, -0.07, 'out'), (66, 0)),
    })
    return finish(A, 'mv_shatterhex', 'mv_forcewave', 'mv_dispel')


def boss_40():
    A = bcommon(arms=('sword', 'arm_f'), arm_k=(0.4, 0.5))
    A['idle']['tracks'][(P, 'y')] = K((0, 0), (75, -4), (150, 0))   # he hangs in the mist
    A['idle']['tracks'][('sword', 'r')] = K((0, 0), (75, 0.03), (150, 0))
    # Arrow Volley: three fast cuts of the blade, flicked up and back. Blows at frames 12, 22, 32
    flick = lambda t: [(t - 4, 0.24, 'in'), (t, -0.04, 'out'), (t + 4, 0.02)]
    A['mv_arrowvolley'] = dict(frames=60, tracks={
        (P, 'x'): K((0, 0), (8, 3), (12, -4, 'out'), (18, 0), (22, -5, 'out'), (28, -1), (32, -6, 'out'), (44, -2), (60, 0)),
        ('spine', 'r'): K((0, 0), (8, 0.03), (12, -0.04, 'out'), (22, -0.05, 'out'), (32, -0.06, 'out'), (46, -0.02), (60, 0)),
        ('sword', 'r'): K((0, 0), *flick(12), *flick(22), *flick(32), (46, 0.02), (60, 0)),
        ('neck', 'r'): K((0, 0), (12, -0.03), (32, -0.05, 'out'), (60, 0)),
    })
    # Snap Shot: one rising cut, the blade whipped up toward the hunter and back down. The blow lands at frame 12
    A['mv_snapshot'] = dict(frames=36, tracks={
        (P, 'x'): lunge(8, 12, 4, 7, 36),
        ('spine', 'r'): K((0, 0), (8, 0.05, 'in'), (12, -0.07, 'out'), (22, -0.04), (36, 0)),
        ('neck', 'r'): K((0, 0), (8, 0.02, 'in'), (12, -0.05, 'out'), (36, 0)),
        ('sword', 'r'): K((0, 0), (8, -0.08, 'in'), (12, 0.48, 'out'), (20, 0.4), (36, 0)),
        ('sword', 'x'): K((0, 0), (8, 4, 'in'), (12, -4, 'out'), (36, 0)),
    })
    # Tumble: he sinks into the mist and rises again
    A['mv_tumble'] = dict(frames=48, tracks={
        (P, 'y'): K((0, 0), (10, 24, 'out'), (24, 22), (32, -12, 'out'), (40, -3), (48, 0)),
        (P, 'sy'): K((0, 1), (10, 0.91, 'out'), (24, 0.92), (32, 1.04, 'out'), (48, 1)),
        (P, 'sx'): K((0, 1), (10, 1.03, 'out'), (24, 1.025), (32, 0.985, 'out'), (48, 1)),
        ('spine', 'r'): K((0, 0), (10, -0.1, 'out'), (24, -0.09), (34, 0.03), (48, 0)),
        ('neck', 'r'): K((0, 0), (10, -0.08, 'out'), (26, -0.06), (48, 0)),
        ('sword', 'r'): K((0, 0), (10, -0.08, 'out'), (24, -0.07), (34, 0.1), (48, 0)),
    })
    # Flame Arrow: the blade rises high toward the hunter, holds there trembling, and comes down in one cut.
    # The blow lands at frame 30
    A['mv_flamearrow'] = dict(frames=60, tracks={
        (P, 'x'): K((0, 0), (12, 5), *tremble(14, 26, 5), (26, 5, 'in'), (30, -8, 'out'), (40, -5), (60, 0)),
        ('spine', 'r'): K((0, 0), (12, 0.07), (26, 0.08, 'in'), (30, -0.09, 'out'), (42, -0.05), (60, 0)),
        ('neck', 'r'): K((0, 0), (12, 0.03), (30, -0.06, 'out'), (60, 0)),
        ('sword', 'r'): K((0, 0), (12, 0.55, 'out'), (26, 0.6, 'in'), (30, -0.06, 'out'), (40, -0.03), (60, 0)),
        ('sword', 'y'): K((0, 0), (12, -14, 'out'), (26, -16, 'in'), (30, 2, 'out'), (60, 0)),
    })
    return finish(A, 'mv_snapshot', 'mv_flamearrow', 'mv_arrowvolley')


def boss_50():
    A = bcommon(arms=('arm_f', 'sword'), arm_k=(-0.3, -0.2))
    A['idle']['tracks'][('neck', 'sy')] = K((0, 1), (40, 1.02), (80, 0.995), (150, 1))   # the fire on his head
    # His greatsword lies across him with its point at the picture's edge: every cut draws it back up his body and
    # drives it down onto that line again.
    # Slash: a short draw and cut. The blow lands at frame 13
    A['mv_slash'] = dict(frames=38, tracks={
        (P, 'x'): lunge(9, 13, 5, 7, 38),
        ('spine', 'r'): K((0, 0), (9, 0.05, 'in'), (13, -0.07, 'out'), (22, -0.04), (38, 0)),
        ('neck', 'r'): K((0, 0), (9, 0.02, 'in'), (13, -0.05, 'out'), (38, 0)),
        ('arm_f', 'r'): K((0, 0), (9, -0.1, 'in'), (13, 0.02, 'out'), (38, 0)),
        ('sword', 'r'): K((0, 0), (9, -0.16, 'in'), (13, 0.015, 'out'), (38, 0)),
    })
    # Cleave: he hauls the blade high and back and brings it all the way down. The blow lands at frame 24
    A['mv_cleave'] = dict(frames=58, tracks={
        (P, 'x'): lunge(18, 24, 9, 8, 58),
        (P, 'sy'): K((0, 1), (18, 1.015, 'in'), (24, 0.97, 'out'), (36, 0.985), (58, 1)),
        ('spine', 'r'): K((0, 0), (18, 0.08, 'in'), (24, -0.1, 'out'), (36, -0.07), (58, 0)),
        ('neck', 'r'): K((0, 0), (18, 0.04, 'in'), (24, -0.07, 'out'), (58, 0)),
        ('arm_f', 'r'): K((0, 0), (18, -0.2, 'in'), (24, 0.02, 'out'), (58, 0)),
        ('arm_f', 'y'): K((0, 0), (18, -30, 'in'), (24, 0, 'out'), (58, 0)),
        ('sword', 'r'): K((0, 0), (18, -0.3, 'in'), (24, 0.015, 'out'), (58, 0)),
    })
    # Oath Strike: a slow draw, a held breath, and one heavy cut that drops him onto it. The blow lands at frame 34
    A['mv_oathstrike'] = dict(frames=72, tracks={
        (P, 'x'): K((0, 0), (22, 8, 'out'), *tremble(24, 30, 8, 0.8), (30, 8, 'in'), (34, -8, 'out'), (46, -5), (72, 0)),
        (P, 'y'): K((0, 0), (22, -6, 'out'), (30, -7, 'in'), (34, 8, 'out'), (46, 5), (72, 0)),
        (P, 'sy'): K((0, 1), (22, 1.02, 'out'), (30, 1.025, 'in'), (34, 0.95, 'out'), (48, 0.975), (72, 1)),
        ('spine', 'r'): K((0, 0), (22, 0.09, 'out'), (30, 0.1, 'in'), (34, -0.12, 'out'), (48, -0.08), (72, 0)),
        ('neck', 'r'): K((0, 0), (22, 0.05), (34, -0.09, 'out'), (72, 0)),
        ('arm_f', 'r'): K((0, 0), (22, -0.22, 'out'), (30, -0.24, 'in'), (34, 0.02, 'out'), (72, 0)),
        ('arm_f', 'y'): K((0, 0), (22, -36, 'out'), (30, -38, 'in'), (34, 0, 'out'), (72, 0)),
        ('sword', 'r'): K((0, 0), (22, -0.34, 'out'), (30, -0.36, 'in'), (34, 0.015, 'out'), (72, 0)),
    })
    # Temper: he straightens, the fire on his head climbing, the blade lifted a little and set down again
    A['mv_temper'] = dict(frames=64, tracks={
        (P, 'sy'): K((0, 1), (18, 1.02, 'out'), (46, 1.02), (64, 1)),
        ('spine', 'r'): K((0, 0), (18, 0.04, 'out'), (46, 0.03), (64, 0)),
        ('neck', 'sy'): K((0, 1), (14, 1.05, 'out'), (24, 1.02), (34, 1.05), (46, 1.03), (64, 1)),
        ('neck', 'r'): K((0, 0), (18, 0.05, 'out'), (46, 0.04), (64, 0)),
        ('arm_f', 'y'): K((0, 0), (18, -10, 'out'), (46, -10), (64, 0)),
        ('sword', 'r'): K((0, 0), (18, -0.05, 'out'), (46, -0.05), (64, 0)),
    })
    return finish(A, 'mv_slash', 'mv_oathstrike', 'mv_temper')


def boss_60():
    A = bcommon(arms=('arm_n', 'arm_n'), arm_k=(0.5, 0.5))
    A['idle']['tracks'][('arm_n', 'r')] = K((0, 0), (60, 0.04), (150, 0))
    A['idle']['tracks'][(P, 'y')] = K((0, 0), (75, -3), (150, 0))
    # Slash: the pointing arm rises and cuts down through the air. The blow lands at frame 13
    A['mv_slash'] = dict(frames=36, tracks={
        (P, 'x'): lunge(9, 13, 4, 6, 36),
        ('spine', 'r'): K((0, 0), (9, 0.05, 'in'), (13, -0.06, 'out'), (22, -0.04), (36, 0)),
        ('neck', 'r'): K((0, 0), (9, 0.03, 'in'), (13, -0.05, 'out'), (36, 0)),
        ('arm_n', 'r'): K((0, 0), (9, 0.24, 'in'), (13, -0.14, 'out'), (22, -0.1), (36, 0)),
    })
    # Cleave: the arm swings low and back, then sweeps up across the hunter. The blow lands at frame 24
    A['mv_cleave'] = dict(frames=58, tracks={
        (P, 'x'): lunge(18, 24, 8, 7, 58),
        ('spine', 'r'): K((0, 0), (18, 0.08, 'in'), (24, -0.08, 'out'), (34, -0.06), (58, 0)),
        ('neck', 'r'): K((0, 0), (18, 0.04, 'in'), (24, -0.06, 'out'), (58, 0)),
        ('arm_n', 'r'): K((0, 0), (18, -0.3, 'in'), (24, 0.22, 'out'), (34, 0.18), (58, 0)),
    })
    # Sunder: the arm rises high and he brings it down like an axe, sinking with it. The blow lands at frame 27
    A['mv_sunder'] = dict(frames=62, tracks={
        (P, 'y'): K((0, 0), (20, -8, 'in'), (27, 8, 'out'), (40, 5), (62, 0)),
        (P, 'sy'): K((0, 1), (20, 1.025, 'in'), (27, 0.96, 'out'), (40, 0.975), (62, 1)),
        ('spine', 'r'): K((0, 0), (20, 0.06, 'in'), (27, -0.1, 'out'), (40, -0.07), (62, 0)),
        ('neck', 'r'): K((0, 0), (20, 0.05, 'in'), (27, -0.08, 'out'), (62, 0)),
        ('arm_n', 'r'): K((0, 0), (20, 0.34, 'in'), (27, -0.2, 'out'), (40, -0.15), (62, 0)),
    })
    # Focus: he draws the arm in and stands utterly still, the head tipping back
    A['mv_focus'] = dict(frames=70, tracks={
        (P, 'y'): K((0, 0), (16, 5, 'out'), (54, 5), (70, 0)),
        ('spine', 'sx'): K((0, 1), (16, 1), (34, 1.03), (54, 1.015), (70, 1)),
        ('neck', 'r'): K((0, 0), (16, 0.08, 'out'), (54, 0.08), (70, 0)),
        ('arm_n', 'r'): K((0, 0), (16, -0.12, 'out'), (54, -0.12), (70, 0)),
    })
    return finish(A, 'mv_slash', 'mv_cleave', 'mv_focus')


def boss_70():
    A = bcommon(cape=('cape1', 'cape2'), arms=('sword', 'sword'), arm_k=(-0.2, -0.2))
    cape = lambda keys: chain(('cape1', 'cape2'), K(*keys), (1, 1.6))
    # His greatsword hangs point-down with its point near the floor: a cut lifts it, swings it back up his side and
    # brings it down onto that line.
    # Slash: lift, cock and cut. The blow lands at frame 14
    A['mv_slash'] = dict(frames=40, tracks={
        (P, 'x'): lunge(10, 14, 5, 7, 40),
        ('spine', 'r'): K((0, 0), (10, 0.05, 'in'), (14, -0.07, 'out'), (24, -0.04), (40, 0)),
        ('neck', 'r'): K((0, 0), (10, 0.03, 'in'), (14, -0.05, 'out'), (40, 0)),
        ('sword', 'y'): K((0, 0), (10, -18, 'in'), (14, 0, 'out'), (40, 0)),
        ('sword', 'r'): K((0, 0), (10, -0.36, 'in'), (14, 0.02, 'out'), (24, 0.01), (40, 0)),
        **cape([(0, 0), (14, -0.05, 'out'), (28, 0.02), (40, 0)]),
    })
    # Lunge: he drives forward with the point. The blow lands at frame 16
    A['mv_lunge'] = dict(frames=46, tracks={
        (P, 'x'): lunge(10, 16, 8, 9, 46),
        (P, 'sx'): K((0, 1), (10, 0.98, 'in'), (16, 1.02, 'out'), (30, 1), (46, 1)),
        ('spine', 'r'): K((0, 0), (10, 0.06, 'in'), (16, -0.1, 'out'), (28, -0.07), (46, 0)),
        ('neck', 'r'): K((0, 0), (10, 0.03, 'in'), (16, -0.06, 'out'), (46, 0)),
        ('sword', 'y'): K((0, 0), (10, -20, 'in'), (16, -6, 'out'), (30, -4), (46, 0)),
        ('sword', 'r'): K((0, 0), (10, -0.2, 'in'), (16, -0.02, 'out'), (46, 0)),
        **cape([(0, 0), (10, 0.03), (18, -0.06, 'out'), (32, 0.02), (46, 0)]),
    })
    # Guard: the sword comes up before him, blade upright, and he holds it there
    A['mv_guard'] = dict(frames=56, tracks={
        (P, 'y'): K((0, 0), (12, 5, 'out'), (42, 5), (56, 0)),
        ('spine', 'r'): K((0, 0), (12, 0.04, 'out'), (42, 0.04), (56, 0)),
        ('neck', 'r'): K((0, 0), (12, 0.05, 'out'), (42, 0.05), (56, 0)),
        ('sword', 'y'): K((0, 0), (12, -16, 'out'), (42, -16), (56, 0)),
        ('sword', 'x'): K((0, 0), (12, 5, 'out'), (42, 5), (56, 0)),
        ('sword', 'r'): K((0, 0), (12, -0.3, 'out'), (30, -0.28), (42, -0.3), (56, 0)),
        **cape([(0, 0), (12, 0.02), (42, 0.015), (56, 0)]),
    })
    # Focus: he lifts his chin and stands taller, the train settling behind him
    A['mv_focus'] = dict(frames=70, tracks={
        (P, 'sy'): K((0, 1), (18, 1.02, 'out'), (54, 1.02), (70, 1)),
        ('spine', 'sx'): K((0, 1), (18, 1), (34, 1.03), (54, 1.015), (70, 1)),
        ('neck', 'r'): K((0, 0), (18, 0.06, 'out'), (54, 0.06), (70, 0)),
        ('sword', 'y'): K((0, 0), (18, -6, 'out'), (54, -6), (70, 0)),
        **cape([(0, 0), (30, 0.03), (54, -0.01), (70, 0)]),
    })
    return finish(A, 'mv_slash', 'mv_lunge', 'mv_focus')


def boss_80():
    A = bcommon(heavy=0.85, arms=('arm_n', 'arm_n'), arm_k=(0.6, 0.6))
    # Arcane Bolt: the gauntlet draws back and punches out at the hunter. The bolt leaves at frame 14
    A['mv_arcanebolt'] = dict(frames=44, tracks={
        (P, 'x'): lunge(8, 14, 4, 7, 44),
        ('spine', 'r'): K((0, 0), (8, 0.04, 'in'), (14, -0.06, 'out'), (24, -0.04), (44, 0)),
        ('neck', 'r'): K((0, 0), (8, 0.02, 'in'), (14, -0.04, 'out'), (44, 0)),
        ('arm_n', 'r'): K((0, 0), (8, -0.18, 'in'), (14, 0.4, 'out'), (24, 0.34), (44, 0)),
    })
    # Mana Ward: the gauntlet comes up across his chest and he braces behind it
    A['mv_manaward'] = dict(frames=56, tracks={
        (P, 'y'): K((0, 0), (12, 6, 'out'), (42, 6), (56, 0)),
        (P, 'sy'): K((0, 1), (12, 0.975, 'out'), (42, 0.975), (56, 1)),
        ('spine', 'r'): K((0, 0), (12, 0.04, 'out'), (42, 0.04), (56, 0)),
        ('neck', 'r'): K((0, 0), (12, 0.05, 'out'), (42, 0.05), (56, 0)),
        ('arm_n', 'r'): K((0, 0), (12, 0.5, 'out'), (30, 0.47), (42, 0.5), (56, 0)),
        ('arm_n', 'y'): K((0, 0), (12, -8, 'out'), (42, -8), (56, 0)),
    })
    # Dispel: the gauntlet sweeps out in front of him and back. The wave breaks at frame 18
    A['mv_dispel'] = dict(frames=50, tracks={
        (P, 'x'): K((0, 0), (10, 4), (18, -6, 'out'), (30, -3), (50, 0)),
        ('spine', 'r'): K((0, 0), (10, 0.04, 'in'), (18, -0.06, 'out'), (30, 0.015), (50, 0)),
        ('arm_n', 'r'): K((0, 0), (10, -0.15, 'in'), (18, 0.42, 'out'), (30, 0.16), (50, 0)),
        ('neck', 'r'): K((0, 0), (18, -0.04, 'out'), (50, 0)),
    })
    # Siphon: he leans back under his ring of light, the hand opening at his side, the chest swelling
    A['mv_siphon'] = dict(frames=60, tracks={
        (P, 'x'): K((0, 0), (16, 5, 'out'), (44, 4), (60, 0)),
        ('spine', 'r'): K((0, 0), (16, 0.05, 'out'), (44, 0.04), (60, 0)),
        ('spine', 'sx'): K((0, 1), (16, 1), (30, 1.03), (44, 1.02), (60, 1)),
        ('neck', 'r'): K((0, 0), (16, 0.06, 'out'), (30, 0.08), (60, 0)),
        ('arm_n', 'r'): K((0, 0), (16, -0.12, 'out'), (44, -0.1), (60, 0)),
    })
    return finish(A, 'mv_arcanebolt', 'mv_dispel', 'mv_siphon', cap={'arm_n': 0.7})   # the patch at his waist


def boss_90():
    A = bcommon(arms=('lantern', 'crook'), arm_k=(-0.4, 0.2))
    A['idle']['tracks'][('lantern', 'r')] = K((0, 0), (40, -0.04), (110, 0.01), (150, 0))   # the lantern swings
    A['idle']['tracks'][('crook', 'r')] = K((0, 0), (80, -0.015), (150, 0))
    # Arrow Volley: three swings of the lantern at the hunter, each one a flare. Blows at frames 12, 24, 36
    swing = lambda t: [(t - 5, -0.16, 'in'), (t, 0.02, 'out'), (t + 5, -0.03)]
    A['mv_arrowvolley'] = dict(frames=64, tracks={
        (P, 'x'): K((0, 0), (8, 3), (12, -4, 'out'), (20, 0), (24, -5, 'out'), (32, -1), (36, -6, 'out'), (48, -2), (64, 0)),
        ('spine', 'r'): K((0, 0), (8, 0.03), (12, -0.04, 'out'), (24, -0.05, 'out'), (36, -0.06, 'out'), (50, -0.02), (64, 0)),
        ('lantern', 'r'): K((0, 0), *swing(12), *swing(24), *swing(36), (50, 0.01), (64, 0)),
        ('lantern', 'y'): K((0, 0), (7, 4), (12, -4, 'out'), (19, 4), (24, -4, 'out'), (31, 4), (36, -4, 'out'), (50, 0), (64, 0)),
    })
    # Snap Shot: the crook jabs forward over his head. The blow lands at frame 12
    A['mv_snapshot'] = dict(frames=36, tracks={
        (P, 'x'): lunge(8, 12, 4, 6, 36),
        ('spine', 'r'): K((0, 0), (8, 0.05, 'in'), (12, -0.07, 'out'), (22, -0.04), (36, 0)),
        ('neck', 'r'): K((0, 0), (8, 0.03, 'in'), (12, -0.06, 'out'), (36, 0)),
        ('crook', 'r'): K((0, 0), (8, 0.08, 'in'), (12, -0.16, 'out'), (22, -0.12), (36, 0)),
        ('crook', 'x'): K((0, 0), (8, 6, 'in'), (12, -10, 'out'), (36, 0)),
        ('lantern', 'r'): K((0, 0), (12, -0.06, 'out'), (26, 0.02), (36, 0)),
    })
    # Tumble: he folds down into his rags and rises, the lantern swinging
    A['mv_tumble'] = dict(frames=48, tracks={
        (P, 'y'): K((0, 0), (10, 24, 'out'), (24, 22), (32, -10, 'out'), (40, -3), (48, 0)),
        (P, 'sy'): K((0, 1), (10, 0.91, 'out'), (24, 0.92), (32, 1.035, 'out'), (48, 1)),
        (P, 'sx'): K((0, 1), (10, 1.03, 'out'), (24, 1.025), (32, 0.985, 'out'), (48, 1)),
        ('spine', 'r'): K((0, 0), (10, -0.1, 'out'), (24, -0.09), (34, 0.03), (48, 0)),
        ('neck', 'r'): K((0, 0), (10, -0.08, 'out'), (26, -0.06), (48, 0)),
        ('lantern', 'r'): K((0, 0), (10, -0.1), (20, 0.02), (30, -0.08), (40, 0.01), (48, 0)),
    })
    # Flame Arrow: the lantern swings far back, hangs there, and is flung at the hunter. The blow lands at frame 30
    A['mv_flamearrow'] = dict(frames=60, tracks={
        (P, 'x'): K((0, 0), (12, 5), *tremble(14, 26, 5), (26, 5, 'in'), (30, -8, 'out'), (40, -5), (60, 0)),
        ('spine', 'r'): K((0, 0), (12, 0.07), (26, 0.08, 'in'), (30, -0.09, 'out'), (42, -0.05), (60, 0)),
        ('neck', 'r'): K((0, 0), (12, 0.03), (30, -0.06, 'out'), (60, 0)),
        ('lantern', 'r'): K((0, 0), (12, -0.24, 'out'), (26, -0.26, 'in'), (30, 0.02, 'out'), (38, -0.05), (48, 0.01), (60, 0)),
        ('lantern', 'x'): K((0, 0), (12, 10, 'out'), (26, 10, 'in'), (30, -2, 'out'), (60, 0)),
        ('crook', 'r'): K((0, 0), (12, 0.04), (30, -0.05, 'out'), (60, 0)),
    })
    return finish(A, 'mv_snapshot', 'mv_flamearrow', 'mv_arrowvolley', cap={'neck': 0.55})   # the hood's tip, cut from the head



# ---------------------------------------------------------------------------------------------------------------
# W1497 — the second pass (owner 2026-12-08: "make them more dramatic and interactive with their movements").
# Most of the new drama is in the whole figure (the pose node: lean, crouch, lunge, recoil, topple), which cannot open a
# gap in the painting; the limbs swing only a little further than before (a big limb swing shows what is painted over
# behind it). New for every boss:
#   intro   the fight opens: a crouch, a rise, the head thrown back, the weapon up, then the lean in
#   brace   the hunter winds up a heavy blow: he sets his feet and turns his shoulder to it
#   taunt   he has landed a crit, or turned the hunter's blow aside: a lean in, a flourish, a hop
#   idle2   under a third of his health (the number input `hp`, 0 to 100): leaning in, breathing hard, trembling
#   and the moves he had: a deeper wind-up and a harder drive (the pose 1.8 times), a judder when a blow lands, a real
#   stagger when he is hit, a crit that knocks him back a step, and a death that takes him to his knees and over.
def bcommon(**kw):
    A = common(**kw)
    A['__kw'] = kw
    return A


def _amp(keys, k, base=0.0):
    return [(f, base + (v - base) * k, e) for f, v, e in keys]


AMP = {'x': 2.6, 'y': 2.0, 'sx': 2.4, 'sy': 2.4}   # owner 2026-12-08 on the Floor 10 sample: "a bit bigger" (was 1.8, 1.5, 1.8)


def _louder(an, limb=1.3, trunk=1.8):
    t = an['tracks']
    for (tgt, prop) in list(t):
        if tgt == P:
            t[(tgt, prop)] = _amp(t[(tgt, prop)], AMP.get(prop, 1.0), 1.0 if prop in ('sx', 'sy') else 0.0)
        elif tgt in ('spine', 'neck'):
            t[(tgt, prop)] = _amp(t[(tgt, prop)], trunk, 1.0 if prop in ('sx', 'sy') else 0.0)
        else:
            t[(tgt, prop)] = _amp(t[(tgt, prop)], limb, 1.0 if prop in ('sx', 'sy') else 0.0)


def _boost(an, pose=1.5, trunk=1.4, limb=1.25):
    """the new reactions, bigger by the same rule (owner: \"a bit bigger\")"""
    t = an['tracks']
    for (tgt, prop) in list(t):
        k = pose if tgt == P else trunk if tgt in ('spine', 'neck') else limb
        t[(tgt, prop)] = _amp(t[(tgt, prop)], k, 1.0 if prop in ('sx', 'sy') else 0.0)


def _land(an):
    """the frame a blow lands: the pose's furthest reach toward the hunter, or (a blow straight down) its lowest point"""
    t = an['tracks']
    px = t.get((P, 'x'))
    if px and min(v for _, v, _ in px) < -2:
        return min(px, key=lambda k: k[1])[0]
    py = t.get((P, 'y'))
    if py and max(v for _, v, _ in py) > 4:
        return max(py, key=lambda k: k[1])[0]
    return None


def _judder(an, f, amp):
    end = min(an['frames'], f + 14)
    an['tracks'][(P, 'r')] = shake(f, end, amp, amp * 0.15, every=2) + ([(an['frames'], 0, 'io')] if end < an['frames'] else [])


def drama(A, heavy_move):
    kw = A.pop('__kw')
    h = kw.get('heavy', 1.0)
    n, f = kw.get('arms', ('upper_n', 'upper_f'))
    kn, kf = kw.get('arm_k', (1.0, 1.0))
    cape, cape_amps = kw.get('cape', ()), kw.get('cape_amps', (1, 1.6))
    cp = lambda keys: chain(cape, K(*keys), cape_amps) if cape else {}
    arm = lambda keys, k: sc(K(*keys), k)

    # the moves he had, louder; a judder where each blow lands (the heavy one hardest)
    for name in [k for k in A if k.startswith('mv_')]:
        an = A[name]
        _louder(an)
        land = _land(an)
        if land is not None and land < an['frames'] - 4:
            _judder(an, land, 0.02 if name == heavy_move else 0.009)
    A['guard'] = dict(A['guard'])
    _louder(A['guard'], limb=1.15, trunk=1.4)

    # at rest, five seconds: two slow breaths, his weight shifting, and once a loop a threat: he leans in and the
    # weapon comes up at the hunter. Any tracks of his own (a lantern's swing, a banner) play twice.
    old = A['idle']['tracks']
    T = {}
    for key, keys in old.items():
        T[key] = [(fr, v, e) for fr, v, e in keys] + [(fr + 150, v, e) for fr, v, e in keys if fr > 0]
    T.update({
        ('spine', 'sx'): K((0, 1), (60, 1 + 0.022 * h), (120, 1), (150, 1), (200, 1 + 0.03 * h), (240, 1), (300, 1)),
        ('spine', 'sy'): K((0, 1), (60, 1 + 0.014 * h), (120, 1), (150, 1), (200, 1 + 0.018 * h), (240, 1), (300, 1)),
        (P, 'x'): K((0, 0), (70, 3), (140, 0), (196, 2, 'in'), (214, -9 * h, 'out'), (250, -6 * h), (300, 0)),
        (P, 'y'): K((0, 0), (196, -2, 'in'), (214, 3, 'out'), (250, 2), (300, 0)),
        ('spine', 'r'): K((0, 0), (70, 0.008), (140, 0), (196, 0.02, 'in'), (214, -0.06, 'out'), (250, -0.045), (300, 0)),
        ('neck', 'r'): K((0, 0), (80, -0.02), (150, 0), (196, 0.03, 'in'), (214, -0.08, 'out'), (232, -0.05), (250, -0.07), (300, 0)),
        (n, 'r'): arm([(0, 0), (75, 0.02), (150, 0), (196, -0.06, 'in'), (214, 0.2, 'out'), (250, 0.16), (300, 0)], kn),
        (f, 'r'): arm([(0, 0), (80, -0.02), (150, 0), (196, -0.03, 'in'), (214, 0.1, 'out'), (250, 0.08), (300, 0)], kf),
    })
    T.update(cp([(0, 0), (70, 0.03), (150, 0), (214, -0.06, 'out'), (240, 0.03), (300, 0)]))
    A['idle'] = dict(frames=300, loop=True, tracks=T)

    # enraged, under a third of his health: hunched toward the hunter, breathing fast, the weapon held up and shaking
    jit = lambda base, amp: K(*[(fr, base + (amp if (fr // 2) % 2 else -amp), 'lin') for fr in range(0, 90, 2)], (90, base))
    A['idle2'] = dict(frames=90, loop=True, tracks={
        (P, 'x'): jit(-11 * h, 1.4),
        (P, 'y'): K((0, 7), (22, 10), (45, 7), (67, 10), (90, 7)),
        (P, 'sy'): K((0, 0.975), (22, 0.962), (45, 0.975), (67, 0.962), (90, 0.975)),
        ('spine', 'sx'): K((0, 1.01), (22, 1 + 0.04 * h), (45, 1.01), (67, 1 + 0.04 * h), (90, 1.01)),
        ('spine', 'r'): K((0, -0.09), (45, -0.105), (90, -0.09)),
        ('neck', 'r'): K((0, -0.11), (22, -0.08), (45, -0.12), (67, -0.08), (90, -0.11)),
        (n, 'r'): sc(jit(0.18, 0.014), kn),
        (f, 'r'): sc(K((0, 0.08), (45, 0.09), (90, 0.08)), kf),
        **cp([(0, -0.04), (45, -0.06), (90, -0.04)]),
    })

    # the fight opens
    A['intro'] = dict(frames=110, tracks={
        (P, 'y'): K((0, 0), (20, 12, 'out'), (46, -8, 'out'), (70, -6), (88, 2), (110, 0)),
        (P, 'sy'): K((0, 1), (20, 0.95, 'out'), (46, 1.045, 'out'), (70, 1.035), (88, 0.99), (110, 1)),
        (P, 'sx'): K((0, 1), (20, 1.03, 'out'), (46, 0.98, 'out'), (70, 0.985), (110, 1)),
        (P, 'x'): [(0, 0, 'io'), (46, 2, 'lin')] + tremble(48, 68, 2, 1.6) + [(68, 2, 'in'), (84, -14 * h, 'out'), (96, -9 * h, 'io'), (110, 0, 'io')],
        ('spine', 'r'): K((0, 0), (20, -0.04, 'out'), (46, 0.07, 'out'), (68, 0.06, 'in'), (84, -0.09, 'out'), (110, 0)),
        ('neck', 'r'): K((0, 0), (20, -0.08, 'out'), (46, 0.2, 'out'), (68, 0.18, 'in'), (84, -0.1, 'out'), (110, 0)),
        (n, 'r'): arm([(0, 0), (20, -0.08, 'out'), (46, 0.3, 'out'), (68, 0.28), (84, 0.16), (110, 0)], kn),
        (f, 'r'): arm([(0, 0), (20, -0.05, 'out'), (46, 0.16, 'out'), (68, 0.14), (110, 0)], kf),
        **cp([(0, 0), (20, 0.04), (46, -0.08, 'out'), (68, -0.05), (90, 0.04), (110, 0)]),
    })

    # the hunter winds up a heavy blow
    A['brace'] = dict(frames=40, tracks={
        (P, 'x'): K((0, 0), (8, 10 * h, 'out'), (30, 9 * h), (40, 0)),
        (P, 'y'): K((0, 0), (8, 7, 'out'), (30, 7), (40, 0)),
        (P, 'sy'): K((0, 1), (8, 0.965, 'out'), (30, 0.97), (40, 1)),
        ('spine', 'r'): K((0, 0), (8, 0.07, 'out'), (30, 0.06), (40, 0)),
        ('neck', 'r'): K((0, 0), (8, 0.08, 'out'), (30, 0.07), (40, 0)),
        (n, 'r'): arm([(0, 0), (8, 0.2, 'out'), (30, 0.18), (40, 0)], kn),
        (f, 'r'): arm([(0, 0), (8, 0.15, 'out'), (30, 0.14), (40, 0)], kf),
    })

    # he has landed a crit, or turned a blow aside
    A['taunt'] = dict(frames=76, tracks={
        (P, 'x'): K((0, 0), (16, -12 * h, 'out'), (40, -10 * h), (60, -2), (76, 0)),
        (P, 'y'): K((0, 0), (40, 0, 'in'), (48, -9, 'out'), (55, 2, 'in'), (62, 0), (76, 0)),
        (P, 'sy'): K((0, 1), (40, 1), (46, 1.03), (55, 0.965, 'out'), (64, 1), (76, 1)),
        ('spine', 'r'): K((0, 0), (16, -0.08, 'out'), (40, -0.07), (60, 0), (76, 0)),
        ('neck', 'r'): K((0, 0), (16, -0.1, 'out'), (26, 0.06), (34, -0.04), (44, 0.08), (60, 0), (76, 0)),
        (n, 'r'): arm([(0, 0), (8, -0.06, 'in'), (18, 0.24, 'out'), (32, 0.1), (44, 0.2), (60, 0), (76, 0)], kn),
        (f, 'r'): arm([(0, 0), (18, 0.08, 'out'), (44, 0.1), (76, 0)], kf),
        **cp([(0, 0), (18, -0.06, 'out'), (34, 0.03), (50, -0.05), (76, 0)]),
    })

    # hit: a real stagger, a step back and a snap of the head
    A['hit'] = dict(frames=28, tracks={
        (P, 'x'): K((0, 0, 'out'), (4, 24 * h), (12, 32 * h, 'out'), (20, 10 * h), (28, 0)),
        (P, 'y'): K((0, 0, 'out'), (4, -3), (12, 2), (28, 0)),
        (P, 'sx'): K((0, 1, 'out'), (3, 0.97), (10, 1.01), (28, 1)),
        ('spine', 'r'): K((0, 0, 'out'), (4, 0.14), (14, 0.06), (28, 0)),
        ('neck', 'r'): K((0, 0, 'out'), (3, 0.22), (12, -0.04), (28, 0)),
        (n, 'r'): arm([(0, 0, 'out'), (5, -0.16), (16, 0.03), (28, 0)], kn),
        (f, 'r'): arm([(0, 0, 'out'), (5, 0.12), (28, 0)], kf),
        **cp([(0, 0), (5, 0.12, 'out'), (14, -0.05), (28, 0)]),
    })
    # crit: lifted, thrown back a step, rocked on his heels, and he has to find his feet
    A['crit'] = dict(frames=48, tracks={
        (P, 'x'): K((0, 0, 'out'), (6, 46 * h), (18, 56 * h, 'out'), (30, 24 * h), (48, 0)),
        (P, 'y'): K((0, 0, 'out'), (6, -10), (16, 6, 'out'), (24, 2), (48, 0)),
        (P, 'sy'): K((0, 1, 'out'), (6, 1.02), (16, 0.95, 'out'), (26, 1.01), (48, 1)),
        (P, 'r'): K((0, 0, 'out'), (8, 0.05), (20, 0.02), (30, -0.012), (48, 0)),
        ('spine', 'r'): K((0, 0, 'out'), (6, 0.24), (20, 0.06), (30, -0.04), (48, 0)),
        ('neck', 'r'): K((0, 0, 'out'), (5, 0.32), (18, -0.05), (30, 0.04), (48, 0)),
        (n, 'r'): arm([(0, 0, 'out'), (7, -0.26), (20, 0.06), (48, 0)], kn),
        (f, 'r'): arm([(0, 0, 'out'), (7, 0.2), (48, 0)], kf),
        **cp([(0, 0), (7, 0.18, 'out'), (20, -0.08), (34, 0.03), (48, 0)]),
    })
    # death: staggered back, down to his knees, a sway, and over backward. It holds there (the game fades him out)
    A['death'] = dict(frames=130, loop=False, tracks={
        (P, 'x'): K((0, 0, 'out'), (8, 18 * h), (40, 10 * h), (76, 8 * h, 'in'), (100, 16 * h, 'out'), (130, 16 * h)),
        (P, 'y'): K((0, 0), (8, -4, 'in'), (36, 12, 'out'), (44, 9), (76, 10, 'in'), (100, 24, 'out'), (106, 21), (130, 22)),
        (P, 'sy'): K((0, 1), (8, 1.02, 'in'), (36, 0.84, 'out'), (44, 0.86), (76, 0.86), (100, 0.84), (130, 0.84)),
        (P, 'r'): K((0, 0), (44, 0), (54, -0.02), (64, 0.015), (76, 0, 'in'), (100, 0.17, 'out'), (106, 0.15), (130, 0.16)),
        ('spine', 'r'): K((0, 0), (8, 0.08, 'in'), (36, -0.22, 'out'), (76, -0.2), (100, 0.06, 'out'), (130, 0.05)),
        ('neck', 'r'): K((0, 0), (10, 0.1, 'in'), (36, -0.36, 'out'), (76, -0.32), (100, 0.2, 'out'), (130, 0.18)),
        (n, 'r'): arm([(0, 0), (10, -0.1, 'in'), (36, 0.16, 'out'), (76, 0.14), (100, -0.06, 'out'), (130, -0.05)], kn),
        (f, 'r'): arm([(0, 0), (10, 0.08, 'in'), (36, 0.16, 'out'), (76, 0.14), (100, 0.1), (130, 0.1)], kf),
        **cp([(0, 0), (20, -0.06), (40, 0.08, 'out'), (76, 0.05), (100, -0.1, 'out'), (130, -0.08)]),
    })
    return A


def finish(A, attack, heavy, cast, cap=None):
    A = drama(A, heavy)
    for nm in ('intro', 'brace', 'taunt', 'hit', 'crit', 'idle2', 'idle'):
        _boost(A[nm])
    # cap: a part whose painting shows its patch past a certain swing, held to that much of every move (bone -> factor)
    for bone, k in (cap or {}).items():
        for an in A.values():
            for (tgt, prop), keys in list(an['tracks'].items()):
                if tgt == bone and prop == 'r':
                    an['tracks'][(tgt, prop)] = _amp(keys, k)
    return plain(A, attack, heavy, cast)


ANIMS = {'boss_10': boss_10, 'boss_20': boss_20, 'boss_30': boss_30, 'boss_40': boss_40, 'boss_50': boss_50,
         'boss_60': boss_60, 'boss_70': boss_70, 'boss_80': boss_80, 'boss_90': boss_90}


def anims(cid):
    return ANIMS[cid]()
