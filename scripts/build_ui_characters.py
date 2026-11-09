"""Tidied "UI" versions of the hand-drawn character, built from the untouched
originals in image/야호 (never written to).

What the processing does (no new drawing — every line comes from the original):
  1. crop the character out of its speech bubble
  2. split the drawing into colour layers (green line, yellow belly, dark face,
     red/pink accents, blue tears)
  3. smooth each layer (upscale → blur → re-threshold) and thicken it slightly,
     so the scribbly pen line becomes an even, rounder stroke
  4. repaint every layer with one shared soft palette
  5. add a white sticker outline + faint shadow

Outputs (public/characters/ui/):
  mascot.png               main character (from '신나!')
  stickers/{state}.png     state stickers in the same style
  avatars/{color}.png      profile characters (same ids as before)
Run: python scripts/build_ui_characters.py   (needs Pillow)
"""
import colorsys, os
from PIL import Image, ImageDraw, ImageFilter

import build_characters as base  # reuse crop helpers + file names

OUT = os.path.join(base.ROOT, "public", "characters", "ui")
P = base.P

PALETTE = {
    "green":  (88, 178, 118),    # main line — one consistent soft green
    "yellow": (245, 203, 92),    # belly
    "dark":   (64, 60, 56),      # eyes / mouth (soft charcoal, not black)
    "red":    (238, 128, 150),   # hearts, blush, anger marks → soft pink
    "blue":   (120, 175, 225),   # tears
}

# state id -> (source suffix, Korean label)
STICKERS = {
    "love":      ("_13", "사랑해"),
    "surprised": ("",    "놀람"),
    "hmph":      ("_23", "삐짐"),
    "yay":       ("_18", "수고했어"),
    "excited":   ("_16", "신나"),
    "lalala":    ("_07", "룰루"),
    "sad":       ("_14", "슬퍼"),
    "sorry":     ("_08", "미안"),
    "sleepy":    ("_21", "졸려"),
    "miss-you":  ("_11", "보고싶어"),
}

# avatar id -> (source suffix, line colour). Body line takes the avatar colour,
# belly / face stay the shared palette so they all look like one family.
AVATARS = {
    "green":    ("_16", (88, 178, 118)),
    "pink":     ("_13", (232, 130, 160)),
    "sky":      ("_07", (104, 168, 222)),
    "yellow":   ("_20", (222, 170, 64)),
    "lavender": ("_02", (158, 136, 214)),
    "lime":     ("_18", (140, 192, 84)),
}


def classify(r, g, b):
    h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
    if v < 0.42 or s < 0.18:
        return "dark"
    if 0.22 < h < 0.5:
        return "green"
    if 0.1 <= h <= 0.22:
        return "yellow"
    if 0.5 <= h < 0.75:
        return "blue"
    return "red"


def layers_of(im):
    """One alpha mask per colour class."""
    w, h = im.size
    masks = {k: Image.new("L", (w, h), 0) for k in PALETTE}
    px = im.load()
    mp = {k: m.load() for k, m in masks.items()}
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a > 30:
                mp[classify(r, g, b)][x, y] = a
    return masks


def smooth(mask, scale, thicken):
    m = mask.resize((mask.width * scale, mask.height * scale), Image.LANCZOS)
    m = m.filter(ImageFilter.GaussianBlur(scale * 0.9))
    m = m.point(lambda v: 0 if v < 50 else 255 if v > 120 else int((v - 50) / 70 * 255))
    if thicken:
        m = m.filter(ImageFilter.MaxFilter(thicken))
    return m.filter(ImageFilter.GaussianBlur(0.8))  # soft anti-aliased edge


def body_fill(line_mask, close=13):
    """Area enclosed by the drawing (gaps in the pen line closed first)."""
    pad = close * 2
    w, h = line_mask.size
    m = Image.new("L", (w + pad * 2, h + pad * 2), 0)
    m.paste(line_mask.point(lambda v: 255 if v > 60 else 0), (pad, pad))
    closed = m.filter(ImageFilter.MaxFilter(close))
    ImageDraw.floodfill(closed, (0, 0), 128)                 # everything reachable from outside
    inside = closed.point(lambda v: 255 if v == 0 else 0)    # never reached → enclosed
    inside = inside.filter(ImageFilter.MaxFilter(close - 2))  # grow back under the line
    return inside.crop((pad, pad, pad + w, pad + h)).filter(ImageFilter.GaussianBlur(1.2))


