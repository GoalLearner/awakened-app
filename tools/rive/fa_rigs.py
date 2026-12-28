"""Floor 100's two rigs for build_rig.py: The First Awakened (the robed sage, phase 1) and The First Awakened,
Unbound (phase 2). The layers come from split_fa.py.

Each rig has the nine animations every fighter has, and one more per move of its phase, named mv_<move id>. The
game fires mv_<id> when the boss uses that move (lib/fighterRive.js), and the plain trigger when the rig has no
animation for it.

  phase 1 (the sage, ranged):   mv_arrowvolley  mv_snapshot  mv_tumble  mv_flamearrow
  phase 2 (Unbound, his fists):  mv_cleave  mv_sunder  mv_slash  mv_focus

The Unbound rig's formChange is the transformation itself: the sage trembles and goes dark, his dark shape becomes
the Unbound's, the fire spreads out from the heart ring by ring, the shards burst out and he roars. The phase
change cinematic plays it.

Directions: both bosses stand on the right and face left (the hunter is on the left).
  * a bone's r turns it clockwise on screen. A spine or a neck (pointing up) leans toward the hunter with -r.
  * his arms are held out from his sides: +r raises the near (left) hand toward the hunter, -r raises the far one.
  * the robe hangs down: -r swings the hem away from the hunter (it trails when he lunges).
Every action starts and ends at rest, so any state can cut to any other.
"""

import math

from cut_fa import SCALE, OX, OY

SAGE_MOVES = ['arrowvolley', 'snapshot', 'tumble', 'flamearrow']
UNBOUND_MOVES = ['cleave', 'sunder', 'slash', 'focus']
SHARDS = ['shards_a', 'shards_b', 'shards_c']
EMBERS = ['ember_robe', 'ember_torso', 'ember_arm_l', 'ember_arm_r', 'ember_drape_l', 'ember_drape_r', 'ember_paul_l', 'ember_paul_r', 'ember_head']
FIRES = ['fire_l', 'fire_r', 'fire_l2', 'fire_r2']
VEILS = ['veil_%d' % k for k in range(8)]
EMBER_REST = 0.3


def C(x, y):
    """a point of the painting (960x1200) on the 600x600 canvas"""
    return (round(x * SCALE + OX, 1), round(y * SCALE + OY, 1))


# W1645: both forms are the same man in the same stance (the owner's paintings), so they share one skeleton. The arms are
# held away from him: the hand rises toward the hunter with +r on the near (left) arm, and with -r on the far one.
WAIST = C(455, 530)
BONES = {
    'hips':       (None, 'root', WAIST, (WAIST[0], WAIST[1] - 30)),
    'spine':      ('hips', 'root', WAIST, C(455, 250)),
    'neck':       ('spine', 'root', C(455, 215), C(455, 90)),
    'beard1':     ('neck', 'root', C(450, 205), C(448, 268)),
    'beard2':     ('beard1', 'bone', C(448, 268), C(446, 335)),
    'robe1':      ('hips', 'root', WAIST, C(455, 715)),
    'robe2':      ('robe1', 'bone', C(455, 715), C(455, 905)),
    'robe3':      ('robe2', 'bone', C(455, 905), C(455, 1110)),
}


def arms(sho_l, elb_l, hand_l, dl, sho_r, elb_r, hand_r, dr):
    """the two arms (shoulder, elbow, hand) and the hanging part of each sleeve (from the forearm down)"""
    return {
        'upperarm_l': ('spine', 'root', C(*sho_l), C(*elb_l)), 'forearm_l': ('upperarm_l', 'bone', C(*elb_l), C(*hand_l)),
        'drape_l1': ('upperarm_l', 'root', C(*dl[0]), C(*dl[1])), 'drape_l2': ('drape_l1', 'bone', C(*dl[1]), C(*dl[2])),
        'upperarm_r': ('spine', 'root', C(*sho_r), C(*elb_r)), 'forearm_r': ('upperarm_r', 'bone', C(*elb_r), C(*hand_r)),
        'drape_r1': ('upperarm_r', 'root', C(*dr[0]), C(*dr[1])), 'drape_r2': ('drape_r1', 'bone', C(*dr[1]), C(*dr[2])),
    }


# the flames over his forearms (Unbound): base, middle, tip
FLAMES = {'fire_l': ('upperarm_l', (232, 524), (266, 372), (330, 222)), 'fire_r': ('upperarm_r', (672, 524), (702, 356), (708, 196)),
          'fire_l2': ('upperarm_l', (262, 500), (232, 376), (185, 262)), 'fire_r2': ('upperarm_r', (632, 500), (642, 410), (694, 346))}
FLAME_BONES = {}
for _k, (_p, _a, _b, _c) in FLAMES.items():
    FLAME_BONES[_k + '_1'] = (_p, 'root', C(*_a), C(*_b))
    FLAME_BONES[_k + '_2'] = (_k + '_1', 'bone', C(*_b), C(*_c))


def strip(bones, names, cols, step, blend, margin=6):
    pts = [bones[names[0]][2]] + [bones[n][3] for n in names]
    return dict(poly=pts, bones=list(names), cols=cols, step=step, blend=blend, margin=margin)


def tree(em, fires):
    """draw order, first on top. `em`: with the burning cracks; `fires`: with the flames"""
    def part(n):
        return ([('img', 'ember_' + n)] if em and 'ember_' + n in EMBERS else []) + [('img', n)]

    def flame(n):
        return [('img', n), ('bone', n + '_1', [('bone', n + '_2', [])])] if fires else []

    def arm(s):
        return ('bone', 'upperarm_' + s, [*flame('fire_%s2' % s), ('bone', 'forearm_' + s, []), ('bone', 'drape_%s1' % s, [('bone', 'drape_%s2' % s, [])]),
                                          *(([('bone', 'fire_%s_1' % s, [('bone', 'fire_%s_2' % s, [])])]) if fires else [])])
    return [('bone', 'hips', [
        ('bone', 'spine', [
            ('img', 'beard'),
            *part('paul_l'), *part('paul_r'),
            arm('l'), arm('r'),
            *part('arm_l'), *part('arm_r'),
            *part('drape_l'), *part('drape_r'),
            *([('img', 'fire_l'), ('img', 'fire_r')] if fires else []),
            ('bone', 'neck', [*part('head'), ('bone', 'beard1', [('bone', 'beard2', [])])]),
            *part('torso'),
        ]),
        *part('robe'),
        ('bone', 'robe1', [('bone', 'robe2', [('bone', 'robe3', [])])]),
    ])]


