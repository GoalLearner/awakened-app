"""Writes the co-op pact streak flame (the hero flame of the Pact Flames screen) as an RML project for the Rive CLI, the
same scripted route as the reward rigs (build_reward_rigs.py, whose Doc / Anim / write_anims it reuses).

    py -3.12 tools/rive/build_flame.py                          -> assets/rive-src/flame/rig/
    py -3.12 tools/rive/build_flame.py --preview play_4 --out <dir>
        a copy whose state machine enters one state on load (the CLI can capture that; it cannot fire triggers)

Then, in the rig folder:  rive . --verify   /   rive . --screenshot=x.png --advance=90

flame  (artboard 256 x 352 = the app's SVG viewBox 0 0 64 88 at 4x; the flame fills it exactly as the SVG does)
  state machine "Flame"
  number  tier     0 SPARK, 1 KINDLING, 2 FLAME, 3 BLAZE, 4 INFERNO (rounded; below 0 reads as 0, above 4 as 4)
  bool    risk     the streak is at risk: `play` gutters down to the AT RISK look; `tierUp` comes back to it
  trigger play     an ember at the base rises into the flame, sways and settles (0.8 s SPARK .. 1.4 s INFERNO);
                   with risk it then flickers down three times and rests on the AT RISK look (1.8 s)
  trigger tierUp   from the resting flame: a bright swell and a burst of embers, back to rest (1.0 s)
  event   settled  the flame is at rest, matching the app's static SVG (safe or AT RISK) pixel for pixel
  No loops: every path plays once and rests (one-frame rest states), so the app can swap back to its SVG.

The heart of it is vertex animation of the SVG's own path: every pose is the SVG's control points pushed through one
bend (the tip leans, the middle bows the other way, the side tongues lift in turn), computed here and keyed per
vertex, so the rest pose is the SVG's exact geometry.
"""
import argparse, math, os, random, re, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_reward_rigs as R   # noqa: E402  (Doc, Anim, write_anims, fmt, node_open, EASE)
from build_reward_rigs import Doc, Anim, write_anims, fmt, node_open   # noqa: E402

ROOT = R.ROOT
R.EASE.update({'soft': (0.33, 0, 0.3, 1), 'rise': (0.12, 0.7, 0.32, 1)})

W, H = 256, 352
SCALE = 4.0                       # viewBox units -> artboard pixels
BASE = (32.0, 83.0)               # the flame's base in viewBox units: every scale pivots here
FLAME_H = 78.0                    # base (y 83) to tip (y 5)
TOP_ROOM = 4.2                    # how far (viewBox units) a pose may lift the tip; the artboard's top is 5 above it

# the app's SVG, as (point, in-handle, out-handle) per vertex, viewBox units
OUTER_D = 'M32 5 C 29 20 18 25 18 41 C 15 38 13 33 13 28 C 7 38 6 53 11 64 C 16 76 24 83 32 83 C 40 83 48 76 53 64 C 58 53 57 38 51 28 C 51 33 49 38 46 41 C 46 25 35 20 32 5 Z'
INNER_D = 'M32 33 C 30 43 25 47 25 57 C 25 68 29 77 32 78 C 35 77 39 68 39 57 C 39 47 34 43 32 33 Z'
TONGUES = ((13.0, 28.0), (51.0, 28.0))   # the two side tongues' tips (left, right)

# the palettes (ARGB): the SVG's own gradients, bottom stop first
SAFE = dict(o=('FFFFD574', 'FFFF8A3C', 'FFE2531C'), mid=0.5, i=('FFFFF6D5', 'FFFFD574'), core=0.92)
RISK = dict(o=('FFFFB98A', 'FFE2531C', 'FF7A2A14'), mid=0.55, i=('FFFFF6D5', 'FFFFD574'), core=0.4)
HOT = dict(o=('FFFFEBA8', 'FFFFAA48', 'FFFF7034'), i=('FFFFFDF2', 'FFFFEDB0'))   # where `heat` pushes the colours

