import sys, glob, os
import numpy as np
from PIL import Image, ImageFilter
src, dst = sys.argv[1], sys.argv[2]
os.makedirs(dst, exist_ok=True)
for p in sorted(glob.glob(src + '/f_*.png')):
    im = Image.open(p).convert('RGB')
    a = np.asarray(im).astype(np.float32) / 255
    lum = a.max(axis=2, keepdims=True)
    bright = a * np.clip((lum - 0.5) / 0.4, 0, 1)
    b = Image.fromarray((bright * 255).astype(np.uint8))
    g1 = np.asarray(b.filter(ImageFilter.GaussianBlur(10))).astype(np.float32) / 255
    g2 = np.asarray(b.filter(ImageFilter.GaussianBlur(40))).astype(np.float32) / 255
    out = 1 - (1 - a) * (1 - g1 * 0.45) * (1 - g2 * 0.7)   # screen
    Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).save(dst + '/' + os.path.basename(p))
print('ok')
