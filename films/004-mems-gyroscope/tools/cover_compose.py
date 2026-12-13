# 封面第二步：在 tools/cover.js 渲染出的干净画面上排标题字
#   python tools/cover_compose.py      → out/封面_16x9.jpg（1920×1080）、out/封面_3x4.jpg（1080×1440）
# 需要：Pillow、numpy（见 requirements.txt）；字体用 web/fonts 里打包好的
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, OUT = os.path.join(ROOT, 'out', 'cover_src'), os.path.join(ROOT, 'out')
SERIF = os.path.join(ROOT, 'web', 'fonts', 'NotoSerifCJKsc-Bold.otf')
SANS = os.path.join(ROOT, 'web', 'fonts', 'NotoSansCJKsc-Bold.otf')

# ---- 要改封面文字，改这里 ----
TITLE_A, TITLE_B = '不转的陀螺仪，', '怎么测出“转”？'     # 白色 + 金色两段
SUBTITLE_169 = 'MEMS 陀螺仪原理  ·  60 秒看懂'
SUBTITLE_34 = 'MEMS 陀螺仪原理'
WHITE, GOLD, GREY = (255, 255, 255), (240, 207, 138), (200, 207, 218)
QUOTES = '“”'


def shade(im, y0, y1, a1, p=1.3):
    """从 y0 到 y1 逐渐压暗，给文字垫底。p 越大，压暗得越晚。"""
    arr = np.asarray(im).astype(np.float32)
    k = np.clip((np.arange(im.size[1])[:, None] - y0) / max(1, y1 - y0), 0, 1) ** p * a1
    return Image.fromarray((arr * (1 - k[..., None])).clip(0, 255).astype(np.uint8))


def ink(ch, F):
    """字的墨迹左右边界（相对字原点）。getbbox 给的是整个字宽框，要再取一次蒙版的边界才是墨迹。"""
    l0, bb = F.getbbox(ch)[0], F.getmask(ch).getbbox()
    return (l0 + bb[0], l0 + bb[2]) if bb else (0, F.getlength(ch))


def layout(parts, F, gap):
    """把一行标题排成逐字的位置。parts = [(文字, 颜色)]。

    全角引号在字体里墨迹贴着被引的字、外侧留白，按字宽排会一边挤一边空；这里按墨迹的左右边界排，引号两侧的间隙一样大
    （和片头 s_top.js 的 titleParts() 同一个做法）。返回 [(字, x, 颜色)] 和整行墨迹的左右边界。"""
    toks, x, prev_r = [], 0.0, 0.0
    for text, col in parts:
        for ch in text:
            l, r = ink(ch, F)
            if toks and (ch in QUOTES or toks[-1][0] in QUOTES): x = prev_r + gap + l
            elif toks: x += F.getlength(toks[-1][0])
            toks.append((ch, x, col)); prev_r = x + r
    left = toks[0][1] + ink(toks[0][0], F)[0]
    return toks, left, prev_r


def put_line(im, parts, cx, y, F, gap, blur=10, strength=0.85):
    """在 im（RGBA）上画一行居中的标题：先垫一层模糊的黑影，再画字。y 是基线。"""
    toks, left, right = layout(parts, F, gap)
    x0 = cx - (left + right) / 2
    layer = Image.new('RGBA', im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(layer)
    for ch, x, col in toks: d.text((x0 + x, y), ch, font=F, fill=col + (255,), anchor='ls')
    sh = Image.new('RGBA', im.size, (0, 0, 0, 0))
    sh.putalpha(layer.split()[3].filter(ImageFilter.GaussianBlur(blur)).point(lambda v: int(v * strength)))
    im.alpha_composite(sh); im.alpha_composite(layer)


# 16:9
im = shade(Image.open(os.path.join(SRC, 'wide.png')).convert('RGB'), 560, 1080, 0.95, 1.0).convert('RGBA')
F1, F2 = ImageFont.truetype(SERIF, 104), ImageFont.truetype(SANS, 40)
put_line(im, [(TITLE_A, WHITE), (TITLE_B, GOLD)], 960, 905, F1, 18)
ImageDraw.Draw(im).text((960, 985), SUBTITLE_169, font=F2, fill=GREY, anchor='ms')
im.convert('RGB').save(os.path.join(OUT, '封面_16x9.jpg'), quality=93)

# 3:4：画面取正中 1080×1080，下面留出排字的区域
src = np.asarray(Image.open(os.path.join(SRC, 'close.png')).convert('RGB')).astype(np.float32)
if src.shape[1] != 1920:
    src = np.asarray(Image.fromarray(src.astype(np.uint8)).resize((1920, 1080), Image.LANCZOS)).astype(np.float32)
src = src[:, 420:1500]
bg = np.zeros((1440, 1080, 3), np.float32); bg[...] = (9, 11, 16)
k = np.clip((np.arange(1080) - 800) / 280, 0, 1)[:, None, None] ** 1.2
bg[0:1080] = src * (1 - k) + bg[0:1080] * k
im = Image.fromarray(bg.clip(0, 255).astype(np.uint8)).convert('RGBA')
F1, F2 = ImageFont.truetype(SERIF, 116), ImageFont.truetype(SANS, 44)
put_line(im, [(TITLE_A, WHITE)], 540, 1195, F1, 20)
put_line(im, [(TITLE_B, GOLD)], 540, 1335, F1, 20)
ImageDraw.Draw(im).text((540, 1410), SUBTITLE_34, font=F2, fill=GREY, anchor='ms')
im.convert('RGB').save(os.path.join(OUT, '封面_3x4.jpg'), quality=93)
print('已生成', os.path.join(OUT, '封面_16x9.jpg'), os.path.join(OUT, '封面_3x4.jpg'))
