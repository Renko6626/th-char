"""在 Linux/macOS/Windows 上生成原创角色文字卡及中文分享图（需要 Pillow 和简体中文字体）。"""
import json
import os
import subprocess
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs/img/og"
DATA = json.loads((OUT / "og-data.json").read_text(encoding="utf-8"))
LABELS = DATA["labels"]
BY_ID = {c["id"]: c for c in DATA["chars"]}
INK, MUTED, WHITE = "#2a3050", "#5d6482", "#ffffff"
SITE_LABEL = DATA["site"] or "简体中文版 · 本地版"
RESAMPLE = Image.Resampling.LANCZOS


def font_source(bold):
    env = os.getenv("OG_FONT_BOLD" if bold else "OG_FONT")
    if env:
        return env, int(os.getenv("OG_FONT_INDEX", "0"))
    if os.name == "nt":
        return str(Path(os.environ["WINDIR"]) / "Fonts" / ("msyhbd.ttc" if bold else "msyh.ttc")), 0
    try:
        file, index = subprocess.check_output(
            ["fc-match", "-f", "%{file}\n%{index}", "Noto Sans CJK SC:style=" + ("Bold" if bold else "Regular")],
            text=True,
        ).splitlines()
        return file, int(index)
    except (FileNotFoundError, subprocess.CalledProcessError, ValueError) as exc:
        raise RuntimeError("请安装简体中文字体或设置 OG_FONT、OG_FONT_BOLD。") from exc


FONT_SOURCES = {bold: font_source(bold) for bold in (False, True)}


@lru_cache(maxsize=None)
def font(size, bold=False):
    file, index = FONT_SOURCES[bold]
    return ImageFont.truetype(file, size, index=index)


def fit(text, size, width, bold=False):
    while font(size, bold).getlength(text) > width and size > 12:
        size -= 1
    return font(size, bold)


def wrap(text, f, width):
    lines, line = [], ""
    for ch in text:
        if line and f.getlength(line + ch) > width:
            # 避免中文标点出现在下一行行首。
            if ch in "，。！？、；：）”」》":
                if len(line) > 1:
                    lines.append(line[:-1])
                    line = line[-1] + ch
                    continue
            lines.append(line)
            line = ""
        line += ch
    if line:
        lines.append(line)
    return lines


def paragraph(draw, text, x, y, width, height, size, color):
    while size >= 14:
        f = font(size)
        lines = wrap(text, f, width)
        spacing = round(size * 1.48)
        if len(lines) * spacing <= height:
            for i, line in enumerate(lines):
                draw.text((x, y + i * spacing), line, fill=color, font=f, anchor="lt")
            return
        size -= 1
    raise ValueError(f"文字无法放入分享图：{text[:30]}")


def portrait(id, size):
    # 公开版只生成原创文字卡片，不需要或读取原版插画。
    c = BY_ID[id]
    scale = 2
    w, h = 200 * scale, 250 * scale
    image = Image.new("RGBA", (w, h), c["soft"])
    d = ImageDraw.Draw(image)
    color = c["color"]
    d.rounded_rectangle((10, 10, w - 11, h - 11), 24, outline=color, width=3)
    d.ellipse((100, 34, 300, 234), outline=color, width=3)
    d.ellipse((122, 56, 278, 212), fill=color)
    short = c["name"][:2]
    d.text((200, 134), short, font=fit(short, 64, 138, True), fill=WHITE, anchor="mm")
    d.text((200, 270), c["mbti"], font=font(46, True), fill=color, anchor="mm")
    lines = wrap(c["name"], font(30, True), w - 64)
    for i, line in enumerate(lines):
        d.text((200, 330 + 38 * i), line, font=font(30, True), fill=INK, anchor="mm")
    d.text((200, 455), "角色 · 性格", font=font(22), fill=MUTED, anchor="mm")
    return ImageOps.contain(image, size, RESAMPLE)


def paste_center(canvas, img, center):
    canvas.paste(img, (round(center[0] - img.width / 2), round(center[1] - img.height / 2)), img)


