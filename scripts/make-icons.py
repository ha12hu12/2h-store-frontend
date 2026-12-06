#!/usr/bin/env python3
"""
يولّد كل أصول الهوية من صورة الشعار:
  public/favicon.ico            أيقونة التبويب
  public/icons/*                أيقونات الـ PWA (any + maskable) و apple-touch و badge الإشعارات
  src/assets/brand/*            الشعار/العلامة/الكلمة المستخدمة داخل التطبيق

التشغيل:  python scripts/make-icons.py design/logo-source.png
يحتاج:    pip install pillow numpy scipy
"""
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

R = Image.Resampling.LANCZOS
src = sys.argv[1] if len(sys.argv) > 1 else "design/logo-source.png"
os.makedirs("public/icons", exist_ok=True)
os.makedirs("src/assets/brand", exist_ok=True)

a = np.asarray(Image.open(src).convert("RGB")).astype(np.float32)
H, W, _ = a.shape
lum = 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]

SKY = np.array([144, 208, 254], dtype=np.float32)   # دائرة الفرشاة
SKY_L, INK_L, SLATE_L = 198.0, 60.0, 45.0           # سطوع: السماوي / الكحلي / الفحمي


def corner(x, y, s=10):
    return a[y:y + s, x:x + s].reshape(-1, 3).mean(0)


CORNERS = [corner(0, 0), corner(W - 10, 0), corner(0, H - 10), corner(W - 10, H - 10)]  # TL TR BL BR

# ---------- قناع الشعار (الدائرة + الرذاذ، مع ملء الحروف) ----------
light = lum > 145
filled = ndi.binary_fill_holes(light)
alpha = ndi.gaussian_filter(filled.astype(np.float32), 0.8)
ys, xs = np.where(alpha > 0.5)
BOX = (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)


def to_img(rgb, al, box=None):
    arr = np.dstack([rgb, al * 255]).clip(0, 255).astype(np.uint8)
    im = Image.fromarray(arr, "RGBA")
    return im.crop(box) if box else im


logo = to_img(a, alpha, BOX)  # الشعار كامل بخلفية شفافة


def gradient(S):
    u = np.linspace(0, 1, S, dtype=np.float32)[None, :, None]
    v = np.linspace(0, 1, S, dtype=np.float32)[:, None, None]
    tl, tr, bl, br = CORNERS
    top, bot = tl * (1 - u) + tr * u, bl * (1 - u) + br * u
    return Image.fromarray((top * (1 - v) + bot * v).clip(0, 255).astype(np.uint8), "RGB").convert("RGBA")


def place(S, img, scale):
    c = gradient(S)
    k = S * scale / max(img.size)
    r = img.resize((max(1, round(img.width * k)), max(1, round(img.height * k))), R)
    c.alpha_composite(r, ((S - r.width) // 2, (S - r.height) // 2))
    return c.convert("RGB")


# ---------- أيقونات الـ PWA ----------
for S in (192, 512):
    place(S, logo, 0.96).save(f"public/icons/icon-{S}.png", optimize=True)       # any
    place(S, logo, 0.74).save(f"public/icons/maskable-{S}.png", optimize=True)   # maskable (داخل المنطقة الآمنة)
place(180, logo, 0.90).save("public/icons/apple-touch-icon.png", optimize=True)

# ---------- استخراج العلامة (الدوّامة) والكلمة ----------
holes = filled & ~light
lab, n = ndi.label(holes)
objs = ndi.find_objects(lab)
sizes = ndi.sum(holes, lab, range(1, n + 1))
keep = [i for i in range(n) if sizes[i] > 150]
pin_i = max(keep, key=lambda i: sizes[i])
PIN = (objs[pin_i][1].start, objs[pin_i][1].stop, objs[pin_i][0].start, objs[pin_i][0].stop)
word_is = [i for i in keep if i != pin_i and objs[i][1].start > PIN[1]]
WORD = (min(objs[i][1].start for i in word_is), max(objs[i][1].stop for i in word_is),
        min(objs[i][0].start for i in word_is), max(objs[i][0].stop for i in word_is))


def glyph_alpha(box, dark_l, pad=8):
    x0, x1, y0, y1 = box
    X0, X1, Y0, Y1 = max(0, x0 - pad), min(W, x1 + pad), max(0, y0 - pad), min(H, y1 + pad)
    return np.clip((SKY_L - lum[Y0:Y1, X0:X1]) / (SKY_L - dark_l), 0, 1)


def white_mask(al):
    yy, xx = np.where(al > 0.04)
    al = al[yy.min():yy.max() + 1, xx.min():xx.max() + 1]
    rgb = np.full(al.shape + (3,), 255, np.uint8)
    return Image.fromarray(np.dstack([rgb, (al * 255).astype(np.uint8)]), "RGBA")


pin = white_mask(glyph_alpha(PIN, SLATE_L))
word = white_mask(glyph_alpha(WORD, INK_L))

# ---------- أصول داخل التطبيق (تُلوَّن بالـ CSS mask حسب الثيم) ----------
pin.resize((pin.width * 2, pin.height * 2), R).save("src/assets/brand/mark.png", optimize=True)
word.save("src/assets/brand/wordmark.png", optimize=True)
k = 640 / logo.width
logo.resize((640, round(logo.height * k)), R).save("src/assets/brand/logo-disc.png", optimize=True)

# ---------- favicon: دائرة الفرشاة + الدوّامة (النص ما يتقرى بحجم 16px) ----------
clean = a.copy()
clean[ndi.binary_dilation(holes, iterations=3) & filled] = SKY
disc = to_img(clean, alpha, BOX)
D = max(disc.size)
base = Image.new("RGBA", (D, D), (0, 0, 0, 0))
base.alpha_composite(disc, ((D - disc.width) // 2, (D - disc.height) // 2))
pin_dark = Image.new("RGBA", pin.size, (40, 50, 54, 255))
pin_dark.putalpha(pin.getchannel("A"))
kk = D * 0.60 / max(pin.size)
pb = pin_dark.resize((round(pin.width * kk), round(pin.height * kk)), R)
base.alpha_composite(pb, ((D - pb.width) // 2, (D - pb.height) // 2))
base.resize((256, 256), R).save("public/favicon.ico", format="ICO", sizes=[(16, 16), (32, 32), (48, 48)])
base.resize((32, 32), R).save("public/icons/favicon-32.png", optimize=True)
base.resize((16, 16), R).save("public/icons/favicon-16.png", optimize=True)

# ---------- badge الإشعارات (أبيض على شفاف) ----------
bd = Image.new("RGBA", (96, 96), (0, 0, 0, 0))
kb = 96 * 0.80 / max(pin.size)
pw = pin.resize((round(pin.width * kb), round(pin.height * kb)), R)
bd.alpha_composite(pw, ((96 - pw.width) // 2, (96 - pw.height) // 2))
bd.save("public/icons/badge-96.png", optimize=True)

print("logo box", BOX, "| pinwheel", PIN, "| wordmark", WORD)
print("corners", [tuple(int(v) for v in c) for c in CORNERS])
