"""The Ascent's foes for build_rig.py: one rig per picture, cut by split_foes.py, animated with move_lib.py.

Batch A: the three foes of the floors between the bosses (app.js _ascentOpponent: aggressor, sentinel, trickster).
Each has the battle contract and one animation per move of its archetype's kit (app.js ARCH_MOVES), named
mv_<move id>; lib/fighterRive.js fires that when the foe uses the move.

  foe_aggressor  (Strength)  mv_cleave  mv_sunder  mv_slash  mv_focus           two curved blades, a red sash
  foe_sentinel   (Sentinel)  mv_arcanebolt  mv_manaward  mv_dispel  mv_siphon  a great round shield
  foe_trickster  (Trickster) mv_arrowvolley  mv_snapshot  mv_tumble  mv_flamearrow  daggers, violet fire, a coat tail

Directions and the skeleton: move_lib.py.
"""
from move_lib import K, P, chain, common, lunge, plain, sc, shake

AGG_MOVES = ['cleave', 'sunder', 'slash', 'focus']
SEN_MOVES = ['arcanebolt', 'manaward', 'dispel', 'siphon']
TRI_MOVES = ['arrowvolley', 'snapshot', 'tumble', 'flamearrow']


def _mesh(poly, bones, cols, step=24, blend=50, margin=6):
    return dict(poly=poly, bones=bones, cols=cols, step=step, blend=blend, margin=margin)


def _posed(feet, inner):
    """the figure inside the pose node, which pivots at his feet"""
    return [('node', 'pose', [('node', 'pose_in', inner, (-feet[0], -feet[1]))], feet)]


