"""Writes the five Wardrobe auras as Rive rigs (RML projects for the Rive CLI): the profile card's hunter wears one.

Owner 2026-12-06: "Could Rive make these auras more dramatic and strong effect" -> Embers first (build_aura_embers.py,
seen and approved) -> "Put it in the app and do the other four". Each rig shares Embers' contract:

  artboard 480 x 640, transparent, 60 fps, state machine "Aura" (entry -> `burn`, one seamless 8 s loop of 480 frames)
  image    hunter   a REFERENCED 400 x 600 image (the hunter_idle contract: the hunter's picture drawn into a 400 x 600
                    canvas, contain fit, bottom-centred), at x 40..440, y 30..630
  Paint order: the front layer, the picture, the back layer, the glows. No feathers (the web runtime draws a feather
  hard): every soft edge is a radial gradient that fades to clear by itself. Nothing reaches the artboard's edge.

    aura_motes     Gold Motes: three rings of gold light orbit the body (in front on the near side, behind it on the far
                   side), slow motes float up, a halo breathes behind the head
    aura_embers    Embers: build_aura_embers.py
    aura_storm     Stormlight: lightning crackles round the silhouette in bursts, cold light flares with every strike,
                   charged sparks shoot up
    aura_void      Void Wisps: a halo of darkness behind the hunter, shadow smoke rising, violet tendrils curling up
    aura_stardust  Stardust: twinkling stars orbit the body over a soft nebula, dust drifts, stars pop and fade

    py -3.12 tools/rive/build_auras.py                         -> assets/rive-src/aura_<id>/rig/ for all five
    py -3.12 tools/rive/build_auras.py --only storm --out <dir> --picture <png> --bg FF000000
    py -3.12 tools/rive/build_auras.py --only storm --frames <dir> --picture <png>   (one loop over black, every 2nd frame)
"""
import argparse, math, os, random, shutil, subprocess, sys, tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_reward_rigs import Doc, Anim, write_anims, fmt, node_open, poly_path, ROOT   # noqa: E402
from build_shadow import stops_xml                                                    # noqa: E402
import build_aura_embers as E                                                          # noqa: E402
from build_aura_embers import P, sample_frames, cycle_ends, fade, oval, fit_picture, rive_exe, W, H, CX, PIC_CY, FLOOR, LOOP, PIC_W, PIC_H   # noqa: E402

TAU = 2 * math.pi
IDS = ('motes', 'embers', 'storm', 'void', 'stardust')


def clear(c): return '00' + c[-6:]
def al(c, a): return '%02X' % int(round(255 * max(0.0, min(1.0, a)))) + c[-6:]
def smooth(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / float(e1 - e0))); return t * t * (3 - 2 * t)


def keyp(a, p, props, per_cycle=12):
    fs = sample_frames(p, per_cycle)
    ends = cycle_ends(p)
    vals = {}
    for f in fs:
        vals[f] = p.fn(1 - 1e-6, f) if f in ends else p.at(f)
    for prop in props:
        a.k(p.key, prop, [(f, vals[f][prop], 'hold' if f in ends else 'lin') for f in fs])


def keyf(a, key, fn, props, step=4):
    """a whole-loop function of the frame, sampled every `step` frames"""
    fs = list(range(0, LOOP + 1, step))
    vs = {f: fn(f) for f in fs}
    for prop in props:
        a.k(key, prop, [(f, vs[f][prop], 'lin') for f in fs])


def strike_keys(a, key, times, props, fall=22):
    """rest at `lo`, jump to `hi` on each strike, ease back down over `fall` frames"""
    ts = sorted(set(times))
    for prop, (lo, hi) in props.items():
        ks = [(0, lo, 'lin')]
        for t in ts:
            if ks[-1][0] > t - 1:            # still falling from the strike before: cut it short here
                ks = [k for k in ks if k[0] < t]
                ks[-1] = (ks[-1][0], ks[-1][1], 'hold')
            else:
                ks.append((t - 1, lo, 'hold'))
            ks.append((t, hi, 'out'))
            ks.append((min(LOOP, t + fall), lo, 'lin'))
        if ks[-1][0] < LOOP: ks.append((LOOP, lo, 'lin'))
        a.k(key, prop, ks)


