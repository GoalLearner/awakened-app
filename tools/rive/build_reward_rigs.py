"""Writes the two reward rigs as RML (Rive Markup Language) projects for the Rive CLI, the same scripted route as the
battle rigs (build_rig.py): every timing, colour and size is a number in the tables below, so a change is a number
tweak and a re-run.

    py -3.12 tools/rive/build_reward_rigs.py relic_reveal     -> assets/rive-src/relic_reveal/rig/
    py -3.12 tools/rive/build_reward_rigs.py rank_up          -> assets/rive-src/rank_up/rig/
    py -3.12 tools/rive/build_reward_rigs.py relic_reveal --preview open_2 --out <dir>
        a copy whose state machine plays one animation on load (the CLI can capture that; it cannot fire triggers)

Then, in the rig folder:  rive . --verify   /   rive . --screenshot=x.png --advance=90   /   rive . --publish
(--publish is the only step that counts toward the plan's monthly publishes; RIVE_PROGRESS.md keeps the count.)

relic_reveal  (artboard 600 x 800, state machine "Reveal")
  number  rarity   0 common, 1 rare, 2 ultra-rare, 3 mythic (the game's four tiers; glow colour and size follow it)
  trigger open     a tear opens in the air, the relic's card comes out of it, flips and settles
  trigger skip     straight to the settled card (a short snap)
  events  burst    the moment the tear bursts (the app's haptic), settled  the card is at rest (the app stops the rig)
  image   relic    a referenced 256 x 256 image: the app hands over the relic's own picture at load time, so one file
                   covers every relic
  The settled card is 250 x 350 at the artboard's centre, the same 5:7 card the reveal screen shows, so the app
  can lay the screen's own card over it and remove the rig.

rank_up  (artboard 768 x 768, state machine "Rank")
  number  fromRank, toRank   0 E, 1 D, 2 C, 3 B, 4 A, 5 S, 6 S+  (the glow colours)
  number  division           0 = a new letter (the full sequence, the new letter starts at III);
                             1 = II reached, 2 = I reached (the short sequence: one mark lights)
  bool    marks              the three division marks under the letter (off where the screen draws its own)
  trigger play
  events  impact, settled
  images  letterOld, letterNew  referenced 256 x 256 images: the app draws the letters in the screen's own font
"""
import argparse, math, os, re
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
EASE = {'io': (0.45, 0, 0.55, 1), 'out': (0.15, 0.8, 0.3, 1), 'in': (0.6, 0, 0.85, 0.35), 'back': (0.3, 1.5, 0.6, 1)}

# ------------------------------------------------------------------------------------------------------------------
# relic_reveal: the numbers
# ------------------------------------------------------------------------------------------------------------------
# colours per tier, ARGB without alpha (the roles add it): main glow, second glow
TIER_COLOUR = {0: ('C9D1DC', '9AA4B2'),   # common: pale steel
               1: ('A78BFA', 'C4B5FD'),   # rare: the reveal screen's violet
               2: ('F5B842', 'E879F9'),   # ultra-rare: gold with the pink of its particles
               3: ('FFD36B', 'FFF4D6')}   # mythic: white gold
# frames at 60 fps. g = the gathering before the tear opens, o = how long it takes to open, burst = the frame of the
# burst (the haptic), out = the card coming out (from, to), flip, settle; halo/rays/flash/shock = how strong each is;
# motes = sparks thrown at the burst; tremble = how hard the tear shakes while it gathers.
TIER = {
    0: dict(g=0,  o=10, burst=12,  out=(10, 28),   flip=(28, 40),   settle=(40, 50),   halo=0.35, rays=0.0,  flash=0.0,  shock=0.45, motes=6,  tremble=0.0, pulses=0),
    1: dict(g=30, o=14, burst=46,  out=(44, 68),   flip=(70, 88),   settle=(88, 102),  halo=0.6,  rays=0.35, flash=0.22, shock=0.8,  motes=10, tremble=0.0, pulses=1),
    2: dict(g=54, o=16, burst=72,  out=(70, 96),   flip=(100, 120), settle=(120, 136), halo=0.85, rays=0.7,  flash=0.4,  shock=1.0,  motes=14, tremble=1.0, pulses=2),
    3: dict(g=80, o=18, burst=100, out=(98, 126),  flip=(132, 156), settle=(156, 176), halo=1.0,  rays=1.0,  flash=0.75, shock=1.0,  motes=16, tremble=1.6, pulses=3),
}
SKIP_FRAMES = 14
# the soft parts, with no Feather (see soft_ring_t): additive layers, (size, tint role)
FRAME_GLOW = [(4, 'mainA38'), (8, 'mainA26'), (12, 'mainA1C'), (17, 'mainA14'), (23, 'mainA0C'), (30, 'mainA06')]       # the card frame: stroke widths
RIFT_GLOW = dict(w=1.15, pad=34, h=96, stops=[('mainAD8', 0), ('mainA88', 0.3), ('mainA2C', 0.62), ('mainA00', 1)])
                                                       # the tear: ovals along it, (its width x w + pad) by h
SHOCK_RING = dict(r=110, width=10, role=('mainAE0', 'mainA70'))   # the burst ring (scaled 0.3 -> 3.4 by its node)
CARD_W, CARD_H = 250, 350
ART_W, ART_H, ART_Y = 225, 176, -73          # the art window inside the card (the reveal screen's art box, scaled)

# ------------------------------------------------------------------------------------------------------------------
# rank_up: the numbers
# ------------------------------------------------------------------------------------------------------------------
RANK_COLOUR = ['8B5CF6', '22D3EE', '34D399', 'FBBF24', 'EF4444', 'E879F9', 'F0ABFC']   # E D C B A S S+ (the game's tier hexes)
RANK_NAMES = ['E', 'D', 'C', 'B', 'A', 'S', 'S+']
RANKUP = dict(dur=130, crackFrom=10, crackStep=6, crackLen=24, shakeFrom=30, impact=60, shardsEnd=100,
              newIn=(64, 90, 96), marksIn=(92, 100, 108), shardDist=(110, 190))
DIVUP = dict(dur=72, crackFrom=6, crackLen=18, impact=30, popEnd=44)
IMPACT_PT = (-12, -18)                       # where the letter breaks from, in the letter picture's pixels from its centre
SHARD_ANGLES = [-100, -48, -6, 38, 84, 128, 176, 222]   # degrees; one shard between each pair
MARK_X, MARK_Y = (-56, 0, 56), 150
CRACK_REACH = (0.26, 0.55)                   # how far the cracks run, as a share of the way to the picture's edge
# the soft parts, with no Feather (see soft_ring_t): additive layers
CRACK_GLOW = [(6, 'from:mainA90'), (12, 'from:mainA50'), (20, 'from:mainA24')]   # under each crack: (stroke width, role)
LIT_GLOW = dict(w=32, h=50, stops=[('to:mainA90', 0), ('to:mainA48', 0.4), ('to:mainA00', 1)])   # round a lit mark
RANK_SHOCK = dict(r=110, width=11, role=('to:mainAE0', 'to:mainA70'))   # the ring at the letter (0.4 -> 3.2)


def fmt(v):
    if abs(v) < 1e-9: v = 0.0
    s = ('%.5f' % v).rstrip('0').rstrip('.')
    return s if s not in ('-0', '') else '0'


class Doc:
    """ids, objects' rest values, and the animations, for one artboard"""
    def __init__(self):
        self.n = 10; self.ids = {}; self.base = {}; self.anims = []; self.tints = []

    def id(self, key):
        if key not in self.ids:
            self.n += 1; self.ids[key] = '0:%d' % self.n
        return self.ids[key]

    def rest(self, key, prop, value, kind='double'):
        self.base[(key, prop, kind)] = value


class Anim:
    def __init__(self, doc, name, frames, layer, loop=False):
        self.doc, self.name, self.frames, self.layer, self.loop = doc, name, frames, layer, loop
        self.tracks = {}; self.callbacks = []
        doc.anims.append(self)

    def k(self, key, prop, keys, kind='double'):
        """keys: [(frame, value, ease)]  ease: io / out / in / back / lin / hold"""
        self.tracks[(key, prop, kind)] = sorted(keys, key=lambda t: t[0])

    def hold(self, key, prop, value, kind='double'):
        self.k(key, prop, [(0, value, 'hold')], kind)

    def callback(self, event_key, frame):
        self.callbacks.append((event_key, frame))


