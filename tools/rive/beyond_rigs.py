"""Beyond the Summit (floors 101-103) for build_rig.py: the bosses past floor 100, animated like the bosses of floors 10
to 90 (boss_rigs.py: the battle contract, one trigger per move of the kit, intro / brace / taunt, the enraged idle under
a third of the `hp` input). Cut by split_beyond.py.

  boss_101a The Usurper    (aggressor)  mv_cleave mv_rend mv_slash mv_focus                 sword planted in both fists, cape
  boss_101b The Pretender  (trickster)  mv_flamearrow mv_arrowvolley mv_snapshot mv_tumble  the flaming arrow flies, cloak
  boss_103   The Eternal Juggernaut, Dormant    mv_shacklebash mv_harden                            kneeling, fist raised
  boss_103_2                       Awakened   mv_shacklebash mv_chainlash mv_harden mv_earthbreaker
  boss_103_3                       Berserker  mv_shacklebash mv_chainlash mv_earthbreaker mv_chainstorm mv_chainflail
  boss_103_4                       Ultimate   mv_shacklebash mv_chainlash mv_chainstorm mv_worldbreaker mv_chainflail
                                              (standing square to us, both fists out)
  boss_102_fire  The King Black Dragon's three heads, each its own window of the one picture: the head bends on its
  boss_102_fang  neck (the neck's root never moves), the wings sway behind, the body is still (the windows meet as
  boss_102_smoke one dragon). Fire: firebreath inferno scorch kindle; Fang: maul gnash snap bellow; Smoke: smokecloud
                 ashgust cinder shroud. No pose node: a window cannot step or lean.
  Each Juggernaut form is its own rig, cut from its own picture; at a form change the old one plays formChange (the seal breaks:
  he rears up, the head thrown back) and the next form's rig takes over with its entrance (lib/fighterRive.js).

Directions: move_lib.py (every boss stands on the right and faces the hunter on the left).
"""
from move_lib import K, P, lunge, sc, shake
from boss_rigs import PAD, _body, _mesh, _posed, bcommon, finish, tremble

KITS = {
    'boss_101a': ['cleave', 'rend', 'slash', 'focus'],
    'boss_101b': ['flamearrow', 'arrowvolley', 'snapshot', 'tumble'],
    # floor 103: each form's kit (app.js JUGG_FORMS), plus Chain Flail, swung after every blow from the Berserker on
    'boss_103':   ['shacklebash', 'harden'],
    'boss_103_2': ['shacklebash', 'chainlash', 'harden', 'earthbreaker'],
    'boss_103_3': ['shacklebash', 'chainlash', 'earthbreaker', 'chainstorm', 'chainflail'],
    'boss_103_4': ['shacklebash', 'chainlash', 'chainstorm', 'worldbreaker', 'chainflail'],
    # floor 102: each head's kit (app.js ASCENT_DRAGON)
    'boss_102_fire': ['firebreath', 'inferno', 'scorch', 'kindle'],
    'boss_102_fang': ['maul', 'gnash', 'snap', 'bellow'],
    'boss_102_smoke': ['smokecloud', 'ashgust', 'cinder', 'shroud'],
}


def _spec(cid, feet, hips, chest, bones, front, back, meshes, body_cols=9, pad=PAD):
    """boss_rigs._spec, with parts that hang behind the body (a cape: drawn under it, so it never covers a leg)"""
    b = {'legs': (None, 'root', feet, hips), 'spine': ('legs', 'bone', hips, chest)}
    b.update(bones)
    m = {'body': _body(feet, hips, chest, body_cols)}
    m.update(meshes)
    return dict(bones=b, tree=_posed(feet, [('bone', 'legs', [('bone', 'spine', list(front) + [('img', 'body')] + list(back))])]),
                meshes=m, facing=-1, moves=KITS[cid], crop=True,
                inputs={'hp': 100}, extra_triggers=['intro', 'brace', 'taunt'], pad=pad,
                idle2_on=('hp', 'lessThanOrEqual', 34), idle2_off=('hp', 'greaterThan', 34))


RIGS = {
  'boss_101a': _spec('boss_101a', (300, 885), (300, 520), (295, 240), {
      'neck':    ('spine', 'root', (295, 195), (292, 10)),
      'sword':   ('spine', 'root', (238, 318), (285, 895)),
      'cape_l1': ('spine', 'root', (150, 395), (95, 630)),
      'cape_l2': ('cape_l1', 'bone', (95, 630), (20, 860)),
      'cape_r1': ('spine', 'root', (476, 300), (505, 575)),
      'cape_r2': ('cape_r1', 'bone', (505, 575), (525, 850)),
    }, [
      ('bone', 'sword', [('img', 'sword')]),
      ('bone', 'neck', [('img', 'head')]),
    ], [
      ('bone', 'cape_l1', [('bone', 'cape_l2', [])]),
      ('bone', 'cape_r1', [('bone', 'cape_r2', [])]),
      ('img', 'cape_l'), ('img', 'cape_r'),
    ], {
      'cape_l': _mesh([(150, 395), (95, 630), (20, 860)], ['cape_l1', 'cape_l2'], 4, 24, 40),
      'cape_r': _mesh([(476, 300), (505, 575), (525, 850)], ['cape_r1', 'cape_r2'], 4, 24, 40),
    }),
  'boss_101b': _spec('boss_101b', (330, 885), (330, 520), (335, 200), {
      'neck':    ('spine', 'root', (345, 134), (342, 0)),
      'arrow':   ('spine', 'root', (280, 316), (205, 650)),
      'cloak_l1': ('spine', 'root', (252, 160), (150, 430)),
      'cloak_l2': ('cloak_l1', 'bone', (150, 430), (50, 740)),
      'cloak_r1': ('spine', 'root', (394, 110), (480, 400)),
      'cloak_r2': ('cloak_r1', 'bone', (480, 400), (575, 760)),
    }, [
      ('bone', 'arrow', [('img', 'arrow')]),
      ('bone', 'neck', [('img', 'head')]),
    ], [
      ('bone', 'cloak_l1', [('bone', 'cloak_l2', [])]),
      ('bone', 'cloak_r1', [('bone', 'cloak_r2', [])]),
      ('img', 'cloak_l'), ('img', 'cloak_r'),
    ], {
      'cloak_l': _mesh([(252, 160), (150, 430), (50, 740)], ['cloak_l1', 'cloak_l2'], 4, 24, 40),
      'cloak_r': _mesh([(394, 110), (480, 400), (575, 760)], ['cloak_r1', 'cloak_r2'], 4, 24, 40),
    }),
}