def pill(draw, text, x, y, f, fill, color, outline=None, height=42):
    width = round(f.getlength(text)) + 30
    draw.rounded_rectangle((x, y, x + width, y + height), height // 2, fill=fill, outline=outline, width=2)
    draw.text((x + width / 2, y + height / 2), text, font=f, fill=color, anchor="mm")
    return width


def card(c, detailed=False):
    height = 900 if detailed else 630
    image = Image.new("RGB", (1200, height), c["soft"])
    d = ImageDraw.Draw(image)
    color = c["color"]
    d.rectangle((0, 0, 1200, 14), fill=color)
    d.rounded_rectangle((56, 50, 496, 580), 28, fill=WHITE, outline=color, width=4)
    paste_center(image, portrait(c["id"], (400, 500)), (276, 315))
    x, right = 540, 1144
    d.text((x, 56), LABELS["title"], font=font(26, True), fill=color, anchor="lt")
    d.text((x, 100), LABELS["pre"], font=font(28), fill=MUTED, anchor="lt")
    d.text((x, 145), c["name"], font=fit(c["name"], 68, right - x, True), fill=INK, anchor="lt")
    badge_width = pill(d, c["mbti"], x, 236, font(30, True), color, WHITE, height=50)
    label_x = x + badge_width + 14
    d.text((label_x, 261), c["typeName"], font=fit(c["typeName"], 30, right - label_x, True), fill=color, anchor="lm")
    d.text((x, 308), c["catch"], font=fit(c["catch"], 36, right - x, True), fill=color, anchor="lt")
    tx, ty = x, 370
    for trait in c["traits"]:
        f = fit(trait, 24, right - x - 30, True)
        width = round(f.getlength(trait)) + 30
        if tx + width > right:
            tx, ty = x, ty + 52
        tx += pill(d, trait, tx, ty, f, WHITE, color, color) + 10
    if ty + 42 > 476:
        raise ValueError(f"特质标签超出可用空间：{c['id']}")
    if detailed:
        d.rounded_rectangle((56, 612, 1144, 842), 22, fill=WHITE, outline=color, width=2)
        paragraph(d, c["desc"], 80, 630, 1040, 146, 25, INK)
        paragraph(d, f"{c['mbti']} {c['typeName']}：{c['typeBlurb']}", 80, 782, 1040, 48, 21, MUTED)
    d.text((56, height - 25), LABELS["credit"], font=font(20), fill=MUTED, anchor="lm")
    d.text((600, height - 25), SITE_LABEL, font=fit(SITE_LABEL, 22, 580), fill=MUTED, anchor="mm")
    return image


def stamp(image):
    layer = Image.new("RGBA", (440, 104))
    d = ImageDraw.Draw(layer)
    d.rounded_rectangle((4, 7, 433, 95), 14, fill=(0, 0, 0, 55))
    d.rounded_rectangle((4, 3, 433, 91), 14, fill="#c1121f")
    d.rounded_rectangle((11, 10, 426, 84), 10, outline="#ffe08a", width=3)
    d.text((219, 33), LABELS["stampTitle"], font=font(30, True), fill=WHITE, anchor="mm")
    d.text((219, 65), LABELS["stampSub"], font=fit(LABELS["stampSub"], 20, 398, True), fill=WHITE, anchor="mm")
    paste_center(image, layer.rotate(4, resample=Image.Resampling.BICUBIC, expand=True), (922, 527))


def save(image, name):
    image.save(OUT / f"{name}.jpg", quality=86, optimize=True)


def site_card():
    image = Image.new("RGB", (1200, 630), "#f3ebe0")
    d = ImageDraw.Draw(image)
    for y in range(14, 630, 28):
        for x in range(14, 1200, 28):
            d.ellipse((x, y, x + 3, y + 3), fill="#dfd7cb")
    d.rounded_rectangle((36, 44, 1164, 602), 28, fill="#e6ded4")
    d.rounded_rectangle((36, 36, 1164, 594), 28, fill=WHITE, outline="#e4d9c6", width=2)
    d.rounded_rectangle((36, 36, 54, 594), 9, fill="#cf2f6b")
    d.text((1120, 52), str(len(DATA["chars"])), font=font(190, True), fill=WHITE, stroke_width=2, stroke_fill="#f4d6e2", anchor="rt")
    w = pill(d, LABELS["siteEyebrow"], 92, 70, font(22, True), "#cf2f6b", WHITE, height=40)
    d.text((92 + w + 16, 90), LABELS["siteMeta"], font=font(24), fill=MUTED, anchor="lm")
    d.text((92, 132), LABELS["siteTitle"], font=fit(LABELS["siteTitle"], 92, 1016, True), fill=INK, anchor="lt")
    d.text((92, 245), LABELS["siteSub"], font=font(34, True), fill="#cf2f6b", anchor="lt")
    ids = ["reimu", "marisa", "sakuya", "youmu", "sanae", "koishi", "nue", "flandre"]
    for i, (id, tilt) in enumerate(zip(ids, [6, -4, 3, -5, 5, -3, 4, -6])):
        panel = Image.new("RGBA", (132, 164))
        pd = ImageDraw.Draw(panel)
        pd.rounded_rectangle((4, 4, 128, 160), 16, fill=WHITE, outline="#e4d9c6", width=2)
        paste_center(panel, portrait(id, (116, 148)), (66, 82))
        paste_center(image, panel.rotate(tilt, Image.Resampling.BICUBIC, expand=True), (145 + 130 * i, 392 + 14 * (i % 2)))
    d.text((92, 550), SITE_LABEL, font=fit(SITE_LABEL, 22, 640), fill=MUTED, anchor="lm")
    d.text((1108, 534), LABELS["credit"], font=font(20), fill=MUTED, anchor="rm")
    d.text((1108, 562), LABELS["credit2"], font=font(20), fill=MUTED, anchor="rm")
    save(image, "site")


if __name__ == "__main__":
    chars_dir = ROOT / "docs/img/chars"
    chars_dir.mkdir(parents=True, exist_ok=True)
    for c in DATA["chars"]:
        portrait(c["id"], (200, 250)).convert("RGB").save(chars_dir / f"{c['id']}.webp", quality=88)
        simple = card(c)
        save(simple, c["id"])
        stamp(simple)
        save(simple, c["id"] + "-q")
        save(card(c, detailed=True), c["id"] + "-full")
    site_card()
    print(f"已生成 {len(DATA['chars']) * 3 + 1} 张中文分享图。")
