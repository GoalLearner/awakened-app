"""W1529 — floor 104, the Alchemist, for build_rig.py: six rigs, cut by split_alch.py.

  boss_104         Act I, the Alchemist        breathing, the vial hand swaying, the drips stretching, the coat and the
                                               tendrils moving; his veins and the vial's liquid pulse with heat
  boss_104_hitter  Act I, the Hitter           heavy breathing, the cracks pulsing; a punch, a two-fisted slam
  boss_104_shield  Act I, the Shield           the same; `cover`: he takes a blow meant for the Alchemist
  boss_104_2       Act II, the Venom Form      the tail sways link by link, the claw drips, the venom glows
  boss_104_3       Act II, the Many-Armed Form six arms, each on its own slow rhythm, out of step
  boss_104_4       Act III, the Last Vial Form the core in his chest beats like a heart (lub-dub) and the cracks
                                               light with each beat, a little later the further out they are

The battle contract (RIVE_ASSET_GUIDE.md): state machine "Battle", triggers attack heavyAttack hit crit guard cast
formChange death, number form; plus the bosses' brace and taunt (lib/fighterRive.js fires them when the hunter winds up
a heavy blow, and after a crit on the hunter or a parry), the number hp (0-100, the foe's bar, fed by app.js), and the
Shield's own trigger cover. No intro: the Alchemist's lines open the fight.

The glow is its own state machine layer ("Glow"), so it keeps pulsing under every move. It only fades the painting's
own glow (gl_<part>, split_alch.py) in and out over the part; nothing is drawn around him. The Last Vial Form's glow
layer reads hp: a slow heartbeat, faster under a third of his health, and still at 0 (his death: the dk_ layers burn
the cracks out, keyed by the body's death animation).

Weight: slow loops (4-5 s), small angles, no shaking at rest. The four Alchemist paintings are cut flat at the bottom,
so their figure never rises off its feet (pose y only sinks; leans pivot at the hips; split_alch.py carries the cut
edge below the canvas).

Directions (move_lib.py): the hunter is on the left. A bone pointing up: -r leans its top toward the hunter. A bone
pointing down: +r swings its end toward the hunter. pose x < 0 moves him toward the hunter, pose y > 0 sinks him.
"""
import math

from move_lib import K, P, shake

PAD = (0.08, 0.06, 0.08)   # left, top, right (fractions of the picture): room for a lunge, a recoil, a raised arm


def _mesh(poly, bones, cols, step=24, blend=50, margin=6):
    return dict(poly=poly, bones=bones, cols=cols, step=step, blend=blend, margin=margin)


def _posed(feet, inner):
    return [('node', 'pose', [('node', 'pose_in', inner, (-feet[0], -feet[1]))], feet)]


def _g(*layers):
    """a part and its glow above it (first drawn on top)"""
    out = []
    for l in layers:
        out += [('img', 'gl_' + l), ('img', l)]
    return out


def _glow_layer(states, entry, trans):
    return [dict(name='Glow', states=states, entry=entry, trans=trans)]


GLOW1 = _glow_layer({'g': 'glow'}, [('g', [])], [])
# the Last Vial Form: his heartbeat follows his health
GLOW4 = _glow_layer(
    {'beat': 'beat', 'fast': 'beat_fast', 'still': 'beat_still'},
    [('still', [('hp', 'lessThanOrEqual', 0)]), ('fast', [('hp', 'lessThanOrEqual', 34)]), ('beat', [])],
    [('beat', 'fast', [('hp', 'lessThanOrEqual', 34), ('hp', 'greaterThan', 0)], 300, False),
     ('beat', 'still', [('hp', 'lessThanOrEqual', 0)], 250, False),
     ('fast', 'beat', [('hp', 'greaterThan', 34)], 300, False),
     ('fast', 'still', [('hp', 'lessThanOrEqual', 0)], 250, False),
     ('still', 'beat', [('hp', 'greaterThan', 34)], 300, False),
     ('still', 'fast', [('hp', 'greaterThan', 0), ('hp', 'lessThanOrEqual', 34)], 300, False)])

BOSS = dict(facing=-1, crop=True, pad=PAD, inputs={'hp': 100}, extra_triggers=['brace', 'taunt'], quant={'gl_': 64, 'dk_': 64})

# the Alchemist (Act I) and the Venom Form share a skeleton: the paintings are one man, posed the same
_ALCH_BODY = [(430, 900), (430, 560), (440, 300)]