# Floor 103. The kneeling forms: the near arm raised (shoulder -> fist, pointing up and left: -r swings the fist down at
# the hunter), its broken chain hanging from the cuff (a different length in each picture); the far arm hanging (+r
# swings the fist forward); its chain down from the cuff and along the ground.
_JUGG_CHAIN_N = {
    'boss_103':   [(168, 146), (128, 215), (88, 285), (48, 355), (5, 430)],
    'boss_103_2': [(168, 146), (125, 215), (100, 290), (82, 360), (78, 410)],
    'boss_103_3': [(168, 146), (110, 215), (60, 280), (42, 340), (55, 395), (95, 428), (132, 465), (140, 520), (125, 575), (95, 625),
                   (68, 670), (60, 735)],   # long, and it doubles back: many short links (a sharp turn folds the mesh)
}
_JUGG_CHAIN_F = [(781, 628), (782, 690), (784, 760), (788, 798), (805, 821), (845, 826), (899, 826)]


def _links(prefix, path, parent):
    names = ['%s%d' % (prefix, i + 1) for i in range(len(path) - 1)]
    bones = {n: (parent if i == 0 else names[i - 1], 'root' if i == 0 else 'bone', path[i], path[i + 1]) for i, n in enumerate(names)}
    return names, bones


def _nest(names):
    return [('bone', names[0], _nest(names[1:]) if len(names) > 1 else [])]


def _jugg_rig(cid, feet, hips, chest, neck, arm_n, arm_f, cn, cf, body_cols=11):
    nn, bn = _links('chain_n', cn, 'arm_n')
    nf, bf = _links('chain_f', cf, 'arm_f')
    bones = {'neck': ('spine', 'root') + neck, 'arm_n': ('spine', 'root') + arm_n, 'arm_f': ('spine', 'root') + arm_f}
    bones.update(bn)
    bones.update(bf)
    return _spec(cid, feet, hips, chest, bones, [
        ('img', 'chain_n'),
        ('bone', 'arm_n', [('img', 'arm_n')] + _nest(nn)),
        ('bone', 'neck', [('img', 'head')]),
        ('bone', 'arm_f', [('img', 'arm_f')] + _nest(nf)),
        ('img', 'chain_f'),
    ], [], {
        'chain_n': _mesh(cn, nn, 3, 22, 36, 6),
        'chain_f': _mesh(cf, nf, 3, 22, 32, 8),
    }, body_cols)


for _cid in ('boss_103', 'boss_103_2', 'boss_103_3'):
    RIGS[_cid] = _jugg_rig(_cid, (450, 880), (470, 545), (500, 290), ((510, 300), (510, 60)), ((335, 255), (230, 60)),
                           ((690, 410), (700, 700)), _JUGG_CHAIN_N[_cid], _JUGG_CHAIN_F)
# the Ultimate form: square to us. The near arm points out and down to the left (+r raises the fist), the far arm out and
# down to the right (-r raises it); a short chain hangs under each fist (+r swings its end toward the hunter)
RIGS['boss_103_4'] = _jugg_rig('boss_103_4', (450, 889), (450, 560), (450, 330), ((455, 290), (455, 40)), ((250, 370), (75, 525)),
                               ((650, 370), (830, 525)), [(150, 575), (150, 640), (146, 705)], [(752, 578), (752, 640), (750, 705)])


# Floor 102: the window rigs (coordinates in each window). neck: the root at the body, to where the head begins; head:
# on to the snout. The head layer (head and neck to the window's edge) is skinned to both, so the neck bends.
def _dragon_rig(cid, neck, head, wing=None, pad=(0.12, 0.04, 0.12)):
    bones = {'neck': (None, 'root', neck[0], neck[1]), 'head': ('neck', 'bone', neck[1], head)}
    tree = [('bone', 'neck', [('bone', 'head', [])]), ('img', 'head'), ('img', 'body')]
    if wing:
        bones['wing'] = (None, 'root', wing[0], wing[1])
        tree.append(('bone', 'wing', [('img', 'wing')]))
    return dict(bones=bones, tree=tree, meshes={'head': _mesh([neck[0], neck[1], head], ['neck', 'head'], 5, 24, 50, 8)},
                facing=-1, moves=KITS[cid], crop=True, inputs={'hp': 100}, extra_triggers=['intro', 'brace', 'taunt'], pad=pad,
                idle2_on=('hp', 'lessThanOrEqual', 34), idle2_off=('hp', 'greaterThan', 34))


RIGS['boss_102_fire'] = _dragon_rig('boss_102_fire', ((324, 412), (220, 437)), (105, 465), wing=((262, 300), (160, 160)))
RIGS['boss_102_fang'] = _dragon_rig('boss_102_fang', ((121, 432), (121, 300)), (121, 110))
RIGS['boss_102_smoke'] = _dragon_rig('boss_102_smoke', ((2, 425), (100, 495)), (195, 630), wing=((60, 60), (300, 300)))


# ---------------------------------------------------------------------------------------------------------------
def _cape(A, name, bones, keys, amps):
    """a cape that is not move_lib's `cape` chain: the same swing down its bones, each a little bigger and later"""
    for i, b in enumerate(bones):
        A[name]['tracks'][(b, 'r')] = [(f + (2 * i if 0 < f < keys[-1][0] - 2 * len(bones) else 0), v * amps[i], e) for f, v, e in K(*keys)]


