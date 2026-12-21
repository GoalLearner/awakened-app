"""W1545 — floor 105, the Architect, for build_rig.py: nine rigs, cut by split_arch.py from the NEW paintings
(2026-12-13). Made the way floor 104's were (alch_rigs.py, W1529).

  boss_105            the Architect      slow breathing; the compass hand sways; the gold tower floats over his raised
                                         hand; the ring's tools bob out of step, the plumb bob swings; the blueprint
                                         lines, the tower and his eyes warm and cool
  boss_105_foundry    the Foundry        it never attacks (it stokes): the bellows heave of its chest, the crucible
                                         rocking, the hook swinging, the furnace flickering, the pour shimmering; its
                                         attack is a pour (the crucible tips), its cast the stoke (a great heave);
                                         death: the furnace and crucible go dark and the pour stops
  boss_105_construct  the Construct      heavy breathing through the shoulders, the molten seams pulsing; the cleaver
                                         chop; death folds it, `revive` stands the next one up in the same spot
  boss_105_frame      the Frame          a slow creaking sway, the long arms hanging and swinging a beat apart, the
                                         flame in its collar flickering, the ribcage core beating; knocked down
                                         (death), it gets up again (`revive`)
  boss_105_siege      a Crown            angry breathing, the smoke curling off the cannon, the claw flexing, the cannon
                                         mouth's heat; the cannon as a club, and a shot with a recoil
  boss_105_vault      a Crown            calm breathing, the dial ticking round, the tower shield steady; a shield bash,
                                         the shield across him to guard
  boss_105_oracle     a Crown            he floats (a slow bob), the circles drift at his hands, the shards bob round
                                         him each on its own rhythm; the violet circles and eyes pulse
  boss_105_reliquary  a Crown            the chest held out, rising and settling; the charms and vials sway; the swirl
                                         inside pulses green and violet
  boss_105_burning    him burning        agitated breathing, the tools bobbing higher; the fire flickers (faster under
                                         a third of his health); death burns the cracks out

The battle contract is boss_104's: state machine "Battle", triggers attack heavyAttack hit crit guard cast formChange
death, number form; the bosses' brace and taunt; the number hp (0-100, the foe's bar). The Construct and the Frame add
`revive` (the one way out of death). No intro.

The glow is its own state machine layer ("Glow"), as on floor 104: it fades the painting's own glow (gl_<part>,
split_arch.py) in and out over the part, and reads hp: at 0 it goes out; Burning's flicker runs faster at hp <= 34.

Weight: slow loops (4-5 s), small angles, no shaking at rest. Five paintings fade out at the knees (`fade`) and the
others stand on the canvas's foot: no rig moves its foot line. Every pose y (a sink, a rise) becomes a squash or a
stretch about the feet (`flatten`), so a faded edge never lifts or gets clipped and no foot is cut off by the artboard.
The Oracle floats: it keeps its bob (its feet have ~20 px of air under them).

Directions: the hunter is on the left. A bone pointing up: -r leans its top toward the hunter. A bone pointing down:
+r swings its end toward the hunter. pose x < 0 moves him toward the hunter. A root bone that is a child of the spine
(which points up) moves in the spine's space: its 'x' is UP, its 'y' is RIGHT.
"""
import math

from move_lib import K, P, shake
from alch_rigs import wave, breath, heat, gl, common_moves, _mesh, _posed, _g, _glow_layer

PAD = (0.08, 0.06, 0.08)   # left, top, right (fractions of the picture), as floor 104
UP, RIGHT = 'x', 'y'

BOSS = dict(facing=-1, crop=True, pad=PAD, inputs={'hp': 100}, extra_triggers=['brace', 'taunt'], quant={'gl_': 64, 'dk_': 64})
REVIVE = dict(extra_triggers=['brace', 'taunt', 'revive'], revive='revive')

# the glow: on while he stands, out at hp 0
GLOW = _glow_layer(
    {'g': 'glow', 'still': 'glow_still'},
    [('still', [('hp', 'lessThanOrEqual', 0)]), ('g', [])],
    [('g', 'still', [('hp', 'lessThanOrEqual', 0)], 250, False),
     ('still', 'g', [('hp', 'greaterThan', 0)], 300, False)])
# Burning: the flicker quickens under a third of his health
GLOW_BURN = _glow_layer(
    {'burn': 'burn', 'fast': 'burn_fast', 'still': 'glow_still'},
    [('still', [('hp', 'lessThanOrEqual', 0)]), ('fast', [('hp', 'lessThanOrEqual', 34)]), ('burn', [])],
    [('burn', 'fast', [('hp', 'lessThanOrEqual', 34), ('hp', 'greaterThan', 0)], 300, False),
     ('burn', 'still', [('hp', 'lessThanOrEqual', 0)], 250, False),
     ('fast', 'burn', [('hp', 'greaterThan', 34)], 300, False),
     ('fast', 'still', [('hp', 'lessThanOrEqual', 0)], 250, False),
     ('still', 'burn', [('hp', 'greaterThan', 34)], 300, False),
     ('still', 'fast', [('hp', 'greaterThan', 0), ('hp', 'lessThanOrEqual', 34)], 300, False)])


def _body_mesh(feet, hips, chest, cols=9, step=30, blend=70):
    return _mesh([feet, hips, chest], ['legs', 'spine'], cols, step, blend)


def _ops(names, dark=()):
    return {**{'gl_' + n: 0.0 for n in names}, **{'dk_' + n: 0.0 for n in dark}}


# ------------------------------------------------------------------------------------------------- the skeletons
def _architect_v3():
    """W1570: the owner's painting (2026-12-20): full body on the canvas (no fade), the compass held up toward the hunter
    in his near hand, the far hand open; the head on its own. No tower, no ring of tools."""
    G = ['body', 'arm_n', 'head']
    mb = _body_mesh((290, 900), (290, 600), (290, 250))
    return dict(BOSS,
        bones={
            'legs':  (None, 'root', (290, 900), (290, 600)),
            'spine': ('legs', 'bone', (290, 600), (290, 250)),
            'neck':  ('spine', 'root', (288, 118), (288, 10)),
            'arm_n': ('spine', 'root', (158, 146), (40, 60)),
            'arm_f': ('spine', 'root', (450, 228), (540, 165)),
        },
        tree=_posed((290, 900), [('bone', 'legs', [
            ('bone', 'spine', [
                ('bone', 'arm_n', _g('arm_n')),
                ('bone', 'arm_f', [('img', 'arm_f')]),
                ('bone', 'neck', _g('head')),
                *_g('body'),
            ]),
        ])]),
        meshes={'body': mb, 'gl_body': mb},
        op=_ops(G),
        sm_layers=GLOW,
    )


def _burning_v3():
    """W1570: the owner's painting (2026-12-20): Act III, him burning. Both fire claws raised, the head thrown back in a
    scream; the robe burns at the hem. Charred layers (dk_) come in as he dies"""
    G = ['body', 'arm_n', 'arm_f', 'head']
    mb = _body_mesh((297, 900), (297, 560), (297, 250))

    def part(n):
        return ([('img', 'dk_' + n)] if n in ('body', 'head') else []) + _g(n)
    return dict(BOSS,
        bones={
            'legs':  (None, 'root', (297, 900), (297, 560)),
            'spine': ('legs', 'bone', (297, 560), (297, 250)),
            'neck':  ('spine', 'root', (292, 110), (292, 0)),
            'arm_n': ('spine', 'root', (150, 190), (20, 85)),
            'arm_f': ('spine', 'root', (470, 185), (570, 80)),
        },
        tree=_posed((297, 900), [('bone', 'legs', [
            ('bone', 'spine', [
                ('bone', 'arm_n', part('arm_n')),
                ('bone', 'arm_f', part('arm_f')),
                ('bone', 'neck', part('head')),
                *part('body'),
            ]),
        ])]),
        meshes={'body': mb, 'gl_body': mb, 'dk_body': mb},
        op=_ops(G, ('body', 'head')),
        sm_layers=GLOW_BURN,
    )


def _architect(burning=False):
    G = ['body', 'arm_n', 'arm_f', 'tools_l', 'tools_r', 'pend', 'head'] + ([] if burning else ['tower'])
    mb = _body_mesh((450, 874), (450, 560), (455, 300))

    def part(n):
        out = [('img', 'dk_' + n)] if burning and n in ('body', 'head') else []
        return out + _g(n)
    arm_f = ([('bone', 'tower', part('tower'))] if not burning else []) + part('arm_f')
    return dict(BOSS,
        fade=True,
        bones={
            'legs':    (None, 'root', (450, 874), (450, 560)),
            'spine':   ('legs', 'bone', (450, 560), (455, 300)),
            'neck':    ('spine', 'root', (470, 214 if burning else 212), (470, 20)),
            'arm_n':   ('spine', 'root', (290, 408), (150, 492)),
            'arm_f':   ('spine', 'root', (690, 340) if burning else (695, 325), (760, 160)),
            **({} if burning else {'tower': ('arm_f', 'root', (740, 150), (740, 20))}),
            'tools_l': ('spine', 'root', (280, 140), (280, 60)),
            'tools_r': ('spine', 'root', (615, 112), (615, 40)),
            'pend':    ('tools_r', 'root', (628, 138), (628, 232)),
        },
        tree=_posed((450, 874), [('bone', 'legs', [
            ('bone', 'spine', [
                ('bone', 'arm_n', part('arm_n')),
                ('bone', 'arm_f', arm_f),
                ('bone', 'neck', part('head')),
                ('bone', 'tools_r', [('bone', 'pend', part('pend')), *part('tools_r')]),
                ('bone', 'tools_l', part('tools_l')),
                *part('body'),
            ]),
        ])]),
        meshes={'body': mb, 'gl_body': mb, **({'dk_body': mb} if burning else {})},
        op=_ops(G, ('body', 'head') if burning else ()),
        sm_layers=GLOW_BURN if burning else GLOW,
    )


