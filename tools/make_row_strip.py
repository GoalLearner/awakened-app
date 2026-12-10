# W1508: a board-row cut of a card background (the whole subject in the space between the badges and the number).
# usage: python tools/make_row_strip.py assets/backgrounds/lb-bg-yuletide.webp assets/backgrounds/lb-row-yuletide.webp 0.70
import sys
from PIL import Image, ImageFilter, ImageDraw, ImageEnhance
src, out, cx = sys.argv[1], sys.argv[2], float(sys.argv[3])
im = Image.open(src).convert('RGB')           # 1400 x 594
W, H = 1400, 256
# backdrop: the art's own middle band, darker and softened
y0 = (im.height - H) // 2 + 20
band = im.crop((0, y0, W, y0 + H))
# the forest without the tree: its left and right woods side by side, stretched to the width
A = band.crop((0, 0, 470, H)).resize((W, H), Image.LANCZOS)
B = band.crop((840, 0, 1400, H)).resize((W, H), Image.LANCZOS)
g = Image.linear_gradient('L').rotate(90, expand=True).transpose(Image.FLIP_LEFT_RIGHT).resize((W, H))   # 0 left -> 255 right
g = g.point(lambda v: max(0, min(255, int((v / 255 - 0.3) / 0.4 * 255))))
bg = Image.composite(B, A, g).filter(ImageFilter.GaussianBlur(2))
bg = ImageEnhance.Brightness(bg).enhance(0.65)
# the whole tree, star to snow glow
tree = im.crop((450, 18, 970, 540))
th = int(H * 1.0); tw = int(tree.width * th / tree.height)
tree = tree.resize((tw, th), Image.LANCZOS)
mask = Image.new('L', (tw, th), 0)
d = ImageDraw.Draw(mask)
d.ellipse((int(tw*0.12), -int(th*0.12), int(tw*0.88), int(th*1.12)), fill=255)
mask = mask.filter(ImageFilter.GaussianBlur(tw * 0.12))
x = int(W * cx - tw / 2)
# a warm glow behind the tree, so it carries in a small row
glow = Image.new('RGB', (W, H), (255, 190, 90))
gm = Image.new('L', (W, H), 0); ImageDraw.Draw(gm).ellipse((x - tw * 0.35, H * 0.05, x + tw * 1.35, H * 1.25), fill=60)
gm = gm.filter(ImageFilter.GaussianBlur(tw * 0.35))
bg.paste(tree, (x, 0), mask)
from PIL import ImageChops
bg = ImageChops.screen(bg, Image.composite(glow, Image.new('RGB', (W, H)), gm))
bg.save(out, 'WEBP', quality=86)
print(out, tw, th, x)
