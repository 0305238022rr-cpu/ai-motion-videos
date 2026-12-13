# AGENTS.md：给 AI 助手的安装、验证和运行说明

> 读者：负责在这台电脑上装环境、渲染和修改这部视频的 AI 助手（Claude Code、Codex 等）。
> 目标：① 装好下面的依赖；② 用“参考帧”确认渲染结果和交付的成片一致（本机已确认，换电脑才需要）；③ 按用户的要求修改并重新渲染。
> 项目结构、全片时间表和“改哪里”见 README.md。

## 0. 这个项目是什么

- 一部 60 秒、1920×1080、60 帧/秒的科普动画《MEMS 陀螺仪原理》，共 3600 帧。
- 画面：`web/main.js` 和 `web/src/` 里的镜头文件用 three.js r170（3D）+ Canvas 2D（文字、图表）逐帧画出。每一帧只由时间决定：`window.renderFrame(t)`，第 n 帧对应 t = n / 60 秒。
- 观感是「单光源 · 金属」（`web/src/look.js`）：一块柔光箱 + 一盏主光 + 带倒影的深色亮面地板；版式在 `web/src/ui.js`、`web/src/hud.js`。上一部《MEMS 加速度计原理》的摄影棚环境和带样式的 2D 组件（读数面板、图表、标注）这一部没有用。
- 声音：`tools/audio.py` 用 numpy / scipy 合成配乐和音效，输出 `audio/mix.wav` 和 `audio/events.json`。包里已经有现成的，不改声音就不用运行。
- 渲染流程：`tools/render.js` 自己起一个本地静态服务器 → Playwright 打开无头 Chromium → 逐帧调用 `renderFrame` 并截图（PNG，无损）→ 通过管道交给 ffmpeg，转成 BT.709、有限范围的 yuv420p 并编码成 H.264 → 最后配上 `audio/mix.wav`。
- 不需要联网素材：three.js、字体、音轨都已经打包在项目里。联网只用于安装下面的依赖。

## 1. 依赖清单

| 依赖 | 版本要求 | 制作方用的版本 | 用途 | 是否必需 |
|---|---|---|---|---|
| Node.js | ≥ 18（建议 20 或 22 LTS） | 24.21.0 | 运行渲染脚本 | 必需 |
| npm 包 `playwright` | 1.63.0（package.json 里已锁定） | 1.63.0 | 控制无头 Chromium | 必需 |
| Chromium | `npx playwright install chromium` 装的版本 | 153.0.8010.12（playwright 自带） | 运行 WebGL2 画面 | 必需 |
| ffmpeg（要带 libx264 和 aac 编码器） | ≥ 4.4 | 9.1-essentials | 编码视频、合成音轨，`audio.py` 也用它做响度标准化 | 必需 |
| Python | ≥ 3.9 | 3.12.15 | 重新生成声音、给封面排字、对比参考帧 | 只有这三件事需要 |
| numpy / scipy / Pillow | 见 `requirements.txt` | 2.5.4 / 1.18.1 / 12.3.0 | 同上 | 同上 |
| three.js r170 | 已打包在 `web/lib`，不要升级（新版本接口有变化） | r170 | 3D | 已包含 |
| 字体 | 已打包在 `web/fonts`，由 `web/index.html` 的 @font-face 加载 | Noto Sans / Serif CJK SC、DejaVu Sans Mono | 中文和等宽数字 | 已包含，不用安装到系统 |

## 2. 安装

在项目文件夹（有 package.json 的这一层）里执行。Python 那几行只有改声音、做封面、对比参考帧时需要；建议装在项目自己的虚拟环境 `.venv` 里（Homebrew 和较新的 Ubuntu 不允许直接全局 `pip install`）。

### macOS

```bash
# 没有 Homebrew 的先装：https://brew.sh
brew install node ffmpeg python
npm install
npx playwright install chromium
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### Windows（PowerShell）

```powershell
winget install OpenJS.NodeJS.LTS
winget install Gyan.FFmpeg
winget install Python.Python.3.12
# 装完关掉再重新打开 PowerShell，让 PATH 生效
npm install
npx playwright install chromium
python -m pip install -r requirements.txt
```

Windows 上下面所有 `python3` 都换成 `python`。

### Linux（Debian / Ubuntu）

```bash
# 系统自带的 nodejs 可能低于 18；低于 18 请用 nvm 或 NodeSource 装新版
sudo apt install -y nodejs npm ffmpeg python3-venv
npm install
npx playwright install --with-deps chromium
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

