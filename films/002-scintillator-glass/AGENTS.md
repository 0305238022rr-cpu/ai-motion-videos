# AGENTS.md：给 AI 助手的安装、验证和运行说明

> 读者：在这台电脑上装环境、渲染和修改这部片子的 AI 助手（Claude Code、Codex 等）。
> 目标：① 装好依赖；② 用 `docs/preview.jpg` 确认渲染结果和成片一致；③ 按用户要求改并重渲。
> 项目结构、时间表、"改哪里"见 README.md。

## 0. 这个项目是什么

- 一部 **79.08 秒**、1920×1080、**24 帧/秒**的科普动画（`1898` 帧），讲有机-无机杂化闪烁体玻璃与室温磷光。
- 画面：3D 由 **Blender 4.2 + Cycles** 程序化建场后渲染；2D 图表与文字由 **PangoCairo** 逐帧绘制；合成用 **ffmpeg**。
- 没有"一次渲染到底"的入口：3D 镜头、2D 镜头、片头片尾卡片是三条独立管线，最后由 `21_slice_and_assemble_v12.py` 拼接混音。
- **两套时长**（见 README）：79.08 s 视觉剪辑版（发布的版本）/ 123.79 s 配音版（字幕与音频分轨按它对时）。改画面时先确认用户要哪一版。

## 1. 依赖清单

| 依赖 | 版本要求 | 用途 | 是否必需 |
|---|---|---|---|
| Blender | 4.2.x（**别用 5.x**，Cycles 参数和 `bpy` API 会变） | 建场 + 渲染 3D | 3D 部分必需 |
| Python | ≥ 3.9 | 跑 2D 与剪辑脚本 | 必需 |
| pycairo | ≥ 1.20 | 2D 矢量绘制 | 必需 |
| PyGObject（`gi`） | ≥ 3.42 | PangoCairo 排版 | 必需 |
| Pillow | ≥ 9 | 片头片尾背景合成 | 必需 |
| numpy | ≥ 1.23 | 混音、像素处理 | 必需 |
| ffmpeg | ≥ 4.4，带 libx264 + aac | 编码、混音、烧字幕 | 必需 |
| 字体 MiSans 或 Noto Sans CJK SC | 任意版本 | 2D 中文字形，见 `gfx_common.py:19` `FONT_FAMILY` | 必需（否则字形会变） |
| 系统 pango/cairo 开发库 | — | PyGObject 编译依赖 | 必需 |

仓库里**没有**字体文件、旁白录音、BGM——见 README「需要自备的中间产物」。

## 2. 安装

### Linux（Debian / Ubuntu，最省事的一条路）

```bash
sudo apt install -y python3-dev python3-pip pkg-config libcairo2-dev \
    libpango1.0-dev libgirepository1.0-dev libgirepository-1.0-dev \
    fonts-noto-cjk ffmpeg
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
# Blender 4.2：用官方 tar 包即可，不需要 apt 版
```

### macOS

```bash
brew install pango cairo gobject-introspection ffmpeg
# 字体：装 MiSans 或 brew install --cask font-noto-sans-cjk-sc
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
# Blender 4.2：brew install --cask blender@4.2 或官网 dmg
```

### Windows

PyGObject 在 Windows 上**用 pip 基本装不上**，推荐 MSYS2：

```powershell
# 在 MSYS2 UCRT64 终端里
pacman -S mingw-w64-ucrt-x86_64-python mingw-w64-ucrt-x86_64-python-gobject `
          mingw-w64-ucrt-x86_64-python-cairo mingw-w64-ucrt-x86_64-python-pillow `
          mingw-w64-ucrt-x86_64-python-numpy mingw-w64-ucrt-x86_64-ffmpeg
# Blender 4.2 用官方安装包（winget install BlenderFoundation.Blender 时选 4.2 版本）
# 字体把 MiSans 或思源黑体装进系统
```

只跑 Blender 部分的话，Windows 上不需要 Python 环境。

## 3. 验证（必须做）

```bash
python scripts/check_env.py        # 逐项检查，[FAIL] 的必需项全部处理掉
```

再渲一帧和成片对比：

```bash
blender -b build/phase1_3d.blend -o //test/frame_ -F PNG -f 90
```

打开 `build/test/frame_0090.png`，和 `docs/preview.jpg`（成片第 48 秒那帧，UV 关掉后的余晖）比：颜色、玻璃的通透度、荧光强度应该接近。差得多说明：
- 颜色/曝光整体偏了 → Cycles 版本或色彩管理（Filmic/AgX）设置不同；
- 玻璃发黑 → 透射材质没渲干净，采样数不够或显卡驱动问题；
- 文字变方块 → 字体没装（见依赖表最后一行）。

