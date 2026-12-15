# 和“参考帧”对比，确认渲染结果和交付成片一致
#   python tools/compare_ref.py
# 先把“参考帧”里每一帧对应的时刻重新渲染一遍，再逐帧算平均差异（灰度 0–255）。每一帧都小于 3 才算通过。
# 参考帧是从交付成片里截出来的，所以差异只来自视频压缩；换浏览器版本或改用软件渲染后，差异可能变大。
import os, subprocess, sys, glob
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REF, OUT = os.path.join(ROOT, '参考帧'), os.path.join(ROOT, 'out', 'refcheck')
files = sorted(glob.glob(os.path.join(REF, 't*.jpg')), key=lambda p: float(os.path.basename(p)[1:-4]))
if not files:
    print('没有找到参考帧（参考帧/t*.jpg）'); sys.exit(1)
times = [os.path.basename(f)[1:-4] for f in files]
subprocess.run(['node', 'tools/render.js', 'still', 'out/refcheck'] + times, cwd=ROOT, check=True)
bad = 0
for f, t in zip(files, times):
    a = np.asarray(Image.open(f).convert('L'), dtype=np.float32)
    b = np.asarray(Image.open(os.path.join(OUT, f't{t}.png')).convert('L'), dtype=np.float32)
    d = float(np.abs(a - b).mean())
    print(f't{t}: 平均差异 {d:.2f}' + ('  ✗' if d >= 3 else ''))
    bad += d >= 3
print('通过：渲染结果和参考帧一致。' if not bad else f'有 {bad} 帧差异过大，见 AGENTS.md 第 3 步。')
sys.exit(1 if bad else 0)