def dot(d, L, pad, key, glow_d, core_d, glow_stops, core_stops, x=CX, y=FLOOR):
    """a spark or a mote: a bright core and a soft glow, additive"""
    node_open(d, L, pad, key, x, y, opacity=0)
    L.append('%s  <Shape name="core"><Ellipse width="%s" height="%s" name="e"/><Fill blendModeValue="12" name="f">'
             '<RadialGradient startX="0" startY="0" endX="%s" endY="0" name="g">%s</RadialGradient></Fill></Shape>'
             % (pad, fmt(core_d), fmt(core_d), fmt(core_d / 2.0), stops_xml(core_stops)))
    L.append('%s  <Shape name="glow"><Ellipse width="%s" height="%s" name="e"/><Fill blendModeValue="12" name="f">'
             '<RadialGradient startX="0" startY="0" endX="%s" endY="0" name="g">%s</RadialGradient></Fill></Shape>'
             % (pad, fmt(glow_d), fmt(glow_d), fmt(glow_d / 2.0), stops_xml(glow_stops)))
    L.append('%s</Node>' % pad)


def star(d, L, pad, key, r, fill, glow_d, glow_stops, x=CX, y=FLOOR):
    """a four-point star (white body) with a soft glow behind it"""
    node_open(d, L, pad, key, x, y, opacity=0)
    pts = [((r if k % 2 == 0 else r * 0.26) * math.cos(k * math.pi / 4 - math.pi / 2),
            (r if k % 2 == 0 else r * 0.26) * math.sin(k * math.pi / 4 - math.pi / 2)) for k in range(8)]
    L.append('%s  <Shape name="body">' % pad)
    poly_path(L, pad + '    ', pts)
    L.append('%s    <Fill blendModeValue="12" name="f"><SolidColor colorValue="%s" name="c"/></Fill>' % (pad, fill))
    L.append('%s  </Shape>' % pad)
    L.append('%s  <Shape name="glow"><Ellipse width="%s" height="%s" name="e"/><Fill blendModeValue="12" name="f">'
             '<RadialGradient startX="0" startY="0" endX="%s" endY="0" name="g">%s</RadialGradient></Fill></Shape>'
             % (pad, fmt(glow_d), fmt(glow_d), fmt(glow_d / 2.0), stops_xml(glow_stops)))
    L.append('%s</Node>' % pad)


def orbit_fn(theta0, dirn, yc, rx, ry, size, tw, twph, bob=0.0, peak=0.95):
    """a body on a tilted ring: its near half (sin > 0) is in front of the hunter, its far half behind"""
    def fn(u, f):
        th = theta0 + dirn * TAU * u
        s = math.sin(th)
        w = smooth(-0.22, 0.22, s)
        op = peak * (0.72 + 0.28 * math.sin(tw * TAU * u + twph))
        sc = size * (0.78 + 0.34 * (s + 1) / 2)
        return {'x': CX + rx * math.cos(th), 'y': yc + ry * s + bob * math.sin(2 * TAU * u + twph),
                'scaleX': sc, 'scaleY': sc, 'opF': op * w, 'opB': op * (1 - w)}
    return fn


def key_orbit(a, kf, kb, fn, T, off, per_cycle=48):
    """the same body keyed twice: `kf` in the front layer, `kb` in the back, each with its half's opacity"""
    for key, opk in ((kf, 'opF'), (kb, 'opB')):
        p = P(key, T, off, lambda u, f, opk=opk: dict(fn(u, f), opacity=fn(u, f)[opk]))
        keyp(a, p, ('x', 'y', 'scaleX', 'scaleY', 'opacity'), per_cycle)


