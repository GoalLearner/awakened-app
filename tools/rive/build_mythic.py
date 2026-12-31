"""The mythics' Rive moments (owner 2026-12-06, on the 3D relics: "can we add any RIVE effects to this?" ...
"yes build all 3 and preview"):

  mythic_aura_<relic>   the preview's aura, behind the turning 3D relic: a faint pool of light under it and a few uneven
        embers off it, in the relic's own colour. Loop (240 frames). A second layer flares it on the trigger `flare`
        (the app fires it on a tap): the pool flares and widens and embers kick up off it.
        Artboard 400 x 400, the relic's centre at (200, 200). State machine "Aura": trigger `flare`.
  mythic_seal   the first time you see a mythic owned, its painting sits under a dark veil (idle), hairline cracks
        of light run across it, it gives (frame 30: event `impact`), the veil drops away and a little grit falls. One shot (84 frames). Artboard 400 x 400 = the tile's art box.
        State machine "Seal": trigger `play`; events `impact`, `settled`.

    py -3.12 tools/rive/build_mythic.py                       -> assets/rive-src/<id>/rig for all six
    py -3.12 tools/rive/build_mythic.py --only mythic_seal --frames <dir>   (over black, every 2nd frame, plays at once)
"""
import argparse, math, os, random, shutil, subprocess, sys, tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_reward_rigs import Doc, Anim, write_anims, fmt, node_open, poly_path, ROOT   # noqa: E402
from build_shadow import stops_xml                                                    # noqa: E402
from build_aura_embers import oval, rive_exe                                           # noqa: E402
from build_auras import dot, star, al, clear                                          # noqa: E402

TAU = 2 * math.pi
WHITE = 'FFFFFFFF'
# (main, pale core) per relic: the colour of its glow in the 3D turn
TINT = {
    'nightfall_blade': ('FF9B5CFF', 'FFE9DDFF'),
    'sunbreaker_mantle': ('FFFF9A26', 'FFFFE6A6'),
    'vigil_bow': ('FF6F9BFF', 'FFE2ECFF'),
    'signet_of_the_second_awakened': ('FFF5B842', 'FFFFF1C4'),
    'gatewarden_helm': ('FFFF4A3D', 'FFFFD9D2'),
    'boots_of_the_sixty_day_march': ('FFFFA62E', 'FFFFE9B0'),
}
AURA_IDS = tuple('mythic_aura_' + k for k in TINT)
IDS = AURA_IDS + ('mythic_seal',)
LOOP, FLARE, SEAL = 240, 54, 84
SEAL_I = 30   # the burst


def ring(L, pad, r, th, col, name='ring'):
    L.append('%s<Shape name="%s"><Ellipse width="%s" height="%s" name="e"/>'
             '<Stroke thickness="%s" transformAffectsStroke="false" blendModeValue="12" name="k"><SolidColor colorValue="%s" name="c"/></Stroke></Shape>'
             % (pad, name, fmt(2 * r), fmt(2 * r), fmt(th), col))


def line(L, pad, x0, y0, x1, y1, th, col, name='ln'):
    L.append('%s<Shape name="%s">' % (pad, name))
    poly_path(L, pad + '  ', [(x0, y0), (x1, y1)], closed=False)
    L.append('%s  <Stroke thickness="%s" cap="round" transformAffectsStroke="false" blendModeValue="12" name="k"><SolidColor colorValue="%s" name="c"/></Stroke>' % (pad, fmt(th), col))
    L.append('%s</Shape>' % pad)


def wave(f, per, ph):
    """0..1..0 over a period that divides the loop, so it joins"""
    return max(0.0, math.sin(math.pi * ((f / float(per) + ph) % 1.0)))


# ── the aura (loop) + its flare ────────────────────────────────────────────────────────────────────────────────────
# Owner 2026-12-06, on the first cut: "These look too AI generated". No rune circle, no twinkle stars, no halo, no
# shock rings, no flash. What is left is plain: a pool of light under the relic and a few uneven embers off it.
def ember(d, L, pad, key, col, r, x, y):
    """a small hard ember: a tight core, a short falloff - no wide soft glow"""
    oval(d, L, pad, key, 2 * r * 2.2, 2 * r * 2.2, [(al(col, 0.95), 0), (al(col, 0.8), 0.3), (clear(col), 1)], x, y, 0)