# per tier: play length (frames at 60 fps), the overshoot of the rise, sway (viewBox units of tip lean), embers,
# heat (how white-hot the rise burns) and the warm halo behind it
TIER = {
    0: dict(dur=48, peak=1.035, sway=2.2, embers=3,  heat=0.35, halo=0.0),
    1: dict(dur=56, peak=1.06,  sway=2.8, embers=5,  heat=0.45, halo=0.2),
    2: dict(dur=66, peak=1.09,  sway=3.4, embers=7,  heat=0.55, halo=0.35),
    3: dict(dur=74, peak=1.13,  sway=4.0, embers=9,  heat=0.6,  halo=0.5),
    4: dict(dur=84, peak=1.2,   sway=4.8, embers=13, heat=0.72, halo=0.75),
}
RISK_DUR = 108        # play with risk: the rise (RISK_RISE frames, state risk_<tier>) then three slow flickers down (state gutter)
RISK_RISE = 42
TIERUP_DUR = 60
TIERUP_EMBERS = 11
MAX_EMBERS = 14


# ------------------------------------------------------------------------------------------------------------------
# geometry
# ------------------------------------------------------------------------------------------------------------------
def parse(d):
    """an absolute M/C/Z path -> [(point, in_handle, out_handle)] for a closed path"""
    t = re.findall(r'[MCZ]|-?[\d.]+', d)
    assert t[0] == 'M'
    start = (float(t[1]), float(t[2])); i = 3
    segs = []
    cur = start
    while t[i] != 'Z':
        assert t[i] == 'C', t[i]
        v = [float(x) for x in t[i + 1:i + 7]]
        segs.append((cur, (v[0], v[1]), (v[2], v[3]), (v[4], v[5])))
        cur = (v[4], v[5]); i += 7
    assert abs(cur[0] - start[0]) < 1e-9 and abs(cur[1] - start[1]) < 1e-9
    n = len(segs)
    return [(segs[k][0], segs[k - 1][2], segs[k][1]) for k in range(n)]


OUTER = parse(OUTER_D)
INNER = parse(INNER_D)


def deform(p, pose):
    """one point through the pose's bend. b: tip lean; w: the middle bows (sin); t: the tip stretches up;
    n: the upper half narrows; tl / tr: the left / right tongue lifts (negative drops)"""
    x, y = p
    u, v = x - BASE[0], y - BASE[1]
    h = max(0.0, min(1.0, -v / FLAME_H))
    b, w, t, n = pose.get('b', 0), pose.get('w', 0), pose.get('t', 0), pose.get('n', 0)
    u = u * (1 - n * h * h)
    dx = b * h ** 1.7 + w * math.sin(math.pi * h) * (1 - 0.35 * h)
    dy = -t * h ** 2.4
    for (tx, ty), lift in zip(TONGUES, (pose.get('tl', 0), pose.get('tr', 0))):
        if lift:
            g = math.exp(-((x - tx) ** 2 + (y - ty) ** 2) / (2 * 6.5 ** 2))
            dy -= lift * g
            dx += lift * g * 0.25 * (1 if tx > BASE[0] else -1)
    return (u + dx, v + dy)


def unwrap(a, ref):
    return ref + ((a - ref + math.pi) % (2 * math.pi) - math.pi)


def vertex_values(path, pose):
    """[(x, y, inRot, inDist, outRot, outDist)] in the flame node's local units (base at 0, 0)"""
    out = []
    for (p, hi, ho) in path:
        P, Hi, Ho = deform(p, pose), deform(hi, pose), deform(ho, pose)
        out.append((P[0], P[1], math.atan2(Hi[1] - P[1], Hi[0] - P[0]), math.hypot(Hi[0] - P[0], Hi[1] - P[1]),
                    math.atan2(Ho[1] - P[1], Ho[0] - P[0]), math.hypot(Ho[0] - P[0], Ho[1] - P[1])))
    return out


REST_V = {'o': vertex_values(OUTER, {}), 'i': vertex_values(INNER, {})}
VPROPS = ('x', 'y', 'inRotation', 'inDistance', 'outRotation', 'outDistance')