# ==================================================================================================================
# the rigs
# ==================================================================================================================
def motes(d, a, rnd):
    GOLD, PALE, WARM = 'FFF5B842', 'FFFFF1C4', 'FFE08A1E'
    glow = [(al(GOLD, 0.9), 0), (al(GOLD, 0.45), 0.35), (clear(GOLD), 1)]
    core = [(PALE, 0), (PALE, 0.45), (clear(GOLD), 1)]
    Lf, Lb, Lg = [], [], []
    pad = '    '
    k = 0
    for (yc, rx, ry, n, dirn, size) in ((568, 178, 34, 10, 1, 1.15), (410, 168, 30, 9, -1, 1.0), (250, 150, 26, 8, 1, 0.9)):
        th0 = rnd.uniform(0, TAU)
        for j in range(n):
            fn = orbit_fn(th0 + TAU * j / n + rnd.uniform(-0.15, 0.15), dirn, yc, rx, ry, size * rnd.uniform(0.75, 1.2),
                          rnd.uniform(3, 7), rnd.uniform(0, TAU), bob=rnd.uniform(2, 7))
            dot(d, Lf, pad, 'mf%d' % k, 46, 10, glow, core)
            dot(d, Lb, pad, 'mb%d' % k, 46, 10, glow, core)
            key_orbit(a, 'mf%d' % k, 'mb%d' % k, fn, LOOP, 0)
            k += 1
    # slow motes floating up, in front
    for i in range(22):
        T = rnd.choice((240, 480))
        x0 = CX + rnd.uniform(-170, 170); y0 = FLOOR - rnd.uniform(0, 300)
        rise = min(rnd.uniform(120, 260), y0 - 40); ph = rnd.uniform(0, TAU); sz = rnd.uniform(0.6, 1.0)

        def fn(u, f, x0=x0, y0=y0, rise=rise, ph=ph, sz=sz):
            return {'x': x0 + 14 * math.sin(TAU * u + ph), 'y': y0 - rise * u, 'opacity': fade(u, 0.2, 0.5, 0.8),
                    'scaleX': sz, 'scaleY': sz}
        p = P('rise%d' % i, T, rnd.randrange(T), fn)
        dot(d, Lf, pad, p.key, 32, 7, glow, core)
        keyp(a, p, ('x', 'y', 'opacity', 'scaleX', 'scaleY'))
    # the halo behind the head and shoulders, the body's warm light, the ground
    oval(d, Lg, pad, 'halo', 340, 340, [(al(PALE, 0.85), 0), (al(GOLD, 0.6), 0.35), (al(WARM, 0.22), 0.7), (clear(WARM), 1)], CX, 160, 0.8)
    keyf(a, 'halo', lambda f: {'opacity': 0.7 + 0.2 * math.sin(TAU * 2 * f / LOOP), 'scaleX': 1 + 0.05 * math.sin(TAU * 2 * f / LOOP), 'scaleY': 1 + 0.05 * math.sin(TAU * 2 * f / LOOP)},
         ('opacity', 'scaleX', 'scaleY'))
    oval(d, Lg, pad, 'body', 390, 570, [(al(GOLD, 0.6), 0), (al(WARM, 0.35), 0.45), (al(WARM, 0.1), 0.75), (clear(WARM), 1)], CX, 360, 0.8)
    keyf(a, 'body', lambda f: {'opacity': 0.75 + 0.15 * math.sin(TAU * 3 * f / LOOP)}, ('opacity',))
    oval(d, Lg, pad, 'ground', 400, 64, [(al(PALE, 0.8), 0), (al(GOLD, 0.5), 0.35), (clear(GOLD), 1)], CX, FLOOR, 0.8)
    keyf(a, 'ground', lambda f: {'opacity': 0.8 + 0.15 * math.sin(TAU * 4 * f / LOOP)}, ('opacity',))
    return Lf, Lb, Lg