RIGS = {
    'boss_105': _architect_v3(),
    'boss_105_burning': _burning_v3(),
    # W1570: the owner's painting: the crucible hangs from the crane over the chimney, the pour falls into it
    'boss_105_foundry': dict(BOSS,
        bones={
            'legs':   (None, 'root', (300, 900), (300, 600)),
            'spine':  ('legs', 'bone', (300, 600), (300, 250)),
            'bucket': ('spine', 'root', (286, 58), (286, 145)),
            'pour_a': ('bucket', 'root', (308, 120), (308, 139)),
            'pour_b': ('spine', 'root', (308, 139), (308, 160)),
            'arm_n':  ('spine', 'root', (165, 575), (100, 720)),
            'arm_f':  ('spine', 'root', (485, 580), (540, 740)),
        },
        tree=_posed((300, 900), [('bone', 'legs', [
            ('bone', 'spine', [
                ('img', 'gl_pour'), ('img', 'pour'),
                ('bone', 'bucket', [('img', 'dk_bucket'), *_g('bucket'), ('bone', 'pour_a', [])]),
                ('bone', 'pour_b', []),
                ('bone', 'arm_n', _g('arm_n')),
                ('bone', 'arm_f', _g('arm_f')),
                ('img', 'dk_body'), *_g('body'),
            ]),
        ])]),
        meshes={**{k: dict(_body_mesh((300, 900), (300, 600), (300, 250)), margin=10) for k in ('body', 'gl_body', 'dk_body')},
                **{k: _mesh([(308, 118), (308, 139), (308, 160)], ['pour_a', 'pour_b'], 5, 8, 14, 8) for k in ('pour', 'gl_pour')}},
        op=_ops(('body', 'arm_n', 'arm_f', 'bucket', 'pour'), ('body', 'bucket')),
        sm_layers=GLOW,
    ),
    # W1570: the owner's painting: the cleaver hangs from the near fist (its arm bone runs from the elbow down the blade)
    'boss_105_construct': dict(BOSS, **REVIVE,
        bones={
            'legs':  (None, 'root', (300, 900), (300, 520)),
            'spine': ('legs', 'bone', (300, 520), (310, 150)),
            'neck':  ('spine', 'root', (326, 100), (326, 0)),
            'arm_n': ('spine', 'root', (172, 300), (100, 880)),
            'arm_f': ('spine', 'root', (528, 335), (500, 470)),
        },
        tree=_posed((300, 900), [('bone', 'legs', [('bone', 'spine', [
            ('bone', 'arm_n', _g('arm_n')),
            ('bone', 'neck', _g('head')),
            ('bone', 'arm_f', _g('arm_f')),
            *_g('body'),
        ])])]),
        meshes={'body': _body_mesh((300, 900), (300, 520), (310, 150), blend=80), 'gl_body': _body_mesh((300, 900), (300, 520), (310, 150), blend=80)},
        op=_ops(('body', 'head', 'arm_n', 'arm_f')),
        sm_layers=GLOW,
    ),
    # W1570: the owner's painting: no head, a halo floating over the collar (on the neck bone), arms held out
    'boss_105_frame': dict(BOSS, **REVIVE,
        bones={
            'legs':    (None, 'root', (322, 900), (322, 330)),
            'spine':   ('legs', 'bone', (322, 330), (322, 100)),
            'neck':    ('spine', 'root', (328, 32), (328, 0)),   # no head: the halo over its empty collar
            'upper_n': ('spine', 'root', (245, 125), (185, 210)),
            'fore_n':  ('upper_n', 'bone', (185, 210), (90, 255)),
            'upper_f': ('spine', 'root', (395, 140), (455, 245)),
            'fore_f':  ('upper_f', 'bone', (455, 245), (545, 320)),
        },
        tree=_posed((322, 900), [('bone', 'legs', [('bone', 'spine', [
            ('bone', 'neck', _g('halo')),
            *_g('arm_n'), *_g('arm_f'),
            ('bone', 'upper_n', [('bone', 'fore_n', [])]),
            ('bone', 'upper_f', [('bone', 'fore_f', [])]),
            *_g('body'),
        ])])]),
        meshes={'body': _body_mesh((322, 900), (322, 330), (322, 100)), 'gl_body': _body_mesh((322, 900), (322, 330), (322, 100)),
                'arm_n': _mesh([(245, 125), (185, 210), (90, 255), (0, 262)], ['upper_n', 'fore_n', 'fore_n'], 4, 20, 40),
                'gl_arm_n': _mesh([(245, 125), (185, 210), (90, 255), (0, 262)], ['upper_n', 'fore_n', 'fore_n'], 4, 20, 40),
                'arm_f': _mesh([(395, 140), (455, 245), (545, 320), (642, 352)], ['upper_f', 'fore_f', 'fore_f'], 4, 20, 40),
                'gl_arm_f': _mesh([(395, 140), (455, 245), (545, 320), (642, 352)], ['upper_f', 'fore_f', 'fore_f'], 4, 20, 40)},
        op=_ops(('body', 'halo', 'arm_n', 'arm_f')),
        sm_layers=GLOW,
    ),
    # W1570: the owner's painting: the cannon is the far arm, raised, its mouth toward us; the near fist hangs
    'boss_105_siege': dict(BOSS,
        bones={
            'legs':   (None, 'root', (300, 900), (300, 500)),
            'spine':  ('legs', 'bone', (300, 500), (300, 250)),
            'neck':   ('spine', 'root', (250, 158), (250, 20)),
            'cannon': ('spine', 'root', (345, 190), (530, 60)),
            'arm_n':  ('spine', 'root', (100, 318), (50, 520)),
        },
        tree=_posed((300, 900), [('bone', 'legs', [('bone', 'spine', [
            ('bone', 'cannon', _g('cannon')),
            ('bone', 'arm_n', [('img', 'arm_n')]),
            ('bone', 'neck', _g('head')),
            *_g('body'),
        ])])]),
        meshes={'body': _body_mesh((300, 900), (300, 500), (300, 250), blend=80), 'gl_body': _body_mesh((300, 900), (300, 500), (300, 250), blend=80)},
        op=_ops(('body', 'head', 'cannon')),
        sm_layers=GLOW,
    ),
    # W1570: the owner's painting: full body (no fade); the tower shield in his far fist, the gear on his belly is the dial
    'boss_105_vault': dict(BOSS,
        bones={
            'legs':   (None, 'root', (240, 900), (240, 520)),
            'spine':  ('legs', 'bone', (240, 520), (240, 250)),
            'neck':   ('spine', 'root', (240, 194), (240, 30)),
            'arm_n':  ('spine', 'root', (60, 318), (70, 540)),
            'shield': ('spine', 'root', (440, 500), (440, 150)),
            'dial':   ('spine', 'root', (198, 422), (198, 380)),
        },
        tree=_posed((240, 900), [('bone', 'legs', [('bone', 'spine', [
            ('bone', 'shield', _g('shield')),
            ('bone', 'arm_n', [('img', 'arm_n')]),
            ('bone', 'neck', _g('head')),
            ('bone', 'dial', [('img', 'dial')]),
            *_g('body'),
        ])])]),
        meshes={'body': _body_mesh((240, 900), (240, 520), (240, 250)), 'gl_body': _body_mesh((240, 900), (240, 520), (240, 250))},
        op=_ops(('body', 'head', 'shield')),
        sm_layers=GLOW,
    ),
    # W1570: the owner's painting: he stands (robes to the floor, no float); a violet circle floats over each open palm
    'boss_105_oracle': dict(BOSS,
        bones={
            'legs':   (None, 'root', (290, 900), (290, 520)),
            'spine':  ('legs', 'bone', (290, 520), (290, 250)),
            'neck':   ('spine', 'root', (288, 100), (288, 0)),
            'hand_l': ('spine', 'root', (70, 340), (10, 340)),
            'hand_r': ('spine', 'root', (516, 342), (580, 342)),
            'ring_l': ('spine', 'root', (28, 278), (28, 250)),
            'ring_r': ('spine', 'root', (546, 285), (546, 257)),
        },
        tree=_posed((290, 900), [('bone', 'legs', [('bone', 'spine', [
            ('bone', 'ring_l', _g('ring_l')),
            ('bone', 'ring_r', _g('ring_r')),
            ('bone', 'hand_l', [('img', 'hand_l')]),
            ('bone', 'hand_r', [('img', 'hand_r')]),
            ('bone', 'neck', _g('head')),
            *_g('body'),
        ])])]),
        meshes={'body': _body_mesh((290, 900), (290, 520), (290, 250)), 'gl_body': _body_mesh((290, 900), (290, 520), (290, 250))},
        op=_ops(('body', 'head', 'ring_l', 'ring_r')),
        sm_layers=GLOW,
    ),
    # W1570: the owner's painting: the open chest on his near hand, the far hand open
    'boss_105_reliquary': dict(BOSS,
        bones={
            'legs':  (None, 'root', (225, 900), (225, 520)),
            'spine': ('legs', 'bone', (225, 520), (225, 250)),
            'neck':  ('spine', 'root', (212, 138), (212, 10)),
            'arm_f': ('spine', 'root', (345, 270), (405, 240)),
            'chest': ('spine', 'root', (110, 400), (110, 210)),
        },
        tree=_posed((225, 900), [('bone', 'legs', [('bone', 'spine', [
            ('bone', 'chest', _g('chest')),
            ('bone', 'arm_f', [('img', 'arm_f')]),
            ('bone', 'neck', _g('head')),
            *_g('body'),
        ])])]),
        meshes={'body': _body_mesh((225, 900), (225, 520), (225, 250)), 'gl_body': _body_mesh((225, 900), (225, 520), (225, 250))},
        op=_ops(('body', 'head', 'chest')),
        sm_layers=GLOW,
    ),
}
FIG_H = {'boss_105': 900, 'boss_105_burning': 900, 'boss_105_foundry': 900, 'boss_105_construct': 900, 'boss_105_frame': 900,
         'boss_105_siege': 900, 'boss_105_vault': 900, 'boss_105_oracle': 900, 'boss_105_reliquary': 900}


# ------------------------------------------------------------------------------------------------- shared pieces
EASE = {'io': (0.45, 0, 0.55, 1), 'out': (0.15, 0.8, 0.3, 1), 'in': (0.6, 0, 0.85, 0.35)}   # build_rig.py's


def _bez(t, e):
    if e == 'lin':
        return t
    if e == 'hold':
        return 0.0
    x1, y1, x2, y2 = EASE[e]
    bx = lambda u: 3 * (1 - u) ** 2 * u * x1 + 3 * (1 - u) * u ** 2 * x2 + u ** 3
    by = lambda u: 3 * (1 - u) ** 2 * u * y1 + 3 * (1 - u) * u ** 2 * y2 + u ** 3
    lo, hi = 0.0, 1.0
    for _ in range(30):
        mid = (lo + hi) / 2
        if bx(mid) < t:
            lo = mid
        else:
            hi = mid
    return by((lo + hi) / 2)


def at(track, f):
    """a track's value at frame f (the curves build_rig.py writes)"""
    if f <= track[0][0]:
        return track[0][1]
    for (f0, v0, e), (f1, v1, _) in zip(track, track[1:]):
        if f0 <= f <= f1:
            return v0 + (v1 - v0) * _bez((f - f0) / max(1e-9, f1 - f0), e)
    return track[-1][1]


def _ease_at(track, f):
    """the ease of the track's segment that starts at or spans frame f"""
    for (f0, v0, e), (f1, v1, _) in zip(track, track[1:]):
        if f0 <= f < f1:
            return e, v0 != v1
    return 'io', False


def flatten(A, h):
    """no move lifts or sinks the feet: a pose y (down +) becomes a squash about the feet that moves the head as far.
    sy = (its own sy) x (1 - y / h), keyed where either track has a key, with the ease of the track that moves in that
    stretch (the y's when both do: it is the bigger move). The body's animations only; the glow layer has no pose"""
    for nm, an in A.items():
        if an.get('layer'):
            continue
        y = an['tracks'].pop((P, 'y'), None)
        if not y:
            continue
        sy = an['tracks'].get((P, 'sy')) or [(0, 1.0, 'io'), (an['frames'], 1.0, 'io')]
        fr = sorted(set([k[0] for k in y] + [k[0] for k in sy]))
        out = []
        for f in fr:
            ey, my = _ease_at(y, f)
            es, ms = _ease_at(sy, f)
            out.append((f, at(sy, f) * (1 - at(y, f) / h), ey if my or not ms else es))
        an['tracks'][(P, 'sy')] = out
    return A


def still_of(A, glow_name):
    """the glow gone out (hp 0): every glow track to its rest, then held"""
    keys = {}
    for k in A[glow_name]['tracks']:
        rest = 1 if k[1] in ('sx', 'sy') else 0
        keys[k] = K((0, rest), (20, rest))
    return dict(frames=20, loop=True, layer='Glow', tracks=keys)


