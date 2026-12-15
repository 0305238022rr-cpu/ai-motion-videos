# AGENTS.md：给 AI 助手的安装、验证和运行说明

> 读者：负责在这台电脑上装环境、渲染和修改这部视频的 AI 助手（Claude Code、Codex 等）。
> 目标：① 装好下面的依赖；② 换电脑后确认渲染结果和交付的成片一致；③ 按用户的要求修改并重新渲染。
> 项目结构、全片时间表和“改哪里”见 README.md。

## 0. 这个项目是什么

- 一部 60 秒、1920×1080、60 帧/秒的科普动画《霍尔效应磁传感器》，共 3600 帧。
- 画面：`web/main.js` 和 `web/src/` 里的镜头文件用 three.js r170（3D）+ Canvas 2D（文字、图表）逐帧画出。每一帧只由时间决定：`window.renderFrame(t)`，第 n 帧对应 t = n / 60 秒。
- 观感是「暗场 · 磁感线」（`web/src/look.js`）：近黑环境里一块偏暗的柔光箱 + 一盏冷白主光 + 哑光深灰台面；画面的主要亮度来自自发光元素（青色磁感线、金色电子、红色读数）。版式在 `web/src/ui.js`、`web/src/hud.js`。前两部《MEMS 加速度计原理》的摄影棚环境、《MEMS 陀螺仪原理》的单光源 · 金属环境和带样式的 2D 组件（读数面板、图表、标注）这一部没有用。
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

> 本机（制作这部片子的这台电脑，2026-12-15 验证过）已经装好：不需要重装，也不要重复跑 `npm install` / `npx playwright install`，直接看第 4 节「常用命令」。下面的步骤在换电脑、升级依赖或环境坏掉时才用。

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

> 这一节是「这份源码在你机器上能不能渲出同一部片」的唯一证据：装好环境后先跑一遍，检查都过了再动代码。换了电脑或重装系统、升级了 Node / ffmpeg / Python / Playwright，或者改了 `render.js` 的编码参数、浏览器启动参数，也要重跑。本仓库收录时已经实跑过一遍（结果见下面各项）。

```bash
npm run check                 # 逐项检查依赖，✗ 的必需项全部处理掉才算装好
node tools/font_coverage.js   # 检查源码里用到的字符都在打包的字体里
python3 tools/compare_ref.py  # 重新渲染 9 帧，和“参考帧”（从交付成片里截的）对比
```

- `compare_ref.py` 逐帧算平均差异（灰度 0–255），每一帧都小于 3 才算通过。`参考帧/` 里是 9 张从交付成片 v1.1.0 里截的帧（`t2.40.jpg`、`t11.50.jpg`、`t16.60.jpg`、`t26.40.jpg`、`t30.00.jpg`、`t38.00.jpg`、`t45.00.jpg`、`t51.00.jpg`、`t56.50.jpg`），覆盖 8 个段落。想换别的时刻：`ffmpeg -v error -y -ss 12.5 -i out/film.mp4 -frames:v 1 -q:v 2 参考帧/t12.50.jpg`（文件名 `t<秒>.jpg`），再运行上面的命令。
- 本仓库收录时（2026-12-15，Windows、显卡渲染、`PR=1.5`）重渲这 9 帧实测 **1.89–2.47，9 帧全过，共 8.5 秒**。
- 交付成片是用显卡渲染（默认）、`PR=1.5`（1.5 倍超采样）、4 路并行渲出来的。对比前请设好同样的环境变量 `PR=1.5`（Windows PowerShell：`$env:PR='1.5'`），并且不要设 `SOFT`；这样差异只来自视频压缩。
- 换浏览器版本或改用软件渲染（`SOFT=1`）后，差异可能变大。制作方用的是 playwright 1.63.0 自带的 Chromium 153.0.8010.12。
- 文字区域差异大：字体没加载上，检查 `web/fonts` 和 `web/index.html` 里的 @font-face。
- 字体覆盖：`node tools/font_coverage.js` 通过（源码里 190 个非 ASCII 字符全部在打包的字体里）。
- 声音：制作方核对过，`python3 tools/audio.py` 重新生成的 `audio/mix.wav` 和包里的逐位相同（SHA-256 一致）。本仓库收录时复核了一遍，SHA-256 完全一致（`707B37B6…C3285AFFE`），耗时约 9 秒。
- 整片重渲（收录时实跑）：`PR=1.5` + `--jobs 4`，3600 帧用 **9.2 分钟**，输出 68,521,839 字节；交付成片是 68,397,416 字节，差 0.18%（编码器线程的舍入），同一时刻抽 12 帧对比平均差异 **0.00–1.41**（均值 0.64，门槛 3）。

