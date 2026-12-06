"""Writes the hunter's "living portrait" rig as RML for the Rive CLI: one rig for every hunter picture.

    py -3.12 tools/rive/build_hunter_idle.py                       -> assets/rive-src/hunter_idle/rig/
    py -3.12 tools/rive/build_hunter_idle.py --preview play --picture avatar-mage.png --out <dir>
        a copy that starts in `play` with that picture as its hunter.png (the CLI cannot fire triggers)
    py -3.12 tools/rive/build_hunter_idle.py --sheet <out.png> [--pictures a.png,b.png,c.png] [--gif <out.gif>]
        renders the play headless with `rive --commands` (no publish) and writes a contact sheet

Then, in the rig folder:  rive . --verify   /   rive . --screenshot=x.png   /   (the lead publishes)

hunter_idle  (artboard 400 x 600, state machine "Idle")
  image   hunter   a REFERENCED 400 x 600 image. The app draws the player's current picture into a 400 x 600 canvas,
                   contain fit, bottom-centred, transparent around it, and hands those bytes over by the name `hunter`.
                   It fills the artboard 1:1 (image centre at 200, 300; no scale).
  trigger play     two slow breaths with a small weight shift, 5.2 s (312 frames at 60 fps); every bone ends on its
                   setup value, so the last frame is the undeformed picture
  event   settled  fired when the play has ended and the rig rests on the undeformed picture (the app swaps back
                   to its <img> and stops the rig)
  Entry = `idle`: the undeformed picture, still (one frame, nothing moves). `play` again from rest replays it.

The picture is one mesh (a grid, denser around the chest and neck) skinned to 5 bones:
  legs  (root at the feet 200,590 -> hips 200,380)   never animated: the feet and lower legs stay pinned
  spine (hips -> chest 200,220)                      the breath's stretch and the weight shift's sway
  chest (chest -> neck 200,110)                      the shoulders: they lift a little after the chest
  head  (neck -> 200,10)                             a small tilt; its scale undoes the stretch it inherits, so
                                                     the face is carried up, never stretched
  top   (neck -> 200,10, beside the head)            carried up like the head, never tilted or stretched
Weights by height: legs below y 480, blending to the spine by y 340; spine to chest around y 220; chest to above the
neck around y 115, where the middle (|x - 200| < 60) is the head and the sides (> 110) are `top`. Far out to the sides
(|x - 200| 110 -> 155) everything fades back to the pinned legs, so a staff, a bow or a wing tip held beside the
body is not stretched by the breath. A 24 px strip around the top and sides repeats the edge pixels, so a picture
that touches its edge never shows a gap when the body moves. Pure maths check: feet rows move 0.00 px; the most any
point moves is ~6 px (the top of the head, deepest breath) on the 400 x 600 artboard, ~2.5 px at 160 px wide.
"""
import argparse, base64, math, os, shutil, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
NAME = 'hunter_idle'
W, H = 400, 600
FPS = 60
BREATH = 2.6                       # seconds per breath
FRAMES = int(round(2 * BREATH * FPS))   # 312

# ------------------------------------------------------------------------------------------------------------------
# bones: name -> (parent, start, end). The chain runs up the picture's centre line.
# ------------------------------------------------------------------------------------------------------------------
BONES = [('legs', None, (200, 590), (200, 380)),
         ('spine', 'legs', (200, 380), (200, 220)),
         ('chest', 'spine', (200, 220), (200, 110)),
         ('head', 'chest', (200, 110), (200, 10)),
         ('top', 'chest', (200, 110), (200, 10))]      # beside the head: carried up with the neck, never tilted

# the mesh grid (artboard px). Outside 0..W / 0..H is the edge strip (its texture coordinates clamp to the edge).
MARGIN = 24
XS = [-MARGIN, 0, 45, 68, 90, 115, 140, 170, 200, 230, 260, 285, 310, 332, 355, 400, W + MARGIN]
YS = [-MARGIN, 0, 35, 65, 88, 104, 118, 132, 150, 172, 196, 220, 246, 274, 306, 340, 380, 420, 460, 490, 540, 600]

