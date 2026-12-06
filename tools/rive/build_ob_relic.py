"""Writes the `ob_relic` rig (turning a relic card on the onboarding's Twin Maw screen, ctx.add('hunt') in app.js) as an
RML project for the Rive CLI, the same scripted route as the reward rigs (build_reward_rigs.py, whose Doc / Anim / tint
writers it reuses): every timing, colour and size is a number in the tables below, so a change is a number tweak and a
re-run.

    py -3.12 tools/rive/build_ob_relic.py                            -> assets/rive-src/ob_relic/rig/
    py -3.12 tools/rive/build_ob_relic.py --preview flip_3 --out <dir> [--bg FF000000]
        a copy whose state machine plays one rarity on load (the CLI can capture that; it cannot fire triggers)
    py -3.12 tools/rive/build_ob_relic.py --sheet <png>
        captures every rarity headless (over black and over white, for true alpha) and writes a contact sheet with a
        card stand-in under the rig

Then, in the rig folder:  rive . --verify   (publishing is the lead's step)

ob_relic  (artboard 360 x 480, transparent, 60 fps)
  The card (.ob4-relic, aspect .78) is the centred rectangle 120 wide x 153.85 tall: x 120..240, y 163.08..316.92 in
  artboard units. The app sizes the rig's box so 120 artboard units = the card's on-screen width, centred on the card.
  Everything that crosses the card's face is faint (the relic's picture is under it); the bright parts sit on the
  card's edge or outside it.
  state machine "Flip"
  number   rarity    0 common (silver 9AA3B8), 1 rare (blue 60A5FA), 2 ultra rare (gold F5B842), 3 mythic (violet C084FC)
  trigger  flip      play once (from the entry state or from rest)
  events   turn      frame 10 (0.17 s): the card is edge-on; the burst starts
           settled   the end: frame 48 (0.8 s) for common / rare, frame 78 (1.3 s) for ultra rare / mythic;
                     everything is at alpha 0 by then
  The entry state draws nothing. While the card turns a thin bright line rides its closing edge to the middle; at the
  turn it flashes edge-on and opens out across the face, the rim lights in the rarity's colour, a soft bloom and a
  thin ring leave the card and a handful of sparks fly. Ultra rare and mythic add faint light rays around the card, a
  second ring, more sparks and one slow shimmer across the face, and hold a little longer.
"""
import argparse, math, os, shutil, subprocess, sys, tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_reward_rigs import (Doc, Anim, write_anims, tint_keys, solid, tinted_stops, soft_ring_t, soft_oval_t,   # noqa: E402
                               fmt, node_open, poly_path, ROOT)

W, H = 360, 480
CW, CH = 120.0, 120.0 / 0.78                  # the card in artboard units (.ob4-relic aspect-ratio .78)
HX, HY = CW / 2, CH / 2
CR = 12 * CW / 110.0                          # the card's corner radius (12 px on a ~110 px card)
T = 10                                        # the turn frame (the `turn` event)
RING_R = 100                                  # the rings start just outside the card's corners (half-diagonal ~97)
MAX_SPARKS = 12
COLOUR = {   # rarity: (main, alt) — alt is the pale core of the same hue
    0: ('9AA3B8', 'E8ECF2'),
    1: ('60A5FA', 'DDEBFF'),
    2: ('F5B842', 'FFF1CC'),
    3: ('C084FC', 'F3E6FF'),
}
TIER = {
    # dur: frames (the `settled` frame); bloom: peak alpha of the soft bloom; ring: (end scale, life);
    # ring2: (delay, end scale, life) or None; rim: frames the lit rim holds after the turn; sparks: count;
    # reach: spark distance from the card's centre; rays / shimmer: on or off
    0: dict(dur=48, bloom=0.55, ring=(1.45, 26), ring2=None, rim=8, sparks=6, reach=(96, 128), rays=0.0, shimmer=False, size=0.9),
    1: dict(dur=48, bloom=0.65, ring=(1.5, 28), ring2=None, rim=10, sparks=8, reach=(100, 136), rays=0.0, shimmer=False, size=1.0),
    2: dict(dur=78, bloom=0.8, ring=(1.55, 32), ring2=(9, 1.7, 36), rim=22, sparks=12, reach=(108, 156), rays=0.7, shimmer=True, size=1.15),
    3: dict(dur=78, bloom=0.85, ring=(1.55, 32), ring2=(9, 1.7, 36), rim=22, sparks=12, reach=(108, 156), rays=0.75, shimmer=True, size=1.15),
}