def aura(d, L, a, fl, calm, relic):
    main, pale = TINT[relic]
    rnd = random.Random(sum(map(ord, relic)))
    pad = '  '
    FLOOR_Y = 322   # the relic's foot (the canvas is 1.5 x the view, so the view spans 67..333)
    # the pool of light it stands over: flat, low, faint
    oval(d, L, pad, 'pool', 230, 30, [(al(main, 0.55), 0), (al(main, 0.18), 0.5), (clear(main), 1)], 200, FLOOR_Y, 0.6)
    a.k('pool', 'opacity', [(f, 0.5 + 0.12 * wave(f, 240, 0.0) + 0.06 * wave(f, 80, 0.3), 'lin') for f in range(0, LOOP + 1, 10)])
    # embers off the pool: uneven sizes, speeds, drift and flicker; never in a ring, never in step
    n = 11
    for i in range(n):
        key = 'm%d' % i
        x0 = 200 + rnd.uniform(-95, 95) * (0.5 + 0.5 * rnd.random())
        per = rnd.choice((80, 120, 240)); ph = rnd.random()
        rise = rnd.uniform(150, 240); drift = rnd.uniform(-30, 30); wob = rnd.uniform(3, 9); r = rnd.choice((1.6, 2.0, 2.4, 3.0))
        col = pale if rnd.random() < 0.35 else main
        ember(d, L, pad, key, col, r, x0, FLOOR_Y)
        xs, ys, os_ = [], [], []
        for f in range(0, LOOP + 1, 4):
            t = (f / float(per) + ph) % 1.0
            e = 1 - (1 - t) ** 1.6   # quick off the floor, slowing as it cools
            ys.append((f, FLOOR_Y - 6 - rise * e, 'lin'))
            xs.append((f, x0 + drift * e + wob * math.sin(TAU * (t * 3 + i * 0.37)), 'lin'))
            fade = min(1.0, t / 0.08) * (1 - t) ** 1.3
            flick = 0.75 + 0.25 * math.sin(TAU * (t * 11 + i * 0.61))
            os_.append((f, max(0.0, fade * flick), 'lin'))
        a.k(key, 'x', xs); a.k(key, 'y', ys); a.k(key, 'opacity', os_)
    # ── the flare (its own layer): the pool flares and widens, a handful of embers kick up off it ──
    oval(d, L, pad, 'poolf', 200, 26, [(al(pale, 0.7), 0), (al(main, 0.3), 0.45), (clear(main), 1)], 200, FLOOR_Y, 0)
    fl.k('poolf', 'opacity', [(0, 0, 'hold'), (1, 0, 'out'), (6, 1, 'in'), (FLARE - 6, 0, 'hold')])
    calm.hold('poolf', 'opacity', 0.0)
    for p, v in (('scaleX', 1.35), ('scaleY', 1.2)):
        fl.k('pool', p, [(0, 1, 'hold'), (1, 1, 'out'), (8, v, 'io'), (FLARE, 1, 'hold')])
        calm.hold('pool', p, 1.0)
    for i in range(9):
        key = 'k%d' % i
        x0 = 200 + rnd.uniform(-70, 70); st = rnd.randint(0, 6); ln = rnd.randint(28, 44)
        hx = x0 + rnd.uniform(-60, 60); hy = FLOOR_Y - rnd.uniform(110, 220)
        ember(d, L, pad, key, pale if i % 3 == 0 else main, rnd.choice((2.0, 2.6, 3.2)), x0, FLOOR_Y)
        fl.k(key, 'x', [(0, x0, 'hold'), (st, x0, 'out'), (st + ln, hx, 'hold')])
        fl.k(key, 'y', [(0, FLOOR_Y, 'hold'), (st, FLOOR_Y, 'out'), (st + ln, hy, 'hold')])
        fl.k(key, 'opacity', [(0, 0, 'hold'), (st, 1, 'lin'), (st + int(ln * 0.5), 0.8, 'in'), (st + ln, 0, 'hold')])
        calm.hold(key, 'opacity', 0.0)