def meshes(bones, em, fires):
    M = {
        'arm_l': strip(bones, ['upperarm_l', 'forearm_l'], 5, 14, 34, 8), 'arm_r': strip(bones, ['upperarm_r', 'forearm_r'], 5, 14, 34, 8),
        'drape_l': strip(bones, ['drape_l1', 'drape_l2'], 4, 16, 40), 'drape_r': strip(bones, ['drape_r1', 'drape_r2'], 4, 16, 40),
        'beard': strip(bones, ['beard1', 'beard2'], 4, 12, 24), 'robe': strip(bones, ['robe1', 'robe2', 'robe3'], 7, 24, 60),
    }
    if em:
        for n in ('arm_l', 'arm_r', 'drape_l', 'drape_r', 'robe'):
            M['ember_' + n] = dict(M[n])
    if fires:
        for n in FIRES:
            M[n] = strip(bones, [n + '_1', n + '_2'], 4, 12, 34)
    return M


SAGE_BONES = {**BONES, **arms((325, 362), (285, 462), (135, 518), ((292, 500), (290, 600), (308, 715)), (618, 362), (660, 462), (745, 500), ((655, 480), (672, 600), (690, 740)))}
UNB_BONES = {**BONES, **arms((325, 372), (282, 485), (185, 548), ((290, 510), (285, 610), (308, 720)), (620, 380), (648, 485), (645, 560), ((652, 480), (655, 610), (690, 745))), **FLAME_BONES}
RIGS = {
  'first_awakened': dict(bones=SAGE_BONES, tree=tree(False, False) + [('img', 'feet')], meshes=meshes(SAGE_BONES, False, False), facing=-1, moves=SAGE_MOVES, crop=True),
  'first_awakened_unbound': dict(
    bones=UNB_BONES,
    tree=[*[('img', v) for v in reversed(VEILS)], ('img', 'sage_dark'), ('img', 'sage'), ('img', 'shards_a'), ('img', 'shards_b'), ('img', 'shards_c'),
          *tree(True, True), ('img', 'feet')],
    meshes=meshes(UNB_BONES, True, True),
    facing=-1,
    moves=UNBOUND_MOVES,
    crop=True,
    quant={'ember_': 64, 'veil_': 32, 'sage_dark': 32, 'fire_': 192, 'shards_': 64},
    intro='formChange',   # the "Intro" state machine: the transformation, then idle (the phase change cinematic)
    # opacity at rest (1 when not listed): the transformation's layers are hidden, the cracks burn low
    op={**{v: 0.0 for v in VEILS}, 'sage': 0.0, 'sage_dark': 0.0, **{e: EMBER_REST for e in EMBERS}},
  ),
}


# ---------------------------------------------------------------------------------------------------------------
def K(*keys, e='io'):
    """K((frame, value), (frame, value, ease), ...): a track. The ease names the curve from that key to the next."""
    return [(k[0], k[1], k[2] if len(k) > 2 else e) for k in keys]


def shake(t0, t1, amp0, amp1, every=3, end=0):
    """body x: a tremble from t0 to t1 whose size grows from amp0 to amp1 (px), back to `end` after."""
    keys = [(t0, 0, 'lin')]
    t, s = t0 + every, 1
    while t < t1:
        a = amp0 + (amp1 - amp0) * (t - t0) / max(1, t1 - t0)
        keys.append((t, s * a, 'lin'))
        s = -s; t += every
    keys.append((t1, end, 'io'))
    return keys


def lean(a):
    return -a      # toward the hunter (the bosses face left)