# ------------------------------------------------------------------------------------------------------------------
# the motion: keys at the turns, an in-out ease between (frames at 60 fps). Scale is along the bone (the vertical
# stretch); scaleY is across it. Angles in degrees; + leans the top to the right.
# ------------------------------------------------------------------------------------------------------------------
M = dict(
    in1=66, out1=156, in2=222,   # breath 1 peaks at f66 and is out by f156; breath 2 peaks at f222, out by FRAMES
    spine_lift=0.015,     # the chest rises: the upper body stretches 1.5% from the hips (2.4 px at the chest line)
    chest_lift=0.011,     # the shoulders lift a touch more, later (1.2 px more at the neck)
    chest_widen=0.004,    # the ribcage widens (under a pixel at the shoulders)
    second=0.85,          # the second breath's depth, as a share of the first
    chest_delay=10,       # frames: the shoulders follow the chest
    head_delay=18,        # frames: the head's own move follows the shoulders
    sway_deg=0.6,         # the second breath: the upper body leans this far over the hips (the weight shift)
    sway_back=-0.15,      # ...and drifts a little past centre on the way back (share of sway_deg)
    chest_counter=-0.25,  # the shoulders counter the lean a little (share of sway_deg)
    tilt_deg=1.45,        # the head tilts against the lean on the second breath (local; its world tilt peaks ~1 deg)
    first_tilt_deg=0.35,  # a whisper of a tilt on the first breath
)
EASE_IO = (0.42, 0, 0.58, 1)


def tracks():
    """(bone, property) -> [(frame, value)], every track starting and ending on the setup value"""
    m = M; F = FRAMES; r = math.radians
    i1, o1, i2 = m['in1'], m['out1'], m['in2']
    dc, dh = m['chest_delay'], m['head_delay']
    T = {}
    s1, s2 = m['spine_lift'], m['spine_lift'] * m['second']
    c1, c2 = m['chest_lift'], m['chest_lift'] * m['second']
    w1, w2 = m['chest_widen'], m['chest_widen'] * m['second']
    T[('spine', 'scaleX')] = [(0, 1), (i1, 1 + s1), (o1, 1), (i2, 1 + s2), (F, 1)]
    T[('chest', 'scaleX')] = [(0, 1), (dc, 1), (i1 + dc, 1 + c1), (o1 + dc, 1), (i2 + dc, 1 + c2), (F, 1)]
    T[('chest', 'scaleY')] = [(0, 1), (dc, 1), (i1 + dc, 1 + w1), (o1 + dc, 1), (i2 + dc, 1 + w2), (F, 1)]
    sw = m['sway_deg']
    T[('spine', 'rotation')] = [(0, 0), (o1 - 6, 0), (i2 + 4, r(sw)), (F - 22, r(sw * m['sway_back'])), (F, 0)]
    T[('chest', 'rotation')] = [(0, 0), (o1 + 4, 0), (i2 + 14, r(sw * m['chest_counter'])), (F - 16, r(sw * m['chest_counter'] * m['sway_back'])), (F, 0)]
    T[('head', 'rotation')] = [(0, 0), (dh, 0), (i1 + dh + 6, r(m['first_tilt_deg'])), (o1 + dh, 0),
                               (i2 + dh, -r(m['tilt_deg'])), (F - 14, r(m['tilt_deg'] * 0.1)), (F, 0)]
    # the head undoes the stretch it inherits (keyed where the stretches turn), so the face is carried, never stretched
    ts = sorted(set(f for f, _ in T[('spine', 'scaleX')] + T[('chest', 'scaleX')]))
    T[('head', 'scaleX')] = [(f, 1.0 / (value_at(T[('spine', 'scaleX')], f) * value_at(T[('chest', 'scaleX')], f))) for f in ts]
    T[('head', 'scaleY')] = [(f, 1.0 / v) for f, v in T[('chest', 'scaleY')]]
    T[('top', 'scaleX')] = list(T[('head', 'scaleX')])
    T[('top', 'scaleY')] = list(T[('head', 'scaleY')])
    for k, keys in T.items():
        assert keys[0] == (0, keys[0][1]) and keys[-1][0] == F, k
    return T


