# W1510: board-row cuts for every card background (owner 2026-12-10, after Silent Night's W1508 cut:
# "do that background fix on all the backgrounds"). A row is ~5.5:1, so the card art's middle band
# usually misses its subject. Two ways to cut:
#   band - pick which 5.47:1 strip of the art the row shows (y, optional zoom/x, optional mirror) and lift it
#   fit  - the subject's box scaled to the row's full height, feathered into a soft, dark copy of the art
# The left third of a row sits under the name scrim and the right edge under the number, so subjects go
# at ~60-66% across. Silent Night keeps its own hand cut (tools/make_row_strip.py).
# usage: python tools/make_row_cuts.py [id ...]     (no ids = all)
import sys, os
from PIL import Image, ImageFilter, ImageDraw, ImageEnhance, ImageOps

W, H = 1400, 256
HERE = os.path.dirname(os.path.abspath(__file__))
BG = os.path.join(HERE, '..', 'assets', 'backgrounds')

# band: y = top of the strip (source px, art is 1400x594); x0/x1 = the strip's width (zoom), flip = mirror
# fit:  box = (x0, y0, x1, y1) around the subject; cx = where its centre lands (0..1); back = strip top for the backdrop
# zoom/cy: the fit subject at zoom x the row height, cropped at cy (0 top .. 1 bottom); dim: backdrop brightness
# empty = (x0, x1, y): the backdrop is built from this empty stretch of the art instead (mirrored at the subject), for a
#         big lone shape (a moon, a dragon) that would otherwise ghost behind itself
# tone: (brightness, contrast, saturation) on the finished cut
SPECS = {
  '100k':       dict(mode='fit',  box=(120, 20, 1060, 470), cx=0.62, back=120, tone=(1.25, 1.05, 1.1)),
  'agate': dict(mode='fit',  box=(600, 25, 1150, 500), cx=0.63, back=230, zoom=1.15, cy=0.35, tone=(1.1, 1.05, 1.05)),
  'allmega': dict(mode='fit',  box=(600, 90, 1200, 580), cx=0.63, back=200, zoom=1.45, cy=0.45, tone=(1.1, 1.05, 1.0)),
  'arena':      dict(mode='fit',  box=(80, 40, 1320, 590), cx=0.60, back=150, tone=(1.15, 1.05, 1.05)),
  'bgate': dict(mode='fit',  box=(560, 5, 1250, 560), cx=0.63, back=220, zoom=1.5, cy=0.5, tone=(1.05, 1.05, 1.0)),
  'boss500':    dict(mode='band', y=190, tone=(1.6, 1.15, 1.15)),
  'cgate': dict(mode='fit',  box=(470, 5, 1160, 590), cx=0.63, back=200, zoom=1.5, cy=0.45, tone=(1.15, 1.05, 1.05)),
  'collog':     dict(mode='band', y=110, tone=(1.15, 1.05, 1.0)),
  'dgate': dict(mode='fit',  box=(520, 40, 1280, 594), cx=0.63, back=200, zoom=1.5, cy=0.45, tone=(1.15, 1.05, 1.05)),
  'egate': dict(mode='fit',  box=(680, 40, 1340, 560), cx=0.63, back=200, zoom=1.15, cy=0.4, tone=(1.2, 1.05, 1.05)),
  'floor100':   dict(mode='fit',  box=(500, 60, 980, 590), cx=0.63, back=120, zoom=1.35, cy=0.2, tone=(1.15, 1.05, 1.05)),   # W1565 — the owner's new Summit
  'founder':    dict(mode='band', y=25, tone=(1.15, 1.05, 1.05)),
  'gatewarden': dict(mode='band', y=125, tone=(1.05, 1.0, 1.05)),
  'god':        dict(mode='band', y=40, tone=(1.25, 1.05, 1.1)),
  'mega': dict(mode='fit',  box=(470, 150, 930, 540), cx=0.63, back=200, zoom=1.2, cy=0.35, tone=(1.2, 1.05, 1.05)),
  'sgate': dict(mode='fit',  box=(480, 0, 1320, 594), cx=0.63, back=170, zoom=1.5, cy=0.45, tone=(1.05, 1.05, 1.0)),
  'splus':      dict(mode='band', y=130, tone=(1.3, 1.1, 1.15)),
  'srank':      dict(mode='band', y=120, tone=(1.2, 1.1, 1.05)),
  'streak30':   dict(mode='fit',  box=(0, 60, 1400, 594), cx=0.58, back=200, tone=(1.1, 1.05, 1.05)),
  'streak365': dict(mode='fit',  box=(640, 15, 1400, 594), cx=0.63, back=200, zoom=1.35, cy=0.2, tone=(1.2, 1.05, 1.05)),
  # W1565 — the owner's Midjourney set: floors 101-105, the drops and the earned ones
  'floor101':   dict(mode='fit',  box=(680, 60, 1240, 540), cx=0.63, back=60,  zoom=1.3,  cy=0.25, tone=(1.15, 1.05, 1.05)),
  'floor102':   dict(mode='band', y=132, tone=(1.15, 1.05, 1.05)),   # W1705 owner's MJ remake: the empty throne, its broken crown, the last of three fires
  'floor103':   dict(mode='fit', empty=(0, 560, 170), blur=5,  box=(540, 60, 1060, 400), cx=0.63, back=110, tone=(1.15, 1.05, 1.0)),
  'floor104':   dict(mode='fit',  box=(560, 10, 1120, 560), cx=0.63, back=170, zoom=1.4,  cy=0.3,  tone=(1.1, 1.05, 1.0)),
  'floor105':   dict(mode='fit',  box=(160, 60, 760, 520), cx=0.62, back=120, empty=(820, 1400, 60), tone=(1.1, 1.05, 1.05)),   # W1573 owner's MJ remake; the card art is kept at its full 1680 wide, so cut from a 1400 copy
  'cherry':     dict(mode='fit', empty=(0, 240, 40), blur=9,  box=(230, 40, 1110, 420), cx=0.62, back=120, tone=(1.1, 1.05, 1.05)),
  'bloodmoon':  dict(mode='fit', empty=(0, 600, 200), blur=5,  box=(620, 70, 1200, 520), cx=0.63, back=150, zoom=1.2,  cy=0.4,  tone=(1.1, 1.05, 1.0)),
  'sunken':     dict(mode='fit',  box=(620, 170, 1180, 560), cx=0.63, back=200, zoom=1.15, cy=0.55, tone=(1.3, 1.05, 1.05)),
  'army':       dict(mode='fit',  box=(380, 60, 1000, 500), cx=0.62, back=120, zoom=1.15, cy=0.3,  tone=(1.2, 1.05, 1.05)),
  'palace':     dict(mode='fit',  box=(580, 10, 1080, 440), cx=0.63, back=100, zoom=1.2,  cy=0.45, tone=(1.1, 1.05, 1.0)),
  'dragon':     dict(mode='fit', empty=(1160, 1400, 60), blur=9,  box=(180, 50, 1140, 440), cx=0.60, back=110, tone=(1.15, 1.05, 1.05)),
  'frostgate':  dict(mode='fit',  box=(600, 20, 1200, 440), cx=0.63, back=100, zoom=1.2,  cy=0.6,  tone=(1.1, 1.05, 1.05)),
}