# ── the seal (one shot) ────────────────────────────────────────────────────────────────────────────────────────────
# Plain: the painting sits under a dark veil; hairline cracks of light run across it from one off-centre point, the
# veil gives (frame 30: `impact`) and falls away, a little grit drops. No rune seal, no star, no flash, no rings.
CRACK, CRACK_HI = 'FFE8C98A', 'FFFFF3DC'


def seal(d, L, a, idle, rest):
    rnd = random.Random(1471)
    pad = '  '
    I = SEAL_I
    ox, oy = 214, 182   # where it gives first: not the dead centre
    def walk(th, lim, step=(12, 22), turn=0.16):
        pts, r, x, y = [(0.0, 0.0)], 0.0, 0.0, 0.0
        while r < lim:
            st = rnd.uniform(*step); th += rnd.uniform(-turn, turn)
            x += st * math.cos(th); y += st * math.sin(th); r += st
            pts.append((x, y))
        return pts
    def stroke(pts, th, col, name):
        L.append('%s  <Shape name="%s">' % (pad, name))
        poly_path(L, pad + '    ', pts, closed=False)
        L.append('%s    <Stroke thickness="%s" cap="butt" join="miter" transformAffectsStroke="false" blendModeValue="12" name="k"><SolidColor colorValue="%s" name="c"/></Stroke>' % (pad, fmt(th), col))
        L.append('%s  </Shape>' % pad)
    for i in range(6):
        key = 'cr%d' % i
        th0 = i * TAU / 6 + rnd.uniform(-0.4, 0.4)
        main_ = walk(th0, rnd.uniform(130, 220))
        paths = [main_]
        for _ in range(rnd.randint(1, 2)):   # a short branch or two off the main line
            k = rnd.randint(2, max(2, len(main_) - 2)); bx, by = main_[k]
            br = walk(th0 + rnd.choice((-1, 1)) * rnd.uniform(0.5, 0.9), rnd.uniform(30, 70), (8, 14), 0.2)
            paths.append([(bx + px, by + py) for px, py in br])
        node_open(d, L, pad, key, ox, oy, opacity=0, sx=0.05, sy=0.05)
        for j, pts in enumerate(paths):
            stroke(pts, 2.4 if j == 0 else 1.6, al(CRACK, 0.4), 'c%d' % j)
            stroke(pts, 0.9 if j == 0 else 0.6, CRACK_HI, 'h%d' % j)
        L.append('%s</Node>' % pad)
        s0 = 2 + i * 3 + rnd.randint(0, 2)
        for p in ('scaleX', 'scaleY'):
            a.k(key, p, [(0, 0.05, 'hold'), (s0, 0.05, 'out'), (I - 2, 1, 'hold')])
        a.k(key, 'opacity', [(0, 0, 'hold'), (s0, 0, 'lin'), (s0 + 3, 1, 'lin'), (I, 1, 'lin'), (I + 10, 0, 'hold')])
        rest.hold(key, 'opacity', 0.0)
    # grit dropping as it gives
    for i in range(12):
        key = 'g%d' % i
        x0 = ox + rnd.uniform(-120, 120); y0 = oy + rnd.uniform(-90, 90); st = I + rnd.randint(-2, 6); ln = rnd.randint(30, 48)
        oval(d, L, pad, key, 5, 5, [(al(CRACK, 0.9), 0), (al(CRACK, 0.6), 0.5), (clear(CRACK), 1)], x0, y0, 0)
        a.k(key, 'x', [(0, x0, 'hold'), (st, x0, 'lin'), (st + ln, x0 + rnd.uniform(-14, 14), 'hold')])
        a.k(key, 'y', [(0, y0, 'hold'), (st, y0, 'in'), (st + ln, y0 + rnd.uniform(90, 170), 'hold')])
        a.k(key, 'opacity', [(0, 0, 'hold'), (st, 0.9, 'lin'), (st + ln, 0, 'hold')])
        rest.hold(key, 'opacity', 0.0)
    # the veil over the art, listed last so it draws below the cracks (not additive: it darkens the painting)
    L.append('%s<Node x="200" y="200" opacity="1" name="veil" id="%s">' % (pad, d.id('veil')))
    for p, v in (('x', 200), ('y', 200), ('rotation', 0), ('scaleX', 1), ('scaleY', 1), ('opacity', 1)): d.rest('veil', p, v)
    L.append('%s  <Shape name="v"><Rectangle width="420" height="420" name="r"/><Fill name="f"><SolidColor colorValue="F00A0810" name="c"/></Fill></Shape>' % pad)
    L.append('%s</Node>' % pad)
    # the veil gives and drops away
    a.k('veil', 'opacity', [(0, 1, 'hold'), (I, 1, 'in'), (I + 18, 0, 'hold')])
    a.k('veil', 'y', [(0, 200, 'hold'), (I, 200, 'in'), (I + 18, 236, 'hold')])
    idle.hold('veil', 'opacity', 1.0); rest.hold('veil', 'opacity', 0.0)
    for (key, prop, kind), ks in list(a.tracks.items()):
        if prop == 'opacity' and key != 'veil':
            idle.hold(key, 'opacity', 0.0)