def bezier_y(x1, y1, x2, y2, u):
    lo, hi = 0.0, 1.0
    for _ in range(60):
        t = (lo + hi) / 2
        x = 3 * (1 - t) ** 2 * t * x1 + 3 * (1 - t) * t * t * x2 + t ** 3
        if x < u: lo = t
        else: hi = t
    t = (lo + hi) / 2
    return 3 * (1 - t) ** 2 * t * y1 + 3 * (1 - t) * t * t * y2 + t ** 3


def value_at(keys, f):
    if f <= keys[0][0]: return keys[0][1]
    for (f0, v0), (f1, v1) in zip(keys, keys[1:]):
        if f0 <= f <= f1:
            return v0 + (v1 - v0) * bezier_y(*EASE_IO, (f - f0) / float(f1 - f0))
    return keys[-1][1]


REST = {'rotation': 0.0, 'scaleX': 1.0, 'scaleY': 1.0}
ANIMATED = ('spine', 'chest', 'head', 'top')


def pose(fr, T=None):
    """bone -> (rotation rad, scaleX, scaleY), local, at frame fr (what the runtime will play)"""
    T = T or tracks()
    out = {}
    for b in ANIMATED:
        out[b] = tuple(value_at(T[(b, p)], fr) if (b, p) in T else REST[p] for p in ('rotation', 'scaleX', 'scaleY'))
    return out


# ------------------------------------------------------------------------------------------------------------------
# geometry helpers (as in build_rig.py)
# ------------------------------------------------------------------------------------------------------------------
def mat(a=1, b=0, c=0, d=1, tx=0, ty=0):
    return np.array([[a, c, tx], [b, d, ty], [0, 0, 1]], float)


def rt(x, y, ang):
    c, s = math.cos(ang), math.sin(ang)
    return mat(c, s, -s, c, x, y)


def fmt(v):
    if abs(v) < 1e-9: v = 0.0
    s = ('%.6f' % v).rstrip('0').rstrip('.')
    return s if s not in ('-0', '') else '0'


def ang_of(p, q):
    return math.atan2(q[1] - p[1], q[0] - p[0])