# ------------------------------------------------------------------------------------------------------------------
# colour
# ------------------------------------------------------------------------------------------------------------------
def mix(a, b, f):
    ca = [int(a[k:k + 2], 16) for k in range(0, 8, 2)]
    cb = [int(b[k:k + 2], 16) for k in range(0, 8, 2)]
    return ''.join('%02X' % int(round(x + (y - x) * f)) for x, y in zip(ca, cb))


def palette(risk, heat):
    o = [mix(mix(s, r, risk), hh, heat) for s, r, hh in zip(SAFE['o'], RISK['o'], HOT['o'])]
    i = [mix(s, hh, heat) for s, hh in zip(SAFE['i'], HOT['i'])]
    return o, SAFE['mid'] + (RISK['mid'] - SAFE['mid']) * risk, i


# ------------------------------------------------------------------------------------------------------------------
# the scene
# ------------------------------------------------------------------------------------------------------------------
def gradient_stop(d, L, pad, key, argb, pos):
    L.append('%s<GradientStop colorValue="%s" position="%s" name="%s" id="%s"/>' % (pad, argb, fmt(pos), key, d.id(key)))
    d.rest(key, 'colorValue', argb, 'color'); d.rest(key, 'position', pos)


def flame_path(d, L, pad, which):
    L.append('%s<PointsPath isClosed="true" name="p">' % pad)
    for k, vals in enumerate(REST_V[which]):
        key = 'v%s%d' % (which, k)
        L.append('%s  <CubicDetachedVertex x="%s" y="%s" inRotation="%s" inDistance="%s" outRotation="%s" outDistance="%s" name="%s" id="%s"/>'
                 % ((pad,) + tuple(fmt(v) for v in vals) + (key, d.id(key))))
        for prop, v in zip(VPROPS, vals):
            d.rest(key, prop, v)
    L.append('%s</PointsPath>' % pad)


def radial_shape(L, pad, name, r, stops, w=None, h=None):
    L.append('%s<Shape name="%s"><Ellipse width="%s" height="%s" name="e"/><Fill name="f"><RadialGradient startX="0" startY="0" endX="%s" endY="0" name="g">'
             % (pad, name, fmt(w or 2 * r), fmt(h or 2 * r), fmt(r)))
    for i, (argb, pos) in enumerate(stops):
        L.append('%s  <GradientStop colorValue="%s" position="%s" name="s%d"/>' % (pad, argb, fmt(pos), i))
    L.append('%s</RadialGradient></Fill></Shape>' % pad)


EMBER_STOPS = (('FFFFFBE6', 0), ('FFFFD98A', 0.22), ('A0FF9A3C', 0.5), ('00FF8A3C', 1))