2D 部分：`python scripts/render_phase1_2d.py` 跑完打开 `build/2d_clips/shot2_preview.png`，中文应该是 MiSans 或 Noto 的字形。

## 4. 常用命令

| 要做的事 | 命令 | 结果 |
|---|---|---|
| 3D 建场 | `blender -b -P scripts/02_build_scene_opt.py` | `build/scintillator_60s.blend` |
| 片头 3D 建场 | `blender -b -P scripts/build_phase1_3d.py` | `build/phase1_3d.blend` |
| 渲单帧试参数 | `blender -b build/phase1_3d.blend -o //test/f_ -F PNG -f 48` | `build/test/f_0048.png` |
| 渲整段 3D | `blender -b build/phase1_3d.blend -o //frames/p1_ -F PNG -a` | PNG 序列 |
| 2D 片头镜头 | `python scripts/render_phase1_2d.py` | `build/2d_clips/shot2_principle.mp4` 等 |
| 2D 主体镜头 | `python scripts/04_render_2d_animations.py` | `build/2d_clips/s03_*.mp4` 等 4 个 |
| 片头片尾卡片 | `python scripts/06_make_title_and_ending.py` | 标题卡 / 参考卡 mp4 |
| 配音版剪辑混音 | `python scripts/21_slice_and_assemble_v12.py` | `build/final_scintillator_v12_full.mp4` |

2D 脚本会按 CPU 核数自动并行（`multiprocessing`），核越多越快。

## 5. 渲染要多久

没有精确基准（制作方当时用的是云主机 + 本地机器混跑，没留下计时）：

- **2D 镜头**：每帧不到 1 秒，4 个镜头合计几分钟量级。
- **3D 镜头（Cycles）**：每帧秒级到十几秒，取决于采样数和是否用 GPU；一共 216 帧（片头）+ 若干段，CPU 跑整段要按小时算。
- 想提速：`02_build_scene_opt.py` 里已经开了降噪和自适应采样；GPU 渲染把 `scene.cycles.device = 'GPU'` 打开（脚本里第 680 行附近），但**换了设备结果会有细微差别**，改完先渲单帧和 `docs/preview.jpg` 比。

## 6. 修改时的规则

1. 不要改画布尺寸（1920×1080）和帧率（24）——所有坐标、时长、字幕时间轴都按这两个写的。
2. 改时长要动两处：脚本里的帧数常量 + `data/timeline_config.json` 的 `frames_24`；配音版还要同步 `subtitles/subtitles_v12.ass` 与音频分轨。
3. 片中读数、曲线、能级位置都是**示意值**，改数值时保留图表标题里的"示意"字样。
4. 2D 文字改动后确认字体还在：`FONT_FAMILY = "MiSans, Noto Sans CJK SC"`；出现生僻字显示成方块时换完整版字体。
5. 改完先渲单帧或一小段给用户看，确认后再渲整段。
6. `.blend` 是脚本产物，**不要提交进仓库**（`.gitignore` 已忽略）；要留档就放 `build/` 或 Release。

## 7. 常见问题

- **`ModuleNotFoundError: No module named 'gi'`**：PyGObject 没装或系统缺 pango 开发库；Windows 上改用 MSYS2。
- **`gi.require_version('Pango', '1.0')` 报 Typelib 找不到**：`libgirepository1.0-dev` 没装，或 `gobject-introspection` 的 typelib 路径不对。
- **文字是方块或字形不对**：MiSans / Noto Sans CJK SC 没装，或 fontconfig 缓存没刷新（`fc-cache -f`）。
- **Blender 报 `AttributeError` 在 `cycles`**：用了 Blender 5.x，换回 4.2。
- **渲染出来整体偏亮/偏暗**：色彩管理视图（Filmic / AgX）不一致，改回脚本里设定的视图变换。
- **`21_slice_and_assemble_v12.py` 报找不到文件**：`build/` 下的中间产物没准备齐，看 README「需要自备的中间产物」。
- **路径里有中文导致工具报错**：拷到纯英文路径下再跑。

## 8. 已知缺口（别假装能一键复现）

1. 旁白是 AI 语音合成产物，**TTS 脚本不在这份代码里**，原始录音块也没提供。
2. `build/` 下的中间产物（3D 镜头、2D 镜头、音效、BGM）没有随仓库发布，剪辑脚本需要自备。
3. 没有像 001 那样的"参考帧 + 逐帧比对脚本"：验证靠 `docs/preview.jpg` 和肉眼看，不要声称做了自动比对。
4. 制作时的机器和版本没留下完整记录，`requirements.txt` 给的是"能跑的下限"，不是实测锁定版本。
