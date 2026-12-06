"""Writes the Embers aura (the Wardrobe aura "Embers", worn on the profile card) as an RML project for the Rive CLI, the
same scripted route as the other rigs (build_reward_rigs.py: Doc / Anim / write_anims).

Owner 2026-12-06: "Could Rive make these auras more dramatic and strong effect" -> "start with embers so that I can
just see it". The CSS aura is 14 orange dots; this is a fire that burns around the hunter.

    py -3.12 tools/rive/build_aura_embers.py                                   -> assets/rive-src/aura_embers/rig/
    py -3.12 tools/rive/build_aura_embers.py --out <dir> --picture <png> --bg FF0B0B1A
        a copy with that picture as its hunter.png and an opaque backdrop (for CLI captures)
    py -3.12 tools/rive/build_aura_embers.py --frames <dir> [--picture <png>] [--every 2]
        renders one loop headless with `rive --commands` (true alpha: a black and a white capture, solved per pixel)

aura_embers  (artboard 480 x 640, transparent, 60 fps, state machine "Aura")
  image   hunter   a REFERENCED 400 x 600 image (the hunter_idle contract: the app draws the hunter's picture into a
                   400 x 600 canvas, contain fit, bottom-centred). It sits at x 40..440, y 30..630: 40 units of room
                   either side and 30 above for the fire and the sparks, 10 below for the ground glow.
  state   burn     one 8 s loop (480 frames), seamless: every particle's cycle divides the loop
  Paint order, back to front: the body glow (breathes, and surges once a loop at 6 s), the ground glow, the back fire
  (tongues rising from the floor; the picture hides the middle, so they burn round the silhouette), the picture, the
  low flames licking the feet, the sparks rising in front.
  No feathers (the web runtime draws a feather hard): every soft edge is a radial gradient that fades to clear by itself.
"""
import argparse, math, os, random, shutil, subprocess, sys, tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_reward_rigs import Doc, Anim, write_anims, fmt, node_open, ROOT   # noqa: E402
from build_shadow import stops_xml                                         # noqa: E402

NAME = 'aura_embers'
W, H = 480, 640
PIC_W, PIC_H = 400, 600
CX = W / 2.0
PIC_CY = 30 + PIC_H / 2.0          # the picture's centre (330)
FLOOR = 626.0                      # where the feet stand
LOOP = 480                         # frames (8 s at 60 fps)
SURGE_AT, SURGE_LEN = 360, 70      # the once-a-loop surge: the glow swells, the fire leaps, a burst of sparks

# colours (ARGB)
WHITE_HOT = 'FFFFF3D6'
GOLD = 'FFFFC266'
ORANGE = 'FFFF7A2E'
RED = 'FFE2431A'
DEEP = 'FF8A1E0C'


def clear(argb):
    return '00' + argb[2:]


def alpha(argb, a):
    return '%02X' % int(round(255 * a)) + argb[2:]


# ------------------------------------------------------------------------------------------------------------------
# particles: each one a periodic function of its own progress u (0..1) through a cycle of T frames
# ------------------------------------------------------------------------------------------------------------------
class P:
    def __init__(self, key, T, off, fn):
        assert LOOP % T == 0, (key, T)
        self.key, self.T, self.off, self.fn = key, T, off, fn

    def at(self, f):
        u = ((f + self.off) % self.T) / float(self.T)
        return self.fn(u, f)


def sample_frames(p, per_cycle=12):
    """the frames to key: per_cycle points through every cycle, each cycle's start, and the frame before it (its end)"""
    fs = {0, LOOP}
    step = p.T / float(per_cycle)
    first = -((p.off) % p.T)                 # a frame where u == 0 (may be <= 0)
    b = first
    while b <= LOOP + p.T:
        for j in range(per_cycle):
            fs.add(int(round(b + j * step)))
        fs.add(b); fs.add(b - 1)
        b += p.T
    return sorted(f for f in fs if 0 <= f <= LOOP)