def build(rid, bg=None, preview=False):
    W = H = 400
    d = Doc(); L = []
    sm = d.id('sm')
    L.append('<Rive version="1" kind="fragment">')
    L.append('<Artboard defaultStateMachineId="%s" styleId="%s" width="%d" height="%d" name="%s" id="%s">' % (sm, d.id('abstyle'), W, H, rid, d.id('artboard')))
    L.append('<LayoutComponentStyle name="Artboard Style" id="%s"/>' % d.id('abstyle'))
    is_seal = rid == 'mythic_seal'
    if is_seal:
        L.append('<Event name="impact" id="%s"/>' % d.id('ev:impact'))
        L.append('<Event name="settled" id="%s"/>' % d.id('ev:settled'))
        idle = Anim(d, 'idle', 1, 'S'); a = Anim(d, 'play', SEAL, 'S'); rest = Anim(d, 'rest', 1, 'S')
        seal(d, L, a, idle, rest)
        a.callback('ev:impact', SEAL_I)
    else:
        a = Anim(d, 'turn', LOOP, 'A', loop=True)
        calm = Anim(d, 'calm', 1, 'F'); fl = Anim(d, 'flare', FLARE, 'F')
        aura(d, L, a, fl, calm, rid[len('mythic_aura_'):])
    if bg:   # listed last = drawn below everything
        L.append('  <Shape x="200" y="200" name="bg"><Rectangle width="%d" height="%d" name="r"/><Fill name="f"><SolidColor colorValue="%s" name="c"/></Fill></Shape>' % (W, H, bg))
    name = 'Seal' if is_seal else 'Aura'
    L.append('<StateMachine name="%s" id="%s">' % (name, sm))
    L.append('  <StateMachineTrigger name="%s" id="%s"/>' % ('play' if is_seal else 'flare', d.id('in:go')))
    go = '<StateTransition stateToId="%s"><TransitionTriggerCondition inputId="%s"/></StateTransition>'
    if is_seal:
        first = 'play' if preview else 'idle'
        L.append('  <StateMachineLayer name="Seal" id="%s">' % d.id('layer'))
        L.append('    <AnyState x="0" y="-200" id="%s"/><ExitState x="900" y="-200" id="%s"/>' % (d.id('st:any'), d.id('st:exit')))
        L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (d.id('st:entry'), d.id('st:' + first)))
        L.append('    <AnimationState x="250" y="0" animationId="%s" id="%s">' % (d.id('anim:idle'), d.id('st:idle')))
        if not preview: L.append('      ' + go % (d.id('st:play'), d.id('in:go')))
        L.append('    </AnimationState>')
        L.append('    <AnimationState x="500" y="0" animationId="%s" id="%s">' % (d.id('anim:play'), d.id('st:play')))
        L.append('      <StateTransition stateToId="%s" enableExitTime="true" exitTimeIsPercetange="true" exitTime="100"/>' % d.id('st:rest'))
        L.append('    </AnimationState>')
        L.append('    <AnimationState x="750" y="0" animationId="%s" id="%s">' % (d.id('anim:rest'), d.id('st:rest')))
        L.append('      <StateMachineFireEvent eventId="%s" occursValue="0"/>' % d.id('ev:settled'))
        L.append('    </AnimationState>')
        L.append('  </StateMachineLayer>')
    else:
        L.append('  <StateMachineLayer name="Aura" id="%s">' % d.id('layer:a'))
        L.append('    <AnyState x="0" y="-200" id="%s"/><ExitState x="800" y="-200" id="%s"/>' % (d.id('st:anyA'), d.id('st:exitA')))
        L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (d.id('st:entryA'), d.id('st:turn')))
        L.append('    <AnimationState x="300" y="0" animationId="%s" id="%s"/>' % (d.id('anim:turn'), d.id('st:turn')))
        L.append('  </StateMachineLayer>')
        first = 'flare_a' if preview else 'calm'
        L.append('  <StateMachineLayer name="Flare" id="%s">' % d.id('layer:f'))
        L.append('    <AnyState x="0" y="-200" id="%s"/><ExitState x="900" y="-200" id="%s"/>' % (d.id('st:anyF'), d.id('st:exitF')))
        L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (d.id('st:entryF'), d.id('st:' + first)))
        L.append('    <AnimationState x="250" y="0" animationId="%s" id="%s">' % (d.id('anim:calm'), d.id('st:calm')))
        if not preview: L.append('      ' + go % (d.id('st:flare_a'), d.id('in:go')))
        L.append('    </AnimationState>')
        for st, other, y in (('flare_a', 'flare_b', -120), ('flare_b', 'flare_a', 120)):   # a tap mid-flare starts it again
            L.append('    <AnimationState x="550" y="%d" animationId="%s" reset="true" id="%s">' % (y, d.id('anim:flare'), d.id('st:' + st)))
            if not preview: L.append('      ' + go % (d.id('st:' + other), d.id('in:go')))
            L.append('      <StateTransition stateToId="%s" enableExitTime="true" exitTimeIsPercetange="true" exitTime="100"/>' % d.id('st:calm'))
            L.append('    </AnimationState>')
        L.append('  </StateMachineLayer>')
    L.append('</StateMachine>')
    write_anims(d, L)
    L.append('</Artboard>')
    L.append('</Rive>')
    return '\n'.join(L) + '\n'


