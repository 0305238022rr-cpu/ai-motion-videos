# 把自己渲染的帧和“参考帧”（从交付的成片里截的）对比，确认环境装对了
#   先渲染：node tools/render.js still out/check 2.2 14 28.7 41.6 57.5
#   再对比：python3 tools/compare_ref.py            （Windows 用 python tools/compare_ref.py）
# 平均差异小于 3（灰度 0–255）就算一致；文字区域差异大，多半是字体没加载；3D 区域差异大，多半是用了 GPU=1 或别的浏览器
import glob, os, sys
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
refs = sorted(glob.glob(os.path.join(ROOT, '参考帧', 't*.jpg')))
worst, n = 0.0, 0
for ref in refs:
    name = os.path.splitext(os.path.basename(ref))[0]
    mine = os.path.join(ROOT, 'out', 'check', name + '.png')
    if not os.path.exists(mine):
        print(f'跳过 {name}：没有找到 {mine}'); continue
    a = np.asarray(Image.open(ref).convert('L').resize((960, 540)), np.float32)
    b = np.asarray(Image.open(mine).convert('L').resize((960, 540)), np.float32)
    d = float(np.abs(a - b).mean()); worst = max(worst, d); n += 1
    print(f'{name}：平均差异 {d:.2f}  {"✓" if d < 3 else "✗"}')
if not n:
    sys.exit('没有可以对比的帧，先运行：node tools/render.js still out/check 2.2 14 28.7 41.6 57.5')
print('一致' if worst < 3 else '有差异，见上面的说明')
sys.exit(0 if worst < 3 else 1)