def boss_101a():
    # the sword is his near arm (+r swings the blade's tip up toward the hunter); the right side of the cape, his far
    A = bcommon(cape=('cape_l1', 'cape_l2'), cape_amps=(1, 1.6), arms=('sword', 'cape_r1'), arm_k=(0.3, 0.5), heavy=1.1)
    A['idle']['tracks'][('cape_r2', 'r')] = K((0, 0), (85, -0.03), (150, 0))
    # Slash: the blade comes up out of the floor and whips across at the hunter. The blow lands at frame 13
    A['mv_slash'] = dict(frames=38, tracks={
        (P, 'x'): lunge(9, 13, 5, 8, 38),
        ('spine', 'r'): K((0, 0), (9, 0.04, 'in'), (13, -0.07, 'out'), (22, -0.05), (38, 0)),
        ('neck', 'r'): K((0, 0), (9, 0.03, 'in'), (13, -0.05, 'out'), (38, 0)),
        ('sword', 'r'): K((0, 0), (9, -0.1, 'in'), (13, 0.5, 'out'), (22, 0.4), (38, 0)),
        ('cape_l1', 'r'): K((0, 0), (13, -0.05, 'out'), (24, 0.03), (38, 0)),
        ('cape_l2', 'r'): K((0, 0), (15, -0.08, 'out'), (26, 0.04), (38, 0)),
    })
    # Cleave: he hauls the sword back, steps in and brings it round in one wide arc. The blow lands at frame 24
    A['mv_cleave'] = dict(frames=60, tracks={
        (P, 'x'): lunge(18, 24, 10, 9, 60),
        (P, 'sy'): K((0, 1), (18, 0.975, 'in'), (24, 1.015, 'out'), (34, 1), (60, 1)),
        ('spine', 'r'): K((0, 0), (18, 0.08, 'in'), (24, -0.1, 'out'), (34, -0.08), (60, 0)),
        ('neck', 'r'): K((0, 0), (18, 0.05, 'in'), (24, -0.07, 'out'), (60, 0)),
        ('sword', 'r'): K((0, 0), (18, -0.22, 'in'), (24, 0.68, 'out'), (34, 0.58), (60, 0)),
        ('cape_l1', 'r'): K((0, 0), (18, 0.04), (26, -0.07, 'out'), (40, 0.03), (60, 0)),
        ('cape_l2', 'r'): K((0, 0), (20, 0.06), (28, -0.1, 'out'), (42, 0.04), (60, 0)),
        ('cape_r1', 'r'): K((0, 0), (18, -0.03), (26, 0.05, 'out'), (60, 0)),
    })
    # Rend: a cut forward, the blade turned in his fists, and a second cut that tears back across. Blows at 12 and 27
    A['mv_rend'] = dict(frames=54, tracks={
        (P, 'x'): K((0, 0), (8, 4, 'in'), (12, -7, 'out'), (20, -3), (24, 3, 'in'), (27, -10, 'out'), (36, -7), (54, 0)),
        ('spine', 'r'): K((0, 0), (8, 0.04, 'in'), (12, -0.06, 'out'), (20, -0.02), (24, 0.05, 'in'), (27, -0.08, 'out'), (38, -0.05), (54, 0)),
        ('neck', 'r'): K((0, 0), (12, -0.04, 'out'), (24, 0.03), (27, -0.06, 'out'), (54, 0)),
        ('sword', 'r'): K((0, 0), (8, -0.08, 'in'), (12, 0.42, 'out'), (20, 0.1), (24, -0.12, 'in'), (27, 0.52, 'out'), (38, 0.42), (54, 0)),
        ('cape_l1', 'r'): K((0, 0), (12, -0.04, 'out'), (22, 0.02), (28, -0.06, 'out'), (42, 0.02), (54, 0)),
        ('cape_l2', 'r'): K((0, 0), (14, -0.06, 'out'), (24, 0.03), (30, -0.09, 'out'), (44, 0.03), (54, 0)),
    })
    # Focus: he leans on the planted sword, the crown dips, and he draws one long breath
    A['mv_focus'] = dict(frames=70, tracks={
        (P, 'y'): K((0, 0), (16, 6, 'out'), (54, 6), (70, 0)),
        (P, 'sy'): K((0, 1), (16, 0.98, 'out'), (34, 0.988), (54, 0.98), (70, 1)),
        (P, 'x'): [(0, 0, 'lin')] + shake(22, 50, 0.5, 1.5, every=2)[1:] + [(70, 0, 'io')],
        ('spine', 'sx'): K((0, 1), (16, 1), (34, 1.03), (54, 1.015), (70, 1)),
        ('neck', 'r'): K((0, 0), (16, 0.05, 'out'), (34, -0.03), (54, 0.04), (70, 0)),
        ('sword', 'r'): K((0, 0), (16, -0.03, 'out'), (54, -0.03), (70, 0)),
        ('cape_l1', 'r'): K((0, 0), (34, 0.03), (70, 0)),
        ('cape_r1', 'r'): K((0, 0), (34, -0.03), (70, 0)),
    })
    return finish(A, 'mv_slash', 'mv_cleave', 'mv_focus')


def _loose(t, fly=6, back=4, gone=6):
    """the arrow leaves the hand at t: it flies along itself and fades (fly frames), is gone, and a new one fades in"""
    x = K((0, 0, 'hold'), (t, 0, 'in'), (t + fly, 240, 'hold'), (t + fly + 1, 0, 'hold'))
    op = K((0, 1, 'hold'), (t, 1, 'in'), (t + fly, 0, 'hold'), (t + fly + gone, 0, 'io'), (t + fly + gone + back, 1, 'hold'))
    return x, op