RIGS = {
  'foe_aggressor': dict(
    bones={
      'legs':    (None, 'root', (265, 870), (262, 470)),
      'spine':   ('legs', 'bone', (262, 470), (255, 185)),
      'neck':    ('spine', 'root', (240, 175), (240, 30)),
      'upper_n': ('spine', 'root', (200, 190), (186, 300)),
      'fore_n':  ('upper_n', 'bone', (186, 300), (166, 405)),
      'upper_f': ('spine', 'root', (366, 200), (404, 300)),
      'fore_f':  ('upper_f', 'bone', (404, 300), (424, 428)),
      'cape1':   ('spine', 'root', (386, 256), (470, 450)),
      'cape2':   ('cape1', 'bone', (470, 450), (532, 700)),
    },
    tree=_posed((265, 870), [
      ('bone', 'legs', [('bone', 'spine', [
        ('bone', 'upper_n', [('bone', 'fore_n', [('img', 'sword_n')])]),
        ('img', 'arm_n'),
        ('bone', 'upper_f', [('bone', 'fore_f', [('img', 'sword_f')])]),
        ('img', 'arm_f'),
        ('bone', 'neck', [('img', 'head')]),
        ('img', 'body'),
        ('bone', 'cape1', [('bone', 'cape2', [])]),
        ('img', 'cape'),
      ])]),
    ]),
    meshes={
      'body': _mesh([(265, 870), (262, 470), (255, 185)], ['legs', 'spine'], 9, 30, 70),
      'arm_n': _mesh([(200, 190), (186, 300), (166, 405)], ['upper_n', 'fore_n'], 3, 20, 40),
      'arm_f': _mesh([(366, 200), (404, 300), (424, 428)], ['upper_f', 'fore_f'], 3, 20, 40),
      'cape': _mesh([(386, 256), (470, 450), (532, 700)], ['cape1', 'cape2'], 6, 26, 50),
    },
    facing=-1, moves=AGG_MOVES, crop=True,
  ),
  'foe_sentinel': dict(
    bones={
      'legs':    (None, 'root', (232, 860), (232, 430)),
      'spine':   ('legs', 'bone', (232, 430), (245, 160)),
      'neck':    ('spine', 'root', (230, 140), (230, 20)),
      'upper_f': ('spine', 'root', (386, 196), (380, 300)),   # the arm on the shield's grip: one stiff piece
      'shield':  ('spine', 'root', (356, 522), (356, 340)),
      'upper_n': ('spine', 'root', (150, 200), (130, 330)),   # the near arm is under the cloak: it carries no part
    },
    tree=_posed((232, 860), [
      ('bone', 'legs', [('bone', 'spine', [
        ('bone', 'upper_f', [('img', 'arm_f')]),
        ('bone', 'shield', [('img', 'shield')]),
        ('bone', 'neck', [('img', 'head')]),
        ('bone', 'upper_n', []),
        ('img', 'body'),
      ])]),
    ]),
    meshes={
      'body': _mesh([(232, 860), (232, 430), (245, 160)], ['legs', 'spine'], 9, 30, 70),
    },
    facing=-1, moves=SEN_MOVES, crop=True,
  ),
  'foe_trickster': dict(
    bones={
      'legs':    (None, 'root', (365, 880), (335, 470)),
      'spine':   ('legs', 'bone', (335, 470), (320, 205)),
      'neck':    ('spine', 'root', (312, 160), (312, 15)),
      'upper_n': ('spine', 'root', (246, 216), (176, 216)),
      'fore_n':  ('upper_n', 'bone', (176, 216), (100, 186)),
      'upper_f': ('spine', 'root', (400, 216), (456, 280)),
      'fore_f':  ('upper_f', 'bone', (456, 280), (510, 346)),
      'coat1':   ('spine', 'root', (410, 400), (490, 552)),
      'coat2':   ('coat1', 'bone', (490, 552), (560, 690)),
      'leg_n':   ('legs', 'root', (206, 560), (276, 700)),
    },
    tree=_posed((365, 880), [
      ('bone', 'legs', [
        ('bone', 'spine', [
          ('bone', 'upper_n', [('bone', 'fore_n', [])]),
          ('img', 'arm_n'),
          ('bone', 'upper_f', [('bone', 'fore_f', [])]),
          ('img', 'arm_f'),
          ('bone', 'neck', [('img', 'head')]),
          ('img', 'body'),
          ('bone', 'coat1', [('bone', 'coat2', [])]),
          ('img', 'coat'),
        ]),
        ('bone', 'leg_n', [('img', 'leg_n')]),
      ]),
    ]),
    meshes={
      'body': _mesh([(365, 880), (335, 470), (320, 205)], ['legs', 'spine'], 9, 30, 70),
      'arm_n': _mesh([(246, 216), (176, 216), (100, 186)], ['upper_n', 'fore_n'], 3, 18, 36),
      'arm_f': _mesh([(400, 216), (456, 280), (510, 346)], ['upper_f', 'fore_f'], 3, 20, 40),
      'coat': _mesh([(410, 400), (490, 552), (560, 690)], ['coat1', 'coat2'], 6, 26, 50),
    },
    facing=-1, moves=TRI_MOVES, crop=True,
  ),
}