def storm(d, a, rnd):
    BLUE, ICE, WHITE, DEEPB = 'FF7DD3FC', 'FFBAE6FD', 'FFFFFFFF', 'FF0EA5E9'
    Lf, Lb, Lg = [], [], []
    pad = '    '
    # the strikes: when, and how many bolts each lights (the once-a-loop surge at 6 s lights many)
    events = [(22, 2), (70, 3), (118, 2), (176, 3), (230, 2), (282, 3), (330, 2), (360, 6), (366, 4), (418, 3), (452, 2)]
    nb = 18
    bolts = []
    for i in range(nb):
        while True:
            side = rnd.choice((-1, 1))
            off = rnd.uniform(45, 150); y = rnd.uniform(140, 620)
            front = off > 115 or y > 540 or rnd.random() < 0.25
            ang = math.radians(-90 + side * rnd.uniform(-10, 40))   # up, leaning a little out from the body
            length = rnd.uniform(70, 150); segs = rnd.randint(7, 10)
            pts = [(0.0, 0.0)]
            for s in range(1, segs + 1):
                t = s / float(segs)
                pts.append((math.cos(ang) * length * t + rnd.uniform(-1, 1) * 12, math.sin(ang) * length * t + rnd.uniform(-1, 1) * 6))
            # a fork off the middle
            m = segs // 2 + rnd.randint(-1, 1); fa = ang + side * math.radians(rnd.uniform(35, 60)); fl = length * rnd.uniform(0.25, 0.4)
            fork = [pts[m]] + [(pts[m][0] + math.cos(fa) * fl * t / 3.0 + rnd.uniform(-1, 1) * 6, pts[m][1] + math.sin(fa) * fl * t / 3.0 + rnd.uniform(-1, 1) * 5) for t in (1, 2, 3)]
            x0 = CX + side * off
            reach = 26   # the glow's half width and a mirrored, turned bolt's margin
            ok = all(reach < x0 + px < W - reach and reach < y + py < H - reach and reach < x0 - px < W - reach for px, py in pts + fork)
            if ok: break
        bolts.append(dict(x=x0, y=y, pts=pts, fork=fork, front=front))
    for i, b in enumerate(bolts):
        L = Lf if b['front'] else Lb
        key = 'bolt%d' % i
        node_open(d, L, pad, key, b['x'], b['y'], opacity=0)
        for (th, col) in ((26, al(DEEPB, 0.22)), (13, al(BLUE, 0.45)), (6, al(ICE, 0.9)), (2.4, WHITE)):
            for path in (b['pts'], b['fork']):
                L.append('%s  <Shape name="s">' % pad)
                poly_path(L, pad + '    ', path, closed=False)
                L.append('%s    <Stroke thickness="%s" cap="round" join="round" transformAffectsStroke="false" blendModeValue="12" name="k"><SolidColor colorValue="%s" name="c"/></Stroke>' % (pad, fmt(th * (0.7 if path is b['fork'] else 1)), col))
                L.append('%s  </Shape>' % pad)
        L.append('%s</Node>' % pad)
    # each strike lights a few bolts: on, a flicker off, on again, out
    lit = {i: [] for i in range(nb)}
    order = list(range(nb))
    for (t, n) in events:
        rnd.shuffle(order)
        for i in order[:n]:
            lit[i].append(t + rnd.randint(0, 3))
    flash_at = []
    for i in range(nb):
        op, sx, rot = [(0, 0, 'hold')], [(0, 1, 'hold')], [(0, 0, 'hold')]
        for t in sorted(lit[i]):
            if t + 7 > LOOP or (op and op[-1][0] >= t - 1): continue
            flip, r = rnd.choice((-1, 1)), math.radians(rnd.uniform(-8, 8))   # Rive rotation is radians
            op += [(t, 1, 'hold'), (t + 2, 0.3, 'hold'), (t + 3, 1, 'hold'), (t + 6, 0, 'hold')]
            sx += [(t, flip, 'hold')]; rot += [(t, r, 'hold')]
            flash_at.append(t)
        a.k('bolt%d' % i, 'opacity', op); a.k('bolt%d' % i, 'scaleX', sx); a.k('bolt%d' % i, 'rotation', rot)

    # charged sparks shooting up
    sg = [(al(BLUE, 0.9), 0), (al(DEEPB, 0.45), 0.35), (clear(DEEPB), 1)]
    sc = [(WHITE, 0), (al(ICE, 1), 0.45), (clear(BLUE), 1)]
    for i in range(22):
        T = rnd.choice((96, 120, 160))
        x0 = CX + rnd.uniform(-160, 160); y0 = FLOOR - rnd.uniform(0, 300)
        rise = min(rnd.uniform(140, 300), y0 - 40); ph = rnd.uniform(0, TAU); drift = rnd.uniform(-25, 25)

        def fn(u, f, x0=x0, y0=y0, rise=rise, ph=ph, drift=drift):
            e = 1 - (1 - u) ** 2
            return {'x': x0 + drift * e + 5 * math.sin(9 * TAU * u + ph), 'y': y0 - rise * e,
                    'opacity': fade(u, 0.05, 0.55) * (0.55 + 0.45 * abs(math.sin(7 * TAU * u + ph))), 'scaleX': 1 - 0.5 * u, 'scaleY': 1 - 0.5 * u}
        p = P('chg%d' % i, T, rnd.randrange(T), fn)
        dot(d, Lf, pad, p.key, 20, 5, sg, sc)
        keyp(a, p, ('x', 'y', 'opacity', 'scaleX', 'scaleY'))
    # cold light: the body's, flaring with every strike, and the ground's
    oval(d, Lg, pad, 'body', 390, 580, [(al(BLUE, 0.5), 0), (al(DEEPB, 0.3), 0.45), (al(DEEPB, 0.1), 0.75), (clear(DEEPB), 1)], CX, 350, 0.6)
    strike_keys(a, 'body', flash_at, {'opacity': (0.5, 1.0), 'scaleX': (1.0, 1.06), 'scaleY': (1.0, 1.04)})
    oval(d, Lg, pad, 'ground', 400, 64, [(al(ICE, 0.75), 0), (al(BLUE, 0.45), 0.35), (clear(BLUE), 1)], CX, FLOOR, 0.6)
    strike_keys(a, 'ground', flash_at, {'opacity': (0.55, 1.0)})
    return Lf, Lb, Lg


