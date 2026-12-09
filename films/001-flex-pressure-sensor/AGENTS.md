# AGENTS.md：给 AI 助手的安装、验证和运行说明

> 读者：负责在这台电脑上装环境、渲染和修改这部视频的 AI 助手（Claude Code、Codex 等）。
> 目标：① 装好下面的依赖；② 用“参考帧”确认渲染结果和交付的成片一致；③ 按用户的要求修改并重新渲染。
> 项目结构、全片时间表和“改哪里”见 README.md。

## 0. 这个项目是什么

- 一部 60 秒、1920×1080、60 帧/秒的科普动画《柔性压力传感器原理》，共 3600 帧。
- 画面：`web/film.js` 用 three.js r170（3D）+ Canvas 2D（文字、图表）逐帧画出。每一帧只由时间决定：`window.renderFrame(t)`，第 n 帧对应 t = n / 60 秒。
- 声音：`tools/audio.py` 用 numpy / scipy 合成配乐和音效，输出 `audio/mix.wav`。包里已经有现成的，不改声音就不用运行。
- 渲染流程：`tools/render.js` 自己起一个本地静态服务器 → Playwright 打开无头 Chromium → 逐帧调用 `renderFrame` 并截图 → 通过管道交给 ffmpeg 编码成 H.264 → 最后配上 `audio/mix.wav`。
- 不需要联网素材：three.js、字体、音轨都已经打包在项目里。联网只用于安装下面的依赖。

## 1. 依赖清单

| 依赖 | 版本要求 | 制作方用的版本 | 用途 | 是否必需 |
|---|---|---|---|---|
| Node.js | ≥ 18（建议 20 或 22 LTS） | 22.23.5 | 运行渲染脚本 | 必需 |
| npm 包 `playwright` | 1.63.0（package.json 里已锁定） | 1.63.0 | 控制无头 Chromium | 必需 |
| Chromium | `npx playwright install chromium` 装的版本（playwright 1.63.0 对应 Chromium 153.0.8010.12） | Chrome for Testing 158.0.8127.88（用环境变量 `CHROME` 指定） | 运行 WebGL2 画面 | 必需，见第 3 步关于版本的说明 |
| ffmpeg（要带 libx264 和 aac 编码器） | ≥ 4.4 | 6.1.1 | 编码视频、合成音轨，`audio.py` 也用它做响度标准化 | 必需 |
| Python | ≥ 3.9 | 3.13.18 | 重新生成声音、给封面排字、对比参考帧 | 只有这三件事需要 |
| numpy / scipy / Pillow | 见 `requirements.txt` | 2.5.3 / 1.18.1 / 13.0.0 | 同上 | 同上 |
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

```bash
npm run check                                               # 逐项检查依赖，✗ 的必需项全部处理掉才算装好
node tools/render.js still out/check 2.2 14 28.7 41.6 57.5  # 渲染 5 帧
python3 tools/compare_ref.py                                # 和“参考帧”（从交付成片里截的）对比
```

- `compare_ref.py` 逐帧算平均差异（灰度 0–255），每一帧都小于 3 才算通过。制作方用 Chrome for Testing 158 测得约 0.55，只是视频压缩带来的差别。
- 关于浏览器版本：参考帧和交付成片都是用 Chrome for Testing 158.0.8127.88 渲染的。playwright 1.63.0 自带的 Chromium 是 153，制作方没有在 153 上实测，预计差别很小。如果对比没通过：
  1. 先确认没有设置 `GPU=1`；
  2. 再装和制作方同版本的浏览器：`npx @puppeteer/browsers install chrome@158.0.8127.88`，它最后会打印浏览器程序的路径；
  3. 把这个路径设成 `CHROME` 再渲染、对比：macOS / Linux 用 `export CHROME="路径"`，Windows PowerShell 用 `$env:CHROME="路径"`。以后渲染都带着这个环境变量。
- 文字区域差异大：字体没加载上，检查 `web/fonts` 和 `web/index.html` 里的 @font-face。
- 封面和声音也能复现：制作方核对过，`node tools/cover.js` + `python3 tools/cover_compose.py` 生成的封面和交付的一样；`python3 tools/audio.py` 生成的 `audio/mix.wav` 和包里的逐位相同。