def sage_anims():
    A = {}
    robe = lambda amps, keys: {('robe%d' % (i + 1), 'r'): K(*[(f, v * amps[i], *rest) for f, v, *rest in keys]) for i in range(3)}

    A['idle'] = dict(frames=150, loop=True, tracks={
        ('spine', 'sx'): K((0, 1), (75, 1.012), (150, 1)),
        ('spine', 'sy'): K((0, 1), (75, 1.008), (150, 1)),
        ('neck', 'r'): K((0, 0), (80, lean(0.02)), (150, 0)),
        ('beard1', 'r'): K((0, 0), (70, 0.03), (150, 0)),
        ('beard2', 'r'): K((0, 0), (85, 0.05), (150, 0)),
        ('upperarm_l', 'r'): K((0, 0), (75, 0.015), (150, 0)),
        ('upperarm_r', 'r'): K((0, 0), (80, -0.015), (150, 0)),
        **robe([0.008, 0.014, 0.02], [(0, 0), (80, 1), (150, 0)]),
    })

    # Arrow Volley: the near arm rises toward the hunter and looses three bolts in a breath (three pushes)
    A['mv_arrowvolley'] = dict(frames=64, tracks={
        ('body', 'x'): K((0, 0), (14, lean(-5), 'in'), (17, lean(6), 'out'), (20, lean(2)), (23, lean(7), 'out'), (26, lean(2)), (29, lean(8), 'out'), (44, lean(2)), (64, 0)),
        ('spine', 'r'): K((0, 0), (14, lean(-0.06), 'in'), (17, lean(0.05), 'out'), (23, lean(0.06), 'out'), (29, lean(0.08), 'out'), (44, lean(0.03)), (64, 0)),
        ('neck', 'r'): K((0, 0), (14, lean(0.06)), (34, lean(0.04)), (64, 0)),
        ('upperarm_l', 'r'): K((0, 0), (14, 0.72, 'in'), (17, 0.86, 'out'), (20, 0.76), (23, 0.88, 'out'), (26, 0.78), (29, 0.9, 'out'), (42, 0.8), (64, 0)),
        ('forearm_l', 'r'): K((0, 0), (14, 0.3), (17, 0.45, 'out'), (23, 0.45, 'out'), (29, 0.5, 'out'), (42, 0.3), (64, 0)),
        ('upperarm_r', 'r'): K((0, 0), (14, -0.14), (42, -0.08), (64, 0)),
        ('beard1', 'r'): K((0, 0), (17, -0.08, 'out'), (29, -0.12, 'out'), (40, 0.04), (54, 0), (64, 0)),
        ('beard2', 'r'): K((0, 0), (19, -0.12, 'out'), (31, -0.18, 'out'), (42, 0.06), (56, 0), (64, 0)),
        **robe([1, 1.6, 2.2], [(0, 0), (17, -0.02), (31, -0.04), (46, 0.015), (64, 0)]),
    })

    # Snap Shot: a cocked wrist and one fast flick
    A['mv_snapshot'] = dict(frames=36, tracks={
        ('body', 'x'): K((0, 0), (9, lean(-6), 'in'), (13, lean(12), 'out'), (22, lean(4)), (36, 0)),
        ('body', 'y'): K((0, 0), (9, 3, 'in'), (13, -3, 'out'), (36, 0)),
        ('spine', 'r'): K((0, 0), (9, lean(-0.07), 'in'), (13, lean(0.09), 'out'), (22, lean(0.04)), (36, 0)),
        ('neck', 'r'): K((0, 0), (9, lean(-0.03), 'in'), (13, lean(0.06), 'out'), (36, 0)),
        ('upperarm_l', 'r'): K((0, 0), (9, -0.25, 'in'), (13, 0.88, 'out'), (20, 0.8), (36, 0)),
        ('forearm_l', 'r'): K((0, 0), (9, -0.15, 'in'), (13, 0.45, 'out'), (22, 0.3), (36, 0)),
        ('upperarm_r', 'r'): K((0, 0), (13, -0.12, 'out'), (36, 0)),
        ('beard1', 'r'): K((0, 0), (14, -0.12, 'out'), (22, 0.05), (36, 0)),
        ('beard2', 'r'): K((0, 0), (16, -0.18, 'out'), (26, 0.06), (36, 0)),
        **robe([1, 1.5, 2], [(0, 0), (14, -0.03), (24, 0.012), (36, 0)]),
    })

    # Tumble: he tucks low as the game rolls him aside, the robe flaring, then springs back up
    A['mv_tumble'] = dict(frames=48, tracks={
        ('hips', 'y'): K((0, 0), (10, 22, 'out'), (26, 20), (32, -6, 'out'), (48, 0)),
        ('spine', 'sx'): K((0, 1), (10, 0.93, 'out'), (26, 0.94), (32, 1.03, 'out'), (48, 1)),
        ('spine', 'r'): K((0, 0), (10, lean(-0.14), 'out'), (26, lean(-0.12)), (34, lean(0.03)), (48, 0)),
        ('neck', 'r'): K((0, 0), (10, lean(0.12), 'out'), (28, lean(0.08)), (48, 0)),
        ('upperarm_l', 'r'): K((0, 0), (10, -0.2, 'out'), (26, -0.18), (34, 0.1), (48, 0)),
        ('forearm_l', 'r'): K((0, 0), (10, 0.4, 'out'), (26, 0.35), (48, 0)),
        ('upperarm_r', 'r'): K((0, 0), (10, 0.16, 'out'), (26, 0.14), (34, -0.08), (48, 0)),
        ('robe1', 'sx'): K((0, 1), (10, 0.94, 'out'), (26, 0.945), (32, 1.02, 'out'), (48, 1)),
        **robe([1, 1.8, 2.6], [(0, 0), (8, 0.05), (18, -0.06), (30, 0.04), (40, -0.015), (48, 0)]),
        ('beard1', 'r'): K((0, 0), (10, 0.1, 'out'), (30, -0.06), (48, 0)),
        ('beard2', 'r'): K((0, 0), (12, 0.16, 'out'), (32, -0.1), (48, 0)),
    })

    # Flame Arrow: he draws an unseen bow, holds it trembling, and lets it go with a hard recoil
    hold = [(12 + 2 * k, (1.2 if k % 2 else -1.2), 'lin') for k in range(5)]
    A['mv_flamearrow'] = dict(frames=56, tracks={
        ('body', 'x'): K((0, 0), (10, lean(-4)), *hold, (22, lean(-9), 'out'), (30, lean(-3)), (56, 0)),
        ('body', 'y'): K((0, 0), (10, 2), (22, -2, 'out'), (56, 0)),
        ('spine', 'r'): K((0, 0), (10, lean(-0.05)), (20, lean(-0.06)), (23, lean(-0.12), 'out'), (34, lean(-0.02)), (56, 0)),
        ('spine', 'sx'): K((0, 1), (12, 1.025), (20, 1.03), (23, 0.98, 'out'), (56, 1)),
        ('neck', 'r'): K((0, 0), (10, lean(0.07)), (22, lean(0.07)), (26, lean(-0.04), 'out'), (56, 0)),
        ('upperarm_l', 'r'): K((0, 0), (10, 0.8, 'out'), (21, 0.82), (24, 0.7, 'out'), (36, 0.58), (56, 0)),
        ('forearm_l', 'r'): K((0, 0), (10, 0.35, 'out'), (21, 0.38), (24, 0.2, 'out'), (56, 0)),
        ('upperarm_r', 'r'): K((0, 0), (12, -0.38, 'in'), (21, -0.42), (23, -0.08, 'out'), (34, -0.12), (56, 0)),
        ('forearm_r', 'r'): K((0, 0), (12, -0.45, 'in'), (21, -0.48), (23, 0.05, 'out'), (56, 0)),
        ('beard1', 'r'): K((0, 0), (20, 0.02), (24, 0.14, 'out'), (34, -0.05), (56, 0)),
        ('beard2', 'r'): K((0, 0), (20, 0.03), (26, 0.22, 'out'), (36, -0.08), (56, 0)),
        **robe([1, 1.6, 2.4], [(0, 0), (20, 0.005), (24, 0.035), (36, -0.015), (56, 0)]),
    })

    # the plain triggers (a move this rig has no animation for, the hunter's hits, a guard, a cast, the fall)
    A['attack'] = dict(frames=36, tracks=dict(A['mv_snapshot']['tracks']))
    A['heavyAttack'] = dict(frames=56, tracks=dict(A['mv_flamearrow']['tracks']))
    A['cast'] = dict(frames=40, tracks={
        ('body', 'y'): K((0, 0), (10, 4), (18, -7, 'out'), (40, 0)),
        ('spine', 'sx'): K((0, 1), (18, 1.035, 'out'), (40, 1)),
        ('spine', 'r'): K((0, 0), (18, lean(-0.04), 'out'), (40, 0)),
        ('neck', 'r'): K((0, 0), (18, 0.08, 'out'), (40, 0)),
        ('upperarm_l', 'r'): K((0, 0), (18, 0.65, 'out'), (26, 0.62), (40, 0)),
        ('forearm_l', 'r'): K((0, 0), (18, 0.3, 'out'), (40, 0)),
        ('upperarm_r', 'r'): K((0, 0), (18, -0.45, 'out'), (26, -0.42), (40, 0)),
        ('forearm_r', 'r'): K((0, 0), (18, -0.3, 'out'), (40, 0)),
        **robe([1, 1.5, 2], [(0, 0), (18, -0.02), (30, 0.01), (40, 0)]),
    })
    A['hit'] = dict(frames=20, tracks={
        ('body', 'x'): K((0, 0, 'out'), (4, lean(-14)), (11, lean(-4)), (20, 0)),
        ('spine', 'r'): K((0, 0, 'out'), (4, lean(-0.09)), (20, 0)),
        ('neck', 'r'): K((0, 0, 'out'), (3, 0.12), (12, -0.02), (20, 0)),
        ('upperarm_l', 'r'): K((0, 0, 'out'), (5, -0.1), (20, 0)),
        ('upperarm_r', 'r'): K((0, 0, 'out'), (5, 0.08), (20, 0)),
        ('beard1', 'r'): K((0, 0), (5, 0.1, 'out'), (12, -0.04), (20, 0)),
        ('beard2', 'r'): K((0, 0), (6, 0.16, 'out'), (14, -0.06), (20, 0)),
        **robe([1, 1.6, 2.2], [(0, 0), (5, 0.02), (12, -0.01), (20, 0)]),
    })
    A['crit'] = dict(frames=30, tracks={
        ('body', 'x'): K((0, 0, 'out'), (5, lean(-28)), (15, lean(-8)), (30, 0)),
        ('body', 'y'): K((0, 0, 'out'), (5, 6), (30, 0)),
        ('hips', 'y'): K((0, 0, 'out'), (5, 8), (18, 2), (30, 0)),
        ('spine', 'r'): K((0, 0, 'out'), (5, lean(-0.17)), (17, lean(-0.03)), (30, 0)),
        ('spine', 'sx'): K((0, 1, 'out'), (4, 0.95), (13, 1.01), (30, 1)),
        ('neck', 'r'): K((0, 0, 'out'), (4, 0.22), (15, -0.03), (30, 0)),
        ('upperarm_l', 'r'): K((0, 0, 'out'), (6, -0.22), (17, 0.05), (30, 0)),
        ('upperarm_r', 'r'): K((0, 0, 'out'), (6, 0.18), (30, 0)),
        ('beard1', 'r'): K((0, 0), (6, 0.16, 'out'), (15, -0.06), (30, 0)),
        ('beard2', 'r'): K((0, 0), (7, 0.26, 'out'), (17, -0.1), (30, 0)),
        **robe([1, 1.7, 2.4], [(0, 0), (6, 0.035), (16, -0.015), (30, 0)]),
    })
    A['guard'] = dict(frames=22, tracks={
        ('hips', 'y'): K((0, 0, 'out'), (5, 8), (14, 8), (22, 0)),
        ('spine', 'sx'): K((0, 1, 'out'), (5, 0.97), (14, 0.97), (22, 1)),
        ('spine', 'r'): K((0, 0, 'out'), (5, lean(-0.04)), (14, lean(-0.04)), (22, 0)),
        ('upperarm_l', 'r'): K((0, 0, 'out'), (5, 0.4), (14, 0.4), (22, 0)),
        ('forearm_l', 'r'): K((0, 0, 'out'), (5, 0.55), (14, 0.55), (22, 0)),
        ('upperarm_r', 'r'): K((0, 0, 'out'), (5, 0.22), (14, 0.22), (22, 0)),
        ('forearm_r', 'r'): K((0, 0, 'out'), (5, 0.4), (14, 0.4), (22, 0)),
        ('robe1', 'sx'): K((0, 1, 'out'), (5, 0.97), (14, 0.97), (22, 1)),
    })
    # (the sage never changes form himself: the phase change cinematic plays the Unbound rig's formChange)
    A['formChange'] = dict(frames=40, tracks={
        ('body', 'x'): shake(0, 34, 1, 4, every=2),
        ('spine', 'sx'): K((0, 1), (20, 1.05), (40, 1)),
        ('neck', 'r'): K((0, 0), (20, 0.18), (40, 0)),
    })
    # the fall that ends phase 1 ("The First Awakened falls..."): he sinks to his knees, the robe pooling, head bowed
    A['death'] = dict(frames=72, loop=False, tracks={
        ('body', 'x'): K((0, 0, 'out'), (10, lean(-12)), (40, lean(-2)), (72, lean(-2))),
        ('hips', 'y'): K((0, 0, 'out'), (12, -6, 'in'), (40, 60, 'out'), (50, 54), (72, 56)),
        ('robe1', 'sx'): K((0, 1, 'out'), (12, 1.01, 'in'), (40, 0.84, 'out'), (50, 0.86), (72, 0.855)),
        ('spine', 'r'): K((0, 0, 'out'), (12, -0.08, 'in'), (40, 0.16, 'out'), (50, 0.13), (72, 0.14)),
        ('neck', 'r'): K((0, 0, 'out'), (12, -0.1, 'in'), (40, 0.32, 'out'), (72, 0.3)),
        ('upperarm_l', 'r'): K((0, 0, 'out'), (12, 0.12, 'in'), (40, -0.42, 'out'), (72, -0.38)),
        ('forearm_l', 'r'): K((0, 0, 'out'), (40, -0.5, 'out'), (72, -0.45)),
        ('upperarm_r', 'r'): K((0, 0, 'out'), (12, -0.1, 'in'), (40, 0.3, 'out'), (72, 0.27)),
        ('forearm_r', 'r'): K((0, 0, 'out'), (40, 0.5, 'out'), (72, 0.45)),
        ('beard1', 'r'): K((0, 0), (14, 0.1), (42, 0.18, 'out'), (72, 0.16)),
        ('beard2', 'r'): K((0, 0), (16, 0.12), (44, 0.24, 'out'), (72, 0.22)),
        ('robe2', 'r'): K((0, 0), (40, 0.03, 'out'), (72, 0.03)),
        ('robe3', 'r'): K((0, 0), (40, -0.05, 'out'), (72, -0.05)),
    })
    return A


