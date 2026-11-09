"""Builds public/characters/ from the untouched originals in image/야호.

- expressions/: byte-for-byte copies of the originals, renamed by emotion
- original.png: copy of the main mascot drawing
- avatars/: the character cropped out of one drawing (speech bubble removed)
  and, for non-green variants, recolored by swapping the green line hue.

Originals are only ever read, never written.
Run: python scripts/build_characters.py   (needs Pillow)
"""
import colorsys, json, os, shutil
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "image", "야호")
OUT = os.path.join(ROOT, "public", "characters")
P = "KakaoTalk_20261029_230208004"

# source suffix -> (id, Korean label from the bubble)
EXPRESSIONS = {
    "": ("surprised", "!"), "_01": ("hurt-words", "(심한말)"), "_02": ("speechless", "....."),
    "_03": ("fire", "구와아아"), "_04": ("confused", "?"), "_05": ("bring-it", "덤벼!"),
    "_06": ("rolling", "데굴데굴"), "_07": ("lalala", "룰루~"), "_08": ("sorry", "미안.."),
    "_09": ("want-home", "집...."), "_10": ("hungry", "배고파..."), "_11": ("miss-you", "보고싶어..."),
    "_12": ("shocked", "!!!!!"), "_13": ("love", "사랑해"), "_14": ("sad", "슬퍼..."),
    "_15": ("zoom", "슝~!"), "_16": ("excited", "신나!"), "_17": ("ouch", "아파..."),
    "_18": ("yay", "예이~!"), "_19": ("shivering", "오들오들..."), "_20": ("yum", "웅냠냠"),
    "_21": ("sleepy", "흐음..."), "_22": ("hmm", "Hmm..."), "_23": ("hmph", "흥"),
    "_24": ("thrilled", "(흥분)"), "_25": ("teary", "T...."),
}
MAIN = "_16"

# avatar id -> (source suffix, label, outline color or None to keep green)
AVATARS = [
    ("green",    "_16", "기본 초록", None),
    ("pink",     "_13", "연분홍",   (240, 120, 160)),
    ("sky",      "_07", "하늘",     (70, 165, 230)),
    ("yellow",   "_20", "노랑",     (225, 160, 30)),
    ("lavender", "_02", "연보라",   (160, 125, 225)),
    ("lime",     "_18", "연두",     (135, 200, 55)),
]

def is_green(r, g, b):
    h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
    return 0.22 < h < 0.5 and s > 0.25 and v > 0.25

def white_to_alpha(im):
    """Original drawings are on an opaque white canvas; make that transparent."""
    im = im.copy(); px = im.load()
    for y in range(im.size[1]):
        for x in range(im.size[0]):
            r, g, b, a = px[x, y]
            lo = min(r, g, b)
            if lo > 235:
                px[x, y] = (r, g, b, 0)
            elif lo > 180:  # soften anti-aliased edges
                px[x, y] = (r, g, b, min(a, int((235 - lo) / 55 * 255)))
    return im

def drop_bubble_bits(im):
    """Remove stroke pieces that touch the crop border and contain no green:
    those are fragments of the speech bubble / decorations next to it."""
    w, h = im.size; px = im.load(); seen = bytearray(w * h)
    for sy in range(h):
        for sx in range(w):
            if seen[sy * w + sx] or px[sx, sy][3] == 0:
                continue
            stack, comp, green, edge = [(sx, sy)], [], False, False
            seen[sy * w + sx] = 1
            while stack:
                x, y = stack.pop(); comp.append((x, y))
                r, g, b, a = px[x, y]
                green |= is_green(r, g, b)
                edge |= x in (0, w - 1) or y in (0, h - 1)
                for nx in range(x - 2, x + 3):
                    for ny in range(y - 2, y + 3):
                        if 0 <= nx < w and 0 <= ny < h and not seen[ny * w + nx] and px[nx, ny][3]:
                            seen[ny * w + nx] = 1; stack.append((nx, ny))
            if edge and not green:
                for x, y in comp:
                    px[x, y] = (0, 0, 0, 0)
    return im

def crop_character(im):
    """Square crop around the green line work, so the bubble is left out."""
    im = white_to_alpha(im)
    px = im.load(); w, h = im.size
    xs, ys = [], []
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a > 40 and is_green(r, g, b):
                xs.append(x); ys.append(y)
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    m = 6
    region = drop_bubble_bits(im.crop((max(0, x0 - m), max(0, y0 - m), min(w, x1 + m), min(h, y1 + m))))
    side = int(max(region.size) * 1.08)
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.paste(region, ((side - region.size[0]) // 2, (side - region.size[1]) // 2))
    return canvas.resize((256, 256), Image.LANCZOS)

def recolor(im, rgb):
    im = im.copy(); px = im.load()
    for y in range(im.size[1]):
        for x in range(im.size[0]):
            r, g, b, a = px[x, y]
            if a and is_green(r, g, b):
                px[x, y] = (*rgb, a)
    return im

def main():
    os.makedirs(os.path.join(OUT, "expressions"), exist_ok=True)
    os.makedirs(os.path.join(OUT, "avatars"), exist_ok=True)
    manifest = []
    for suf, (eid, label) in EXPRESSIONS.items():
        src = os.path.join(SRC, f"{P}{suf}.png")
        shutil.copyfile(src, os.path.join(OUT, "expressions", f"{eid}.png"))
        manifest.append({"id": eid, "label": label, "source": f"image/야호/{P}{suf}.png"})
    shutil.copyfile(os.path.join(SRC, f"{P}{MAIN}.png"), os.path.join(OUT, "original.png"))
    with open(os.path.join(OUT, "expressions", "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
    for aid, suf, label, color in AVATARS:
        im = crop_character(Image.open(os.path.join(SRC, f"{P}{suf}.png")).convert("RGBA"))
        if color: im = recolor(im, color)
        im.save(os.path.join(OUT, "avatars", f"{aid}.png"), optimize=True)
    print("done")

def build_icons():
    """Home-screen / favicon icons: the green avatar on the ivory page colour."""
    av = Image.open(os.path.join(OUT, "avatars", "green.png")).convert("RGBA")
    for name, size in [("apple-touch-icon.png", 180), ("icon-192.png", 192), ("icon-512.png", 512)]:
        bg = Image.new("RGBA", (size, size), (255, 253, 245, 255))
        inner = av.resize((int(size * 0.82),) * 2, Image.LANCZOS)
        off = (size - inner.size[0]) // 2
        bg.alpha_composite(inner, (off, off))
        bg.convert("RGB").save(os.path.join(ROOT, "public", name), optimize=True)

if __name__ == "__main__":
    main()
    build_icons()