def cycle_ends(p):
    """the frames just before a cycle starts again (their keys hold, so the jump back to the start is a step)"""
    first = -((p.off) % p.T)
    return {first + k * p.T - 1 for k in range(0, LOOP // p.T + 3)}


def key_particle(a, p, props):
    fs = sample_frames(p)
    ends = cycle_ends(p)
    vals = {f: p.at(f) for f in fs}
    for f in fs:   # a cycle's last frame holds the end of that cycle (the next frame starts the new one)
        if f in ends:
            v = p.fn(1 - 1e-6, f)
            vals[f] = v
    # at a cycle's start frame the value is the new cycle's; the frame before holds the old cycle's end. Both fade to 0
    # opacity, so the jump between them never shows.
    for prop in props:
        a.k(p.key, prop, [(f, vals[f][prop], 'hold' if f in ends else 'lin') for f in fs])


def fade(u, a_in=0.12, a_out=0.45, peak=1.0):
    if u < a_in: return peak * u / a_in
    if u > 1 - a_out: return peak * max(0.0, (1 - u) / a_out) ** 1.3
    return peak


def surge(f):
    """0..1..0 around SURGE_AT (a quick rise, a slower fall)"""
    d = f - SURGE_AT
    if d < -12 or d > SURGE_LEN: return 0.0
    if d < 0: return 1 + d / 12.0 if d > -12 else 0.0
    return max(0.0, 1 - d / float(SURGE_LEN)) ** 1.5 if d > 0 else 1.0


# ------------------------------------------------------------------------------------------------------------------
# shapes
# ------------------------------------------------------------------------------------------------------------------
def oval(d, L, pad, key, w, h, stops, x=0.0, y=0.0, opacity=0.0, additive=True):
    """a soft blob w x h: a round radial gradient on an inner node squashed to w/h, on an animated node `key`"""
    node_open(d, L, pad, key, x, y, opacity=opacity)
    L.append('%s  <Node x="0" y="0" scaleX="%s" scaleY="1" name="sq">' % (pad, fmt(w / float(h))))
    L.append('%s    <Shape name="s"><Ellipse width="%s" height="%s" name="e"/><Fill%s name="f">'
             '<RadialGradient startX="0" startY="0" endX="%s" endY="0" name="g">%s</RadialGradient></Fill></Shape>'
             % (pad, fmt(h), fmt(h), ' blendModeValue="12"' if additive else '', fmt(h / 2.0), stops_xml(stops)))
    L.append('%s  </Node>' % pad)
    L.append('%s</Node>' % pad)


FLAME_STOPS = [(WHITE_HOT, 0), (alpha(GOLD, 0.95), 0.22), (alpha(ORANGE, 0.75), 0.5), (alpha(RED, 0.35), 0.78), (clear(RED), 1)]
DEEP_STOPS = [(alpha(ORANGE, 0.85), 0), (alpha(RED, 0.6), 0.45), (alpha(DEEP, 0.25), 0.8), (clear(DEEP), 1)]
SPARK_GLOW = [(alpha(GOLD, 0.95), 0), (alpha(ORANGE, 0.55), 0.35), (clear(ORANGE), 1)]
SPARK_CORE = [(WHITE_HOT, 0), (WHITE_HOT, 0.45), (clear(GOLD), 1)]
BODY_GLOW = [(alpha(ORANGE, 0.7), 0), (alpha(RED, 0.45), 0.4), (alpha(DEEP, 0.18), 0.72), (clear(DEEP), 1)]
GROUND_GLOW = [(alpha(GOLD, 0.9), 0), (alpha(ORANGE, 0.6), 0.35), (alpha(RED, 0.2), 0.7), (clear(RED), 1)]


def build(bg=None, picture_name='hunter.png'):
    rnd = random.Random(20261206)
    d = Doc(); L = []
    ab, sm = d.id('artboard'), d.id('sm')
    L.append('<Rive version="1" kind="fragment">')
    L.append('<Artboard defaultStateMachineId="%s" styleId="%s" width="%d" height="%d" name="%s" id="%s">' % (sm, d.id('abstyle'), W, H, NAME, ab))
    L.append('<LayoutComponentStyle name="Artboard Style" id="%s"/>' % d.id('abstyle'))
    a = Anim(d, 'burn', LOOP, 'L', loop=True)
    parts = []   # (P, props)

    # draw order: the FIRST declared paints on TOP. So: sparks, low flames, picture, back fire, ground glow, body glow, bg.
    # --- sparks, in front ---------------------------------------------------------------------------------------
    sparks = []
    for i in range(36):
        T = rnd.choice((120, 160, 240, 240))
        x0 = CX + rnd.uniform(-165, 165)
        y0 = FLOOR - rnd.uniform(0, 230) * (0.4 + 0.6 * min(1.0, abs(x0 - CX) / 150.0))
        rise = min(rnd.uniform(240, 470), (y0 - 30) / 1.25)   # the surge lifts a spark 25% higher: it still fades inside the artboard
        sway, freq, ph = rnd.uniform(8, 30), rnd.uniform(0.8, 2.2), rnd.uniform(0, 6.28)
        drift = rnd.uniform(-40, 40)
        size = rnd.uniform(0.7, 1.35)
        flick = rnd.uniform(5, 11)
        hot = rnd.random() < 0.35

        def fn(u, f, x0=x0, y0=y0, rise=rise, sway=sway, freq=freq, ph=ph, drift=drift, size=size, flick=flick, hot=hot):
            e = 1 - (1 - u) ** 1.6
            s = surge(f)
            op = fade(u, 0.08, 0.5) * (0.78 + 0.22 * math.sin(flick * 6.283 * u + ph)) * (1 + 0.4 * s)
            sc = size * (1 - 0.55 * u) * (1.25 if hot else 1.0)
            return {'x': x0 + drift * e + sway * math.sin(freq * 6.283 * u + ph) * u,
                    'y': y0 - rise * e * (1 + 0.25 * s), 'opacity': min(1.0, op), 'scaleX': sc, 'scaleY': sc}
        sparks.append(P('spark%d' % i, T, rnd.randrange(T), fn))
    P_ = '  '
    node_open(d, L, P_, 'front', 0, 0)
    Q = P_ + '  '
    for p in sparks:
        node_open(d, L, Q, p.key, CX, FLOOR, opacity=0)
        L.append('%s  <Shape name="core"><Ellipse width="7" height="7" name="e"/><Fill blendModeValue="12" name="f">'
                 '<RadialGradient startX="0" startY="0" endX="3.5" endY="0" name="g">%s</RadialGradient></Fill></Shape>' % (Q, stops_xml(SPARK_CORE)))
        L.append('%s  <Shape name="glow"><Ellipse width="26" height="26" name="e"/><Fill blendModeValue="12" name="f">'
                 '<RadialGradient startX="0" startY="0" endX="13" endY="0" name="g">%s</RadialGradient></Fill></Shape>' % (Q, stops_xml(SPARK_GLOW)))
        L.append('%s</Node>' % Q)
        parts.append((p, ('x', 'y', 'opacity', 'scaleX', 'scaleY')))

    # --- low flames licking the feet, in front --------------------------------------------------------------------
    for i in range(9):
        T = rnd.choice((96, 120))
        x0 = CX + (i - 4) * 30 + rnd.uniform(-10, 10)
        rise = rnd.uniform(34, 70) * (1 - 0.35 * abs(i - 4) / 4.0)
        ph = rnd.uniform(0, 6.28)

        def fn(u, f, x0=x0, rise=rise, ph=ph):
            s = surge(f)
            return {'x': x0 + 6 * math.sin(6.283 * u + ph), 'y': FLOOR + 4 - rise * u * (1 + 0.6 * s),
                    'opacity': fade(u, 0.15, 0.55, 0.62 + 0.3 * s), 'scaleX': 1 - 0.5 * u, 'scaleY': 0.7 + 1.1 * u}
        p = P('low%d' % i, T, rnd.randrange(T), fn)
        oval(d, L, Q, p.key, 22, 52, FLAME_STOPS, CX, FLOOR)
        parts.append((p, ('x', 'y', 'opacity', 'scaleX', 'scaleY')))
    L.append('%s</Node>' % P_)

    # --- the picture ----------------------------------------------------------------------------------------------
    L.append('%s<Image x="%s" y="%s" assetId="%s" name="hunter" id="%s"/>' % (P_, fmt(CX), fmt(PIC_CY), d.id('asset:hunter'), d.id('img')))

    # --- the back fire: tongues rising from the floor round the silhouette ---------------------------------------
    node_open(d, L, P_, 'back', 0, 0)
    for i in range(36):
        T = rnd.choice((96, 120, 120, 240))
        side = rnd.choice((-1, 1))
        off = rnd.uniform(30, 150)
        x0 = CX + side * off
        big = rnd.random() < 0.45
        tall = (1.0 - 0.5 * max(0.0, (off - 70) / 80.0))
        rise = rnd.uniform(260, 500) * tall * (1.1 if big else 1.0)
        ph, sway = rnd.uniform(0, 6.28), rnd.uniform(8, 22)
        size = rnd.uniform(0.85, 1.25) * (1.35 if big else 1.0)

        def fn(u, f, x0=x0, rise=rise, ph=ph, sway=sway, size=size, side=side, big=big):
            s = surge(f)
            e = u ** 0.85
            return {'x': x0 - side * 18 * e + sway * math.sin(6.283 * (1.3 * u) + ph) * e,
                    'y': FLOOR + 10 - rise * e * (1 + 0.35 * s),
                    'opacity': fade(u, 0.14, 0.5, (0.55 if big else 0.8) + 0.2 * s),
                    'scaleX': size * (1 - 0.6 * u), 'scaleY': size * (0.8 + 1.5 * u)}
        p = P('fire%d' % i, T, rnd.randrange(T), fn)
        if big:
            oval(d, L, P_ + '  ', p.key, 64, 150, DEEP_STOPS, CX, FLOOR)
        else:
            oval(d, L, P_ + '  ', p.key, 34, 104, FLAME_STOPS, CX, FLOOR)
        parts.append((p, ('x', 'y', 'opacity', 'scaleX', 'scaleY')))
    L.append('%s</Node>' % P_)

    # --- the ground glow and the body glow ----------------------------------------------------------------------
    gg = P('ground', LOOP, 0, lambda u, f: {'opacity': 0.75 + 0.12 * math.sin(6.283 * 5 * u) + 0.08 * math.sin(6.283 * 13 * u) + 0.25 * surge(f),
                                              'scaleX': 1 + 0.12 * surge(f), 'scaleY': 1 + 0.2 * surge(f)})
    oval(d, L, P_, 'ground', 400, 70, GROUND_GLOW, CX, FLOOR, opacity=0.8)
    bgw = P('body', LOOP, 0, lambda u, f: {'opacity': min(1.0, 0.62 + 0.14 * math.sin(6.283 * 3 * u) + 0.06 * math.sin(6.283 * 11 * u) + 0.5 * surge(f)),
                                            'scaleX': 1 + 0.03 * math.sin(6.283 * 3 * u) + 0.1 * surge(f), 'scaleY': 1 + 0.03 * math.sin(6.283 * 3 * u) + 0.08 * surge(f)})
    oval(d, L, P_, 'body', 390, 580, BODY_GLOW, CX, 350, opacity=0.7)
    for p in (gg, bgw):
        p.T = LOOP
        parts.append((p, ('opacity', 'scaleX', 'scaleY')))
    if bg:
        L.append('%s<Shape x="%s" y="%s" name="bg"><Rectangle width="%d" height="%d" name="r"/><Fill name="f"><SolidColor colorValue="%s" name="c"/></Fill></Shape>'
                 % (P_, fmt(CX), fmt(H / 2.0), W, H, bg))

    for p, props in parts:
        if p.key in ('ground', 'body'):
            fs = list(range(0, LOOP + 1, 4))
            for prop in props:
                a.k(p.key, prop, [(f, p.fn(f / float(LOOP), f)[prop], 'lin') for f in fs])
        else:
            key_particle(a, p, props)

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
    L.append('<ImageAsset file="%s" exportTypeValue="referenced" assetId="702" width="%d" height="%d" name="hunter" id="%s"/>'
             % (picture_name, PIC_W, PIC_H, d.id('asset:hunter')))
    L.append('</Rive>')
    return '\n'.join(L) + '\n'


def fit_picture(path):
    from PIL import Image
    im = Image.open(path).convert('RGBA')
    s = min(PIC_W / im.width, PIC_H / im.height)
    w, h = max(1, round(im.width * s)), max(1, round(im.height * s))
    if (w, h) != im.size: im = im.resize((w, h), Image.LANCZOS)
    out = Image.new('RGBA', (PIC_W, PIC_H), (0, 0, 0, 0))
    out.alpha_composite(im, ((PIC_W - w) // 2, PIC_H - h))
    return out


def write_project(out, picture=None, bg=None):
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, 'scene.rml'), 'w', encoding='utf-8', newline='\n').write(build(bg))
    open(os.path.join(out, 'rive.yaml'), 'w', encoding='utf-8', newline='\n').write('name: %s\noutput:\n  dir: build\n' % NAME)
    fit_picture(picture or os.path.join(ROOT, 'avatar-base.png')).save(os.path.join(out, 'hunter.png'))
    if not bg:
        open(os.path.join(out, '.gitignore'), 'w', newline='\n').write('build/\n')
    return out


def rive_exe():
    for c in (shutil.which('rive'), os.path.expanduser('~/.rive/bin/rive.exe')):
        if c and os.path.exists(c): return c
    sys.exit('rive CLI not found')


def frames(outdir, picture=None, every=2, count=None, black=False):
    """one loop as true-alpha PNGs (f000.png ...): a black and a white capture, solved per pixel. The fire is additive,
    so that solve tints it; black=True keeps the capture over black instead (lay it on a ground G as
    B + G * (1 - picture alpha): the fire adds to whatever is behind it, the picture covers it)"""
    import numpy as np
    from PIL import Image
    tmp = tempfile.mkdtemp(prefix='aura_')
    fr_list = list(range(0, LOOP if count is None else count, every))
    caps = {}
    for tag, bg in ((('k', 'FF000000'),) if black else (('k', 'FF000000'), ('w', 'FFFFFFFF'))):
        proj = write_project(os.path.join(tmp, tag), picture, bg)
        cmds, at = [], 0
        for fr in fr_list:
            if fr > at:
                cmds.append('advance %d' % (fr - at)); at = fr
            cmds.append('screenshot %s' % os.path.join(proj, 'f%03d.png' % fr).replace('\\', '/'))
        cmds.append('quit')
        cf = os.path.join(proj, 'cmds.txt')
        open(cf, 'w', newline='\n').write('\n'.join(cmds) + '\n')
        r = subprocess.run([rive_exe(), proj, '--commands=%s' % cf], capture_output=True, text=True)
        if r.returncode:
            print(r.stdout[-2000:], r.stderr[-2000:]); raise SystemExit('capture failed')
        caps[tag] = proj
    os.makedirs(outdir, exist_ok=True)
    if black:
        for fr in fr_list:
            shutil.copy(os.path.join(caps['k'], 'f%03d.png' % fr), os.path.join(outdir, 'f%03d.png' % fr))
        fit_picture(picture or os.path.join(ROOT, 'avatar-base.png')).save(os.path.join(outdir, 'picture.png'))
        shutil.rmtree(tmp, ignore_errors=True)
        print('wrote %d frames over black to %s' % (len(fr_list), outdir)); return
    for fr in fr_list:
        k = np.asarray(Image.open(os.path.join(caps['k'], 'f%03d.png' % fr)).convert('RGB'), dtype=np.float32)
        w = np.asarray(Image.open(os.path.join(caps['w'], 'f%03d.png' % fr)).convert('RGB'), dtype=np.float32)
        al = np.clip(1 - (w - k).mean(axis=2) / 255.0, 0, 1)
        rgb = np.clip(k / np.maximum(al, 1e-3)[..., None], 0, 255)
        Image.fromarray(np.dstack([rgb, al * 255]).astype(np.uint8), 'RGBA').save(os.path.join(outdir, 'f%03d.png' % fr))
    shutil.rmtree(tmp, ignore_errors=True)
    print('wrote %d frames to %s' % (len(fr_list), outdir))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out')
    ap.add_argument('--picture')
    ap.add_argument('--bg')
    ap.add_argument('--frames')
    ap.add_argument('--every', type=int, default=2)
    ap.add_argument('--count', type=int)
    ap.add_argument('--black', action='store_true')
    o = ap.parse_args()
    if o.frames:
        frames(o.frames, o.picture, o.every, o.count, o.black); return
    print('wrote', write_project(o.out or os.path.join(ROOT, 'assets', 'rive-src', NAME, 'rig'), o.picture, o.bg))


if __name__ == '__main__':
    main()