def write_anims(doc, L):
    # within one layer every animation keys every property any of them keys, so a state never inherits a stale value
    by_layer = {}
    for a in doc.anims:
        by_layer.setdefault(a.layer, set()).update(a.tracks.keys())
    for a in doc.anims:
        tracks = dict(a.tracks)
        for t in by_layer[a.layer]:
            if t not in tracks:
                tracks[t] = [(0, doc.base[t], 'hold')]
        L.append('<LinearAnimation loopValue="%s" fps="60" duration="%d" name="%s" id="%s">'
                 % ('loop' if a.loop else 'oneShot', a.frames, a.name, doc.id('anim:' + a.name)))
        objs = {}
        for (key, prop, kind), keys in tracks.items():
            objs.setdefault(key, []).append((prop, kind, keys))
        for ev, frame in a.callbacks:
            objs.setdefault(ev, []).append(('trigger', 'callback', [(frame, None, None)]))
        for key in sorted(objs):
            L.append('  <KeyedObject objectId="%s">' % doc.id(key))
            for prop, kind, keys in sorted(objs[key], key=lambda t: t[0]):
                L.append('    <KeyedProperty property="%s">' % prop)
                for (fr, val, ease) in keys:
                    assert fr <= a.frames, (a.name, key, prop, fr)
                    if kind == 'callback':
                        L.append('      <KeyFrameCallback frame="%d"/>' % fr)
                    elif kind == 'color':
                        L.append('      <KeyFrameColor frame="%d" value="%s" interpolationType="%s"/>' % (fr, val, 'hold' if ease == 'hold' else 'linear'))
                    elif kind == 'bool':
                        L.append('      <KeyFrameBool frame="%d" value="%s" interpolationType="hold"/>' % (fr, 'true' if val else 'false'))
                    elif ease in EASE:
                        x1, y1, x2, y2 = EASE[ease]
                        L.append('      <KeyFrameDouble frame="%d" value="%s" interpolationType="cubic"><CubicEaseInterpolator x1="%s" y1="%s" x2="%s" y2="%s"/></KeyFrameDouble>'
                                 % (fr, fmt(val), x1, y1, x2, y2))
                    else:
                        L.append('      <KeyFrameDouble frame="%d" value="%s" interpolationType="%s"/>' % (fr, fmt(val), 'linear' if ease == 'lin' else 'hold'))
                L.append('    </KeyedProperty>')
            L.append('  </KeyedObject>')
        L.append('</LinearAnimation>')


def tint_keys(doc, anim, palette):
    """every tinted paint keyed (hold) to the colour its role takes in this palette"""
    for key, role in doc.tints:
        anim.hold(key, 'colorValue', palette(role), 'color')


# small shape writers -------------------------------------------------------------------------------------------
def solid(doc, L, pad, key, argb, role=None):
    L.append('%s<SolidColor colorValue="%s" name="c" id="%s"/>' % (pad, argb, doc.id(key)))
    if role:
        doc.tints.append((key, role)); doc.rest(key, 'colorValue', argb, 'color')


def radial(doc, L, pad, key, r, inner, outer, role_in=None, role_out=None):
    L.append('%s<RadialGradient startX="0" startY="0" endX="%s" endY="0" name="g">' % (pad, fmt(r)))
    for i, (argb, role, pos) in enumerate(((inner, role_in, 0), (outer, role_out, 1))):
        k = key + ':s%d' % i
        L.append('%s  <GradientStop colorValue="%s" position="%s" name="s%d" id="%s"/>' % (pad, argb, pos, i, doc.id(k)))
        if role:
            doc.tints.append((k, role)); doc.rest(k, 'colorValue', argb, 'color')
    L.append('%s</RadialGradient>' % pad)


def alpha_role(colours, role):
    """a tint role's ARGB: 'main' / 'alt' are opaque, 'mainA60' / 'altA18' the same colour at that alpha"""
    m = re.match(r'^(main|alt)(?:A?([0-9A-F]{2}))?$', role)
    return (m.group(2) or 'FF') + colours[m.group(1)]


def tinted_stops(doc, L, pad, key, stops):
    """gradient stops [(role, position)], each keyed to its role's colour"""
    for i, (role, pos) in enumerate(stops):
        k = key + ':s%d' % i
        L.append('%s<GradientStop colorValue="%s" position="%s" name="s%d" id="%s"/>' % (pad, 'FFFFFFFF', fmt(pos), i, doc.id(k)))
        doc.tints.append((k, role)); doc.rest(k, 'colorValue', 'FFFFFFFF', 'color')


# No Feather anywhere in these rigs: the web runtime the app ships (lib/rive) does not soften Feather, so a feathered
# shape the CLI shows soft draws hard-edged in the app. Soft edges are radial gradients that fade to clear by
# themselves, or nested layers (dense and narrow inside, faint and wide outside), which both renderers draw alike.
def soft_ring_t(doc, L, pad, key, r, width, role, clear, name='ring'):
    """a soft additive band of radius r, fading to clear `width` either side: a disc whose radial gradient is clear
    except around r (the stand-in for a feathered stroke on an ellipse; it scales with its node as a stroke did)"""
    ro = float(r + width)
    L.append('%s<Shape name="%s"><Ellipse width="%s" height="%s" name="e"/><Fill blendModeValue="12" name="f">'
             '<RadialGradient startX="0" startY="0" endX="%s" endY="0" name="g">' % (pad, name, fmt(2 * ro), fmt(2 * ro), fmt(ro)))
    tinted_stops(doc, L, pad + '  ', key, [(clear, 0), (clear, (r - width) / ro), (role[1], (r - width * 0.45) / ro),
                                           (role[0], r / ro), (role[1], (r + width * 0.45) / ro), (clear, 1)])
    L.append('%s</RadialGradient></Fill></Shape>' % pad)


def soft_oval_t(doc, L, pad, key, w, h, stops, name='glow', x=0, y=0):
    """a soft additive glow w x h at (x, y): a round radial gradient fading to clear, squashed on a node"""
    L.append('%s<Node x="%s" y="%s" scaleX="%s" scaleY="1" name="%s">' % (pad, fmt(x), fmt(y), fmt(w / float(h)), name))
    L.append('%s  <Shape name="s"><Ellipse width="%s" height="%s" name="e"/><Fill blendModeValue="12" name="f">'
             '<RadialGradient startX="0" startY="0" endX="%s" endY="0" name="g">' % (pad, fmt(h), fmt(h), fmt(h / 2.0)))
    tinted_stops(doc, L, pad + '    ', key, stops)
    L.append('%s  </RadialGradient></Fill></Shape>' % pad)
    L.append('%s</Node>' % pad)


def node_open(doc, L, pad, key, x=0, y=0, opacity=1.0, sx=1.0, sy=1.0, rot=0.0, name=None):
    L.append('%s<Node x="%s" y="%s" rotation="%s" scaleX="%s" scaleY="%s" opacity="%s" name="%s" id="%s">'
             % (pad, fmt(x), fmt(y), fmt(rot), fmt(sx), fmt(sy), fmt(opacity), name or key, doc.id(key)))
    for p, v in (('x', x), ('y', y), ('rotation', rot), ('scaleX', sx), ('scaleY', sy), ('opacity', opacity)):
        doc.rest(key, p, v)


def poly_path(L, pad, pts, closed=True, radius=0):
    L.append('%s<PointsPath isClosed="%s" name="p">' % (pad, 'true' if closed else 'false'))
    for x, y in pts:
        L.append('%s  <StraightVertex x="%s" y="%s"%s/>' % (pad, fmt(x), fmt(y), (' radius="%s"' % fmt(radius)) if radius else ''))
    L.append('%s</PointsPath>' % pad)


# ==================================================================================================================
# relic_reveal
# ==================================================================================================================
def relic_palette(tier):
    m, a = TIER_COLOUR[tier]
    return lambda role: alpha_role({'main': m, 'alt': a}, role)