## 4. 常用命令

| 要做的事 | 命令 | 结果 |
|---|---|---|
| 在浏览器里预览、拖进度条 | `node tools/render.js preview` | 打印一个网址，用浏览器打开；空格播放，← → 走一帧，Shift+← → 走一秒；网址加 `&t=12.5` 从第 12.5 秒开始 |
| 导出几张单帧看效果 | `node tools/render.js still out/look 2.5 45.0` | `out/look/t2.50.png`、`out/look/t45.00.png` |
| 只看一个镜头（不带字幕和转场） | `$env:PAGE='web/test.html?shot=s_curr'; $env:PR='1.5'; node tools/render.js still out/look 45.0` | 只画 `s_curr.js`；秒数是成片里的绝对秒数 |
| 渲染一段带声音的片段 | `node tools/render.js film out/clip.mp4 --from 40 --to 50` | 第 40–50 秒，含声音 |
| 渲染完整成片 | `$env:PR='1.5'; node tools/render.js film out/film.mp4 --jobs 4` | 60 秒成片：H.264（CRF 15）+ AAC 256k。macOS / Linux：`PR=1.5 node tools/render.js film out/film.mp4 --jobs 4` |
| 重新生成声音 | `python tools/audio.py` | 覆盖 `audio/mix.wav`，响度自动标准化到约 −14 LUFS；同时写出 `audio/events.json` |
| 重新做封面 | `node tools/cover.js`，然后 `python tools/cover_compose.py` | `out/封面_16x9.jpg`、`out/封面_3x4.jpg` |
| 和参考帧对比 | `$env:PR='1.5'; python tools/compare_ref.py` | 9 帧的平均差异，门槛 3 |

`film` 默认分 4 段并行（软件渲染时是 CPU 核数的一半），可以用 `--jobs N` 指定。

可选环境变量：`PR=1.5`（抗锯齿更好，慢一些；交付版用的就是它）、`SOFT=1`（强制软件渲染，结果可能和参考帧略有差别）、`CHROME=浏览器路径`、`PAGE=页面路径`（默认 `web/index.html`，单镜头测试用 `web/test.html?shot=…`）、`PORT=端口`（预览用）。

## 5. 渲染要多久

- 用显卡（NVIDIA GeForce RTX 5060）、`PR=1.5`、4 路并行：整片 3600 帧实测 **9.2 分钟**（单路约 0.47–0.58 秒/帧）；单帧约 1 秒（含启动十几秒）。软件渲染（`SOFT=1`）没有实测，预计慢很多。
- 改完出单帧给用户看，确认后直接渲染完整成片；不渲片段确认，不把整片拆成多段分别确认。

## 6. 修改时的规则

1. 不要改画布尺寸（1920×1080）、帧率（60）和 three.js 版本，所有坐标和镜头都按这些写的。
2. 画面时间点改了（例如电流从 44.0 秒开始升到 200 A 改成 44.5 秒），要在 `tools/audio.py` 的音效部分把对应的声音挪到同一时间，再运行 `python tools/audio.py`。配乐是 120 拍/分（一拍 0.5 秒），画面动作尽量落在 0.5 秒的格子上。
3. 字幕停留时间至少“字数 ÷ 4 + 1.2 秒”；换镜头后约 1 秒再出新文字（这是制作方和客户定下的规则）。钩子、对比（24–27.5 秒）、应用（34.5–54.5 秒）、收尾不放字幕，只用左上角标题和标注。
4. 片中读数（磁场、霍尔电压、电流、角度等）都是示意值，改数值时保留画面上的“示意”等字样。
5. 文字里的下标统一写成 `_{…}`（如 `V_{H}`、`B_{x}`），不要用 Unicode 下标字符（字体里没有）。等宽字体 `MONO` 的字体栈是 DejaVu Sans Mono → Noto Sans CJK SC，等宽文字里的中文会回退到黑体。
6. 改完文字后运行 `node tools/font_coverage.js`。新文字里有字体没收录的生僻字时，到 https://github.com/notofonts/noto-cjk 下载完整的 Noto Sans CJK SC / Noto Serif CJK SC，用同样的文件名替换即可。
7. 改完先导出几张单帧给用户看，确认后直接渲整片；不渲片段确认。
8. 颗粒是静态的（`look.js` 的 `filmGrain`）：不要改成每帧换一个偏移。静帧上看不出区别，但成片会从几十 MB 变成几百 MB。
9. 3D 演示是主角，曲线只是辅助：8 个镜头里 7 个有曲线（钩子、原理、对比、芯片、电机、电流、角度），收尾不放。曲线放在 3D 主体旁边的空处，位置和大小按每个镜头的构图定，不套固定版位。