def void(d, a, rnd):
    VIOLET, LILAC, DARK, INK = 'FF8B5CF6', 'FFC4B5FD', 'FF1A0B33', 'FF0B0418'
    Lf, Lb, Lg = [], [], []
    pad = '    '
    tg = [(al(LILAC, 0.75), 0), (al(VIOLET, 0.5), 0.3), (al(VIOLET, 0.16), 0.68), (clear(VIOLET), 1)]

    def tendril(L, name, x0, height, amp, turns, ph, T, off, size, lag=0.026, n=12):
        for j in range(n):
            def fn(u, f, j=j):
                env = fade(u, 0.1, 0.4)
                uj = u - j * lag
                if uj < 0: return {'x': x0, 'y': FLOOR, 'opacity': 0.0, 'scaleX': 0.3, 'scaleY': 0.3}
                x = x0 + amp * math.sin(turns * TAU * uj + ph) * (0.35 + uj)
                y = FLOOR + 6 - height * uj
                s = size * (1 - 0.07 * j) * (0.6 + 0.6 * uj)
                return {'x': x, 'y': y, 'opacity': env * (1 - j / float(n + 4)), 'scaleX': s, 'scaleY': s}
            p = P('%s_%d' % (name, j), T, off, fn)
            oval(d, L, pad, p.key, 52, 52, tg, x0, FLOOR)
            keyp(a, p, ('x', 'y', 'opacity', 'scaleX', 'scaleY'), 16)
    # tendrils: low ones curling round the legs in front, tall ones up the sides behind
    for i in range(4):
        T = rnd.choice((160, 240))
        tendril(Lf, 'tf%d' % i, CX + rnd.choice((-1, 1)) * rnd.uniform(20, 95), rnd.uniform(110, 200), rnd.uniform(18, 34),
                rnd.uniform(1.0, 1.6), rnd.uniform(0, TAU), T, rnd.randrange(T), rnd.uniform(0.7, 0.95))
    for i in range(6):
        T = rnd.choice((160, 240, 240))
        side = 1 if i % 2 else -1
        tendril(Lb, 'tb%d' % i, CX + side * rnd.uniform(70, 150), rnd.uniform(260, 470), rnd.uniform(24, 46),
                rnd.uniform(0.8, 1.4), rnd.uniform(0, TAU), T, rnd.randrange(T), rnd.uniform(0.95, 1.3))
    # violet sparks drifting up in front
    sg = [(al(LILAC, 0.9), 0), (al(VIOLET, 0.5), 0.35), (clear(VIOLET), 1)]
    sc = [('FFF5F3FF', 0), ('FFF5F3FF', 0.45), (clear(LILAC), 1)]
    for i in range(18):
        T = rnd.choice((160, 240))
        x0 = CX + rnd.uniform(-165, 165); y0 = FLOOR - rnd.uniform(0, 260)
        rise = min(rnd.uniform(150, 320), y0 - 40); ph = rnd.uniform(0, TAU)

        def fn(u, f, x0=x0, y0=y0, rise=rise, ph=ph):
            return {'x': x0 + 18 * math.sin(1.5 * TAU * u + ph) * u, 'y': y0 - rise * (1 - (1 - u) ** 1.5),
                    'opacity': fade(u, 0.1, 0.5, 0.9), 'scaleX': 1 - 0.5 * u, 'scaleY': 1 - 0.5 * u}
        p = P('vs%d' % i, T, rnd.randrange(T), fn)
        dot(d, Lf, pad, p.key, 22, 6, sg, sc)
        keyp(a, p, ('x', 'y', 'opacity', 'scaleX', 'scaleY'))
    # shadow smoke rising behind (normal blend: it darkens what is behind the hunter)
    for i in range(16):
        T = rnd.choice((240, 480))
        side = rnd.choice((-1, 1)); x0 = CX + side * rnd.uniform(30, 140)
        rise = rnd.uniform(260, 460); ph = rnd.uniform(0, TAU); sz = rnd.uniform(0.8, 1.3)

        def fn(u, f, x0=x0, rise=rise, ph=ph, sz=sz, side=side):
            return {'x': x0 + side * 30 * u + 16 * math.sin(TAU * u + ph), 'y': FLOOR - 20 - rise * u,
                    'opacity': fade(u, 0.2, 0.5, 0.75), 'scaleX': sz * (0.7 + 0.8 * u), 'scaleY': sz * (0.7 + 0.8 * u)}
        p = P('smk%d' % i, T, rnd.randrange(T), fn)
        oval(d, Lb, pad, p.key, 110, 110, [(al(DARK, 0.8), 0), (al(DARK, 0.5), 0.5), (clear(DARK), 1)], CX, FLOOR, additive=False)
        keyp(a, p, ('x', 'y', 'opacity', 'scaleX', 'scaleY'))
    # the halo: a violet rim light, then a well of darkness right behind the hunter
    oval(d, Lg, pad, 'rim', 410, 600, [(al(VIOLET, 0.25), 0), (al(VIOLET, 0.35), 0.45), (al(VIOLET, 0.55), 0.68), (clear(VIOLET), 1)], CX, 350, 0.8)
    keyf(a, 'rim', lambda f: {'opacity': 0.75 + 0.2 * math.sin(TAU * 2 * f / LOOP), 'scaleX': 1 + 0.03 * math.sin(TAU * 2 * f / LOOP), 'scaleY': 1 + 0.03 * math.sin(TAU * 2 * f / LOOP)},
         ('opacity', 'scaleX', 'scaleY'))
    oval(d, Lg, pad, 'well', 380, 560, [(al(INK, 0.85), 0), (al(DARK, 0.6), 0.45), (clear(DARK), 1)], CX, 360, 0.85, additive=False)
    keyf(a, 'well', lambda f: {'opacity': 0.8 + 0.1 * math.sin(TAU * 2 * f / LOOP)}, ('opacity',))
    oval(d, Lg, pad, 'ground', 400, 60, [(al(VIOLET, 0.7), 0), (al(VIOLET, 0.35), 0.4), (clear(VIOLET), 1)], CX, FLOOR, 0.7)
    keyf(a, 'ground', lambda f: {'opacity': 0.7 + 0.15 * math.sin(TAU * 3 * f / LOOP)}, ('opacity',))
    return Lf, Lb, Lg