def write_project(rid, out, bg=None, preview=False):
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, 'scene.rml'), 'w', encoding='utf-8', newline='\n').write(build(rid, bg, preview))
    open(os.path.join(out, 'rive.yaml'), 'w', encoding='utf-8', newline='\n').write('name: %s\noutput:\n  dir: build\n' % rid)
    if not bg:
        open(os.path.join(out, '.gitignore'), 'w', newline='\n').write('build/\n')
    return out


def frames(rid, outdir, every=2, count=None, preview=True):
    tmp = tempfile.mkdtemp(prefix='myth_')
    proj = write_project(rid, os.path.join(tmp, 'k'), 'FF000000', preview=preview)
    n = count or (SEAL if rid == 'mythic_seal' else LOOP)
    fr_list = list(range(0, n + 1, every))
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
    print('%s: %d frames over black -> %s' % (rid, len(fr_list), outdir))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', choices=IDS)
    ap.add_argument('--out'); ap.add_argument('--bg'); ap.add_argument('--frames'); ap.add_argument('--preview', action='store_true')
    ap.add_argument('--every', type=int, default=2); ap.add_argument('--count', type=int)
    ap.add_argument('--no-play', action='store_true', help='frames: the idle/calm state, nothing fired')
    o = ap.parse_args()
    if o.frames: frames(o.only, o.frames, o.every, o.count, preview=not o.no_play); return
    for rid in ([o.only] if o.only else IDS):
        out = o.out if (o.out and o.only) else os.path.join(ROOT, 'assets', 'rive-src', rid, 'rig')
        print('wrote', write_project(rid, out, o.bg, o.preview))


if __name__ == '__main__':
    main()