def build_scene(d, L, backdrop=None):
    bx, by = BASE[0] * SCALE, BASE[1] * SCALE
    P = '  '
    # the embers, in front of everything
    node_open(d, L, P, 'embers', 0, 0)
    for i in range(MAX_EMBERS):
        node_open(d, L, P + '  ', 'em%d' % i, bx, by - 120, opacity=0)
        radial_shape(L, P + '    ', 'dot', 10 + (i * 7) % 6, EMBER_STOPS)
        L.append('%s  </Node>' % P)
    L.append('%s</Node>' % P)
    # the flame: one node at the base, scaled 4x at rest
    node_open(d, L, P, 'flame', bx, by, sx=SCALE, sy=SCALE)
    Q = P + '  '
    node_open(d, L, Q, 'core', 0, 0, opacity=SAFE['core'])
    L.append('%s  <Shape name="inner">' % Q)
    flame_path(d, L, Q + '    ', 'i')
    # the SVG's objectBoundingBox gradient, bottom (y 78) to top (y 33), in the node's units
    L.append('%s    <Fill name="f"><LinearGradient startX="0" startY="%s" endX="0" endY="%s" name="g">' % (Q, fmt(78 - BASE[1]), fmt(33 - BASE[1])))
    for k, (c, pos) in enumerate(zip(SAFE['i'], (0, 1))):
        gradient_stop(d, L, Q + '      ', 'gi%d' % k, c, pos)
    L.append('%s    </LinearGradient></Fill>' % Q)
    L.append('%s  </Shape>' % Q)
    L.append('%s</Node>' % Q)
    L.append('%s<Shape name="outer">' % Q)
    flame_path(d, L, Q + '  ', 'o')
    L.append('%s  <Fill name="f"><LinearGradient startX="0" startY="%s" endX="0" endY="%s" name="g">' % (Q, fmt(83 - BASE[1]), fmt(5 - BASE[1])))
    for k, (c, pos) in enumerate(zip(SAFE['o'], (0, SAFE['mid'], 1))):
        gradient_stop(d, L, Q + '    ', 'go%d' % k, c, pos)
    L.append('%s  </LinearGradient></Fill>' % Q)
    L.append('%s</Shape>' % Q)
    L.append('%s</Node>' % P)
    # the ember the flame rises from, and the warm halo behind it (both nothing at rest)
    node_open(d, L, P, 'seed', bx, by - 14, opacity=0)
    radial_shape(L, P + '  ', 'seedGlow', 46, (('FFFFF3C4', 0), ('D0FFC060', 0.28), ('60FF8A3C', 0.6), ('00FF7A30', 1)))
    L.append('%s</Node>' % P)
    node_open(d, L, P, 'halo', W / 2, 196, opacity=0, sy=1.28)
    radial_shape(L, P + '  ', 'haloGlow', 126, (('A0FFB050', 0), ('50FF8A3C', 0.5), ('00FF6A2C', 1)))
    L.append('%s</Node>' % P)
    if backdrop:   # captures only: the screen's colour behind the flame (the shipped rig is transparent)
        L.append('%s<Shape x="%s" y="%s" name="backdrop"><Rectangle width="%d" height="%d" name="r"/><Fill name="f"><SolidColor colorValue="FF%s" name="c"/></Fill></Shape>'
                 % (P, fmt(W / 2), fmt(H / 2), W, H, backdrop))


# ------------------------------------------------------------------------------------------------------------------
# animation helpers
# ------------------------------------------------------------------------------------------------------------------
def key_poses(a, poses):
    """poses: [(frame, pose, ease)]; pose keys: s (size), sx, sy (squash), b w t n tl tr (the bend), op (flame opacity),
    core (inner opacity), cs (inner swell), risk (0 safe .. 1 at-risk colours), heat (0 .. 1 white-hot), seed, halo"""
    tr = {}
    def put(key, prop, fr, v, e, kind='double'):
        tr.setdefault((key, prop, kind), []).append((fr, v, e))
    for fr, p, e in poses:
        s, sy = p.get('s', 1.0), p.get('sy', 1.0)
        # the SVG fills the artboard: the tip has 5 viewBox units (20 px) above it, so no pose may grow past
        # TOP_ROOM of them; a big flare swells wide and bright instead of tall
        tall = s * sy * (FLAME_H + p.get('t', 0))
        if tall > FLAME_H + TOP_ROOM:
            sy *= (FLAME_H + TOP_ROOM) / tall
        put('flame', 'scaleX', fr, SCALE * s * p.get('sx', 1.0), e)
        put('flame', 'scaleY', fr, SCALE * s * sy, e)
        put('flame', 'opacity', fr, p.get('op', 1.0), e)
        put('core', 'opacity', fr, p.get('core', SAFE['core'] + (RISK['core'] - SAFE['core']) * p.get('risk', 0)), e)
        put('core', 'scaleX', fr, p.get('cs', 1.0), e)
        put('core', 'scaleY', fr, p.get('cs', 1.0) * (1 + 0.5 * (p.get('cs', 1.0) - 1)), e)
        put('seed', 'opacity', fr, p.get('seed', 0.0), e)
        put('halo', 'opacity', fr, p.get('halo', 0.0), e)
        for which, path in (('o', OUTER), ('i', INNER)):
            for k, vals in enumerate(vertex_values(path, p)):
                rest = REST_V[which][k]
                for j, (prop, v) in enumerate(zip(VPROPS, vals)):
                    if prop in ('inRotation', 'outRotation'):
                        v = unwrap(v, rest[j])
                    # the handles turn a few hundredths of a radian between poses: linear keys there look the same
                    # as eased ones and save an ease curve per key (about half the file)
                    put('v%s%d' % (which, k), prop, fr, v, e if prop in ('x', 'y') or e == 'hold' else 'lin')
        o, mid, i = palette(p.get('risk', 0.0), p.get('heat', 0.0))
        cole = 'hold' if e == 'hold' else 'lin'
        for k, c in enumerate(o):
            put('go%d' % k, 'colorValue', fr, c, cole, 'color')
        put('go1', 'position', fr, mid, e)
        for k, c in enumerate(i):
            put('gi%d' % k, 'colorValue', fr, c, cole, 'color')
    for (key, prop, kind), keys in tr.items():
        # drop keys that repeat the one before and after them (fewer keys, same motion)
        slim = [keys[0]]
        for n in range(1, len(keys) - 1):
            if not (same(keys[n][1], slim[-1][1]) and same(keys[n][1], keys[n + 1][1])):
                slim.append(keys[n])
        if len(keys) > 1:
            slim.append(keys[-1])
        base = a.doc.base[(key, prop, kind)]
        if all(same(k[1], base) for k in slim):
            continue                       # never leaves its rest value: write_anims holds the rest value
        if all(same(k[1], slim[0][1]) for k in slim):
            slim = [(0, slim[0][1], 'hold')]
        a.k(key, prop, slim, kind)


