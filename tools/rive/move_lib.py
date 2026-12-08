"""Shared animation pieces for the Ascent's foe rigs (foe_rigs.py), for build_rig.py.

Every foe rig has the same skeleton names, so one library animates them all:
  legs (feet -> hips, a root), spine (hips -> chest), neck (-> the top of the head)
  upper_n / fore_n: the near arm (on the left, toward the hunter); upper_f / fore_f: the far arm
  the node "pose": the whole figure, pivoting at the feet (x / y move him, sx / sy squash and stretch him)
plus what a foe has of its own (a cape chain, a shield, a raised leg), passed in as extra tracks.

Directions (every foe stands on the right and faces the hunter on the left):
  * a bone pointing up (spine, neck): -r leans its top toward the hunter
  * a bone pointing down (an arm hanging, a cape): +r swings its end toward the hunter
  * a bone pointing left (an arm held out toward the hunter): +r raises its end, -r lowers it
  * pose x < 0 moves him toward the hunter; pose y > 0 sinks him
Every move starts and ends at rest, so any state can cut to any other. 60 fps.
"""


def K(*keys, e='io'):
    """K((frame, value), (frame, value, ease), ...): a track; the ease names the curve from that key to the next"""
    return [(k[0], k[1], k[2] if len(k) > 2 else e) for k in keys]


def shake(t0, t1, amp0, amp1, every=3, end=0):
    out, f, s = [(0, 0, 'lin')] if t0 > 0 else [], t0, 1
    while f < t1:
        a = amp0 + (amp1 - amp0) * (f - t0) / max(1, t1 - t0)
        out.append((f, s * a, 'lin')); s = -s; f += every
    out.append((t1, end, 'io'))
    return out


def sc(keys, k):
    """a track's values times k (one shape, a different size per foe)"""
    return [(f, v * k, e) for f, v, e in keys]


def chain(names, keys, amps, delay=2):
    """the same swing down a chain (a cape), each link a little bigger and a little later"""
    last = keys[-1][0]
    out = {}
    for i, n in enumerate(names):
        out[(n, 'r')] = [(f + (delay * i if 0 < f < last - delay * len(names) else 0), v * amps[i], e) for f, v, e in keys]
    return out


P = 'node:pose'


