"""The Steps board's leader card, alive (owner 2026-12-06: "Any way to add rive to the steps high scores", then "I'd like
previews"). One loop drawn BEHIND the card's content (the portrait, the name, the number stay the app's own, on top):

    a gold halo breathing behind the portrait; three gold comets circling the portrait's ring; four-point sparks turning
    the other way; motes drifting up across the card; once a loop a slanted band of light sweeps the card.

Contract: artboard 1800 x 388 = the card at 4x (a 97 px tall card, 450 px wide: wider than any phone's card, the canvas
is clipped to the card). The portrait's centre at (220, 192), its ring's radius 136 (the card's 68 px crest, 21 px from
its left edge, 14 px from its top). The app lays the artboard out by the crest: k = crest width / 272, the artboard's
(220, 192) on the crest's centre. Everything is additive. State machine "Lead", entry -> `glow` (loop, 6 s).

    py -3.12 tools/rive/build_lb_leader.py                     -> assets/rive-src/lb_leader/rig
    py -3.12 tools/rive/build_lb_leader.py --frames <dir>      (one loop over black, every 2nd frame)
Then, in the rig folder:  rive . --verify   /   rive . --publish
"""
import argparse, math, os, random, shutil, subprocess, sys, tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_reward_rigs import Doc, Anim, write_anims, fmt, node_open, poly_path, ROOT   # noqa: E402
from build_shadow import stops_xml                                                    # noqa: E402
from build_aura_embers import P, fade, oval, rive_exe                                  # noqa: E402
from build_auras import keyp, dot, star, al, clear                                    # noqa: E402

NAME = 'lb_leader'
W, H = 1800, 388
CX, CY, RING = 220, 192, 136
LOOP = 360
TAU = 2 * math.pi
import build_aura_embers as _E, build_auras as _A   # noqa: E402
_E.LOOP = _A.LOOP = LOOP   # the particle helpers key one loop of this rig's length (6 s, not the auras' 8 s)
GOLD, PALE, WARM, WHITE = 'FFF5B842', 'FFFFF1C4', 'FFE08A1E', 'FFFFFFFF'