def tint(rgb, amount=0.82):
    return tuple(int(c + (255 - c) * amount) for c in rgb)


def tidy(im, line_color=None, scale=3):
    """Original crop → smooth, evenly thick, palette-coloured RGBA (+ pale body fill)."""
    masks = layers_of(im)
    w, h = im.width * scale, im.height * scale
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    green = smooth(masks["green"], scale, 5)
    fill = Image.new("RGBA", (w, h), (*tint(line_color or PALETTE["green"]), 255))
    # open S-shaped drawings need wider gap closing before they enclose anything
    area = green.point(lambda v: 255 if v > 60 else 0).histogram()[255]
    for close in (13, 25, 41):
        body = body_fill(green, close)
        if sum(body.histogram()[129:]) > area * 1.2:
            break
    fill.putalpha(body)
    out.alpha_composite(fill)
    order = [("yellow", 3), ("green", 5), ("blue", 3), ("red", 3), ("dark", 5)]
    for name, thick in order:
        m = smooth(masks[name], scale, thick)
        color = line_color if (name == "green" and line_color) else PALETTE[name]
        layer = Image.new("RGBA", (w, h), (*color, 255))
        layer.putalpha(m)
        out.alpha_composite(layer)
    return out


def sticker(im, border=14, shadow=True):
    """White die-cut outline + faint drop shadow around the artwork."""
    pad = border * 3
    canvas = Image.new("RGBA", (im.width + pad * 2, im.height + pad * 2), (0, 0, 0, 0))
    canvas.alpha_composite(im, (pad, pad))
    alpha = canvas.split()[3].point(lambda v: 255 if v > 20 else 0)
    outline = alpha
    for _ in range(border // 2):
        outline = outline.filter(ImageFilter.MaxFilter(5))
    outline = outline.filter(ImageFilter.GaussianBlur(2)).point(lambda v: 255 if v > 100 else int(v * 2.5))
    result = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    if shadow:
        sh = Image.new("RGBA", canvas.size, (80, 70, 60, 0))
        sh.putalpha(outline.filter(ImageFilter.GaussianBlur(6)).point(lambda v: int(v * 0.16)))
        result.alpha_composite(sh, (0, 6))
    white = Image.new("RGBA", canvas.size, (255, 255, 255, 0))
    white.putalpha(outline)
    result.alpha_composite(white)
    result.alpha_composite(canvas)
    return result.crop(result.getbbox())


def fit_square(im, size, margin=0.04):
    side = int(max(im.size) * (1 + margin * 2))
    sq = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    sq.alpha_composite(im, ((side - im.width) // 2, (side - im.height) // 2))
    return sq.resize((size, size), Image.LANCZOS)


def character_crop(suffix):
    """Original drawing → transparent, bubble-free crop (not resized)."""
    src = Image.open(os.path.join(base.SRC, f"{P}{suffix}.png")).convert("RGBA")
    im = base.white_to_alpha(src)
    px = im.load()
    xs, ys = [], []
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a > 40 and base.is_green(r, g, b):
                xs.append(x); ys.append(y)
    m = 8
    box = (max(0, min(xs) - m), max(0, min(ys) - m), min(im.width, max(xs) + m), min(im.height, max(ys) + m))
    return base.drop_bubble_bits(im.crop(box))


def main():
    os.makedirs(os.path.join(OUT, "stickers"), exist_ok=True)
    os.makedirs(os.path.join(OUT, "avatars"), exist_ok=True)

    mascot = sticker(tidy(character_crop("_16")))
    fit_square(mascot, 512).save(os.path.join(OUT, "mascot.png"), optimize=True)

    for sid, (suffix, _label) in STICKERS.items():
        st = sticker(tidy(character_crop(suffix)))
        fit_square(st, 320).save(os.path.join(OUT, "stickers", f"{sid}.png"), optimize=True)

    for aid, (suffix, color) in AVATARS.items():
        av = tidy(character_crop(suffix), line_color=color)
        fit_square(av, 256, margin=0.08).save(os.path.join(OUT, "avatars", f"{aid}.png"), optimize=True)
    print("done")


if __name__ == "__main__":
    main()