def stardust(d, a, rnd):
    LAV, PINK, SKY, WHITE = 'FFE9D5FF', 'FFF0ABFC', 'FF93C5FD', 'FFFFFFFF'
    Lf, Lb, Lg = [], [], []
    pad = '    '
    sgl = [(al(LAV, 0.75), 0), (al(PINK, 0.3), 0.35), (clear(LAV), 1)]
    k = 0
    for (yc, rx, ry, n, dirn, r) in ((480, 178, 40, 8, 1, 9), (250, 160, 32, 7, -1, 8)):
        th0 = rnd.uniform(0, TAU)
        for j in range(n):
            fn0 = orbit_fn(th0 + TAU * j / n + rnd.uniform(-0.2, 0.2), dirn, yc, rx, ry, rnd.uniform(0.75, 1.25), rnd.uniform(4, 9), rnd.uniform(0, TAU), bob=rnd.uniform(3, 9))
            star(d, Lf, pad, 'sf%d' % k, r, WHITE, 40, sgl)
            star(d, Lb, pad, 'sb%d' % k, r, WHITE, 40, sgl)
            key_orbit(a, 'sf%d' % k, 'sb%d' % k, fn0, LOOP, 0)
            k += 1
    # stars that pop in place and fade (front)
    for i in range(10):
        x0 = CX + rnd.uniform(-170, 170); y0 = rnd.uniform(70, 600); rot0 = rnd.uniform(0, 45)

        def fn(u, f, x0=x0, y0=y0, rot0=rot0):
            if u < 0.03: s = 1.5 * u / 0.03
            elif u < 0.12: s = 1.5 - 0.6 * (u - 0.03) / 0.09
            elif u < 0.3: s = 0.9 * (1 - (u - 0.12) / 0.18)
            else: s = 0.0
            return {'x': x0, 'y': y0, 'opacity': 1.0 if s > 0 else 0.0, 'scaleX': max(0.0, s), 'scaleY': max(0.0, s), 'rotation': rot0 + 60 * u}
        p = P('pop%d' % i, 240, rnd.randrange(240), fn)
        star(d, Lf, pad, p.key, 11, WHITE, 46, sgl)
        keyp(a, p, ('x', 'y', 'opacity', 'scaleX', 'scaleY', 'rotation'), 40)
    # dust: fine specks drifting up through it all
    dg = [(al(WHITE, 0.95), 0), (al(LAV, 0.4), 0.4), (clear(LAV), 1)]
    for i in range(30):
        T = rnd.choice((240, 480))
        x0 = CX + rnd.uniform(-175, 175); y0 = FLOOR - rnd.uniform(0, 520)
        rise = min(rnd.uniform(60, 160), y0 - 40); ph = rnd.uniform(0, TAU); tw = rnd.uniform(4, 10)

        def fn(u, f, x0=x0, y0=y0, rise=rise, ph=ph, tw=tw):
            return {'x': x0 + 10 * math.sin(TAU * u + ph), 'y': y0 - rise * u,
                    'opacity': fade(u, 0.2, 0.4, 0.9) * (0.4 + 0.6 * abs(math.sin(tw * TAU * u + ph))), 'scaleX': 1, 'scaleY': 1}
        p = P('dust%d' % i, T, rnd.randrange(T), fn)
        oval(d, (Lf if i % 2 else Lb), pad, p.key, 7, 7, dg, x0, y0)
        keyp(a, p, ('x', 'y', 'opacity', 'scaleX', 'scaleY'))
    # the nebula behind: three soft clouds drifting and breathing
    for key, col, x, y, w, h, ph in (('neb0', LAV, CX - 40, 300, 360, 440, 0.0), ('neb1', PINK, CX + 50, 400, 330, 400, 2.1), ('neb2', SKY, CX, 200, 300, 320, 4.2)):
        oval(d, Lg, pad, key, w, h, [(al(col, 0.6), 0), (al(col, 0.3), 0.45), (clear(col), 1)], x, y, 0.8)
        keyf(a, key, lambda f, x=x, ph=ph: {'x': x + 16 * math.sin(TAU * f / LOOP + ph), 'opacity': 0.7 + 0.25 * math.sin(TAU * 2 * f / LOOP + ph),
                                            'scaleX': 1 + 0.06 * math.sin(TAU * f / LOOP + ph), 'scaleY': 1 + 0.06 * math.sin(TAU * f / LOOP + ph)},
             ('x', 'opacity', 'scaleX', 'scaleY'))
    oval(d, Lg, pad, 'ground', 400, 60, [(al(WHITE, 0.6), 0), (al(LAV, 0.4), 0.35), (clear(LAV), 1)], CX, FLOOR, 0.7)
    keyf(a, 'ground', lambda f: {'opacity': 0.7 + 0.15 * math.sin(TAU * 3 * f / LOOP)}, ('opacity',))
    return Lf, Lb, Lg