# ---------------------------------------------------------------------------------------------------------------
def aggressor():
    A = common(cape=('cape1', 'cape2'))
    cape = lambda keys, amps=(1, 1.6): chain(('cape1', 'cape2'), K(*keys), amps)
    # His near blade is painted at the end of a stroke, its tip on the picture's left edge: every strike winds the
    # blade back across his body and lands on that painted pose, so nothing swings out of the picture.
    A['guard']['tracks'][('upper_n', 'r')] = K((0, 0, 'out'), (5, -0.22), (15, -0.22), (24, 0))
    A['guard']['tracks'][('fore_n', 'r')] = K((0, 0, 'out'), (5, -0.15), (15, -0.15), (24, 0))
    A['death']['tracks'][('upper_n', 'r')] = K((0, 0), (12, -0.08, 'in'), (44, -0.04, 'out'), (80, -0.05))
    # Slash: the near blade cocks back across him and whips out, a quick step in. The blow lands at frame 13
    A['mv_slash'] = dict(frames=36, tracks={
        (P, 'x'): lunge(9, 13, 6, 8, 36),
        ('spine', 'r'): K((0, 0), (9, 0.05, 'in'), (13, -0.07, 'out'), (22, -0.05), (36, 0)),
        ('neck', 'r'): K((0, 0), (9, 0.03, 'in'), (13, -0.05, 'out'), (36, 0)),
        ('upper_n', 'r'): K((0, 0), (9, -0.38, 'in'), (13, 0.03, 'out'), (20, 0.02), (36, 0)),
        ('fore_n', 'r'): K((0, 0), (9, -0.3, 'in'), (13, 0.02, 'out'), (36, 0)),
        ('upper_f', 'r'): K((0, 0), (13, -0.06, 'out'), (36, 0)),
        **cape([(0, 0), (9, 0.02), (15, -0.04, 'out'), (26, 0.015), (36, 0)]),
    })
    # Cleave: both blades wound far back, then one wide sweep with a long step. The blow lands at frame 24
    A['mv_cleave'] = dict(frames=58, tracks={
        (P, 'x'): lunge(18, 24, 12, 8, 58),
        (P, 'sy'): K((0, 1), (18, 0.97, 'in'), (24, 1.02, 'out'), (34, 1), (58, 1)),
        ('spine', 'r'): K((0, 0), (18, 0.1, 'in'), (24, -0.1, 'out'), (34, -0.08), (58, 0)),
        ('neck', 'r'): K((0, 0), (18, 0.05, 'in'), (24, -0.07, 'out'), (58, 0)),
        ('upper_n', 'r'): K((0, 0), (18, -0.6, 'in'), (24, 0.03, 'out'), (34, 0.02), (58, 0)),
        ('fore_n', 'r'): K((0, 0), (18, -0.45, 'in'), (24, 0.02, 'out'), (58, 0)),
        ('upper_f', 'r'): K((0, 0), (18, -0.12, 'in'), (25, 0.14, 'out'), (34, 0.11), (58, 0)),
        ('fore_f', 'r'): K((0, 0), (18, -0.08, 'in'), (25, 0.08, 'out'), (58, 0)),
        **cape([(0, 0), (18, 0.03), (26, -0.06, 'out'), (40, 0.02), (58, 0)]),
    })
    # Sunder: he rears up with the blade drawn high across his chest and chops down, dropping into it. The blow
    # lands at frame 27
    A['mv_sunder'] = dict(frames=62, tracks={
        (P, 'x'): K((0, 0), (20, 6, 'in'), (27, -8, 'out'), (38, -6), (62, 0)),
        (P, 'y'): K((0, 0), (20, -10, 'in'), (27, 10, 'out'), (38, 7), (62, 0)),
        (P, 'sy'): K((0, 1), (20, 1.03, 'in'), (27, 0.95, 'out'), (40, 0.97), (62, 1)),
        ('spine', 'r'): K((0, 0), (20, 0.08, 'in'), (27, -0.12, 'out'), (40, -0.09), (62, 0)),
        ('neck', 'r'): K((0, 0), (20, 0.06, 'in'), (27, -0.1, 'out'), (62, 0)),
        ('upper_n', 'r'): K((0, 0), (20, -0.9, 'in'), (27, 0.03, 'out'), (40, 0.02), (62, 0)),
        ('fore_n', 'r'): K((0, 0), (20, -0.7, 'in'), (27, 0.02, 'out'), (62, 0)),
        ('upper_f', 'r'): K((0, 0), (20, -0.06), (27, 0.06, 'out'), (62, 0)),
        **cape([(0, 0), (20, -0.025), (28, 0.05, 'out'), (44, -0.015), (62, 0)]),
    })
    # Focus: he settles low and still, blades lowered, and breathes in once, hard
    A['mv_focus'] = dict(frames=70, tracks={
        (P, 'y'): K((0, 0), (16, 8, 'out'), (54, 8), (70, 0)),
        (P, 'sy'): K((0, 1), (16, 0.975, 'out'), (34, 0.985), (54, 0.975), (70, 1)),
        (P, 'x'): [(0, 0, 'lin')] + shake(22, 50, 0.5, 1.5, every=2)[1:] + [(70, 0, 'io')],
        ('spine', 'sx'): K((0, 1), (16, 1), (34, 1.035), (54, 1.02), (70, 1)),
        ('spine', 'r'): K((0, 0), (16, -0.04, 'out'), (54, -0.04), (70, 0)),
        ('neck', 'r'): K((0, 0), (16, -0.08, 'out'), (34, 0.03), (54, -0.06), (70, 0)),
        ('upper_n', 'r'): K((0, 0), (16, -0.1, 'out'), (54, -0.1), (70, 0)),
        ('upper_f', 'r'): K((0, 0), (16, 0.06, 'out'), (54, 0.06), (70, 0)),
        **cape([(0, 0), (34, 0.03), (54, -0.01), (70, 0)]),
    })
    return plain(A, 'mv_slash', 'mv_cleave', 'mv_focus')