def revive_from(death, frames=48):
    """up again from where `death` left it: every track from its last value back to rest (with a small settle)"""
    t = {}
    for k, keys in death['tracks'].items():
        last = keys[-1][1]
        rest = 1.0 if k[1] in ('sx', 'sy') else 0.0
        if k[0].startswith('img:dk_') or k[0].startswith('img:gl_'):
            t[k] = K((0, last), (frames, rest))
            continue
        over = rest - (last - rest) * 0.06   # a touch past rest: he pulls himself upright
        t[k] = K((0, last, 'in'), (int(frames * 0.6), over, 'out'), (frames, rest))
    return dict(frames=frames, tracks=t)


def bob(F, n, amp, phase=0.0, every=10):
    return wave(F, n, amp, phase, 0, every)


def flicker(G, n, lo, hi, seed, every=None):
    """a fire's flicker: n uneven peaks in a loop, the same every loop (deterministic)"""
    keys = [(0, lo, 'io')]
    step = G / float(n)
    for i in range(n):
        r1 = (math.sin(seed * 12.9898 + i * 78.233) * 43758.5453) % 1.0
        r2 = (math.sin(seed * 39.3468 + i * 11.135) * 24634.6345) % 1.0
        f = int(round(step * i + step * (0.3 + 0.4 * r1)))
        f = max(keys[-1][0] + 3, min(G - 3, f))
        keys.append((f, lo + (hi - lo) * (0.45 + 0.55 * r2), 'io'))
        f2 = int(round(step * (i + 1) - 2))
        if f2 > f + 2 and f2 < G:
            keys.append((f2, lo + (hi - lo) * 0.25 * r1, 'io'))
    keys.append((G, lo, 'io'))
    return keys


def jolt(keys_scale, bones_amp, frames):
    """a blow's jolt through loose parts (tools, charms): each bone's 'r' kicked and swinging back"""
    out = {}
    for i, (b, a) in enumerate(bones_amp.items()):
        d = i * 2
        out[(b, 'r')] = K((0, 0), (min(frames - 2, 5 + d), a * keys_scale, 'out'), (min(frames - 1, 16 + d), -a * 0.4 * keys_scale), (frames, 0))
    return out


def add(A, nm, tracks):
    A[nm]['tracks'].update(tracks)


# ------------------------------------------------------------------------------------------------- the Architect
def instruments(F, k=1.0, n=1):
    """the ring: each tool bobbing on its own rhythm, the plumb bob swinging"""
    return {
        ('tools_l', UP): bob(F, n, 4 * k, 0.0),
        ('tools_l', 'r'): wave(F, n, 0.02 * k, 0.3, 0, 10),
        ('tools_r', UP): bob(F, n, 4 * k, 0.45),
        ('tools_r', 'r'): wave(F, n, -0.016 * k, 0.7, 0, 10),
        ('pend', 'r'): wave(F, 2 * n, 0.05 * k, 0.1, 0, 6),
    }


def architect_v3():
    """W1570: the new painting. The compass is held up at the hunter; the open far hand beckons"""
    A = {}
    F = 300
    T = dict(breath(F, 2, 0.014, 0.01))
    T.update({
        (P, 'y'): wave(F, 2, 1.4, -0.25, 1.4, 10),
        ('neck', 'r'): K((0, 0), (90, -0.012), (170, 0.004), (F - 60, -0.008), (F, 0)),
        ('arm_n', 'r'): wave(F, 1, 0.014, 0.15, 0, 10),       # the compass held up, swaying
        ('arm_f', 'r'): wave(F, 2, -0.02, 0.4, 0, 10),        # the open hand, a slow beckon
    })
    A['idle'] = dict(frames=F, loop=True, tracks=T)
    # attack: the compass drawn up, then jabbed down at the hunter. The blow at 22
    A['attack'] = dict(frames=54, tracks={
        (P, 'x'): K((0, 0), (14, 5, 'in'), (22, -14, 'out'), (34, -9), (54, 0)),
        ('spine', 'r'): K((0, 0), (14, 0.03, 'in'), (22, -0.05, 'out'), (36, -0.03), (54, 0)),
        ('neck', 'r'): K((0, 0), (14, 0.02), (22, -0.04, 'out'), (54, 0)),
        ('arm_n', 'r'): K((0, 0), (14, 0.08, 'in'), (22, -0.16, 'out'), (34, -0.12), (54, 0)),
        ('arm_f', 'r'): K((0, 0), (22, 0.05, 'out'), (54, 0)),
    })
    # heavy: the open hand sweeps over toward the hunter, the compass with it. Blow at 40
    A['heavyAttack'] = dict(frames=78, tracks={
        (P, 'x'): K((0, 0), (26, 8, 'out'), (37, 8, 'in'), (40, -18, 'out'), (54, -12), (78, 0)),
        (P, 'y'): K((0, 0), (37, 0, 'in'), (40, 6, 'out'), (54, 3), (78, 0)),
        (P, 'sy'): K((0, 1), (26, 1.012, 'out'), (37, 1.014, 'in'), (40, 0.98, 'out'), (56, 0.992), (78, 1)),
        ('spine', 'r'): K((0, 0), (26, 0.06, 'out'), (37, 0.065, 'in'), (40, -0.08, 'out'), (56, -0.045), (78, 0)),
        ('neck', 'r'): K((0, 0), (26, 0.04), (40, -0.06, 'out'), (78, 0)),
        ('arm_f', 'r'): K((0, 0), (26, 0.1, 'out'), (37, 0.11, 'in'), (40, -0.26, 'out'), (54, -0.18), (78, 0)),
        ('arm_n', 'r'): K((0, 0), (26, 0.06), (40, -0.14, 'out'), (56, -0.1), (78, 0)),
    })
    # cast: both hands lift, his chin rises
    A['cast'] = dict(frames=66, tracks={
        (P, 'x'): K((0, 0), (22, 3), (34, -6, 'out'), (66, 0)),
        (P, 'sy'): K((0, 1), (22, 1.014, 'out'), (42, 1.01), (66, 1)),
        ('spine', 'r'): K((0, 0), (22, 0.03, 'out'), (34, -0.03, 'out'), (66, 0)),
        ('neck', 'r'): K((0, 0), (22, 0.05, 'out'), (34, -0.03, 'out'), (66, 0)),
        ('arm_n', 'r'): K((0, 0), (22, 0.12, 'out'), (44, 0.1), (66, 0)),
        ('arm_f', 'r'): K((0, 0), (22, -0.14, 'out'), (44, -0.11), (66, 0)),
    })
    common_moves(A, {'arm_n': -0.25, 'arm_f': -0.2}, heavy=1.0, flat=True)
    # death (Act I: he goes down, not out): he sags and folds forward, both arms drop. It holds
    A['death'] = dict(frames=96, loop=False, tracks={
        (P, 'x'): K((0, 0, 'out'), (8, 10), (46, 4), (96, 4)),
        (P, 'y'): K((0, 0), (10, 2, 'in'), (46, 34, 'out'), (58, 30), (96, 31)),
        (P, 'sy'): K((0, 1), (10, 1, 'in'), (46, 0.95, 'out'), (58, 0.955), (96, 0.952)),
        ('spine', 'r'): K((0, 0), (10, 0.04, 'in'), (46, -0.12, 'out'), (60, -0.1), (96, -0.105)),
        ('neck', 'r'): K((0, 0), (12, 0.06, 'in'), (46, -0.22, 'out'), (96, -0.2)),
        ('arm_n', 'r'): K((0, 0), (12, 0.05), (46, -0.34, 'out'), (96, -0.32)),
        ('arm_f', 'r'): K((0, 0), (12, -0.04), (46, 0.3, 'out'), (96, 0.28)),
    })
    G = 288
    t = {}
    t.update(gl('body', heat(G, [(70, 0.42), (150, 0.14), (214, 0.5)], 0.08)))     # the blueprint lines
    t.update(gl('arm_n', heat(G, [(60, 0.6), (140, 0.22), (200, 0.65)], 0.12)))    # the compass
    t.update(gl('head', heat(G, [(100, 0.45), (236, 0.5)], 0.1)))
    A['glow'] = dict(frames=G, loop=True, layer='Glow', tracks=t)
    A['glow_still'] = still_of(A, 'glow')
    return A


def burning_v3():
    """W1570: the new painting. He burns: the breath is quick, both claws flex over his head and rake down at the
    hunter; the fire on the claws and the robe flickers, faster under a third of his health"""
    A = {}
    F = 240
    T = dict(breath(F, 3, 0.016, 0.01))
    T.update({
        (P, 'y'): wave(F, 3, 1.4, -0.25, 1.4, 10),
        ('neck', 'r'): K((0, 0), (70, -0.015), (140, 0.008), (190, -0.01), (F, 0)),
        ('arm_n', 'r'): wave(F, 2, 0.03, 0.15, 0, 10),        # the claws flex
        ('arm_f', 'r'): wave(F, 2, -0.03, 0.55, 0, 10),
    })
    A['idle'] = dict(frames=F, loop=True, tracks=T)
    # attack: the near claw rakes down at the hunter. The blow at 20
    A['attack'] = dict(frames=52, tracks={
        (P, 'x'): K((0, 0), (12, 5, 'in'), (20, -14, 'out'), (32, -9), (52, 0)),
        ('spine', 'r'): K((0, 0), (12, 0.03, 'in'), (20, -0.05, 'out'), (34, -0.03), (52, 0)),
        ('neck', 'r'): K((0, 0), (12, 0.03), (20, -0.04, 'out'), (52, 0)),
        ('arm_n', 'r'): K((0, 0), (12, 0.1, 'in'), (20, -0.3, 'out'), (32, -0.22), (52, 0)),
        ('arm_f', 'r'): K((0, 0), (20, 0.05, 'out'), (52, 0)),
    })
    # heavy: both claws drawn back over his head, then brought down together. The blow at 38
    A['heavyAttack'] = dict(frames=78, tracks={
        (P, 'x'): K((0, 0), (26, 8, 'out'), (35, 8, 'in'), (38, -18, 'out'), (54, -12), (78, 0)),
        (P, 'y'): K((0, 0), (35, 0, 'in'), (38, 6, 'out'), (54, 3), (78, 0)),
        (P, 'sy'): K((0, 1), (26, 1.015, 'out'), (35, 1.016, 'in'), (38, 0.98, 'out'), (56, 0.992), (78, 1)),
        ('spine', 'r'): K((0, 0), (26, 0.06, 'out'), (35, 0.065, 'in'), (38, -0.08, 'out'), (56, -0.045), (78, 0)),
        ('neck', 'r'): K((0, 0), (26, 0.06), (38, -0.06, 'out'), (78, 0)),
        ('arm_n', 'r'): K((0, 0), (26, 0.14, 'out'), (35, 0.15, 'in'), (38, -0.34, 'out'), (54, -0.24), (78, 0)),
        ('arm_f', 'r'): K((0, 0), (26, -0.14, 'out'), (35, -0.15, 'in'), (38, 0.3, 'out'), (54, 0.2), (78, 0)),
    })
    # cast: the claws spread wide, the head thrown back (the scream)
    A['cast'] = dict(frames=66, tracks={
        (P, 'sy'): K((0, 1), (22, 1.016, 'out'), (44, 1.012), (66, 1)),
        ('spine', 'r'): K((0, 0), (22, 0.02, 'out'), (44, 0.015), (66, 0)),
        ('neck', 'r'): K((0, 0), (22, 0.08, 'out'), (44, 0.06), (66, 0)),
        ('arm_n', 'r'): K((0, 0), (22, -0.12, 'out'), (44, -0.1), (66, 0)),
        ('arm_f', 'r'): K((0, 0), (22, 0.12, 'out'), (44, 0.1), (66, 0)),
    })
    common_moves(A, {'arm_n': -0.2, 'arm_f': 0.2}, heavy=1.0, flat=True)
    # death (the end): he sags and folds, the claws drop, the char spreads over him. It holds
    d = {
        (P, 'x'): K((0, 0, 'out'), (8, 10), (46, 4), (96, 4)),
        (P, 'y'): K((0, 0), (10, 2, 'in'), (46, 34, 'out'), (58, 30), (96, 31)),
        (P, 'sy'): K((0, 1), (10, 1, 'in'), (46, 0.95, 'out'), (58, 0.955), (96, 0.952)),
        ('spine', 'r'): K((0, 0), (10, 0.04, 'in'), (46, -0.12, 'out'), (60, -0.1), (96, -0.105)),
        ('neck', 'r'): K((0, 0), (12, 0.06, 'in'), (46, -0.22, 'out'), (96, -0.2)),
        ('arm_n', 'r'): K((0, 0), (12, 0.05), (46, -0.4, 'out'), (96, -0.38)),
        ('arm_f', 'r'): K((0, 0), (12, -0.05), (46, 0.4, 'out'), (96, 0.38)),
        **{('img:dk_' + p, 'op'): K((0, 0), (10, 0, 'in'), (60, 1.0, 'out'), (96, 1.0)) for p in ('body', 'head')},
    }
    A['death'] = dict(frames=96, loop=False, tracks=d)
    for nm in [k for k in A if k != 'death']:
        for p in ('body', 'head'):
            A[nm]['tracks'].setdefault(('img:dk_' + p, 'op'), K((0, 0), (A[nm]['frames'], 0)))

    def burn(G, k):
        t = {}
        for i, p in enumerate(('body', 'head', 'arm_n', 'arm_f')):
            t.update(gl(p, flicker(G, 4 if G > 100 else 3, 0.12, 0.62 * k, 3.1 + i * 1.7)))
        return t
    A['burn'] = dict(frames=144, loop=True, layer='Glow', tracks=burn(144, 1.0))
    A['burn_fast'] = dict(frames=84, loop=True, layer='Glow', tracks=burn(84, 1.15))
    A['glow_still'] = still_of(A, 'burn')
    return A