def palette(rarity):
    m, a = COLOUR[rarity]

    def p(role):
        base, alpha = ('main', 'FF') if role == 'main' else ('alt', 'FF') if role == 'alt' else (role[:-3], role[-2:])
        return alpha + (m if base == 'main' else a)
    return p


def rrect_pts(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def build(preview=None, backdrop=None):
    d = Doc(); L = []
    ab, sm = d.id('artboard'), d.id('sm')
    L.append('<Rive version="1" kind="fragment">')
    L.append('<Artboard defaultStateMachineId="%s" styleId="%s" width="%d" height="%d" name="ob_relic" id="%s">' % (sm, d.id('abstyle'), W, H, ab))
    L.append('<LayoutComponentStyle name="Artboard Style" id="%s"/>' % d.id('abstyle'))
    L.append('<Event name="turn" id="%s"/>' % d.id('ev:turn'))
    L.append('<Event name="settled" id="%s"/>' % d.id('ev:settled'))
    P = '  '
    node_open(d, L, P, 'stage', W / 2, H / 2)
    Q = P + '  '
    # draw order: the first declared paints on top
    # sparks: small diamonds thrown out from the card's edge
    for i in range(MAX_SPARKS):
        k = 'spark%d' % i
        node_open(d, L, Q, k, 0, 0, opacity=0)
        node_open(d, L, Q + '  ', k + 'g', 0, 0)
        node_open(d, L, Q + '    ', k + 'r', 0, 0)
        S = Q + '      '
        L.append('%s<Shape name="s">' % S)
        poly_path(L, S + '  ', [(-7, 0), (0, -1.8), (7, 0), (0, 1.8)])
        L.append('%s  <Fill name="f">' % S)
        solid(d, L, S + '    ', k + ':c', 'FFFFFFFF', 'alt' if i % 3 == 0 else 'main')
        L.append('%s  </Fill>' % S)
        L.append('%s</Shape>' % S)
        L.append('%s</Node>' % (Q + '    ')); L.append('%s</Node>' % (Q + '  ')); L.append('%s</Node>' % Q)
    # the edge glint: a thin bright vertical line the height of the card (its ends fade), with a narrow soft glow.
    # It rides the card's closing edge to the middle, flashes edge-on at the turn, then opens out across the face.
    node_open(d, L, Q, 'glint', HX - 3, 0, opacity=0)
    G = Q + '  '
    L.append('%s<Shape name="core">' % G)
    poly_path(L, G + '  ', rrect_pts(-1.1, -HY, 1.1, HY))
    L.append('%s  <Fill name="f"><LinearGradient startX="0" startY="%s" endX="0" endY="%s" name="g">' % (G, fmt(-HY), fmt(HY)))
    tinted_stops(d, L, G + '    ', 'glint:core', [('altA00', 0), ('alt', 0.18), ('alt', 0.82), ('altA00', 1)])
    L.append('%s  </LinearGradient></Fill>' % G)
    L.append('%s</Shape>' % G)
    soft_oval_t(d, L, G, 'glint:glow', 22, CH * 1.04, [('altA70', 0), ('mainA40', 0.45), ('mainA00', 1)], name='glow')
    L.append('%s</Node>' % Q)
    # the opening: the edge-on flash widening across the face (squashed soft oval, faint so the art reads through)
    node_open(d, L, Q, 'open', 0, 0, opacity=0, sx=0.05, sy=1)
    soft_oval_t(d, L, Q + '  ', 'open:g', CW * 1.05, CH * 1.0, [('altA55', 0), ('mainA30', 0.5), ('mainA00', 1)])
    L.append('%s</Node>' % Q)
    # the shimmer (ultra rare / mythic): one slow, faint diagonal sheen across the face
    node_open(d, L, Q, 'shim', -HX, 0, opacity=0, rot=0.32)
    soft_oval_t(d, L, Q + '  ', 'shim:g', 16, CH * 0.86, [('altA60', 0), ('altA28', 0.5), ('altA00', 1)])
    L.append('%s</Node>' % Q)
    # the lit rim: the card's own outline in the rarity's colour, a crisp line inside two faint wider ones
    node_open(d, L, Q, 'rim', 0, 0, opacity=0)
    for j, (th, role) in enumerate(((1.6, 'alt'), (4.5, 'mainA70'), (10, 'mainA22'))):
        L.append('%s  <Shape name="rim%d"><Rectangle width="%s" height="%s" cornerRadiusTL="%s" cornerRadiusTR="%s" cornerRadiusBL="%s" cornerRadiusBR="%s" linkCornerRadius="true" name="r"/>'
                 % (Q, j, fmt(CW), fmt(CH), fmt(CR), fmt(CR), fmt(CR), fmt(CR)))
        L.append('%s    <Stroke thickness="%s" transformAffectsStroke="false" name="s">' % (Q, fmt(th)))
        solid(d, L, Q + '      ', 'rim%d:c' % j, 'FFFFFFFF', role)
        L.append('%s    </Stroke></Shape>' % Q)
    L.append('%s</Node>' % Q)
    # the rings: soft bands leaving the card
    for k, width in (('ring', 5), ('ring2', 7)):
        node_open(d, L, Q, k, 0, 0, opacity=0, sx=1, sy=1)
        soft_ring_t(d, L, Q + '  ', k + ':g', RING_R, width, ('alt' if k == 'ring' else 'main', 'mainA60'), 'mainA00')
        L.append('%s</Node>' % Q)
    # faint light rays around the card (ultra rare / mythic): thin spokes under a gradient clear inside the card
    node_open(d, L, Q, 'rays', 0, 0, opacity=0)
    L.append('%s  <Shape name="spokes">' % Q)
    for t in range(18):
        a = math.radians(t * 20 + 10)
        r0, r1 = 70, (176 if t % 2 else 150)
        ux, uy = math.cos(a), math.sin(a)
        px, py = -uy, ux
        w = 4.0 if t % 2 else 2.6
        poly_path(L, Q + '    ', [(ux * r0 + px * w, uy * r0 + py * w), (ux * r1, uy * r1), (ux * r0 - px * w, uy * r0 - py * w)])
    L.append('%s    <Fill blendModeValue="12" name="f"><RadialGradient startX="0" startY="0" endX="178" endY="0" name="g">' % Q)
    tinted_stops(d, L, Q + '      ', 'rays:g', [('mainA00', 0), ('mainA00', 0.47), ('mainA90', 0.6), ('altA40', 0.75), ('mainA00', 1)])
    L.append('%s    </RadialGradient></Fill>' % Q)
    L.append('%s  </Shape>' % Q)
    L.append('%s</Node>' % Q)
    # the bloom behind it all: a soft wash a little bigger than the card, faint in the middle
    node_open(d, L, Q, 'bloom', 0, 0, opacity=0, sx=0.8, sy=0.8)
    soft_oval_t(d, L, Q + '  ', 'bloom:g', 250, 290, [('mainA14', 0), ('mainA22', 0.3), ('mainA40', 0.5), ('mainA18', 0.72), ('mainA00', 1)])
    L.append('%s</Node>' % Q)
    L.append('%s</Node>' % P)
    if backdrop:                              # preview copies only: an opaque ground, so a capture's alpha can be recovered
        L.append('%s<Shape x="%d" y="%d" name="backdrop"><Rectangle width="%d" height="%d" name="r"/>' % (P, W // 2, H // 2, W, H))
        L.append('%s  <Fill name="f"><SolidColor colorValue="%s" name="c"/></Fill>' % (P, backdrop)); L.append('%s</Shape>' % P)

    # ---------------------------------------------------------------- animations
    LY = 'Flip'
    hidden = [('glint', 'opacity', 0), ('glint', 'x', HX - 3), ('glint', 'scaleY', 1), ('open', 'opacity', 0), ('open', 'scaleX', 0.05),
              ('shim', 'opacity', 0), ('shim', 'x', -HX), ('rim', 'opacity', 0), ('rays', 'opacity', 0), ('rays', 'rotation', 0),
              ('bloom', 'opacity', 0), ('bloom', 'scaleX', 0.8), ('bloom', 'scaleY', 0.8)] + \
             [(k, p, v) for k in ('ring', 'ring2') for p, v in (('opacity', 0), ('scaleX', 1), ('scaleY', 1))] + \
             [('spark%d' % i, 'opacity', 0) for i in range(MAX_SPARKS)]
    idle = Anim(d, 'idle', 1, LY)
    for key, prop, v in hidden:
        idle.hold(key, prop, v)
    tint_keys(d, idle, palette(0))

    for rar, t in TIER.items():
        a = Anim(d, 'flip_%d' % rar, t['dur'], LY)
        tint_keys(d, a, palette(rar))
        end = t['dur']
        # the glint: rides the closing edge (the card narrows towards edge-on), bright at the turn, gone just after
        a.k('glint', 'x', [(0, HX - 3, 'hold'), (1, HX - 3, 'in'), (T, 0, 'hold')])
        a.k('glint', 'opacity', [(0, 0, 'hold'), (1, 0, 'out'), (4, 0.75, 'in'), (T, 1, 'out'), (T + 7, 0, 'hold')])
        a.k('glint', 'scaleY', [(0, 0.96, 'hold'), (T - 2, 0.96, 'out'), (T, 1.04, 'in'), (T + 7, 1.0, 'hold')])
        # the opening: edge-on flash widening across the face, faint, quickly gone
        a.k('open', 'opacity', [(0, 0, 'hold'), (T - 1, 0, 'out'), (T + 1, 0.9, 'in'), (T + 14, 0, 'hold')])
        a.k('open', 'scaleX', [(0, 0.05, 'hold'), (T - 1, 0.05, 'out'), (T + 12, 1.0, 'hold')])
        # the lit rim
        rh = t['rim']
        a.k('rim', 'opacity', [(0, 0, 'hold'), (T, 0, 'out'), (T + 3, 1, 'hold'), (T + 3 + rh, 1, 'in'), (min(end - 2, T + 3 + rh + 16), 0, 'hold')])
        # the bloom: swells on the turn, then fades
        b = t['bloom']
        a.k('bloom', 'opacity', [(0, 0, 'hold'), (T - 2, 0, 'out'), (T + 4, b, 'io'), (T + 14, b * 0.7, 'in'), (end - 4, 0, 'hold')])
        for p in ('scaleX', 'scaleY'):
            a.k('bloom', p, [(0, 0.8, 'hold'), (T - 2, 0.8, 'out'), (T + 10, 1.0, 'io'), (end - 4, 1.08, 'hold')])
        # the rings
        for k, spec in (('ring', (0,) + t['ring']), ('ring2', t['ring2'])):
            if not spec:
                a.k(k, 'opacity', [(0, 0, 'hold')]); continue
            dl, sc, life = spec
            f0 = T + dl
            pk = 1.0 if k == 'ring' else 0.75
            a.k(k, 'opacity', [(0, 0, 'hold'), (f0, pk, 'lin'), (f0 + life, 0, 'hold')])
            for p in ('scaleX', 'scaleY'):
                a.k(k, p, [(0, 1, 'hold'), (f0, 1, 'out'), (f0 + life, sc, 'hold')])
        # the rays and the shimmer (ultra rare / mythic)
        if t['rays']:
            a.k('rays', 'opacity', [(0, 0, 'hold'), (T, 0, 'out'), (T + 10, t['rays'], 'io'), (T + 36, t['rays'] * 0.75, 'in'), (end - 6, 0, 'hold')])
            a.k('rays', 'rotation', [(0, 0, 'hold'), (T, 0, 'lin'), (end, 0.3, 'hold')])
        else:
            a.k('rays', 'opacity', [(0, 0, 'hold')])
        if t['shimmer']:
            s0, s1 = T + 14, T + 50
            a.k('shim', 'x', [(0, -HX, 'hold'), (s0, -HX + 8, 'io'), (s1, HX - 8, 'hold')])
            a.k('shim', 'opacity', [(0, 0, 'hold'), (s0, 0, 'out'), (s0 + 10, 0.85, 'hold'), (s1 - 12, 0.85, 'in'), (s1, 0, 'hold')])
        else:
            a.k('shim', 'opacity', [(0, 0, 'hold')])
        # sparks: thrown outward from the card's edge, drifting up a little, shrinking as they fade
        n = t['sparks']
        for i in range(MAX_SPARKS):
            k = 'spark%d' % i
            if i >= n:
                a.k(k, 'opacity', [(0, 0, 'hold')]); continue
            ang = -90 + 360.0 * i / n + 13 * ((i * 7) % 3 - 1)
            rad = math.radians(ang)
            ux, uy = math.cos(rad), math.sin(rad)
            # where the ray from the centre leaves the card
            e0 = min(HX / abs(ux) if abs(ux) > 1e-6 else 1e9, HY / abs(uy) if abs(uy) > 1e-6 else 1e9)
            r0, r1 = t['reach']
            dist = max(e0 + 18, r0 + (r1 - r0) * ((i * 5) % 7) / 6.0)
            sx0, sy0 = ux * (e0 - 4), uy * (e0 - 4)
            st = T + 1 + (i % 3)
            life = min(end - st - 2, 22 + (i * 4) % 9 + 3 * (rar >= 2))
            rise = 10 + 6 * ((i * 3) % 3)
            sz = t['size'] * (0.8 + 0.4 * ((i * 11) % 5) / 4.0)
            a.k(k, 'opacity', [(0, 0, 'hold'), (st, 1, 'hold'), (st + life // 2, 1, 'in'), (st + life, 0, 'hold')])
            a.k(k, 'x', [(0, sx0, 'hold'), (st, sx0, 'out'), (st + life, ux * dist, 'hold')])
            a.k(k, 'y', [(0, sy0, 'hold'), (st, sy0, 'out'), (st + life, uy * dist, 'hold')])
            a.k(k + 'g', 'y', [(0, 0, 'hold'), (st, 0, 'in'), (st + life, -rise, 'hold')])
            a.k(k + 'r', 'rotation', [(0, rad, 'hold')])
            a.k(k + 'r', 'scaleX', [(0, sz * 1.5, 'hold'), (st, sz * 1.5, 'in'), (st + life, sz * 0.3, 'hold')])
            a.k(k + 'r', 'scaleY', [(0, sz, 'hold'), (st, sz, 'in'), (st + life, sz * 0.4, 'hold')])
        a.callback('ev:turn', T)
        rs = Anim(d, 'rest_%d' % rar, 1, LY)
        for key, prop, v in hidden:
            rs.hold(key, prop, v)
        tint_keys(d, rs, palette(rar))

    L.append('<StateMachine name="Flip" id="%s">' % sm)
    L.append('  <StateMachineNumber name="rarity" value="0" id="%s"/>' % d.id('in:rarity'))
    L.append('  <StateMachineTrigger name="flip" id="%s"/>' % d.id('in:flip'))
    L.append('  <StateMachineLayer name="Flip" id="%s">' % d.id('layer'))
    L.append('    <AnyState x="0" y="-200" id="%s"/>' % d.id('st:any'))
    L.append('    <ExitState x="1100" y="-200" id="%s"/>' % d.id('st:exit'))
    first = preview or 'idle'
    L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (d.id('st:entry'), d.id('st:' + first)))

    def go(indent):
        for rar, conds in ((3, (('greaterThanOrEqual', 3),)), (2, (('greaterThanOrEqual', 2), ('lessThan', 3))),
                           (1, (('greaterThanOrEqual', 1), ('lessThan', 2))), (0, (('lessThan', 1),))):
            c = ''.join('<TransitionNumberCondition inputId="%s" opValue="%s" value="%d"/>' % (d.id('in:rarity'), op, v) for op, v in conds)
            L.append('%s<StateTransition stateToId="%s"><TransitionTriggerCondition inputId="%s"/>%s</StateTransition>'
                     % (indent, d.id('st:flip_%d' % rar), d.id('in:flip'), c))

    L.append('    <AnimationState x="250" y="0" animationId="%s" id="%s">' % (d.id('anim:idle'), d.id('st:idle')))
    if not preview:
        go('      ')
    L.append('    </AnimationState>')
    for rar in TIER:
        y = -180 + 120 * rar
        L.append('    <AnimationState x="550" y="%d" animationId="%s" id="%s">' % (y, d.id('anim:flip_%d' % rar), d.id('st:flip_%d' % rar)))
        if not preview:
            L.append('      <StateTransition stateToId="%s" enableExitTime="true" exitTimeIsPercetange="true" exitTime="100"/>' % d.id('st:rest_%d' % rar))
        L.append('    </AnimationState>')
        L.append('    <AnimationState x="850" y="%d" animationId="%s" id="%s">' % (y, d.id('anim:rest_%d' % rar), d.id('st:rest_%d' % rar)))
        L.append('      <StateMachineFireEvent eventId="%s" occursValue="0"/>' % d.id('ev:settled'))
        if not preview:
            go('      ')                     # a rested rig can play again
        L.append('    </AnimationState>')
    L.append('  </StateMachineLayer>')
    L.append('</StateMachine>')
    write_anims(d, L)
    L.append('</Artboard>')
    L.append('</Rive>')
    return '\n'.join(L) + '\n'


def write_project(out, preview=None, backdrop=None):
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, 'scene.rml'), 'w', encoding='utf-8', newline='\n').write(build(preview, backdrop))
    open(os.path.join(out, 'rive.yaml'), 'w', encoding='utf-8', newline='\n').write('name: ob_relic\noutput:\n  dir: build\n')
    if not preview:
        open(os.path.join(out, '.gitignore'), 'w', newline='\n').write('build/\n')
    return os.path.join(out, 'scene.rml')


def rive_exe():
    exe = shutil.which('rive')
    if exe: return exe
    home = os.path.join(os.path.expanduser('~'), '.rive', 'bin', 'rive.exe')
    return home if os.path.exists(home) else 'rive'


def capture(rar, frames, tmp):
    """true-alpha RGBA frames of one rarity: a black and a white capture of a preview copy, solved per pixel"""
    import numpy as np
    from PIL import Image
    caps = {}
    for bg, argb_bg in (('k', 'FF000000'), ('w', 'FFFFFFFF')):
        proj = os.path.join(tmp, 'r%d%s' % (rar, bg))
        write_project(proj, 'flip_%d' % rar, argb_bg)
        cmds, at = [], 0
        for fr in frames:
            if fr > at:
                cmds.append('advance %d' % (fr - at)); at = fr
            cmds.append('screenshot %s' % os.path.join(proj, 'f%03d.png' % fr).replace('\\', '/'))
        cmds.append('quit')
        cf = os.path.join(proj, 'cmds.txt')
        open(cf, 'w', newline='\n').write('\n'.join(cmds) + '\n')
        r = subprocess.run([rive_exe(), proj, '--commands=%s' % cf], capture_output=True, text=True)
        if r.returncode:
            print(r.stdout, r.stderr); raise SystemExit('capture failed')
        caps[bg] = proj
    out = {}
    for fr in frames:
        k = np.asarray(Image.open(os.path.join(caps['k'], 'f%03d.png' % fr)).convert('RGB'), dtype=np.float32)
        w = np.asarray(Image.open(os.path.join(caps['w'], 'f%03d.png' % fr)).convert('RGB'), dtype=np.float32)
        a = np.clip(1 - (w - k).mean(axis=2) / 255.0, 0, 1)
        rgb = np.clip(k / np.maximum(a, 1e-3)[..., None], 0, 255)
        out[fr] = Image.fromarray(np.dstack([rgb, a * 255]).astype(np.uint8), 'RGBA')
    return out


def card_cell(scale, frame_img):
    """one tile: the screen's night ground, a stand-in card (its face turned), then the rig"""
    from PIL import Image, ImageDraw
    w, h = int(W * scale), int(H * scale)
    tile = Image.new('RGBA', (w, h), (7, 7, 26, 255))
    dr = ImageDraw.Draw(tile)
    x0, y0 = (W / 2 - HX) * scale, (H / 2 - HY) * scale
    dr.rounded_rectangle([x0, y0, x0 + CW * scale, y0 + CH * scale], radius=CR * scale, fill=(40, 34, 60, 255), outline=(90, 80, 120, 255))
    tile.alpha_composite(frame_img.resize((w, h), Image.LANCZOS))
    return tile.convert('RGB')


def sheet(path, frames_dir=None, cell=200):
    from PIL import Image, ImageDraw, ImageFont
    import numpy as np
    tmp = tempfile.mkdtemp(prefix='ob_relic_prev_')
    scale = cell / float(W)
    rows = []
    for rar, t in TIER.items():
        dur = t['dur']
        frames = sorted(set([0, 4, 8, T, T + 4, T + 9, T + 16, T + 26, int(T + 26 + (dur - T - 26) / 2), dur]))
        imgs = capture(rar, frames, tmp)
        last = int(np.asarray(imgs[frames[-1]])[..., 3].max())
        peak = max(int(np.asarray(imgs[f])[..., 3].max()) for f in frames)
        print('rarity %d: last frame (f%d) max alpha %d, peak alpha %d' % (rar, frames[-1], last, peak))
        if frames_dir:
            os.makedirs(frames_dir, exist_ok=True)
            for f, im in imgs.items():
                im.save(os.path.join(frames_dir, 'r%d_f%03d.png' % (rar, f)))
        rows.append((rar, frames, imgs))
    cols = max(len(f) for _, f, _ in rows)
    lab = 16
    ch = int(H * scale)
    im = Image.new('RGB', (cols * cell, len(rows) * (ch + lab)), (0x13, 0x13, 0x2a))
    dr = ImageDraw.Draw(im)
    font = ImageFont.load_default(size=12)
    for ri, (rar, frames, imgs) in enumerate(rows):
        y = ri * (ch + lab)
        for ci, fr in enumerate(frames):
            x = ci * cell
            im.paste(card_cell(scale, imgs[fr]), (x, y + lab))
            tag = ' TURN' if fr == T else (' SETTLED' if fr == TIER[rar]['dur'] else '')
            dr.text((x + 4, y + 2), 'r%d f%d (%.2fs)%s' % (rar, fr, fr / 60.0, tag), fill=(200, 200, 220), font=font)
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    im.save(path)
    shutil.rmtree(tmp, ignore_errors=True)
    print('wrote', path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--preview', help='a state to enter on load (a copy for CLI captures): flip_0 .. flip_3')
    ap.add_argument('--out', help='the project folder to write (default assets/rive-src/ob_relic/rig)')
    ap.add_argument('--bg', help='with --preview: an opaque backdrop ARGB (e.g. FF000000)')
    ap.add_argument('--sheet', help='write a contact sheet of every rarity to this png')
    ap.add_argument('--frames', help='with --sheet: also keep the true-alpha frames in this folder')
    a = ap.parse_args()
    if a.sheet:
        sheet(a.sheet, frames_dir=a.frames); return
    out = a.out or os.path.join(ROOT, 'assets', 'rive-src', 'ob_relic', 'rig')
    print('wrote', write_project(out, a.preview, a.bg))


if __name__ == '__main__':
    main()