def unbound_anims():
    A = {}
    robe = lambda amps, keys: {('robe%d' % (i + 1), 'r'): K(*[(f, v * amps[i], *rest) for f, v, *rest in keys]) for i in range(3)}
    def beard(amps, keys, d=2):
        # each link a little later than the one before it (the last key stays put, so the animation's length holds)
        last = keys[-1][0]
        return {('beard%d' % (i + 1), 'r'): K(*[(f + (d * i if 0 < f < last - 2 * d else 0), v * amps[i], *rest) for f, v, *rest in keys])
                for i in range(2)}
    em = lambda keys, parts=EMBERS: {('img:' + e, 'op'): K(*keys) for e in parts}

    def shards(keys_x=None, keys_y=None, keys_s=None, keys_op=None, mult=(1, 1, 1)):
        out = {}
        for i, s in enumerate(SHARDS):
            if keys_x: out[('img:' + s, 'x')] = K(*[(f, v * mult[i]) for f, v, *_ in keys_x])
            if keys_y: out[('img:' + s, 'y')] = K(*[(f, v * mult[i]) for f, v, *_ in keys_y])
            if keys_s:
                out[('img:' + s, 'sx')] = K(*keys_s); out[('img:' + s, 'sy')] = K(*keys_s)
            if keys_op: out[('img:' + s, 'op')] = K(*keys_op)
        return out

    # idle: a furnace breathing. The cracks pulse, the beard and the robe stream in a hot wind, the shards hang and drift
    R = EMBER_REST
    pulses = {
        'ember_torso': [(0, R), (35, 0.55), (75, R), (112, 0.62), (150, R)],
        'ember_robe': [(0, R), (45, 0.5), (85, R), (122, 0.58), (150, R)],
        'ember_arm_l': [(0, R), (28, 0.6), (70, R), (105, 0.5), (150, R)],
        'ember_arm_r': [(0, R), (40, 0.5), (80, R), (118, 0.6), (150, R)],
        'ember_head': [(0, R), (50, 0.7), (90, R), (130, 0.65), (150, R)],
        **{'ember_' + n: [(0, R), (36, 0.55), (76, R), (110, 0.6), (150, R)] for n in ('drape_l', 'drape_r', 'paul_l', 'paul_r')},
    }
    A['idle'] = dict(frames=150, loop=True, tracks={
        ('spine', 'sx'): K((0, 1), (75, 1.02), (150, 1)),
        ('spine', 'sy'): K((0, 1), (75, 1.012), (150, 1)),
        ('neck', 'r'): K((0, 0), (75, 0.02), (150, 0)),
        **beard([0.04, 0.07, 0.1], [(0, 0), (25, -1), (50, 0.4), (75, -1.1), (100, 0.3), (125, -0.9), (150, 0)]),
        **robe([0.01, 0.016, 0.026], [(0, 0), (38, -1), (75, 0.6), (112, -1), (150, 0)]),
        ('upperarm_l', 'r'): K((0, 0), (75, 0.03), (150, 0)),
        ('upperarm_r', 'r'): K((0, 0), (75, -0.03), (150, 0)),
        ('img:shards_a', 'y'): K((0, 0), (75, -7), (150, 0)), ('img:shards_a', 'x'): K((0, 0), (75, -3), (150, 0)),
        ('img:shards_b', 'y'): K((0, 0), (60, 6), (150, 0)), ('img:shards_b', 'x'): K((0, 0), (90, 3), (150, 0)),
        ('img:shards_c', 'y'): K((0, 0), (90, -5), (150, 0)),
        **{('img:' + e, 'op'): K(*k) for e, k in pulses.items()},
    })

    # Cleave: the fist coils back across his body, then a huge backhand sweep at the hunter; the shards ride the blast
    A['mv_cleave'] = dict(frames=72, tracks={
        ('body', 'x'): K((0, 0), (24, lean(-12), 'in'), (31, lean(14), 'out'), (40, lean(9)), (72, 0)),
        ('hips', 'y'): K((0, 0), (24, 8, 'in'), (31, -4, 'out'), (72, 0)),
        ('spine', 'r'): K((0, 0), (24, lean(-0.14), 'in'), (31, lean(0.16), 'out'), (40, lean(0.11)), (72, 0)),
        ('spine', 'sx'): K((0, 1), (24, 1.04, 'in'), (31, 0.97, 'out'), (72, 1)),
        ('neck', 'r'): K((0, 0), (24, 0.06, 'in'), (31, lean(0.1), 'out'), (72, 0)),
        ('upperarm_l', 'r'): K((0, 0), (24, -0.55, 'in'), (31, 0.5, 'out'), (40, 0.42), (52, 0.25), (72, 0)),
        ('upperarm_r', 'r'): K((0, 0), (24, 0.15, 'in'), (31, -0.3, 'out'), (44, -0.2), (72, 0)),
        **beard([0.15, 0.22, 0.3], [(0, 0), (24, 0.5), (31, -1, 'out'), (42, 0.4), (56, -0.1), (72, 0)]),
        **robe([1, 1.6, 2.4], [(0, 0), (24, 0.015), (31, -0.035), (44, 0.015), (72, 0)]),
        **shards(keys_x=[(0, 0), (24, lean(-4)), (32, lean(16)), (46, lean(4)), (72, 0)], mult=(1.4, 0.7, 1)),
        ('img:ember_arm_l', 'op'): K((0, R), (24, 0.6), (31, 1, 'out'), (42, 0.9), (72, R)),
        ('img:ember_torso', 'op'): K((0, R), (31, 0.8, 'out'), (72, R)),
    })

    # Sunder: both fists rise high, then he slams them down; the robe pools, the shards jump and fall
    A['mv_sunder'] = dict(frames=58, tracks={
        ('body', 'y'): K((0, 0), (13, -10, 'out'), (22, 12, 'in'), (30, 6), (58, 0)),
        ('hips', 'y'): K((0, 0), (13, -4), (22, 10, 'in'), (32, 6), (58, 0)),
        ('spine', 'sy'): K((0, 1), (13, 1.05, 'out'), (22, 0.95, 'in'), (32, 0.98), (58, 1)),
        ('spine', 'sx'): K((0, 1), (13, 0.98), (22, 1.05, 'in'), (58, 1)),
        ('spine', 'r'): K((0, 0), (13, 0.04, 'out'), (22, lean(0.12), 'in'), (34, lean(0.08)), (58, 0)),
        ('neck', 'r'): K((0, 0), (13, 0.12, 'out'), (22, lean(0.1), 'in'), (58, 0)),
        ('upperarm_l', 'r'): K((0, 0), (13, 0.42, 'out'), (22, -0.2, 'in'), (32, -0.12), (58, 0)),
        ('upperarm_r', 'r'): K((0, 0), (13, -0.65, 'out'), (22, 0.22, 'in'), (32, 0.15), (58, 0)),
        ('robe1', 'sx'): K((0, 1), (13, 1.02), (22, 0.98, 'in'), (32, 0.985), (58, 1)),
        **robe([1, 1.5, 2.2], [(0, 0), (13, -0.01), (23, 0.03, 'out'), (34, -0.015), (58, 0)]),
        **beard([0.12, 0.18, 0.24], [(0, 0), (13, 0.6), (23, -1, 'out'), (36, 0.3), (58, 0)]),
        **shards(keys_y=[(0, 0), (22, 0, 'out'), (28, -16, 'in'), (40, 4, 'out'), (48, -2), (58, 0)], mult=(1, 1.2, 0.8)),
        **em([(0, R), (13, 0.5), (22, 1, 'out'), (32, 0.85), (58, R)]),
    })

    # Slash: a short cocked hook, fast
    A['mv_slash'] = dict(frames=44, tracks={
        ('body', 'x'): K((0, 0), (11, lean(-5), 'in'), (19, lean(11), 'out'), (28, lean(4)), (44, 0)),
        ('spine', 'r'): K((0, 0), (11, lean(-0.09), 'in'), (19, lean(0.11), 'out'), (28, lean(0.05)), (44, 0)),
        ('neck', 'r'): K((0, 0), (11, 0.04, 'in'), (19, lean(0.07), 'out'), (44, 0)),
        ('upperarm_l', 'r'): K((0, 0), (11, -0.36, 'in'), (19, 0.42, 'out'), (27, 0.36), (44, 0)),
        ('upperarm_r', 'r'): K((0, 0), (19, -0.18, 'out'), (44, 0)),
        **beard([0.1, 0.16, 0.22], [(0, 0), (11, 0.3), (20, -1, 'out'), (30, 0.3), (44, 0)]),
        **robe([1, 1.5, 2], [(0, 0), (20, -0.025), (32, 0.01), (44, 0)]),
        **shards(keys_x=[(0, 0), (20, lean(8), 'out'), (44, 0)], mult=(1.2, 0.6, 0.9)),
        ('img:ember_arm_l', 'op'): K((0, R), (19, 1, 'out'), (30, 0.7), (44, R)),
    })

    # Focus: he draws the fire in (the cracks dim, the shards pull close), then it bursts out of him, eyes blazing
    A['mv_focus'] = dict(frames=60, tracks={
        ('body', 'y'): K((0, 0), (18, 5, 'in'), (24, -10, 'out'), (40, -4), (60, 0)),
        ('spine', 'sx'): K((0, 1), (18, 0.96, 'in'), (24, 1.08, 'out'), (40, 1.04), (60, 1)),
        ('spine', 'sy'): K((0, 1), (18, 0.98, 'in'), (24, 1.05, 'out'), (40, 1.02), (60, 1)),
        ('neck', 'r'): K((0, 0), (18, lean(0.08), 'in'), (24, 0.14, 'out'), (40, 0.08), (60, 0)),
        ('upperarm_l', 'r'): K((0, 0), (18, -0.25, 'in'), (24, 0.26, 'out'), (40, 0.2), (60, 0)),
        ('upperarm_r', 'r'): K((0, 0), (18, 0.22, 'in'), (24, -0.3, 'out'), (40, -0.24), (60, 0)),
        **beard([0.12, 0.18, 0.26], [(0, 0), (18, 0.3), (25, -1, 'out'), (38, -0.5), (60, 0)]),
        **robe([1, 1.7, 2.6], [(0, 0), (18, 0.01), (25, -0.03, 'out'), (34, 0.03), (46, -0.01), (60, 0)]),
        **shards(keys_s=[(0, 1), (18, 0.86, 'in'), (25, 1.14, 'out'), (42, 1.03), (60, 1)],
                 keys_op=[(0, 1), (18, 0.7, 'in'), (25, 1, 'out'), (60, 1)]),
        **em([(0, R), (18, 0.08, 'in'), (24, 1, 'out'), (42, 0.9), (60, R)]),
    })

    A['attack'] = dict(frames=44, tracks=dict(A['mv_slash']['tracks']))
    A['heavyAttack'] = dict(frames=72, tracks=dict(A['mv_cleave']['tracks']))
    A['cast'] = dict(frames=60, tracks=dict(A['mv_focus']['tracks']))
    A['hit'] = dict(frames=22, tracks={
        ('body', 'x'): K((0, 0, 'out'), (4, lean(-16)), (11, lean(-5)), (22, 0)),
        ('spine', 'r'): K((0, 0, 'out'), (4, lean(-0.1)), (22, 0)),
        ('neck', 'r'): K((0, 0, 'out'), (3, 0.14), (12, -0.02), (22, 0)),
        ('upperarm_l', 'r'): K((0, 0, 'out'), (5, -0.12), (22, 0)),
        ('upperarm_r', 'r'): K((0, 0, 'out'), (5, 0.1), (22, 0)),
        **beard([0.08, 0.12, 0.16], [(0, 0), (5, 1, 'out'), (13, -0.4), (22, 0)]),
        **robe([1, 1.6, 2.2], [(0, 0), (5, 0.02), (13, -0.01), (22, 0)]),
        **shards(keys_x=[(0, 0, 'out'), (5, lean(-9)), (22, 0)], mult=(1.3, 0.8, 1)),
        **em([(0, R, 'out'), (3, 0.9), (8, 0.12), (22, R)]),
    })
    A['crit'] = dict(frames=32, tracks={
        ('body', 'x'): K((0, 0, 'out'), (5, lean(-24)), (15, lean(-7)), (32, 0)),
        ('body', 'y'): K((0, 0, 'out'), (5, 6), (32, 0)),
        ('hips', 'y'): K((0, 0, 'out'), (5, 9), (18, 2), (32, 0)),
        ('spine', 'r'): K((0, 0, 'out'), (5, lean(-0.18)), (17, lean(-0.03)), (32, 0)),
        ('spine', 'sx'): K((0, 1, 'out'), (4, 0.95), (13, 1.01), (32, 1)),
        ('neck', 'r'): K((0, 0, 'out'), (4, 0.24), (15, -0.03), (32, 0)),
        ('upperarm_l', 'r'): K((0, 0, 'out'), (6, -0.24), (17, 0.05), (32, 0)),
        ('upperarm_r', 'r'): K((0, 0, 'out'), (6, 0.2), (32, 0)),
        **beard([0.12, 0.18, 0.24], [(0, 0), (6, 1, 'out'), (16, -0.4), (32, 0)]),
        **robe([1, 1.7, 2.4], [(0, 0), (6, 0.035), (16, -0.015), (32, 0)]),
        **shards(keys_x=[(0, 0, 'out'), (6, lean(-16)), (32, 0)], mult=(1.3, 0.8, 1)),
        **em([(0, R, 'out'), (3, 1), (9, 0.05), (20, 0.5), (32, R)]),
    })
    A['guard'] = dict(frames=24, tracks={
        ('hips', 'y'): K((0, 0, 'out'), (5, 7), (15, 7), (24, 0)),
        ('spine', 'sx'): K((0, 1, 'out'), (5, 0.96), (15, 0.96), (24, 1)),
        ('spine', 'r'): K((0, 0, 'out'), (5, lean(-0.04)), (15, lean(-0.04)), (24, 0)),
        ('upperarm_l', 'r'): K((0, 0, 'out'), (5, -0.38), (15, -0.38), (24, 0)),
        ('upperarm_r', 'r'): K((0, 0, 'out'), (5, 0.4), (15, 0.4), (24, 0)),
        **em([(0, R, 'out'), (5, 0.7), (15, 0.7), (24, R)]),
    })

    # formChange: the transformation (the phase change cinematic plays it on its own canvas)
    VE = {}
    for k, v in enumerate(VEILS):
        VE[('img:' + v, 'op')] = K((0, 0, 'hold'), (70, 0), (80, 1, 'hold'), (88 + 6 * k, 1), (100 + 6 * k, 0, 'hold'), (200, 0))
    A['formChange'] = dict(frames=200, tracks={
        # the tremble: it grows while he darkens, holds through the reveal, then one hard jolt at the burst
        ('body', 'x'): shake(8, 70, 0.4, 3.2) + [(73, 3, 'lin'), (76, -3, 'lin'), (79, 3, 'lin'), (82, -2.5, 'lin'), (85, 2.5, 'lin'),
                       (88, -2, 'lin'), (94, 2, 'lin'), (100, -1.6, 'lin'), (106, 1.6, 'lin'), (112, -1.2, 'lin'), (120, 1, 'lin'),
                       (128, 0, 'io'), (139, 0, 'lin'), (141, 6, 'lin'), (143, -5, 'lin'), (146, 3, 'lin'), (150, -1, 'io'), (160, 0, 'io'), (200, 0, 'io')],
        ('img:sage', 'op'): K((0, 1, 'hold'), (66, 1), (80, 0, 'hold'), (200, 0)),
        ('img:sage', 'sy'): K((0, 1), (70, 1.03, 'in'), (80, 1.03, 'hold'), (200, 1)),
        ('img:sage_dark', 'op'): K((0, 0, 'hold'), (18, 0, 'in'), (66, 0.92), (72, 1), (84, 0, 'hold'), (200, 0)),
        ('img:sage_dark', 'sy'): K((0, 1), (70, 1.03, 'in'), (84, 1.03, 'hold'), (200, 1)),
        **VE,
        ('hips', 'op'): K((0, 0, 'hold'), (78, 0), (80, 1, 'hold'), (200, 1)),
        ('img:feet', 'op'): K((0, 0, 'hold'), (78, 0), (80, 1, 'hold'), (200, 1)),
        **{('img:' + s, 'op'): K((0, 0, 'hold'), (138, 0), (141, 1, 'hold'), (200, 1)) for s in SHARDS},
        **{('img:' + s, k): K((0, 0.4, 'hold'), (138, 0.4, 'out'), (150, 1.12), (172, 1), (200, 1)) for s in SHARDS for k in ('sx', 'sy')},
        **em([(0, 0, 'hold'), (84, 0), (112, 1), (152, 1), (186, R), (200, R)]),
        # the roar: a crouch, then he throws himself open
        ('hips', 'y'): K((0, 0, 'hold'), (126, 0, 'in'), (138, 9, 'out'), (146, -10), (170, -2), (200, 0)),
        ('spine', 'sx'): K((0, 1, 'hold'), (126, 1, 'in'), (138, 0.95, 'out'), (146, 1.08), (172, 1.02), (200, 1)),
        ('spine', 'sy'): K((0, 1, 'hold'), (126, 1, 'in'), (138, 0.97, 'out'), (146, 1.06), (172, 1.01), (200, 1)),
        ('neck', 'r'): K((0, 0, 'hold'), (126, 0, 'in'), (138, lean(0.1), 'out'), (146, 0.2), (176, 0.06), (200, 0)),
        ('upperarm_l', 'r'): K((0, 0, 'hold'), (126, 0, 'in'), (138, -0.25, 'out'), (146, 0.24), (176, 0.06), (200, 0)),
        ('upperarm_r', 'r'): K((0, 0, 'hold'), (126, 0, 'in'), (138, 0.22, 'out'), (146, -0.3), (176, -0.08), (200, 0)),
        **beard([0.16, 0.24, 0.32], [(0, 0, 'hold'), (126, 0), (138, 0.4, 'out'), (146, -1), (162, 0.3), (180, -0.2), (200, 0)]),
        **robe([1, 1.8, 2.8], [(0, 0, 'hold'), (126, 0), (138, 0.01, 'out'), (146, -0.04), (160, 0.03), (176, -0.012), (200, 0)]),
    })

    # death: a last surge of fire, he sinks, and comes apart into his shards
    A['death'] = dict(frames=110, loop=False, tracks={
        ('body', 'x'): K((0, 0, 'out'), (8, lean(-14)), (30, lean(-4)), (110, lean(-4))),
        ('hips', 'y'): K((0, 0, 'out'), (10, -5, 'in'), (46, 40, 'out'), (110, 48)),
        ('spine', 'r'): K((0, 0, 'out'), (10, -0.1, 'in'), (46, 0.14, 'out'), (110, 0.16)),
        ('neck', 'r'): K((0, 0, 'out'), (10, -0.16, 'in'), (46, 0.28, 'out'), (110, 0.3)),
        ('upperarm_l', 'r'): K((0, 0, 'out'), (10, 0.22, 'in'), (46, -0.16, 'out'), (110, -0.2)),
        ('upperarm_r', 'r'): K((0, 0, 'out'), (10, -0.22, 'in'), (46, 0.16, 'out'), (110, 0.2)),
        ('robe1', 'sx'): K((0, 1, 'out'), (10, 1.01, 'in'), (46, 0.88, 'out'), (110, 0.87)),
        **beard([0.1, 0.14, 0.2], [(0, 0), (10, -1, 'out'), (46, 1), (110, 1.1)]),
        **em([(0, R, 'out'), (6, 1), (42, 1), (64, 0.2), (110, 0)]),
        **shards(keys_s=[(0, 1), (48, 1, 'in'), (82, 1.7, 'out'), (110, 1.9)], keys_op=[(0, 1), (52, 1, 'in'), (88, 0, 'hold'), (110, 0)]),
        ('hips', 'op'): K((0, 1, 'hold'), (52, 1, 'in'), (100, 0, 'hold'), (110, 0)),
        ('img:feet', 'op'): K((0, 1, 'hold'), (52, 1, 'in'), (100, 0, 'hold'), (110, 0)),
    })
    return A