def build_relic(preview=None):
    d = Doc(); L = []
    W, H = 600, 800
    ab, sm = d.id('artboard'), d.id('sm')
    L.append('<Rive version="1" kind="fragment">')
    L.append('<Artboard defaultStateMachineId="%s" styleId="%s" width="%d" height="%d" name="relic_reveal" id="%s">' % (sm, d.id('abstyle'), W, H, ab))
    L.append('<LayoutComponentStyle name="Artboard Style" id="%s"/>' % d.id('abstyle'))
    L.append('<Event name="burst" id="%s"/>' % d.id('ev:burst'))
    L.append('<Event name="settled" id="%s"/>' % d.id('ev:settled'))
    P = ' ' * 2
    # draw order: the first declared paints on top
    # the flash
    node_open(d, L, P, 'flash', W / 2, H / 2, opacity=0)
    # a round flash that has faded to nothing at the artboard's top and bottom (a full-artboard rectangle showed its
    # bottom edge on a phone, where the rig's box ends above the bottom of the screen)
    L.append('%s  <Shape name="flashShape"><Ellipse width="%d" height="%d" name="e"/><Fill name="f"><RadialGradient startX="0" startY="0" endX="%d" endY="0" name="g">'
             '<GradientStop colorValue="FFFFFFFF" position="0" name="a"/><GradientStop colorValue="99FFFFFF" position="0.55" name="m"/>'
             '<GradientStop colorValue="00FFFFFF" position="1" name="b"/></RadialGradient></Fill></Shape>' % (P, H, H, H // 2))
    L.append('%s</Node>' % P)
    # the root of everything else, at the centre
    node_open(d, L, P, 'stage', W / 2, H / 2)
    Q = P + '  '
    # sparks thrown at the burst
    node_open(d, L, Q, 'motes', 0, 0)
    for i in range(16):
        key = 'mote%d' % i
        node_open(d, L, Q + '  ', key, 0, 0, opacity=0)
        r = 7 + (i * 5) % 7
        L.append('%s    <Shape name="m"><Ellipse width="%d" height="%d" name="e"/><Fill name="f">' % (Q, r, r))
        solid(d, L, Q + '      ', key + ':c', 'FFFFFFFF', 'alt' if i % 3 == 0 else 'main')
        L.append('%s    </Fill></Shape>' % Q)
        L.append('%s  </Node>' % Q)
    L.append('%s</Node>' % Q)
    # the card: a back and a front, each flipped with scaleX
    node_open(d, L, Q, 'card', 0, 0, opacity=0, sx=0.2, sy=0.2)
    R = Q + '  '
    node_open(d, L, R, 'front', 0, 0, opacity=0, sx=0)
    F = R + '  '
    # the frame on top, its glow under it
    L.append('%s<Shape name="frame"><Rectangle width="%d" height="%d" cornerRadiusTL="8" name="r"/>' % (F, CARD_W, CARD_H))
    L.append('%s  <Stroke thickness="3" name="crisp">' % F); solid(d, L, F + '    ', 'frontFrame', 'FFFFFFFF', 'main'); L.append('%s  </Stroke>' % F)
    L.append('%s</Shape>' % F)
    L.append('%s<Shape name="frameGlow"><Rectangle width="%d" height="%d" cornerRadiusTL="8" name="r"/>' % (F, CARD_W, CARD_H))
    for j, (th, role) in enumerate(FRAME_GLOW):     # nested strokes: narrow and dense to wide and faint
        L.append('%s  <Stroke thickness="%s" blendModeValue="12" name="glow%d">' % (F, fmt(th), j))
        solid(d, L, F + '    ', 'frontGlow%d' % j, 'FFFFFFFF', role)
        L.append('%s  </Stroke>' % F)
    L.append('%s</Shape>' % F)
    # the relic's picture, clipped to the art window
    node_open(d, L, F, 'art', 0, ART_Y)
    L.append('%s  <ClippingShape sourceId="%s" name="clip"/>' % (F, d.id('artMask')))
    L.append('%s  <Shape name="artMask" id="%s"><Rectangle width="%d" height="%d" cornerRadiusTL="4" name="r"/></Shape>' % (F, d.id('artMask'), ART_W, ART_H))
    s = ART_W / 256.0
    L.append('%s  <Image x="0" y="0" scaleX="%s" scaleY="%s" assetId="%s" name="relicArt" id="%s"/>' % (F, fmt(s), fmt(s), d.id('asset:relic'), d.id('relicImg')))
    L.append('%s  <Shape name="artBg"><Rectangle width="%d" height="%d" name="r"/><Fill name="f"><LinearGradient startX="-110" startY="-88" endX="110" endY="88" name="g">'
             '<GradientStop colorValue="FF2A2147" position="0" name="a"/><GradientStop colorValue="FF0B0912" position="1" name="b"/></LinearGradient></Fill></Shape>' % (F, ART_W, ART_H))
    L.append('%s</Node>' % F)
    L.append('%s<Shape name="frontBody"><Rectangle width="%d" height="%d" cornerRadiusTL="8" name="r"/><Fill name="f"><SolidColor colorValue="FF0E0B18" name="c"/></Fill></Shape>' % (F, CARD_W, CARD_H))
    L.append('%s</Node>' % R)
    node_open(d, L, R, 'back', 0, 0)
    B = R + '  '
    L.append('%s<Shape name="rune"><Polygon width="96" height="140" points="4" name="p"/>' % B)
    L.append('%s  <Stroke thickness="2.5" name="s">' % B); solid(d, L, B + '    ', 'runeStroke', 'FFFFFFFF', 'main'); L.append('%s  </Stroke>' % B)
    L.append('%s</Shape>' % B)
    L.append('%s<Shape name="runeEye"><Ellipse width="18" height="18" name="e"/><Fill name="f">' % B); solid(d, L, B + '  ', 'runeEye', 'FFFFFFFF', 'main'); L.append('%s</Fill></Shape>' % B)
    L.append('%s<Shape name="inner"><Rectangle width="%d" height="%d" cornerRadiusTL="5" name="r"/>' % (B, CARD_W - 30, CARD_H - 30))
    L.append('%s  <Stroke thickness="1.5" name="s">' % B); solid(d, L, B + '    ', 'backInner', 'FFFFFFFF', 'mainA88'); L.append('%s  </Stroke>' % B)
    L.append('%s</Shape>' % B)
    L.append('%s<Shape name="backFrame"><Rectangle width="%d" height="%d" cornerRadiusTL="8" name="r"/>' % (B, CARD_W, CARD_H))
    L.append('%s  <Stroke thickness="3" name="s">' % B); solid(d, L, B + '    ', 'backFrame', 'FFFFFFFF', 'main'); L.append('%s  </Stroke>' % B)
    L.append('%s  <Fill name="f"><LinearGradient startX="0" startY="-175" endX="0" endY="175" name="g"><GradientStop colorValue="FF1D1736" position="0" name="a"/><GradientStop colorValue="FF0C0A15" position="1" name="b"/></LinearGradient></Fill>' % B)
    L.append('%s</Shape>' % B)
    L.append('%s</Node>' % R)
    L.append('%s</Node>' % Q)
    # the shock ring
    node_open(d, L, Q, 'shock', 0, 0, opacity=0, sx=0.3, sy=0.3)
    soft_ring_t(d, L, Q + '  ', 'shockG', SHOCK_RING['r'], SHOCK_RING['width'], SHOCK_RING['role'], 'mainA00')
    L.append('%s</Node>' % Q)
    # the spark that waits (what the app sees drawn before it opens) and the tear
    node_open(d, L, Q, 'spark', 0, 0)
    L.append('%s  <Shape name="sparkCore"><Ellipse width="16" height="16" name="e"/><Fill name="f"><SolidColor colorValue="FFFFFFFF" name="c"/></Fill></Shape>' % Q)
    L.append('%s  <Shape name="sparkGlow"><Ellipse width="56" height="56" name="e"/><Fill name="f">' % Q)
    radial(d, L, Q + '    ', 'sparkG', 28, 'FFFFFFFF', '00FFFFFF', 'main', 'mainA00')
    L.append('%s  </Fill></Shape>' % Q)
    L.append('%s</Node>' % Q)
    node_open(d, L, Q, 'rift', 0, 0, opacity=0, sx=0.04, sy=0.2)
    # a jagged lens, tall and thin; scaleX opens it
    hh, hw = 230, 30
    right = [(0, -hh)]
    jag = [0.0, 0.45, 0.7, 0.92, 1.0, 0.9, 0.74, 0.5, 0.22]
    for i, f in enumerate(jag[1:], 1):
        yy = -hh + 2 * hh * i / len(jag)
        right.append((hw * f * (1.12 if i % 2 else 0.86), yy))
    right.append((0, hh))
    left = [(-x * (0.9 if i % 2 else 1.08), y) for i, (x, y) in enumerate(right[1:-1])][::-1]
    lens = right + left
    L.append('%s  <Shape name="riftCore">' % Q); poly_path(L, Q + '    ', [(x * 0.38, y * 0.96) for x, y in lens])
    L.append('%s    <Fill name="f"><SolidColor colorValue="FFFFFFFF" name="c"/></Fill></Shape>' % Q)
    # its glow: soft ovals strung along the tear (at each jag and halfway between), each as wide as the tear is there
    # plus a margin, overlapping, so the glow follows the jagged outline with no hard edge (a feathered copy of the
    # outline drew hard in the app)
    spots = [((right[i][0] + left[len(left) - i][0]) / 2.0, right[i][1], right[i][0] + abs(left[len(left) - i][0]))
             for i in range(1, len(right) - 1)]
    spots = [q for k, sp in enumerate(spots) for q in ([sp] if k == 0 else
             [tuple((u + v) / 2.0 for u, v in zip(spots[k - 1], sp)), sp])]
    for i, (cx, cy, wide) in enumerate(spots):
        soft_oval_t(d, L, Q + '  ', 'riftGlow%d' % i, wide * RIFT_GLOW['w'] + RIFT_GLOW['pad'], RIFT_GLOW['h'],
                    RIFT_GLOW['stops'], name='riftGlow%d' % i, x=cx, y=cy)
    L.append('%s</Node>' % Q)
    # the rays (a many-pointed star) and the halo
    node_open(d, L, Q, 'rays', 0, 0, opacity=0)
    L.append('%s  <Shape name="star"><Star width="980" height="980" points="18" innerRadius="0.1" name="p"/><Fill blendModeValue="12" name="f">' % Q)
    radial(d, L, Q + '    ', 'raysG', 490, 'FFFFFFFF', '00FFFFFF', 'mainAAA', 'mainA00')
    L.append('%s  </Fill></Shape>' % Q)
    L.append('%s</Node>' % Q)
    node_open(d, L, Q, 'halo', 0, 0, opacity=0)
    L.append('%s  <Shape name="haloShape"><Ellipse width="640" height="640" name="e"/><Fill name="f">' % Q)
    radial(d, L, Q + '    ', 'haloG', 320, 'FFFFFFFF', '00FFFFFF', 'mainA88', 'mainA00')
    L.append('%s  </Fill></Shape>' % Q)
    L.append('%s</Node>' % Q)
    L.append('%s</Node>' % P)   # stage

    # ---------------------------------------------------------------- animations
    TR = 'Reveal'
    idle = Anim(d, 'idle', 1, TR)
    idle.hold('spark', 'opacity', 1.0); idle.hold('card', 'opacity', 0.0); idle.hold('rift', 'opacity', 0.0)
    tint_keys(d, idle, relic_palette(1))

    def settled_pose(a, tier, f=0, ease='hold'):
        t = TIER[tier]
        for key, prop, v in (('card', 'opacity', 1), ('card', 'scaleX', 1), ('card', 'scaleY', 1), ('card', 'rotation', 0), ('card', 'y', 0),
                             ('front', 'opacity', 1), ('front', 'scaleX', 1), ('back', 'opacity', 0), ('back', 'scaleX', 0),
                             ('rift', 'opacity', 0), ('rift', 'scaleX', 0.04), ('spark', 'opacity', 0), ('flash', 'opacity', 0),
                             ('shock', 'opacity', 0), ('halo', 'opacity', t['halo'] * 0.45), ('halo', 'scaleX', 1), ('halo', 'scaleY', 1),
                             ('rays', 'opacity', t['rays'] * 0.12), ('rays', 'rotation', 0.55)):
            a.k(key, prop, [(f, v, ease)])
        for i in range(16):
            a.k('mote%d' % i, 'opacity', [(f, 0, 'hold')])

    opens, skips, rests = {}, {}, {}
    for tier, t in TIER.items():
        a = Anim(d, 'open_%d' % tier, t['settle'][1], TR)
        tint_keys(d, a, relic_palette(tier))
        g, o, b = t['g'], t['o'], t['burst']
        (c0, c1), (f0, f1), (s0, s1) = t['out'], t['flip'], t['settle']
        end = s1
        # the spark gives way to the tear
        a.k('spark', 'opacity', [(0, 1, 'io'), (max(4, g // 2), 0, 'hold')])
        # gather: a thin line of light that pulses (and trembles, for the rarest)
        rk = [(0, 0, 'io'), (max(2, g // 3), 1, 'io')]
        a.k('rift', 'opacity', rk + [(c0 + 4, 1, 'in'), (c1 + 6, 0, 'hold')])
        a.k('rift', 'scaleY', [(0, 0.2, 'out'), (max(2, g), 0.9, 'out'), (g + o, 1, 'hold')])
        a.k('rift', 'scaleX', [(0, 0.04, 'hold'), (g, 0.04, 'out'), (g + o, 1, 'hold'), (c0 + 4, 1, 'in'), (c1 + 6, 0.0, 'hold')])
        if t['tremble']:
            ks = [(0, 0, 'hold')]
            fr = g // 3
            while fr < g + o - 3:
                amp = t['tremble'] * 3.5 * (fr / float(g + o))
                ks.append((fr, amp if (fr // 3) % 2 else -amp, 'lin')); fr += 3
            ks.append((g + o, 0, 'hold'))
            a.k('rift', 'x', ks)
        # the halo: pulses while it gathers, blooms at the burst, then rests low
        hk = [(0, 0, 'io')]
        for p in range(t['pulses']):
            at = int(g * (p + 1) / (t['pulses'] + 1))
            hk += [(max(1, at - 6), t['halo'] * 0.25, 'io'), (at, t['halo'] * 0.55, 'io')]
        hk += [(g + o, t['halo'] * 0.6, 'out'), (b + 4, t['halo'], 'io'), (end, t['halo'] * 0.45, 'hold')]
        a.k('halo', 'opacity', sorted(set(hk), key=lambda x: x[0]))
        a.k('halo', 'scaleX', [(0, 0.6, 'out'), (b + 4, 1.12, 'io'), (end, 1, 'hold')])
        a.k('halo', 'scaleY', [(0, 0.6, 'out'), (b + 4, 1.12, 'io'), (end, 1, 'hold')])
        # rays: only from the rare up; they turn while the card comes out, then stop (nothing turns at rest)
        a.k('rays', 'opacity', [(0, 0, 'hold'), (b - 2, 0, 'out'), (b + 6, t['rays'], 'io'), (end, t['rays'] * 0.12, 'hold')])
        a.k('rays', 'rotation', [(0, 0, 'lin'), (end, 0.55, 'hold')])
        # the burst: flash, a shock ring, sparks
        a.k('flash', 'opacity', [(0, 0, 'hold'), (b, t['flash'], 'out'), (b + 12, 0, 'hold')])
        a.k('shock', 'opacity', [(0, 0, 'hold'), (b, t['shock'], 'out'), (b + 26, 0, 'hold')])
        a.k('shock', 'scaleX', [(0, 0.3, 'hold'), (b, 0.3, 'out'), (b + 26, 3.4, 'hold')])
        a.k('shock', 'scaleY', [(0, 0.3, 'hold'), (b, 0.3, 'out'), (b + 26, 3.4, 'hold')])
        n = t['motes']
        for i in range(16):
            key = 'mote%d' % i
            if i >= n:
                a.k(key, 'opacity', [(0, 0, 'hold')]); continue
            ang = (i / float(n)) * 2 * math.pi + 0.37 * (i % 3)
            dist = 170 + 70 * ((i * 7) % 5) / 4.0
            life = 26 + (i * 3) % 12
            a.k(key, 'opacity', [(0, 0, 'hold'), (b, 1, 'in'), (b + life, 0, 'hold')])
            a.k(key, 'x', [(0, 0, 'hold'), (b, 0, 'out'), (b + life, math.cos(ang) * dist, 'hold')])
            a.k(key, 'y', [(0, 0, 'hold'), (b, 0, 'out'), (b + life, math.sin(ang) * dist, 'hold')])
        # the card comes out of the tear, turns over, settles
        a.k('card', 'opacity', [(0, 0, 'hold'), (c0, 0, 'out'), (c0 + 6, 1, 'hold')])
        a.k('card', 'scaleX', [(0, 0.2, 'hold'), (c0, 0.2, 'out'), (c1, 1.08, 'hold'), (s0, 1.08, 'back'), (s1, 1, 'hold')])
        a.k('card', 'scaleY', [(0, 0.2, 'hold'), (c0, 0.2, 'out'), (c1, 1.08, 'hold'), (s0, 1.08, 'back'), (s1, 1, 'hold')])
        a.k('card', 'y', [(0, 26, 'hold'), (c0, 26, 'out'), (c1, -6, 'io'), (s1, 0, 'hold')])
        a.k('card', 'rotation', [(0, -0.14, 'hold'), (c0, -0.14, 'out'), (c1, 0.035, 'io'), (s1, 0, 'hold')])
        mid = (f0 + f1) // 2
        a.k('back', 'scaleX', [(0, 1, 'hold'), (f0, 1, 'in'), (mid, 0, 'hold')])
        a.k('back', 'opacity', [(0, 1, 'hold'), (mid, 0, 'hold')])
        a.k('front', 'scaleX', [(0, 0, 'hold'), (mid, 0, 'out'), (f1, 1, 'hold')])
        a.k('front', 'opacity', [(0, 0, 'hold'), (mid, 1, 'hold')])
        a.callback('ev:burst', b)
        opens[tier] = a
        sk = Anim(d, 'skip_%d' % tier, SKIP_FRAMES, TR)
        tint_keys(d, sk, relic_palette(tier))
        settled_pose(sk, tier)
        sk.k('card', 'scaleX', [(0, 0.9, 'out'), (6, 1.04, 'io'), (SKIP_FRAMES, 1, 'hold')])
        sk.k('card', 'scaleY', [(0, 0.9, 'out'), (6, 1.04, 'io'), (SKIP_FRAMES, 1, 'hold')])
        sk.k('flash', 'opacity', [(0, t['flash'] * 0.5, 'out'), (10, 0, 'hold')])
        sk.k('halo', 'opacity', [(0, t['halo'], 'io'), (SKIP_FRAMES, t['halo'] * 0.45, 'hold')])
        skips[tier] = sk
        rs = Anim(d, 'rest_%d' % tier, 1, TR)
        tint_keys(d, rs, relic_palette(tier))
        settled_pose(rs, tier)
        rests[tier] = rs

    L.append('<StateMachine name="Reveal" id="%s">' % sm)
    L.append('  <StateMachineNumber name="rarity" value="1" id="%s"/>' % d.id('in:rarity'))
    L.append('  <StateMachineTrigger name="open" id="%s"/>' % d.id('in:open'))
    L.append('  <StateMachineTrigger name="skip" id="%s"/>' % d.id('in:skip'))
    L.append('  <StateMachineLayer name="Reveal" id="%s">' % d.id('layer'))
    L.append('    <AnyState x="0" y="-200" id="%s"/>' % d.id('st:any'))
    L.append('    <ExitState x="1200" y="-200" id="%s"/>' % d.id('st:exit'))
    first = preview or 'idle'
    L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (d.id('st:entry'), d.id('st:' + first)))
    L.append('    <AnimationState x="250" y="0" animationId="%s" id="%s">' % (d.id('anim:idle'), d.id('st:idle')))
    if not preview:
        for tier in TIER:
            for trig, to in (('open', 'open'), ('skip', 'skip')):
                L.append('      <StateTransition stateToId="%s"><TransitionTriggerCondition inputId="%s"/><TransitionNumberCondition inputId="%s" opValue="equal" value="%d"/></StateTransition>'
                         % (d.id('st:%s_%d' % (to, tier)), d.id('in:' + trig), d.id('in:rarity'), tier))
    L.append('    </AnimationState>')
    for tier in TIER:
        y = -150 + 110 * tier
        L.append('    <AnimationState x="550" y="%d" animationId="%s" id="%s">' % (y, d.id('anim:open_%d' % tier), d.id('st:open_%d' % tier)))
        if not preview:
            L.append('      <StateTransition stateToId="%s" duration="90"><TransitionTriggerCondition inputId="%s"/></StateTransition>' % (d.id('st:skip_%d' % tier), d.id('in:skip')))
            L.append('      <StateTransition stateToId="%s" enableExitTime="true" exitTimeIsPercetange="true" exitTime="100"/>' % d.id('st:rest_%d' % tier))
        L.append('    </AnimationState>')
        L.append('    <AnimationState x="800" y="%d" animationId="%s" id="%s">' % (y, d.id('anim:skip_%d' % tier), d.id('st:skip_%d' % tier)))
        L.append('      <StateMachineFireEvent eventId="%s" occursValue="0"/>' % d.id('ev:burst'))
        if not preview:
            L.append('      <StateTransition stateToId="%s" enableExitTime="true" exitTimeIsPercetange="true" exitTime="100"/>' % d.id('st:rest_%d' % tier))
        L.append('    </AnimationState>')
        L.append('    <AnimationState x="1050" y="%d" animationId="%s" id="%s">' % (y, d.id('anim:rest_%d' % tier), d.id('st:rest_%d' % tier)))
        L.append('      <StateMachineFireEvent eventId="%s" occursValue="0"/>' % d.id('ev:settled'))
        L.append('    </AnimationState>')
    L.append('  </StateMachineLayer>')
    L.append('</StateMachine>')
    write_anims(d, L)
    L.append('</Artboard>')
    L.append('<ImageAsset file="relic.png" exportTypeValue="referenced" assetId="501" name="relic" id="%s"/>' % d.id('asset:relic'))
    L.append('</Rive>')
    return '\n'.join(L) + '\n'


def relic_placeholder(path):
    im = Image.new('RGBA', (256, 256), (24, 18, 40, 255))
    dr = ImageDraw.Draw(im)
    dr.polygon([(128, 30), (150, 150), (128, 226), (106, 150)], fill=(232, 200, 120, 255))
    dr.rectangle([86, 160, 170, 172], fill=(180, 150, 90, 255))
    im.save(path)


# ==================================================================================================================
# rank_up
# ==================================================================================================================
def ray_hit(p, deg, half=128.0):
    a = math.radians(deg); dx, dy = math.cos(a), math.sin(a)
    ts = []
    for lim, comp, base in ((half, dx, p[0]), (-half, dx, p[0]), (half, dy, p[1]), (-half, dy, p[1])):
        if abs(comp) > 1e-9:
            t = (lim - base) / comp
            if t > 0: ts.append(t)
    t = min(ts)
    return (p[0] + dx * t, p[1] + dy * t)


def square_walk(a0, a1, p, half=128.0):
    """the shard polygon from the impact point between two angles: the point, the edge hit, the corners passed, the next hit"""
    corners = [(half, half), (-half, half), (-half, -half), (half, -half)]
    def ang(q): return math.degrees(math.atan2(q[1] - p[1], q[0] - p[0]))
    def norm(x, lo):
        while x < lo: x += 360
        while x >= lo + 360: x -= 360
        return x
    inside = sorted([c for c in corners if a0 < norm(ang(c), a0) < a1], key=lambda c: norm(ang(c), a0))
    return [p, ray_hit(p, a0)] + inside + [ray_hit(p, a1)]


def rank_palette(i):
    m = RANK_COLOUR[i]
    return lambda role: alpha_role({'main': m}, role)


def build_rank(preview=None):
    d = Doc(); L = []
    W = H = 768
    ab, sm = d.id('artboard'), d.id('sm')
    L.append('<Rive version="1" kind="fragment">')
    L.append('<Artboard defaultStateMachineId="%s" styleId="%s" width="%d" height="%d" name="rank_up" id="%s">' % (sm, d.id('abstyle'), W, H, ab))
    L.append('<LayoutComponentStyle name="Artboard Style" id="%s"/>' % d.id('abstyle'))
    L.append('<Event name="impact" id="%s"/>' % d.id('ev:impact'))
    L.append('<Event name="settled" id="%s"/>' % d.id('ev:settled'))
    P = '  '
    node_open(d, L, P, 'flash', W / 2, H / 2, opacity=0)
    L.append('%s  <Shape name="fl"><Ellipse width="700" height="700" name="e"/><Fill name="f"><RadialGradient startX="0" startY="0" endX="350" endY="0" name="g">'
             '<GradientStop colorValue="FFFFFFFF" position="0" name="a"/><GradientStop colorValue="00FFFFFF" position="1" name="b"/></RadialGradient></Fill></Shape>' % P)
    L.append('%s</Node>' % P)
    node_open(d, L, P, 'stage', W / 2, H / 2)
    Q = P + '  '
    # the marks (the whole row is switched by the `marks` input on its own layer)
    node_open(d, L, Q, 'marks', 0, MARK_Y)
    M = Q + '  '
    dia = [(0, -19), (11, 0), (0, 19), (-11, 0)]
    for i, mx in enumerate(MARK_X):
        node_open(d, L, M, 'mkShock%d' % i, mx, 0, opacity=0, sx=0.3, sy=0.3)
        L.append('%s  <Shape name="r"><Ellipse width="60" height="60" name="e"/><Stroke thickness="3" blendModeValue="12" name="s">' % M)
        solid(d, L, M + '    ', 'mkShockC%d' % i, 'FFFFFFFF', 'to:main'); L.append('%s  </Stroke></Shape>' % M)
        L.append('%s</Node>' % M)
    for i, mx in enumerate(MARK_X):
        node_open(d, L, M, 'newLit%d' % i, mx, 0, opacity=0)
        L.append('%s  <Shape name="lit">' % M); poly_path(L, M + '    ', dia)
        L.append('%s    <Fill name="f">' % M); solid(d, L, M + '      ', 'newLitC%d' % i, 'FFFFFFFF', 'to:main'); L.append('%s    </Fill>' % M)
        L.append('%s  </Shape>' % M)
        soft_oval_t(d, L, M + '  ', 'newLitG%d' % i, LIT_GLOW['w'], LIT_GLOW['h'], LIT_GLOW['stops'], name='litGlow')
        L.append('%s</Node>' % M)
        node_open(d, L, M, 'newOut%d' % i, mx, 0, opacity=0)
        L.append('%s  <Shape name="out">' % M); poly_path(L, M + '    ', dia)
        L.append('%s    <Stroke thickness="2" name="s"><SolidColor colorValue="55FFFFFF" name="c"/></Stroke>' % M)
        L.append('%s  </Shape>' % M)
        L.append('%s</Node>' % M)
        node_open(d, L, M, 'oldMk%d' % i, mx, 0, opacity=0)
        L.append('%s  <Shape name="old">' % M); poly_path(L, M + '    ', dia)
        L.append('%s    <Fill name="f">' % M); solid(d, L, M + '      ', 'oldMkC%d' % i, 'FFFFFFFF', 'from:main'); L.append('%s    </Fill>' % M)
        L.append('%s  </Shape>' % M)
        L.append('%s</Node>' % M)
    L.append('%s</Node>' % Q)
    # the shock ring at the letter
    node_open(d, L, Q, 'shock', 0, 0, opacity=0, sx=0.4, sy=0.4)
    soft_ring_t(d, L, Q + '  ', 'shockG', RANK_SHOCK['r'], RANK_SHOCK['width'], RANK_SHOCK['role'], 'to:mainA00', name='r')
    L.append('%s</Node>' % Q)
    # the cracks: polylines from the impact point, drawn on with a trim
    p = IMPACT_PT
    cracks = []
    for j, deg in enumerate(SHARD_ANGLES[:-1]):
        if j % 2: continue
        e = ray_hit(p, deg)
        q1 = (p[0] + (e[0] - p[0]) * CRACK_REACH[0] + 5 * (1 if j % 4 else -1), p[1] + (e[1] - p[1]) * CRACK_REACH[0])
        q2 = (p[0] + (e[0] - p[0]) * CRACK_REACH[1], p[1] + (e[1] - p[1]) * CRACK_REACH[1] + 4)
        cracks.append([p, q1, q2])
    node_open(d, L, Q, 'cracks', 0, 0, opacity=0)
    for j, pts in enumerate(cracks):
        L.append('%s  <Shape name="crack%d">' % (Q, j)); poly_path(L, Q + '    ', pts, closed=False)
        L.append('%s    <Stroke thickness="2.6" cap="round" join="round" name="core"><SolidColor colorValue="FFFFFFFF" name="c"/>'
                 '<TrimPath start="0" end="0" modeValue="1" name="t" id="%s"/></Stroke>' % (Q, d.id('crackTrim%d' % j)))
        d.rest('crackTrim%d' % j, 'end', 0.0)
        # the glow: nested strokes, each with the same trim (keyed alike), narrow and dense to wide and faint
        for g, (th, role) in enumerate(CRACK_GLOW):
            L.append('%s    <Stroke thickness="%s" cap="round" join="round" blendModeValue="12" name="glow%d">' % (Q, fmt(th), g))
            solid(d, L, Q + '      ', 'crackG%d_%d' % (j, g), 'FFFFFFFF', role)
            L.append('%s      <TrimPath start="0" end="0" modeValue="1" name="t" id="%s"/>' % (Q, d.id('crackTrimG%d_%d' % (j, g))))
            d.rest('crackTrimG%d_%d' % (j, g), 'end', 0.0)
            L.append('%s    </Stroke>' % Q)
        L.append('%s  </Shape>' % Q)
    L.append('%s</Node>' % Q)
    # the new letter, then the old (whole, and in shards)
    node_open(d, L, Q, 'newLetter', 0, 0, opacity=0, sx=1.35, sy=1.35)
    L.append('%s  <Image x="0" y="0" assetId="%s" name="letterNew" id="%s"/>' % (Q, d.id('asset:letterNew'), d.id('imgNew')))
    L.append('%s</Node>' % Q)
    node_open(d, L, Q, 'oldWhole', 0, 0)
    L.append('%s  <Image x="0" y="0" assetId="%s" name="letterOld" id="%s"/>' % (Q, d.id('asset:letterOld'), d.id('imgOld')))
    L.append('%s</Node>' % Q)
    shards = []
    for j in range(len(SHARD_ANGLES) - 1):
        a0, a1 = SHARD_ANGLES[j], SHARD_ANGLES[j + 1]
        poly = square_walk(a0, a1, p)
        mid = math.radians((a0 + a1) / 2.0)
        shards.append((j, poly, mid))
        node_open(d, L, Q, 'shard%d' % j, 0, 0, opacity=0)
        L.append('%s  <ClippingShape sourceId="%s" name="clip"/>' % (Q, d.id('shardMask%d' % j)))
        L.append('%s  <Shape name="mask" id="%s">' % (Q, d.id('shardMask%d' % j))); poly_path(L, Q + '    ', poly); L.append('%s  </Shape>' % Q)
        L.append('%s  <Image x="0" y="0" assetId="%s" name="shardImg" id="%s"/>' % (Q, d.id('asset:letterOld'), d.id('shardImg%d' % j)))
        L.append('%s</Node>' % Q)
    # the glows: the new rank's in front of the old one's
    node_open(d, L, Q, 'newGlow', 0, 0, opacity=0)
    L.append('%s  <Shape name="g"><Ellipse width="460" height="460" name="e"/><Fill name="f">' % Q)
    radial(d, L, Q + '    ', 'newGlowG', 230, 'FFFFFFFF', '00FFFFFF', 'to:mainA88', 'to:mainA00')
    L.append('%s  </Fill></Shape>' % Q)
    L.append('%s</Node>' % Q)
    node_open(d, L, Q, 'oldGlow', 0, 0, opacity=0)
    L.append('%s  <Shape name="g"><Ellipse width="420" height="420" name="e"/><Fill name="f">' % Q)
    radial(d, L, Q + '    ', 'oldGlowG', 210, 'FFFFFFFF', '00FFFFFF', 'from:mainA88', 'from:mainA00')
    L.append('%s  </Fill></Shape>' % Q)
    L.append('%s</Node>' % Q)
    L.append('%s</Node>' % P)

    # ---------------------------------------------------------------- the sequence layer
    S = 'Seq'
    idle = Anim(d, 'idle', 1, S)
    idle.hold('oldWhole', 'opacity', 1); idle.hold('oldGlow', 'opacity', 0.45)
    ru = RANKUP; dv = DIVUP

    def final_pose(a, f=0):
        for key, prop, v in (('oldWhole', 'opacity', 0), ('oldGlow', 'opacity', 0), ('newLetter', 'opacity', 1), ('newLetter', 'scaleX', 1),
                             ('newLetter', 'scaleY', 1), ('newGlow', 'opacity', 0.55), ('cracks', 'opacity', 0), ('flash', 'opacity', 0),
                             ('shock', 'opacity', 0)):
            a.k(key, prop, [(f, v, 'hold')])
        for j in range(len(SHARD_ANGLES) - 1):
            a.k('shard%d' % j, 'opacity', [(f, 0, 'hold')])
        for i in range(3):
            a.k('oldMk%d' % i, 'opacity', [(f, 0, 'hold')]); a.k('newOut%d' % i, 'opacity', [(f, 1, 'hold')])
            a.k('mkShock%d' % i, 'opacity', [(f, 0, 'hold')])

    a = Anim(d, 'rankup', ru['dur'], S)
    I = ru['impact']
    a.k('oldWhole', 'opacity', [(0, 1, 'hold'), (I, 0, 'hold')])
    a.k('oldWhole', 'scaleX', [(0, 0.96, 'out'), (10, 1, 'hold')]); a.k('oldWhole', 'scaleY', [(0, 0.96, 'out'), (10, 1, 'hold')])
    a.k('oldGlow', 'opacity', [(0, 0.45, 'io'), (30, 0.9, 'io'), (I, 1, 'out'), (I + 20, 0, 'hold')])
    for i in range(3):
        a.k('oldMk%d' % i, 'opacity', [(0, 0, 'out'), (8, 1, 'hold'), (I, 1, 'out'), (I + 16, 0, 'hold')])
        a.k('oldMk%d' % i, 'scaleX', [(0, 1, 'hold'), (I, 1, 'out'), (I + 16, 1.5, 'hold')])
        a.k('oldMk%d' % i, 'scaleY', [(0, 1, 'hold'), (I, 1, 'out'), (I + 16, 1.5, 'hold')])
        f = ru['marksIn'][i]
        a.k('newOut%d' % i, 'opacity', [(0, 0, 'hold'), (f, 0, 'out'), (f + 10, 1, 'hold')])
        a.k('newOut%d' % i, 'scaleX', [(0, 1.6, 'hold'), (f, 1.6, 'back'), (f + 14, 1, 'hold')])
        a.k('newOut%d' % i, 'scaleY', [(0, 1.6, 'hold'), (f, 1.6, 'back'), (f + 14, 1, 'hold')])
    a.k('cracks', 'opacity', [(0, 1, 'hold'), (I + 2, 0, 'hold')])
    for j in range(len(cracks)):
        f0 = ru['crackFrom'] + ru['crackStep'] * j
        for tk in ['crackTrim%d' % j] + ['crackTrimG%d_%d' % (j, g) for g in range(len(CRACK_GLOW))]:
            a.k(tk, 'end', [(0, 0, 'hold'), (f0, 0, 'in'), (f0 + ru['crackLen'], 1, 'hold')])
    sk = [(0, 0, 'hold')]
    for fr in range(ru['shakeFrom'], I, 3):
        amp = 4.0 * (fr - ru['shakeFrom']) / float(I - ru['shakeFrom'])
        sk.append((fr, amp if (fr // 3) % 2 else -amp, 'lin'))
    sk.append((I, 0, 'hold'))
    a.k('stage', 'x', [(fr, W / 2 + v, e) for fr, v, e in sk])
    for j, poly, mid in shards:
        dist = ru['shardDist'][0] + (ru['shardDist'][1] - ru['shardDist'][0]) * ((j * 37) % 7) / 6.0
        rot = (0.35 + 0.3 * ((j * 13) % 5) / 4.0) * (1 if j % 2 else -1)
        a.k('shard%d' % j, 'opacity', [(0, 0, 'hold'), (I, 1, 'in'), (ru['shardsEnd'], 0, 'hold')])
        a.k('shard%d' % j, 'x', [(0, 0, 'hold'), (I, 0, 'out'), (ru['shardsEnd'], math.cos(mid) * dist, 'hold')])
        a.k('shard%d' % j, 'y', [(0, 0, 'hold'), (I, 0, 'out'), (ru['shardsEnd'], math.sin(mid) * dist + 30, 'hold')])
        a.k('shard%d' % j, 'rotation', [(0, 0, 'hold'), (I, 0, 'out'), (ru['shardsEnd'], rot, 'hold')])
    n0, n1, n2 = ru['newIn']
    a.k('newLetter', 'opacity', [(0, 0, 'hold'), (n0, 0, 'out'), (n0 + 10, 1, 'hold')])
    a.k('newLetter', 'scaleX', [(0, 1.35, 'hold'), (n0, 1.35, 'out'), (n1, 0.97, 'io'), (n2, 1, 'hold')])
    a.k('newLetter', 'scaleY', [(0, 1.35, 'hold'), (n0, 1.35, 'out'), (n1, 0.97, 'io'), (n2, 1, 'hold')])
    a.k('newGlow', 'opacity', [(0, 0, 'hold'), (n0, 0, 'out'), (n0 + 12, 1, 'io'), (ru['dur'], 0.55, 'hold')])
    a.k('flash', 'opacity', [(0, 0, 'hold'), (I, 0.6, 'out'), (I + 16, 0, 'hold')])
    a.k('shock', 'opacity', [(0, 0, 'hold'), (I, 1, 'out'), (I + 28, 0, 'hold')])
    a.k('shock', 'scaleX', [(0, 0.4, 'hold'), (I, 0.4, 'out'), (I + 28, 3.2, 'hold')])
    a.k('shock', 'scaleY', [(0, 0.4, 'hold'), (I, 0.4, 'out'), (I + 28, 3.2, 'hold')])
    for i in range(3):
        a.k('newLit%d' % i, 'opacity', [(0, 0, 'hold')]); a.k('mkShock%d' % i, 'opacity', [(0, 0, 'hold')])
    a.callback('ev:impact', I)
    rest_r = Anim(d, 'rest_rank', 1, S)
    final_pose(rest_r)
    for i in range(3): rest_r.hold('newLit%d' % i, 'opacity', 0)
    for k in (1, 2):
        a = Anim(d, 'div%d' % k, dv['dur'], S)
        I = dv['impact']
        a.k('oldWhole', 'opacity', [(0, 0, 'hold')]); a.k('oldGlow', 'opacity', [(0, 0, 'hold')])
        a.k('newLetter', 'opacity', [(0, 1, 'hold')])
        a.k('newLetter', 'scaleX', [(0, 1, 'hold'), (I, 1, 'out'), (I + 6, 1.06, 'io'), (dv['popEnd'], 1, 'hold')])
        a.k('newLetter', 'scaleY', [(0, 1, 'hold'), (I, 1, 'out'), (I + 6, 1.06, 'io'), (dv['popEnd'], 1, 'hold')])
        a.k('newGlow', 'opacity', [(0, 0.35, 'io'), (I, 1, 'io'), (dv['dur'], 0.55, 'hold')])
        a.k('cracks', 'opacity', [(0, 0.7, 'hold'), (I, 0.7, 'io'), (I + 12, 0, 'hold')])
        for j in range(len(cracks)):
            f0 = dv['crackFrom'] + 3 * j
            for tk in ['crackTrim%d' % j] + ['crackTrimG%d_%d' % (j, g) for g in range(len(CRACK_GLOW))]:
                a.k(tk, 'end', [(0, 0, 'hold'), (f0, 0, 'in'), (f0 + dv['crackLen'], 1, 'hold')])
        for i in range(3):
            a.k('oldMk%d' % i, 'opacity', [(0, 0, 'hold')])
            a.k('newOut%d' % i, 'opacity', [(0, 1, 'hold')])
            if i < k - 1:
                a.k('newLit%d' % i, 'opacity', [(0, 1, 'hold')])
            elif i == k - 1:
                a.k('newLit%d' % i, 'opacity', [(0, 0, 'hold'), (I, 1, 'hold')])
                a.k('newLit%d' % i, 'scaleX', [(0, 1.9, 'hold'), (I, 1.9, 'back'), (dv['popEnd'], 1, 'hold')])
                a.k('newLit%d' % i, 'scaleY', [(0, 1.9, 'hold'), (I, 1.9, 'back'), (dv['popEnd'], 1, 'hold')])
                a.k('mkShock%d' % i, 'opacity', [(0, 0, 'hold'), (I, 1, 'out'), (I + 22, 0, 'hold')])
                a.k('mkShock%d' % i, 'scaleX', [(0, 0.3, 'hold'), (I, 0.3, 'out'), (I + 22, 2.6, 'hold')])
                a.k('mkShock%d' % i, 'scaleY', [(0, 0.3, 'hold'), (I, 0.3, 'out'), (I + 22, 2.6, 'hold')])
            else:
                a.k('newLit%d' % i, 'opacity', [(0, 0, 'hold')])
            if i != k - 1:
                a.k('mkShock%d' % i, 'opacity', [(0, 0, 'hold')])
        for j in range(len(SHARD_ANGLES) - 1):
            a.k('shard%d' % j, 'opacity', [(0, 0, 'hold')])
        a.k('flash', 'opacity', [(0, 0, 'hold'), (I, 0.28, 'out'), (I + 12, 0, 'hold')])
        a.k('shock', 'opacity', [(0, 0, 'hold')])
        a.callback('ev:impact', I)
        rs = Anim(d, 'rest_div%d' % k, 1, S)
        final_pose(rs)
        for i in range(3):
            rs.hold('newLit%d' % i, 'opacity', 1 if i < k else 0)

    # ---------------------------------------------------------------- the colour layers and the marks switch
    fc, tc = [], []
    for i in range(len(RANK_COLOUR)):
        f = Anim(d, 'from_%d' % i, 1, 'From'); pal = rank_palette(i)
        for key, role in d.tints:
            if role.startswith('from:'): f.hold(key, 'colorValue', pal(role[5:]), 'color')
        t = Anim(d, 'to_%d' % i, 1, 'To')
        for key, role in d.tints:
            if role.startswith('to:'): t.hold(key, 'colorValue', pal(role[3:]), 'color')
    for nm, layer, keep in (('from_wait', 'From', 'from:'), ('to_wait', 'To', 'to:')):
        w = Anim(d, nm, 1, layer); pal = rank_palette(0)
        for key, role in d.tints:
            if role.startswith(keep): w.hold(key, 'colorValue', pal(role[len(keep):]), 'color')
    mon = Anim(d, 'marks_on', 1, 'Marks'); mon.hold('marks', 'opacity', 1)
    moff = Anim(d, 'marks_off', 1, 'Marks'); moff.hold('marks', 'opacity', 0)

    L.append('<StateMachine name="Rank" id="%s">' % sm)
    for nm in ('fromRank', 'toRank', 'division'):
        L.append('  <StateMachineNumber name="%s" value="0" id="%s"/>' % (nm, d.id('in:' + nm)))
    L.append('  <StateMachineBool name="marks" value="true" id="%s"/>' % d.id('in:marks'))
    L.append('  <StateMachineTrigger name="play" id="%s"/>' % d.id('in:play'))
    # the sequence
    L.append('  <StateMachineLayer name="Seq" id="%s">' % d.id('layer:seq'))
    L.append('    <AnyState x="0" y="-200" id="%s"/><ExitState x="1100" y="-200" id="%s"/>' % (d.id('st:any'), d.id('st:exit')))
    first = preview or 'idle'
    L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (d.id('st:entry'), d.id('st:' + first)))
    L.append('    <AnimationState x="250" y="0" animationId="%s" id="%s">' % (d.id('anim:idle'), d.id('st:idle')))
    if not preview:
        for nm, dvv in (('rankup', 0), ('div1', 1), ('div2', 2)):
            L.append('      <StateTransition stateToId="%s"><TransitionTriggerCondition inputId="%s"/><TransitionNumberCondition inputId="%s" opValue="equal" value="%d"/></StateTransition>'
                     % (d.id('st:' + nm), d.id('in:play'), d.id('in:division'), dvv))
    L.append('    </AnimationState>')
    for y, nm, rest in ((-120, 'rankup', 'rest_rank'), (0, 'div1', 'rest_div1'), (120, 'div2', 'rest_div2')):
        L.append('    <AnimationState x="550" y="%d" animationId="%s" id="%s">' % (y, d.id('anim:' + nm), d.id('st:' + nm)))
        if not preview:
            L.append('      <StateTransition stateToId="%s" enableExitTime="true" exitTimeIsPercetange="true" exitTime="100"/>' % d.id('st:' + rest))
        L.append('    </AnimationState>')
        L.append('    <AnimationState x="850" y="%d" animationId="%s" id="%s">' % (y, d.id('anim:' + rest), d.id('st:' + rest)))
        L.append('      <StateMachineFireEvent eventId="%s" occursValue="0"/>' % d.id('ev:settled'))
        L.append('    </AnimationState>')
    L.append('  </StateMachineLayer>')
    for layer, inp, pre in (('From', 'fromRank', 'from'), ('To', 'toRank', 'to')):
        L.append('  <StateMachineLayer name="%s" id="%s">' % (layer, d.id('layer:' + layer)))
        L.append('    <AnyState x="0" y="-200" id="%s"/><ExitState x="1100" y="-200" id="%s"/>' % (d.id('st:any' + layer), d.id('st:exit' + layer)))
        L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (d.id('st:entry' + layer), d.id('st:%s_wait' % pre)))
        L.append('    <AnimationState x="250" y="0" animationId="%s" id="%s">' % (d.id('anim:%s_wait' % pre), d.id('st:%s_wait' % pre)))
        for i in range(len(RANK_COLOUR)):
            L.append('      <StateTransition stateToId="%s"><TransitionNumberCondition inputId="%s" opValue="equal" value="%d"/></StateTransition>'
                     % (d.id('st:%s_%d' % (pre, i)), d.id('in:' + inp), i))
        L.append('    </AnimationState>')
        for i in range(len(RANK_COLOUR)):
            L.append('    <AnimationState x="550" y="%d" animationId="%s" id="%s"/>' % (-300 + 100 * i, d.id('anim:%s_%d' % (pre, i)), d.id('st:%s_%d' % (pre, i))))
        L.append('  </StateMachineLayer>')
    L.append('  <StateMachineLayer name="Marks" id="%s">' % d.id('layer:marks'))
    L.append('    <AnyState x="0" y="-200" id="%s"/><ExitState x="1100" y="-200" id="%s"/>' % (d.id('st:anyM'), d.id('st:exitM')))
    L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (d.id('st:entryM'), d.id('st:marks_on')))
    L.append('    <AnimationState x="250" y="0" animationId="%s" id="%s"><StateTransition stateToId="%s"><TransitionBoolCondition inputId="%s" opValue="notEqual"/></StateTransition></AnimationState>'
             % (d.id('anim:marks_on'), d.id('st:marks_on'), d.id('st:marks_off'), d.id('in:marks')))
    L.append('    <AnimationState x="550" y="0" animationId="%s" id="%s"><StateTransition stateToId="%s"><TransitionBoolCondition inputId="%s" opValue="equal"/></StateTransition></AnimationState>'
             % (d.id('anim:marks_off'), d.id('st:marks_off'), d.id('st:marks_on'), d.id('in:marks')))
    L.append('  </StateMachineLayer>')
    L.append('</StateMachine>')
    write_anims(d, L)
    L.append('</Artboard>')
    L.append('<ImageAsset file="letterOld.png" exportTypeValue="referenced" assetId="601" name="letterOld" id="%s"/>' % d.id('asset:letterOld'))
    L.append('<ImageAsset file="letterNew.png" exportTypeValue="referenced" assetId="602" name="letterNew" id="%s"/>' % d.id('asset:letterNew'))
    L.append('</Rive>')
    return '\n'.join(L) + '\n'


def letter_placeholder(path, ch, rgb):
    im = Image.new('RGBA', (256, 256), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    f = ImageFont.load_default(size=150)
    dr.text((128, 132), ch, font=f, fill=rgb + (255,), anchor='mm')
    im.save(path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('rig', choices=['relic_reveal', 'rank_up'])
    ap.add_argument('--preview', help='a state to enter on load (a copy for CLI captures), e.g. open_2 or rankup')
    ap.add_argument('--out', help='the project folder to write (default assets/rive-src/<rig>/rig)')
    a = ap.parse_args()
    out = a.out or os.path.join(ROOT, 'assets', 'rive-src', a.rig, 'rig')
    os.makedirs(out, exist_ok=True)
    if a.rig == 'relic_reveal':
        doc = build_relic(a.preview)
        relic_placeholder(os.path.join(out, 'relic.png'))
    else:
        doc = build_rank(a.preview)
        letter_placeholder(os.path.join(out, 'letterOld.png'), 'E', (139, 92, 246))
        letter_placeholder(os.path.join(out, 'letterNew.png'), 'D', (34, 211, 238))
    open(os.path.join(out, 'scene.rml'), 'w', encoding='utf-8', newline='\n').write(doc)
    open(os.path.join(out, 'rive.yaml'), 'w', encoding='utf-8', newline='\n').write('name: %s\noutput:\n  dir: build\n' % a.rig)
    if not a.preview:
        open(os.path.join(out, '.gitignore'), 'w', newline='\n').write('build/\n')
    print('wrote', os.path.join(out, 'scene.rml'))


if __name__ == '__main__':
    main()