def band(im, y, x0=0, x1=None):
  x1 = x1 or im.width
  h = round((x1 - x0) * H / W)
  y = max(0, min(im.height - h, y))
  return im.crop((x0, y, x1, y + h)).resize((W, H), Image.LANCZOS)

def cut(id):
  s = SPECS[id]
  im = Image.open(os.path.join(BG, 'lb-bg-' + id + '.webp')).convert('RGB')
  if s.get('flip'): im = ImageOps.mirror(im)
  if s['mode'] == 'band':
    out = band(im, s['y'], s.get('x0', 0), s.get('x1'))
  else:
    x0, y0, x1, y1 = s['box']
    sub = im.crop((x0, y0, x1, y1))
    z = s.get('zoom', 1.0)   # >1: the subject bigger than the row, cropped top/bottom around cy
    sh = round(H * z); sw = round(sub.width * sh / sub.height)
    sub = sub.resize((sw, sh), Image.LANCZOS)
    sub = sub.crop((0, round((sh - H) * s.get('cy', 0.5)), sw, round((sh - H) * s.get('cy', 0.5)) + H))
    # backdrop: the same art, its strip slid so the subject's own spot lines up with where it lands, soft and dark
    back = band(im, s['back'])
    shift = round(s['cx'] * W - (x0 + x1) / 2)
    slid = Image.new('RGB', (W, H))
    slid.paste(back, (shift, 0))
    if shift > 0: slid.paste(ImageOps.mirror(back.crop((0, 0, shift, H))), (0, 0))
    elif shift < 0: slid.paste(ImageOps.mirror(back.crop((W + shift, 0, W, H))), (W + shift, 0))
    if 'empty' in s:
      ex0, ex1, ey = s['empty']; lw = round(s['cx'] * W); ew = ex1 - ex0
      left = im.crop((ex0, ey, ex1, ey + round(ew * H / lw))).resize((lw, H), Image.LANCZOS)
      slid.paste(left, (0, 0)); slid.paste(ImageOps.mirror(left).crop((0, 0, W - lw, H)), (lw, 0))
    back = ImageEnhance.Brightness(slid.filter(ImageFilter.GaussianBlur(s.get('blur', 6)))).enhance(s.get('dim', 0.68))
    # the subject fades in from both sides, so no edge shows
    ramp = max(1, round(sw * 0.24))
    m = Image.new('L', (sw, H), 255)
    d = ImageDraw.Draw(m)
    for i in range(ramp):
      v = round(255 * (i / ramp) ** 1.4)
      d.line((i, 0, i, H), fill=v); d.line((sw - 1 - i, 0, sw - 1 - i, H), fill=v)
    out = back
    out.paste(sub, (round(s['cx'] * W - sw / 2), 0), m)
  b, c, sat = s.get('tone', (1, 1, 1))
  out = ImageEnhance.Color(ImageEnhance.Contrast(ImageEnhance.Brightness(out).enhance(b)).enhance(c)).enhance(sat)
  dst = os.path.join(BG, 'lb-row-' + id + '.webp')
  out.save(dst, 'WEBP', quality=86)
  return dst

if __name__ == '__main__':
  for id in (sys.argv[1:] or SPECS.keys()):
    print(cut(id))