def architect(burning=False):
    A = {}
    F = 240 if burning else 300
    T = dict(breath(F, 3 if burning else 2, 0.016 if burning else 0.014, 0.01))
    T.update({
        (P, 'y'): wave(F, 3 if burning else 2, 1.4, -0.25, 1.4, 10),
        ('neck', 'r'): K((0, 0), (90, -0.012), (170, 0.004), (F - 60, -0.008), (F, 0)),
        ('arm_n', 'r'): wave(F, 1, 0.012, 0.15, 0, 10),                      # the compass hand sways
        ('arm_f', 'r'): wave(F, 2 if burning else 1, -0.014, 0.4, 0, 10),
        **instruments(F, 1.3 if burning else 1.0, 2 if burning else 1),
    })
    if not burning:
        T[('tower', UP)] = bob(F, 2, 5, 0.1)                                   # the tower floats over the hand
        T[('tower', 'r')] = wave(F, 1, 0.03, 0.6, 0, 10)
    A['idle'] = dict(frames=F, loop=True, tracks=T)
    tw = (lambda keys: {('img:tower', 'sx'): K(*keys), ('img:tower', 'sy'): K(*keys), ('img:gl_tower', 'sx'): K(*keys), ('img:gl_tower', 'sy'): K(*keys)}) \
        if not burning else (lambda keys: {})
    # attack: the compass drawn back, then up and out at the hunter. The blow at frame 22
    A['attack'] = dict(frames=54, tracks={
        (P, 'x'): K((0, 0), (14, 5, 'in'), (22, -14, 'out'), (34, -9), (54, 0)),
        ('spine', 'r'): K((0, 0), (14, 0.04, 'in'), (22, -0.055, 'out'), (36, -0.03), (54, 0)),
        ('neck', 'r'): K((0, 0), (14, 0.02), (22, -0.04, 'out'), (54, 0)),
        ('arm_n', 'r'): K((0, 0), (14, -0.05, 'in'), (22, 0.13, 'out'), (34, 0.1), (54, 0)),   # small: a big swing bares the cape behind
        ('arm_f', 'r'): K((0, 0), (22, 0.04, 'out'), (54, 0)),
        ('tools_l', UP): K((0, 0), (22, -5, 'out'), (40, 2), (54, 0)),
        ('tools_r', UP): K((0, 0), (24, -5, 'out'), (42, 2), (54, 0)),
        ('pend', 'r'): K((0, 0), (24, 0.1, 'out'), (38, -0.05), (54, 0)),
    })
    # heavy: the raised hand comes over toward the hunter and the tower (Burning: the claw) is driven at him. Blow at 40
    A['heavyAttack'] = dict(frames=78, tracks={
        (P, 'x'): K((0, 0), (26, 8, 'out'), (37, 8, 'in'), (40, -18, 'out'), (54, -12), (78, 0)),
        (P, 'y'): K((0, 0), (37, 0, 'in'), (40, 6, 'out'), (54, 3), (78, 0)),
        (P, 'sy'): K((0, 1), (26, 1.012, 'out'), (37, 1.014, 'in'), (40, 0.98, 'out'), (56, 0.992), (78, 1)),
        ('spine', 'r'): K((0, 0), (26, 0.06, 'out'), (37, 0.065, 'in'), (40, -0.08, 'out'), (56, -0.045), (78, 0)),
        ('neck', 'r'): K((0, 0), (26, 0.04), (40, -0.06, 'out'), (78, 0)),
        ('arm_f', 'r'): K((0, 0), (26, 0.08, 'out'), (37, 0.09, 'in'), (40, -0.24, 'out'), (54, -0.16), (78, 0)),
        ('arm_n', 'r'): K((0, 0), (26, -0.03), (40, 0.07, 'out'), (78, 0)),
        **({('tower', UP): K((0, 0), (26, 14, 'out'), (40, -6, 'out'), (56, 2), (78, 0))} if not burning else {}),
        **tw([(0, 1), (26, 1.1, 'out'), (40, 1.24, 'out'), (56, 1.05), (78, 1)]),
        ('tools_l', UP): K((0, 0), (26, 8, 'out'), (40, -6, 'out'), (78, 0)),
        ('tools_r', UP): K((0, 0), (28, 8, 'out'), (42, -6, 'out'), (78, 0)),
        ('pend', 'r'): K((0, 0), (28, -0.1), (44, 0.14, 'out'), (60, -0.05), (78, 0)),
    })
    # cast: the raised hand lifts, the tower (Burning: the fire) rises and turns over it, his chin lifts; the ring rises
    A['cast'] = dict(frames=66, tracks={
        (P, 'x'): K((0, 0), (22, 3), (34, -6, 'out'), (66, 0)),
        (P, 'sy'): K((0, 1), (22, 1.012, 'out'), (42, 1.008), (66, 1)),
        ('spine', 'r'): K((0, 0), (22, 0.03, 'out'), (34, -0.03, 'out'), (66, 0)),
        ('neck', 'r'): K((0, 0), (22, 0.06, 'out'), (34, -0.03, 'out'), (66, 0)),
        ('arm_f', 'r'): K((0, 0), (22, -0.1, 'out'), (42, -0.08), (66, 0)),
        ('arm_n', 'r'): K((0, 0), (22, 0.06, 'out'), (42, 0.05), (66, 0)),
        **({('tower', UP): K((0, 0), (22, 20, 'out'), (44, 16), (66, 0)), ('tower', 'r'): K((0, 0), (22, 0.12, 'out'), (44, 0.08), (66, 0))} if not burning else {}),
        **tw([(0, 1), (22, 1.16, 'out'), (44, 1.1), (66, 1)]),
        ('tools_l', UP): K((0, 0), (22, 10, 'out'), (44, 8), (66, 0)),
        ('tools_r', UP): K((0, 0), (24, 10, 'out'), (46, 8), (66, 0)),
    })
    common_moves(A, {'arm_n': 0.3, 'arm_f': -0.3}, heavy=1.0, flat=True)
    for nm, k in (('hit', 1.0), ('crit', 1.6), ('guard', 0.5), ('brace', 0.5), ('taunt', 0.4)):
        add(A, nm, jolt(k, {'tools_l': 0.05, 'tools_r': -0.04, 'pend': 0.12}, A[nm]['frames']))
        if not burning:
            add(A, nm, {('tower', UP): K((0, 0), (6, -5 * k, 'out'), (18, 2 * k), (A[nm]['frames'], 0))})
    # death (Act I: he goes down, not out; Burning: the end): he sags, folds forward, the raised hand drops, the tower
    # (the ring) falls out of the air. It holds
    d = {
        (P, 'x'): K((0, 0, 'out'), (8, 10), (46, 4), (96, 4)),
        (P, 'y'): K((0, 0), (10, 2, 'in'), (46, 34, 'out'), (58, 30), (96, 31)),
        (P, 'sy'): K((0, 1), (10, 1, 'in'), (46, 0.95, 'out'), (58, 0.955), (96, 0.952)),
        ('spine', 'r'): K((0, 0), (10, 0.04, 'in'), (46, -0.12, 'out'), (60, -0.1), (96, -0.105)),
        ('neck', 'r'): K((0, 0), (12, 0.06, 'in'), (46, -0.22, 'out'), (96, -0.2)),
        ('arm_n', 'r'): K((0, 0), (46, -0.1, 'out'), (96, -0.09)),
        ('arm_f', 'r'): K((0, 0), (12, -0.04), (46, 0.34, 'out'), (96, 0.32)),
        ('tools_l', UP): K((0, 0), (16, 4), (56, -44, 'in'), (68, -38, 'out'), (96, -40)),
        ('tools_l', 'r'): K((0, 0), (56, 0.2, 'in'), (96, 0.18)),
        ('tools_r', UP): K((0, 0), (20, 4), (60, -40, 'in'), (72, -34, 'out'), (96, -36)),
        ('tools_r', 'r'): K((0, 0), (60, -0.16, 'in'), (96, -0.15)),
        ('pend', 'r'): K((0, 0), (40, 0.2), (66, -0.12, 'out'), (96, 0)),
    }
    if not burning:
        d[('tower', UP)] = K((0, 0), (14, 6), (50, -30, 'in'), (96, -32))
        d.update(tw([(0, 1), (50, 0.78, 'in'), (96, 0.78)]))
    else:
        d.update({('img:dk_' + p, 'op'): K((0, 0), (10, 0, 'in'), (60, 1.0, 'out'), (96, 1.0)) for p in ('body', 'head')})
    A['death'] = dict(frames=96, loop=False, tracks=d)
    if burning:
        for nm in [k for k in A if k != 'death']:
            for p in ('body', 'head'):
                A[nm]['tracks'].setdefault(('img:dk_' + p, 'op'), K((0, 0), (A[nm]['frames'], 0)))
    # the glow
    if not burning:
        G = 288
        t = {}
        t.update(gl('body', heat(G, [(70, 0.42), (150, 0.14), (214, 0.5)], 0.08)))     # the blueprint lines
        t.update(gl('tower', heat(G, [(48, 0.7), (120, 0.3), (190, 0.75), (250, 0.35)], 0.25)))
        t.update(gl('arm_n', heat(G, [(60, 0.55), (140, 0.2), (200, 0.6)], 0.12)))     # the compass point
        t.update(gl('arm_f', heat(G, [(60, 0.3), (196, 0.35)], 0.05)))
        t.update(gl('tools_l', heat(G, [(90, 0.35), (230, 0.3)], 0.04)))
        t.update(gl('tools_r', heat(G, [(120, 0.35), (250, 0.3)], 0.04)))
        t.update(gl('pend', heat(G, [(110, 0.35), (240, 0.3)], 0.04)))
        t.update(gl('head', heat(G, [(100, 0.45), (236, 0.5)], 0.1)))                 # the eyes
        A['glow'] = dict(frames=G, loop=True, layer='Glow', tracks=t)
        A['glow_still'] = still_of(A, 'glow')
    else:
        def burn(G, k):
            t = {}
            for i, p in enumerate(('body', 'head', 'arm_n', 'arm_f', 'tools_l', 'tools_r', 'pend')):
                t.update(gl(p, flicker(G, 4 if G > 100 else 3, 0.12, 0.62 * k, 3.1 + i * 1.7)))
            return t
        A['burn'] = dict(frames=144, loop=True, layer='Glow', tracks=burn(144, 1.0))
        A['burn_fast'] = dict(frames=84, loop=True, layer='Glow', tracks=burn(84, 1.15))
        A['glow_still'] = still_of(A, 'burn')
    return A


