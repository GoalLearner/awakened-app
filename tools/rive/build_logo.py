"""Writes the launch-splash logo rig (`logo`) as an RML project for the Rive CLI, the same scripted route as the reward
rigs (build_reward_rigs.py, whose Doc / Anim / writers this reuses): every timing, colour and size is a number below.

    py -3.12 tools/rive/build_logo.py                       -> assets/rive-src/logo/rig/
    py -3.12 tools/rive/build_logo.py --preview --out <dir>
        a copy that starts forging on load over the splash's backdrop colour (the CLI can capture that; it cannot
        fire triggers, and its captures sit on an opaque backdrop)

Then, in the rig folder:  rive . --verify   /   rive . --screenshot=x.png --advance=40   /   rive . --publish

logo  (artboard 800 x 800, transparent, state machine "Forge")
  trigger play     sparks gather at the foot of the A, the mark is struck in by a rising wipe with a white-hot edge,
                   the fresh metal glows orange and cools, one shimmer crosses it, a 1.04 -> 1.0 settle
  event   settled  the mark is at rest, exactly assets/awknd-logo.png at full size (the app swaps in the <img>)
  image   logo     assets/awknd-logo.png (800 x 800) embedded, drawn 1:1 at the artboard's centre
  image   glow     the ember halo: the A blurred (written here, glow.png, a quarter size, drawn x4 under the logo)
  No Feather anywhere (the web runtime ignores it and draws the shape hard): the edge's glow is a gradient across it and
  the halo is a picture of the blur the old Feather drew (a Feather of strength s blurs like a gaussian of sigma s / 2).
  Entry (before `play`) draws nothing. The forge is FORGE_FRAMES at 60 fps; the rest state fires `settled`.
"""
import argparse, math, os, shutil, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_reward_rigs import EASE, Doc, Anim, write_anims, node_open, poly_path, fmt   # noqa: E402

EASE['strike'] = (0.3, 0.35, 0.25, 1)          # the wipe: off the mark fast, easing into the apex

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
LOGO_PNG = os.path.join(ROOT, 'assets', 'awknd-logo.png')
W = H = 800
SPLASH_BG = 'FF050510'                       # .awakened-splash background (styles.css), the preview copy's backdrop

# the mark: its centre in the artboard, and the A traced from the PNG's alpha, in the mark's own space (centre = 0, 0)
CX, CY = 400, 366
A_POLY = [(0, -223), (238.5, 224), (186, 224), (0, -127), (-186, 224), (-238.5, 224)]
APEX = (0, -223)

# colours (ARGB)
HOT, GOLD, EMBER = 'FFF4D6', 'F5B842', 'FF8A3C'

# timings, frames at 60 fps
FORGE_FRAMES = 72                            # 1.2 s, then the rest state fires `settled`
SPARKS = dict(n=14, start=(0, 6), arrive=(10, 17))
WIPE = dict(f0=13, f1=38, y0=285, y1=-290, tilt=-0.12)   # the edge's y in mark space, from below the feet to past the apex
SETTLE = dict(f0=13, f1=58, s0=1.04)
APEX_FLASH = dict(f=37, out=52, peak=0.95)
TRAIL_FADE = (40, 62)                        # the heat trail's last glow cools away
GLOW = dict(peak=0.55, at=34, out=68)        # the ember halo behind the mark
SHIMMER = dict(f0=42, f1=62, x0=-380, x1=380, angle=0.3, peak=0.75)

# soft edges without Feather (sigma = the gaussian blur a Feather of strength 2 * sigma draws in the CLI)
EDGE_GLOW = dict(h=16, sigma=6, alpha=0xE6, step=2)     # the white-hot edge's glow: a 16-high bar blurred, as a gradient
HALO = dict(sigma=17, shrink=4)                         # the ember halo: the A blurred, stored at 1/shrink size


def path_shape(L, pad, name, pts, key=None, d=None, closed=True):
    L.append('%s<Shape name="%s"%s>' % (pad, name, (' id="%s"' % d.id(key)) if key else ''))
    poly_path(L, pad + '  ', pts, closed)
    return pad + '  '


def phi(x):
    return 0.5 * (1 + math.erf(x / math.sqrt(2)))


