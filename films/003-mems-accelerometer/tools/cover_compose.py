# 封面第二步：在 tools/cover.js 渲染出的干净画面上排标题字
#   python tools/cover_compose.py      → out/封面_16x9.jpg（1920×1080）、out/封面_3x4.jpg（1080×1440）
# 需要：Pillow、numpy（见 requirements.txt）；字体用 web/fonts 里打包好的
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, OUT = os.path.join(ROOT, 'out', 'cover_src'), os.path.join(ROOT, 'out')
SERIF = os.path.join(ROOT, 'web', 'fonts', 'NotoSerifCJKsc-Bold.otf')
SANS = os.path.join(ROOT, 'web', 'fonts', 'NotoSansCJKsc-Bold.otf')

# ---- 要改封面文字，改这里 ----
TITLE_A, TITLE_B = '一颗芯片，', '怎么感觉到“动”？'     # 白色 + 金色两段
SUBTITLE_169 = 'MEMS 加速度计原理  ·  60 秒看懂'
SUBTITLE_34 = 'MEMS 加速度计原理'
WHITE, GOLD, GREY = (255, 255, 255), (240, 207, 138), (200, 207, 218)


def shade(im, y0, y1, a1):
    """从 y0 到 y1 逐渐压暗，给文字垫底。"""
    arr = np.asarray(im).astype(np.float32)
    k = np.clip((np.arange(im.size[1])[:, None] - y0) / max(1, y1 - y0), 0, 1) ** 1.3 * a1
    return Image.fromarray((arr * (1 - k[..., None])).clip(0, 255).astype(np.uint8))


# 16:9
im = shade(Image.open(os.path.join(SRC, 'wide.png')).convert('RGB'), 640, 1080, 0.9)
d = ImageDraw.Draw(im)
F1, F2 = ImageFont.truetype(SERIF, 104), ImageFont.truetype(SANS, 40)
wa, wb = d.textlength(TITLE_A, font=F1), d.textlength(TITLE_B, font=F1)
x0 = (1920 - wa - wb) / 2
d.text((x0, 905), TITLE_A, font=F1, fill=WHITE, anchor='ls')
d.text((x0 + wa, 905), TITLE_B, font=F1, fill=GOLD, anchor='ls')
d.text((960, 985), SUBTITLE_169, font=F2, fill=GREY, anchor='ms')
im.save(os.path.join(OUT, '封面_16x9.jpg'), quality=93)

# 3:4：画面取正中 1080×1080，下面留出排字的区域
src = np.asarray(Image.open(os.path.join(SRC, 'close.png')).convert('RGB')).astype(np.float32)
if src.shape[1] != 1920:
    src = np.asarray(Image.fromarray(src.astype(np.uint8)).resize((1920, 1080), Image.LANCZOS)).astype(np.float32)
src = src[:, 420:1500]
bg = np.zeros((1440, 1080, 3), np.float32); bg[...] = (9, 11, 16)
k = np.clip((np.arange(1080) - 800) / 280, 0, 1)[:, None, None] ** 1.2
bg[30:1110] = src * (1 - k) + bg[30:1110] * k
im = Image.fromarray(bg.clip(0, 255).astype(np.uint8)); d = ImageDraw.Draw(im)
F1, F2 = ImageFont.truetype(SERIF, 116), ImageFont.truetype(SANS, 44)
d.text((540, 1195), TITLE_A, font=F1, fill=WHITE, anchor='ms')
d.text((540, 1335), TITLE_B, font=F1, fill=GOLD, anchor='ms')
d.text((540, 1410), SUBTITLE_34, font=F2, fill=GREY, anchor='ms')
im.save(os.path.join(OUT, '封面_3x4.jpg'), quality=93)
print('已生成', os.path.join(OUT, '封面_16x9.jpg'), os.path.join(OUT, '封面_3x4.jpg'))
