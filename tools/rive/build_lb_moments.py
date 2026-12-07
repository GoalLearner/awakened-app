"""The Steps board's other three Rive moments (owner 2026-12-06: "Looks nice let's add the four on the list and give me
previews"; the leader card is tools/rive/build_lb_leader.py):

  lb_ring_silver / lb_ring_bronze   places 2 and 3: two comets of metal light run round the portrait's ring and glints
        turn the other way, a soft band of light breathing on the ring. Loop (6 s). Artboard 400 x 400, the portrait's
        centre at (200, 200), its ring's radius 100 (the app lays it out by the crest: k = crest width / 200).
        State machine "Ring", entry -> `turn`.
  lb_climb   you went up since your last look: chevrons of light rise through your rank number, it bursts, a band of light
        runs along your row. One shot (80 frames). Artboard 1600 x 340 = the row, by its height (k = row height / 340),
        its left edge on the row's; the rank number's centre at (NX, 170). State machine "Climb": trigger `play`; events
        `impact` (frame 18: the number changes) and `settled`.
  lb_stamp   your row's 100K seal the first time you see it this week: it lands (the app scales it down from 2.4x) and a
        flash, two shock rings and sparks go off at frame 12. One shot (56 frames). Artboard 400 x 400 = 100 x 100 px
        centred on the seal (k = 0.25 px a unit). State machine "Stamp": trigger `play`; events `impact`, `settled`.

    py -3.12 tools/rive/build_lb_moments.py                   -> assets/rive-src/<id>/rig for all four
    py -3.12 tools/rive/build_lb_moments.py --only lb_climb --frames <dir>   (over black, every 2nd frame, plays at once)
"""
import argparse, math, os, random, shutil, subprocess, sys, tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_reward_rigs import Doc, Anim, write_anims, fmt, node_open, poly_path, ROOT   # noqa: E402
from build_shadow import stops_xml                                                    # noqa: E402
from build_aura_embers import oval, rive_exe                                           # noqa: E402
from build_auras import dot, star, al, clear                                          # noqa: E402

TAU = 2 * math.pi
GOLD, PALE, WARM, WHITE = 'FFF5B842', 'FFFFF1C4', 'FFE08A1E', 'FFFFFFFF'
METAL = {'lb_ring_silver': ('FFFFFFFF', 'FFCBD5E1', 'FFE2E8F0'), 'lb_ring_bronze': ('FFFFE4C7', 'FFE0894A', 'FFCD7F32')}
IDS = ('lb_ring_silver', 'lb_ring_bronze', 'lb_climb', 'lb_stamp')
SIZE = {'lb_ring_silver': (400, 400), 'lb_ring_bronze': (400, 400), 'lb_climb': (1600, 340), 'lb_stamp': (400, 400)}
LEN = {'lb_ring_silver': 360, 'lb_ring_bronze': 360, 'lb_climb': 80, 'lb_stamp': 56}
SMN = {'lb_ring_silver': 'Ring', 'lb_ring_bronze': 'Ring', 'lb_climb': 'Climb', 'lb_stamp': 'Stamp'}
NX = 118   # lb_climb: the rank number's centre, artboard x


def ring_shape(L, pad, w, h, th, col):
    L.append('%s  <Shape name="ring"><Ellipse width="%s" height="%s" name="e"/>'
             '<Stroke thickness="%s" transformAffectsStroke="false" blendModeValue="12" name="k"><SolidColor colorValue="%s" name="c"/></Stroke></Shape>'
             % (pad, fmt(w), fmt(h), fmt(th), col))


def chevron(L, pad, w, th, col):
    L.append('%s  <Shape name="v">' % pad)
    poly_path(L, pad + '    ', [(-w / 2.0, w * 0.32), (0, -w * 0.18), (w / 2.0, w * 0.32)], closed=False)
    L.append('%s    <Stroke thickness="%s" cap="round" join="round" transformAffectsStroke="false" blendModeValue="12" name="k"><SolidColor colorValue="%s" name="c"/></Stroke>'
             % (pad, fmt(th), col))
    L.append('%s  </Shape>' % pad)