def common(cape=(), cape_amps=(1, 1.6), heavy=1.0, arms=('upper_n', 'upper_f'), arm_k=(1.0, 1.0)):
    """idle, hit, crit, guard, formChange, death: the same for every foe, sized by `heavy` (a big body moves less)"""
    h = heavy
    cp = lambda keys: chain(cape, K(*keys), cape_amps) if cape else {}
    n, f = arms
    kn, kf = arm_k
    A = {}
    A['idle'] = dict(frames=150, loop=True, tracks={
        ('spine', 'sx'): K((0, 1), (75, 1 + 0.012 * h), (150, 1)),
        ('spine', 'sy'): K((0, 1), (75, 1 + 0.008 * h), (150, 1)),
        ('spine', 'r'): K((0, 0), (75, 0.006), (150, 0)),
        ('neck', 'r'): K((0, 0), (85, -0.015), (150, 0)),
        (n, 'r'): sc(K((0, 0), (75, 0.02), (150, 0)), kn),
        (f, 'r'): sc(K((0, 0), (80, -0.02), (150, 0)), kf),
        **cp([(0, 0), (70, 0.03), (150, 0)]),
    })
    A['hit'] = dict(frames=20, tracks={
        (P, 'x'): K((0, 0, 'out'), (4, 14 * h), (11, 4 * h), (20, 0)),
        ('spine', 'r'): K((0, 0, 'out'), (4, 0.08), (20, 0)),
        ('neck', 'r'): K((0, 0, 'out'), (3, 0.12), (12, -0.02), (20, 0)),
        (n, 'r'): sc(K((0, 0, 'out'), (5, -0.1), (20, 0)), kn),
        (f, 'r'): sc(K((0, 0, 'out'), (5, 0.08), (20, 0)), kf),
        **cp([(0, 0), (5, 0.08, 'out'), (12, -0.03), (20, 0)]),
    })
    A['crit'] = dict(frames=32, tracks={
        (P, 'x'): K((0, 0, 'out'), (5, 28 * h), (15, 8 * h), (32, 0)),
        (P, 'y'): K((0, 0, 'out'), (5, 6), (32, 0)),
        (P, 'sx'): K((0, 1, 'out'), (4, 0.97), (13, 1.01), (32, 1)),
        ('spine', 'r'): K((0, 0, 'out'), (5, 0.16), (17, 0.03), (32, 0)),
        ('neck', 'r'): K((0, 0, 'out'), (4, 0.22), (15, -0.03), (32, 0)),
        (n, 'r'): sc(K((0, 0, 'out'), (6, -0.22), (17, 0.05), (32, 0)), kn),
        (f, 'r'): sc(K((0, 0, 'out'), (6, 0.16), (32, 0)), kf),
        **cp([(0, 0), (6, 0.14, 'out'), (16, -0.06), (32, 0)]),
    })
    A['guard'] = dict(frames=24, tracks={
        (P, 'sy'): K((0, 1, 'out'), (5, 0.975), (15, 0.975), (24, 1)),
        (P, 'y'): K((0, 0, 'out'), (5, 4), (15, 4), (24, 0)),
        ('spine', 'r'): K((0, 0, 'out'), (5, 0.04), (15, 0.04), (24, 0)),
        ('neck', 'r'): K((0, 0, 'out'), (5, 0.06), (15, 0.06), (24, 0)),
        (n, 'r'): sc(K((0, 0, 'out'), (5, 0.18), (15, 0.18), (24, 0)), kn),
        (f, 'r'): sc(K((0, 0, 'out'), (5, 0.14), (15, 0.14), (24, 0)), kf),
    })
    A['formChange'] = dict(frames=40, tracks={
        (P, 'x'): shake(0, 34, 1, 4, every=2),
        ('spine', 'sx'): K((0, 1), (20, 1.04), (40, 1)),
    })
    # the fall: he sags, folds at the hips and his head drops; it holds there (the game fades him out)
    A['death'] = dict(frames=80, loop=False, tracks={
        (P, 'x'): K((0, 0, 'out'), (8, 12 * h), (40, 6 * h), (80, 6 * h)),
        (P, 'y'): K((0, 0), (10, -4, 'in'), (44, 26, 'out'), (54, 22), (80, 24)),
        (P, 'sy'): K((0, 1), (10, 1.01, 'in'), (44, 0.9, 'out'), (54, 0.915), (80, 0.91)),
        ('spine', 'r'): K((0, 0), (10, 0.06, 'in'), (44, -0.2, 'out'), (54, -0.17), (80, -0.18)),
        ('neck', 'r'): K((0, 0), (12, 0.08, 'in'), (44, -0.34, 'out'), (80, -0.32)),
        (n, 'r'): sc(K((0, 0), (12, -0.08, 'in'), (44, 0.12, 'out'), (80, 0.1)), kn),
        (f, 'r'): sc(K((0, 0), (12, 0.06, 'in'), (44, 0.14, 'out'), (80, 0.12)), kf),
        **cp([(0, 0), (20, -0.05), (46, 0.06, 'out'), (80, 0.04)]),
    })
    return A


def lunge(t0, t1, back, fwd, end):
    """pose x: a step back to load (t0), the drive toward the hunter (t1), home by `end`"""
    return K((0, 0), (t0, back, 'in'), (t1, -fwd, 'out'), (t1 + 8, -fwd * 0.75), (end, 0))


def plain(A, attack, heavy, cast):
    """the plain triggers (a move the rig has no animation of its own for) borrow its own moves"""
    A['attack'] = dict(A[attack])
    A['heavyAttack'] = dict(A[heavy])
    A['cast'] = dict(A[cast])
    return A