# ------------------------------------------------------------------------------------------------- the Foundry
def foundry():
    """W1570: the new painting. It never strikes: the bellows heave, the crucible rocks on its hook and pours, the arms
    hang heavy. Arm swings stay small (the body behind the near arm is painted in, not drawn)"""
    A = {}
    F = 300
    T = dict(breath(F, 2, 0.02, 0.012))                                      # the bellows: the chest heaves
    T.update({
        (P, 'y'): wave(F, 2, 1.4, -0.25, 1.4, 10),
        ('bucket', 'r'): wave(F, 1, 0.04, 0.2, 0, 10),                        # the crucible sways on its hook
        ('arm_n', 'r'): wave(F, 1, 0.01, 0.1, 0, 10),
        ('arm_f', 'r'): wave(F, 1, -0.01, 0.55, 0, 10),
        ('img:gl_pour', 'op'): [(f, 0.32 + 0.18 * math.sin(2 * math.pi * f / 30.0) * math.sin(2 * math.pi * f / 75.0), 'lin') for f in range(0, F, 6)] + [(F, 0.32, 'lin')],
    })
    A['idle'] = dict(frames=F, loop=True, tracks=T)
    # attack (it stokes, it never strikes): a pour, the crucible tipping, the stream flaring
    A['attack'] = dict(frames=66, tracks={
        ('spine', 'r'): K((0, 0), (14, 0.015, 'in'), (26, -0.02, 'out'), (46, -0.015), (66, 0)),
        ('bucket', 'r'): K((0, 0), (14, -0.05, 'in'), (26, 0.14, 'out'), (46, 0.11), (66, 0)),
        ('img:gl_pour', 'op'): K((0, 0.32), (26, 0.85, 'out'), (46, 0.75), (66, 0.32)),
        ('arm_n', 'r'): K((0, 0), (26, 0.03, 'out'), (66, 0)),
    })
    # heavy: a great pour, the whole machine leaning in, the near fist swinging at the hunter
    A['heavyAttack'] = dict(frames=80, tracks={
        (P, 'x'): K((0, 0), (28, 4, 'out'), (40, -10, 'out'), (56, -6), (80, 0)),
        (P, 'sy'): K((0, 1), (28, 1.012, 'out'), (40, 0.985, 'out'), (58, 0.995), (80, 1)),
        ('spine', 'r'): K((0, 0), (28, 0.03, 'out'), (40, -0.05, 'out'), (58, -0.03), (80, 0)),
        ('bucket', 'r'): K((0, 0), (28, -0.08, 'out'), (40, 0.2, 'out'), (60, 0.15), (80, 0)),
        ('img:gl_pour', 'op'): K((0, 0.32), (40, 1.0, 'out'), (60, 0.85), (80, 0.32)),
        ('arm_n', 'r'): K((0, 0), (28, -0.04, 'out'), (40, 0.07, 'out'), (56, 0.04), (80, 0)),
        ('arm_f', 'r'): K((0, 0), (28, -0.03, 'out'), (40, 0.05, 'out'), (80, 0)),
    })
    # cast (the stoke): one great heave of the bellows; it draws itself up, then lets it out
    A['cast'] = dict(frames=72, tracks={
        (P, 'sy'): K((0, 1), (26, 1.016, 'out'), (44, 1.014), (60, 0.994, 'out'), (72, 1)),
        ('spine', 'sx'): K((0, 1), (26, 1.045, 'out'), (44, 1.04), (60, 0.99, 'out'), (72, 1)),
        ('spine', 'sy'): K((0, 1), (26, 1.025, 'out'), (44, 1.022), (60, 0.995, 'out'), (72, 1)),
        ('bucket', 'r'): K((0, 0), (26, -0.06), (60, 0.06, 'out'), (72, 0)),
        ('arm_n', 'r'): K((0, 0), (26, -0.03, 'out'), (60, 0.02), (72, 0)),
        ('arm_f', 'r'): K((0, 0), (26, 0.03, 'out'), (60, -0.02), (72, 0)),
        ('img:gl_pour', 'op'): K((0, 0.32), (60, 0.7, 'out'), (72, 0.32)),
    })
    common_moves(A, {'arm_n': 0.05, 'arm_f': 0.05}, heavy=0.7, flat=True, head=0)
    for an in A.values():   # no neck on this one: it has no head of its own
        an['tracks'] = {k: v for k, v in an['tracks'].items() if k[0] != 'neck'}
    for nm in ('hit', 'crit', 'guard', 'brace', 'taunt', 'formChange'):
        add(A, nm, jolt(1.0, {'bucket': 0.08}, A[nm]['frames']))
    # death (Act I's end: his Foundry goes dark): the furnace and crucible burn out, the pour stops, it settles. Holds
    A['death'] = dict(frames=100, loop=False, tracks={
        (P, 'y'): K((0, 0), (12, 0, 'in'), (60, 18, 'out'), (100, 19)),
        (P, 'sy'): K((0, 1), (60, 0.975, 'out'), (100, 0.974)),
        ('spine', 'r'): K((0, 0), (12, 0.01, 'in'), (60, -0.04, 'out'), (100, -0.038)),
        ('bucket', 'r'): K((0, 0), (20, 0.03), (60, -0.12, 'out'), (80, 0.04), (100, 0)),
        ('arm_n', 'r'): K((0, 0), (60, -0.04, 'out'), (100, -0.035)),
        ('arm_f', 'r'): K((0, 0), (60, 0.04, 'out'), (100, 0.035)),
        ('img:pour', 'op'): K((0, 1), (20, 1, 'in'), (46, 0, 'out'), (100, 0)),
        ('img:gl_pour', 'op'): K((0, 0.32), (20, 0.2, 'in'), (40, 0, 'out'), (100, 0)),
        **{('img:dk_' + p, 'op'): K((0, 0), (14, 0, 'in'), (70, 1.0, 'out'), (100, 1.0)) for p in ('body', 'bucket')},
    })
    for nm in [k for k in A if k != 'death']:
        for p in ('body', 'bucket'):
            A[nm]['tracks'].setdefault(('img:dk_' + p, 'op'), K((0, 0), (A[nm]['frames'], 0)))
        A[nm]['tracks'].setdefault(('img:pour', 'op'), K((0, 1), (A[nm]['frames'], 1)))
        A[nm]['tracks'].setdefault(('img:gl_pour', 'op'), K((0, 0.32), (A[nm]['frames'], 0.32)))
    G = 240
    t = {}
    t.update(gl('body', flicker(G, 5, 0.12, 0.6, 1.3)))                       # the furnace
    t.update(gl('bucket', heat(G, [(50, 0.55), (120, 0.25), (180, 0.6)], 0.15)))
    t.update(gl('arm_n', heat(G, [(80, 0.3), (200, 0.32)], 0.04)))
    t.update(gl('arm_f', heat(G, [(110, 0.3), (220, 0.3)], 0.04)))
    A['glow'] = dict(frames=G, loop=True, layer='Glow', tracks=t)
    A['glow_still'] = still_of(A, 'glow')
    return A


# ------------------------------------------------------------------------------------------------- the Construct
def construct():
    A = {}
    F = 240
    T = dict(breath(F, 2, 0.024, 0.014))
    T.update({
        (P, 'y'): wave(F, 2, 1.8, -0.25, 1.8, 10),
        ('neck', 'r'): wave(F, 2, 0.014, 0.1, 0, 10),
        ('arm_n', 'r'): wave(F, 2, 0.006, 0.0, 0, 10),                        # the cleaver's weight (a long lever: small)
        ('arm_f', 'r'): wave(F, 2, -0.014, 0.0, 0, 10),
    })
    A['idle'] = dict(frames=F, loop=True, tracks=T)
    # attack (a cleave): the cleaver comes up and out, then chops down through. The blow at frame 22
    A['attack'] = dict(frames=54, tracks={
        (P, 'x'): K((0, 0), (14, 7, 'in'), (22, -20, 'out'), (34, -13), (54, 0)),
        ('spine', 'r'): K((0, 0), (14, 0.05, 'in'), (22, -0.07, 'out'), (36, -0.04), (54, 0)),
        ('neck', 'r'): K((0, 0), (14, 0.03), (22, -0.05, 'out'), (54, 0)),
        ('arm_n', 'r'): K((0, 0), (14, -0.06, 'in'), (22, 0.14, 'out'), (34, 0.09), (54, 0)),   # back, then out at the hunter
        ('arm_f', 'r'): K((0, 0), (14, -0.04), (22, 0.06, 'out'), (54, 0)),
    })
    # heavy: the cleaver high over the shoulder, a held breath, then down with the whole weight. The blow at frame 36
    A['heavyAttack'] = dict(frames=78, tracks={
        (P, 'x'): K((0, 0), (24, 6, 'out'), (33, 6, 'in'), (36, -16, 'out'), (50, -10), (78, 0)),
        (P, 'y'): K((0, 0), (24, -6, 'out'), (33, -7, 'in'), (36, 10, 'out'), (50, 6), (78, 0)),
        (P, 'sy'): K((0, 1), (24, 1.018, 'out'), (33, 1.02, 'in'), (36, 0.96, 'out'), (52, 0.985), (78, 1)),
        ('spine', 'r'): K((0, 0), (24, 0.06, 'out'), (36, -0.09, 'out'), (52, -0.05), (78, 0)),
        ('neck', 'r'): K((0, 0), (24, 0.05), (36, -0.06, 'out'), (78, 0)),
        ('arm_n', 'r'): K((0, 0), (24, -0.1, 'out'), (33, -0.105, 'in'), (36, 0.2, 'out'), (50, 0.12), (78, 0)),
        ('arm_f', 'r'): K((0, 0), (24, -0.08, 'out'), (36, 0.1, 'out'), (78, 0)),
    })
    A['cast'] = dict(frames=60, tracks={   # it draws itself up, the seams flaring
        (P, 'sy'): K((0, 1), (18, 1.02, 'out'), (44, 1.018), (60, 1)),
        ('spine', 'sx'): K((0, 1), (18, 1.03, 'out'), (44, 1.02), (60, 1)),
        ('neck', 'r'): K((0, 0), (18, 0.05, 'out'), (44, 0.04), (60, 0)),
        ('arm_n', 'r'): K((0, 0), (18, -0.03, 'out'), (44, -0.025), (60, 0)),
        ('arm_f', 'r'): K((0, 0), (18, -0.06, 'out'), (44, -0.05), (60, 0)),
    })
    common_moves(A, {'arm_n': 0.15, 'arm_f': 0.3}, heavy=1.0, flat=True)
    # death: it folds and crumbles (the game turns it to ash); `revive`: the next one stands up in its place
    A['death'] = dict(frames=90, loop=False, tracks={
        (P, 'x'): K((0, 0, 'out'), (8, 10), (44, 4), (90, 4)),
        (P, 'y'): K((0, 0), (8, -3, 'in'), (44, 30, 'out'), (90, 28)),
        (P, 'sy'): K((0, 1), (8, 1.01, 'in'), (44, 0.93, 'out'), (90, 0.935)),
        ('spine', 'r'): K((0, 0), (8, 0.04, 'in'), (44, -0.15, 'out'), (90, -0.14)),
        ('neck', 'r'): K((0, 0), (44, -0.22, 'out'), (90, -0.2)),
        ('arm_n', 'r'): K((0, 0), (44, -0.07, 'out'), (90, -0.065)),
        ('arm_f', 'r'): K((0, 0), (44, 0.12, 'out'), (90, 0.11)),
    })
    A['revive'] = revive_from(A['death'])
    G = 240
    t = {}
    t.update(gl('body', heat(G, [(60, 0.5), (120, 0.15), (182, 0.55)], 0.08)))   # with the breath
    t.update(gl('arm_n', heat(G, [(72, 0.5), (196, 0.55)], 0.1)))                # the cleaver's molten edge
    t.update(gl('arm_f', heat(G, [(84, 0.45), (208, 0.45)], 0.06)))
    t.update(gl('head', heat(G, [(96, 0.45), (220, 0.45)], 0.08)))
    A['glow'] = dict(frames=G, loop=True, layer='Glow', tracks=t)
    A['glow_still'] = still_of(A, 'glow')
    return A


