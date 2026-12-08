"""Co-op Gate 1's boss, The Gatewarden, for build_rig.py. The layers come from split_gw.py.

His three stance pictures are three groups in one rig (st_a, st_b, st_c); the "Stance" layer of the state machine
shows one of them, so the stance of his next move stays his tell:
  stance 0 = b  hands on the planted sword (at rest, and before The Gate Falls)
  stance 1 = a  sword low in his right hand (before Warden's Thrust)
  stance 2 = c  sword across his chest (before Gate Slam)

Number inputs (besides `form`):
  stance  0 / 1 / 2, as above
  aim     0 = the hunter on the left, 1 = the one on the right. He is drawn striking to the left; "Aim" turns the
          whole figure around his feet to face the right-hand hunter when he calls that one.
  form    1 = Sentinel, 2 = Unbarred. "Look" tears his capes away and darkens his armour when it reaches 2 (and the
          body's idle gets heavier).

Triggers: the battle contract (attack, heavyAttack, hit, crit, guard, cast, formChange, death), one per move
(mv_slash = Warden's Thrust, mv_cleave = Gate Slam, mv_oathstrike = The Gate Falls) and stagger (he was read).

Directions (all drawn toward the hunter on the left):
  * a bone pointing up (spine, neck): -r leans its top to the left, toward the hunter
  * a bone pointing down (capes, the sword arm): +r swings its end to the left
  * c's sword points up-right from his hands: -r swings it over the top toward the left
  * the pose group (inside the aim turn) moves him: x < 0 lunges left; it scales from his feet (sx / sy > 1
    looms toward the hunters)
Every move starts and ends at rest, so any state can cut to any other.
"""

GW_MOVES = ['slash', 'cleave', 'oathstrike']
STANCES = 'abc'
CAPES = ['a_cape', 'b_capel', 'b_caper', 'c_cape', 'c_capel']
CAPE_ROOTS = {'a_cape1': (70, -0.22), 'b_capel1': (-60, 0.22), 'b_caper1': (60, -0.22), 'c_cape1': (80, -0.2), 'c_capel1': (-60, 0.2)}
DARK = ['dk_a_body', 'dk_a_head', 'dk_a_arm', 'dk_b_body', 'dk_b_head', 'dk_b_grip', 'dk_c_body', 'dk_c_head', 'dk_c_hands']
EYES = ['eyes_a', 'eyes_b', 'eyes_c']
PIV = (420, 1000)          # his feet: the pivot of the aim turn and of the pose scale
NEG = (-PIV[0], -PIV[1])


def _st_a():
    return ('node', 'st_a', [
      ('bone', 'a_legs', [('bone', 'a_spine', [
        ('bone', 'a_upper', [('bone', 'a_fore', [('img', 'a_sword')])]),
        ('img', 'dk_a_arm'), ('img', 'a_arm'),
        ('bone', 'a_neck', [('img', 'eyes_a'), ('img', 'dk_a_head'), ('img', 'a_head')]),
        ('img', 'dk_a_body'), ('img', 'a_body'),
        ('bone', 'a_cape1', [('bone', 'a_cape2', [])]),
        ('img', 'a_cape'),
      ])]),
    ])


def _st_b():
    return ('node', 'st_b', [
      ('bone', 'b_legs', [('bone', 'b_spine', [
        ('bone', 'b_grip', [('img', 'dk_b_grip'), ('img', 'b_grip')]),
        ('bone', 'b_neck', [('img', 'eyes_b'), ('img', 'dk_b_head'), ('img', 'b_head')]),
        ('img', 'dk_b_body'), ('img', 'b_body'),
        ('bone', 'b_capel1', [('bone', 'b_capel2', [])]),
        ('bone', 'b_caper1', [('bone', 'b_caper2', [])]),
        ('img', 'b_capel'), ('img', 'b_caper'),
      ])]),
    ])


def _st_c():
    return ('node', 'st_c', [
      ('bone', 'c_legs', [('bone', 'c_spine', [
        ('img', 'dk_c_hands'), ('img', 'c_hands'),
        ('bone', 'c_sword', [('img', 'c_sword')]),
        ('bone', 'c_neck', [('img', 'eyes_c'), ('img', 'dk_c_head'), ('img', 'c_head')]),
        ('img', 'dk_c_body'), ('img', 'c_body'),
        ('bone', 'c_cape1', [('bone', 'c_cape2', [])]),
        ('bone', 'c_capel1', [('bone', 'c_capel2', [])]),
        ('img', 'c_cape'), ('img', 'c_capel'),
      ])]),
    ])