def sentinel():
    A = common(heavy=0.8, arms=('upper_n', 'upper_f'))
    # his far arm holds the shield's grip: the two move together
    def shield(t, x=None, y=None, r=None, arm=None):
        if x: t[('shield', 'x')] = K(*x)
        if y: t[('shield', 'y')] = K(*y)
        if r: t[('shield', 'r')] = K(*r)
        if arm: t[('upper_f', 'r')] = K(*arm)
        return t
    for k in ('hit', 'crit'):
        A[k]['tracks'][('shield', 'x')] = sc(A[k]['tracks'][(P, 'x')], 0.25)
    A['guard']['tracks'] = shield(dict(A['guard']['tracks']), x=[(0, 0, 'out'), (5, -8), (15, -8), (24, 0)], r=[(0, 0, 'out'), (5, -0.03), (15, -0.03), (24, 0)])
    A['idle']['tracks'][('shield', 'r')] = K((0, 0), (80, -0.008), (150, 0))
    # Arcane Bolt: he drives the shield at the hunter, a short hard punch. The blow lands at frame 14
    A['mv_arcanebolt'] = dict(frames=44, tracks=shield({
        (P, 'x'): lunge(8, 14, 5, 8, 44),
        ('spine', 'r'): K((0, 0), (8, 0.04, 'in'), (14, -0.07, 'out'), (24, -0.05), (44, 0)),
        ('neck', 'r'): K((0, 0), (8, 0.02, 'in'), (14, -0.05, 'out'), (44, 0)),
    }, x=[(0, 0), (8, 4, 'in'), (14, -14, 'out'), (24, -11), (44, 0)], r=[(0, 0), (8, 0.01, 'in'), (14, -0.03, 'out'), (44, 0)],
       arm=[(0, 0), (8, -0.03, 'in'), (14, 0.08, 'out'), (24, 0.06), (44, 0)]))
    # Mana Ward: the shield comes up and in front, he sets his feet behind it and holds
    A['mv_manaward'] = dict(frames=56, tracks=shield({
        (P, 'y'): K((0, 0), (12, 6, 'out'), (42, 6), (56, 0)),
        (P, 'sy'): K((0, 1), (12, 0.975, 'out'), (42, 0.975), (56, 1)),
        ('spine', 'r'): K((0, 0), (12, 0.05, 'out'), (42, 0.05), (56, 0)),
        ('neck', 'r'): K((0, 0), (12, 0.07, 'out'), (42, 0.07), (56, 0)),
    }, x=[(0, 0), (12, -10, 'out'), (42, -10), (56, 0)], y=[(0, 0), (12, -12, 'out'), (42, -12), (56, 0)],
       r=[(0, 0), (12, -0.04, 'out'), (30, -0.035), (42, -0.04), (56, 0)], arm=[(0, 0), (12, 0.06, 'out'), (42, 0.06), (56, 0)]))
    # Dispel: a sweep of the shield, out and back, that turns his shoulders with it. The wave breaks at frame 18
    A['mv_dispel'] = dict(frames=50, tracks=shield({
        (P, 'x'): K((0, 0), (10, 4), (18, -7, 'out'), (30, -3), (50, 0)),
        ('spine', 'r'): K((0, 0), (10, 0.05, 'in'), (18, -0.07, 'out'), (30, 0.02), (50, 0)),
        ('neck', 'r'): K((0, 0), (10, 0.03), (18, -0.05, 'out'), (50, 0)),
    }, x=[(0, 0), (10, 5, 'in'), (18, -12, 'out'), (30, -4), (50, 0)], r=[(0, 0), (10, 0.04, 'in'), (18, -0.06, 'out'), (30, 0.02), (40, -0.005), (50, 0)],
       arm=[(0, 0), (10, -0.04, 'in'), (18, 0.07, 'out'), (30, 0.02), (50, 0)]))
    # Siphon: he leans back behind the shield and draws in, his chest swelling with what he takes
    A['mv_siphon'] = dict(frames=60, tracks=shield({
        (P, 'x'): K((0, 0), (16, 8, 'out'), (44, 6), (60, 0)),
        ('spine', 'r'): K((0, 0), (16, 0.08, 'out'), (44, 0.06), (60, 0)),
        ('spine', 'sx'): K((0, 1), (16, 1), (30, 1.04), (44, 1.03), (60, 1)),
        ('spine', 'sy'): K((0, 1), (30, 1.02), (60, 1)),
        ('neck', 'r'): K((0, 0), (16, 0.08, 'out'), (30, 0.1), (60, 0)),
    }, x=[(0, 0), (16, 6, 'out'), (44, 5), (60, 0)], r=[(0, 0), (16, 0.03, 'out'), (44, 0.025), (60, 0)]))
    return plain(A, 'mv_arcanebolt', 'mv_dispel', 'mv_siphon')