# ── the loops ──────────────────────────────────────────────────────────────────────────────────────────────────────
def ring(d, L, a, rid):
    core_c, glow_c, band_c = METAL[rid]
    rnd = random.Random(77 if rid.endswith('silver') else 78)
    pad = '  '
    glow = [(al(glow_c, 0.95), 0), (al(glow_c, 0.45), 0.35), (clear(glow_c), 1)]
    core = [(core_c, 0), (core_c, 0.45), (clear(glow_c), 1)]
    R = 106
    node_open(d, L, pad, 'arcs', 200, 200)
    for c in range(2):
        for j in range(12):
            th = c * math.pi - j * math.radians(4.5)
            s = 1 - j * 0.06
            key = 'a%d_%d' % (c, j)
            node_open(d, L, pad + '  ', key, R * math.cos(th), R * math.sin(th), opacity=max(0.06, 1 - j * 0.085), sx=s, sy=s)
            dot(d, L, pad + '    ', key + 'd', 30 if j else 46, 6 if j else 11, glow, core, 0, 0)
            a.hold(key + 'd', 'opacity', 1.0)
            L.append('%s  </Node>' % pad)
    L.append('%s</Node>' % pad)
    a.k('arcs', 'rotation', [(0, 0, 'lin'), (360, TAU, 'lin')])
    node_open(d, L, pad, 'glints', 200, 200)
    for i in range(4):
        th = i * TAU / 4 + 0.7
        key = 'g%d' % i
        star(d, L, pad + '  ', key, 13, core_c, 40, [(al(glow_c, 0.8), 0), (clear(glow_c), 1)], (R + 14) * math.cos(th), (R + 14) * math.sin(th))
        ph = rnd.uniform(0, 1); per = rnd.choice((90, 120, 180))
        a.k(key, 'opacity', [(f, max(0.0, math.sin(math.pi * ((f / float(per) + ph) % 1.0))) ** 3, 'lin') for f in range(0, 361, 15)])
    L.append('%s</Node>' % pad)
    a.k('glints', 'rotation', [(0, 0, 'lin'), (360, -TAU, 'lin')])
    # the band of light on the ring: a donut
    oval(d, L, pad, 'band', 2 * R / 0.5, 2 * R / 0.5, [(clear(band_c), 0), (clear(band_c), 0.42), (al(band_c, 0.55), 0.5), (clear(band_c), 0.6), (clear(band_c), 1)], 200, 200, 0.6)
    a.k('band', 'opacity', [(0, 0.45, 'io'), (90, 0.9, 'io'), (180, 0.45, 'io'), (270, 0.9, 'io'), (360, 0.45, 'io')])


# ── the one shots ──────────────────────────────────────────────────────────────────────────────────────────────────
def sparks(d, L, a, pad, rnd, n, cx, cy, at, dist, life, glow, core, prefix, gd=26, cd=6, up=0.0):
    for i in range(n):
        th = rnd.uniform(0, TAU) if not up else -math.pi / 2 + rnd.uniform(-up, up)
        r = rnd.uniform(*dist); st = at + rnd.randint(0, 3); ln = life + rnd.randint(-4, 6)
        key = '%s%d' % (prefix, i)
        dot(d, L, pad, key, gd, cd, glow, core, cx, cy)
        ex, ey = cx + r * math.cos(th), cy + r * math.sin(th)
        a.k(key, 'x', [(0, cx, 'hold'), (st, cx, 'out'), (st + ln, ex, 'hold')])
        a.k(key, 'y', [(0, cy, 'hold'), (st, cy, 'out'), (st + ln, ey, 'hold')])
        a.k(key, 'opacity', [(0, 0, 'hold'), (st, 1, 'in'), (st + ln, 0, 'hold')])