def same(x, y):
    if isinstance(x, str): return x == y
    return abs(x - y) < 1e-3          # a thousandth of a viewBox unit (1/250 px) or radian: nothing visible


def key_embers(a, specs):
    """specs: [(launch frame, life, x0, y0, x1, y1, wobble)] in artboard pixels"""
    for i, (L0, life, x0, y0, x1, y1, wob) in enumerate(specs):
        key = 'em%d' % i
        L1 = L0 + life
        assert L1 <= a.frames, (a.name, i)
        mid = L0 + life // 2
        a.k(key, 'opacity', [(0, 0, 'hold'), (L0, 0, 'out'), (L0 + 5, 1, 'soft'), (L1, 0, 'hold')])
        a.k(key, 'y', [(0, y0, 'hold'), (L0, y0, 'out'), (L1, y1, 'hold')])
        a.k(key, 'x', [(0, x0, 'hold'), (L0, x0, 'io'), (mid, (x0 + x1) / 2 + wob, 'io'), (L1, x1, 'hold')])
        a.k(key, 'scaleX', [(0, 1, 'hold'), (L0, 1, 'in'), (L1, 0.35, 'hold')])
        a.k(key, 'scaleY', [(0, 1, 'hold'), (L0, 1.25, 'in'), (L1, 0.35, 'hold')])


def ember_specs(n, start, end, seed, burst=False):
    """n embers launched between frames start and end, from inside the flame, rising and drifting, gone before the top"""
    rnd = random.Random(seed)
    out = []
    for i in range(n):
        L0 = int(round(start + (end - start) * (i / max(1, n - 1)) + rnd.uniform(-1.5, 1.5)))
        L0 = max(start, L0)
        side = -1 if i % 2 else 1
        x0 = W / 2 + side * rnd.uniform(4, 34 if burst else 26)
        y0 = rnd.uniform(150, 250) if not burst else rnd.uniform(120, 210)
        rise = rnd.uniform(110, 175) if burst else rnd.uniform(90, 150)
        y1 = max(44.0, y0 - rise)
        x1 = x0 + side * rnd.uniform(8, 40 if burst else 26)
        x1 = max(24.0, min(W - 24.0, x1))
        wob = -side * rnd.uniform(6, 16)
        out.append((L0, 0, x0, y0, x1, y1, wob))
    return out