def _mesh(poly, bones, cols, step=24, blend=50, margin=6):
    return dict(poly=poly, bones=bones, cols=cols, step=step, blend=blend, margin=margin)


BODY_A = _mesh([(425, 995), (425, 520), (425, 270)], ['a_legs', 'a_spine'], 9, 30, 70)
BODY_B = _mesh([(420, 990), (420, 620), (420, 300)], ['b_legs', 'b_spine'], 7, 30, 70)
BODY_C = _mesh([(420, 995), (420, 530), (420, 290)], ['c_legs', 'c_spine'], 9, 30, 70)
ARM_A = _mesh([(297, 355), (245, 470), (195, 570)], ['a_upper', 'a_fore'], 4, 20, 40)

RIGS = {
  'gatewarden': dict(
    bones={
      # stance a
      'a_legs':   (None, 'root', (425, 995), (425, 520)),
      'a_spine':  ('a_legs', 'bone', (425, 520), (425, 270)),
      'a_neck':   ('a_spine', 'root', (455, 285), (455, 150)),
      'a_upper':  ('a_spine', 'root', (297, 355), (245, 470)),
      'a_fore':   ('a_upper', 'bone', (245, 470), (195, 570)),
      'a_cape1':  ('a_spine', 'root', (585, 585), (615, 700)),
      'a_cape2':  ('a_cape1', 'bone', (615, 700), (652, 830)),
      # stance b
      'b_legs':   (None, 'root', (420, 990), (420, 620)),
      'b_spine':  ('b_legs', 'bone', (420, 620), (420, 300)),
      'b_neck':   ('b_spine', 'root', (420, 286), (420, 150)),
      'b_grip':   ('b_spine', 'root', (420, 480), (420, 570)),
      'b_capel1': ('b_spine', 'root', (268, 500), (272, 700)),
      'b_capel2': ('b_capel1', 'bone', (272, 700), (280, 905)),
      'b_caper1': ('b_spine', 'root', (560, 500), (558, 700)),
      'b_caper2': ('b_caper1', 'bone', (558, 700), (556, 905)),
      # stance c
      'c_legs':   (None, 'root', (420, 995), (420, 530)),
      'c_spine':  ('c_legs', 'bone', (420, 530), (420, 290)),
      'c_neck':   ('c_spine', 'root', (420, 286), (420, 150)),
      'c_sword':  ('c_spine', 'root', (375, 418), (673, 153)),
      'c_cape1':  ('c_spine', 'root', (612, 345), (700, 520)),
      'c_cape2':  ('c_cape1', 'bone', (700, 520), (805, 720)),
      'c_capel1': ('c_spine', 'root', (250, 310), (262, 560)),
      'c_capel2': ('c_capel1', 'bone', (262, 560), (290, 830)),
    },
    tree=[('node', 'aim', [('node', 'aim_in', [
            ('img', 'dust_a'), ('img', 'dust_b'),
            ('node', 'pose', [('node', 'pose_in', [_st_a(), _st_b(), _st_c()], NEG)], PIV),
          ], NEG)], PIV)],
    meshes={
      'a_body': BODY_A, 'dk_a_body': BODY_A, 'a_arm': ARM_A, 'dk_a_arm': ARM_A,
      'a_cape': _mesh([(585, 585), (615, 700), (652, 830)], ['a_cape1', 'a_cape2'], 4, 24, 40),
      'b_body': BODY_B, 'dk_b_body': BODY_B,
      'b_capel': _mesh([(268, 500), (272, 700), (280, 905)], ['b_capel1', 'b_capel2'], 3, 24, 40),
      'b_caper': _mesh([(560, 500), (558, 700), (556, 905)], ['b_caper1', 'b_caper2'], 3, 24, 40),
      'c_body': BODY_C, 'dk_c_body': BODY_C,
      'c_cape': _mesh([(612, 345), (700, 520), (805, 720)], ['c_cape1', 'c_cape2'], 6, 24, 50),
      'c_capel': _mesh([(250, 310), (262, 560), (290, 830)], ['c_capel1', 'c_capel2'], 3, 24, 40),
    },
    facing=-1,
    moves=GW_MOVES,
    extra_triggers=['stagger'],
    inputs={'form': 1, 'stance': 0, 'aim': 0},
    idle2_form=2,
    crop=True,
    op={'node:st_a': 0.0, 'node:st_c': 0.0, **{d: 0.0 for d in DARK}, **{e: 0.0 for e in EYES}, 'dust_a': 0.0, 'dust_b': 0.0},
    sm_layers=[
      dict(name='Stance', states={'sb': 'stance_b', 'sa': 'stance_a', 'sc': 'stance_c'},
           entry=[('sa', [('stance', 'equal', 1)]), ('sc', [('stance', 'equal', 2)]), ('sb', [])],
           trans=[(f, t, [('stance', 'equal', v)], 150, False)
                  for f in ('sa', 'sb', 'sc') for t, v in (('sb', 0), ('sa', 1), ('sc', 2)) if f != t]),
      dict(name='Aim', states={'al': 'aim_l', 'ar': 'aim_r'},
           entry=[('ar', [('aim', 'equal', 1)]), ('al', [])],
           trans=[('al', 'ar', [('aim', 'equal', 1)], 220, False), ('ar', 'al', [('aim', 'notEqual', 1)], 220, False)]),
      dict(name='Look', union=False, states={'l1': 'look1', 'ub': 'unbar', 'l2': 'look2'},
           entry=[('l2', [('form', 'greaterThanOrEqual', 2)]), ('l1', [])],
           trans=[('l1', 'ub', [('form', 'greaterThanOrEqual', 2)], 0, False), ('ub', 'l2', [], 120, True),
                  ('l2', 'l1', [('form', 'lessThan', 2)], 200, False)]),
    ],
  ),
}