# ------------------------------------------------------------------------------------------------- the Frame
def frame():
    A = {}
    F = 300
    T = dict(breath(F, 2, 0.01, 0.006))
    T.update({
        ('spine', 'r'): wave(F, 1, 0.008, 0.2, 0, 10),                       # it creaks from side to side
        # the long arms hang and swing, the forearm a beat behind the upper arm
        ('upper_n', 'r'): wave(F, 1, 0.014, 0.0, 0, 10),
        ('fore_n', 'r'): wave(F, 1, 0.018, -0.08, 0, 10),
        ('upper_f', 'r'): wave(F, 1, 0.012, 0.45, 0, 10),
        ('fore_f', 'r'): wave(F, 1, 0.016, 0.37, 0, 10),
    })
    T[('neck', UP)] = bob(F, 2, 4, 0.1)                                     # the halo floats
    A['idle'] = dict(frames=F, loop=True, tracks=T)
    # attack (a rake): the near claw swings back, then out and across at the hunter. The blow at frame 22
    A['attack'] = dict(frames=56, tracks={
        (P, 'x'): K((0, 0), (14, 6, 'in'), (22, -14, 'out'), (34, -9), (56, 0)),
        ('spine', 'r'): K((0, 0), (14, 0.04, 'in'), (22, -0.06, 'out'), (36, -0.03), (56, 0)),
        ('upper_n', 'r'): K((0, 0), (14, -0.06, 'in'), (22, 0.09, 'out'), (34, 0.06), (56, 0)),   # the claw is at the frame's edge
        ('fore_n', 'r'): K((0, 0), (16, -0.08, 'in'), (24, 0.1, 'out'), (36, 0.06), (56, 0)),
        ('upper_f', 'r'): K((0, 0), (22, 0.04, 'out'), (56, 0)),
    })
    # heavy: both arms come up and out, then down together. The blow at frame 40
    A['heavyAttack'] = dict(frames=80, tracks={
        (P, 'x'): K((0, 0), (28, 6, 'out'), (37, 6, 'in'), (40, -14, 'out'), (56, -9), (80, 0)),
        (P, 'sy'): K((0, 1), (28, 1.016, 'out'), (37, 1.018, 'in'), (40, 0.97, 'out'), (58, 0.99), (80, 1)),
        ('spine', 'r'): K((0, 0), (28, 0.05, 'out'), (40, -0.07, 'out'), (58, -0.04), (80, 0)),
        ('upper_n', 'r'): K((0, 0), (28, 0.1, 'out'), (37, 0.11, 'in'), (40, -0.08, 'out'), (56, -0.04), (80, 0)),
        ('fore_n', 'r'): K((0, 0), (30, 0.07, 'out'), (39, 0.08, 'in'), (42, -0.08, 'out'), (58, -0.03), (80, 0)),
        ('upper_f', 'r'): K((0, 0), (28, -0.2, 'out'), (37, -0.21, 'in'), (40, 0.08, 'out'), (56, 0.04), (80, 0)),
        ('fore_f', 'r'): K((0, 0), (30, -0.14, 'out'), (39, -0.15, 'in'), (42, 0.06, 'out'), (58, 0.03), (80, 0)),
    })
    A['cast'] = dict(frames=64, tracks={   # the arms open and the core flares (the glow); it straightens
        (P, 'sy'): K((0, 1), (20, 1.015, 'out'), (46, 1.012), (64, 1)),
        ('spine', 'r'): K((0, 0), (20, 0.03, 'out'), (46, 0.025), (64, 0)),
        ('upper_n', 'r'): K((0, 0), (20, 0.1, 'out'), (46, 0.08), (64, 0)),
        ('fore_n', 'r'): K((0, 0), (22, 0.06, 'out'), (46, 0.05), (64, 0)),
        ('upper_f', 'r'): K((0, 0), (20, -0.1, 'out'), (46, -0.08), (64, 0)),
        ('fore_f', 'r'): K((0, 0), (22, -0.06, 'out'), (46, -0.05), (64, 0)),
    })
    common_moves(A, {'upper_n': 0.35, 'upper_f': -0.4}, heavy=0.9, flat=True, head=0.5)   # the flame flinches
    for nm in ('hit', 'crit'):   # the forearms trail the blow
        k = A[nm]['tracks'][('upper_n', 'r')]
        last = k[-1][0]
        A[nm]['tracks'][('fore_n', 'r')] = [(min(f + 3, last - 1) if 0 < f < last else f, v * 0.8, e) for f, v, e in k]
        k = A[nm]['tracks'][('upper_f', 'r')]
        A[nm]['tracks'][('fore_f', 'r')] = [(min(f + 3, last - 1) if 0 < f < last else f, v * 0.8, e) for f, v, e in k]
    # death (knocked down; it gets up again with `revive`): it buckles where it stands, the arms hang dead
    A['death'] = dict(frames=90, loop=False, tracks={
        (P, 'x'): K((0, 0, 'out'), (8, 8), (44, 3), (90, 3)),
        (P, 'y'): K((0, 0), (8, -2, 'in'), (44, 46, 'out'), (56, 42), (90, 43)),
        (P, 'sy'): K((0, 1), (44, 0.95, 'out'), (90, 0.952)),
        ('spine', 'r'): K((0, 0), (8, 0.03, 'in'), (44, -0.13, 'out'), (90, -0.12)),
        ('upper_n', 'r'): K((0, 0), (44, -0.1, 'out'), (90, -0.09)),
        ('fore_n', 'r'): K((0, 0), (50, -0.08, 'out'), (90, -0.07)),
        ('upper_f', 'r'): K((0, 0), (44, 0.08, 'out'), (90, 0.075)),
        ('fore_f', 'r'): K((0, 0), (50, 0.06, 'out'), (90, 0.055)),
    })
    A['revive'] = revive_from(A['death'], 56)
    G = 240
    t = {}
    t.update(gl('body', heat(G, [(30, 0.6), (50, 0.3), (66, 0.5), (150, 0.6), (170, 0.3), (186, 0.5)], 0.15)))   # the core beats
    t.update(gl('halo', heat(G, [(50, 0.7), (130, 0.3), (190, 0.75)], 0.2)))
    t.update(gl('arm_n', heat(G, [(90, 0.3), (210, 0.3)], 0.04)))
    t.update(gl('arm_f', heat(G, [(110, 0.3), (230, 0.3)], 0.04)))
    A['glow'] = dict(frames=G, loop=True, layer='Glow', tracks=t)
    A['glow_still'] = still_of(A, 'glow')
    return A


# ------------------------------------------------------------------------------------------------- the Crowns
def siege():
    """W1570: the new painting. The cannon (far arm) is held up beside his head; up is -r on its bone, down is +r. The near
    fist hangs (+r swings it toward the hunter). No smoke in this painting: the mouth's heat is the glow"""
    A = {}
    F = 240
    T = dict(breath(F, 2, 0.022, 0.014))
    T.update({
        (P, 'y'): wave(F, 2, 1.6, -0.25, 1.6, 10),
        ('neck', 'r'): wave(F, 2, 0.012, 0.15, 0, 10),
        ('cannon', 'r'): wave(F, 2, 0.012, 0.0, 0, 10),                      # the cannon's weight with each breath
        ('arm_n', 'r'): wave(F, 1, 0.02, 0.3, 0, 10),                         # the fist swings a little
    })
    A['idle'] = dict(frames=F, loop=True, tracks=T)
    # attack: the near fist driven at the hunter, the cannon rocking back. The blow at frame 22
    A['attack'] = dict(frames=54, tracks={
        (P, 'x'): K((0, 0), (14, 7, 'in'), (22, -18, 'out'), (34, -11), (54, 0)),
        ('spine', 'r'): K((0, 0), (14, 0.05, 'in'), (22, -0.07, 'out'), (36, -0.035), (54, 0)),
        ('neck', 'r'): K((0, 0), (14, 0.03), (22, -0.05, 'out'), (54, 0)),
        ('arm_n', 'r'): K((0, 0), (14, -0.1, 'in'), (22, 0.32, 'out'), (34, 0.22), (54, 0)),
        ('cannon', 'r'): K((0, 0), (14, -0.04), (22, 0.06, 'out'), (54, 0)),
    })
    # heavy (the shot): he sets his feet and levels the cannon, a shake as it builds, then the shot: the recoil throws
    # the cannon up and him back. The shot at frame 40
    A['heavyAttack'] = dict(frames=82, tracks={
        (P, 'x'): K((0, 0), (24, -4, 'out'), (38, -4), (40, 14, 'out'), (56, 8), (82, 0)),
        (P, 'sy'): K((0, 1), (24, 0.99, 'out'), (38, 0.99), (40, 1.006, 'out'), (60, 1), (82, 1)),
        ('spine', 'r'): K((0, 0), (24, -0.02, 'out'), (38, -0.02), (40, 0.05, 'out'), (58, 0.02), (82, 0)),
        ('neck', 'r'): K((0, 0), (24, -0.02), (40, 0.05, 'out'), (82, 0)),
        ('cannon', 'r'): [(0, 0, 'io'), (24, 0.06, 'lin')] + [(24 + 2 * k, 0.06 + (0.008 if k % 2 else -0.008), 'lin') for k in range(1, 7)] + K((38, 0.06, 'in'), (40, -0.12, 'out'), (56, -0.05), (82, 0)),
        ('arm_n', 'r'): K((0, 0), (24, -0.04), (40, 0.08, 'out'), (82, 0)),
    })
    A['cast'] = dict(frames=60, tracks={   # he braces, the cannon lifts and its mouth swells with heat (the glow)
        (P, 'sy'): K((0, 1), (18, 0.99, 'out'), (44, 0.99), (60, 1)),
        ('spine', 'sx'): K((0, 1), (18, 1.025, 'out'), (44, 1.02), (60, 1)),
        ('neck', 'r'): K((0, 0), (18, 0.05, 'out'), (44, 0.04), (60, 0)),
        ('cannon', 'r'): K((0, 0), (18, -0.06, 'out'), (44, -0.05), (60, 0)),
        ('arm_n', 'r'): K((0, 0), (18, -0.06, 'out'), (44, -0.05), (60, 0)),
    })
    common_moves(A, {'arm_n': 0.3, 'cannon': 0.1}, heavy=1.0, flat=True)
    # death (the Crown breaks): he staggers back, the cannon's weight drags it down, the head drops. It holds
    A['death'] = dict(frames=96, loop=False, tracks={
        (P, 'x'): K((0, 0, 'out'), (10, 12), (46, 6), (96, 6)),
        (P, 'y'): K((0, 0), (10, 0, 'in'), (46, 26, 'out'), (96, 25)),
        (P, 'sy'): K((0, 1), (46, 0.95, 'out'), (96, 0.952)),
        ('spine', 'r'): K((0, 0), (10, 0.05, 'in'), (46, -0.1, 'out'), (96, -0.095)),
        ('neck', 'r'): K((0, 0), (46, -0.2, 'out'), (96, -0.19)),
        ('cannon', 'r'): K((0, 0), (14, -0.03), (46, 0.16, 'out'), (96, 0.15)),
        ('arm_n', 'r'): K((0, 0), (46, -0.08, 'out'), (96, -0.075)),
    })
    G = 200
    t = {}
    t.update(gl('cannon', heat(G, [(40, 0.75), (90, 0.35), (140, 0.85)], 0.25)))   # the mouth's heat
    t.update(gl('body', heat(G, [(70, 0.3), (170, 0.3)], 0.04)))
    t.update(gl('head', heat(G, [(60, 0.45), (160, 0.45)], 0.08)))
    A['glow'] = dict(frames=G, loop=True, layer='Glow', tracks=t)
    A['glow_still'] = still_of(A, 'glow')
    return A