def at(track, f):
    """a track's value at frame f (the eases read as one smooth step: near enough for the parts that follow it)"""
    if f <= track[0][0]: return track[0][1]
    for (f0, v0, e0), (f1, v1, _) in zip(track, track[1:]):
        if f <= f1:
            if e0 == 'hold': return v0 if f < f1 else v1
            t = (f - f0) / max(1, f1 - f0)
            return v0 + (v1 - v0) * (t if e0 == 'lin' else t * t * (3 - 2 * t))
    return track[-1][1]


def reach(A, gains):
    """the moves were drawn for arms that hung down; these are held out already, so each joint gets its own gain (up, down)"""
    for an in A.values():
        for (bone, prop), tr in list(an['tracks'].items()):
            if prop == 'r' and bone in gains:
                up, down = gains[bone]
                an['tracks'][(bone, prop)] = [(f, v * (up if v > 0 else down), e) for f, v, e in tr]


def cloth(A):
    """the hanging part of each sleeve: it stays near the vertical while the arm turns, a little late, and swings past"""
    for name, an in A.items():
        end, T = an['frames'], an['tracks']
        for s in 'lr':
            arm = T.get(('upperarm_' + s, 'r'))
            if not arm: continue
            for k, (gain, late) in enumerate(((-0.62, 2), (-0.3, 5))):
                keys = [(0, 0.0, 'io')]
                for f, v, e in arm[1:-1]:
                    g = min(f + late, end - 1)
                    if g > keys[-1][0]: keys.append((g, round(v * gain, 4), 'io'))
                keys.append((end, round(arm[-1][1] * gain, 4), 'io'))
                T[('drape_%s%d' % (s, k + 1), 'r')] = keys