## 4. 常用命令

| 要做的事 | 命令 | 结果 |
|---|---|---|
| 在浏览器里预览、拖进度条 | `node tools/render.js preview` | 打印一个网址，用浏览器打开；空格播放，← → 走一帧，Shift+← → 走一秒；网址加 `&t=12.5` 从第 12.5 秒开始 |
| 导出几张单帧看效果 | `node tools/render.js still out/look 13.5 41.6` | `out/look/t13.50.png`、`out/look/t41.60.png` |
| 渲染一段带声音的片段 | `node tools/render.js film out/clip.mp4 --from 40 --to 50` | 第 40–50 秒，含声音 |
| 渲染完整成片 | `node tools/render.js film out/film.mp4` | 60 秒成片：H.264（CRF 15）+ AAC 256k，和交付版同规格 |
| 重新生成声音 | `python3 tools/audio.py` | 覆盖 `audio/mix.wav`，响度自动标准化到约 −14 LUFS |
| 重新做封面 | `node tools/cover.js`，然后 `python3 tools/cover_compose.py` | `out/封面_16x9.jpg`、`out/封面_3x4.jpg` |

`film` 默认把片子分成“CPU 核数的一半”段同时渲染，可以用 `--jobs N` 指定。

可选环境变量：`PR=1.25`（抗锯齿更好，慢约 1.5 倍）、`GPU=1`（用显卡，快，但结果可能和参考帧不同，用之前要重做第 3 步核对）、`CHROME=浏览器路径`、`PORT=端口`（预览用）。

## 5. 渲染要多久

- 默认用软件渲染（SwiftShader），慢，但每台电脑结果一致。制作方在 2 核云主机上每个渲染进程约 0.3–2 秒/帧，随段落不同；13–15 秒这 2 秒（120 帧，要同时画两个场景，属于最重的段落）用 `--jobs 2` 花了约 1.1 分钟。
- 估算整片用时：先跑 `node tools/render.js film out/speedtest.mp4 --from 13 --to 15`，用时 × 30 就是整片大致的上限。
- 只改了某一段时，先用 `--from / --to` 渲染那一段带声音的片段给用户确认，确认后再渲染完整成片。

## 6. 修改时的规则

1. 不要改画布尺寸（1920×1080）、帧率（60）和 three.js 版本，所有坐标和镜头都按这些写的。
2. 画面时间点改了（例如某个按压从 18 秒挪到 19 秒），要在 `tools/audio.py` 的音效部分把对应的声音挪到同一时间，再运行 `python3 tools/audio.py`。配乐是 120 拍/分（一拍 0.5 秒），画面动作尽量落在 0.5 秒的格子上。
3. 字幕停留时间至少“字数 ÷ 4 + 1.2 秒”；换镜头后约 1 秒再出新文字（这是制作方和客户定下的规则）。
4. 片中读数（压力、电阻、电容、电压、握力、心率等）都是示意值，改数值时保留图表标题里的“示意”等字样。
5. `web/fonts` 里的中文字体是裁剪过的：只保留了 GB2312 的 6763 个常用汉字、常用符号和片中用到的字符。新文字里有生僻字时会显示成别的字体或方块：到 https://github.com/notofonts/noto-cjk 下载完整的 Noto Sans CJK SC / Noto Serif CJK SC，用同样的文件名替换即可。
6. 改完先导出几张单帧或渲一小段给用户看，确认后再渲整片。

## 7. 常见问题

- **页面出错 / WebGL2 不可用**：`npx playwright install chromium` 重装浏览器；或者按第 3 步装 Chrome for Testing 158 并设置 `CHROME`；或者试 `GPU=1`。
- **找不到 ffmpeg / 缺 libx264**：安装完整版 ffmpeg，并确认在终端里能直接运行 `ffmpeg -version`。
- **pip 报 externally-managed-environment**：按第 2 步用虚拟环境 `.venv`。
- **Windows 上 `python3` 不存在或弹出应用商店**：用 `python`。
- **路径里有中文导致某个工具报错**：把项目文件夹改成纯英文名（例如 `fps_film`）再试。
- **渲染到一半中断**：每一帧只由时间决定，用 `--from / --to` 重渲没完成的那几秒，再用 ffmpeg 拼接即可。