def edge_glow_stops():
    """the stops of a vertical gradient that draws a bar EDGE_GLOW['h'] high blurred by a gaussian of EDGE_GLOW['sigma']:
    (extent, xml)"""
    half, sg = EDGE_GLOW['h'] / 2.0, EDGE_GLOW['sigma']
    ext = int(math.ceil(half + 3 * sg))
    out = []
    for i, y in enumerate(range(-ext, ext + 1, EDGE_GLOW['step'])):
        a = EDGE_GLOW['alpha'] * (phi((half - y) / sg) - phi((-half - y) / sg))
        out.append('<GradientStop colorValue="%02X%s" position="%s" name="s%d"/>' % (int(round(a)), HOT, fmt((y + ext) / (2.0 * ext)), i))
    return ext, ''.join(out)


def write_glow(path):
    """glow.png: the A (A_POLY, placed as the logo is) in ember, blurred by HALO['sigma'] at full size, stored at 1/shrink"""
    from PIL import Image, ImageDraw, ImageFilter
    ss = 4                                   # supersampled, so the polygon's edge is smooth before the blur
    im = Image.new('L', (W * ss, H * ss), 0)
    ImageDraw.Draw(im).polygon([((CX + x) * ss, (CY + y) * ss) for x, y in A_POLY], fill=255)
    k = HALO['shrink']
    a = im.resize((W, H), Image.BOX).filter(ImageFilter.GaussianBlur(HALO['sigma'])).resize((W // k, H // k), Image.BOX)
    out = Image.new('RGBA', a.size, tuple(int(EMBER[i:i + 2], 16) for i in (0, 2, 4)) + (0,))
    out.putalpha(a)
    out.save(path, optimize=True)


def build(preview=False):
    d = Doc(); L = []
    ab, sm = d.id('artboard'), d.id('sm')
    L.append('<Rive version="1" kind="fragment">')
    L.append('<Artboard defaultStateMachineId="%s" styleId="%s" width="%d" height="%d" name="logo" id="%s">' % (sm, d.id('abstyle'), W, H, ab))
    L.append('<LayoutComponentStyle name="Artboard Style" id="%s"/>' % d.id('abstyle'))
    L.append('<Event name="settled" id="%s"/>' % d.id('ev:settled'))
    P = '  '
    # draw order: the first declared paints on top ------------------------------------------------------------------
    # sparks, in artboard space around the mark
    node_open(d, L, P, 'sparks', CX, CY)
    sparks = []
    feet = [(-212, 222), (212, 222), (-120, 222), (120, 222), (-30, 222), (30, 222)]
    for i in range(SPARKS['n']):
        key = 'spark%d' % i
        tx, ty = feet[i % len(feet)]
        side = -1 if tx < 0 else 1
        # from the sides and from below, never across the mark's face
        ang = math.radians((200 - 40 * ((i * 5) % 6) / 5.0) if side < 0 else (-20 + 40 * ((i * 5) % 6) / 5.0))
        ang += math.radians(25 + 10 * (i % 3))  * (1 if side > 0 else -1)   # tilt them to come from a little below
        dist = 230 + 40 * ((i * 7) % 4)
        sx, sy = tx + math.cos(ang) * dist, ty + math.sin(ang) * dist
        rot = math.atan2(ty - sy, tx - sx)
        sparks.append((key, (sx, sy), (tx, ty), rot))
        node_open(d, L, P + '  ', key, sx, sy, rot=rot, opacity=0)
        ln = 44 + 10 * (i % 3)
        col = (HOT, GOLD, EMBER)[i % 3]
        # a tapered streak with a hot head at its leading end (+x is the way it flies)
        L.append('%s    <Shape name="streak"><Ellipse width="%d" height="4" name="e"/><Fill name="f"><LinearGradient startX="%s" startY="0" endX="%s" endY="0" name="g">'
                 '<GradientStop colorValue="00%s" position="0" name="a"/><GradientStop colorValue="FF%s" position="0.75" name="b"/><GradientStop colorValue="FFFFFFFF" position="1" name="c"/>'
                 '</LinearGradient></Fill></Shape>' % (P, ln, fmt(-ln / 2), fmt(ln / 2), col, col))
        L.append('%s    <Shape x="%s" y="0" name="head"><Ellipse width="7" height="7" name="e"/><Fill name="f"><SolidColor colorValue="FF%s" name="c"/></Fill></Shape>' % (P, fmt(ln / 2 - 3), HOT))
        L.append('%s  </Node>' % P)
    L.append('%s</Node>' % P)

    # the mark: everything below scales together about the mark's centre
    node_open(d, L, P, 'mark', CX, CY, sx=SETTLE['s0'], sy=SETTLE['s0'])
    Q = P + '  '
    # the strike flash at the apex
    node_open(d, L, Q, 'apexFlash', APEX[0], APEX[1], opacity=0)
    L.append('%s  <Shape name="core"><Ellipse width="56" height="56" name="e"/><Fill name="f"><RadialGradient startX="0" startY="0" endX="28" endY="0" name="g">'
             '<GradientStop colorValue="FFFFFFFF" position="0" name="a"/><GradientStop colorValue="99%s" position="0.35" name="b"/>'
             '<GradientStop colorValue="00%s" position="1" name="c"/></RadialGradient></Fill></Shape>' % (Q, HOT, GOLD))
    for nm, w, h in (('flareH', 190, 3), ('flareV', 3, 110)):
        L.append('%s  <Shape name="%s"><Ellipse width="%d" height="%d" name="e"/><Fill name="f"><RadialGradient startX="0" startY="0" endX="%d" endY="0" name="g">'
                 '<GradientStop colorValue="FFFFFFFF" position="0" name="a"/><GradientStop colorValue="00%s" position="1" name="b"/></RadialGradient></Fill></Shape>'
                 % (Q, nm, w, h, max(w, h) // 2, HOT))
    L.append('%s</Node>' % Q)
    # the shimmer, clipped to the A
    node_open(d, L, Q, 'shimmerClip', 0, 0)
    L.append('%s  <ClippingShape sourceId="%s" name="clip"/>' % (Q, d.id('aMask')))
    node_open(d, L, Q + '  ', 'shimmer', SHIMMER['x0'], 0, rot=SHIMMER['angle'], opacity=0)
    L.append('%s    <Shape name="band"><Rectangle width="100" height="760" name="r"/><Fill name="f"><LinearGradient startX="-50" startY="0" endX="50" endY="0" name="g">'
             '<GradientStop colorValue="00FFFFFF" position="0" name="a"/><GradientStop colorValue="FFFFFFFF" position="0.5" name="b"/>'
             '<GradientStop colorValue="00FFFFFF" position="1" name="c"/></LinearGradient></Fill></Shape>' % Q)
    L.append('%s  </Node>' % Q)
    L.append('%s</Node>' % Q)
    # the white-hot edge and the heat it leaves behind, clipped to the A; they ride the wipe's edge
    node_open(d, L, Q, 'heatClip', 0, 0)
    L.append('%s  <ClippingShape sourceId="%s" name="clip"/>' % (Q, d.id('aMask')))
    node_open(d, L, Q + '  ', 'edge', 0, WIPE['y0'], rot=WIPE['tilt'], opacity=0)
    R = Q + '    '
    L.append('%s<Shape name="edgeCore"><Rectangle width="900" height="4" name="r"/><Fill name="f"><SolidColor colorValue="FFFFFFFF" name="c"/></Fill></Shape>' % R)
    ext, stops = edge_glow_stops()
    L.append('%s<Shape name="edgeGlow"><Rectangle width="900" height="%d" name="r"/><Fill name="f"><LinearGradient startX="0" startY="%d" endX="0" endY="%d" name="g">'
             '%s</LinearGradient></Fill></Shape>' % (R, 2 * ext, -ext, ext, stops))
    L.append('%s</Node>' % (Q + '  '))
    node_open(d, L, Q + '  ', 'trail', 0, WIPE['y0'], rot=WIPE['tilt'], opacity=0)
    L.append('%s<Shape name="heat"><Rectangle width="900" height="300" originY="0" name="r"/><Fill name="f"><LinearGradient startX="0" startY="0" endX="0" endY="300" name="g">'
             '<GradientStop colorValue="E6%s" position="0" name="a"/><GradientStop colorValue="C0%s" position="0.18" name="b"/>'
             '<GradientStop colorValue="70%s" position="0.5" name="c"/><GradientStop colorValue="00%s" position="1" name="d"/>'
             '</LinearGradient></Fill></Shape>' % (R, HOT, EMBER, EMBER, EMBER))
    L.append('%s</Node>' % (Q + '  '))
    L.append('%s</Node>' % Q)
    # what the wipe reveals: the logo, and the ember halo behind it
    node_open(d, L, Q, 'forged', 0, 0)
    L.append('%s  <ClippingShape sourceId="%s" name="clip"/>' % (Q, d.id('wipeMask')))
    L.append('%s  <Image x="0" y="%d" assetId="%s" name="logo" id="%s"/>' % (Q, H // 2 - CY, d.id('asset:logo'), d.id('logoImg')))
    node_open(d, L, Q + '  ', 'glow', 0, 0, opacity=0)
    L.append('%s    <Image x="0" y="%d" scaleX="%d" scaleY="%d" assetId="%s" name="halo"/>' % (Q, H // 2 - CY, HALO['shrink'], HALO['shrink'], d.id('asset:glow')))
    L.append('%s</Node>' % (Q + '  '))
    L.append('%s</Node>' % Q)
    # the masks (no paint, never drawn): the wipe (everything below its edge) and the A
    node_open(d, L, Q, 'wipe', 0, WIPE['y0'], rot=WIPE['tilt'])
    L.append('%s  <Shape name="wipeMask" id="%s"><Rectangle width="1000" height="1000" originY="0" name="r"/></Shape>' % (Q, d.id('wipeMask')))
    L.append('%s</Node>' % Q)
    path_shape(L, Q, 'aMask', A_POLY, 'aMask', d)
    L.append('%s</Shape>' % Q)
    L.append('%s</Node>' % P)   # mark
    if preview:
        L.append('%s<Shape x="%d" y="%d" name="backdrop"><Rectangle width="%d" height="%d" name="r"/><Fill name="f"><SolidColor colorValue="%s" name="c"/></Fill></Shape>'
                 % (P, W // 2, H // 2, W, H, SPLASH_BG))

    # ------------------------------------------------------------------------------------------------ animations
    LY = 'Forge'
    hidden = (('mark', 'scaleX', SETTLE['s0']), ('mark', 'scaleY', SETTLE['s0']), ('wipe', 'y', WIPE['y0']),
              ('edge', 'y', WIPE['y0']), ('edge', 'opacity', 0), ('trail', 'y', WIPE['y0']), ('trail', 'opacity', 0),
              ('glow', 'opacity', 0), ('apexFlash', 'opacity', 0), ('shimmer', 'opacity', 0), ('shimmer', 'x', SHIMMER['x0']))
    idle = Anim(d, 'idle', 1, LY)
    for key, prop, v in hidden:
        idle.hold(key, prop, v)
    for key, *_ in sparks:
        idle.hold(key, 'opacity', 0)

    a = Anim(d, 'forge', FORGE_FRAMES, LY)
    # sparks gather at the feet
    for i, (key, (sx, sy), (tx, ty), rot) in enumerate(sparks):
        s0 = SPARKS['start'][0] + (SPARKS['start'][1] - SPARKS['start'][0]) * ((i * 5) % SPARKS['n']) / float(SPARKS['n'] - 1)
        s0 = int(round(s0))
        s1 = SPARKS['arrive'][0] + (SPARKS['arrive'][1] - SPARKS['arrive'][0]) * ((i * 7) % SPARKS['n']) / float(SPARKS['n'] - 1)
        s1 = max(s0 + 9, int(round(s1)))
        a.k(key, 'opacity', [(0, 0, 'hold'), (s0, 0, 'out'), (s0 + 3, 1, 'hold'), (s1 - 2, 1, 'lin'), (s1, 0, 'hold')])
        a.k(key, 'x', [(0, sx, 'hold'), (s0, sx, 'in'), (s1, tx, 'hold')])
        a.k(key, 'y', [(0, sy, 'hold'), (s0, sy, 'in'), (s1, ty, 'hold')])
        a.k(key, 'scaleX', [(0, 0.7, 'hold'), (s0, 0.7, 'in'), (s1, 1.6, 'hold')])
    # the strike: the wipe rises, its white-hot edge with it, the heat trailing
    f0, f1 = WIPE['f0'], WIPE['f1']
    ys = [(0, WIPE['y0'], 'hold'), (f0, WIPE['y0'], 'strike'), (f1, WIPE['y1'], 'hold')]
    for key in ('wipe', 'edge', 'trail'):
        a.k(key, 'y', ys)
    a.k('edge', 'opacity', [(0, 0, 'hold'), (f0 - 2, 0, 'out'), (f0 + 2, 1, 'hold'), (f1 - 4, 1, 'lin'), (f1, 0, 'hold')])
    a.k('trail', 'opacity', [(0, 0, 'hold'), (f0, 0, 'out'), (f0 + 4, 1, 'hold'), (TRAIL_FADE[0], 1, 'io'), (TRAIL_FADE[1], 0, 'hold')])
    a.k('glow', 'opacity', [(0, 0, 'hold'), (f0, 0, 'out'), (GLOW['at'], GLOW['peak'], 'io'), (GLOW['out'], 0, 'hold')])
    a.k('apexFlash', 'opacity', [(0, 0, 'hold'), (APEX_FLASH['f'] - 3, 0, 'out'), (APEX_FLASH['f'], APEX_FLASH['peak'], 'out'), (APEX_FLASH['out'], 0, 'hold')])
    a.k('mark', 'scaleX', [(0, SETTLE['s0'], 'hold'), (SETTLE['f0'], SETTLE['s0'], 'out'), (SETTLE['f1'], 1, 'hold')])
    a.k('mark', 'scaleY', [(0, SETTLE['s0'], 'hold'), (SETTLE['f0'], SETTLE['s0'], 'out'), (SETTLE['f1'], 1, 'hold')])
    s0, s1 = SHIMMER['f0'], SHIMMER['f1']
    a.k('shimmer', 'x', [(0, SHIMMER['x0'], 'hold'), (s0, SHIMMER['x0'], 'io'), (s1, SHIMMER['x1'], 'hold')])
    a.k('shimmer', 'opacity', [(0, 0, 'hold'), (s0, SHIMMER['peak'], 'hold'), (s1, 0, 'hold')])

    rest = Anim(d, 'rest', 1, LY)
    for key, prop, v in (('mark', 'scaleX', 1), ('mark', 'scaleY', 1), ('wipe', 'y', WIPE['y1']), ('edge', 'y', WIPE['y1']),
                         ('edge', 'opacity', 0), ('trail', 'y', WIPE['y1']), ('trail', 'opacity', 0), ('glow', 'opacity', 0),
                         ('apexFlash', 'opacity', 0), ('shimmer', 'opacity', 0), ('shimmer', 'x', SHIMMER['x1'])):
        rest.hold(key, prop, v)
    for key, *_ in sparks:
        rest.hold(key, 'opacity', 0)

    L.append('<StateMachine name="Forge" id="%s">' % sm)
    L.append('  <StateMachineTrigger name="play" id="%s"/>' % d.id('in:play'))
    L.append('  <StateMachineLayer name="Forge" id="%s">' % d.id('layer'))
    L.append('    <AnyState x="0" y="-200" id="%s"/><ExitState x="900" y="-200" id="%s"/>' % (d.id('st:any'), d.id('st:exit')))
    L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (d.id('st:entry'), d.id('st:forge' if preview else 'st:idle')))
    L.append('    <AnimationState x="250" y="0" animationId="%s" id="%s">' % (d.id('anim:idle'), d.id('st:idle')))
    L.append('      <StateTransition stateToId="%s"><TransitionTriggerCondition inputId="%s"/></StateTransition>' % (d.id('st:forge'), d.id('in:play')))
    L.append('    </AnimationState>')
    L.append('    <AnimationState x="500" y="0" animationId="%s" id="%s">' % (d.id('anim:forge'), d.id('st:forge')))
    L.append('      <StateTransition stateToId="%s" enableExitTime="true" exitTimeIsPercetange="true" exitTime="100"/>' % d.id('st:rest'))
    L.append('    </AnimationState>')
    L.append('    <AnimationState x="750" y="0" animationId="%s" id="%s">' % (d.id('anim:rest'), d.id('st:rest')))
    L.append('      <StateMachineFireEvent eventId="%s" occursValue="0"/>' % d.id('ev:settled'))
    L.append('    </AnimationState>')
    L.append('  </StateMachineLayer>')
    L.append('</StateMachine>')
    write_anims(d, L)
    L.append('</Artboard>')
    L.append('<ImageAsset file="logo.png" name="logo" id="%s"/>' % d.id('asset:logo'))
    L.append('<ImageAsset file="glow.png" name="glow" id="%s"/>' % d.id('asset:glow'))
    L.append('</Rive>')
    return '\n'.join(L) + '\n'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--preview', action='store_true', help='a copy that starts forging on load, over the splash backdrop')
    ap.add_argument('--out', help='the project folder to write (default assets/rive-src/logo/rig)')
    a = ap.parse_args()
    out = a.out or os.path.join(ROOT, 'assets', 'rive-src', 'logo', 'rig')
    os.makedirs(out, exist_ok=True)
    shutil.copyfile(LOGO_PNG, os.path.join(out, 'logo.png'))
    write_glow(os.path.join(out, 'glow.png'))
    open(os.path.join(out, 'scene.rml'), 'w', encoding='utf-8', newline='\n').write(build(a.preview))
    open(os.path.join(out, 'rive.yaml'), 'w', encoding='utf-8', newline='\n').write('name: logo\noutput:\n  dir: build\n')
    if not a.preview:
        open(os.path.join(out, '.gitignore'), 'w', newline='\n').write('build/\n')
    print('wrote', os.path.join(out, 'scene.rml'))


if __name__ == '__main__':
    main()