def climb(d, L, a, rid):
    W, H = SIZE[rid]; cy = H / 2.0; I = 18
    rnd = random.Random(31)
    pad = '  '
    glow = [(al(GOLD, 0.95), 0), (al(GOLD, 0.45), 0.35), (clear(GOLD), 1)]
    core = [(PALE, 0), (PALE, 0.45), (clear(GOLD), 1)]
    # chevrons rising through the number
    for j in range(3):
        key = 'chev%d' % j
        node_open(d, L, pad, key, NX, H + 60, opacity=0)
        chevron(L, pad, 120, 22, al(GOLD, 0.9))
        chevron(L, pad, 120, 8, PALE)
        L.append('%s</Node>' % pad)
        s0 = j * 7
        a.k(key, 'y', [(0, H + 60, 'hold'), (s0, H + 60, 'out'), (s0 + 30, -40, 'hold')])
        a.k(key, 'opacity', [(0, 0, 'hold'), (s0, 0, 'lin'), (s0 + 6, 1, 'lin'), (s0 + 20, 1, 'in'), (s0 + 30, 0, 'hold')])
    sparks(d, L, a, pad, rnd, 14, NX, cy, I, (110, 260), 30, glow, core, 'sp')
    # the shock rings at the number
    for j, (dl, th) in enumerate(((0, 12), (6, 6))):
        key = 'shock%d' % j
        node_open(d, L, pad, key, NX, cy, opacity=0)
        ring_shape(L, pad, 150, 150, th, al(GOLD, 0.85))
        L.append('%s</Node>' % pad)
        for p in ('scaleX', 'scaleY'):
            a.k(key, p, [(0, 0.3, 'hold'), (I + dl, 0.3, 'out'), (I + dl + 30, 2.6, 'hold')])
        a.k(key, 'opacity', [(0, 0, 'hold'), (I + dl, 1, 'in'), (I + dl + 30, 0, 'hold')])
    # the band of light along the row
    node_open(d, L, pad, 'sweep', -300, cy, rot=0.32, opacity=0)
    L.append('%s  <Shape name="band"><Rectangle width="220" height="760" name="r"/><Fill blendModeValue="12" name="f">'
             '<LinearGradient startX="-110" startY="0" endX="110" endY="0" name="g">%s</LinearGradient></Fill></Shape>'
             % (pad, stops_xml([(clear(GOLD), 0), (al(GOLD, 0.16), 0.3), (al(PALE, 0.45), 0.5), (al(GOLD, 0.16), 0.7), (clear(GOLD), 1)])))
    L.append('%s</Node>' % pad)
    a.k('sweep', 'x', [(0, -300, 'hold'), (I + 2, -300, 'io'), (I + 52, W + 300, 'hold')])
    a.k('sweep', 'opacity', [(0, 0, 'hold'), (I + 2, 1, 'hold'), (I + 52, 0, 'hold')])
    # the flash, and the row's own warm light
    oval(d, L, pad, 'flash', 380, 380, [(al(PALE, 0.95), 0), (al(GOLD, 0.6), 0.3), (clear(GOLD), 1)], NX, cy, 0)
    a.k('flash', 'opacity', [(0, 0, 'hold'), (I - 2, 0, 'lin'), (I, 1, 'out'), (I + 30, 0, 'hold')])
    for p in ('scaleX', 'scaleY'):
        a.k('flash', p, [(0, 0.5, 'hold'), (I - 2, 0.5, 'out'), (I + 30, 1.3, 'hold')])
    oval(d, L, pad, 'wash', 1500, 300, [(al(GOLD, 0.35), 0), (al(WARM, 0.12), 0.5), (clear(WARM), 1)], 650, cy, 0)
    a.k('wash', 'opacity', [(0, 0, 'hold'), (I, 0, 'out'), (I + 10, 1, 'in'), (LEN[rid] - 6, 0, 'hold')])
    return I


def stamp(d, L, a, rid):
    I = 12; c = 200
    rnd = random.Random(52)
    pad = '  '
    glow = [(al(GOLD, 0.95), 0), (al(GOLD, 0.45), 0.35), (clear(GOLD), 1)]
    core = [(PALE, 0), (PALE, 0.45), (clear(GOLD), 1)]
    sparks(d, L, a, pad, rnd, 12, c, c, I, (70, 170), 26, glow, core, 'sp', 22, 5)
    for j, (dl, th) in enumerate(((0, 9), (5, 5))):
        key = 'shock%d' % j
        node_open(d, L, pad, key, c, c, opacity=0)
        ring_shape(L, pad, 180, 96, th, al(GOLD, 0.9))
        L.append('%s</Node>' % pad)
        for p in ('scaleX', 'scaleY'):
            a.k(key, p, [(0, 0.55, 'hold'), (I + dl, 0.55, 'out'), (I + dl + 26, 2.0, 'hold')])
        a.k(key, 'opacity', [(0, 0, 'hold'), (I + dl, 1, 'in'), (I + dl + 26, 0, 'hold')])
    oval(d, L, pad, 'flash', 300, 200, [(al(WHITE, 0.95), 0), (al(PALE, 0.7), 0.25), (al(GOLD, 0.35), 0.55), (clear(GOLD), 1)], c, c, 0)
    a.k('flash', 'opacity', [(0, 0, 'hold'), (I - 1, 0, 'hold'), (I, 1, 'out'), (I + 24, 0, 'hold')])
    for p in ('scaleX', 'scaleY'):
        a.k('flash', p, [(0, 0.6, 'hold'), (I - 1, 0.6, 'out'), (I + 24, 1.25, 'hold')])
    return I