MAKERS = {'motes': motes, 'storm': storm, 'void': void, 'stardust': stardust}
SEEDS = {'motes': 2512, 'storm': 7731, 'void': 4409, 'stardust': 9120}


def build(aid, bg=None):
    if aid == 'embers': return E.build(bg)
    name = 'aura_' + aid
    d = Doc(); L = []
    sm = d.id('sm')
    L.append('<Rive version="1" kind="fragment">')
    L.append('<Artboard defaultStateMachineId="%s" styleId="%s" width="%d" height="%d" name="%s" id="%s">' % (sm, d.id('abstyle'), W, H, name, d.id('artboard')))
    L.append('<LayoutComponentStyle name="Artboard Style" id="%s"/>' % d.id('abstyle'))
    a = Anim(d, 'burn', LOOP, 'L', loop=True)
    Lf, Lb, Lg = MAKERS[aid](d, a, random.Random(SEEDS[aid]))
    for key, lines in (('front', Lf), (None, None), ('back', Lb), ('glows', Lg)):
        if key is None:
            L.append('  <Image x="%s" y="%s" assetId="%s" name="hunter" id="%s"/>' % (fmt(CX), fmt(PIC_CY), d.id('asset:hunter'), d.id('img')))
            continue
        node_open(d, L, '  ', key, 0, 0)
        L.extend(lines)
        L.append('  </Node>')
    if bg:
        L.append('  <Shape x="%s" y="%s" name="bg"><Rectangle width="%d" height="%d" name="r"/><Fill name="f"><SolidColor colorValue="%s" name="c"/></Fill></Shape>'
                 % (fmt(CX), fmt(H / 2.0), W, H, bg))
    L.append('<StateMachine name="Aura" id="%s">' % sm)
    L.append('  <StateMachineLayer name="Aura" id="%s">' % d.id('layer'))
    L.append('    <AnyState x="0" y="-200" id="%s"/>' % d.id('st:any'))
    L.append('    <ExitState x="600" y="-200" id="%s"/>' % d.id('st:exit'))
    L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (d.id('st:entry'), d.id('st:burn')))
    L.append('    <AnimationState x="300" y="0" animationId="%s" id="%s"/>' % (d.id('anim:burn'), d.id('st:burn')))
    L.append('  </StateMachineLayer>')
    L.append('</StateMachine>')
    write_anims(d, L)
    L.append('</Artboard>')
    L.append('<ImageAsset file="hunter.png" exportTypeValue="referenced" assetId="702" width="%d" height="%d" name="hunter" id="%s"/>'
             % (PIC_W, PIC_H, d.id('asset:hunter')))
    L.append('</Rive>')
    return '\n'.join(L) + '\n'