def boss_101b():
    # the flaming arrow is his near arm (+r lifts its head from the floor up toward the hunter); the near cloak, his far
    A = bcommon(cape=('cloak_r1', 'cloak_r2'), cape_amps=(1, 1.5), arms=('arrow', 'cloak_l1'), arm_k=(0.25, 0.5))
    A['idle']['tracks'][('cloak_l2', 'r')] = K((0, 0), (80, 0.025), (150, 0))
    AIM = 0.98   # the arrow level with the hunter (x 1.3 once the moves are made louder: about 73 degrees up)
    # Snap Shot: the arrow comes up and is loosed in one motion. The blow lands at frame 12
    x, op = _loose(11, fly=5)
    A['mv_snapshot'] = dict(frames=40, tracks={
        (P, 'x'): K((0, 0), (8, 3, 'in'), (12, 6, 'out'), (20, 2), (40, 0)),
        ('spine', 'r'): K((0, 0), (8, 0.03, 'in'), (12, 0.05, 'out'), (24, 0.01), (40, 0)),
        ('neck', 'r'): K((0, 0), (8, -0.03), (12, 0.02, 'out'), (40, 0)),
        ('arrow', 'r'): K((0, 0), (8, AIM, 'out'), (11, AIM, 'hold'), (16, 0, 'hold'), (40, 0)),
        ('img:arrow', 'x'): x, ('img:arrow', 'op'): op,
        ('cloak_l1', 'r'): K((0, 0), (12, 0.04, 'out'), (26, -0.01), (40, 0)),
    })
    # Arrow Volley: three arrows as fast as he can draw, a step back with each. Blows at frames 14, 26 and 38
    A['mv_arrowvolley'] = dict(frames=66, tracks={
        (P, 'x'): K((0, 0), (10, -2), (14, 4, 'out'), (22, 2), (26, 7, 'out'), (34, 5), (38, 10, 'out'), (50, 4), (66, 0)),
        ('spine', 'r'): K((0, 0), (10, 0.03), (14, 0.05, 'out'), (26, 0.06, 'out'), (38, 0.07, 'out'), (52, 0.02), (66, 0)),
        ('neck', 'r'): K((0, 0), (10, -0.04), (38, -0.02), (66, 0)),
        ('arrow', 'r'): K((0, 0), (10, AIM, 'out'), (19, AIM, 'hold'), (20, AIM * 0.7), (24, AIM, 'out'), (31, AIM, 'hold'), (32, AIM * 0.7),
                          (36, AIM, 'out'), (43, AIM, 'hold'), (44, 0, 'hold'), (66, 0)),
        ('img:arrow', 'x'): [(0, 0, 'hold'), (14, 0, 'in'), (19, 240, 'hold'), (20, 0, 'hold'), (26, 0, 'in'), (31, 240, 'hold'), (32, 0, 'hold'),
                                         (38, 0, 'in'), (43, 240, 'hold'), (44, 0, 'hold')],
        ('img:arrow', 'op'): K((0, 1, 'hold'), (14, 1, 'in'), (19, 0, 'hold'), (20, 0, 'io'), (24, 1, 'hold'), (26, 1, 'in'), (31, 0, 'hold'),
                               (32, 0, 'io'), (36, 1, 'hold'), (38, 1, 'in'), (43, 0, 'hold'), (52, 0, 'io'), (60, 1, 'hold')),
        ('cloak_l1', 'r'): K((0, 0), (14, 0.03, 'out'), (26, 0.04, 'out'), (38, 0.05, 'out'), (54, 0), (66, 0)),
    })
    # Flame Arrow: he lifts the burning arrow, holds it on the hunter while it gutters, and looses it with his weight
    # behind it. The blow lands at frame 32
    x, op = _loose(30, fly=7, back=10, gone=10)
    A['mv_flamearrow'] = dict(frames=68, tracks={
        (P, 'x'): K((0, 0), (14, 6), *tremble(16, 28, 6), (28, 6, 'in'), (32, -6, 'out'), (42, -3), (68, 0)),
        ('spine', 'r'): K((0, 0), (14, 0.07), (28, 0.08, 'in'), (32, -0.06, 'out'), (44, -0.03), (68, 0)),
        ('neck', 'r'): K((0, 0), (14, -0.03), (32, -0.05, 'out'), (68, 0)),
        ('arrow', 'r'): K((0, 0), (14, AIM * 1.05, 'out'), (28, AIM, 'in'), (30, AIM * 1.02, 'hold'), (37, 0, 'hold'), (68, 0)),
        ('img:arrow', 'x'): x, ('img:arrow', 'op'): op,
        ('cloak_l1', 'r'): K((0, 0), (14, -0.03), (32, 0.06, 'out'), (48, -0.01), (68, 0)),
        ('cloak_l2', 'r'): K((0, 0), (16, -0.04), (34, 0.08, 'out'), (50, -0.02), (68, 0)),
    })
    # Tumble: he throws himself back and low out of the way, the cloak flying, and comes up ready
    A['mv_tumble'] = dict(frames=52, tracks={
        (P, 'x'): K((0, 0), (10, 14, 'out'), (24, 18), (40, 4), (52, 0)),
        (P, 'y'): K((0, 0), (6, -5, 'out'), (14, 16, 'out'), (28, 12), (40, -3), (52, 0)),
        (P, 'sy'): K((0, 1), (14, 0.92, 'out'), (28, 0.93), (40, 1.03, 'out'), (52, 1)),
        (P, 'sx'): K((0, 1), (14, 1.03, 'out'), (28, 1.025), (40, 0.985, 'out'), (52, 1)),
        ('spine', 'r'): K((0, 0), (10, 0.12, 'out'), (26, 0.1), (40, -0.02), (52, 0)),
        ('neck', 'r'): K((0, 0), (10, 0.06, 'out'), (26, 0.05), (52, 0)),
        ('arrow', 'r'): K((0, 0), (10, -0.1, 'out'), (30, -0.08), (52, 0)),
        ('cloak_l1', 'r'): K((0, 0), (10, -0.08, 'out'), (24, 0.05), (38, -0.02), (52, 0)),
        ('cloak_l2', 'r'): K((0, 0), (12, -0.12, 'out'), (26, 0.07), (40, -0.03), (52, 0)),
    })
    A = finish(A, 'mv_snapshot', 'mv_flamearrow', 'mv_arrowvolley')
    # the loosed arrow's flight and its fade are set as they are, not made louder (an opacity past 1, a longer flight)
    for nm, src in (('mv_snapshot', _loose(11, fly=5)), ('mv_flamearrow', _loose(30, fly=7, back=10, gone=10))):
        A[nm]['tracks'][('img:arrow', 'x')], A[nm]['tracks'][('img:arrow', 'op')] = src
    for (tgt, prop), keys in list(A['mv_arrowvolley']['tracks'].items()):
        if tgt == 'img:arrow':
            A['mv_arrowvolley']['tracks'][(tgt, prop)] = [(f, v / 1.3, e) for f, v, e in keys] if prop == 'x' else [(f, min(1.0, v / 1.3), e) for f, v, e in keys]
    return A


def _jugg_finish(A, cid, attack, heavy, cast):
    """only the moves of this form's kit; the seal breaking (formChange) is his: he rears up roaring, the fist high"""
    for k in [k for k in A if k.startswith('mv_') and k[3:] not in KITS[cid]]:
        del A[k]
    return finish(A, attack, heavy if heavy in A else attack, cast if cast in A else attack)