# how hard the fire over his arms burns in each move: (frame, height, strength), 1 = as at rest
BURN = {
    'mv_cleave': [(0, 1, 1), (24, 0.8, 0.8), (31, 1.21, 1.2), (44, 1.13, 1.1), (72, 1, 1)],
    'heavyAttack': [(0, 1, 1), (24, 0.8, 0.8), (31, 1.21, 1.2), (44, 1.13, 1.1), (72, 1, 1)],
    'mv_sunder': [(0, 1, 1), (13, 1.1, 1.1), (22, 0.7, 1), (29, 1.27, 1.3), (42, 1.1, 1.1), (58, 1, 1)],
    'mv_slash': [(0, 1, 1), (11, 0.85, 0.9), (19, 1.17, 1.2), (30, 1.06, 1), (44, 1, 1)],
    'attack': [(0, 1, 1), (11, 0.85, 0.9), (19, 1.17, 1.2), (30, 1.06, 1), (44, 1, 1)],
    'mv_focus': [(0, 1, 1), (18, 0.4, 0.35), (25, 1.29, 1.35), (42, 1.15, 1.2), (60, 1, 1)],
    'cast': [(0, 1, 1), (18, 0.4, 0.35), (25, 1.29, 1.35), (42, 1.15, 1.2), (60, 1, 1)],
    'hit': [(0, 1, 1), (4, 0.7, 0.6), (12, 1.06, 1), (22, 1, 1)],
    'crit': [(0, 1, 1), (5, 0.5, 0.35), (18, 1.1, 1.1), (32, 1, 1)],
    'guard': [(0, 1, 1), (5, 1.13, 1.2), (15, 1.13, 1.2), (24, 1, 1)],
    'formChange': [(0, 0.2, 0), (136, 0.2, 0), (146, 1.31, 1.4), (170, 1.06, 1.1), (200, 1, 1)],
    'death': [(0, 1, 1), (8, 1.17, 1.2), (44, 0.9, 0.8), (70, 0.25, 0), (110, 0.2, 0)],
}
FLICKER = {'fire_l': (0, 0.92, 0.08), 'fire_r': (3, 0.92, 0.08), 'fire_l2': (6, 0.62, 0.36), 'fire_r2': (9, 0.62, 0.36)}   # start, strength at rest, how much it wavers