def fit_embers(specs, last, life_range):
    """give each ember a life that ends by frame `last`"""
    rnd = random.Random(len(specs) * 31 + last)
    fixed = []
    for (L0, _, x0, y0, x1, y1, wob) in specs:
        life = int(min(last - L0, rnd.uniform(*life_range)))
        if life < 10:
            continue
        fixed.append((L0, life, x0, y0, x1, y1, wob))
    return fixed


REST = {}
REST_RISK = {'risk': 1.0}
GUTTER_FROM = dict(s=1.0, b=1.0, w=-0.3)   # where every tier's risk rise ends and the gutter starts


def rise_poses(t, frames, end_pose=None):
    """the ember rising into the flame over `frames` frames, tier t's overshoot and sway"""
    T = TIER[t]; A = T['sway']; D = frames
    f = lambda x: int(round(D * x))
    poses = [
        (0, dict(s=0.1, sx=0.85, sy=0.7, heat=min(1.0, T['heat'] + 0.25), seed=1.0, op=0.95), 'rise'),
        (f(0.38), dict(s=T['peak'], sx=0.95, sy=1.07, b=A, w=-0.45 * A, t=1.2 + 1.6 * T['heat'], n=0.06, tl=2.2, tr=-1.0,
                       heat=T['heat'], seed=0.15, halo=T['halo'], cs=1.0 + 0.08 * T['heat']), 'io'),
        (f(0.58), dict(s=0.975, sx=1.02, sy=0.97, b=-0.6 * A, w=0.3 * A, t=-0.4, tl=-1.0, tr=2.0, heat=0.35 * T['heat'],
                       halo=0.4 * T['halo']), 'io'),
        (f(0.77), dict(s=1.012, sx=0.995, sy=1.01, b=0.28 * A, w=-0.12 * A, tl=0.7, tr=-0.4, heat=0.08 * T['heat'],
                       halo=0.08 * T['halo']), 'io'),
        (f(0.9), dict(s=0.998, b=-0.08 * A, tr=0.2), 'soft'),
        (D, dict(end_pose or REST), 'hold'),
    ]
    return poses