def smoothstep(e0, e1, x):
    t = min(1.0, max(0.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def weights(x, y):
    """bone -> weight for a vertex at (x, y)"""
    dx = abs(x - 200)
    # 0 at the knees and below, 1 above the hips; far out to the sides (a staff, a bow, a wing tip) stays pinned too,
    # so a long straight thing held beside the body is not stretched by the breath
    up_legs = smoothstep(480, 340, y) * smoothstep(155, 110, dx)
    up_spine = smoothstep(272, 172, y)         # spine -> chest
    up_neck = smoothstep(140, 92, y)           # chest -> above the neck
    face = smoothstep(110, 60, dx)             # above the neck: the head in the middle, the rest only carried up
    w = {'legs': 1 - up_legs,
         'spine': up_legs * (1 - up_spine),
         'chest': up_legs * up_spine * (1 - up_neck),
         'head': up_legs * up_spine * up_neck * face,
         'top': up_legs * up_spine * up_neck * (1 - face)}
    return {k: v for k, v in w.items() if v > 0.004}


def world_rest():
    Wd = {}
    for name, par, s, e in BONES:
        Wd[name] = rt(s[0], s[1], ang_of(s, e))
    return Wd


def world_posed(P):
    """world transforms with the pose applied (as the runtime composes them: parent * T(parent length) * R * S)"""
    out = {}
    for name, par, s, e in BONES:
        r, sx, sy = P.get(name, (0.0, 1.0, 1.0))
        RS = rt(0, 0, r) @ mat(sx, 0, 0, sy)
        if par is None:
            out[name] = rt(s[0], s[1], ang_of(s, e)) @ RS
        else:
            ps, pe = [b for b in BONES if b[0] == par][0][2:4]
            plen = math.hypot(pe[0] - ps[0], pe[1] - ps[1])
            out[name] = out[par] @ mat(1, 0, 0, 1, plen, 0) @ RS
    return out


def grid():
    verts = []
    idx = {}
    for i, y in enumerate(YS):
        for j, x in enumerate(XS):
            idx[(i, j)] = len(verts); verts.append((float(x), float(y)))
    R, K = len(YS), len(XS)
    tris = []
    for i in range(R - 1):
        for j in range(K - 1):
            a, b, c, d = idx[(i, j)], idx[(i, j + 1)], idx[(i + 1, j + 1)], idx[(i + 1, j)]
            if (i + j) % 2 == 0: tris += [(a, b, c), (a, c, d)]
            else: tris += [(a, b, d), (b, c, d)]
    ring = [idx[(i, 0)] for i in range(R)] + [idx[(R - 1, j)] for j in range(1, K)] + \
           [idx[(i, K - 1)] for i in range(R - 2, -1, -1)] + [idx[(0, j)] for j in range(K - 2, 0, -1)]
    inner = [v for v in range(len(verts)) if v not in set(ring)]
    order = ring + inner
    remap = {v: n for n, v in enumerate(order)}
    return [verts[v] for v in order], [tuple(remap[v] for v in t) for t in tris], len(ring)


# ------------------------------------------------------------------------------------------------------------------
# the document
# ------------------------------------------------------------------------------------------------------------------
class Ids:
    def __init__(self): self.n = 10; self.m = {}
    def __call__(self, k):
        if k not in self.m: self.n += 1; self.m[k] = '0:%d' % self.n
        return self.m[k]


def build(preview=None, bg=None):
    I = Ids(); L = []
    order = [b[0] for b in BONES]
    Wr = world_rest()
    L.append('<Rive version="1" kind="fragment">')
    L.append('<Artboard defaultStateMachineId="%s" styleId="%s" width="%d" height="%d" name="%s" id="%s">'
             % (I('sm'), I('abstyle'), W, H, NAME, I('artboard')))
    L.append('<LayoutComponentStyle name="Artboard Style" id="%s"/>' % I('abstyle'))
    L.append('<Event name="settled" id="%s"/>' % I('ev:settled'))
    # the picture, one skinned mesh
    cx, cy = W / 2.0, H / 2.0
    verts, tris, ncontour = grid()
    L.append('<Image x="%s" y="%s" assetId="%s" name="hunter" id="%s">' % (fmt(cx), fmt(cy), I('asset:hunter'), I('img')))
    tb = bytearray()
    for t in tris:
        for v in t:
            x = v
            while True:
                b = x & 0x7F; x >>= 7
                if x: tb.append(b | 0x80)
                else: tb.append(b); break
    L.append('  <Mesh triangleIndexBytes="%s" name="Mesh">' % base64.b64encode(bytes(tb)).decode())
    for i, (x, y) in enumerate(verts):
        w = weights(x, y)
        items = sorted(w.items(), key=lambda kv: -kv[1])[:4]
        tot = sum(v for _, v in items)
        q = [int(round(v / tot * 255)) for _, v in items]
        q[0] += 255 - sum(q)
        bi = 0; bv = 0
        for slot, ((b, _), qq) in enumerate(zip(items, q)):
            bi |= (order.index(b) + 1) << (8 * slot)
            bv |= qq << (8 * slot)
        tag = 'ContourMeshVertex' if i < ncontour else 'MeshVertex'
        u = min(1.0, max(0.0, x / W)); vv = min(1.0, max(0.0, y / H))
        L.append('    <%s x="%s" y="%s" u="%s" v="%s"><Weight values="%d" indices="%d"/></%s>'
                 % (tag, fmt(x - cx), fmt(y - cy), fmt(u), fmt(vv), bv, bi, tag))
    L.append('    <Skin xx="1" xy="0" yx="0" yy="1" tx="%s" ty="%s" name="Skin">' % (fmt(cx), fmt(cy)))
    for b in order:
        Mw = Wr[b]
        L.append('      <Tendon boneId="%s" xx="%s" xy="%s" yx="%s" yy="%s" tx="%s" ty="%s" name="%s"/>'
                 % (I('bone:' + b), fmt(Mw[0, 0]), fmt(Mw[1, 0]), fmt(Mw[0, 1]), fmt(Mw[1, 1]), fmt(Mw[0, 2]), fmt(Mw[1, 2]), b))
    L.append('    </Skin>')
    L.append('  </Mesh>')
    L.append('</Image>')
    if bg:   # captures only: the CLI's screenshots are opaque, so the preview copy paints the sheet's colour under the picture
        L.append('<Shape x="%s" y="%s" name="previewBg"><Rectangle width="%d" height="%d" name="r"/><Fill name="f"><SolidColor colorValue="FF%s" name="c"/></Fill></Shape>'
                 % (fmt(cx), fmt(cy), W, H, bg))
    # the bones (after the image: nothing to draw). Every Bone starts at its parent's end, in line with it.
    def emit_bone(name, depth):
        _, par, s, e = [bb for bb in BONES if bb[0] == name][0]
        if par is not None:
            ps, pe = [bb for bb in BONES if bb[0] == par][0][2:4]
            assert pe == s and abs(ang_of(ps, pe) - ang_of(s, e)) < 1e-9, name
        pad = '  ' * depth
        length = math.hypot(e[0] - s[0], e[1] - s[1])
        tag = 'RootBone' if par is None else 'Bone'
        if par is None:
            L.append('%s<RootBone x="%s" y="%s" rotation="%s" length="%s" name="%s" id="%s">'
                     % (pad, fmt(s[0]), fmt(s[1]), fmt(ang_of(s, e)), fmt(length), name, I('bone:' + name)))
        else:
            L.append('%s<Bone rotation="0" length="%s" name="%s" id="%s">' % (pad, fmt(length), name, I('bone:' + name)))
        for kid in [bb[0] for bb in BONES if bb[1] == name]:
            emit_bone(kid, depth + 1)
        L.append('%s</%s>' % (pad, tag))
    emit_bone(BONES[0][0], 0)

    # the state machine: idle (rest, still) -play-> play -end-> rest (fires settled) -play-> play
    L.append('<StateMachine name="Idle" id="%s">' % I('sm'))
    L.append('  <StateMachineTrigger name="play" id="%s"/>' % I('in:play'))
    L.append('  <StateMachineLayer name="Portrait" id="%s">' % I('layer'))
    L.append('    <AnyState x="0" y="-200" id="%s"/><ExitState x="900" y="-200" id="%s"/>' % (I('st:any'), I('st:exit')))
    L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>'
             % (I('st:entry'), I('st:' + (preview or 'idle'))))
    trig = '<StateTransition stateToId="%s"><TransitionTriggerCondition inputId="%s"/></StateTransition>' % (I('st:play'), I('in:play'))
    L.append('    <AnimationState x="250" y="0" animationId="%s" id="%s">%s</AnimationState>' % (I('anim:idle'), I('st:idle'), trig))
    L.append('    <AnimationState x="500" y="0" animationId="%s" id="%s">' % (I('anim:play'), I('st:play')))
    L.append('      <StateTransition stateToId="%s" enableExitTime="true" exitTimeIsPercetange="true" exitTime="100"/>' % I('st:rest'))
    L.append('    </AnimationState>')
    L.append('    <AnimationState x="750" y="0" animationId="%s" id="%s">' % (I('anim:rest'), I('st:rest')))
    L.append('      <StateMachineFireEvent eventId="%s" occursValue="0"/>' % I('ev:settled'))
    L.append('      ' + trig)
    L.append('    </AnimationState>')
    L.append('  </StateMachineLayer>')
    L.append('</StateMachine>')

    # the animations: every one keys the same properties (idle and rest hold the setup values)
    T = tracks()

    def anim(name, frames, keyed):
        L.append('<LinearAnimation loopValue="oneShot" fps="%d" duration="%d" name="%s" id="%s">' % (FPS, frames, name, I('anim:' + name)))
        for b in ANIMATED:
            ps = [p for p in ('rotation', 'scaleX', 'scaleY') if (b, p) in T]
            L.append('  <KeyedObject objectId="%s">' % I('bone:' + b))
            for p in ps:
                L.append('    <KeyedProperty property="%s">' % p)
                keys = keyed(b, p)
                for n, (fr, v) in enumerate(keys):
                    if n < len(keys) - 1:
                        L.append('      <KeyFrameDouble frame="%d" value="%s" interpolationType="cubic"><CubicEaseInterpolator x1="%s" y1="%s" x2="%s" y2="%s"/></KeyFrameDouble>'
                                 % ((fr, fmt(v)) + EASE_IO))
                    else:
                        L.append('      <KeyFrameDouble frame="%d" value="%s" interpolationType="hold"/>' % (fr, fmt(v)))
                L.append('    </KeyedProperty>')
            L.append('  </KeyedObject>')
        L.append('</LinearAnimation>')

    anim('idle', 1, lambda b, p: [(0, REST[p])])
    anim('play', FRAMES, lambda b, p: T[(b, p)])
    anim('rest', 1, lambda b, p: [(0, REST[p])])
    L.append('</Artboard>')
    L.append('<ImageAsset file="hunter.png" exportTypeValue="referenced" assetId="701" width="%d" height="%d" name="hunter" id="%s"/>'
             % (W, H, I('asset:hunter')))
    L.append('</Rive>')
    return '\n'.join(L) + '\n', verts, tris


# ------------------------------------------------------------------------------------------------------------------
# the picture as the app hands it over, and the checks
# ------------------------------------------------------------------------------------------------------------------
def fit_picture(path):
    """contain fit into 400 x 600, bottom-centred, transparent around (what the app does before handing it over)"""
    im = Image.open(path).convert('RGBA')
    s = min(W / im.width, H / im.height)
    w, h = max(1, round(im.width * s)), max(1, round(im.height * s))
    if (w, h) != im.size: im = im.resize((w, h), Image.LANCZOS)
    out = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    out.alpha_composite(im, ((W - w) // 2, H - h))
    return out


def mesh_check(picture, verts, tris, path):
    bg = Image.new('RGBA', (W + 2 * MARGIN, H + MARGIN), (40, 110, 40, 255))
    bg.alpha_composite(picture, (MARGIN, MARGIN))
    d = ImageDraw.Draw(bg)
    col = {'legs': (255, 255, 255), 'spine': (255, 210, 0), 'chest': (255, 90, 0), 'head': (255, 0, 160), 'top': (0, 200, 255)}
    for t in tris:
        p = [(verts[v][0] + MARGIN, verts[v][1] + MARGIN) for v in t]
        d.line(p + [p[0]], fill=(255, 255, 0, 160), width=1)
    for (x, y) in verts:
        w = weights(x, y)
        b = max(w, key=w.get)
        d.ellipse([x + MARGIN - 3, y + MARGIN - 3, x + MARGIN + 3, y + MARGIN + 3], fill=col[b] + (255,))
    for name, par, s, e in BONES:
        d.line([(s[0] + MARGIN, s[1] + MARGIN), (e[0] + MARGIN, e[1] + MARGIN)], fill=(255, 40, 40, 255), width=3)
    bg.convert('RGB').save(path)


def find_rive():
    for c in (shutil.which('rive'), os.path.expanduser('~/.rive/bin/rive.exe'), os.path.expanduser('~/.rive/bin/rive')):
        if c and os.path.exists(c): return c
    sys.exit('rive CLI not found')


def write_project(out, preview=None, picture=None, bg=None):
    os.makedirs(out, exist_ok=True)
    doc, verts, tris = build(preview, bg)
    open(os.path.join(out, 'scene.rml'), 'w', encoding='utf-8', newline='\n').write(doc)
    open(os.path.join(out, 'rive.yaml'), 'w', encoding='utf-8', newline='\n').write('name: %s\noutput:\n  dir: build\n' % NAME)
    pic = fit_picture(picture or os.path.join(ROOT, 'avatar-base.png'))
    pic.save(os.path.join(out, 'hunter.png'))   # the referenced image's stand-in (the app supplies the real one)
    return pic, verts, tris


def capture(pictures, work, every=3):
    """renders the play for each picture: {picture: {frame: RGBA image}}, plus the original fitted picture"""
    rive = find_rive()
    res = {}
    for pth in pictures:
        nm = os.path.splitext(os.path.basename(pth))[0]
        d = os.path.join(work, nm)
        if os.path.isdir(d): shutil.rmtree(d)
        pic, _, _ = write_project(d, preview='play', picture=pth, bg=SHEET_BG)
        cmds = ['viewport %dx%d' % (W, H), 'screenshot f0000.png']
        fr = 0
        while fr < FRAMES + 24:
            cmds.append('advance %d' % every); fr += every
            cmds.append('screenshot f%04d.png' % fr)
        cmds.append('quit')
        cf = os.path.join(d, 'cmds.txt')
        open(cf, 'w', newline='\n').write('\n'.join(cmds) + '\n')
        p = subprocess.run([rive, '.', '--commands=cmds.txt'], cwd=d, capture_output=True, text=True, timeout=600)
        errs = [l for l in p.stdout.splitlines() if l.startswith('err')]
        if p.returncode or errs:
            print(p.stdout[-2000:], p.stderr[-2000:]); sys.exit('capture failed for %s' % nm)
        shots = {}
        for f in os.listdir(d):
            if f.startswith('f') and f.endswith('.png'):
                shots[int(f[1:5])] = Image.open(os.path.join(d, f)).convert('RGBA')
        res[pth] = (pic, shots)
    return res


SHEET_BG = '13132A'


def on_bg(im, rgb=(19, 19, 42)):
    bg = Image.new('RGBA', im.size, rgb + (255,)); bg.alpha_composite(im); return bg.convert('RGB')


def peak_frames():
    """the frame of the deepest point of each breath (the highest neck)"""
    best = [(0, -1), (0, -1)]; T = tracks()
    for fr in range(FRAMES + 1):
        Wp = world_posed(pose(fr, T))
        lift = 110 - Wp['head'][1, 2]
        k = 0 if fr < BREATH * FPS else 1
        if lift > best[k][1]: best[k] = (fr, lift)
    return best


def contact_sheet(res, out, gif=None):
    (p1, l1), (p2, l2) = peak_frames()
    cols = [(0, 'entry (rest)'), (p1 // 2, 'inhale'), (p1, 'deepest 1 (+%.1f px)' % l1), (156, 'between'),
            (p2, 'deepest 2 + sway'), (FRAMES, 'last frame %d' % FRAMES)]
    cols = [((f // 3) * 3 if f not in (0, FRAMES) else f, t) for f, t in cols]
    S = 0.5      # thumbnails at half size
    tw, th = int(W * S), int(H * S)
    head = 26
    ncol = len(cols) + 2
    sheet = Image.new('RGB', (ncol * (tw + 8) + 8, len(res) * (th + head + 8) + 30), (19, 19, 42))
    d = ImageDraw.Draw(sheet)
    try: font = ImageFont.truetype('arial.ttf', 12)
    except Exception: font = ImageFont.load_default()
    d.text((8, 8), 'hunter_idle: play (5.2 s @ 60 fps), %d x %d artboard shown at 50%%; diff x16 vs the original picture' % (W, H), fill=(220, 220, 235), font=font)
    stats = []
    for r, (pth, (pic, shots)) in enumerate(res.items()):
        y0 = 30 + r * (th + head + 8)
        nm = os.path.basename(pth)
        orig = np.asarray(on_bg(pic), dtype=np.int16)
        for c, (fr, lab) in enumerate(cols):
            im = shots[fr]
            x0 = 8 + c * (tw + 8)
            sheet.paste(on_bg(im).resize((tw, th), Image.LANCZOS), (x0, y0 + head))
            d.text((x0, y0 + 2), '%s  f%d' % (lab, fr), fill=(220, 220, 235), font=font)
        last = np.asarray(on_bg(shots[FRAMES]), dtype=np.int16)
        diff = np.abs(last - orig).max(axis=2)
        stats.append((nm, int(diff.max()), float(diff.mean()), int((diff > 8).sum())))
        dimg = Image.fromarray(np.clip(diff * 16, 0, 255).astype(np.uint8)).convert('RGB')
        x0 = 8 + len(cols) * (tw + 8)
        sheet.paste(dimg.resize((tw, th), Image.BOX), (x0, y0 + head))
        d.text((x0, y0 + 2), 'last vs original: max %d, mean %.3f' % (stats[-1][1], stats[-1][2]), fill=(255, 220, 120), font=font)
        # the motion amplitude: deepest breath 2 vs rest
        mv = np.abs(np.asarray(on_bg(shots[cols[4][0]]), dtype=np.int16) - orig).max(axis=2)
        mimg = Image.fromarray(np.clip(mv * 4, 0, 255).astype(np.uint8)).convert('RGB')
        x0 = 8 + (len(cols) + 1) * (tw + 8)
        sheet.paste(mimg.resize((tw, th), Image.BOX), (x0, y0 + head))
        d.text((x0, y0 + 2), 'motion f%d vs rest (x4)' % cols[4][0], fill=(160, 200, 255), font=font)
        d.text((8 + len(cols) * (tw + 8), y0 + head + th - 14), nm, fill=(150, 150, 170), font=font)
    sheet.save(out)
    for s in stats: print('%s: last frame vs original: max %d, mean %.4f, %d px > 8' % s)
    if gif:
        frames = []
        pics = list(res.items())
        for fr in sorted(pics[0][1][1]):
            if fr > FRAMES: break
            row = Image.new('RGB', (len(pics) * (tw + 4), th), (19, 19, 42))
            for i, (pth, (pic, shots)) in enumerate(pics):
                row.paste(on_bg(shots[fr]).resize((tw, th), Image.LANCZOS), (i * (tw + 4), 0))
            frames.append(row)
        frames[0].save(gif, save_all=True, append_images=frames[1:], duration=50, loop=0)
        # an upper-body crop at 2x of the first picture, where the motion reads best
        pth, (pic, shots) = pics[0]
        crop = []
        for fr in sorted(shots):
            if fr > FRAMES: break
            crop.append(on_bg(shots[fr]).crop((80, 0, 320, 300)).resize((480, 600), Image.LANCZOS))
        crop[0].save(os.path.splitext(gif)[0] + '_zoom.gif', save_all=True, append_images=crop[1:], duration=50, loop=0)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--preview', help='a state to enter on load (a copy for CLI captures), e.g. play')
    ap.add_argument('--picture', help='the stand-in hunter.png (default avatar-base.png), contain-fitted to 400 x 600')
    ap.add_argument('--out', help='the project folder to write (default assets/rive-src/hunter_idle/rig)')
    ap.add_argument('--sheet', help='render the play for some pictures and write a contact sheet here')
    ap.add_argument('--pictures', default='avatar-base.png,avatar-mage.png,avatar-skin-ascendant.png,avatar-warrior.png')
    ap.add_argument('--gif', help='with --sheet: also an animated strip')
    ap.add_argument('--work', help='with --sheet: the scratch folder for the captures')
    a = ap.parse_args()
    if a.sheet:
        pics = [p if os.path.isabs(p) else os.path.join(ROOT, p) for p in a.pictures.split(',')]
        work = a.work or os.path.join(os.path.dirname(os.path.abspath(a.sheet)), 'hunter_idle_work')
        res = capture(pics, work)
        contact_sheet(res, a.sheet, a.gif)
        print('wrote', a.sheet)
        return
    out = a.out or os.path.join(ROOT, 'assets', 'rive-src', NAME, 'rig')
    pic, verts, tris = write_project(out, a.preview, a.picture)
    if not a.preview:
        open(os.path.join(out, '.gitignore'), 'w', newline='\n').write('build/\n')
        mesh_check(pic, verts, tris, os.path.join(out, 'mesh-check.png'))
    (p1, l1), (p2, l2) = peak_frames()
    print('mesh: %d vertices, %d triangles; play %d frames; deepest breaths at f%d (+%.2f px at the neck), f%d (+%.2f px)'
          % (len(verts), len(tris), FRAMES, p1, l1, p2, l2))
    print('wrote', os.path.join(out, 'scene.rml'))


if __name__ == '__main__':
    main()
