"""The Steps board's top three wear their own aura (owner 2026-12-06: "yeah top 3 get to show their personal auras").

The Wardrobe auras (tools/rive/build_auras.py) wrap a standing hunter on the profile card. On the board a hunter is a
round crest, so each aura gets a small round twin that circles the crest instead:

  lb_aura_motes     gold motes on two rings turning opposite ways, motes drifting up, a soft gold band breathing
  lb_aura_embers    a band of fire round the crest flickering, embers rising off it
  lb_aura_storm     lightning crackles round the ring in bursts, the band flares cold with each strike, sparks run round
  lb_aura_void      a ring of darkness, violet tendrils turning round it, wisps rising
  lb_aura_stardust  stars turning on two rings, twinkling, over a soft nebula; dust drifting

Same contract as lb_ring_silver (the app lays both out the same way): artboard 400 x 400, the crest's centre at
(200, 200), its radius 100 (k = crest width / 200), state machine "Ring", entry -> `turn`, one seamless 6 s loop.
Drawn over the crest, so nothing but light (additive) falls inside the ring, and the void's darkness only outside it.

    py -3.12 tools/rive/build_lb_crest_auras.py                       -> assets/rive-src/lb_aura_<id>/rig for all five
    py -3.12 tools/rive/build_lb_crest_auras.py --only storm --frames <dir>   (over black, every 2nd frame)
"""
import argparse, math, os, random, shutil, subprocess, sys, tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_reward_rigs import Doc, Anim, write_anims, fmt, node_open, poly_path, ROOT   # noqa: E402
from build_shadow import stops_xml                                                    # noqa: E402
from build_aura_embers import P, fade, oval, rive_exe                                  # noqa: E402
from build_auras import keyp, dot, star, al, clear, strike_keys                       # noqa: E402
import build_aura_embers as _E, build_auras as _A   # noqa: E402

LOOP = 360
_E.LOOP = _A.LOOP = LOOP   # the particle helpers key one loop of this rig's length
TAU = 2 * math.pi
C, R = 200, 100
IDS = ('motes', 'embers', 'storm', 'void', 'stardust')


def soft(c, a=0.95):
    return [(al(c, a), 0), (al(c, a * 0.47), 0.35), (clear(c), 1)]


def hot(c_core, c_glow):
    return [(c_core, 0), (c_core, 0.45), (clear(c_glow), 1)]


def donut(d, L, pad, key, r_in, r_out, col, peak, opacity, additive=True):
    """a band of colour between two radii, soft both sides"""
    D = 2.0 * r_out / 0.92
    s_in, s_mid, s_out = r_in / (D / 2.0), (r_in + r_out) / D, r_out / (D / 2.0)
    oval(d, L, pad, key, D, D, [(clear(col), 0), (clear(col), max(0.0, s_in - 0.04)), (al(col, peak), s_mid),
                                 (clear(col), min(1.0, s_out)), (clear(col), 1)], C, C, opacity, additive)