def build(preview=None, backdrop=None):
    d = Doc(); L = []
    sm = d.id('sm')
    L.append('<Rive version="1" kind="fragment">')
    L.append('<Artboard defaultStateMachineId="%s" styleId="%s" width="%d" height="%d" name="flame" id="%s">' % (sm, d.id('abstyle'), W, H, d.id('artboard')))
    L.append('<LayoutComponentStyle name="Artboard Style" id="%s"/>' % d.id('abstyle'))
    L.append('<Event name="settled" id="%s"/>' % d.id('ev:settled'))
    build_scene(d, L, backdrop)

    LAY = 'Flame'
    rest = Anim(d, 'rest', 1, LAY); key_poses(rest, [(0, REST, 'hold')])
    rest_r = Anim(d, 'rest_risk', 1, LAY); key_poses(rest_r, [(0, REST_RISK, 'hold')])

    for t, T in TIER.items():
        a = Anim(d, 'play_%d' % t, T['dur'], LAY)
        key_poses(a, rise_poses(t, T['dur']))
        D = T['dur']
        key_embers(a, fit_embers(ember_specs(T['embers'], int(D * 0.22), int(D * 0.55), 100 + t), D - 2, (D * 0.38, D * 0.6)))

        # with risk: a shorter rise (this tier's), then the shared `gutter`
        r = Anim(d, 'risk_%d' % t, RISK_RISE, LAY)
        key_poses(r, rise_poses(t, RISK_RISE)[:-2] + [(RISK_RISE, GUTTER_FROM, 'hold')])
        key_embers(r, fit_embers(ember_specs(max(2, T['embers'] // 2), 7, 16, 200 + t), RISK_RISE - 1, (20, 30)))

    # three slow flickers down onto the AT RISK look
    gt = Anim(d, 'gutter', RISK_DUR - RISK_RISE, LAY)
    key_poses(gt, [
            (0, GUTTER_FROM, 'io'),
            (10, dict(s=0.86, sx=1.03, sy=0.86, b=-1.6, w=0.6, t=-1.5, n=0.08, tl=-1.2, tr=-0.6, op=0.86, risk=0.34), 'io'),
            (20, dict(s=0.97, sy=0.98, b=1.0, w=-0.3, op=0.97, risk=0.4), 'io'),
            (31, dict(s=0.82, sx=1.04, sy=0.83, b=1.8, w=-0.5, t=-2.0, n=0.1, tl=-0.6, tr=-1.4, op=0.8, risk=0.7), 'io'),
            (42, dict(s=0.955, sy=0.97, b=-0.9, w=0.25, op=0.95, risk=0.76), 'io'),
            (53, dict(s=0.79, sx=1.05, sy=0.8, b=-1.4, w=0.4, t=-2.4, n=0.12, tl=-1.4, tr=-1.0, op=0.8, risk=1.0), 'io'),
            (RISK_DUR - RISK_RISE, dict(REST_RISK), 'hold'),
    ])

    for nm, base, risk in (('tierup', REST, 0.0), ('tierup_risk', REST_RISK, 1.0)):
        a = Anim(d, nm, TIERUP_DUR, LAY)
        key_poses(a, [
            (0, dict(base), 'out'),
            (8, dict(s=1.1, sx=0.99, sy=1.15, t=3.0, n=0.04, b=1.2, w=-0.6, tl=2.4, tr=2.0, heat=0.8, halo=0.9, cs=1.14,
                     core=1.0, risk=risk), 'io'),
            (19, dict(s=0.965, sx=1.02, sy=0.96, b=-2.6, w=1.0, t=-0.5, tl=-0.8, tr=1.2, heat=0.5, halo=0.45, cs=1.04,
                      core=0.96, risk=risk), 'io'),
            (31, dict(s=1.03, sy=1.02, b=1.6, w=-0.5, tl=0.8, tr=-0.6, heat=0.18, halo=0.15, risk=risk), 'io'),
            (44, dict(s=0.994, b=-0.5, tr=0.3, heat=0.04, risk=risk), 'soft'),
            (TIERUP_DUR, dict(base), 'hold'),
        ])
        key_embers(a, fit_embers(ember_specs(TIERUP_EMBERS, 5, 16, 300, burst=True), TIERUP_DUR - 2, (28, 42)))

    # ---------------------------------------------------------------- the state machine
    L.append('<StateMachine name="Flame" id="%s">' % sm)
    L.append('  <StateMachineNumber name="tier" value="0" id="%s"/>' % d.id('in:tier'))
    L.append('  <StateMachineBool name="risk" value="false" id="%s"/>' % d.id('in:risk'))
    L.append('  <StateMachineTrigger name="play" id="%s"/>' % d.id('in:play'))
    L.append('  <StateMachineTrigger name="tierUp" id="%s"/>' % d.id('in:tierUp'))
    L.append('  <StateMachineLayer name="Flame" id="%s">' % d.id('layer'))
    L.append('    <AnyState x="0" y="-250" id="%s"/>' % d.id('st:any'))
    L.append('    <ExitState x="1300" y="-250" id="%s"/>' % d.id('st:exit'))
    first = preview or 'idle'
    L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (d.id('st:entry'), d.id('st:' + first)))

    def bool_c(v):
        return '<TransitionBoolCondition inputId="%s" opValue="%s"/>' % (d.id('in:risk'), 'equal' if v else 'notEqual')

    def tier_c(t):
        c = ''
        if t > 0:
            c += '<TransitionNumberCondition inputId="%s" opValue="greaterThanOrEqual" value="%s"/>' % (d.id('in:tier'), fmt(t - 0.5))
        if t < 4:
            c += '<TransitionNumberCondition inputId="%s" opValue="lessThan" value="%s"/>' % (d.id('in:tier'), fmt(t + 0.5))
        return c

    def trigger_transitions():
        if preview:
            return []
        out = []
        for t in TIER:
            for risk, pre in ((False, 'play'), (True, 'risk')):
                out.append('      <StateTransition stateToId="%s"><TransitionTriggerCondition inputId="%s"/>%s%s</StateTransition>'
                           % (d.id('st:%s_%d' % (pre, t)), d.id('in:play'), tier_c(t), bool_c(risk)))
        for risk, nm in ((False, 'tierup'), (True, 'tierup_risk')):
            out.append('      <StateTransition stateToId="%s"><TransitionTriggerCondition inputId="%s"/>%s</StateTransition>'
                       % (d.id('st:' + nm), d.id('in:tierUp'), bool_c(risk)))
        return out

    # idle (before anything plays): the resting flame, safe or at risk as `risk` says; no event
    for st, anim, other, v, x in (('idle', 'rest', 'idle_risk', True, 250), ('idle_risk', 'rest_risk', 'idle', False, 250)):
        L.append('    <AnimationState x="%d" y="%d" animationId="%s" id="%s">' % (x, 0 if st == 'idle' else 160, d.id('anim:' + anim), d.id('st:' + st)))
        L.extend(trigger_transitions())
        if not preview:
            L.append('      <StateTransition stateToId="%s">%s</StateTransition>' % (d.id('st:' + other), bool_c(v)))
        L.append('    </AnimationState>')
    y = -200
    for t in TIER:
        for pre, to in (('play', 'rest'), ('risk', 'gutter')):
            L.append('    <AnimationState x="600" y="%d" animationId="%s" id="%s">' % (y, d.id('anim:%s_%d' % (pre, t)), d.id('st:%s_%d' % (pre, t))))
            L.append('      <StateTransition stateToId="%s" enableExitTime="true" exitTimeIsPercetange="true" exitTime="100"/>' % d.id('st:' + to))
            L.append('    </AnimationState>')
            y += 70
    for nm, to in (('gutter', 'rest_risk'), ('tierup', 'rest'), ('tierup_risk', 'rest_risk')):
        L.append('    <AnimationState x="600" y="%d" animationId="%s" id="%s">' % (y, d.id('anim:' + nm), d.id('st:' + nm)))
        L.append('      <StateTransition stateToId="%s" enableExitTime="true" exitTimeIsPercetange="true" exitTime="100"/>' % d.id('st:' + to))
        L.append('    </AnimationState>')
        y += 70
    # the rest states: fire `settled` on entry; play / tierUp can start again from here
    for st, yy in (('rest', 0), ('rest_risk', 160)):
        L.append('    <AnimationState x="1000" y="%d" animationId="%s" id="%s">' % (yy, d.id('anim:' + st), d.id('st:' + st)))
        L.append('      <StateMachineFireEvent eventId="%s" occursValue="0"/>' % d.id('ev:settled'))
        L.extend(trigger_transitions())
        L.append('    </AnimationState>')
    L.append('  </StateMachineLayer>')
    L.append('</StateMachine>')
    write_anims(d, L)
    L.append('</Artboard>')
    L.append('</Rive>')
    return '\n'.join(L) + '\n'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--preview', help='a state to enter on load (a copy for CLI captures): play_0..4, risk_0..4, tierup, tierup_risk, rest, rest_risk')
    ap.add_argument('--out', help='the project folder to write (default assets/rive-src/flame/rig)')
    ap.add_argument('--backdrop', help='captures only: an opaque RRGGBB behind the flame')
    a = ap.parse_args()
    out = a.out or os.path.join(ROOT, 'assets', 'rive-src', 'flame', 'rig')
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, 'scene.rml'), 'w', encoding='utf-8', newline='\n').write(build(a.preview, a.backdrop))
    open(os.path.join(out, 'rive.yaml'), 'w', encoding='utf-8', newline='\n').write('name: flame\noutput:\n  dir: build\n')
    if not a.preview:
        open(os.path.join(out, '.gitignore'), 'w', newline='\n').write('build/\n')
    print('wrote', os.path.join(out, 'scene.rml'))


if __name__ == '__main__':
    main()