def trickster():
    A = common(cape=('coat1', 'coat2'), cape_amps=(1, 1.7))
    coat = lambda keys, amps=(1, 1.7): chain(('coat1', 'coat2'), K(*keys), amps)
    # he is light on one foot: the idle floats, the drawn-up leg swings a little
    A['idle']['tracks'][(P, 'y')] = K((0, 0), (75, -6), (150, 0))
    A['idle']['tracks'][('leg_n', 'r')] = K((0, 0), (75, 0.02), (150, 0))
    A['idle']['tracks'][('fore_f', 'r')] = K((0, 0), (60, -0.04), (150, 0))

    def flick(t0):   # one dagger thrown from the near hand: the wrist cocks up, then snaps down at the hunter
        return [(t0, 0.32, 'in'), (t0 + 4, -0.22, 'out'), (t0 + 8, 0.05)]
    # Arrow Volley: three daggers in a breath, three flicks of the near hand. Blows at frames 14, 22, 30
    A['mv_arrowvolley'] = dict(frames=60, tracks={
        (P, 'x'): K((0, 0), (10, 4), (14, -3, 'out'), (18, 0), (22, -4, 'out'), (26, -1), (30, -6, 'out'), (42, -2), (60, 0)),
        ('spine', 'r'): K((0, 0), (10, 0.03), (14, -0.04, 'out'), (22, -0.05, 'out'), (30, -0.06, 'out'), (44, -0.02), (60, 0)),
        ('upper_n', 'r'): K((0, 0), (10, 0.1), (14, -0.08, 'out'), (22, -0.1, 'out'), (30, -0.12, 'out'), (44, -0.04), (60, 0)),
        ('fore_n', 'r'): K((0, 0), *flick(10), *flick(18), *flick(26), (44, 0.02), (60, 0)),
        ('upper_f', 'r'): K((0, 0), (14, -0.05), (44, -0.03), (60, 0)),
        **coat([(0, 0), (14, 0.04), (30, -0.06, 'out'), (46, 0.02), (60, 0)]),
    })
    # Snap Shot: one fast throw, the whole arm whipping down from high. The blow lands at frame 12
    A['mv_snapshot'] = dict(frames=36, tracks={
        (P, 'x'): lunge(8, 12, 5, 7, 36),
        (P, 'y'): K((0, 0), (8, 3, 'in'), (12, -3, 'out'), (36, 0)),
        ('spine', 'r'): K((0, 0), (8, 0.06, 'in'), (12, -0.08, 'out'), (22, -0.04), (36, 0)),
        ('neck', 'r'): K((0, 0), (8, 0.03, 'in'), (12, -0.05, 'out'), (36, 0)),
        ('upper_n', 'r'): K((0, 0), (8, 0.35, 'in'), (12, -0.22, 'out'), (20, -0.16), (36, 0)),
        ('fore_n', 'r'): K((0, 0), (8, 0.4, 'in'), (12, -0.3, 'out'), (22, -0.1), (36, 0)),
        ('upper_f', 'r'): K((0, 0), (12, -0.06, 'out'), (36, 0)),
        **coat([(0, 0), (12, -0.08, 'out'), (24, 0.03), (36, 0)]),
    })
    # Tumble: he drops, tucks and springs up again, the coat flaring (the game moves him aside)
    A['mv_tumble'] = dict(frames=48, tracks={
        (P, 'y'): K((0, 0), (10, 26, 'out'), (24, 24), (32, -14, 'out'), (40, -4), (48, 0)),
        (P, 'sy'): K((0, 1), (10, 0.9, 'out'), (24, 0.91), (32, 1.04, 'out'), (48, 1)),
        (P, 'sx'): K((0, 1), (10, 1.04, 'out'), (24, 1.03), (32, 0.98, 'out'), (48, 1)),
        ('spine', 'r'): K((0, 0), (10, -0.14, 'out'), (24, -0.12), (34, 0.03), (48, 0)),
        ('neck', 'r'): K((0, 0), (10, -0.1, 'out'), (26, -0.08), (48, 0)),
        ('upper_n', 'r'): K((0, 0), (10, -0.3, 'out'), (24, -0.28), (34, 0.08), (48, 0)),
        ('upper_f', 'r'): K((0, 0), (10, 0.1, 'out'), (24, 0.09), (34, -0.04), (48, 0)),
        ('leg_n', 'r'): K((0, 0), (10, 0.1, 'out'), (24, 0.09), (34, -0.03), (48, 0)),
        **coat([(0, 0), (8, 0.04), (18, -0.06), (30, 0.035), (40, -0.01), (48, 0)]),
    })
    # Flame Arrow: the far hand's fire winds up high behind him, holds, trembling, and is hurled across at the hunter.
    # The blow lands at frame 30
    hold = [(16 + 2 * k, (1.2 if k % 2 else -1.2), 'lin') for k in range(5)]
    A['mv_flamearrow'] = dict(frames=58, tracks={
        (P, 'x'): K((0, 0), (12, 8), *[(f, 8 + v, e) for f, v, e in hold], (26, 8, 'in'), (30, -8, 'out'), (40, -5), (58, 0)),
        ('spine', 'r'): K((0, 0), (12, 0.08), (26, 0.09, 'in'), (30, -0.1, 'out'), (42, -0.05), (58, 0)),
        ('neck', 'r'): K((0, 0), (12, 0.04), (30, -0.06, 'out'), (58, 0)),
        ('upper_f', 'r'): K((0, 0), (12, -0.16, 'out'), (26, -0.18, 'in'), (30, 0.1, 'out'), (40, 0.07), (58, 0)),
        ('fore_f', 'r'): K((0, 0), (12, -0.25, 'out'), (26, -0.3, 'in'), (30, 0.12, 'out'), (58, 0)),
        ('upper_n', 'r'): K((0, 0), (12, 0.1), (30, -0.14, 'out'), (58, 0)),
        **coat([(0, 0), (12, 0.03), (30, -0.06, 'out'), (44, 0.015), (58, 0)]),
    })
    return plain(A, 'mv_snapshot', 'mv_flamearrow', 'mv_arrowvolley')


def anims(cid):
    return {'foe_aggressor': aggressor, 'foe_sentinel': sentinel, 'foe_trickster': trickster}[cid]()