def breathe(a, key, lo, hi, per=180):
    ks = []
    for f in range(0, LOOP + 1, per // 2):
        ks.append((f, lo if (f // (per // 2)) % 2 == 0 else hi, 'io'))
    a.k(key, 'opacity', ks)


def twinkle(a, key, rnd, peak=1.0):
    ph = rnd.uniform(0, 1); per = rnd.choice((90, 120, 180))
    a.k(key, 'opacity', [(f, peak * max(0.0, math.sin(math.pi * ((f / float(per) + ph) % 1.0))) ** 2, 'lin') for f in range(0, LOOP + 1, 15)])


def turning(a, key, dirn, turns=1):
    a.k(key, 'rotation', [(0, 0, 'lin'), (LOOP, dirn * turns * TAU, 'lin')])


def risers(d, L, a, pad, rnd, n, glow, core, prefix, lower_only=True, rise=(90, 150), sway=12, peak=0.85, gd=26, cd=6):
    """particles leaving the ring and drifting up (only where their path stays off the portrait)"""
    for i in range(n):
        T = rnd.choice((90, 120, 180))
        th = rnd.uniform(0, TAU)
        while not (math.sin(th) < -0.15 or abs(math.cos(th)) > (0.82 if lower_only else 0.9)):
            th = rnd.uniform(0, TAU)   # never across the face: from the top half, or the far sides going up past it
        rr = R + rnd.uniform(4, 16)
        x0, y0 = C + rr * math.cos(th), C + rr * math.sin(th)
        up = rnd.uniform(*rise); ph = rnd.uniform(0, TAU); sz = rnd.uniform(0.6, 1.0)

        def fn(u, f, x0=x0, y0=y0, up=up, ph=ph, sz=sz):
            return {'x': x0 + sway * math.sin(TAU * u + ph), 'y': y0 - up * u, 'opacity': peak * fade(u, 0.12, 0.45),
                    'scaleX': sz * (1 - 0.4 * u), 'scaleY': sz * (1 - 0.4 * u)}
        p = P('%s%d' % (prefix, i), T, rnd.randrange(T), fn)
        dot(d, L, pad, p.key, gd, cd, glow, core)
        keyp(a, p, ('x', 'y', 'opacity', 'scaleX', 'scaleY'))


def ring_of(d, L, a, pad, key, n, radius, make, dirn, turns=1):
    """n bodies on a ring that turns; make(i, x, y) writes one body (its key) and keys its own look"""
    node_open(d, L, pad, key, C, C)
    for i in range(n):
        th = i * TAU / n
        make(i, radius * math.cos(th), radius * math.sin(th))
    L.append('%s</Node>' % pad)
    turning(a, key, dirn, turns)


# ── the five ───────────────────────────────────────────────────────────────────────────────────────────────────────
def motes(d, L, a, rnd, pad):
    GOLD, PALE, WARM = 'FFF5B842', 'FFFFF1C4', 'FFE08A1E'
    g, c = soft(GOLD), hot(PALE, GOLD)
    risers(d, L, a, pad, rnd, 12, g, c, 'mo', lower_only=False, rise=(60, 120), peak=0.8, gd=22, cd=5)

    def m1(i, x, y):
        k = 'ra%d' % i; dot(d, L, pad + '  ', k, 30, 7, g, c, x, y); twinkle(a, k, rnd)

    def m2(i, x, y):
        k = 'rb%d' % i; dot(d, L, pad + '  ', k, 24, 5, g, c, x, y); twinkle(a, k, rnd, 0.8)
    ring_of(d, L, a, pad, 'ringA', 8, R + 16, m1, 1)
    ring_of(d, L, a, pad, 'ringB', 6, R + 38, m2, -1)
    donut(d, L, pad, 'band', R - 4, R + 46, GOLD, 0.5, 0.7)
    breathe(a, 'band', 0.45, 0.95)
    donut(d, L, pad, 'halo', R + 10, R + 90, WARM, 0.22, 0.7)
    breathe(a, 'halo', 0.5, 1.0, 360)


def embers(d, L, a, rnd, pad):
    WHITE_HOT, GOLD, ORANGE, RED = 'FFFFF3D6', 'FFFFC266', 'FFFF7A2E', 'FFE2431A'
    risers(d, L, a, pad, rnd, 10, soft(ORANGE), hot(WHITE_HOT, GOLD), 'eh', lower_only=False, rise=(110, 170), sway=16, peak=0.95, gd=26, cd=6)
    risers(d, L, a, pad, rnd, 10, soft(RED, 0.8), hot(GOLD, ORANGE), 'er', lower_only=True, rise=(150, 230), sway=20, peak=0.8, gd=20, cd=5)
    # the fire band: two layers flickering out of step
    donut(d, L, pad, 'fireA', R - 2, R + 34, GOLD, 0.55, 0.8)
    donut(d, L, pad, 'fireB', R + 2, R + 56, ORANGE, 0.5, 0.8)
    for key, per in (('fireA', 24), ('fireB', 36)):
        ks = [(f, 0.55 + 0.45 * abs(math.sin(f * 1.7 / per) * math.sin(f * 0.9 / per + 1.3)), 'lin') for f in range(0, LOOP, 6)]
        ks.append((LOOP, ks[0][1], 'lin'))
        a.k(key, 'opacity', ks)
    donut(d, L, pad, 'heat', R + 10, R + 96, RED, 0.25, 0.8)
    breathe(a, 'heat', 0.5, 1.0, 120)


def bolt_pts(rnd, a0, span, n=13):
    pts = []
    for j in range(n):
        th = a0 + span * j / (n - 1.0)
        rr = R + 12 + ((6 if j % 2 else -6) * rnd.uniform(0.4, 1.3) if 0 < j < n - 1 else rnd.uniform(-2, 2))
        pts.append((C + rr * math.cos(th), C + rr * math.sin(th)))
    return pts


def storm(d, L, a, rnd, pad):
    BLUE, ICE, WHITE, DEEPB = 'FF7DD3FC', 'FFBAE6FD', 'FFFFFFFF', 'FF0EA5E9'
    times_all = []
    for b in range(6):
        key = 'bolt%d' % b
        node_open(d, L, pad, key, 0, 0, opacity=0)
        pts = bolt_pts(rnd, rnd.uniform(0, TAU), math.radians(rnd.uniform(60, 95)))
        for th, col in ((2.5, WHITE), (6, al(ICE, 0.6)), (15, al(BLUE, 0.28))):
            L.append('%s  <Shape name="s">' % pad)
            poly_path(L, pad + '    ', [(x, y) for x, y in pts], closed=False)
            L.append('%s    <Stroke thickness="%s" cap="round" join="round" transformAffectsStroke="false" blendModeValue="12" name="k"><SolidColor colorValue="%s" name="c"/></Stroke>'
                     % (pad, fmt(th), col))
            L.append('%s  </Shape>' % pad)
        L.append('%s</Node>' % pad)
        times = sorted(rnd.sample(range(10 + b * 3, LOOP - 30, 18), 4))
        times_all += times
        strike_keys(a, key, times, {'opacity': (0.0, 1.0)}, fall=18)

    def sp(i, x, y):
        k = 'sp%d' % i; dot(d, L, pad + '  ', k, 22, 5, soft(BLUE), hot(WHITE, ICE), x, y); twinkle(a, k, rnd)
    ring_of(d, L, a, pad, 'sparks', 7, R + 26, sp, 1, 2)
    risers(d, L, a, pad, rnd, 8, soft(ICE), hot(WHITE, BLUE), 'cu', lower_only=False, rise=(70, 130), sway=6, peak=0.75, gd=18, cd=4)
    donut(d, L, pad, 'band', R - 4, R + 40, ICE, 0.45, 0.0)
    strike_keys(a, 'band', times_all, {'opacity': (0.35, 1.0)}, fall=20)
    donut(d, L, pad, 'cold', R + 8, R + 96, DEEPB, 0.3, 0.0)
    strike_keys(a, 'cold', times_all, {'opacity': (0.4, 1.0)}, fall=26)


def void(d, L, a, rnd, pad):
    VIOLET, LILAC, DARK = 'FF8B5CF6', 'FFC4B5FD', 'FF1A0B33'
    risers(d, L, a, pad, rnd, 12, soft(VIOLET, 0.85), hot('FFF5F3FF', LILAC), 'wi', lower_only=False, rise=(80, 150), sway=22, peak=0.8, gd=24, cd=5)
    # tendrils: three comets of violet light turning round the ring
    node_open(d, L, pad, 'tendrils', C, C)
    for t in range(3):
        for j in range(12):
            th = t * TAU / 3 - j * math.radians(5)
            rr = R + 18 + 10 * math.sin(j * 0.6)
            s = 1 - j * 0.06
            key = 'td%d_%d' % (t, j)
            node_open(d, L, pad + '  ', key, rr * math.cos(th), rr * math.sin(th), opacity=max(0.06, 1 - j * 0.08), sx=s, sy=s)
            dot(d, L, pad + '    ', key + 'd', 30 if j else 44, 6 if j else 10, soft(VIOLET), hot(LILAC, VIOLET), 0, 0)
            a.hold(key + 'd', 'opacity', 1.0)
            L.append('%s  </Node>' % pad)
    L.append('%s</Node>' % pad)
    turning(a, 'tendrils', -1)
    donut(d, L, pad, 'glow', R - 4, R + 30, VIOLET, 0.55, 0.8)
    breathe(a, 'glow', 0.45, 0.95)
    # the darkness: outside the ring only, normal paint (last: under the light)
    donut(d, L, pad, 'dark', R + 6, R + 80, DARK, 0.85, 0.85, additive=False)
    breathe(a, 'dark', 0.7, 1.0, 360)


def stardust(d, L, a, rnd, pad):
    LAV, PINK, SKY, WHITE = 'FFE9D5FF', 'FFF0ABFC', 'FF93C5FD', 'FFFFFFFF'

    def s1(i, x, y):
        k = 'sa%d' % i; star(d, L, pad + '  ', k, 13, WHITE, 40, soft(LAV, 0.8), x, y); twinkle(a, k, rnd)

    def s2(i, x, y):
        k = 'sb%d' % i; star(d, L, pad + '  ', k, 9, LAV, 30, soft(SKY, 0.8), x, y); twinkle(a, k, rnd, 0.85)
    ring_of(d, L, a, pad, 'starsA', 6, R + 20, s1, 1)
    ring_of(d, L, a, pad, 'starsB', 5, R + 46, s2, -1)
    risers(d, L, a, pad, rnd, 12, soft(PINK, 0.7), hot(WHITE, LAV), 'du', lower_only=False, rise=(40, 90), sway=18, peak=0.7, gd=18, cd=4)
    donut(d, L, pad, 'nebA', R - 2, R + 44, PINK, 0.4, 0.8)
    donut(d, L, pad, 'nebB', R + 14, R + 84, SKY, 0.3, 0.8)
    breathe(a, 'nebA', 0.5, 1.0)
    a.k('nebB', 'opacity', [(0, 1.0, 'io'), (90, 0.5, 'io'), (180, 1.0, 'io'), (270, 0.5, 'io'), (LOOP, 1.0, 'io')])


MAKERS = {'motes': motes, 'embers': embers, 'storm': storm, 'void': void, 'stardust': stardust}
SEEDS = {'motes': 611, 'embers': 612, 'storm': 613, 'void': 614, 'stardust': 615}


def build(aid, bg=None):
    name = 'lb_aura_' + aid
    d = Doc(); L = []
    sm = d.id('sm')
    L.append('<Rive version="1" kind="fragment">')
    L.append('<Artboard defaultStateMachineId="%s" styleId="%s" width="400" height="400" name="%s" id="%s">' % (sm, d.id('abstyle'), name, d.id('artboard')))
    L.append('<LayoutComponentStyle name="Artboard Style" id="%s"/>' % d.id('abstyle'))
    a = Anim(d, 'turn', LOOP, 'L', loop=True)
    MAKERS[aid](d, L, a, random.Random(SEEDS[aid]), '  ')
    if bg:
        L.append('  <Shape x="200" y="200" name="bg"><Rectangle width="400" height="400" name="r"/><Fill name="f"><SolidColor colorValue="%s" name="c"/></Fill></Shape>' % bg)
    L.append('<StateMachine name="Ring" id="%s">' % sm)
    L.append('  <StateMachineLayer name="Ring" id="%s">' % d.id('layer'))
    L.append('    <AnyState x="0" y="-200" id="%s"/>' % d.id('st:any'))
    L.append('    <ExitState x="600" y="-200" id="%s"/>' % d.id('st:exit'))
    L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (d.id('st:entry'), d.id('st:turn')))
    L.append('    <AnimationState x="300" y="0" animationId="%s" id="%s"/>' % (d.id('anim:turn'), d.id('st:turn')))
    L.append('  </StateMachineLayer>')
    L.append('</StateMachine>')
    write_anims(d, L)
    L.append('</Artboard>')
    L.append('</Rive>')
    return '\n'.join(L) + '\n'


def write_project(aid, out, bg=None):
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, 'scene.rml'), 'w', encoding='utf-8', newline='\n').write(build(aid, bg))
    open(os.path.join(out, 'rive.yaml'), 'w', encoding='utf-8', newline='\n').write('name: lb_aura_%s\noutput:\n  dir: build\n' % aid)
    if not bg:
        open(os.path.join(out, '.gitignore'), 'w', newline='\n').write('build/\n')
    return out


def frames(aid, outdir, every=2):
    tmp = tempfile.mkdtemp(prefix='lba_')
    proj = write_project(aid, os.path.join(tmp, 'k'), 'FF000000')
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
    shutil.rmtree(tmp, ignore_errors=True)
    print('lb_aura_%s: %d frames over black -> %s' % (aid, len(fr_list), outdir))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', choices=IDS)
    ap.add_argument('--out'); ap.add_argument('--bg'); ap.add_argument('--frames')
    ap.add_argument('--every', type=int, default=2)
    o = ap.parse_args()
    if o.frames: frames(o.only, o.frames, o.every); return
    for aid in ([o.only] if o.only else IDS):
        out = o.out if (o.out and o.only) else os.path.join(ROOT, 'assets', 'rive-src', 'lb_aura_' + aid, 'rig')
        print('wrote', write_project(aid, out, o.bg))


if __name__ == '__main__':
    main()