def build(bg=None, bare=False):
    name = NAME + ('_bare' if bare else '')
    d = Doc(); L = []
    rnd = random.Random(1201)
    sm = d.id('sm')
    L.append('<Rive version="1" kind="fragment">')
    L.append('<Artboard defaultStateMachineId="%s" styleId="%s" width="%d" height="%d" name="%s" id="%s">' % (sm, d.id('abstyle'), W, H, name, d.id('artboard')))
    L.append('<LayoutComponentStyle name="Artboard Style" id="%s"/>' % d.id('abstyle'))
    a = Anim(d, 'glow', LOOP, 'L', loop=True)
    pad = '  '
    glow = [(al(GOLD, 0.95), 0), (al(GOLD, 0.45), 0.35), (clear(GOLD), 1)]
    core = [(PALE, 0), (PALE, 0.45), (clear(GOLD), 1)]

    # lb_leader_bare (a leader who wears an aura: the crest wears that instead, lb_aura_<id>) has no comets or sparks
    if not bare:
        # (first declared paints on top) the comets round the ring: a turning node, three heads with tails of fading dots
        node_open(d, L, pad, 'crown', CX, CY)
        for c in range(3):
            th0 = c * TAU / 3
            for j in range(11):
                th = th0 - j * math.radians(3.8)
                s = 1 - j * 0.075
                key = 'cm%d_%d' % (c, j)
                node_open(d, L, pad + '  ', key, (RING + 38) * math.cos(th), (RING + 38) * math.sin(th), opacity=max(0.08, 1 - j * 0.09), sx=s, sy=s)
                L.append('%s    <Node name="d">' % pad)
                sub = []
                dot(d, sub, pad + '      ', key + 'd', 38 if j else 64, 8 if j else 15, glow, core, 0, 0)
                L.extend(sub)
                L.append('%s    </Node>' % pad)
                L.append('%s  </Node>' % pad)
                a.hold(key + 'd', 'opacity', 1.0)
        L.append('%s</Node>' % pad)
        a.k('crown', 'rotation', [(0, 0, 'lin'), (LOOP, TAU, 'lin')])

        # sparks turning the other way, a little further out, each twinkling
        node_open(d, L, pad, 'sparks', CX, CY)
        for i in range(6):
            th = i * TAU / 6 + 0.4
            key = 'sp%d' % i
            star(d, L, pad + '  ', key, 16, PALE, 54, [(al(GOLD, 0.8), 0), (clear(GOLD), 1)], (RING + 64) * math.cos(th), (RING + 64) * math.sin(th))
            ph = rnd.uniform(0, 1); per = rnd.choice((90, 120, 180))
            ks = []
            for f in range(0, LOOP + 1, 15):
                u = (f / float(per) + ph) % 1.0
                ks.append((f, max(0.0, math.sin(math.pi * u)) ** 3, 'lin'))
            a.k(key, 'opacity', ks)
        L.append('%s</Node>' % pad)
        a.k('sparks', 'rotation', [(0, 0, 'lin'), (LOOP, -TAU, 'lin')])

    # motes drifting up across the card
    for i in range(18):
        T = rnd.choice((180, 360))
        x0 = rnd.uniform(380, 1760); y0 = H + 20; rise = rnd.uniform(220, 380); ph = rnd.uniform(0, TAU); sz = rnd.uniform(0.6, 1.0)

        def fn(u, f, x0=x0, y0=y0, rise=rise, ph=ph, sz=sz):
            return {'x': x0 + 22 * math.sin(TAU * u + ph), 'y': y0 - rise * u, 'opacity': 0.75 * fade(u, 0.15, 0.5), 'scaleX': sz, 'scaleY': sz}
        p = P('mo%d' % i, T, rnd.randrange(T), fn)
        dot(d, L, pad, p.key, 22, 5, glow, core)
        keyp(a, p, ('x', 'y', 'opacity', 'scaleX', 'scaleY'))

    # the sweep: a slanted band of light crossing the card once a loop
    node_open(d, L, pad, 'sweep', -400, H / 2.0, rot=0.38)
    L.append('%s  <Shape name="band"><Rectangle width="260" height="900" name="r"/><Fill blendModeValue="12" name="f">'
             '<LinearGradient startX="-130" startY="0" endX="130" endY="0" name="g">%s</LinearGradient></Fill></Shape>'
             % (pad, stops_xml([(clear(GOLD), 0), (al(GOLD, 0.10), 0.3), (al(PALE, 0.30), 0.5), (al(GOLD, 0.10), 0.7), (clear(GOLD), 1)])))
    L.append('%s</Node>' % pad)
    a.k('sweep', 'x', [(0, -400, 'hold'), (150, -400, 'io'), (235, W + 400, 'hold'), (LOOP, -400, 'hold')])

    # the halo behind the portrait (last: paints under everything)
    oval(d, L, pad, 'halo', 820, 820, [(al(PALE, 0.7), 0), (al(GOLD, 0.6), 0.32), (al(WARM, 0.3), 0.5), (al(WARM, 0.1), 0.72), (clear(WARM), 1)], CX, CY, 0.7)
    a.k('halo', 'opacity', [(0, 0.6, 'io'), (90, 0.95, 'io'), (180, 0.6, 'io'), (270, 0.95, 'io'), (LOOP, 0.6, 'io')])
    a.k('halo', 'scaleX', [(0, 0.94, 'io'), (90, 1.06, 'io'), (180, 0.94, 'io'), (270, 1.06, 'io'), (LOOP, 0.94, 'io')])
    a.k('halo', 'scaleY', [(0, 0.94, 'io'), (90, 1.06, 'io'), (180, 0.94, 'io'), (270, 1.06, 'io'), (LOOP, 0.94, 'io')])

    if bg:
        L.append('  <Shape x="%s" y="%s" name="bg"><Rectangle width="%d" height="%d" name="r"/><Fill name="f"><SolidColor colorValue="%s" name="c"/></Fill></Shape>'
                 % (fmt(W / 2.0), fmt(H / 2.0), W, H, bg))
    L.append('<StateMachine name="Lead" id="%s">' % sm)
    L.append('  <StateMachineLayer name="Lead" id="%s">' % d.id('layer'))
    L.append('    <AnyState x="0" y="-200" id="%s"/>' % d.id('st:any'))
    L.append('    <ExitState x="600" y="-200" id="%s"/>' % d.id('st:exit'))
    L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (d.id('st:entry'), d.id('st:glow')))
    L.append('    <AnimationState x="300" y="0" animationId="%s" id="%s"/>' % (d.id('anim:glow'), d.id('st:glow')))
    L.append('  </StateMachineLayer>')
    L.append('</StateMachine>')
    write_anims(d, L)
    L.append('</Artboard>')
    L.append('</Rive>')
    return '\n'.join(L) + '\n'


def write_project(out, bg=None, bare=False):
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, 'scene.rml'), 'w', encoding='utf-8', newline='\n').write(build(bg, bare))
    open(os.path.join(out, 'rive.yaml'), 'w', encoding='utf-8', newline='\n').write('name: %s\noutput:\n  dir: build\n' % (NAME + ('_bare' if bare else '')))
    if not bg:
        open(os.path.join(out, '.gitignore'), 'w', newline='\n').write('build/\n')
    return out


def frames(outdir, every=2):
    tmp = tempfile.mkdtemp(prefix='lb_')
    proj = write_project(os.path.join(tmp, 'k'), 'FF000000')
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
    print('%s: %d frames over black -> %s' % (NAME, len(fr_list), outdir))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out'); ap.add_argument('--bg'); ap.add_argument('--frames')
    ap.add_argument('--every', type=int, default=2)
    o = ap.parse_args()
    if o.frames: frames(o.frames, o.every); return
    for bare in (False, True):
        out = o.out or os.path.join(ROOT, 'assets', 'rive-src', NAME + ('_bare' if bare else ''), 'rig')
        print('wrote', write_project(out, o.bg, bare))
        if o.out: break


if __name__ == '__main__':
    main()
