# 003 · MEMS 加速度计原理 · 60 秒科普动画

[← 返回合集首页](../../README.md) · 技术路线：纯代码（零外部素材）

手机为什么会跟着手转、无人机为什么能自己稳、汽车撞上的一瞬间气囊怎么弹出来 —— 这三件事背后是同一颗 3×3 mm、比指甲盖还小的芯片。

这是一部 60 秒、1920×1080、60 帧/秒的科普动画，从「一颗芯片怎么感觉到"动"」讲到梳齿电容、芯片怎么被"刻"出来、三轴怎么分工，再到无人机 / 手机 / 汽车三个应用。

**画面里的每一个 3D 模型、贴图、图表、文字，以及配乐和音效，全部由代码生成** —— 全片没有任何外部素材、没有一段现成的视频片段、没有一张下载的图。

[![分镜预览](docs/storyboard.jpg)](docs/preview.jpg)

> 🎬 **成片**：[mp4 原片（Releases，1080p60，30 MB）](https://github.com/0305238022rr-cpu/ai-motion-videos/releases/tag/v1.0.0-mems-accelerometer)

---

## 先看这里：你想做什么？

| 我想…… | 怎么做 |
|---|---|
| **只要源码，不装任何东西** | 在[仓库首页](https://github.com/0305238022rr-cpu/ai-motion-videos)右上角点绿色 **`Code`** → **`Download ZIP`**，解压后进 `films/003-mems-accelerometer/`，这一层就是完整项目 |
| **想看成片** | 上面的 Releases 链接下 mp4（H.264 1080p60，约 30 MB） |
| **想跑起来、自己渲染一遍** | 见下面「三步跑起来」 |
| **想改字幕、改数据、换颜色** | 见「常见修改」表，改对应的一两个变量即可 |
| **想做成自己的科普视频** | 整套代码就是模板：换掉 `web/src/` 里的文字和曲线即可，许可见文末 |

> 不需要会编程也能下载和观看。渲染才需要 Node.js。

---

## 三步跑起来

```bash
git clone https://github.com/0305238022rr-cpu/ai-motion-videos.git
cd ai-motion-videos/films/003-mems-accelerometer
npm install && npx playwright install chromium
```

然后：

```bash
npm run check                          # 逐项检查依赖（Node / ffmpeg / playwright / WebGL2 / Python）
node tools/render.js preview           # 浏览器里预览，可拖进度条
node tools/render.js film out/film.mp4 --jobs 4   # 渲染完整成片（配 audio/mix.wav）
```

**需要**：Node.js ≥ 18、ffmpeg（带 libx264 和 aac）、playwright 自带的 Chromium。改声音/封面/对比参考帧才需要 Python + numpy + scipy + Pillow。

各系统完整安装命令、版本对照、渲染耗时估算、出错怎么办，都在 **[AGENTS.md](AGENTS.md)** —— 那份文档是写给 AI 助手照着执行也能装好的，可以直接丢给 Claude Code / Codex / Cursor。

### 怎么确认环境装对了

项目里给了 9 张「参考帧」（`参考帧/`），是从交付成片里截的，一个段落一张。渲染这 9 帧再对比，平均差异小于 3 就算通过：

```bash
node tools/font_coverage.js          # 源码里的字都在打包的字体里吗
python3 tools/compare_ref.py         # 重渲 9 帧，和参考帧比差异
```

`compare_ref.py` 逐帧算平均差异（灰度 0–255）。**本仓库维护机（Windows、显卡渲染、`PR=1.5`）实测 0.61–1.56，9 帧全部通过，重渲这 9 帧共约 17 秒**；制作方在另一台机器上测得 0.5–1.3，最大的一帧同样是 4.5 秒的手机段 —— 差异只来自视频压缩和显卡驱动的抗锯齿。

声音也能复现：本仓库维护机核对过，`python3 tools/audio.py` 重新生成的 `audio/mix.wav` 与包里那份 **SHA-256 完全相同**（逐位一致，耗时约 11 秒）。

再往前一步：`PR=1.5 node tools/render.js film out/film.mp4 --jobs 4` 从源码把整片重渲了一遍（3600 帧 / 60.000 秒 / 6 分 04 秒），再和 Releases 里的交付成片按 6 个时间点取帧对比，**平均差异 0.00–0.18**（只剩编码器带来的差别）。也就是说：交付成片确实等于「这份源码 + `audio/mix.wav`」。

---

## 项目结构

```
003-mems-accelerometer/     ← 这一层就是完整项目，单独拷走也能跑
├─ AGENTS.md               安装、验证、渲染说明（给 AI 助手看）
├─ README.md               本文件
├─ CLAUDE.md               给 Claude Code 的入口，只指向 AGENTS.md 和 README.md
├─ package.json            Node 依赖（playwright 1.63.0）和快捷命令
├─ requirements.txt        Python 依赖（numpy、scipy、Pillow，只有改声音、做封面、对比参考帧时需要）
├─ docs/                   README 用的预览图、分镜图
├─ web/
│  ├─ index.html           页面：加载字体和 three.js；网址加 ?preview 就是带进度条的预览
│  ├─ main.js              全片时间线：哪个时间段画哪个镜头、字幕表、转场
│  ├─ src/
│  │  ├─ core.js           渲染器、后期、2D 文字与面板、图表、放大镜
│  │  ├─ sim.js            物理模型：弹簧-质量-阻尼 + 梳齿差分电容（原理段的读数和曲线都从这里来）
│  │  ├─ models/           3D 模型：mems.js（结构）、chip.js（封装）、fab.js（制造剖面）、axes.js（三轴）、phone.js、pcb.js（手机里的电路板）、drone.js、car.js
│  │  └─ shots/            各镜头怎么动、标什么字：s_chip.js、s_phone.js、s_fab.js、s_axes.js、s_apps.js
│  ├─ lib/                 three.js r170 和用到的 3 个扩展（不要升级）
│  └─ fonts/               中文和等宽字体（已按常用汉字裁剪，不用装到系统里）
├─ tools/
│  ├─ render.js            渲染：预览 / 单帧 / 片段 / 整片
│  ├─ audio.py             配乐 + 音效 → audio/mix.wav
│  ├─ cover.js             渲染封面用的干净画面
│  ├─ cover_compose.py     给封面排字（16:9、3:4）
│  ├─ check_env.js         检查依赖
│  ├─ font_coverage.js     检查源码里用到的字符都在打包的字体里
│  └─ compare_ref.py       和参考帧对比，确认渲染结果一致
├─ audio/mix.wav           现成的配乐音效（交付成片用的就是它）
├─ 参考帧/                 从交付成片里截的 9 帧，每个段落一帧，用来核对环境
└─ LICENSES/               three.js、字体的许可证
```

## 全片时间表

| 时间 | 段落 | 画面 | 在哪里改 |
|---|---|---|---|
| 0–5 秒 | 开头 | 手机里的钢珠小游戏跟着手机倾斜滚动（0.5 / 1.0 / 1.5 / 2.0 秒各歪一次，2.5 秒回正）；左上角 a_{x}、a_{y} 读数和曲线；2.5 秒出片名「一颗芯片，怎么感觉到"动"？」；3.0 秒起后盖变透明，镜头推近手机里的芯片，4.2 秒标注「MEMS 加速度计 3 × 3 mm」 | `s_phone.js` 的 `drawHook`、`TK`、`tilt1` |
| 5–15 秒 | 封装与结构 | 6.0 秒打开封装，6.5 秒标注「MEMS 结构」和「读出电路（ASIC）」；9 秒推近，7.5 / 8.0 / 8.5 / 9.0 秒依次标注弹簧梁、质量块、固定电极、活动梳齿；比例尺从 3 mm 换成 500 µm 再换成 100 µm | `s_chip.js` 的 `KEY`、`draw`（15 秒以前的部分）、`models/chip.js`、`models/mems.js` |
| 15–31 秒 | 原理 | 右侧读数面板（a、x、C_{1}、C_{2}、ΔC）和两张曲线；17.0 秒局部放大镜（间隙 2 µm）；19 秒 +1 g、21 秒 −1 g、23–25 秒 2 Hz 振动、25 秒起保持 +1 g；25.0 秒公式 x = m·a / k；28.0 秒起因果链；29.4 秒结论 | `s_chip.js` 的 `draw`（15 秒以后的部分）、`sim.js` 的 `accel` / `disp` / `cap` |
| 31–39 秒 | 制造 | 剖面；32.5 秒切开并标出各层；33.0 秒光刻（掩膜、紫外线）、34.0 秒刻蚀、35.0 秒释放；36.0 秒结构悬空并振动；36.5 / 37.0 / 37.5 秒标注悬空的质量块、间隙、锚点 | `s_fab.js` 的 `STEPS`、`CAM`、`draw`、`models/fab.js` |
| 39–43 秒 | 三轴 | X、Y、Z 三个方向各一个质量块，40.0 / 41.0 / 42.0 秒依次推一下，底部读数跟着变 | `s_axes.js` 的 `T_AX`、`draw`、`models/axes.js` |
| 43–47 秒 | 应用 1：无人机 | 44.0 秒阵风把机体吹歪（横滚最大 19°），飞控纠正；右侧横滚角曲线；45.5 秒标注芯片 | `s_apps.js` 的 `ROLL`、`DRIFT`、`drawDrone`、`models/drone.js` |
| 47–51 秒 | 应用 2：手机 | 47.5 秒竖屏转横屏；48.5 秒起每 0.5 秒一步，步数 2048 → 2053；右侧 a_{z} 曲线每步一个脉冲 | `s_phone.js` 的 `drawApp`、`STEPS` |
| 51–55 秒 | 应用 3：汽车 | 52.0 秒撞击、52.25 秒气囊弹出；右侧减速度曲线和触发阈值；53.0 / 53.5 秒标注加速度计和气囊 | `s_apps.js` 的 `drawAirbag`、`dec`、`models/car.js` |
| 55–60 秒 | 收尾 | 54.65 秒起压黑，55.0–55.25 秒全黑（镜头切换藏在全黑里），55.25–55.7 秒淡入；手机慢慢左右摆，放大镜里质量块跟着摆；56.0 秒总结句，56.5 / 57.0 秒两张挑战卡片；59.55 秒起渐黑 | `s_phone.js` 的 `drawOutro`、`tilt8` |

## 常见修改

| 想改的 | 去哪里改 |
|---|---|
| 字幕文字和出现时间 | `web/main.js` 的 `const CAPS = [...]`，每行是 `[开始秒, 结束秒, '文字']`；应用段不放字幕，只用左上角面板 |
| 片名 | `s_phone.js` 的 `drawHook` 里 `'一颗芯片，'` 和 `'怎么感觉到"动"？'` |
| 收尾总结、两张挑战卡片 | `s_phone.js` 的 `drawOutro` 里 `'一块硅上的弹簧和电容，量出了每一次加速'` 和 `const cards` |
| 应用段左上角的面板 | `appHeader(...)` 的调用处：`s_apps.js` 的 `drawDrone`、`drawAirbag`，`s_phone.js` 的 `drawApp` |
| 原理段的加速度、位移、电容读数 | `web/src/sim.js` 的 `DEV`（器件参数）、`A_STEPS`、`accel`；读数面板在 `s_chip.js` 的 `readout(...)` |
| 制造三步的时间 | `s_fab.js` 的 `STEPS`，以及 `draw` 里 `o` 的各个时间点 |
| 无人机横滚、汽车减速度 | `s_apps.js` 的 `ROLL`、`DRIFT`、`dec` |
| 手机里的电路板（走线、焊盘、元件） | `models/pcb.js` 的 `buildPcb`：元件清单在「元件」一段，布线是自动的；改完看 3.6–4.9 秒 |
| 金属质感（结构、封装、制造剖面、三轴） | `core.js` 的 `metalMat`（材质）、`STUDIO`（摄影棚环境）、`chamferBox`（倒角）、`brush`（拉丝贴图）；各模型文件里带 `metalMat` 的那一行 |
| 汽车车壳的金属漆 | `models/car.js` 的 `carEnv()`（车漆反射用的环境）和车漆材质 `mPaint` 那一行；改完看 51.5–54 秒 |
| 主色、字体 | `core.js` 的 `GOLD`、`CYAN`、`RED` 和 `SANS`、`SERIF`、`MONO` |
| 镜头 | 各 `draw…` 里的 `setCam(相机位置, 看向的点, 视角)`；`s_chip.js` 的 `KEY`；`s_fab.js` 的 `CAM` |
| 转场 | `web/main.js` 末尾：闪白在 `for (const c of [5, 31, 39, 43, 47, 51])`；55 秒闪黑是 `black(sm(54.65, 55.0, t) * (1 - sm(55.25, 55.7, t)))`（先压黑，全黑时再切镜头） |
| 声音 | `tools/audio.py`：和弦、段落、主旋律和各个音效的时间点。改完运行 `python3 tools/audio.py` |
| 封面 | `tools/cover.js` 的 `SHOTS`（机位），`tools/cover_compose.py` 顶部的文字 |

改的时候建议的顺序：浏览器预览（`node tools/render.js preview`）→ 导出几张单帧 → 渲染改动那几秒的带声片段 → 确认后渲染整片。

## 内容说明

- 片中读数和曲线都是示意值，不是某个真实器件的测量结果。图表标题里写了「示意」的地方请保留。
- 梳齿式加速度计按「重叠面积式」建模：间隙不变，变的是两侧梳齿的重叠长度。C_{1} = C_{0}(1 − x/L)，C_{2} = C_{0}(1 + x/L)，ΔC = C_{1} − C_{2}。
- 器件参数（示意）：质量块 0.1 µg，弹簧总刚度 0.32 N/m（固有频率约 9 kHz），临界阻尼，100 对梳齿，间隙 2 µm，重叠 114 µm。由此算出静止时单侧电容 C_{0} ≈ 504.68 fF，1 g 时稳态位移约 3.07 nm，电容差约 0.027 fF —— 和画面上 20.5 秒那一帧的读数一致。
- 画面上的位移 = 真实位移 × 1000（1 nm 画成 1 µm），原理段左上角有标注；收尾的放大镜旁同样标了「位移已放大」。
- 制造段是剖面示意，纵向比例夸大，只画了光刻、刻蚀、释放三步；真实工艺还有氧化、掺杂、划片、封装等。
- 三轴段是结构示意；真实三轴器件的布局各不相同。
- 无人机的横滚角、手机计步的加速度、汽车碰撞的减速度都是示意波形。汽车镜头是慢放，真实碰撞和气囊展开只有几十毫秒。
- 画面里的品牌型号（PCB 上的丝印、机壳上的编号）是占位符，不对应任何真实产品。

## 许可

- 代码、配乐、音效、画面：**MIT**，见[仓库根目录 LICENSE](../../LICENSE)。可以随便用、改、商用，保留版权声明即可。
- three.js：MIT（`LICENSES/three.js-MIT.txt`）。
- Noto Sans CJK SC / Noto Serif CJK SC：SIL Open Font License 1.1（`LICENSES/Noto-CJK-OFL.txt`），本包里的是按常用汉字裁剪后的版本。
- DejaVu Sans Mono：Bitstream Vera 许可（`LICENSES/DejaVu.txt`）。

用这套代码做出了别的东西，欢迎开 Issues 或 PR 说一声。