def build(rid, bg=None, preview=False):
    W, H = SIZE[rid]; n = LEN[rid]; loop = rid.startswith('lb_ring')
    d = Doc(); L = []
    sm = d.id('sm')
    L.append('<Rive version="1" kind="fragment">')
    L.append('<Artboard defaultStateMachineId="%s" styleId="%s" width="%d" height="%d" name="%s" id="%s">' % (sm, d.id('abstyle'), W, H, rid, d.id('artboard')))
    L.append('<LayoutComponentStyle name="Artboard Style" id="%s"/>' % d.id('abstyle'))
    if not loop:
        L.append('<Event name="impact" id="%s"/>' % d.id('ev:impact'))
        L.append('<Event name="settled" id="%s"/>' % d.id('ev:settled'))
    LY = 'L'
    if loop:
        a = Anim(d, 'turn', n, LY, loop=True)
        ring(d, L, a, rid)
    else:
        idle = Anim(d, 'idle', 1, LY)
        a = Anim(d, 'play', n, LY)
        I = (climb if rid == 'lb_climb' else stamp)(d, L, a, rid)
        a.callback('ev:impact', I)
        rest = Anim(d, 'rest', 1, LY)
        # idle and rest: everything out of sight (the play's frame 0 / last values)
        for (key, prop, kind), ks in list(a.tracks.items()):
            if prop == 'opacity':
                idle.hold(key, 'opacity', 0.0); rest.hold(key, 'opacity', 0.0)
    if bg:
        L.append('  <Shape x="%s" y="%s" name="bg"><Rectangle width="%d" height="%d" name="r"/><Fill name="f"><SolidColor colorValue="%s" name="c"/></Fill></Shape>'
                 % (fmt(W / 2.0), fmt(H / 2.0), W, H, bg))
    L.append('<StateMachine name="%s" id="%s">' % (SMN[rid], sm))
    if not loop:
        L.append('  <StateMachineTrigger name="play" id="%s"/>' % d.id('in:play'))
    L.append('  <StateMachineLayer name="%s" id="%s">' % (SMN[rid], d.id('layer')))
    L.append('    <AnyState x="0" y="-200" id="%s"/>' % d.id('st:any'))
    L.append('    <ExitState x="900" y="-200" id="%s"/>' % d.id('st:exit'))
    if loop:
        L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (d.id('st:entry'), d.id('st:turn')))
        L.append('    <AnimationState x="300" y="0" animationId="%s" id="%s"/>' % (d.id('anim:turn'), d.id('st:turn')))
    else:
        first = 'play' if preview else 'idle'
        L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (d.id('st:entry'), d.id('st:' + first)))
        L.append('    <AnimationState x="250" y="0" animationId="%s" id="%s">' % (d.id('anim:idle'), d.id('st:idle')))
        if not preview:
            L.append('      <StateTransition stateToId="%s"><TransitionTriggerCondition inputId="%s"/></StateTransition>' % (d.id('st:play'), d.id('in:play')))
        L.append('    </AnimationState>')
        L.append('    <AnimationState x="500" y="0" animationId="%s" id="%s">' % (d.id('anim:play'), d.id('st:play')))
        L.append('      <StateTransition stateToId="%s" enableExitTime="true" exitTimeIsPercetange="true" exitTime="100"/>' % d.id('st:rest'))
        L.append('    </AnimationState>')
        L.append('    <AnimationState x="750" y="0" animationId="%s" id="%s">' % (d.id('anim:rest'), d.id('st:rest')))
        L.append('      <StateMachineFireEvent eventId="%s" occursValue="0"/>' % d.id('ev:settled'))
        if not preview:
            L.append('      <StateTransition stateToId="%s"><TransitionTriggerCondition inputId="%s"/></StateTransition>' % (d.id('st:play'), d.id('in:play')))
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


def frames(rid, outdir, every=2):
    tmp = tempfile.mkdtemp(prefix='lbm_')
    proj = write_project(rid, os.path.join(tmp, 'k'), 'FF000000', preview=True)
    fr_list = list(range(0, LEN[rid] + 1, every))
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
    ap.add_argument('--every', type=int, default=2)
    o = ap.parse_args()
    if o.frames: frames(o.only, o.frames, o.every); return
    for rid in ([o.only] if o.only else IDS):
        out = o.out if (o.out and o.only) else os.path.join(ROOT, 'assets', 'rive-src', rid, 'rig')
        print('wrote', write_project(rid, out, o.bg, o.preview))


if __name__ == '__main__':
    main()