用了虚拟环境的，以后每次开新终端先 `source .venv/bin/activate`，再运行下面的 `python3 ...` 命令。`npm run check` 会自动找到 `.venv`。

## 3. 验证（必须做）

> 这一节是「这份源码在你机器上能不能渲出同一部片」的唯一证据：装好环境后先跑一遍，两个检查都过了再动代码。升级了 Node / ffmpeg / Python / Playwright，或者改了 `render.js` 的编码参数、浏览器启动参数，也要重跑。

```bash
npm run check                 # 逐项检查依赖，✗ 的必需项全部处理掉才算装好
node tools/font_coverage.js   # 检查源码里用到的字符都在打包的字体里
python3 tools/compare_ref.py  # 重新渲染 9 帧，和“参考帧”（从交付成片里截的）对比
```

- `compare_ref.py` 逐帧算平均差异（灰度 0–255），每一帧都小于 3 才算通过。制作方在 `PR=1.5`、显卡渲染下测得 1.73–2.03；本仓库收录时（2026-12-13，Windows、显卡渲染、`PR=1.5`）重渲这 9 帧实测 **1.73–2.03，9 帧全过，共 12 秒**。差异里有一部分来自画面上那层静态颗粒被压缩吃掉。
- 交付成片是用显卡渲染（默认）、`PR=1.5`（1.5 倍超采样）、4 路并行渲出来的。对比前请设好同样的环境变量 `PR=1.5`（Windows PowerShell：`$env:PR='1.5'`），并且不要设 `SOFT`；这样差异只来自视频压缩。
- 换浏览器版本或改用软件渲染（`SOFT=1`）后，差异可能变大。制作方用的是 playwright 1.63.0 自带的 Chromium 153.0.8010.12。
- 文字区域差异大：字体没加载上，检查 `web/fonts` 和 `web/index.html` 里的 @font-face。
- 声音也能复现：制作方核对过，`python3 tools/audio.py` 重新生成的 `audio/mix.wav` 和包里的逐位相同。本仓库收录时复核了一遍，SHA-256 完全一致（`A6AF52F0…65288E`），耗时约 6 秒。
- `node tools/render.js film out/clip.mp4 --from 44 --to 46` 这条链路（渲染 → 截图 → 编码 → 配音）在收录时也实跑过，输出能被 ffprobe 正确识别为 1920×1080 / 60 fps / AAC 立体声。
- 整片重渲（收录时实跑）：`PR=1.5` + `--jobs 4`，3600 帧用 **10.8 分钟**（648 秒），输出 77,900,099 字节；交付成片是 77,832,343 字节，差 0.09%（编码器线程的舍入），同一时刻抽 12 帧对比平均差异 **0.00–0.82**（门槛 3，均值 0.19）。

## 4. 常用命令

| 要做的事 | 命令 | 结果 |
|---|---|---|
| 在浏览器里预览、拖进度条 | `node tools/render.js preview` | 打印一个网址，用浏览器打开；空格播放，← → 走一帧，Shift+← → 走一秒；网址加 `&t=12.5` 从第 12.5 秒开始 |
| 导出几张单帧看效果 | `node tools/render.js still out/look 13.5 41.6` | `out/look/t13.50.png`、`out/look/t41.60.png` |
| 只看一个镜头（不带字幕和转场） | `$env:PAGE='web/test.html?shot=s_drone'; $env:PR='1.5'; node tools/render.js still out/look 48.7` | 只画 `s_drone.js`；秒数是成片里的绝对秒数 |
| 渲染一段带声音的片段 | `node tools/render.js film out/clip.mp4 --from 40 --to 50` | 第 40–50 秒，含声音 |
| 渲染完整成片 | `$env:PR='1.5'; node tools/render.js film out/film.mp4 --jobs 4` | 60 秒成片：H.264（CRF 15）+ AAC 256k。macOS / Linux：`PR=1.5 node tools/render.js film out/film.mp4 --jobs 4` |
| 重新生成声音 | `python tools/audio.py` | 覆盖 `audio/mix.wav`，响度自动标准化到约 −14 LUFS；同时写出 `audio/events.json` |
| 重新做封面 | `node tools/cover.js`，然后 `python tools/cover_compose.py` | `out/封面_16x9.jpg`、`out/封面_3x4.jpg` |
| 和参考帧对比 | `$env:PR='1.5'; python tools/compare_ref.py` | 9 帧的平均差异，门槛 3 |

`film` 默认分 4 段并行（软件渲染时是 CPU 核数的一半），可以用 `--jobs N` 指定。