def flames(A):
    """each tongue licks (it stretches, sways, its tip lags) and always burns upward, whatever the arm does"""
    wave = lambda n, seed: math.sin(n * 2.4 + seed) * 0.6 + math.sin(n * 4.1 + seed * 1.7) * 0.4
    for name, an in A.items():
        end, T = an['frames'], an['tracks']
        burn = BURN.get(name, [(0, 1, 1), (end, 1, 1)])
        hgt = [(f, h, 'io') for f, h, _ in burn]; stg = [(f, o, 'io') for f, _, o in burn]
        for n, (off, op0, dop) in FLICKER.items():
            arm = T.get(('upperarm_' + n[5], 'r'), [(0, 0.0, 'io')]); fore = T.get(('forearm_' + n[5], 'r'), [(0, 0.0, 'io')])
            step = 9 if '2' not in n else 7
            fs = sorted({0, end, *range(off + step, end - 3, step), *[f for f, *_ in burn if f < end], *[f for f, *_ in arm if 0 < f < end]})
            fs = [f for i, f in enumerate(fs) if i == 0 or f == end or (f - fs[i - 1] >= 2 and end - f >= 2)]
            sx1, r1, sx2, r2, op = [], [], [], [], []
            for i, f in enumerate(fs):
                still = f in (0, end)
                w = 0 if still else wave(i, off); w2 = 0 if still else wave(i + 0.7, off + 2)
                a = at(arm, f); late = at(arm, max(0, f - 4)) if not still else a
                h = at(hgt, f)
                sx1.append((f, round(h * (1 + 0.13 * w), 4), 'io')); r1.append((f, round(-a + 0.09 * w2 - (a - late) * 0.5, 4), 'io'))
                sx2.append((f, round(1 + 0.16 * w2, 4), 'io')); r2.append((f, round(0.16 * w - (a - late) * 0.9, 4), 'io'))
                op.append((f, round(min(1.0, max(0.0, at(stg, f) * (op0 + dop * w))), 4), 'io'))
            T[(n + '_1', 'sx')] = sx1; T[(n + '_1', 'r')] = r1; T[(n + '_2', 'sx')] = sx2; T[(n + '_2', 'r')] = r2; T[('img:' + n, 'op')] = op


def anims(cid):
    if cid == 'first_awakened':
        A = sage_anims()
        reach(A, {'upperarm_l': (0.66, 1.0), 'forearm_l': (0.5, 0.8), 'upperarm_r': (0.9, 0.95), 'forearm_r': (0.7, 0.6)})
    else:
        A = unbound_anims()
        reach(A, {'upperarm_l': (1.5, 1.05), 'upperarm_r': (1.0, 1.2)})
        for an in A.values():   # the forearm whips a little after the upper arm
            for s in 'lr':
                tr = an['tracks'].get(('upperarm_' + s, 'r'))
                if tr:
                    end = an['frames']; keys = [tr[0]]
                    for f, v, e in tr[1:-1]:
                        if min(f + 2, end - 1) > keys[-1][0]: keys.append((min(f + 2, end - 1), round(v * 0.4, 4), e))
                    an['tracks'][('forearm_' + s, 'r')] = [(f, v if i else 0, e) for i, (f, v, e) in enumerate(keys)] + [(end, round(tr[-1][1] * 0.4, 4), 'io')]
        flames(A)
    cloth(A)
    return A