def vault():
    A = {}
    F = 300
    T = dict(breath(F, 2, 0.012, 0.008))
    T.update({
        (P, 'y'): wave(F, 2, 1.2, -0.25, 1.2, 10),
        ('neck', 'r'): K((0, 0), (100, -0.01), (200, 0.005), (300, 0)),
        ('arm_n', 'r'): wave(F, 1, 0.008, 0.1, 0, 10),
        ('shield', 'r'): wave(F, 1, 0.005, 0.4, 0, 10),
        # the dial ticks round, a notch at a time, and winds back
        ('dial', 'r'): K((0, 0, 'hold'), (66, 0, 'out'), (74, 0.08, 'hold'), (140, 0.08, 'out'), (148, 0.16, 'hold'), (212, 0.16, 'out'),
                         (220, 0.24, 'hold'), (250, 0.24, 'io'), (292, 0, 'hold'), (300, 0)),
    })
    A['idle'] = dict(frames=F, loop=True, tracks=T)
    # attack (forcewave): a shield bash. The blow at frame 22
    A['attack'] = dict(frames=56, tracks={
        (P, 'x'): K((0, 0), (14, 6, 'in'), (22, -12, 'out'), (34, -8), (56, 0)),
        ('spine', 'r'): K((0, 0), (14, 0.04, 'in'), (22, -0.05, 'out'), (36, -0.025), (56, 0)),
        ('neck', 'r'): K((0, 0), (14, 0.02), (22, -0.03, 'out'), (56, 0)),
        ('shield', RIGHT): K((0, 0), (14, 8, 'in'), (22, -34, 'out'), (34, -24), (56, 0)),
        ('shield', 'r'): K((0, 0), (14, 0.02, 'in'), (22, -0.04, 'out'), (56, 0)),
        ('arm_n', 'r'): K((0, 0), (22, -0.04, 'out'), (56, 0)),
    })
    # heavy (unmake): the dial spins, the shield rises, and comes down on the hunter. The blow at frame 40
    A['heavyAttack'] = dict(frames=80, tracks={
        (P, 'x'): K((0, 0), (28, 4, 'out'), (40, -14, 'out'), (56, -9), (80, 0)),
        (P, 'sy'): K((0, 1), (28, 1.012, 'out'), (40, 0.98, 'out'), (58, 0.992), (80, 1)),
        ('spine', 'r'): K((0, 0), (28, 0.04, 'out'), (40, -0.06, 'out'), (58, -0.03), (80, 0)),
        ('neck', 'r'): K((0, 0), (28, 0.03), (40, -0.04, 'out'), (80, 0)),
        ('shield', UP): K((0, 0), (28, 22, 'out'), (37, 24, 'in'), (40, -6, 'out'), (56, -3), (80, 0)),
        ('shield', RIGHT): K((0, 0), (28, -6, 'out'), (40, -30, 'out'), (56, -20), (80, 0)),
        ('shield', 'r'): K((0, 0), (28, 0.03, 'out'), (40, -0.05, 'out'), (80, 0)),
        ('dial', 'r'): K((0, 0), (32, 1.05, 'out'), (60, 1.05), (80, 0)),
    })
    # cast (manaward): the shield comes up across him, the dial turns, steady
    A['cast'] = dict(frames=66, tracks={
        (P, 'sy'): K((0, 1), (20, 0.99, 'out'), (48, 0.99), (66, 1)),
        ('spine', 'r'): K((0, 0), (20, 0.02, 'out'), (48, 0.02), (66, 0)),
        ('neck', 'r'): K((0, 0), (20, 0.03, 'out'), (48, 0.03), (66, 0)),
        ('shield', RIGHT): K((0, 0), (20, -16, 'out'), (48, -14), (66, 0)),
        ('shield', UP): K((0, 0), (20, 10, 'out'), (48, 9), (66, 0)),
        ('dial', 'r'): K((0, 0), (24, 0.5, 'out'), (50, 0.5), (66, 0)),
    })
    common_moves(A, {'arm_n': 0.25}, heavy=0.8, flat=True)
    # guard: the shield across his front, and he sinks behind it
    A['guard'] = dict(frames=40, tracks={
        (P, 'y'): K((0, 0, 'out'), (8, 6), (28, 6), (40, 0)),
        (P, 'sy'): K((0, 1, 'out'), (8, 0.985), (28, 0.985), (40, 1)),
        ('spine', 'r'): K((0, 0, 'out'), (8, 0.02), (28, 0.02), (40, 0)),
        ('neck', 'r'): K((0, 0, 'out'), (8, 0.05), (28, 0.05), (40, 0)),
        ('shield', RIGHT): K((0, 0, 'out'), (8, -22), (28, -21), (40, 0)),
        ('shield', 'r'): K((0, 0, 'out'), (8, -0.02), (28, -0.02), (40, 0)),
        ('arm_n', 'r'): K((0, 0, 'out'), (8, -0.05), (28, -0.05), (40, 0)),
    })
    for nm, k in (('hit', 1.0), ('crit', 1.6), ('brace', -0.6)):
        add(A, nm, {('shield', RIGHT): K((0, 0, 'out'), (5, 6 * k), (16, -2 * k), (A[nm]['frames'], 0))})
    A['death'] = dict(frames=96, loop=False, tracks={   # the Crown breaks: the shield drops away, he sags
        (P, 'x'): K((0, 0, 'out'), (8, 8), (46, 4), (96, 4)),
        (P, 'y'): K((0, 0), (10, 0, 'in'), (46, 26, 'out'), (96, 25)),
        (P, 'sy'): K((0, 1), (46, 0.955, 'out'), (96, 0.956)),
        ('spine', 'r'): K((0, 0), (10, 0.03, 'in'), (46, -0.09, 'out'), (96, -0.085)),
        ('neck', 'r'): K((0, 0), (46, -0.18, 'out'), (96, -0.17)),
        ('arm_n', 'r'): K((0, 0), (46, -0.06, 'out'), (96, -0.055)),
        ('shield', UP): K((0, 0), (14, 4), (52, -40, 'in'), (62, -34, 'out'), (96, -36)),
        ('shield', 'r'): K((0, 0), (52, 0.07, 'in'), (96, 0.065)),
        ('dial', 'r'): K((0, 0), (60, -0.4, 'out'), (96, -0.4)),
    })
    G = 288
    t = {}
    t.update(gl('shield', heat(G, [(70, 0.5), (150, 0.18), (214, 0.55)], 0.1)))   # the blueprint on the shield
    t.update(gl('body', heat(G, [(90, 0.3), (230, 0.3)], 0.04)))
    t.update(gl('head', heat(G, [(110, 0.45), (250, 0.45)], 0.08)))
    A['glow'] = dict(frames=G, loop=True, layer='Glow', tracks=t)
    A['glow_still'] = still_of(A, 'glow')
    return A