def _chain_keys(names, keys, base=1.0, step=0.3, delay=2):
    """the same swing down a chain's links, each a little bigger and a little later. A long chain shares the same total
    (the last link at most 1.9 times the first, the lag at most 10 frames); the keys stay in order"""
    n = len(names)
    step = min(step, 0.9 / max(1, n - 1))
    delay = min(delay, 10 // max(1, n - 1)) or 1
    out = {}
    for i, nm in enumerate(names):
        sh, last = delay * i, keys[-1][0]   # the lag, easing off toward the end (a key never lands on the last one)
        ks = [[int(round(f + sh * min(1.0, (last - f) / (2.0 * sh)))) if sh and 0 < f < last else f, v * (base + step * i), e] for f, v, e in K(*keys)]
        for j in range(len(ks) - 2, 0, -1):   # a key pushed past the one after it: held just before it
            ks[j][0] = min(ks[j][0], ks[j + 1][0] - 1)
        out[(nm, 'r')] = [tuple(k) for k in ks]
    return out


def _jugg_kneel(cid):
    nn = ['chain_n%d' % (i + 1) for i in range(len(_JUGG_CHAIN_N[cid]) - 1)]
    nf = ['chain_f%d' % (i + 1) for i in range(len(_JUGG_CHAIN_F) - 1)]
    lash = lambda *keys: _chain_keys(nn, keys)
    A = bcommon(arms=('arm_n', 'arm_f'), arm_k=(-0.5, 0.5), cape=tuple(nn[:3]), cape_amps=(1, 1.4, 1.8), heavy=1.3)
    A['idle']['tracks'][('chain_f1', 'r')] = K((0, 0), (80, 0.02), (150, 0))
    # Shackle Bash: the raised fist is hauled back and brought down on the hunter. The blow lands at frame 14
    A['mv_shacklebash'] = dict(frames=40, tracks={
        (P, 'x'): lunge(9, 14, 4, 7, 40),
        ('spine', 'r'): K((0, 0), (9, 0.03, 'in'), (14, -0.05, 'out'), (24, -0.03), (40, 0)),
        ('neck', 'r'): K((0, 0), (9, 0.02, 'in'), (14, -0.04, 'out'), (40, 0)),
        ('arm_n', 'r'): K((0, 0), (9, 0.1, 'in'), (14, -0.3, 'out'), (24, -0.24), (40, 0)),
        ('arm_f', 'r'): K((0, 0), (14, 0.04, 'out'), (40, 0)),
        **lash((0, 0), (9, -0.06), (15, 0.18, 'out'), (26, -0.06), (40, 0)),
    })
    # Harden: he curls over and sets, and the gold skin hardens with a long shudder
    A['mv_harden'] = dict(frames=56, tracks={
        (P, 'y'): K((0, 0), (10, 8, 'out'), (44, 8), (56, 0)),
        (P, 'sy'): K((0, 1), (10, 0.97, 'out'), (44, 0.972), (56, 1)),
        (P, 'x'): [(0, 0, 'io'), (12, 0, 'lin')] + tremble(14, 42, 0, 0.8) + [(44, 0, 'io'), (56, 0, 'io')],
        ('spine', 'sx'): K((0, 1), (10, 1.02), (24, 1.04), (44, 1.03), (56, 1)),
        ('spine', 'r'): K((0, 0), (10, 0.04, 'out'), (44, 0.04), (56, 0)),
        ('neck', 'r'): K((0, 0), (10, 0.05, 'out'), (44, 0.05), (56, 0)),
        ('arm_n', 'r'): K((0, 0), (10, 0.08, 'out'), (44, 0.08), (56, 0)),
        ('arm_f', 'r'): K((0, 0), (10, -0.06, 'out'), (44, -0.06), (56, 0)),
    })
    # Chain Lash: the fist snaps forward and the chain cracks out at the hunter. The blow lands at frame 16
    A['mv_chainlash'] = dict(frames=46, tracks={
        (P, 'x'): lunge(10, 16, 4, 8, 46),
        ('spine', 'r'): K((0, 0), (10, 0.04, 'in'), (16, -0.06, 'out'), (28, -0.03), (46, 0)),
        ('neck', 'r'): K((0, 0), (10, 0.02), (16, -0.04, 'out'), (46, 0)),
        ('arm_n', 'r'): K((0, 0), (10, 0.12, 'in'), (16, -0.18, 'out'), (26, -0.12), (46, 0)),
        **lash((0, 0), (10, -0.1, 'in'), (16, 0.3, 'out'), (22, 0.36), (30, -0.08), (38, 0.04), (46, 0)),
    })
    # Earthbreaker: he rises on his knee, both fists up, and brings his whole weight down. The blow lands at frame 30
    A['mv_earthbreaker'] = dict(frames=70, tracks={
        (P, 'y'): K((0, 0), (18, -12, 'out'), (26, -13, 'in'), (30, 12, 'out'), (44, 9), (70, 0)),
        (P, 'sy'): K((0, 1), (18, 1.022, 'out'), (26, 1.025, 'in'), (30, 0.96, 'out'), (44, 0.97), (70, 1)),
        (P, 'x'): K((0, 0), (18, 5), (26, 6, 'in'), (30, -10, 'out'), (44, -7), (70, 0)),
        ('spine', 'r'): K((0, 0), (18, 0.06, 'out'), (26, 0.07, 'in'), (30, -0.1, 'out'), (46, -0.07), (70, 0)),
        ('neck', 'r'): K((0, 0), (18, 0.08), (30, -0.08, 'out'), (70, 0)),
        ('arm_n', 'r'): K((0, 0), (18, 0.18, 'out'), (26, 0.2, 'in'), (30, -0.35, 'out'), (46, -0.3), (70, 0)),
        ('arm_f', 'r'): K((0, 0), (18, -0.12, 'out'), (26, -0.13, 'in'), (30, 0.3, 'out'), (46, 0.24), (70, 0)),
        **lash((0, 0), (18, -0.08), (30, 0.2, 'out'), (40, -0.06), (70, 0)),
    })
    # Chain Storm: the broken chains swung in a storm, the near one and the far fist by turns. Blows at 14, 26, 38, 50
    A['mv_chainstorm'] = dict(frames=72, tracks={
        (P, 'x'): K((0, 0), (8, 3), (14, -5, 'out'), (20, -1), (26, -6, 'out'), (32, -2), (38, -7, 'out'), (44, -3), (50, -9, 'out'), (60, -4), (72, 0)),
        ('spine', 'r'): K((0, 0), (8, 0.03), (14, -0.04, 'out'), (26, -0.02, 'out'), (38, -0.05, 'out'), (50, -0.04, 'out'), (62, -0.01), (72, 0)),
        ('neck', 'r'): K((0, 0), (14, -0.03, 'out'), (38, -0.04, 'out'), (72, 0)),
        ('arm_n', 'r'): K((0, 0), (8, 0.1), (14, -0.2, 'out'), (24, 0.05), (32, 0.1), (38, -0.22, 'out'), (48, 0.02), (60, 0), (72, 0)),
        ('arm_f', 'r'): K((0, 0), (20, -0.06), (26, 0.2, 'out'), (36, 0), (44, -0.06), (50, 0.22, 'out'), (60, 0.05), (72, 0)),
        ('chain_f1', 'r'): K((0, 0), (20, -0.05), (26, 0.12, 'out'), (36, -0.04), (50, 0.14, 'out'), (60, -0.03), (72, 0)),
        **lash((0, 0), (8, -0.08), (14, 0.28, 'out'), (22, -0.1), (32, -0.06), (38, 0.3, 'out'), (46, -0.08), (60, 0.04), (72, 0)),
    })
    # Chain Flail: one quick crack of the broken chain after his blow. The blow lands at frame 11
    A['mv_chainflail'] = dict(frames=34, tracks={
        (P, 'x'): K((0, 0), (6, 2, 'in'), (11, -4, 'out'), (20, -1), (34, 0)),
        ('spine', 'r'): K((0, 0), (6, 0.02), (11, -0.03, 'out'), (34, 0)),
        ('arm_n', 'r'): K((0, 0), (6, 0.08, 'in'), (11, -0.12, 'out'), (20, -0.06), (34, 0)),
        **lash((0, 0), (6, -0.08, 'in'), (11, 0.3, 'out'), (17, 0.34), (24, -0.06), (34, 0)),
    })
    A = _jugg_finish(A, cid, 'mv_shacklebash', 'mv_earthbreaker', 'mv_harden' if 'harden' in KITS[cid] else 'mv_chainlash')
    # the seal breaks: he rears up on his knee, the head thrown back, the fist high, shaking (the next form's picture
    # takes over 800 ms in, so this is the part the hunter sees)
    A['formChange'] = dict(frames=48, tracks={
        (P, 'x'): shake(0, 40, 1.5, 5, every=2) + [(48, 0, 'io')],
        (P, 'y'): K((0, 0), (10, -8, 'out'), (40, -6), (48, 0)),
        (P, 'sy'): K((0, 1), (10, 1.04, 'out'), (40, 1.03), (48, 1)),
        ('spine', 'sx'): K((0, 1), (14, 1.06, 'out'), (40, 1.05), (48, 1)),
        ('spine', 'r'): K((0, 0), (10, 0.06, 'out'), (40, 0.05), (48, 0)),
        ('neck', 'r'): K((0, 0), (10, 0.22, 'out'), (40, 0.2), (48, 0)),
        ('arm_n', 'r'): K((0, 0), (10, 0.2, 'out'), (40, 0.18), (48, 0)),
        ('arm_f', 'r'): K((0, 0), (10, -0.12, 'out'), (40, -0.1), (48, 0)),
        **_chain_keys(nn, ((0, 0), (10, -0.15, 'out'), (24, 0.1), (40, -0.05), (48, 0))),
    })
    return A


def boss_103_4():
    nn, nf = ['chain_n1', 'chain_n2'], ['chain_f1', 'chain_f2']
    lash = lambda *keys: _chain_keys(nn, keys, step=0.5)
    flail = lambda *keys: _chain_keys(nf, keys, step=0.5)
    A = bcommon(arms=('arm_n', 'arm_f'), arm_k=(0.5, -0.4), cape=tuple(nn), cape_amps=(1, 1.5), heavy=1.3)
    A['idle']['tracks'].update(_chain_keys(nf, ((0, 0), (80, -0.03), (150, 0)), step=0.5))
    # Shackle Bash: the near fist comes up and hammers down. The blow lands at frame 14
    A['mv_shacklebash'] = dict(frames=40, tracks={
        (P, 'x'): lunge(9, 14, 4, 8, 40),
        ('spine', 'r'): K((0, 0), (9, 0.03, 'in'), (14, -0.05, 'out'), (24, -0.03), (40, 0)),
        ('neck', 'r'): K((0, 0), (9, 0.02), (14, -0.04, 'out'), (40, 0)),
        ('arm_n', 'r'): K((0, 0), (9, 0.28, 'in'), (14, -0.12, 'out'), (24, -0.08), (40, 0)),
        ('arm_f', 'r'): K((0, 0), (9, 0.04), (14, -0.06, 'out'), (40, 0)),
        **lash((0, 0), (9, -0.15), (15, 0.25, 'out'), (26, -0.08), (40, 0)),
    })
    # Chain Lash: a flick of the near fist and the short chain cracks out at the hunter. The blow lands at frame 16
    A['mv_chainlash'] = dict(frames=46, tracks={
        (P, 'x'): lunge(10, 16, 4, 8, 46),
        ('spine', 'r'): K((0, 0), (10, 0.04, 'in'), (16, -0.06, 'out'), (28, -0.03), (46, 0)),
        ('neck', 'r'): K((0, 0), (10, 0.02), (16, -0.04, 'out'), (46, 0)),
        ('arm_n', 'r'): K((0, 0), (10, 0.16, 'in'), (16, -0.06, 'out'), (26, -0.03), (46, 0)),
        **lash((0, 0), (10, -0.2, 'in'), (16, 0.5, 'out'), (22, 0.55), (30, -0.1), (38, 0.05), (46, 0)),
    })
    # Chain Storm: both fists by turns, each chain cracking out. Blows at 14, 26, 38, 50
    A['mv_chainstorm'] = dict(frames=72, tracks={
        (P, 'x'): K((0, 0), (8, 3), (14, -5, 'out'), (20, -1), (26, -4, 'out'), (32, -1), (38, -6, 'out'), (44, -2), (50, -6, 'out'), (60, -3), (72, 0)),
        ('spine', 'r'): K((0, 0), (14, -0.04, 'out'), (26, 0.02, 'out'), (38, -0.05, 'out'), (50, 0.02, 'out'), (72, 0)),
        ('neck', 'r'): K((0, 0), (14, -0.03, 'out'), (26, 0.02), (38, -0.04, 'out'), (50, 0.02), (72, 0)),
        ('arm_n', 'r'): K((0, 0), (8, 0.15), (14, -0.08, 'out'), (22, 0.05), (32, 0.15), (38, -0.08, 'out'), (48, 0), (72, 0)),
        ('arm_f', 'r'): K((0, 0), (20, -0.15), (26, 0.08, 'out'), (34, -0.02), (44, -0.15), (50, 0.08, 'out'), (60, 0), (72, 0)),
        **lash((0, 0), (8, -0.15), (14, 0.45, 'out'), (22, -0.1), (32, -0.15), (38, 0.45, 'out'), (46, -0.1), (60, 0.03), (72, 0)),
        **flail((0, 0), (20, 0.15), (26, -0.35, 'out'), (34, 0.1), (44, 0.15), (50, -0.38, 'out'), (60, 0.05), (72, 0)),
    })
    # Worldbreaker: everything he is in one blow. He sinks, rises to his full height with both fists high, holds there
    # shaking, and drives them down. The blow lands at frame 40
    A['mv_worldbreaker'] = dict(frames=84, tracks={
        (P, 'y'): K((0, 0), (14, 6, 'out'), (30, -14, 'out'), (36, -15, 'in'), (40, 14, 'out'), (54, 10), (84, 0)),
        (P, 'sy'): K((0, 1), (14, 0.97, 'out'), (30, 1.022, 'out'), (36, 1.025, 'in'), (40, 0.95, 'out'), (54, 0.965), (84, 1)),
        (P, 'sx'): K((0, 1), (30, 0.99), (36, 0.99, 'in'), (40, 1.03, 'out'), (54, 1.02), (84, 1)),
        (P, 'x'): [(0, 0, 'io'), (30, 4, 'lin')] + tremble(30, 36, 4, 1.4) + [(36, 4, 'in'), (40, -10, 'out'), (54, -7, 'io'), (84, 0, 'io')],
        ('spine', 'r'): K((0, 0), (30, 0.03), (40, -0.06, 'out'), (84, 0)),
        ('neck', 'r'): K((0, 0), (14, -0.04), (30, 0.12, 'out'), (36, 0.13, 'in'), (40, -0.08, 'out'), (84, 0)),
        ('arm_n', 'r'): K((0, 0), (14, -0.05), (30, 0.38, 'out'), (36, 0.4, 'in'), (40, -0.12, 'out'), (54, -0.08), (84, 0)),
        ('arm_f', 'r'): K((0, 0), (14, 0.05), (30, -0.38, 'out'), (36, -0.4, 'in'), (40, 0.12, 'out'), (54, 0.08), (84, 0)),
        **lash((0, 0), (30, -0.2), (40, 0.3, 'out'), (52, -0.1), (84, 0)),
        **flail((0, 0), (30, 0.2), (40, -0.3, 'out'), (52, 0.1), (84, 0)),
    })
    # Chain Flail: one quick crack of the near chain after his blow. The blow lands at frame 11
    A['mv_chainflail'] = dict(frames=34, tracks={
        (P, 'x'): K((0, 0), (6, 2, 'in'), (11, -4, 'out'), (20, -1), (34, 0)),
        ('spine', 'r'): K((0, 0), (6, 0.02), (11, -0.03, 'out'), (34, 0)),
        ('arm_n', 'r'): K((0, 0), (6, 0.1, 'in'), (11, -0.05, 'out'), (34, 0)),
        **lash((0, 0), (6, -0.15, 'in'), (11, 0.45, 'out'), (17, 0.5), (24, -0.08), (34, 0)),
    })
    return _jugg_finish(A, 'boss_103_4', 'mv_shacklebash', 'mv_worldbreaker', 'mv_chainlash')


def _dragon(cid, s, wing):
    """one head of the dragon. s: the turn that brings its snout down at the hunter (+1 or -1 on both bones). The body
    never moves; a strike is the neck drawn back and shortened, then thrown out long (neck sx) with the head snapping
    down; the wing sways with the effort"""
    def mv(frames, nr, hr, nx, w=None, extra=None):
        t = {('neck', 'r'): sc(K(*nr), s), ('head', 'r'): sc(K(*hr), s), ('neck', 'sx'): K(*nx)}
        if wing and w:
            t[('wing', 'r')] = K(*w)
        if extra:
            t.update(extra)
        return dict(frames=frames, tracks=t)
    jit = lambda base, amp, n=90: [(f, base + (amp if (f // 2) % 2 else -amp), 'lin') for f in range(0, n, 2)] + [(n, base, 'io')]
    A = {}
    A['idle'] = dict(frames=300, loop=True, tracks={
        ('neck', 'r'): sc(K((0, 0), (75, 0.025), (150, 0), (200, -0.03, 'in'), (214, 0.06, 'out'), (250, 0.04), (300, 0)), s),
        ('head', 'r'): sc(K((0, 0), (80, -0.03), (150, 0), (200, -0.05, 'in'), (214, 0.08, 'out'), (250, 0.05), (300, 0)), s),
        ('neck', 'sx'): K((0, 1), (60, 1.02), (120, 1), (150, 1), (200, 0.97, 'in'), (214, 1.06, 'out'), (250, 1.04), (300, 1)),
        **({('wing', 'r'): K((0, 0), (75, 0.012), (150, 0), (225, 0.014), (300, 0))} if wing else {}),
    })
    A['idle2'] = dict(frames=90, loop=True, tracks={
        ('neck', 'r'): sc(K((0, 0.06), (45, 0.075), (90, 0.06)), s),
        ('head', 'r'): sc(jit(0.07, 0.012), s),
        ('neck', 'sx'): K((0, 1.04), (22, 1.07), (45, 1.04), (67, 1.07), (90, 1.04)),
        **({('wing', 'r'): K((0, 0.01), (45, 0.022), (90, 0.01))} if wing else {}),
    })
    strike = lambda t, back=1.0, fwd=1.0, n=40: mv(n,
        [(0, 0), (t - 6, -0.07 * back, 'in'), (t, 0.1 * fwd, 'out'), (t + 10, 0.07 * fwd), (n, 0)],
        [(0, 0), (t - 6, -0.1 * back, 'in'), (t, 0.16 * fwd, 'out'), (t + 10, 0.1 * fwd), (n, 0)],
        [(0, 1), (t - 6, 0.93, 'in'), (t, 1.12, 'out'), (t + 10, 1.08), (n, 1)],
        [(0, 0), (t - 6, -0.015), (t, 0.02, 'out'), (n, 0)])
    A['attack'] = strike(14)
    A['heavyAttack'] = strike(24, 1.5, 1.4, 56)
    # a breath: reared back high, held while it gathers, then thrown out and held there as it pours out
    breath = lambda t0, t1, hold, n, k=1.0: mv(n,
        [(0, 0), (t0, -0.12 * k, 'out'), (t1, -0.13 * k, 'in'), (t1 + 4, 0.08 * k, 'out'), (t1 + hold, 0.07 * k), (n, 0)],
        [(0, 0), (t0, -0.16 * k, 'out'), (t1, -0.18 * k, 'in'), (t1 + 4, 0.1 * k, 'out'), (t1 + hold, 0.09 * k), (n, 0)],
        [(0, 1), (t0, 1.05, 'out'), (t1, 1.06, 'in'), (t1 + 4, 1.1, 'out'), (t1 + hold, 1.09), (n, 1)],
        [(0, 0), (t0, -0.025, 'out'), (t1 + 4, 0.02, 'out'), (n, 0)])
    A['cast'] = breath(14, 22, 16, 56)
    A['guard'] = mv(36, [(0, 0, 'out'), (6, -0.06), (26, -0.055), (36, 0)], [(0, 0, 'out'), (6, -0.1), (26, -0.09), (36, 0)],
                    [(0, 1, 'out'), (6, 0.9), (26, 0.91), (36, 1)], [(0, 0, 'out'), (6, -0.02), (26, -0.02), (36, 0)])
    A['hit'] = mv(24, [(0, 0, 'out'), (4, -0.1), (12, 0.02), (24, 0)], [(0, 0, 'out'), (3, -0.16), (12, 0.03), (24, 0)],
                  [(0, 1, 'out'), (4, 0.92), (12, 1.01), (24, 1)], [(0, 0, 'out'), (5, 0.02), (24, 0)])
    A['crit'] = mv(44, [(0, 0, 'out'), (5, -0.16), (14, -0.12), (22, 0.04), (30, -0.02), (44, 0)],
                   [(0, 0, 'out'), (4, -0.26), (14, -0.18), (22, 0.06), (30, -0.03), (44, 0)],
                   [(0, 1, 'out'), (5, 0.88), (14, 0.9), (24, 1.02), (44, 1)], [(0, 0, 'out'), (6, 0.03), (20, -0.01), (44, 0)])
    A['formChange'] = mv(40, [(0, 0), (20, -0.05), (40, 0)], [(0, 0), (20, -0.08), (40, 0)], [(0, 1), (20, 1.05), (40, 1)])
    # the head falls: the neck sags and shortens, the head hangs; it holds there (the game turns it to ash)
    A['death'] = dict(mv(80, [(0, 0), (10, -0.04, 'in'), (44, 0.2, 'out'), (54, 0.17), (80, 0.18)],
                         [(0, 0), (12, -0.06, 'in'), (44, 0.3, 'out'), (80, 0.28)],
                         [(0, 1), (10, 1.02, 'in'), (44, 0.84, 'out'), (54, 0.86), (80, 0.85)],
                         [(0, 0), (20, 0.02), (46, -0.03, 'out'), (80, -0.025)]), loop=False)
    # the fight opens: it rears up and roars, and swings down at the hunter
    A['intro'] = mv(110, [(0, 0), (20, 0.04, 'out'), (46, -0.14, 'out'), (68, -0.13, 'in'), (84, 0.08, 'out'), (110, 0)],
                    [(0, 0), (20, 0.06, 'out'), (46, -0.24, 'out'), (68, -0.22, 'in'), (84, 0.1, 'out'), (110, 0)],
                    [(0, 1), (20, 0.92, 'out'), (46, 1.1, 'out'), (68, 1.09), (84, 1.06), (110, 1)],
                    [(0, 0), (20, 0.015), (46, -0.04, 'out'), (68, -0.035), (90, 0.01), (110, 0)])
    A['brace'] = mv(40, [(0, 0), (8, -0.06, 'out'), (30, -0.055), (40, 0)], [(0, 0), (8, -0.1, 'out'), (30, -0.09), (40, 0)],
                    [(0, 1), (8, 0.92, 'out'), (30, 0.93), (40, 1)], [(0, 0), (8, -0.015, 'out'), (30, -0.012), (40, 0)])
    A['taunt'] = mv(76, [(0, 0), (16, 0.08, 'out'), (40, 0.07), (60, 0), (76, 0)],
                    [(0, 0), (16, 0.1, 'out'), (26, -0.04), (34, 0.08), (44, -0.03), (60, 0), (76, 0)],
                    [(0, 1), (16, 1.08, 'out'), (40, 1.06), (60, 1), (76, 1)], [(0, 0), (18, 0.02, 'out'), (40, -0.01), (76, 0)])
    # each head's kit
    two = lambda: mv(52, [(0, 0), (8, -0.06, 'in'), (13, 0.09, 'out'), (20, -0.03, 'in'), (26, 0.1, 'out'), (36, 0.06), (52, 0)],
                     [(0, 0), (8, -0.09, 'in'), (13, 0.15, 'out'), (20, -0.05, 'in'), (26, 0.16, 'out'), (36, 0.1), (52, 0)],
                     [(0, 1), (8, 0.94, 'in'), (13, 1.1, 'out'), (20, 0.97, 'in'), (26, 1.12, 'out'), (36, 1.08), (52, 1)],
                     [(0, 0), (13, 0.015, 'out'), (26, 0.02, 'out'), (52, 0)])
    roar = lambda: mv(70, [(0, 0), (14, -0.14, 'out'), (24, -0.13), (30, 0.04, 'out'), (50, 0.03), (70, 0)],
                      [(0, 0), (14, -0.24, 'out'), (22, -0.22), (28, -0.26), (34, 0.06, 'out'), (50, 0.04), (70, 0)],
                      [(0, 1), (14, 1.1, 'out'), (30, 1.08), (34, 1.12, 'out'), (50, 1.1), (70, 1)],
                      [(0, 0), (14, -0.03, 'out'), (34, 0.02, 'out'), (70, 0)],
                      {('head', 'sx'): K((0, 1), (30, 1), (34, 1.04, 'out'), (50, 1.03), (70, 1))})
    sway = lambda: mv(76, [(0, 0), (12, -0.08, 'out'), (30, 0.06), (48, -0.06), (62, 0.04), (76, 0)],
                      [(0, 0), (12, -0.12, 'out'), (30, 0.1), (48, -0.1), (62, 0.06), (76, 0)],
                      [(0, 1), (12, 1.05, 'out'), (30, 1.08), (48, 1.05), (62, 1.06), (76, 1)],
                      [(0, 0), (20, 0.015), (48, -0.015), (76, 0)])
    if cid == 'boss_102_fang':
        A['mv_snap'], A['mv_maul'], A['mv_gnash'], A['mv_bellow'] = strike(12, 0.8, 1.0, 36), strike(26, 1.7, 1.5, 60), two(), roar()
    elif cid == 'boss_102_fire':
        A['mv_scorch'], A['mv_firebreath'], A['mv_inferno'], A['mv_kindle'] = strike(14), breath(14, 22, 18, 60), breath(18, 30, 24, 76, 1.3), roar()
    else:
        A['mv_cinder'], A['mv_ashgust'], A['mv_smokecloud'] = strike(12, 0.8, 1.0, 36), breath(12, 18, 14, 50), sway()
        A['mv_shroud'] = dict(A['guard'], frames=48, tracks={k: [(f * 48 // 36, v, e) for f, v, e in ks] for k, ks in A['guard']['tracks'].items()})
    if cid == 'boss_102_fang':   # it faces us, as wide as its window: it lunges at us (the neck dips, the head grows) and
        for an in A.values():   # barely turns, or the windows either side would slice it
            t = an['tracks']
            for key in [('neck', 'r'), ('head', 'r')]:
                if key in t:
                    t[key] = [(f, v * 0.35, e) for f, v, e in t[key]]
            if ('neck', 'sx') in t:
                nx = t[('neck', 'sx')]
                t[('neck', 'sx')] = [(f, 1 - (v - 1) * 0.8, e) for f, v, e in nx]
                t[('head', 'sx')] = t[('head', 'sy')] = [(f, 1 + max(0.0, v - 1) * 0.4, e) for f, v, e in nx]
    return A


ANIMS = {'boss_101a': boss_101a, 'boss_101b': boss_101b, 'boss_103_4': boss_103_4,
         'boss_102_fire': lambda: _dragon('boss_102_fire', -1, True),
         'boss_102_fang': lambda: _dragon('boss_102_fang', -1, False),
         'boss_102_smoke': lambda: _dragon('boss_102_smoke', 1, True)}
for _cid in ('boss_103', 'boss_103_2', 'boss_103_3'):
    ANIMS[_cid] = (lambda c: lambda: _jugg_kneel(c))(_cid)


def anims(cid):
    return ANIMS[cid]()