# ---------------------------------------------------------------------------------------------------------------
def K(*keys, e='io'):
    return [(k[0], k[1], k[2] if len(k) > 2 else e) for k in keys]


def shake(t0, t1, amp0, amp1, every=3, end=0):
    out, f, s = [], t0, 1
    while f < t1:
        a = amp0 + (amp1 - amp0) * (f - t0) / max(1, t1 - t0)
        out.append((f, s * a, 'lin')); s = -s; f += every
    out.append((t1, end, 'io'))
    return out


def each(tr, bone_suffix, keys):
    """the same track on all three stances' bone (spine, neck, legs)"""
    for s in STANCES:
        tr[('%s_%s' % (s, bone_suffix), 'r')] = keys


def scaled(keys, k):
    return [(f, v * k, e) for f, v, e in keys]


def anims(cid):
    A = {}
    # ---------------------------------------------------------------- idle: the Sentinel stands his gate
    t = {('node:pose', 'sy'): K((0, 1), (90, 1.006), (180, 1))}
    each(t, 'spine', K((0, 0), (90, 0.008), (180, 0)))
    each(t, 'neck', K((0, 0), (100, -0.012), (180, 0)))
    for c1, c2, a in (('a_cape1', 'a_cape2', 1), ('b_capel1', 'b_capel2', 1), ('b_caper1', 'b_caper2', -1), ('c_cape1', 'c_cape2', 1.4), ('c_capel1', 'c_capel2', 1)):
        t[(c1, 'r')] = K((0, 0), (95, 0.03 * a), (180, 0))
        t[(c2, 'r')] = K((0, 0), (110, 0.05 * a), (180, 0))
    t[('a_upper', 'r')] = K((0, 0), (90, 0.02), (180, 0))
    t[('c_sword', 'r')] = K((0, 0), (90, -0.015), (180, 0))
    t[('b_grip', 'y')] = K((0, 0), (90, -2), (180, 0))
    A['idle'] = dict(frames=180, loop=True, tracks=t)
    # ---------------------------------------------------------------- idle2: Unbarred, heavier and restless
    t = {('node:pose', 'sy'): K((0, 1), (55, 1.014), (110, 1)), ('node:pose', 'sx'): K((0, 1), (55, 1.006), (110, 1))}
    each(t, 'spine', K((0, 0), (40, 0.018), (75, -0.006), (110, 0)))
    each(t, 'neck', K((0, 0), (30, -0.025), (70, 0.012), (110, 0)))
    t[('a_upper', 'r')] = K((0, 0), (55, 0.06), (110, 0))
    t[('a_fore', 'r')] = K((0, 0), (60, 0.04), (110, 0))
    t[('c_sword', 'r')] = K((0, 0), (55, -0.045), (110, 0))
    t[('b_grip', 'y')] = K((0, 0), (55, -3), (110, 0))
    A['idle2'] = dict(frames=110, loop=True, tracks=t)

    # ---------------------------------------------------------------- Warden's Thrust (stance a)
    A['mv_slash'] = dict(frames=56, tracks={
        ('node:pose', 'x'):       K((0, 0), (14, 24, 'in'), (20, -72, 'out'), (32, -64), (56, 0)),
        ('node:pose', 'sx'): K((0, 1), (14, 0.98, 'in'), (20, 1.05, 'out'), (32, 1.04), (56, 1)),
        ('node:pose', 'sy'): K((0, 1), (14, 1.01, 'in'), (20, 1.04, 'out'), (32, 1.03), (56, 1)),
        ('a_spine', 'r'):    K((0, 0), (14, 0.05, 'in'), (20, -0.09, 'out'), (32, -0.08), (56, 0)),
        ('a_neck', 'r'):     K((0, 0), (14, 0.03, 'in'), (20, -0.05, 'out'), (56, 0)),
        ('a_upper', 'r'):    K((0, 0), (14, -0.18, 'in'), (20, 0.55, 'out'), (32, 0.5), (56, 0)),
        ('a_fore', 'r'):     K((0, 0), (14, -0.15, 'in'), (20, 0.2, 'out'), (32, 0.18), (56, 0)),
        ('a_cape1', 'r'):    K((0, 0), (14, 0.05), (22, -0.12, 'out'), (40, -0.04), (56, 0)),
        ('a_cape2', 'r'):    K((0, 0), (16, 0.06), (24, -0.18, 'out'), (44, -0.05), (56, 0)),
    })
    # ---------------------------------------------------------------- Gate Slam (stance c): over the top, down-left
    A['mv_cleave'] = dict(frames=72, tracks={
        ('c_sword', 'r'):    K((0, 0), (16, 0.35, 'in'), (25, -3.2, 'out'), (36, -3.1), (50, -3.12), (72, 0)),
        ('c_spine', 'r'):    K((0, 0), (16, 0.06, 'in'), (25, -0.1, 'out'), (36, -0.09), (72, 0)),
        ('c_neck', 'r'):     K((0, 0), (16, 0.04, 'in'), (25, -0.06, 'out'), (72, 0)),
        ('node:pose', 'x'):       K((0, 0), (16, 16, 'in'), (25, -55, 'out'), (36, -50), (72, 0)),
        ('node:pose', 'y'):       K((0, 0), (16, -8, 'in'), (25, 8, 'out'), (36, 6), (72, 0)),
        ('node:pose', 'sx'): K((0, 1), (16, 0.98, 'in'), (25, 1.06, 'out'), (36, 1.05), (72, 1)),
        ('node:pose', 'sy'): K((0, 1), (16, 1.03, 'in'), (25, 0.97, 'out'), (36, 0.98), (72, 1)),
        ('c_cape1', 'r'):    K((0, 0), (16, 0.06), (27, -0.08, 'out'), (50, -0.03), (72, 0)),
        ('c_cape2', 'r'):    K((0, 0), (18, 0.1), (29, -0.13, 'out'), (54, -0.04), (72, 0)),
        ('c_capel1', 'r'):   K((0, 0), (27, -0.08, 'out'), (72, 0)),
    })
    # ---------------------------------------------------------------- The Gate Falls (stance b): rise, drive it down
    A['mv_oathstrike'] = dict(frames=86, tracks={
        # he leaps with the sword and comes down on it (the hands stay on the pommel: lifting them alone would open
        # the painted-in patch behind them)
        ('node:pose', 'y'):  K((0, 0), (20, -40, 'out'), (29, -46, 'in'), (33, 6, 'out'), (40, -2), (50, 0)),
        ('b_grip', 'y'):     K((0, 0), (24, -4), (33, 8, 'out'), (50, 4), (86, 0)),
        ('node:pose', 'sy'): K((0, 1), (24, 1.05), (30, 1.055, 'in'), (34, 0.95, 'out'), (46, 0.98), (86, 1)),
        ('node:pose', 'sx'): K((0, 1), (24, 1.01), (30, 1.01, 'in'), (34, 1.05, 'out'), (46, 1.02), (86, 1)),
        ('b_spine', 'r'):    K((0, 0), (24, 0.02), (30, 0.025, 'in'), (34, -0.03, 'out'), (86, 0)),
        ('b_neck', 'r'):     K((0, 0), (24, 0.03), (34, -0.04, 'out'), (86, 0)),
        ('node:pose', 'x'):       shake(34, 52, 7, 2, 3) + [(86, 0, 'io')],
        ('b_capel1', 'r'):   K((0, 0), (34, 0.12, 'out'), (60, 0.03), (86, 0)),
        ('b_capel2', 'r'):   K((0, 0), (36, 0.16, 'out'), (64, 0.04), (86, 0)),
        ('b_caper1', 'r'):   K((0, 0), (34, -0.12, 'out'), (60, -0.03), (86, 0)),
        ('b_caper2', 'r'):   K((0, 0), (36, -0.16, 'out'), (64, -0.04), (86, 0)),
        ('img:dust_a', 'sx'): K((0, 0.35, 'hold'), (34, 0.5, 'out'), (76, 2.3)),
        ('img:dust_a', 'sy'): K((0, 0.35, 'hold'), (34, 0.4, 'out'), (76, 1.2)),
        ('img:dust_a', 'op'): K((0, 0, 'hold'), (33, 0, 'hold'), (34, 0.95, 'out'), (78, 0)),
        ('img:dust_b', 'sx'): K((0, 0.35, 'hold'), (35, 0.45, 'out'), (78, 1.8)),
        ('img:dust_b', 'sy'): K((0, 0.35, 'hold'), (35, 0.4, 'out'), (78, 1.1)),
        ('img:dust_b', 'op'): K((0, 0, 'hold'), (34, 0, 'hold'), (35, 0.85, 'out'), (80, 0)),
    })
    # the dust sits on the ground: each strike moves its cloud to where the blow lands (offsets from its rest place)
    DUST = {'mv_oathstrike': {'dust_a': (300 - 110, 952 - 110), 'dust_b': (560 - 110, 958 - 110)}}
    for mv, d in DUST.items():
        for nm, (dx, dy) in d.items():
            A[mv]['tracks'][('img:' + nm, 'x')] = K((0, dx, 'hold'))
            A[mv]['tracks'][('img:' + nm, 'y')] = K((0, dy, 'hold'))

    # ---------------------------------------------------------------- reactions (all three stances move alike)
    def react(k, frames, shk):
        t = {('node:pose', 'sx'): K((0, 1), (4, 1 - 0.03 * k, 'out'), (frames, 1)),
             ('node:pose', 'sy'): K((0, 1), (4, 1 - 0.03 * k, 'out'), (frames, 1)),
             ('node:pose', 'y'): K((0, 0), (4, -6 * k, 'out'), (frames, 0))}
        each(t, 'spine', K((0, 0), (4, 0.05 * k, 'out'), (frames, 0)))
        each(t, 'neck', K((0, 0), (5, -0.06 * k, 'out'), (12, 0.03 * k), (frames, 0)))
        t[('c_sword', 'r')] = K((0, 0), (5, 0.08 * k, 'out'), (frames, 0))
        t[('a_upper', 'r')] = K((0, 0), (5, -0.08 * k, 'out'), (frames, 0))
        t[('b_grip', 'y')] = K((0, 0), (5, -2 * k, 'out'), (frames, 0))
        if shk:
            t[('node:pose', 'x')] = shake(2, frames - 10, 9, 2, 3)
        return t
    A['hit'] = dict(frames=24, tracks=react(1, 24, False))
    A['crit'] = dict(frames=36, tracks=react(1.9, 36, True))
    t = {('node:pose', 'sx'): K((0, 1), (8, 1.02, 'out'), (26, 1)), ('node:pose', 'sy'): K((0, 1), (8, 0.98, 'out'), (26, 1))}
    each(t, 'spine', K((0, 0), (8, -0.03, 'out'), (26, 0)))
    t[('c_sword', 'r')] = K((0, 0), (8, -0.25, 'out'), (26, 0))
    t[('a_upper', 'r')] = K((0, 0), (8, 0.25, 'out'), (26, 0))
    t[('a_fore', 'r')] = K((0, 0), (8, 0.2, 'out'), (26, 0))
    t[('b_grip', 'y')] = K((0, 0), (8, -6, 'out'), (26, 0))
    A['guard'] = dict(frames=26, tracks=t)
    # ---------------------------------------------------------------- staggered: a read broke his blow
    t = {('node:pose', 'sy'): K((0, 1), (6, 0.95, 'out'), (40, 0.97), (80, 1)),
         ('node:pose', 'x'): K((0, 0), (6, 18, 'out'), (20, -10), (36, 8), (80, 0))}
    each(t, 'spine', K((0, 0), (6, 0.1, 'out'), (20, -0.06), (34, 0.08), (50, -0.04), (80, 0)))
    each(t, 'neck', K((0, 0), (5, 0.16, 'out'), (20, -0.1), (36, 0.08), (80, 0)))
    t[('a_upper', 'r')] = K((0, 0), (8, -0.25, 'out'), (60, -0.2), (80, 0))
    t[('c_sword', 'r')] = K((0, 0), (8, 0.4, 'out'), (60, 0.35), (80, 0))
    t[('b_grip', 'y')] = K((0, 0), (8, 6, 'out'), (60, 5), (80, 0))
    A['stagger'] = dict(frames=80, tracks=t)
    # ---------------------------------------------------------------- he turns: crouch, then rise roaring
    t = {('node:pose', 'sy'): K((0, 1), (28, 0.94), (44, 1.07, 'out'), (90, 1.05), (130, 1)),
         ('node:pose', 'sx'): K((0, 1), (28, 1.03), (44, 1.03, 'out'), (130, 1)),
         ('node:pose', 'x'): [(0, 0, 'hold')] + shake(44, 100, 6, 2, 3) + [(130, 0, 'io')]}
    each(t, 'spine', K((0, 0), (28, 0.05), (44, -0.02, 'out'), (130, 0)))
    each(t, 'neck', K((0, 0), (28, 0.1), (44, -0.08, 'out'), (90, -0.06), (130, 0)))
    t[('a_upper', 'r')] = K((0, 0), (44, 0.3, 'out'), (100, 0.25), (130, 0))
    t[('c_sword', 'r')] = K((0, 0), (44, -0.35, 'out'), (100, -0.3), (130, 0))
    t[('b_grip', 'y')] = K((0, 0), (44, -6, 'out'), (100, -5), (130, 0))
    A['formChange'] = dict(frames=130, tracks=t)
    # ---------------------------------------------------------------- death: he slumps and drops, a thud of dust
    t = {('node:pose', 'sy'): K((0, 1), (14, 1.02, 'in'), (56, 0.9, 'out'), (110, 0.9)),
         ('node:pose', 'sx'): K((0, 1), (56, 1.02, 'out'), (110, 1.02)),
         ('node:pose', 'y'): K((0, 0), (14, -6, 'in'), (56, 22, 'out'), (62, 18), (110, 20)),
         ('node:pose', 'x'): K((0, 0), (56, -12, 'out'), (110, -12)),
         ('img:dust_a', 'x'): K((0, 300 - 110, 'hold')), ('img:dust_a', 'y'): K((0, 955 - 110, 'hold')),
         ('img:dust_a', 'sx'): K((0, 0.4, 'hold'), (55, 0.5, 'out'), (100, 2.4)),
         ('img:dust_a', 'sy'): K((0, 0.4, 'hold'), (55, 0.45, 'out'), (100, 1.3)),
         ('img:dust_a', 'op'): K((0, 0, 'hold'), (55, 0, 'hold'), (56, 0.9, 'out'), (104, 0)),
         ('img:dust_b', 'x'): K((0, 560 - 110, 'hold')), ('img:dust_b', 'y'): K((0, 958 - 110, 'hold')),
         ('img:dust_b', 'sx'): K((0, 0.4, 'hold'), (56, 0.5, 'out'), (102, 2.2)),
         ('img:dust_b', 'sy'): K((0, 0.4, 'hold'), (56, 0.45, 'out'), (102, 1.2)),
         ('img:dust_b', 'op'): K((0, 0, 'hold'), (56, 0, 'hold'), (57, 0.8, 'out'), (106, 0))}
    each(t, 'spine', K((0, 0), (14, 0.04), (56, -0.28, 'out'), (110, -0.26)))
    each(t, 'neck', K((0, 0), (56, -0.4, 'out'), (110, -0.38)))
    t[('a_upper', 'r')] = K((0, 0), (30, 0.1), (56, -0.35, 'out'), (110, -0.33))
    t[('c_sword', 'r')] = K((0, 0), (36, 0, 'in'), (60, 1.3, 'in'), (68, 1.2, 'out'), (110, 1.22))
    A['death'] = dict(frames=110, tracks=t)
    # the contract's plain triggers: his own three moves
    A['attack'] = dict(A['mv_slash'])
    A['heavyAttack'] = dict(A['mv_cleave'])
    A['cast'] = dict(A['mv_oathstrike'])

    # ---------------------------------------------------------------- the "Stance" layer: one group shown
    for s in STANCES:
        A['stance_' + s] = dict(frames=10, layer='Stance', tracks={('node:st_' + o, 'op'): K((0, 1.0 if o == s else 0.0, 'hold')) for o in STANCES})
    # ---------------------------------------------------------------- the "Aim" layer: face the called hunter
    A['aim_l'] = dict(frames=10, layer='Aim', tracks={('node:aim', 'sx'): K((0, 1, 'hold'))})
    A['aim_r'] = dict(frames=10, layer='Aim', tracks={('node:aim', 'sx'): K((0, -1, 'hold'))})
    # ---------------------------------------------------------------- the "Look" layer: Sentinel, the turn, Unbarred
    t = {('img:' + c, 'op'): K((0, 1, 'hold')) for c in CAPES}
    t.update({('img:' + d, 'op'): K((0, 0, 'hold')) for d in DARK + EYES})
    A['look1'] = dict(frames=10, layer='Look', tracks=t)
    t = {('img:' + d, 'op'): K((0, 0), (16, 0.35), (22, 0.1), (30, 0.5), (36, 0.25), (70, 1), (120, 1)) for d in DARK}
    t.update({('img:' + e, 'op'): K((0, 0), (60, 0, 'hold'), (76, 1, 'out'), (120, 0.9)) for e in EYES})
    for c in CAPES:
        t[('img:' + c, 'op')] = K((0, 1), (42, 1, 'hold'), (62, 0.85), (90, 0, 'in'), (120, 0))
    # the capes tear loose (a jolt up), then drop and flutter as they fall away
    for b, (dx, dr) in CAPE_ROOTS.items():
        t[(b, 'x')] = K((0, 0), (40, 0, 'hold'), (46, dx * 0.2, 'out'), (88, dx, 'in'), (120, dx))
        t[(b, 'y')] = K((0, 0), (40, 0, 'hold'), (46, -16, 'out'), (88, 240, 'in'), (120, 240))
        t[(b, 'r')] = K((0, 0), (40, 0, 'hold'), (52, dr, 'out'), (64, -dr * 0.5), (76, dr * 0.8), (88, dr * 0.2), (120, 0))
        t[(b[:-1] + '2', 'r')] = K((0, 0), (44, 0, 'hold'), (54, -dr * 1.6, 'out'), (66, dr * 1.2), (78, -dr), (90, dr * 0.5), (120, 0))
    A['unbar'] = dict(frames=120, layer='Look', tracks=t)
    t = {('img:' + c, 'op'): K((0, 0, 'hold')) for c in CAPES}
    t.update({('img:' + d, 'op'): K((0, 1, 'hold')) for d in DARK})
    t.update({('img:' + e, 'op'): K((0, 0.82), (45, 1), (90, 0.82)) for e in EYES})
    A['look2'] = dict(frames=90, loop=True, layer='Look', tracks=t)
    return A