def oracle():
    """W1570: the new painting. He stands; the circles float over his palms (each drifts, bobs and turns on its own
    rhythm) and carry his spells: the near one thrust at the hunter, both for the heavy"""
    A = {}
    F = 300
    T = dict(breath(F, 2, 0.01, 0.008))
    T.update({
        (P, 'y'): wave(F, 2, 1.2, -0.25, 1.2, 10),
        ('spine', 'r'): wave(F, 1, 0.006, 0.3, 0, 10),
        ('neck', 'r'): K((0, 0), (90, -0.012), (190, 0.006), (300, 0)),
        ('hand_l', 'r'): wave(F, 1, 0.03, 0.1, 0, 10),
        ('hand_r', 'r'): wave(F, 1, -0.03, 0.55, 0, 10),
        ('ring_l', UP): bob(F, 2, 6, 0.0),
        ('ring_l', 'r'): wave(F, 1, 0.12, 0.2, 0, 10),
        ('ring_r', UP): bob(F, 2, 6, 0.45),
        ('ring_r', 'r'): wave(F, 1, -0.12, 0.7, 0, 10),
    })
    A['idle'] = dict(frames=F, loop=True, tracks=T)
    # attack (arcanebolt): the near circle flung at the hunter and called back. The blow at frame 20
    A['attack'] = dict(frames=54, tracks={
        (P, 'x'): K((0, 0), (12, 5, 'in'), (20, -10, 'out'), (32, -6), (54, 0)),
        ('spine', 'r'): K((0, 0), (12, 0.03, 'in'), (20, -0.04, 'out'), (34, -0.02), (54, 0)),
        ('neck', 'r'): K((0, 0), (12, 0.02), (20, -0.03, 'out'), (54, 0)),
        ('ring_l', RIGHT): K((0, 0), (12, 8, 'in'), (20, -40, 'out'), (32, -30), (54, 0)),
        ('ring_l', 'r'): K((0, 0), (20, -1.2, 'out'), (54, 0)),
        ('hand_l', 'r'): K((0, 0), (12, -0.05, 'in'), (20, 0.1, 'out'), (54, 0)),
        ('hand_r', 'r'): K((0, 0), (20, 0.04, 'out'), (54, 0)),
    })
    # heavy (oathstrike): both circles drawn up, then driven at the hunter together. The blow at frame 38
    A['heavyAttack'] = dict(frames=78, tracks={
        (P, 'x'): K((0, 0), (26, 6, 'out'), (38, -14, 'out'), (54, -9), (78, 0)),
        (P, 'sy'): K((0, 1), (26, 1.014, 'out'), (38, 0.985, 'out'), (56, 0.995), (78, 1)),
        ('spine', 'r'): K((0, 0), (26, 0.04, 'out'), (38, -0.06, 'out'), (56, -0.03), (78, 0)),
        ('neck', 'r'): K((0, 0), (26, 0.04), (38, -0.05, 'out'), (78, 0)),
        ('ring_l', UP): K((0, 0), (26, 24, 'out'), (38, -4, 'out'), (78, 0)),
        ('ring_l', RIGHT): K((0, 0), (26, 6, 'out'), (38, -44, 'out'), (54, -30), (78, 0)),
        ('ring_r', UP): K((0, 0), (26, 24, 'out'), (38, -4, 'out'), (78, 0)),
        ('ring_r', RIGHT): K((0, 0), (26, 6, 'out'), (38, -60, 'out'), (54, -40), (78, 0)),
        ('ring_r', 'r'): K((0, 0), (38, 1.4, 'out'), (78, 0)),
        ('hand_l', 'r'): K((0, 0), (26, -0.08, 'out'), (38, 0.1, 'out'), (78, 0)),
        ('hand_r', 'r'): K((0, 0), (26, 0.08, 'out'), (38, -0.1, 'out'), (78, 0)),
    })
    # cast: the circles lift and open out, the head goes back (the third eye)
    A['cast'] = dict(frames=66, tracks={
        (P, 'sy'): K((0, 1), (22, 1.016, 'out'), (46, 1.012), (66, 1)),
        ('spine', 'r'): K((0, 0), (22, 0.02, 'out'), (46, 0.02), (66, 0)),
        ('neck', 'r'): K((0, 0), (22, 0.06, 'out'), (46, 0.05), (66, 0)),
        ('ring_l', UP): K((0, 0), (22, 30, 'out'), (46, 26), (66, 0)),
        ('ring_l', 'r'): K((0, 0), (46, 2.0, 'out'), (66, 0)),
        ('ring_r', UP): K((0, 0), (22, 30, 'out'), (46, 26), (66, 0)),
        ('ring_r', 'r'): K((0, 0), (46, -2.0, 'out'), (66, 0)),
        ('hand_l', 'r'): K((0, 0), (22, 0.08, 'out'), (46, 0.06), (66, 0)),
        ('hand_r', 'r'): K((0, 0), (22, -0.08, 'out'), (46, -0.06), (66, 0)),
    })
    common_moves(A, {'hand_l': 0.1, 'hand_r': -0.1}, heavy=1.0, flat=True)
    for nm, k in (('hit', 1.0), ('crit', 1.6), ('taunt', 0.6)):
        for i, rg in enumerate(('ring_l', 'ring_r')):
            add(A, nm, {(rg, RIGHT): K((0, 0, 'out'), (5 + i, 10 * k), (18 + i, -3 * k), (A[nm]['frames'], 0))})
    # death (the Crown breaks): he sags and folds; the circles fall and go out. It holds
    A['death'] = dict(frames=96, loop=False, tracks={
        (P, 'x'): K((0, 0, 'out'), (8, 8), (40, 5), (96, 5)),
        (P, 'y'): K((0, 0), (10, -2, 'in'), (44, 26, 'out'), (56, 22), (96, 23)),
        (P, 'sy'): K((0, 1), (44, 0.95, 'out'), (56, 0.96), (96, 0.958)),
        ('spine', 'r'): K((0, 0), (10, 0.03, 'in'), (44, -0.1, 'out'), (96, -0.09)),
        ('neck', 'r'): K((0, 0), (44, -0.2, 'out'), (96, -0.19)),
        ('hand_l', 'r'): K((0, 0), (44, -0.2, 'out'), (96, -0.19)),
        ('hand_r', 'r'): K((0, 0), (44, 0.2, 'out'), (96, 0.19)),
        ('ring_l', UP): K((0, 0), (8, 4), (50, -70, 'in'), (96, -70)),
        ('ring_l', 'r'): K((0, 0), (50, 0.6, 'in'), (96, 0.6)),
        ('ring_r', UP): K((0, 0), (11, 4), (54, -70, 'in'), (96, -70)),
        ('ring_r', 'r'): K((0, 0), (54, -0.6, 'in'), (96, -0.6)),
        **{('img:' + n, 'op'): K((0, 1), (40, 1, 'in'), (60, 0, 'out'), (96, 0)) for n in ('ring_l', 'ring_r')},
    })
    for nm in [k for k in A if k != 'death']:
        for n in ('ring_l', 'ring_r'):
            A[nm]['tracks'].setdefault(('img:' + n, 'op'), K((0, 1), (A[nm]['frames'], 1)))
    G = 240
    t = {}
    t.update(gl('ring_l', heat(G, [(50, 0.7), (110, 0.3), (170, 0.75)], 0.2)))
    t.update(gl('ring_r', heat(G, [(80, 0.7), (140, 0.3), (200, 0.7)], 0.2)))
    t.update(gl('body', heat(G, [(60, 0.5), (130, 0.15), (190, 0.55)], 0.1)))     # the orbs on his robe
    t.update(gl('head', heat(G, [(100, 0.55), (220, 0.5)], 0.1)))                 # the third eye
    A['glow'] = dict(frames=G, loop=True, layer='Glow', tracks=t)
    A['glow_still'] = still_of(A, 'glow')
    return A


def reliquary():
    """W1570: the new painting. The chest held out on his near hand rises and settles, the swirl inside breathes; the
    far hand beckons. No charms in this painting"""
    A = {}
    F = 300
    T = dict(breath(F, 2, 0.014, 0.01))
    T.update({
        (P, 'y'): wave(F, 2, 1.4, -0.25, 1.4, 10),
        ('neck', 'r'): K((0, 0), (90, -0.012), (170, 0.004), (240, -0.008), (300, 0)),
        ('arm_f', 'r'): wave(F, 1, -0.03, 0.2, 0, 10),                         # the open hand, beckoning
        ('chest', UP): bob(F, 2, 3, 0.1),                                        # the chest held out, rising and settling
        ('chest', 'r'): wave(F, 1, 0.01, 0.5, 0, 10),
    })
    A['idle'] = dict(frames=F, loop=True, tracks=T)
    # attack: a flick of the open far hand at the hunter. The blow at frame 20
    A['attack'] = dict(frames=52, tracks={
        (P, 'x'): K((0, 0), (12, 5, 'in'), (20, -10, 'out'), (32, -6), (52, 0)),
        ('spine', 'r'): K((0, 0), (12, 0.03, 'in'), (20, -0.045, 'out'), (34, -0.02), (52, 0)),
        ('neck', 'r'): K((0, 0), (12, 0.02), (20, -0.03, 'out'), (52, 0)),
        ('arm_f', 'r'): K((0, 0), (12, 0.12, 'in'), (20, -0.2, 'out'), (32, -0.12), (52, 0)),
        ('chest', 'r'): K((0, 0), (20, 0.03, 'out'), (52, 0)),
    })
    # heavy: the open chest thrust at the hunter (what is inside comes out). The blow at frame 38
    A['heavyAttack'] = dict(frames=78, tracks={
        (P, 'x'): K((0, 0), (26, 6, 'out'), (38, -14, 'out'), (54, -9), (78, 0)),
        (P, 'sy'): K((0, 1), (26, 1.01, 'out'), (38, 0.985, 'out'), (56, 0.995), (78, 1)),
        ('spine', 'r'): K((0, 0), (26, 0.04, 'out'), (38, -0.06, 'out'), (56, -0.03), (78, 0)),
        ('neck', 'r'): K((0, 0), (26, 0.03), (38, -0.04, 'out'), (78, 0)),
        ('chest', RIGHT): K((0, 0), (26, 6, 'out'), (38, -22, 'out'), (54, -14), (78, 0)),
        ('chest', UP): K((0, 0), (26, 8, 'out'), (38, -2, 'out'), (78, 0)),
        ('chest', 'r'): K((0, 0), (26, 0.04, 'out'), (38, -0.08, 'out'), (56, -0.04), (78, 0)),
        ('arm_f', 'r'): K((0, 0), (26, 0.06), (38, -0.08, 'out'), (78, 0)),
    })
    # cast: the chest raised before him, tipped toward the hunter
    A['cast'] = dict(frames=66, tracks={
        (P, 'sy'): K((0, 1), (22, 1.01, 'out'), (46, 1.008), (66, 1)),
        ('spine', 'r'): K((0, 0), (22, 0.02, 'out'), (46, 0.015), (66, 0)),
        ('neck', 'r'): K((0, 0), (22, 0.04, 'out'), (46, 0.03), (66, 0)),
        ('chest', UP): K((0, 0), (22, 16, 'out'), (46, 14), (66, 0)),
        ('chest', 'r'): K((0, 0), (22, -0.06, 'out'), (46, -0.05), (66, 0)),
        ('arm_f', 'r'): K((0, 0), (22, -0.1, 'out'), (46, -0.08), (66, 0)),
    })
    common_moves(A, {'arm_f': -0.25}, heavy=1.0, flat=True)
    for nm, k in (('hit', 1.0), ('crit', 1.6), ('guard', 0.4), ('brace', 0.4), ('taunt', 0.4)):
        add(A, nm, {('chest', 'r'): K((0, 0, 'out'), (5, 0.025 * k), (16, -0.01 * k), (A[nm]['frames'], 0))})
    A['death'] = dict(frames=96, loop=False, tracks={   # the Crown breaks: he sags, the chest sinks in his hand
        (P, 'x'): K((0, 0, 'out'), (8, 10), (46, 4), (96, 4)),
        (P, 'y'): K((0, 0), (10, 2, 'in'), (46, 30, 'out'), (96, 29)),
        (P, 'sy'): K((0, 1), (46, 0.955, 'out'), (96, 0.956)),
        ('spine', 'r'): K((0, 0), (10, 0.04, 'in'), (46, -0.1, 'out'), (96, -0.095)),
        ('neck', 'r'): K((0, 0), (12, 0.03, 'in'), (46, -0.1, 'out'), (96, -0.095)),
        ('arm_f', 'r'): K((0, 0), (46, 0.25, 'out'), (96, 0.24)),
        ('chest', UP): K((0, 0), (46, -10, 'out'), (96, -9)),   # small: the robe behind it is painted in
        ('chest', 'r'): K((0, 0), (46, 0.015, 'out'), (96, 0.012)),
    })
    G = 240
    t = {}
    t.update(gl('chest', heat(G, [(40, 0.75), (100, 0.35), (160, 0.8), (210, 0.4)], 0.25)))   # the swirl breathes
    t.update(gl('body', heat(G, [(80, 0.4), (150, 0.12), (204, 0.45)], 0.06)))
    t.update(gl('head', heat(G, [(100, 0.45), (226, 0.45)], 0.08)))
    A['glow'] = dict(frames=G, loop=True, layer='Glow', tracks=t)
    A['glow_still'] = still_of(A, 'glow')
    return A


ANIMS = {'boss_105': architect_v3, 'boss_105_burning': burning_v3, 'boss_105_foundry': foundry,
         'boss_105_construct': construct, 'boss_105_frame': frame, 'boss_105_siege': siege, 'boss_105_vault': vault,
         'boss_105_oracle': oracle, 'boss_105_reliquary': reliquary}


def anims(cid):
    A = ANIMS[cid]()
    flatten(A, FIG_H[cid])   # W1570: the new Oracle stands too: no foot line moves
    return A