RIGS = {
  'boss_104': dict(BOSS,
    bones={
      'legs':    (None, 'root', (430, 900), (430, 560)),
      'spine':   ('legs', 'bone', (430, 560), (440, 300)),
      'neck':    ('spine', 'root', (432, 236), (428, 30)),
      'upper_n': ('spine', 'root', (205, 240), (120, 560)),
      'upper_f': ('spine', 'root', (655, 360), (735, 470)),
      'fore_f':  ('upper_f', 'bone', (735, 470), (780, 640)),
      'drip':    ('fore_f', 'root', (760, 690), (760, 860)),
      'tend':    ('spine', 'root', (640, 205), (760, 60)),
      'coat1':   ('legs', 'root', (262, 606), (268, 760)),
      'coat2':   ('coat1', 'bone', (268, 760), (275, 960)),
    },
    tree=_posed((430, 900), [('bone', 'legs', [
      ('bone', 'spine', [
        ('bone', 'upper_f', [('bone', 'fore_f', [('bone', 'drip', _g('drips'))])]),
        *_g('arm_f'),
        ('bone', 'neck', _g('head')),
        ('bone', 'upper_n', [('img', 'arm_n')]),
        ('img', 'coat'),
        ('bone', 'tend', _g('tendrils')),
        *_g('body'),
      ]),
      ('bone', 'coat1', [('bone', 'coat2', [])]),
    ])]),
    meshes={
      'body': _mesh(_ALCH_BODY, ['legs', 'spine'], 9, 30, 70), 'gl_body': _mesh(_ALCH_BODY, ['legs', 'spine'], 9, 30, 70),
      'arm_f': _mesh([(655, 360), (735, 470), (780, 640)], ['upper_f', 'fore_f'], 4, 22, 44),
      'gl_arm_f': _mesh([(655, 360), (735, 470), (780, 640)], ['upper_f', 'fore_f'], 4, 22, 44),
      'coat': _mesh([(262, 606), (268, 760), (275, 960)], ['coat1', 'coat2'], 4, 26, 60),
    },
    op={'gl_body': 0.0, 'gl_arm_f': 0.0, 'gl_drips': 0.0, 'gl_tendrils': 0.0, 'gl_head': 0.0},
    sm_layers=GLOW1,
  ),
  'boss_104_2': dict(BOSS,
    bones={
      'legs':    (None, 'root', (430, 900), (430, 560)),
      'spine':   ('legs', 'bone', (430, 560), (440, 300)),
      'neck':    ('spine', 'root', (432, 250), (428, 30)),
      'upper_n': ('spine', 'root', (205, 240), (120, 560)),
      'upper_f': ('spine', 'root', (640, 360), (720, 470)),
      'fore_f':  ('upper_f', 'bone', (720, 470), (770, 640)),
      'drip':    ('fore_f', 'root', (770, 690), (770, 860)),
      'tend':    ('spine', 'root', (630, 205), (750, 60)),
      'tail1':   ('legs', 'root', (240, 745), (150, 665)),
      'tail2':   ('tail1', 'bone', (150, 665), (72, 540)),
      'tail3':   ('tail2', 'bone', (72, 540), (55, 400)),
      'tail4':   ('tail3', 'bone', (55, 400), (85, 250)),
      'tail5':   ('tail4', 'bone', (85, 250), (160, 140)),
      'tail6':   ('tail5', 'bone', (160, 140), (232, 70)),
    },
    tree=_posed((430, 900), [('bone', 'legs', [
      ('bone', 'spine', [
        ('bone', 'upper_f', [('bone', 'fore_f', [('bone', 'drip', _g('drips'))])]),
        *_g('arm_f'),
        ('bone', 'neck', _g('head')),
        ('bone', 'upper_n', [('img', 'arm_n')]),
        *_g('tail'),
        ('bone', 'tend', _g('tendrils')),
        *_g('body'),
      ]),
      ('bone', 'tail1', [('bone', 'tail2', [('bone', 'tail3', [('bone', 'tail4', [('bone', 'tail5', [('bone', 'tail6', [])])])])])]),
    ])]),
    meshes={
      'body': _mesh(_ALCH_BODY, ['legs', 'spine'], 9, 30, 70), 'gl_body': _mesh(_ALCH_BODY, ['legs', 'spine'], 9, 30, 70),
      'arm_f': _mesh([(640, 360), (720, 470), (770, 640)], ['upper_f', 'fore_f'], 4, 22, 44),
      'gl_arm_f': _mesh([(640, 360), (720, 470), (770, 640)], ['upper_f', 'fore_f'], 4, 22, 44),
      'tail': _mesh([(240, 745), (150, 665), (72, 540), (55, 400), (85, 250), (160, 140), (232, 70)], ['tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'tail6'], 3, 20, 36, 8),
      'gl_tail': _mesh([(240, 745), (150, 665), (72, 540), (55, 400), (85, 250), (160, 140), (232, 70)], ['tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'tail6'], 3, 20, 36, 8),
    },
    op={'gl_body': 0.0, 'gl_arm_f': 0.0, 'gl_drips': 0.0, 'gl_tendrils': 0.0, 'gl_head': 0.0, 'gl_tail': 0.0},
    sm_layers=GLOW1,
  ),
  'boss_104_3': dict(BOSS,
    bones={
      'legs':  (None, 'root', (450, 900), (450, 580)),
      'spine': ('legs', 'bone', (450, 580), (450, 320)),
      'neck':  ('spine', 'root', (430, 236), (430, 30)),
      'l1':    ('spine', 'root', (322, 160), (90, 110)),
      'r1':    ('spine', 'root', (598, 200), (830, 150)),
      'l2':    ('spine', 'root', (322, 268), (60, 420)),
      'r2':    ('spine', 'root', (652, 320), (860, 470)),
      'l4':    ('spine', 'root', (312, 400), (150, 700)),
      'r4':    ('spine', 'root', (652, 422), (780, 720)),
    },
    tree=_posed((450, 900), [('bone', 'legs', [('bone', 'spine', [
      ('bone', 'neck', _g('head')),
      ('bone', 'l1', _g('l1')), ('bone', 'r1', _g('r1')),
      ('bone', 'l2', _g('l2')), ('bone', 'r2', _g('r2')),
      ('bone', 'l4', _g('l4')), ('bone', 'r4', _g('r4')),
      *_g('body'),
    ])])]),
    meshes={'body': _mesh([(450, 900), (450, 580), (450, 320)], ['legs', 'spine'], 9, 30, 70),
            'gl_body': _mesh([(450, 900), (450, 580), (450, 320)], ['legs', 'spine'], 9, 30, 70)},
    op={'gl_' + p: 0.0 for p in ('body', 'head', 'l1', 'r1', 'l2', 'r2', 'l4', 'r4')},
    sm_layers=GLOW1,
  ),
  'boss_104_4': dict(BOSS,
    bones={
      'legs':  (None, 'root', (365, 900), (365, 600)),
      'spine': ('legs', 'bone', (365, 600), (365, 330)),
      'neck':  ('spine', 'root', (366, 244), (366, 20)),
      'lo':    ('spine', 'root', (112, 440), (60, 840)),
      'li':    ('spine', 'root', (190, 476), (160, 800)),
      'ri':    ('spine', 'root', (548, 452), (575, 800)),
      'ro':    ('spine', 'root', (640, 420), (680, 840)),
    },
    tree=_posed((365, 900), [('bone', 'legs', [('bone', 'spine', [
      ('bone', 'neck', [('img', 'dk_head'), ('img', 'gl_head'), ('img', 'head')]),
      ('bone', 'lo', [('img', 'dk_lo'), ('img', 'gl_lo'), ('img', 'lo')]),
      ('bone', 'li', [('img', 'dk_li'), ('img', 'gl_li'), ('img', 'li')]),
      ('bone', 'ri', [('img', 'dk_ri'), ('img', 'gl_ri'), ('img', 'ri')]),
      ('bone', 'ro', [('img', 'dk_ro'), ('img', 'gl_ro'), ('img', 'ro')]),
      ('img', 'dk_body'), ('img', 'gl_core'), ('img', 'gl_body'), ('img', 'core'),
      ('img', 'body'),
    ])])]),
    meshes={k: _mesh([(365, 900), (365, 600), (365, 330)], ['legs', 'spine'], 9, 30, 70) for k in ('body', 'gl_body', 'dk_body')},
    op={**{'gl_' + p: 0.0 for p in ('body', 'head', 'lo', 'li', 'ri', 'ro', 'core')}, **{'dk_' + p: 0.0 for p in ('body', 'head', 'lo', 'li', 'ri', 'ro')}},
    sm_layers=GLOW4,
  ),
  'boss_104_hitter': dict(BOSS,
    bones={
      'legs':  (None, 'root', (430, 880), (430, 560)),
      'spine': ('legs', 'bone', (430, 560), (420, 300)),
      'neck':  ('spine', 'root', (370, 276), (370, 90)),
      'arm_n': ('spine', 'root', (192, 196), (110, 700)),
      'arm_f': ('spine', 'root', (652, 236), (720, 720)),
    },
    tree=_posed((430, 880), [('bone', 'legs', [('bone', 'spine', [
      ('bone', 'neck', _g('head')),
      ('bone', 'arm_n', _g('arm_n')),
      ('bone', 'arm_f', _g('arm_f')),
      *_g('body'),
    ])])]),
    meshes={'body': _mesh([(430, 880), (430, 560), (420, 300)], ['legs', 'spine'], 9, 30, 80),
            'gl_body': _mesh([(430, 880), (430, 560), (420, 300)], ['legs', 'spine'], 9, 30, 80)},
    op={'gl_' + p: 0.0 for p in ('body', 'head', 'arm_n', 'arm_f')},
    sm_layers=GLOW1,
  ),
  'boss_104_shield': dict(BOSS,
    bones={
      'legs':  (None, 'root', (397, 890), (397, 540)),
      'spine': ('legs', 'bone', (397, 540), (397, 300)),
      'neck':  ('spine', 'root', (372, 226), (372, 20)),
      'arm_n': ('spine', 'root', (120, 360), (70, 820)),
      'arm_f': ('spine', 'root', (640, 330), (720, 820)),
    },
    tree=_posed((397, 890), [('bone', 'legs', [('bone', 'spine', [
      ('bone', 'neck', _g('head')),
      ('bone', 'arm_n', _g('arm_n')),
      ('bone', 'arm_f', _g('arm_f')),
      *_g('body'),
    ])])]),
    meshes={'body': _mesh([(397, 890), (397, 540), (397, 300)], ['legs', 'spine'], 9, 30, 80),
            'gl_body': _mesh([(397, 890), (397, 540), (397, 300)], ['legs', 'spine'], 9, 30, 80)},
    op={'gl_' + p: 0.0 for p in ('body', 'head', 'arm_n', 'arm_f')},
    sm_layers=GLOW1,
  ),
}
RIGS['boss_104_shield']['extra_triggers'] = ['brace', 'taunt', 'cover']


# ---------------------------------------------------------------------------------------------------------------
def wave(frames, cycles, amp, phase=0.0, base=0.0, every=6):
    """a sine track, sampled (linear between samples, which reads as smooth at these sizes), looping cleanly"""
    out = []
    f = 0
    while f < frames:
        out.append((f, base + amp * math.sin(2 * math.pi * (cycles * f / frames + phase)), 'lin'))
        f += every
    out.append((frames, base + amp * math.sin(2 * math.pi * (cycles + phase)), 'lin'))
    return out


def breath(frames, n, sx, sy, phase=0.0):
    """n slow breaths in a loop: the chest widens and lifts (spine scale)"""
    return {('spine', 'sx'): wave(frames, n, sx / 2, phase - 0.25, 1 + sx / 2, 10),
            ('spine', 'sy'): wave(frames, n, sy / 2, phase - 0.25, 1 + sy / 2, 10)}


def pulse_track(frames, keys):
    """an opacity track from (frame, value) pairs, eased"""
    return K(*[(f, v) for f, v in keys])


def heat(frames, peaks, lo=0.0):
    """a slow heat pulse: rises to each (frame, value) peak and falls back between them"""
    keys = [(0, lo)]
    for f, v in peaks:
        keys.append((f, v))
    keys.append((frames, lo))
    out = []
    for i, (f, v) in enumerate(keys):
        out.append((f, v, 'io'))
    return out


def gl(name, keys):
    return {('img:gl_' + name, 'op'): keys}


def tremble(t0, t1, base, amp=1.0, every=3):
    return [(t0 + every * k, base + (amp if k % 2 else -amp), 'lin') for k in range((t1 - t0) // every)]


def common_moves(A, arms_toward, heavy=1.0, flat=True, head=1.0):
    """hit, crit, guard, brace, taunt, formChange: the reactions every rig shares. arms_toward: {bone: k}, the
    sign and size by which each arm swings its end toward the hunter. flat: the painting is cut at the bottom (no
    rise)."""
    h = heavy
    up = 0 if flat else 1
    arm = lambda keys: {(b, 'r'): [(f, v * k, e) for f, v, e in K(*keys)] for b, k in arms_toward.items()}
    A['hit'] = dict(frames=30, tracks={
        (P, 'x'): K((0, 0, 'out'), (5, 16 * h), (14, 10 * h, 'io'), (30, 0)),
        ('spine', 'r'): K((0, 0, 'out'), (5, 0.06 * h), (16, 0.02), (30, 0)),
        ('neck', 'r'): K((0, 0, 'out'), (4, 0.1 * head), (14, -0.02), (30, 0)),
        **arm([(0, 0, 'out'), (6, -0.06), (18, 0.015), (30, 0)]),
    })
    A['crit'] = dict(frames=48, tracks={
        (P, 'x'): K((0, 0, 'out'), (6, 30 * h), (20, 22 * h, 'io'), (48, 0)),
        (P, 'y'): K((0, 0, 'out'), (6, 6), (20, 3), (48, 0)),
        (P, 'sy'): K((0, 1, 'out'), (6, 0.985), (22, 1), (48, 1)),
        ('spine', 'r'): K((0, 0, 'out'), (6, 0.12 * h), (20, 0.05), (34, -0.01), (48, 0)),
        ('neck', 'r'): K((0, 0, 'out'), (5, 0.18 * head), (18, -0.03), (32, 0.02), (48, 0)),
        **arm([(0, 0, 'out'), (7, -0.12), (22, 0.03), (48, 0)]),
    })
    A['guard'] = dict(frames=34, tracks={
        (P, 'y'): K((0, 0, 'out'), (7, 6), (24, 6), (34, 0)),
        (P, 'sy'): K((0, 1, 'out'), (7, 0.982), (24, 0.982), (34, 1)),
        ('spine', 'r'): K((0, 0, 'out'), (7, 0.035), (24, 0.03), (34, 0)),
        ('neck', 'r'): K((0, 0, 'out'), (7, 0.05 * head), (24, 0.045), (34, 0)),
        **arm([(0, 0, 'out'), (7, -0.1), (24, -0.09), (34, 0)]),
    })
    A['brace'] = dict(frames=44, tracks={
        (P, 'x'): K((0, 0), (9, 7 * h, 'out'), (32, 6 * h), (44, 0)),
        (P, 'y'): K((0, 0), (9, 5, 'out'), (32, 5), (44, 0)),
        ('spine', 'r'): K((0, 0), (9, 0.045, 'out'), (32, 0.04), (44, 0)),
        ('neck', 'r'): K((0, 0), (9, 0.05 * head, 'out'), (32, 0.045), (44, 0)),
        **arm([(0, 0), (9, -0.08, 'out'), (32, -0.07), (44, 0)]),
    })
    A['taunt'] = dict(frames=80, tracks={
        (P, 'x'): K((0, 0), (18, -8 * h, 'out'), (54, -6 * h), (80, 0)),
        (P, 'y'): K((0, 0), (30, 3 * up), (54, 2), (80, 0)) if up else K((0, 0), (80, 0)),
        ('spine', 'r'): K((0, 0), (18, -0.05, 'out'), (54, -0.045), (80, 0)),
        ('neck', 'r'): K((0, 0), (18, 0.06 * head, 'out'), (36, 0.08 * head), (56, 0.05 * head), (80, 0)),   # the chin lifts: contempt
        **arm([(0, 0), (20, 0.08, 'out'), (54, 0.07), (80, 0)]),
    })
    A['formChange'] = dict(frames=40, tracks={
        (P, 'x'): shake(0, 32, 0.6, 2.4, every=3),
        ('spine', 'sx'): K((0, 1), (20, 1.03), (40, 1)),
    })
    return A


# ---------------------------------------------------------------------------------------------------------------
def alchemist(venom=False):
    """Act I (boss_104) and the Venom Form (boss_104_2): the same man; the Venom Form adds the tail"""
    A = {}
    F = 300
    T = dict(breath(F, 2, 0.016, 0.01))
    T.update({
        (P, 'y'): wave(F, 2, 1.6, -0.25, 1.6, 10),                         # he settles a little on each breath out
        ('neck', 'r'): K((0, 0), (90, -0.014), (170, 0.004), (240, -0.008), (300, 0)),
        ('upper_n', 'r'): wave(F, 1, 0.006, 0.1, 0, 10),
        ('upper_f', 'r'): wave(F, 1, 0.022, 0.0, 0, 10),                   # the vial hand sways
        ('fore_f', 'r'): wave(F, 2, 0.02, 0.35, 0, 10),
        ('tend', 'r'): wave(F, 1, 0.022, 0.6, 0, 10),
    })
    if venom:
        for i, k in enumerate([0.012, 0.018, 0.026, 0.034, 0.042, 0.05]):   # the tail: one slow wave down its length
            T[('tail%d' % (i + 1), 'r')] = wave(F, 1, k, -0.06 * i, 0, 10)
    else:
        T[('coat1', 'r')] = wave(F, 1, 0.01, 0.2, 0, 10)
        T[('coat2', 'r')] = wave(F, 1, 0.016, 0.12, 0, 10)
    A['idle'] = dict(frames=F, loop=True, tracks=T)

    def tail(keys, k=1.0):
        if not venom:
            return {}
        out = {}
        for i, a in enumerate([0.3, 0.45, 0.6, 0.75, 0.9, 1.0]):
            out[('tail%d' % (i + 1), 'r')] = [(min(f + 2 * i, keys[-1][0]) if 0 < f < keys[-1][0] else f, v * a * k, e) for f, v, e in K(*keys)]
        return out

    # attack: the vial (Venom: the claw) drawn back and flung at the hunter. The blow lands at frame 24
    A['attack'] = dict(frames=52, tracks={
        (P, 'x'): K((0, 0), (16, 5, 'in'), (24, -14, 'out'), (34, -10), (52, 0)),
        ('spine', 'r'): K((0, 0), (16, 0.045, 'in'), (24, -0.06, 'out'), (36, -0.035), (52, 0)),
        ('neck', 'r'): K((0, 0), (16, 0.025, 'in'), (24, -0.04, 'out'), (52, 0)),
        ('upper_f', 'r'): K((0, 0), (16, -0.12, 'in'), (24, 0.12, 'out'), (36, 0.07), (52, 0)),
        ('fore_f', 'r'): K((0, 0), (16, -0.12, 'in'), (24, 0.12, 'out'), (52, 0)),
        ('upper_n', 'r'): K((0, 0), (24, -0.02, 'out'), (52, 0)),
        **tail([(0, 0), (16, -0.06), (26, 0.1, 'out'), (40, -0.03), (52, 0)]),
    })
    # heavy: he rears back, holds a breath, and throws everything into it; he lands his weight. The blow at frame 40
    A['heavyAttack'] = dict(frames=76, tracks={
        (P, 'x'): K((0, 0), (26, 9, 'out'), *tremble(28, 37, 9, 0.6), (37, 9, 'in'), (40, -18, 'out'), (54, -12), (76, 0)),
        (P, 'y'): K((0, 0), (37, 0, 'in'), (40, 7, 'out'), (54, 4), (76, 0)),
        (P, 'sy'): K((0, 1), (26, 1.012, 'out'), (37, 1.014, 'in'), (40, 0.975, 'out'), (56, 0.99), (76, 1)),
        ('spine', 'r'): K((0, 0), (26, 0.075, 'out'), (37, 0.08, 'in'), (40, -0.09, 'out'), (56, -0.05), (76, 0)),
        ('neck', 'r'): K((0, 0), (26, 0.04), (40, -0.06, 'out'), (76, 0)),
        ('upper_f', 'r'): K((0, 0), (26, -0.17, 'out'), (37, -0.18, 'in'), (40, 0.15, 'out'), (54, 0.09), (76, 0)),
        ('fore_f', 'r'): K((0, 0), (26, -0.16, 'out'), (37, -0.17, 'in'), (40, 0.15, 'out'), (76, 0)),
        ('upper_n', 'r'): K((0, 0), (26, 0.02), (40, -0.03, 'out'), (76, 0)),
        **tail([(0, 0), (26, -0.1, 'out'), (42, 0.16, 'out'), (58, -0.04), (76, 0)]),
    })
    # cast (a powder, a draught, a spit): the vial (claw) comes up before his face, the chin lifts, and it goes out
    A['cast'] = dict(frames=64, tracks={
        (P, 'x'): K((0, 0), (22, 3), (34, -8, 'out'), (64, 0)),
        (P, 'sy'): K((0, 1), (22, 1.012, 'out'), (40, 1.008), (64, 1)),
        ('spine', 'r'): K((0, 0), (22, 0.03, 'out'), (34, -0.04, 'out'), (64, 0)),
        ('neck', 'r'): K((0, 0), (22, 0.06, 'out'), (34, -0.05, 'out'), (64, 0)),
        ('upper_f', 'r'): K((0, 0), (22, 0.17, 'out'), (34, 0.14), (48, 0.04), (64, 0)),
        ('fore_f', 'r'): K((0, 0), (22, 0.24, 'out'), (34, 0.2), (48, 0.04), (64, 0)),
        **tail([(0, 0), (22, 0.06), (36, -0.05, 'out'), (64, 0)]),
    })
    common_moves(A, {'upper_f': 1.0, 'upper_n': 0.25}, heavy=1.0, flat=True)
    for nm, k in (('hit', 1.0), ('crit', 1.5), ('guard', -0.5), ('brace', -0.6), ('taunt', 0.4)):
        A[nm]['tracks'].update(tail([(0, 0), (6, 0.06), (18, -0.03), (A[nm]['frames'], 0)], k))
    # death (Act I: he goes down, not out): he sags onto his cane, folds forward, the vial hand drops. It holds
    A['death'] = dict(frames=96, loop=False, tracks={
        (P, 'x'): K((0, 0, 'out'), (8, 10), (46, 4), (96, 4)),
        (P, 'y'): K((0, 0), (10, 2, 'in'), (46, 34, 'out'), (58, 30), (96, 31)),
        (P, 'sy'): K((0, 1), (10, 1, 'in'), (46, 0.94, 'out'), (58, 0.948), (96, 0.946)),
        ('spine', 'r'): K((0, 0), (10, 0.04, 'in'), (46, -0.14, 'out'), (60, -0.12), (96, -0.125)),
        ('neck', 'r'): K((0, 0), (12, 0.06, 'in'), (46, -0.22, 'out'), (96, -0.2)),
        ('upper_f', 'r'): K((0, 0), (12, -0.05, 'in'), (46, 0.16, 'out'), (96, 0.14)),
        ('fore_f', 'r'): K((0, 0), (46, 0.1, 'out'), (96, 0.09)),
        ('upper_n', 'r'): K((0, 0), (46, 0.05, 'out'), (96, 0.045)),
        **tail([(0, 0), (20, -0.05), (50, 0.1, 'out'), (96, 0.08)]),
    })
    # the glow: his veins warm and cool on a slow cycle, the vial (claw) a little ahead of them, the eyes later
    G = 288
    t = {}
    t.update(gl('body', heat(G, [(70, 0.42), (150, 0.12), (214, 0.5)], 0.06)))
    t.update(gl('arm_f', heat(G, [(54, 0.5), (140, 0.15), (196, 0.55)], 0.08)))
    t.update(gl('drips', heat(G, [(40, 0.6), (120, 0.25), (180, 0.65)], 0.15)))
    t.update(gl('tendrils', heat(G, [(96, 0.45), (176, 0.1), (236, 0.4)], 0.05)))
    t.update(gl('head', heat(G, [(110, 0.4), (250, 0.45)], 0.05)))
    if venom:
        t.update(gl('tail', heat(G, [(84, 0.45), (164, 0.1), (226, 0.5)], 0.06)))
    t[('drip', 'sx')] = wave(G, 2, 0.035, -0.25, 1.035, 8)                 # the drips lengthen and draw back
    A['glow'] = dict(frames=G, loop=True, layer='Glow', tracks=t)
    return A


def many():
    A = {}
    F = 300
    T = dict(breath(F, 2, 0.016, 0.01))
    T.update({
        (P, 'y'): wave(F, 2, 1.5, -0.25, 1.5, 10),
        ('neck', 'r'): K((0, 0), (80, -0.016), (160, 0.006), (230, -0.01), (300, 0)),
        # each arm on its own slow rhythm: one or two swings a loop, each starting at its own point
        ('l1', 'r'): wave(F, 1, 0.034, 0.0, 0, 6),
        ('r1', 'r'): wave(F, 1, 0.03, 0.43, 0, 6),
        ('l2', 'r'): wave(F, 2, 0.026, 0.17, 0, 6),
        ('r2', 'r'): wave(F, 1, 0.032, 0.71, 0, 6),
        ('l4', 'r'): wave(F, 1, 0.022, 0.29, 0, 6),
        ('r4', 'r'): wave(F, 2, 0.02, 0.58, 0, 6),
    })
    A['idle'] = dict(frames=F, loop=True, tracks=T)
    # flurry: three claws rake down one after another (near middle, near low, far top). Blows at 18, 26, 34
    A['attack'] = dict(frames=62, tracks={
        (P, 'x'): K((0, 0), (12, 4, 'in'), (18, -8, 'out'), (26, -11, 'out'), (34, -13, 'out'), (46, -8), (62, 0)),
        ('spine', 'r'): K((0, 0), (12, 0.03, 'in'), (18, -0.03, 'out'), (34, -0.05, 'out'), (48, -0.02), (62, 0)),
        ('neck', 'r'): K((0, 0), (12, 0.02), (24, -0.04, 'out'), (62, 0)),
        ('l2', 'r'): K((0, 0), (12, 0.3, 'in'), (18, -0.1, 'out'), (30, -0.06), (62, 0)),
        ('l4', 'r'): K((0, 0), (18, 0.22, 'in'), (26, -0.08, 'out'), (38, -0.04), (62, 0)),
        ('r1', 'r'): K((0, 0), (24, -0.22, 'in'), (34, 0.12, 'out'), (46, 0.06), (62, 0)),
        ('l1', 'r'): K((0, 0), (20, 0.08), (34, -0.05, 'out'), (62, 0)),
        ('r2', 'r'): K((0, 0), (22, -0.06), (36, 0.05, 'out'), (62, 0)),
    })
    # heavy: every arm lifts and spreads, he rears, then they all come down at once. The blow at frame 40
    A['heavyAttack'] = dict(frames=80, tracks={
        (P, 'x'): K((0, 0), (28, 8, 'out'), (37, 8, 'in'), (40, -16, 'out'), (56, -10), (80, 0)),
        (P, 'y'): K((0, 0), (37, 0, 'in'), (40, 7, 'out'), (56, 4), (80, 0)),
        (P, 'sy'): K((0, 1), (28, 1.014, 'out'), (37, 1.016, 'in'), (40, 0.975, 'out'), (58, 0.99), (80, 1)),
        ('spine', 'r'): K((0, 0), (28, 0.06, 'out'), (37, 0.065, 'in'), (40, -0.08, 'out'), (58, -0.04), (80, 0)),
        ('neck', 'r'): K((0, 0), (28, 0.06), (40, -0.07, 'out'), (80, 0)),
        **{(b, 'r'): K((0, 0), (28, v, 'out'), (37, v * 1.06, 'in'), (40, -v * 0.4, 'out'), (56, -v * 0.2), (80, 0))
           for b, v in (('l1', 0.18), ('l2', 0.3), ('l4', 0.24), ('r1', -0.18), ('r2', -0.28), ('r4', -0.2))},
    })
    # cast (a spit): the arms draw in, the head drives forward
    A['cast'] = dict(frames=56, tracks={
        (P, 'x'): K((0, 0), (16, 4), (26, -10, 'out'), (56, 0)),
        ('spine', 'r'): K((0, 0), (16, 0.03), (26, -0.05, 'out'), (56, 0)),
        ('neck', 'r'): K((0, 0), (16, 0.06, 'out'), (26, -0.08, 'out'), (40, -0.04), (56, 0)),
        **{(b, 'r'): K((0, 0), (16, v, 'out'), (30, v * 0.6), (56, 0)) for b, v in (('l1', -0.06), ('l2', -0.08), ('r1', 0.06), ('r2', 0.08))},
    })
    common_moves(A, {'l1': 0.5, 'l2': 0.7, 'l4': 0.6, 'r1': -0.5, 'r2': -0.7, 'r4': -0.6}, heavy=1.0, flat=True)
    # the arms trail a blow: each a frame or two behind the one before
    for nm in ('hit', 'crit'):
        for i, b in enumerate(('l1', 'r1', 'l2', 'r2', 'l4', 'r4')):
            keys = A[nm]['tracks'][(b, 'r')]
            last = keys[-1][0]
            A[nm]['tracks'][(b, 'r')] = [(min(f + i, last - 1) if 0 < f < last else f, v, e) for f, v, e in keys]
    A['death'] = dict(frames=96, loop=False, tracks={
        (P, 'x'): K((0, 0, 'out'), (8, 10), (46, 4), (96, 4)),
        (P, 'y'): K((0, 0), (10, 2, 'in'), (46, 30, 'out'), (96, 28)),
        (P, 'sy'): K((0, 1), (46, 0.95, 'out'), (96, 0.952)),
        ('spine', 'r'): K((0, 0), (10, 0.04, 'in'), (46, -0.12, 'out'), (96, -0.11)),
        ('neck', 'r'): K((0, 0), (46, -0.2, 'out'), (96, -0.18)),
        **{(b, 'r'): K((0, 0), (46, v, 'out'), (96, v * 0.9)) for b, v in (('l1', -0.12), ('l2', -0.18), ('l4', -0.1), ('r1', 0.12), ('r2', 0.18), ('r4', 0.1))},
    })
    G = 288
    t = {}
    t.update(gl('body', heat(G, [(70, 0.4), (150, 0.12), (214, 0.48)], 0.06)))
    t.update(gl('head', heat(G, [(100, 0.42), (240, 0.4)], 0.06)))
    for i, b in enumerate(('l1', 'r1', 'l2', 'r2', 'l4', 'r4')):
        o = (i * 23) % 60
        t.update(gl(b, heat(G, [(50 + o, 0.42), (130 + o, 0.12), (190 + o, 0.45)], 0.05)))
    A['glow'] = dict(frames=G, loop=True, layer='Glow', tracks=t)
    return A


def last_vial():
    A = {}
    F = 300
    T = dict(breath(F, 2, 0.022, 0.012))
    T.update({
        (P, 'y'): wave(F, 2, 2.2, -0.25, 2.2, 10),                          # a heavy settle on each breath out
        ('neck', 'r'): K((0, 0), (110, -0.02), (200, -0.008), (300, 0)),    # the head turns down toward the hunter, slowly
        ('lo', 'r'): wave(F, 1, 0.016, 0.0, 0, 10),
        ('li', 'r'): wave(F, 1, 0.012, 0.3, 0, 10),
        ('ri', 'r'): wave(F, 1, 0.012, 0.55, 0, 10),
        ('ro', 'r'): wave(F, 1, 0.016, 0.8, 0, 10),
    })
    A['idle'] = dict(frames=F, loop=True, tracks=T)
    # attack: the outer claw rises and rakes down across. The blow at frame 22
    A['attack'] = dict(frames=56, tracks={
        (P, 'x'): K((0, 0), (14, 4, 'in'), (22, -14, 'out'), (34, -9), (56, 0)),
        ('spine', 'r'): K((0, 0), (14, 0.04, 'in'), (22, -0.055, 'out'), (36, -0.03), (56, 0)),
        ('neck', 'r'): K((0, 0), (14, 0.02), (22, -0.04, 'out'), (56, 0)),
        ('lo', 'r'): K((0, 0), (14, 0.42, 'in'), (22, -0.06, 'out'), (34, -0.03), (56, 0)),
        ('li', 'r'): K((0, 0), (14, 0.1), (24, -0.03, 'out'), (56, 0)),
        ('ro', 'r'): K((0, 0), (22, -0.04, 'out'), (56, 0)),
    })
    # heavy (The Last Vial): he rears to his full height, all four arms rise, and he drops onto the hunter. Blow at 44
    A['heavyAttack'] = dict(frames=88, tracks={
        (P, 'x'): K((0, 0), (30, 8, 'out'), (41, 8, 'in'), (44, -20, 'out'), (60, -12), (88, 0)),
        (P, 'y'): K((0, 0), (41, 0, 'in'), (44, 9, 'out'), (60, 5), (88, 0)),
        (P, 'sy'): K((0, 1), (30, 1.02, 'out'), (41, 1.022, 'in'), (44, 0.97, 'out'), (62, 0.99), (88, 1)),
        ('spine', 'r'): K((0, 0), (30, 0.06, 'out'), (41, 0.065, 'in'), (44, -0.09, 'out'), (62, -0.05), (88, 0)),
        ('spine', 'sx'): K((0, 1), (30, 1.03, 'out'), (44, 1.0, 'out'), (88, 1)),
        ('neck', 'r'): K((0, 0), (30, 0.07, 'out'), (44, -0.08, 'out'), (88, 0)),
        **{(b, 'r'): K((0, 0), (30, v, 'out'), (41, v * 1.05, 'in'), (44, -v * 0.25, 'out'), (60, -v * 0.1), (88, 0))
           for b, v in (('lo', 0.36), ('li', 0.2), ('ri', -0.2), ('ro', -0.36))},
    })
    A['cast'] = dict(frames=60, tracks={
        (P, 'x'): K((0, 0), (18, 3), (28, -10, 'out'), (60, 0)),
        ('spine', 'r'): K((0, 0), (18, 0.03), (28, -0.05, 'out'), (60, 0)),
        ('spine', 'sx'): K((0, 1), (18, 1.025, 'out'), (40, 1.01), (60, 1)),
        ('neck', 'r'): K((0, 0), (18, 0.07, 'out'), (28, -0.07, 'out'), (44, -0.03), (60, 0)),
        **{(b, 'r'): K((0, 0), (18, v, 'out'), (40, v * 0.7), (60, 0)) for b, v in (('lo', 0.08), ('li', 0.05), ('ri', -0.05), ('ro', -0.08))},
    })
    common_moves(A, {'lo': 0.6, 'li': 0.4, 'ri': -0.4, 'ro': -0.6}, heavy=0.75, flat=True)
    # death: the core goes dark (dk_ layers burn every crack out) and he slumps where he stands (the chest stays near
    # its place: the game's crack is drawn on it). It holds
    dk = {('img:dk_' + p, 'op'): K((0, 0), (10, 0, 'in'), (60, 1.0, 'out'), (110, 1.0)) for p in ('body', 'head', 'lo', 'li', 'ri', 'ro')}
    A['death'] = dict(frames=110, loop=False, tracks={
        (P, 'y'): K((0, 0), (12, 0, 'in'), (60, 10, 'out'), (110, 11)),
        (P, 'sy'): K((0, 1), (12, 1.006, 'in'), (60, 0.985, 'out'), (110, 0.984)),
        ('spine', 'r'): K((0, 0), (12, 0.01, 'in'), (60, -0.028, 'out'), (110, -0.026)),
        ('neck', 'r'): K((0, 0), (12, 0.02, 'in'), (60, -0.08, 'out'), (110, -0.075)),
        **{(b, 'r'): K((0, 0), (60, v, 'out'), (110, v * 0.95)) for b, v in (('lo', 0.04), ('li', 0.03), ('ri', -0.03), ('ro', -0.04))},
        **dk,
    })
    for nm in [k for k in A if k not in ('death',)]:
        for p in ('body', 'head', 'lo', 'li', 'ri', 'ro'):
            A[nm]['tracks'].setdefault(('img:dk_' + p, 'op'), K((0, 0), (A[nm]['frames'], 0)))

    # the heartbeat: lub (the core swells, the chest cracks flare), dub (a smaller one), then the long quiet; the cracks
    # further out light a few frames later and less
    def beat(n, k=1.0):
        s = n / 72.0
        f = lambda x: int(round(x * s))
        core = {('img:core', 'sx'): K((0, 1), (f(6), 1 + 0.045 * k, 'out'), (f(13), 1.008), (f(19), 1 + 0.03 * k, 'out'), (f(34), 1), (n, 1)),
                ('img:gl_core', 'sx'): K((0, 1), (f(6), 1 + 0.045 * k, 'out'), (f(13), 1.008), (f(19), 1 + 0.03 * k, 'out'), (f(34), 1), (n, 1))}
        for ax in ('sy',):
            core[('img:core', ax)] = core[('img:core', 'sx')]
            core[('img:gl_core', ax)] = core[('img:gl_core', 'sx')]
        t = dict(core)
        t[('img:gl_core', 'op')] = K((0, 0.1), (f(6), 0.6 * k, 'out'), (f(13), 0.25), (f(19), 0.45 * k, 'out'), (f(40), 0.1), (n, 0.1))
        t[('img:gl_body', 'op')] = K((0, 0.05), (f(10), 0.45 * k, 'out'), (f(17), 0.22), (f(23), 0.34 * k, 'out'), (f(48), 0.05), (n, 0.05))
        for p in ('lo', 'li', 'ri', 'ro'):
            t[('img:gl_' + p, 'op')] = K((0, 0.04), (f(15), 0.4 * k, 'out'), (f(22), 0.2), (f(28), 0.32 * k, 'out'), (f(54), 0.04), (n, 0.04))
        t[('img:gl_head', 'op')] = K((0, 0.1), (f(14), 0.45 * k, 'out'), (f(50), 0.1), (n, 0.1))
        return t
    A['beat'] = dict(frames=72, loop=True, layer='Glow', tracks=beat(72))
    A['beat_fast'] = dict(frames=50, loop=True, layer='Glow', tracks=beat(50, 1.1))
    still = {k: K((0, 1 if k[1] in ('sx', 'sy') else 0), (20, 1 if k[1] in ('sx', 'sy') else 0)) for k in beat(72)}
    A['beat_still'] = dict(frames=20, loop=True, layer='Glow', tracks=still)
    return A


def brute(shield=False):
    """the Hitter and the Shield: heavy breathing through the shoulders, the cracks pulsing"""
    A = {}
    F = 240
    T = dict(breath(F, 2, 0.026, 0.016))
    T.update({
        (P, 'y'): wave(F, 2, 2.0, -0.25, 2.0, 10),
        ('neck', 'r'): wave(F, 2, 0.02, 0.1, 0, 10),                       # the head bobs with each breath
        ('arm_n', 'r'): wave(F, 2, 0.014, 0.0, 0, 10),                      # the shoulders heave
        ('arm_f', 'r'): wave(F, 2, -0.014, 0.0, 0, 10),
    })
    A['idle'] = dict(frames=F, loop=True, tracks=T)
    if not shield:
        # attack: the near fist cocks back and drives at the hunter. The blow at frame 20
        A['attack'] = dict(frames=50, tracks={
            (P, 'x'): K((0, 0), (12, 8, 'in'), (20, -26, 'out'), (32, -17), (50, 0)),
            (P, 'y'): K((0, 0), (12, -2, 'in'), (20, 4, 'out'), (50, 0)),
            ('spine', 'r'): K((0, 0), (12, 0.06, 'in'), (20, -0.08, 'out'), (34, -0.04), (50, 0)),
            ('neck', 'r'): K((0, 0), (12, 0.03), (20, -0.05, 'out'), (50, 0)),
            ('arm_n', 'r'): K((0, 0), (12, -0.07, 'in'), (20, 0.2, 'out'), (32, 0.14), (50, 0)),
            ('arm_f', 'r'): K((0, 0), (12, 0.05), (20, -0.06, 'out'), (50, 0)),
        })
        # heavy: both fists high, then down into the floor with his whole weight. The blow at frame 34
        A['heavyAttack'] = dict(frames=74, tracks={
            (P, 'x'): K((0, 0), (24, 6, 'out'), (34, -12, 'out'), (48, -8), (74, 0)),
            (P, 'y'): K((0, 0), (24, -8, 'out'), (31, -9, 'in'), (34, 12, 'out'), (48, 8), (74, 0)),
            (P, 'sy'): K((0, 1), (24, 1.02, 'out'), (31, 1.022, 'in'), (34, 0.95, 'out'), (50, 0.98), (74, 1)),
            ('spine', 'r'): K((0, 0), (24, 0.05, 'out'), (34, -0.09, 'out'), (50, -0.05), (74, 0)),
            ('neck', 'r'): K((0, 0), (24, 0.06), (34, -0.06, 'out'), (74, 0)),
            ('arm_n', 'r'): K((0, 0), (24, 0.2, 'out'), (31, 0.21, 'in'), (34, -0.07, 'out'), (48, -0.03), (74, 0)),
            ('arm_f', 'r'): K((0, 0), (24, -0.2, 'out'), (31, -0.21, 'in'), (34, 0.07, 'out'), (48, 0.03), (74, 0)),
        })
        A['cast'] = dict(frames=60, tracks={   # focus: he draws himself up and the fists close
            (P, 'sy'): K((0, 1), (18, 1.02, 'out'), (44, 1.02), (60, 1)),
            ('spine', 'sx'): K((0, 1), (18, 1.03, 'out'), (44, 1.02), (60, 1)),
            ('neck', 'r'): K((0, 0), (18, -0.06, 'out'), (44, -0.05), (60, 0)),
            ('arm_n', 'r'): K((0, 0), (18, -0.08, 'out'), (44, -0.07), (60, 0)),
            ('arm_f', 'r'): K((0, 0), (18, 0.08, 'out'), (44, 0.07), (60, 0)),
        })
    else:
        # attack: the near claw rakes across. The blow at frame 20
        A['attack'] = dict(frames=52, tracks={
            (P, 'x'): K((0, 0), (12, 6, 'in'), (20, -16, 'out'), (32, -10), (52, 0)),
            ('spine', 'r'): K((0, 0), (12, 0.05, 'in'), (20, -0.07, 'out'), (34, -0.03), (52, 0)),
            ('neck', 'r'): K((0, 0), (12, 0.03), (20, -0.05, 'out'), (52, 0)),
            ('arm_n', 'r'): K((0, 0), (12, -0.12, 'in'), (20, 0.36, 'out'), (32, 0.26), (52, 0)),
        })
        # heavy: the great far claw comes over and down. The blow at frame 30
        A['heavyAttack'] = dict(frames=70, tracks={
            (P, 'x'): K((0, 0), (22, 6, 'out'), (30, -16, 'out'), (46, -10), (70, 0)),
            (P, 'y'): K((0, 0), (22, -5, 'out'), (30, 9, 'out'), (46, 5), (70, 0)),
            (P, 'sy'): K((0, 1), (22, 1.015, 'out'), (30, 0.96, 'out'), (48, 0.985), (70, 1)),
            ('spine', 'r'): K((0, 0), (22, 0.05, 'out'), (30, -0.09, 'out'), (48, -0.05), (70, 0)),
            ('neck', 'r'): K((0, 0), (22, 0.04), (30, -0.06, 'out'), (70, 0)),
            ('arm_f', 'r'): K((0, 0), (22, -0.3, 'out'), (30, 0.36, 'out'), (44, 0.26), (70, 0)),
            ('arm_n', 'r'): K((0, 0), (22, 0.06), (30, -0.05, 'out'), (70, 0)),
        })
        # cast (a ward, a bolt): he draws himself in behind his arms, the vials in his shoulders flare (the glow)
        A['cast'] = dict(frames=60, tracks={
            (P, 'y'): K((0, 0), (16, 4, 'out'), (44, 4), (60, 0)),
            ('spine', 'sx'): K((0, 1), (16, 1.03, 'out'), (44, 1.02), (60, 1)),
            ('neck', 'r'): K((0, 0), (16, -0.05, 'out'), (44, -0.04), (60, 0)),
            ('arm_n', 'r'): K((0, 0), (16, -0.1, 'out'), (44, -0.09), (60, 0)),
            ('arm_f', 'r'): K((0, 0), (16, 0.12, 'out'), (44, 0.1), (60, 0)),
        })
    common_moves(A, {'arm_n': 1.0, 'arm_f': -0.6}, heavy=1.0, flat=False)
    if shield:
        # guard: both claws come in across his front, and he sinks behind them
        A['guard'] = dict(frames=40, tracks={
            (P, 'y'): K((0, 0, 'out'), (8, 8), (28, 8), (40, 0)),
            (P, 'sy'): K((0, 1, 'out'), (8, 0.975), (28, 0.975), (40, 1)),
            ('spine', 'r'): K((0, 0, 'out'), (8, 0.03), (28, 0.03), (40, 0)),
            ('neck', 'r'): K((0, 0, 'out'), (8, 0.06), (28, 0.06), (40, 0)),
            ('arm_n', 'r'): K((0, 0, 'out'), (8, -0.16), (28, -0.15), (40, 0)),
            ('arm_f', 'r'): K((0, 0, 'out'), (8, 0.2), (28, 0.19), (40, 0)),
        })
        # cover: a blow meant for the Alchemist (in front of him, to his left): he lunges across, the great claw over
        # his master, and takes it (the jolt at frame 12, as the blow lands), then sets back
        A['cover'] = dict(frames=64, tracks={
            (P, 'x'): K((0, 0, 'out'), (9, -26), (12, -21, 'out'), (16, -17), (40, -19), (64, 0)),
            (P, 'y'): K((0, 0, 'out'), (9, 7), (12, 10, 'out'), (40, 8), (64, 0)),
            (P, 'sy'): K((0, 1, 'out'), (9, 0.975), (12, 0.965, 'out'), (40, 0.975), (64, 1)),
            ('spine', 'r'): K((0, 0, 'out'), (9, -0.06), (12, -0.01, 'out'), (20, -0.04), (40, -0.045), (64, 0)),
            ('neck', 'r'): K((0, 0, 'out'), (9, 0.04), (12, 0.09, 'out'), (24, 0.05), (64, 0)),
            ('arm_f', 'r'): K((0, 0, 'out'), (9, 0.34), (12, 0.28, 'out'), (40, 0.3), (64, 0)),
            ('arm_n', 'r'): K((0, 0, 'out'), (9, -0.12), (12, -0.16, 'out'), (40, -0.12), (64, 0)),
        })
    # death (they crumble with him; the game turns them to ash): the knees go and he folds forward
    A['death'] = dict(frames=90, loop=False, tracks={
        (P, 'x'): K((0, 0, 'out'), (8, 10), (44, 4), (90, 4)),
        (P, 'y'): K((0, 0), (8, -3, 'in'), (44, 30, 'out'), (90, 28)),
        (P, 'sy'): K((0, 1), (8, 1.01, 'in'), (44, 0.92, 'out'), (90, 0.925)),
        ('spine', 'r'): K((0, 0), (8, 0.04, 'in'), (44, -0.16, 'out'), (90, -0.15)),
        ('neck', 'r'): K((0, 0), (44, -0.24, 'out'), (90, -0.22)),
        ('arm_n', 'r'): K((0, 0), (44, 0.12, 'out'), (90, 0.11)),
        ('arm_f', 'r'): K((0, 0), (44, -0.1, 'out'), (90, -0.09)),
    })
    G = 240
    t = {}
    t.update(gl('body', heat(G, [(60, 0.45), (120, 0.12), (182, 0.5)], 0.06)))   # with the breath
    t.update(gl('arm_n', heat(G, [(72, 0.42), (196, 0.45)], 0.05)))
    t.update(gl('arm_f', heat(G, [(84, 0.42), (208, 0.45)], 0.05)))
    t.update(gl('head', heat(G, [(96, 0.4), (220, 0.42)], 0.06)))
    A['glow'] = dict(frames=G, loop=True, layer='Glow', tracks=t)
    return A


ANIMS = {'boss_104': lambda: alchemist(False), 'boss_104_2': lambda: alchemist(True), 'boss_104_3': many,
         'boss_104_4': last_vial, 'boss_104_hitter': lambda: brute(False), 'boss_104_shield': lambda: brute(True)}


def anims(cid):
    return ANIMS[cid]()
