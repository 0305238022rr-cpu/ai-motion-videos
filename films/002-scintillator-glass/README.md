# 002 · 有机-无机杂化闪烁体玻璃（含室温磷光）

一部约 79 秒的科普动画：为什么把闪烁体做成**玻璃**（而不是晶体），以及玻璃里为什么还能有**室温磷光**（关掉紫外灯之后还继续发光）。

- 规格：1920×1080 / 24 fps / H.264（yuv420p）+ AAC 立体声
- 时长：**79.08 秒**（视觉剪辑版，`1898` 帧）
- 画面：Blender 4.2 Cycles 渲染的 3D 场景 + 代码绘制的 2D 图表/文字，**全部由脚本生成**
- 声音：AI 配音 + 素材库 BGM + 合成音效（旁白原始分轨与 BGM 未随仓库提供，见下）

成片：[Releases](https://github.com/0305238022rr-cpu/ai-motion-videos/releases) · 分镜见 `docs/storyboard.jpg`，主视觉见 `docs/preview.jpg`

---

## 先读这段：本片有两个时长，别弄混

| 版本 | 时长 | 说明 | 本仓库里有什么 |
|---|---|---|---|
| **视觉剪辑版** | 79.08 s | 按画面节奏剪的版本，也是对外发布的版本 | 成片 mp4（Releases 附件）、分镜表 `data/timeline_config.json` |
| **配音版** | 123.79 s | 人声旁白版 | 字幕 `subtitles/subtitles_v12.ass`；音频分轨（旁白/音效/BGM）留存在本地，不随仓库；**这一版的成片视频没有提供** |

为什么会有两套：**人念稿子的速度赶不上画面切换的速度**。要让旁白把话说完整，只能把一部分镜头拉长，于是成了 123.79 秒；而 79 秒那版是按画面节奏剪的。

所以：`.ass` 字幕和音频分轨的时间轴是**按 123.79 秒对齐的**，直接套到 79 秒成片上会全部错位。要复现配音版，得先按分轨重新拉长镜头（`data/timeline_config.json` 里记的是 79 秒版的每镜时长，可以当基准）。

---

## 目录结构

```
002-scintillator-glass/
├─ README.md                    本文件
├─ AGENTS.md                    给 AI 助手：依赖、安装、验证、排错
├─ requirements.txt             2D 渲染的 Python 依赖
├─ LICENSES/                    第三方素材说明（字体、BGM）
├─ assets/                      bg_opening.jpg  bg_ending.jpg（片头/片尾背景，脚本自绘叠加）
├─ subtitles/subtitles_v12.ass  完整字幕（对应 123.79 s 配音版）
├─ data/timeline_config.json    79 秒版分镜表：每镜秒数 / 帧数 / 累计起始时间
├─ docs/                        preview.jpg（主视觉）  storyboard.jpg（分镜）
├─ build/                       脚本输出目录（不入库，运行时自动创建）
└─ scripts/
   ├─ build_phase1_3d.py        2072 行 · Blender 4.2 建场：片头 3D（X 射线脉冲、荧光爆发）
   ├─ build_scene.py            1368 行 · Blender 建场：玻璃块 + 熔融淬火 + UV 激发
   ├─ 02_build_scene_opt.py     1362 行 · 上面那版的降噪/提速优化版（实际渲染用的是这个）
   ├─ 04_render_2d_animations.py 1638 行 · 4 个纯代码 2D 镜头（晶体 vs 玻璃、PL 谱、余晖衰减、Jablonski 图）
   ├─ render_phase1_2d.py       1195 行 · 片头 2 个 2D 镜头（原理图、晶/玻对比）
   ├─ gfx_common.py              602 行 · PangoCairo 绘图工具库（配色、文字、辉光、波形）
   ├─ 06_make_title_and_ending.py 263 行 · 片头标题卡与片尾参考卡
   └─ 21_slice_and_assemble_v12.py 329 行 · 配音版自动剪辑 + 三轨混音（旁白/BGM/音效）
```

## 想改什么去哪里改

| 想改的东西 | 改哪里 |
|---|---|
| 某个 2D 镜头里的文字、配色、曲线峰值 | `scripts/04_render_2d_animations.py`（按 `render_sXX_frame` 函数找） |
| 片头 3D 的相机路线、光线颜色、粒子数量 | `scripts/build_phase1_3d.py` 顶部常量区 |
| 玻璃块的材质、厚度、内含的分子/氢键网络 | `scripts/02_build_scene_opt.py` |
| 片头/片尾背景图 | `assets/bg_opening.jpg`、`assets/bg_ending.jpg`（1920×1080） |
| 每镜时长 | `data/timeline_config.json` 的 `frames_24`（24 fps），改完重渲对应镜头 |
| 字幕文案/字号/位置 | `subtitles/subtitles_v12.ass`（ASS 格式，PlayRes 1920×1080） |
| 旁白/混音 | `scripts/21_slice_and_assemble_v12.py` |

## 怎么跑

### 1) 3D 建场 → 出 .blend

```bash
# Blender 4.2 自带的 Python 跑，不需要 pip 装 bpy
blender -b -P scripts/02_build_scene_opt.py          # 产出 build/scintillator_60s.blend
blender -b -P scripts/build_phase1_3d.py             # 产出 build/phase1_3d.blend
```

### 2) 渲染 3D 镜头（Cycles，CPU 或 GPU）

```bash
blender -b build/phase1_3d.blend -o //frames/phase1_ -F PNG -a
ffmpeg -framerate 24 -i frames/phase1_%04d.png -c:v libx264 -crf 15 -pix_fmt yuv420p build/3d_clips_v5/p1_shot1.mp4
```

渲染参数（采样数、降噪、分辨率）都写在场记脚本里，可以先用 `-f 1` 渲单帧试参数。

### 3) 2D 镜头

```bash
pip install -r requirements.txt          # 需要系统有 pango / cairo 开发库
python scripts/render_phase1_2d.py       # → build/2d_clips/shot2_principle.mp4 等
python scripts/04_render_2d_animations.py # → build/2d_clips/s03_*.mp4 等 4 个
python scripts/06_make_title_and_ending.py # → 片头/片尾卡片
```

### 4) 剪辑与混音（配音版）

```bash
python scripts/21_slice_and_assemble_v12.py
```

这一步需要**自备中间产物**（仓库里没有，见下）。

## 需要自备的中间产物

`21_slice_and_assemble_v12.py` 不会凭空造片子，它读这些目录：

```
build/2d_clips/            上一步的 2D 镜头
build/3d_clips_v5/         Blender 渲染的 3D 镜头
build/foley_sfx/           音效素材
build/uploaded/            bgm.mp3 + vo_block_1..4.wav（原始旁白录音块）
build/final_scintillator_noaudio_v12.mp4   无声画面轨
```

这几个目录的内容**没有随仓库发布**：旁白是 AI 配音生成的，原始录音块和素材库 BGM 不方便再分发。想完整复现配音版，需要自己配旁白、换一首 BGM，再按 `subtitles_v12.ass` 的时间轴对齐。

## 复现状态（说实话）

| 部分 | 能直接跑吗 |
|---|---|
| 3D 建场脚本 | ✅ 可以，Blender 4.2 打开就能重建 `.blend` |
| 2D 渲染脚本 | ✅ 可以，装好 pango/cairo 与字体即可 |
| 剪辑混音脚本 | ⚠️ 需要自备中间产物（见上） |
| 旁白音频 | ❌ 生成旁白的 TTS 不在这个包里 |

## 字体

2D 文字用 PangoCairo 走系统字体，字体族名写死在 `scripts/gfx_common.py:19`：

```python
FONT_FAMILY = "MiSans, Noto Sans CJK SC"
```

- **MiSans**（小米免费商用字体）或 **Noto Sans CJK SC**（SIL OFL）装任意一个即可；两个都装时 MiSans 优先。
- 没装会退化成系统默认字体，字形和排版会和成片不一样。
- 仓库**不打包字体文件**，避免仓库体积膨胀；`LICENSES/` 里写了字体来源与许可。

## 数据说明

片中所有读数、曲线、能级图都是**示意值**：荧光主峰 ~502 nm、余晖衰减曲线、压力/剂量刻度等均为教学示意，不是实测数据。引用时请保留"示意"字样。

## 许可

- 代码：MIT（见仓库根 `LICENSE`）
- 文字与画面：CC BY 4.0，转载注明出处
- 字体、BGM 的许可见 `LICENSES/`

## 致谢

Blender 基金会（Blender 4.2 · Cycles）、Pango/cairo、ffmpeg、MiSans / Noto Sans CJK SC 字体作者。