可选环境变量：`PR=1.5`（抗锯齿更好，慢一些；交付版用的就是它）、`SOFT=1`（强制软件渲染，结果可能和参考帧略有差别）、`CHROME=浏览器路径`、`PAGE=页面路径`（默认 `web/index.html`，单镜头测试用 `web/test.html?shot=…`）、`PORT=端口`（预览用）。

## 5. 渲染要多久

- 用显卡（NVIDIA GeForce RTX 5060）、`PR=1.5`、4 路并行：整片 3600 帧实测 **10.8 分钟（648 秒）**，单路约 0.55–0.70 秒/帧；2 秒的片段约 0.5 分钟。软件渲染（`SOFT=1`）没有实测，预计慢很多。
- 只改了某一段时，先用 `--from / --to` 渲染那一段带声音的片段给用户确认，确认后再渲染完整成片。

## 6. 修改时的规则

1. 不要改画布尺寸（1920×1080）、帧率（60）和 three.js 版本，所有坐标和镜头都按这些写的。
2. 画面时间点改了（例如 Ω 跳变从 17 秒挪到 18 秒），要在 `tools/audio.py` 的音效部分把对应的声音挪到同一时间，再运行 `python tools/audio.py`。配乐是 120 拍/分（一拍 0.5 秒），画面动作尽量落在 0.5 秒的格子上。
3. 字幕停留时间至少“字数 ÷ 4 + 1.2 秒”；换镜头后约 1 秒再出新文字（这是制作方和客户定下的规则）。应用段（43–55 秒）不放字幕，只用左上角标题。
4. 片中读数（角速度、位移、电容、偏航角速度等）都是示意值，改数值时保留画面上的“示意”等字样。
5. 文字里的下标统一写成 `_{…}`（如 `x_{d}`、`ω_{x}`），不要用 Unicode 下标字符（字体里没有）。等宽字体 `MONO` 的字体栈是 DejaVu Sans Mono → Noto Sans CJK SC，等宽文字里的中文会回退到黑体。
6. 改完文字后运行 `node tools/font_coverage.js`。新文字里有字体没收录的生僻字时，到 https://github.com/notofonts/noto-cjk 下载完整的 Noto Sans CJK SC / Noto Serif CJK SC，用同样的文件名替换即可。
7. 改完先导出几张单帧或渲一小段给用户看，确认后再渲整片。
8. 颗粒是静态的（`look.js` 的 `filmGrain`）：不要改成每帧换一个偏移。静帧上看不出区别，但成片会从约 78 MB 变成约 390 MB。

## 7. 常见问题

- **页面出错 / WebGL2 不可用**：`npx playwright install chromium` 重装浏览器；或者设置 `CHROME` 指向本机的 Chrome；或者试 `SOFT=1`。
- **找不到 ffmpeg / 缺 libx264**：安装完整版 ffmpeg，并确认在终端里能直接运行 `ffmpeg -version`。
- **pip 报 externally-managed-environment**：按第 2 步用虚拟环境 `.venv`。
- **Windows 上 `python3` 不存在或弹出应用商店**：用 `python`。
- **路径里有中文导致某个工具报错**：把项目文件夹改成纯英文名再试。
- **渲染到一半中断**：每一帧只由时间决定，用 `--from / --to` 重渲没完成的那几秒，再用 ffmpeg 拼接即可。
- **ffprobe 显示 color_primaries / color_transfer 是 unknown**：旧版 ffmpeg 的现象；`render.js` 已用 `h264_metadata` 补写，ffmpeg 9.1 实测三项都是 bt709。
- **金属面整片过曝发白**（拉丝钢正对柔光箱的反射方向）：调粗糙度没用。three.js r170 里材质用场景环境时 `material.envMapIntensity` 不生效，要先给这个材质指定 `material.envMap = ENV1`（`look.js` 导出），再设 `envMapIntensity`；见 `s_end.js` 的 `build()`。
- **成片有几百 MB**：颗粒每帧都在变。`look.js` 的 `filmGrain` 里 `ox` / `oy` 应该是 0。
- **片名里引号和相邻的字叠在一起，或者引号旁边空一大块**：全角引号要按墨迹边界排，不能按字宽；见 `s_top.js` 的 `titleParts()` 和 `tools/cover_compose.py` 的 `layout()`。
- **2D 标注压在 3D 物体上**：标注按 3D 点投影到屏幕后直接画，不做遮挡；标注点离物体边缘要留够余量。