def write_project(aid, out, picture=None, bg=None):
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, 'scene.rml'), 'w', encoding='utf-8', newline='\n').write(build(aid, bg))
    open(os.path.join(out, 'rive.yaml'), 'w', encoding='utf-8', newline='\n').write('name: aura_%s\noutput:\n  dir: build\n' % aid)
    fit_picture(picture or os.path.join(ROOT, 'avatar-base.png')).save(os.path.join(out, 'hunter.png'))
    if not bg:
        open(os.path.join(out, '.gitignore'), 'w', newline='\n').write('build/\n')
    return out


def frames(aid, outdir, picture=None, every=2):
    """one loop over black (f000.png ..., every `every` frames) and the fitted picture (picture.png). Lay a frame B on a
    ground G as B + G * (1 - the picture's alpha): the light adds to what is behind it, the picture covers it. (Void's
    smoke darkens rather than adds; on the card's dark ground the difference is small.)"""
    tmp = tempfile.mkdtemp(prefix='aura_')
    proj = write_project(aid, os.path.join(tmp, 'k'), picture, 'FF000000')
    fr_list = list(range(0, LOOP, every))
    cmds, at = [], 0
    for fr in fr_list:
        if fr > at: cmds.append('advance %d' % (fr - at)); at = fr
        cmds.append('screenshot %s' % os.path.join(proj, 'f%03d.png' % fr).replace('\\', '/'))
    cmds.append('quit')
    cf = os.path.join(proj, 'cmds.txt')
    open(cf, 'w', newline='\n').write('\n'.join(cmds) + '\n')
    r = subprocess.run([rive_exe(), proj, '--commands=%s' % cf], capture_output=True, text=True)
    if r.returncode:
        print(r.stdout[-2000:], r.stderr[-2000:]); raise SystemExit('capture failed')
    os.makedirs(outdir, exist_ok=True)
    for fr in fr_list:
        shutil.copy(os.path.join(proj, 'f%03d.png' % fr), os.path.join(outdir, 'f%03d.png' % fr))
    fit_picture(picture or os.path.join(ROOT, 'avatar-base.png')).save(os.path.join(outdir, 'picture.png'))
    shutil.rmtree(tmp, ignore_errors=True)
    print('aura_%s: %d frames over black -> %s' % (aid, len(fr_list), outdir))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', choices=IDS)
    ap.add_argument('--out'); ap.add_argument('--picture'); ap.add_argument('--bg'); ap.add_argument('--frames')
    ap.add_argument('--every', type=int, default=2)
    o = ap.parse_args()
    ids = [o.only] if o.only else list(IDS)
    for aid in ids:
        if o.frames:
            frames(aid, o.frames if o.only else os.path.join(o.frames, aid), o.picture, o.every)
        else:
            out = o.out if (o.out and o.only) else os.path.join(ROOT, 'assets', 'rive-src', 'aura_' + aid, 'rig')
            print('wrote', write_project(aid, out, o.picture, o.bg))


if __name__ == '__main__':
    main()
