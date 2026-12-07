"""Generate authentic real-world 2D textures for Javier's 1xterminal Sony Trinitron desk.

Real-world objects textured here:
  - BOSS DS-1 Distortion stompbox (control deck + rubber treadle badge)
  - Sony MZ-R900 MiniDisc Walkman, RM-MC11EL remote, and handwritten MD labels
  - Three lived-in bezel details (FACGCE masking tape, HTT K-ON! die-cut sticker, WMP 9 orb sticker)
"""

from __future__ import annotations

import math
import random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT_DIR = Path(__file__).resolve().parent / "textures"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def load_font(size: int, bold: bool = False, mono: bool = False, script: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    win_fonts = Path("C:/Windows/Fonts")
    if script:
        candidates = ["segoeprb.ttf", "segoepr.ttf", "comicbd.ttf", "comic.ttf", "Inkfree.ttf"]
    elif mono:
        candidates = ["consolab.ttf" if bold else "consola.ttf", "lucon.ttf", "courbd.ttf", "cour.ttf"]
    elif bold:
        candidates = ["arialbd.ttf", "segoeuib.ttf", "calibrib.ttf", "verdanab.ttf"]
    else:
        candidates = ["arial.ttf", "segoeui.ttf", "calibri.ttf", "verdana.ttf"]
    for name in candidates:
        fp = win_fonts / name
        if fp.exists():
            return ImageFont.truetype(str(fp), size)
    return ImageFont.load_default()


def add_subtle_grain(img: Image.Image, amount: int = 7, seed: int = 42) -> Image.Image:
    rng = random.Random(seed)
    px = img.load()
    w, h = img.size
    has_alpha = img.mode == "RGBA"
    for y in range(h):
        for x in range(w):
            d = rng.randint(-amount, amount)
            if has_alpha:
                r, g, b, a = px[x, y]
                px[x, y] = (
                    max(0, min(255, r + d)),
                    max(0, min(255, g + d)),
                    max(0, min(255, b + d)),
                    a,
                )
            else:
                r, g, b = px[x, y]
                px[x, y] = (
                    max(0, min(255, r + d)),
                    max(0, min(255, g + d)),
                    max(0, min(255, b + d)),
                )
    return img


def make_boss_ds1_deck() -> None:
    """Real BOSS DS-1 recessed orange control deck: TONE / LEVEL / DIST + CHECK."""
    w, h = 512, 256
    img = Image.new("RGB", (w, h), (218, 92, 20))
    draw = ImageDraw.Draw(img)

    # Subtle die-cast bevel border shading
    draw.rectangle([4, 4, w - 5, h - 5], outline=(165, 62, 12), width=4)
    draw.line([(18, 12), (w - 18, 12)], fill=(238, 122, 46), width=2)

    font_lbl = load_font(22, bold=True)
    font_small = load_font(16, bold=True)
    ink = (20, 18, 16)

    # Knob dial ticks (TONE left, LEVEL center-high, DIST right)
    knobs = [
        (114, 152, "TONE", (114, 44)),
        (256, 178, "LEVEL", (256, 78)),
        (398, 152, "DIST", (398, 44)),
    ]
    for cx, cy, label, (lx, ly) in knobs:
        for deg in range(-135, 136, 27):
            rad = math.radians(deg - 90)
            r0, r1 = 44, 53
            draw.line(
                [(cx + r0 * math.cos(rad), cy + r0 * math.sin(rad)),
                 (cx + r1 * math.cos(rad), cy + r1 * math.sin(rad))],
                fill=ink,
                width=3,
            )
        bbox = draw.textbbox((0, 0), label, font=font_lbl)
        tw = bbox[2] - bbox[0]
        draw.text((lx - tw // 2, ly), label, fill=ink, font=font_lbl)

    # CHECK label near top center LED
    chk = "CHECK"
    cb = draw.textbbox((0, 0), chk, font=font_small)
    draw.text((256 - (cb[2] - cb[0]) // 2, 16), chk, fill=ink, font=font_small)
    draw.ellipse([246, 40, 266, 60], outline=ink, width=3)

    img = add_subtle_grain(img, amount=6, seed=101)
    img.save(OUT_DIR / "boss_ds1_deck.png")


def make_boss_ds1_badge() -> None:
    """Real BOSS DS-1 lower pedal label plate: Distortion / DS-1 / BOSS."""
    w, h = 512, 256
    img = Image.new("RGB", (w, h), (22, 24, 28))
    draw = ImageDraw.Draw(img)

    # Ribbed rubber treadle upper texture hints
    for y in range(10, 74, 12):
        draw.rectangle([16, y, w - 16, y + 5], fill=(32, 35, 40))

    # Recessed black-and-silver nameplate
    draw.rounded_rectangle([24, 86, w - 24, h - 18], radius=10, fill=(18, 20, 24), outline=(188, 194, 204), width=3)
    draw.line([(42, 152), (w - 42, 152)], fill=(218, 92, 20), width=4)

    font_title = load_font(42, bold=True)
    font_model = load_font(34, bold=True)
    font_boss = load_font(40, bold=True)

    title = "Distortion"
    tb = draw.textbbox((0, 0), title, font=font_title)
    draw.text((256 - (tb[2] - tb[0]) // 2, 98), title, fill=(236, 134, 58), font=font_title)

    draw.text((54, 170), "DS-1", fill=(232, 236, 242), font=font_model)
    boss = "BOSS"
    bb = draw.textbbox((0, 0), boss, font=font_boss)
    draw.text((w - 54 - (bb[2] - bb[0]), 166), boss, fill=(232, 236, 242), font=font_boss)

    img = add_subtle_grain(img, amount=5, seed=102)
    img.save(OUT_DIR / "boss_ds1_badge.png")


def make_bezel_stickers() -> None:
    """Three authentic real-world bezel details (FACGCE masking tape, HTT badge, WMP 9 orb)."""
    # 1. FACGCE masking tape strip
    w, h = 512, 160
    tape = Image.new("RGB", (w, h), (222, 208, 174))
    draw = ImageDraw.Draw(tape)
    # Subtle horizontal crepe paper striations
    rng = random.Random(201)
    for y in range(0, h, 3):
        shade = rng.randint(-8, 8)
        draw.line([(0, y), (w, y)], fill=(222 + shade, 208 + shade, 174 + shade), width=1)
    font_tape = load_font(76, script=True)
    txt = "FACGCE"
    tb = draw.textbbox((0, 0), txt, font=font_tape)
    tw = tb[2] - tb[0]
    th = tb[3] - tb[1]
    draw.text((w // 2 - tw // 2 - tb[0], h // 2 - th // 2 - tb[1]), txt, fill=(24, 24, 28), font=font_tape)
    tape = add_subtle_grain(tape, amount=7, seed=202)
    tape.save(OUT_DIR / "sticker_facgce_tape.png")

    # 2. HTT (Ho-kago Tea Time, K-ON!) die-cut cream-bordered vinyl sticker
    s = 256
    htt = Image.new("RGB", (s, s), (242, 236, 222))
    dh = ImageDraw.Draw(htt)
    dh.rounded_rectangle([12, 12, s - 12, s - 12], radius=34, fill=(198, 72, 48), outline=(246, 240, 226), width=8)
    dh.rounded_rectangle([24, 24, s - 24, s - 24], radius=24, outline=(244, 208, 142), width=3)
    # Teacup silhouette
    dh.rounded_rectangle([84, 54, 162, 110], radius=18, fill=(248, 242, 228))
    dh.arc([148, 62, 184, 100], -80, 80, fill=(248, 242, 228), width=6)
    dh.ellipse([70, 108, 176, 124], fill=(244, 208, 142))
    font_htt = load_font(62, bold=True)
    hb = dh.textbbox((0, 0), "HTT", font=font_htt)
    dh.text((s // 2 - (hb[2] - hb[0]) // 2, 134), "HTT", fill=(252, 246, 234), font=font_htt)
    font_tiny = load_font(18, bold=True)
    kb = dh.textbbox((0, 0), "TEA TIME", font=font_tiny)
    dh.text((s // 2 - (kb[2] - kb[0]) // 2, 204), "TEA TIME", fill=(246, 214, 158), font=font_tiny)
    htt = add_subtle_grain(htt, amount=5, seed=203)
    htt.save(OUT_DIR / "sticker_htt_kon.png")

    # 3. Classic 2000s Windows Media Player 9 glossy 4-color orb sticker
    wmp = Image.new("RGB", (s, s), (226, 234, 244))
    dw = ImageDraw.Draw(wmp)
    # 4 classic WMP quadrants (orange-red, green, blue, amber-gold) inside metallic ring
    dw.ellipse([12, 12, s - 12, s - 12], fill=(208, 218, 232), outline=(88, 104, 128), width=6)
    dw.pieslice([26, 26, s - 26, s - 26], 180, 270, fill=(224, 78, 38))
    dw.pieslice([26, 26, s - 26, s - 26], 270, 360, fill=(92, 182, 54))
    dw.pieslice([26, 26, s - 26, s - 26], 90, 180, fill=(38, 126, 224))
    dw.pieslice([26, 26, s - 26, s - 26], 0, 90, fill=(236, 182, 32))
    # Glossy central sapphire play orb
    dw.ellipse([64, 64, s - 64, s - 64], fill=(24, 78, 168), outline=(232, 244, 255), width=5)
    dw.polygon([(110, 94), (110, 162), (164, 128)], fill=(244, 250, 255))
    # Gloss highlight arc
    dw.arc([72, 70, s - 72, s - 90], 205, 335, fill=(195, 228, 255), width=5)
    wmp = wmp.filter(ImageFilter.SMOOTH)
    wmp.save(OUT_DIR / "sticker_wmp9.png")


def make_walkman_face() -> None:
    """Lid print coordinates in millimeters from the center of the actual machined lid."""
    scale = 11
    img = Image.new("RGB", (868, 792), (211, 211, 210))
    d = ImageDraw.Draw(img)
    rng = random.Random(900)
    for y in range(img.height):
        gray = rng.choice((209, 210, 210, 211, 211, 212, 213))
        d.line((0, y, img.width, y), fill=(gray, gray, gray - 1))
    red = (151, 20, 30)
    gray = (60, 64, 67)

    def px(x, y):
        return (img.width / 2 + x * scale, img.height / 2 - y * scale)

    def stamp(x, y, text, size=1.25, color=gray, anchor="mm", bold=True):
        d.text(px(x, y), text, font=load_font(round(size * scale), bold=bold), fill=color, anchor=anchor)

    def triangle(x, y, size, *, outline=False, left=False):
        k = -1 if left else 1
        pts = [px(x - k * size * .55, y + size * .45), px(x + k * size * .55, y),
               px(x - k * size * .55, y - size * .45)]
        d.polygon(pts, outline=gray, fill=None if outline else gray, width=2)

    stamp(19, 30.7, "d i g i t a l   r e c o r d i n g", 1.8, red)
    stamp(-34, 24.8, "PUSH", .95)
    stamp(-30.3, 25.3, "MENU/", .9)
    stamp(-30.3, 24.1, "ENTER", .9)
    triangle(-36.8, 27, .85, left=True)
    triangle(-36.8, 22.4, .85, left=True)
    triangle(30.3, 24.2, 3.0, outline=True)
    stamp(35.4, 24.2, "PUSH", .95)
    for y, left in ((29.7, False), (18.1, True)):
        for x in (34.1, 35.6):
            triangle(x, y, 1.4, left=left)
        stamp(33 if left else 36.8, y, "I", 1.4)
    stamp(-24.5, 8.9, "−  VOL  +", 1.4)
    stamp(-8.7, 8.9, "END SEARCH", 1.28)
    stamp(.9, 8.9, "REC MODE", 1.27, red)
    stamp(19.3, 8.9, "REC", 1.52, red, anchor="lm")
    d.rounded_rectangle((*px(15, 9.24), *px(18.3, 8.53)), radius=4, fill=(90, 13, 19))
    stamp(34, -.25, "CHARGE", 1.3)
    stamp(34, -10.45, "T MARK", 1.29)

    sony = Image.new("L", (240, 75))
    serif_path = Path("C:/Windows/Fonts/georgiab.ttf")
    font = ImageFont.truetype(str(serif_path), 59) if serif_path.exists() else load_font(59, bold=True)
    ImageDraw.Draw(sony).text((0, 2), "SONY", font=font, fill=255)
    sony = sony.crop(sony.getbbox()).resize((244, 49), Image.Resampling.LANCZOS)
    sx, sy = map(int, px(-33.2, 2.0))
    img.paste((234, 234, 232), (sx, sy + 3), sony)
    img.paste((105, 108, 110), (sx, sy - 2), sony)
    img.paste((149, 152, 153), (sx, sy), sony)

    # Four logo lobes and an extended italic wordmark, as on the silver R900.
    for x, y, rr in ((-32.8, -27.2, 1.05), (-30.7, -28.3, 1.5), (-28.5, -26.45, 1.52), (-26.3, -28.3, .95)):
        d.ellipse((*px(x - rr, y + rr), *px(x + rr, y - rr)), fill=red)
    logo = Image.new("L", (320, 70))
    italic_path = Path("C:/Windows/Fonts/arialbi.ttf")
    font = ImageFont.truetype(str(italic_path), 47) if italic_path.exists() else load_font(47, bold=True)
    ImageDraw.Draw(logo).text((0, 0), "WALKMAN", font=font, fill=255)
    logo = logo.crop(logo.getbbox()).resize((320, 32), Image.Resampling.LANCZOS)
    img.paste(red, tuple(map(int, px(-24, -26.45))), logo)
    stamp(-33.7, -31.3, "RECORDING MD WALKMAN   MZ-R900", 1.67, anchor="lm")
    stamp(6.5, -31.3, "MDLP", 1.65, anchor="lm")
    d.line((*px(6.5, -32.2), *px(11.4, -32.2)), fill=gray, width=2)
    img.save(OUT_DIR / "walkman_mzr900_face.png")


# Stacked 5x7 dot-matrix cells retain the character of the original low-res displays.
LCD_GLYPHS = {
    "0": (14, 17, 19, 21, 25, 17, 14), "1": (4, 12, 4, 4, 4, 4, 14),
    "2": (14, 17, 1, 2, 4, 8, 31), "3": (30, 1, 1, 14, 1, 1, 30),
    "P": (30, 17, 17, 30, 16, 16, 16), "L": (16, 16, 16, 16, 16, 16, 31),
    "A": (14, 17, 17, 31, 17, 17, 17), "Y": (17, 17, 10, 4, 4, 4, 4),
    "M": (17, 27, 21, 21, 17, 17, 17), "D": (30, 17, 17, 17, 17, 17, 30),
    "!": (4, 4, 4, 4, 4, 0, 4), ":": (0, 4, 4, 0, 4, 4, 0),
    "♪": (4, 6, 5, 4, 4, 28, 28), " ": (0,) * 7,
}


def lcd_matrix(d, x, y, text, dx, dy, ink):
    for char in text:
        for row, bits in enumerate(LCD_GLYPHS[char]):
            for column in range(5):
                if bits & (16 >> column):
                    u, v = x + dx * column, y + dy * row
                    d.rectangle((u, v, u + dx * .72, v + dy * .72), fill=ink)
        x += 6 * dx


def lcd_disc(d, x, y, rx, ry, color):
    d.ellipse((x - rx, y - ry, x + rx, y + ry), outline=color, width=2)
    d.ellipse((x - rx * .18, y - ry * .18, x + rx * .18, y + ry * .18), fill=color)
    for start in (24, 204):
        d.pieslice((x - rx + 4, y - ry + 3, x + rx - 4, y + ry - 3), start, start + 45, fill=color)


def make_walkman_lcds() -> None:
    for is_remote in (False, True):
        w, h = (512, 95) if is_remote else (512, 88)
        img = Image.new("RGB", (w, h))
        d = ImageDraw.Draw(img)
        if is_remote:
            d.rounded_rectangle((0, 0, w - 1, h - 1), radius=12, fill=(16, 24, 25), outline=(50, 57, 58), width=2)
            d.rounded_rectangle((11, 17, 500, 77), radius=4, fill=(64, 234, 210), outline=(35, 139, 132), width=2)
            for y in range(20, 75):
                g = int(226 + 14 * math.sin((y - 20) / 55 * math.pi))
                d.line((15, y, 496, y), fill=(70, g, 216))
            d.text((16, 2), "SONY", font=load_font(15, bold=True), fill=(175, 190, 189))
            d.text((494, 93), "RM-MC11EL", font=load_font(13), anchor="rs", fill=(162, 181, 179))
            ink = (9, 60, 56)
            lcd_matrix(d, 26, 32, "012 ♪:PLAY! MD", 4.25, 5.1, ink)
            lcd_disc(d, 416, 49, 21, 12, ink)
            d.rectangle((460, 25, 484, 35), outline=ink, width=2)
            d.rectangle((484, 27, 488, 33), fill=ink)
            d.rectangle((463, 28, 479, 32), fill=ink)
        else:
            for y in range(h):
                g = int(146 + 32 * math.sin(y / h * math.pi / 2))
                d.line((0, y, w, y), fill=(g + 51, g, g - 32))
            d.rectangle((0, 0, 511, 87), outline=(145, 108, 82), width=4)
            ink = (60, 41, 27)
            lcd_matrix(d, 12, 11, "♪:PLAY! MD", 4.4, 6.3, ink)
            lcd_matrix(d, 330, 16, "01:23", 4.3, 4.6, ink)
            d.line((12, 58, 496, 58), fill=(163, 111, 83))
            for x, word in ((16, "SOUND"), (91, "LP2"), (220, "SYNC"), (283, "REC")):
                d.text((x, 59), word, fill=ink, font=load_font(16, bold=True))
            for i in range(36):
                x = 14 + i * 11
                d.rectangle((x, 80, x + 7, 82), fill=ink if i <= 18 else (162, 127, 99))
            lcd_disc(d, 472, 68, 23, 12, ink)
            d.rectangle((471, 14, 493, 25), outline=ink, width=2)
            d.rectangle((493, 17, 497, 22), fill=ink)
        img.save(OUT_DIR / ("walkman_remote_lcd.png" if is_remote else "walkman_mzr900_lcd.png"))


def make_minidisc_labels() -> None:
    ink_free = Path("C:/Windows/Fonts/Inkfree.ttf")
    labels = (
        ((232, 234, 218), (53, 85, 115), "SONY  MDW-74", "Jane Remover", "Frailty"),
        ((245, 230, 209), (151, 70, 76), "SONY  MDW-80", "venturing", "Ghostholding"),
        ((236, 231, 212), (120, 85, 41), "TDK  MD-RXG74", "Adrianne Lenker", "songs"),
    )
    for i, (paper, accent, header, first, second) in enumerate(labels, 1):
        img = Image.new("RGB", (448, 177), paper)
        d = ImageDraw.Draw(img)
        d.rectangle((0, 0, 447, 176), outline=tuple(v - 38 for v in paper), width=2)
        d.rectangle((0, 0, 447, 28), fill=accent)
        d.text((18, 4), header, font=load_font(16, bold=True), fill=(243, 241, 224))
        d.text((434, 4), "74min" if i != 2 else "80min", anchor="ra", font=load_font(15, mono=True), fill=(243, 241, 224))
        rng = random.Random(808 + i)
        for y, text in ((82, first), (142, second)):
            d.line((18, y + 7, 430, y + 7), fill=tuple(v - 31 for v in paper), width=2)
            size = 46 if len(text) > 13 else 50
            font = ImageFont.truetype(str(ink_free), size) if ink_free.exists() else load_font(size, script=True)
            x = 24 + (10 if y > 100 else 0)
            for letter in text:
                d.text((x, y + rng.randint(-2, 2)), letter, anchor="ls", font=font,
                       fill=(23, 26, 35), stroke_width=1)
                x += font.getlength(letter) + rng.uniform(-.8, .55)
        add_subtle_grain(img, 2, seed=800 + i).save(OUT_DIR / f"minidisc_label_{i}.png")


def make_earbud_detail() -> None:
    """Opaque grille perforations and silver stem print share one small atlas."""
    img = Image.new("RGB", (256, 192), (42, 44, 45))
    d = ImageDraw.Draw(img)
    for y in range(0, 192, 12):
        for x in range((y // 12 % 2) * 7, 192, 14):
            d.ellipse((x, y, x + 8, y + 8), fill=(6, 6, 7), outline=(67, 69, 70))
    d.rounded_rectangle((199, 4, 253, 188), radius=10, fill=(23, 24, 25))
    mark = Image.new("RGB", (161, 29), (23, 24, 25))
    print_draw = ImageDraw.Draw(mark)
    print_draw.text((4, 2), "SONY", font=load_font(25, bold=True), fill=(170, 172, 172))
    print_draw.text((77, 10), "MDR-E808", font=load_font(13, bold=True), fill=(121, 123, 123))
    img.paste(mark.transpose(Image.Transpose.ROTATE_90), (212, 16))
    img.save(OUT_DIR / "walkman_earbud_detail.png")


def make_personal_cd_covers() -> None:
    """Generate only the custom CD-R label; never write the three licensed album cover files."""
    s = 512
    c4 = Image.new("RGB", (s, s), (218, 222, 228))
    d4 = ImageDraw.Draw(c4)
    cx, cy = s // 2, s // 2
    d4.rectangle([0, 0, s, 170], fill=(24, 62, 134))
    d4.rectangle([0, 170, s, 182], fill=(212, 54, 44))
    d4.ellipse([7, 7, s - 7, s - 7], outline=(168, 174, 186), width=7)
    for ly in (379, 419, 456):
        d4.line([(109, ly), (403, ly)], fill=(176, 182, 192), width=3)
    fb = load_font(40, bold=True)
    fs = load_font(20, bold=True)
    vb = d4.textbbox((0, 0), "Verbatim", font=fb)
    d4.text((cx - (vb[2] - vb[0]) // 2, 51), "Verbatim", fill=(242, 246, 252), font=fb)
    sb = d4.textbbox((0, 0), "CD-R  700MB  52x", font=fs)
    d4.text((cx - (sb[2] - sb[0]) // 2, 112), "CD-R  700MB  52x", fill=(198, 218, 246), font=fs)
    for radius, fill, outline in ((77, (184, 190, 200), (144, 150, 162)),
                                  (51, (124, 132, 144), (88, 94, 108)),
                                  (28, (20, 24, 32), (20, 24, 32))):
        d4.ellipse([cx - radius, cy - radius, cx + radius, cy + radius], fill=fill, outline=outline, width=3)
    ink_free = Path("C:/Windows/Fonts/Inkfree.ttf")
    f_sh = ImageFont.truetype(str(ink_free), 35) if ink_free.exists() else load_font(35, script=True)
    f_sh2 = ImageFont.truetype(str(ink_free), 27) if ink_free.exists() else load_font(27, script=True)
    for y_pos, txt, fnt in ((368, "my playlists", f_sh), (411, "hyperpop / emo", f_sh2), (448, "2026 CD-R", f_sh2)):
        tb = d4.textbbox((0, 0), txt, font=fnt)
        d4.text((cx - (tb[2] - tb[0]) // 2, y_pos - (tb[3] - tb[1])), txt, fill=(20, 22, 28), font=fnt, stroke_width=1)
    c4.save(OUT_DIR / "cd_burned_playlist.png")


if __name__ == "__main__":
    make_boss_ds1_deck()
    make_boss_ds1_badge()
    make_bezel_stickers()
    make_walkman_face()
    make_walkman_lcds()
    make_minidisc_labels()
    make_earbud_detail()
    make_personal_cd_covers()
    print("PERSONAL_TEXTURES_OK", OUT_DIR)