## 7. 常见问题

- **页面出错 / WebGL2 不可用**：`npx playwright install chromium` 重装浏览器；或者设置 `CHROME` 指向本机的 Chrome；或者试 `SOFT=1`。
- **找不到 ffmpeg / 缺 libx264**：安装完整版 ffmpeg，并确认在终端里能直接运行 `ffmpeg -version`。
- **pip 报 externally-managed-environment**：按第 2 步用虚拟环境 `.venv`。
- **Windows 上 `python3` 不存在或弹出应用商店**：用 `python`。
- **路径里有中文导致某个工具报错**：把项目文件夹改成纯英文名再试。
- **渲染到一半中断**：每一帧只由时间决定，用 `--from / --to` 重渲没完成的那几秒，再用 ffmpeg 拼接即可。
- **ffprobe 显示 color_primaries / color_transfer 是 unknown**：旧版 ffmpeg 的现象；`render.js` 已用 `h264_metadata` 补写，ffmpeg 9.1 实测三项都是 bt709。
- **金属面整片过曝发白**：金属正对柔光箱的反射方向会整面发白，调粗糙度没用。three.js r170 里材质用场景环境时 `material.envMapIntensity` 不生效，要先给这个材质指定 `material.envMap = ENV1`（`look.js` 导出），再设 `envMapIntensity`；见 `models/currentsense.js` 的母排、`s_princ.js` 的铜片。
- **离主光光斑远的物体是黑的**：主光是一盏聚光灯，光斑半径约是 `aim(L, distance)` 里 distance 的 0.16 倍。镜头里两个物体离得远时，要把 `L.key.angle` 放宽，并把 `aim` 的目标移到两者中点；见 `s_princ.js` 的对比段。
- **透明物体被盖掉**：半透明薄片、里面的电子、磁感线都是透明物体。薄片不写深度、先画；电子和磁感线加色混合、后画。画在不透明薄片顶面上的电子要关掉深度测试，否则光点的下半边会被薄片挡掉。
- **磁感线和芯片、磁铁像在两个图层**：不透明封装（`models/chip.js`，在透明队列里，`renderOrder` 10）排在磁感线之后画，会把芯片前面的线也盖掉。磁感线要排在封装之后画（角度镜头 `models/anglesense.js`），靠深度测试决定线在前面还是后面。
- **不透明物体挡住了穿过它的磁感线**：把它的材质设成 `depthWrite = false`，线段就画得上来（对比段的铜片）；外观不变，线在它下面的一段由 `fieldLineMat` 的 `inside` 调暗。
- **零件叠在原点或埋进别的零件**：`chamferBox(x0, x1, y0, y1, z0, z1, …)` 的几何在 x / y / z 三个方向都以中心为原点，x 或 z 范围不对称时网格必须设 `position.x` / `position.z`。
- **右对齐的标注被画面左缘裁掉**：`callout(…, { align: 'right' })` 的文字从 lx 向左排，定位时按整句宽度算。
- **2D 标注压在 3D 物体上**：标注按 3D 点投影到屏幕后直接画，不做遮挡；标注点离物体边缘要留够余量。
- **导线、连线看起来没接实**：两端要有焊球或端点，落点不能落在反光烧白的面上（用户对示意图提过的意见）。
- **片名里引号和相邻的字叠在一起，或者引号旁边空一大块**：全角引号要按墨迹边界排，不能按字宽；见 `s_hook.js` 的 `titleParts()` 和 `tools/cover_compose.py` 的 `layout()`。
- **成片有几百 MB**：颗粒每帧都在变。`look.js` 的 `filmGrain` 里 `ox` / `oy` 应该是 0。
