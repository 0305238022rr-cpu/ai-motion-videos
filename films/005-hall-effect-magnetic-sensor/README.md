# 005 · 霍尔效应磁传感器 · 60 秒科普动画

[← 返回合集首页](../../README.md) · 技术路线：纯代码（零外部素材）

一颗芯片，不接触、不连线，怎么“看见”磁场？

1879 年，霍尔发现：让电流穿过一块薄片，再把磁铁靠近，薄片两侧就会出现一个和磁场成正比的电压。这块薄片换成硅，同样的磁场下霍尔电压是铜片的约 4 亿倍——所以今天所有霍尔传感器芯片里都有一块十字形硅片。再加上放大、模数转换和「旋转电流」消掉零点误差，一颗 SOT-23 三脚芯片就成了无刷电机的换相器、电流表的隔离探头、转轴的角度计。

这是一部 60 秒、1920×1080、60 帧/秒的科普动画，从「磁铁悬在芯片上方」的钩子讲起，拆开 SOT-23 封装看十字形霍尔片和读出电路，再用铜片和硅片对比说明为什么用半导体，最后是电机换相 / 电流测量 / 位置检测三个应用。**无配音**，配乐和音效全部由代码合成。

**画面里的每一个 3D 模型、贴图、图表、文字，以及配乐和音效，全部由代码生成** —— 全片没有任何外部素材、没有一帧下载的画面、没有一张贴图。

[![分镜预览](docs/storyboard.jpg)](docs/preview.jpg)

> 🎬 **成片**：[mp4 原片（Releases，1080p60，约 65 MB）](https://github.com/0305238022rr-cpu/ai-motion-videos/releases/tag/v1.1.0-hall-effect-magnetic-sensor)

---

## 先看这里：你想做什么？

| 我想…… | 怎么做 |
|---|---|
| **只要源码，不装任何东西** | 在[仓库首页](https://github.com/0305238022rr-cpu/ai-motion-videos)右上角点绿色 **`Code`** → **`Download ZIP`**，解压后进 `films/005-hall-effect-magnetic-sensor/`，这一层就是完整项目 |
| **想看成品** | 上面那个 Releases 链接里 mp4（H.264 1080p60，约 65 MB） |
| **想跑起来、自己渲染一遍** | 见下面「三步跑起来」 |
| **想改字幕、改读数、换颜色** | 见「常见修改」表，改对应的一两个变量即可 |
| **想做自己的科普视频** | 整套代码就是模板：换掉 `web/src/` 里的文字、时间点和物理参数即可，许可见文末 |

> 不需要会编程也能下载和观看。渲染才需要 Node.js。

---

## 三步跑起来

```bash
git clone https://github.com/0305238022rr-cpu/ai-motion-videos.git
cd ai-motion-videos/films/005-hall-effect-magnetic-sensor
npm install && npx playwright install chromium
```

然后：

```bash
npm run check                                    # 逐项检查依赖（Node / ffmpeg / playwright / WebGL2 / Python）
node tools/render.js preview                     # 浏览器里预览，可拖进度条
node tools/render.js film out/film.mp4 --jobs 4  # 渲染完整成片（配 audio/mix.wav）
```

**需要**：Node.js ≥ 18、ffmpeg（带 libx264 和 aac）、playwright 自带的 Chromium。改声音/封面/对比参考帧才需要 Python + numpy + scipy + Pillow。

各系统完整安装命令、版本对照、渲染耗时估算、出错怎么办，都在 **[AGENTS.md](AGENTS.md)** —— 那份文档是写给 AI 助手照着执行也能装好的，可以直接丢给 Claude Code / Codex / Cursor。

### 怎么确认环境装对了

项目里给了 9 张「参考帧」（`参考帧/`），是从交付成片 v1.1.0 里截的，覆盖 8 个段落。用和交付版相同的设置（`PR=1.5`，不要设 `SOFT`）渲染这 9 帧再对比，平均差异小于 3 就算通过：

```bash
node tools/font_coverage.js          # 源码里的字都在打包的字体里吗
$env:PR='1.5'; python3 tools/compare_ref.py     # Windows PowerShell；macOS / Linux 写成 PR=1.5 python3 tools/compare_ref.py
```

`compare_ref.py` 逐帧算平均差异（灰度 0–255）。交付成片是用显卡渲染、`PR=1.5`（1.5 倍超采样）、4 路并行渲出来的，差异只来自视频压缩和抗锯齿。**制作方核对过**：`python3 tools/audio.py` 重新生成的 `audio/mix.wav` 与包里的逐位相同；`node tools/font_coverage.js` 通过（源码里 190 个非 ASCII 字符都在打包的字体里）。

**本仓库维护机（Windows、显卡渲染、`PR=1.5`）实测 1.89–2.47，9 帧全部通过，重渲这 9 帧共 8.5 秒。** 整片也重渲了一遍（`PR=1.5`、4 路并行，3600 帧 **9.2 分钟**，输出 68,521,839 字节；交付成片 68,397,416 字节，差 0.18%），同一时刻抽 12 帧对比平均差异 **0.00–1.41**（均值 0.64，门槛 3）——源码渲出来的就是交付成片。

---

## 项目结构

```
005-hall-effect-magnetic-sensor/    ← 这一层就是完整项目，单独拷走也能跑
├─ AGENTS.md               安装、验证、渲染说明（给 AI 助手看）
├─ README.md               本文件
├─ CLAUDE.md               给 Claude Code 的入口，只指向 AGENTS.md 和 README.md
├─ package.json            Node 依赖（playwright 1.63.0）和快捷命令
├─ requirements.txt        Python 依赖（numpy、scipy、Pillow，只有改声音、做封面、对比参考帧时需要）
├─ docs/                   README 用的预览图、分镜图
├─ web/
│  ├─ index.html           页面：加载字体和 three.js；网址加 ?preview 就是带进度条的预览
│  ├─ test.html、test.js   单镜头调试页：web/test.html?shot=s_curr（只画一个镜头，镜头文件名不带 .js）
│  ├─ main.js              全片时间线：镜头表 CUTS、字幕表 CAPS、切镜压黑
│  ├─ src/
│  │  ├─ core.js           渲染器、后期、缓动、2D 文字、字幕（底层公共库）
│  │  ├─ look.js           观感「暗场 · 磁感线」：近黑环境 + 暗柔光箱、冷白主光、哑光台面、材质、磁感线和发光粒子
│  │  ├─ ui.js             版式：标签 + 标题、标注、箭头、读数、多行细线图
│  │  ├─ hud.js            原理段的 2D 叠加层（标注、力箭头、电荷、读数、两行曲线、公式、对比段）、旋转电流的读数曲线
│  │  ├─ sim.js            物理模型：霍尔电压、磁场时间线、钩子、旋转电流、电机换相、电流、角度
│  │  ├─ models/           3D 模型：magnet.js（磁铁和磁感线）、hallplate.js（薄片、电极、电子）、chip.js（SOT-23 封装、裸片、金线）、motor.js（电机剖视）、currentsense.js（母排、磁芯、气隙里的芯片）、anglesense.js（电路板、3D 霍尔、转轴磁铁）、hookscene.js（钩子场景的磁铁 + 芯片）、plate.js（多边形拉伸成带倒角的板）
│  │  └─ shots/            各镜头怎么动、标什么字：s_hook.js、s_princ.js、s_chip.js、s_motor.js、s_curr.js、s_angle.js、s_end.js
│  ├─ lib/                 three.js r170 和用到的 3 个扩展（不要升级）
│  └─ fonts/               中文和等宽字体（已按常用汉字裁剪，不用装到系统里）
├─ tools/
│  ├─ render.js            渲染：预览 / 单帧 / 片段 / 整片
│  ├─ audio.py             配乐 + 音效 → audio/mix.wav、audio/events.json
│  ├─ cover.js             渲染封面用的干净画面（钩子那一幕：磁铁悬在芯片上方）
│  ├─ cover_compose.py     给封面排字（16:9、3:4）
│  ├─ check_env.js         检查依赖
│  ├─ font_coverage.js     检查源码里用到的字符都在打包的字体里
│  └─ compare_ref.py       和参考帧对比，确认渲染结果一致
├─ audio/mix.wav           现成的配乐音效（交付成片用的就是它）；改成别的音轨记得改这里
├─ 参考帧/                 从交付成片里截的 9 帧，覆盖 8 个段落，用来核对环境
└─ LICENSES/               three.js、字体的许可证
```

每个镜头文件导出 `build()`（只调一次，建场景）和 `draw(t)`（t 是成片里的绝对秒数，不依赖上一帧），所以改哪一段就只需要重渲那一段。

## 全片时间表

| 时间 | 段落 | 画面 | 在哪里改 |
|---|---|---|---|
| 0–5 秒 | 钩子 | 近景开场：封装半透明，看得见裸片、十字形霍尔片和金线；磁铁从右上方压下来，青色磁感线穿过芯片和霍尔片（穿入处有亮点），霍尔片变亮；0–2.0 秒磁铁靠近到最近，2.0–2.5 秒停住，2.5–3.0 秒退远，3.0–3.5 秒再靠近；镜头同时由近拉远，2.2 秒到位；右侧输出电压曲线和读数跟着起伏；2.0 秒出片名「一颗芯片，怎么“看见”磁场？」；4.0 秒标注「霍尔效应磁传感器 / 不接触 · 不连线」；4.85 秒起压黑 | `s_hook.js` 的 `draw`、`TITLE`；`sim.js` 的 `hookDist`、`hookOut` |
| 5–24 秒 | 原理 | 半导体薄片悬在暗场里，约 300 个金色电子从左向右流过；10.0 秒磁铁降下（N 极朝下），青色磁感线穿过薄片，电子向近侧边缘偏转；14.5 秒起近侧边缘依次出现青色「−」、远侧边缘出现红色「+」，红色「电场力」箭头到 18.0 秒和「洛伦兹力」等大；19.5 秒出现霍尔电压读数，19.8 秒出现公式 V_{H} = I·B / (n·q·t)；20.5 秒磁场加倍（31 → 62 mV）；22.0 秒磁铁翻面，正负对调、读数变号（−62 mV）；右侧两行曲线：磁场、霍尔电压 | `s_princ.js` 的 `draw`；`hud.js` 的 `drawPrincHud`；`sim.js` 的 `B`、`build`、`hallV`、`tanH`、`pathPow` |
| 24–27.5 秒 | 为什么用半导体 | 和原理同一个镜头不切镜：磁铁翻回 N 极朝下并升到远处（读数回 0），镜头拉远并左移；一块同样大小的铜片带着同样的磁铁和电子流从左侧滑入（24.0–25.0 秒，磁铁先在高处）；25.0–25.8 秒两块磁铁一起降到工作高度，硅的读数升到 31 mV、铜的几乎不动；25.6 秒标注「铜片」，25.8 秒标注「硅片」，26.0 秒出「相差约 4 亿倍」；右侧是「霍尔电压（mV，示意）」时间曲线（硅 31 mV、铜 0.07 nV 两条） | `s_princ.js` 的 `CU_X` 和对比段那几行；`hud.js` 的 `drawPrincHud` 末尾；`hallplate.js` 的 `mat` / `edge` / `onTop` 选项 |
| 27.5–34.5 秒 | 芯片里 | SOT-23 封装 3/4 俯视，镜头推近；28.5 秒起封装变半透明，露出裸片：十字形霍尔片、放大器、模数转换、校准与输出，金线连到三个引脚，一个光点沿电路走到输出脚；30.5 秒起电流方向每 0.5 秒转 90°，右侧「原始读数」曲线画出四级台阶（金色是霍尔信号、红色是零点误差）；32.5 秒起第 2、4 级翻正，台阶合成一条平直的金线，红色对消归零 | `s_chip.js` 的 `draw`；`hud.js` 的 `drawSpinChart`；`sim.js` 的 `SPIN`、`spinRead`、`spinAngle`；`models/chip.js` |
| 34.5–41.5 秒 | 应用 1：无刷电机 · 换相 | 电机剖视：定子六个齿各带铜线圈、两极转子、三个霍尔芯片；34.5–36.0 秒转子静止，三个芯片按转子磁极方向亮起；36.0 秒起线圈按六步顺序两两通电发光，转子被推着转起来，39.5 秒到匀速；右侧两行时序图：转子磁场正弦、三路方波，六步竖带标出当前步和通电的两相 | `s_motor.js` 的 `draw`；`sim.js` 的 `MOT`、`STEPS`、`TOOTH`、`HALL`、`STEP0`、`rotor`、`STEP_SPANS`；`models/motor.js` |
| 41.5–48 秒 | 应用 2：电流测量 · 隔离 | 铜母排穿过带气隙的铁氧体磁芯，霍尔芯片立在气隙里；电流 42.0–43.5 秒从 0 升到 100 A，44.0–45.0 秒升到 200 A，46.0–47.5 秒降到 0；母排上的电子光点随电流变快，磁感线随之变亮变暗；右侧两行曲线：被测电流、芯片输出（形状一样，按比例缩放） | `s_curr.js` 的 `draw`；`sim.js` 的 `CUR`、`curI`、`curOut`、`curDrift`；`models/currentsense.js` 的 `CS` |
| 48–54.5 秒 | 应用 3：位置检测 · 角度 | 黑色电路板上的 3D 霍尔芯片（黑色不透明封装），正上方转轴上装一块径向充磁的圆片磁铁；49.0–54.0 秒磁铁转过 450°（先慢后快再慢）；磁感线从 N 半片下来落在芯片顶面和侧面（落点有亮点），在芯片前面的线压在芯片上，在后面和里面的被芯片挡住；青色箭头贴在芯片顶面上，是芯片处的磁场方向；转轴到芯片有一条细虚线；右侧表盘、读数 θ，以及 B_{x}、B_{y} 两条正弦叠在一行里 | `s_angle.js` 的 `draw`、`dial`；`sim.js` 的 `ANG`、`angTheta`、`angBx`、`angBy`；`models/anglesense.js` 的 `AS` |
| 54.5–60 秒 | 收尾 | 回到钩子的场景：封装半透明，磁铁悬在芯片上方像钟摆一样缓慢摆动，磁感线穿过芯片、扫过里面的霍尔片，镜头缓慢后拉；55.0 秒总结句「一片硅，读出了看不见的磁场」，在画面底部；59.55 秒起渐黑 | `s_end.js` 的 `draw`、`SUM_A` / `SUM_B` |

## 常见修改

| 想改的 | 去哪里改 |
|---|---|
| 字幕文字和出现时间 | `web/main.js` 的 `const CAPS = [...]`，每行是 `[开始秒, 结束秒, '文字']`；钩子、对比、应用、收尾不放字幕，只用左上角标题和标注 |
| 片名 | `s_hook.js` 的 `TITLE`（按墨迹边界排版，引号两侧的间隙是 `GAP`；不要改成按字宽排，引号会贴到相邻的字上） |
| 收尾总结句 | `s_end.js` 的 `SUM_A` / `SUM_B`（白字 + 金字） |
| 原理段的磁场、霍尔电压、电子偏转 | `sim.js` 的 `SI`、`CU`、`B`、`build`、`hallV`、`tanH`、`pathPow`；读数、曲线、箭头、公式在 `hud.js` 的 `drawPrincHud` |
| 「为什么用半导体」一段 | `s_princ.js` 的 `CU_X`（铜片位置）和对比段那几行；`hud.js` 的 `drawPrincHud` 末尾（标题、两个标注、读数、霍尔电压曲线、结论）；`hallplate.js` 的 `mat` / `edge` / `onTop` 选项；铜片本体不写深度（`s_princ.js` 的 `S.Cu.mat.depthWrite = false`），磁感线才穿得过去 |
| 旋转电流的相位、幅度、翻正和合并的时间 | `sim.js` 的 `SPIN`、`spinRead`、`spinAngle`；曲线在 `hud.js` 的 `drawSpinChart` |
| 电机的转速、起转时间、换相表 | `sim.js` 的 `MOT`、`STEPS`、`TOOTH`、`HALL`、`STEP0`；画面在 `s_motor.js` |
| 电流镜头的电流曲线、输出比例 | `sim.js` 的 `CUR`、`curI`、`curOut`；画面在 `s_curr.js`；模型尺寸在 `models/currentsense.js` 的 `CS` |
| 角度镜头的转角、时间 | `sim.js` 的 `ANG`、`angTheta`；画面和表盘在 `s_angle.js`；模型尺寸在 `models/anglesense.js` 的 `AS`；磁感线和箭头的绘制顺序在 `models/anglesense.js`（都排在封装之后） |
| 芯片顶面的打标 | `models/chip.js` 的 `buildChip({ label: ['HALL', '3A 2415'] })` |
| 观感（光、材质、台面、磁感线） | `look.js` 的 `darkEnv`、`newLook`、各材质函数、`fieldLineMat`、`traceField`、`glowPoints`；各镜头 `newLook({...})` 那一行 |
| 磁感线穿过物体的画法 | `look.js` 的 `fieldLineMat`（表面亮点 `med` / `bs`、顶面以下变暗 `inside`）和 `models/magnet.js` 的 `medium` / `pierce`；不透明物体要让穿过它的线段透出来，把它的材质设成不写深度（对比段的铜片）；磁感线要排在不透明封装之后画（角度镜头） |
| 主色 | `look.js` 的 `GOLD`、`CYAN`、`RED`、`WHITE`、`GRAY` |
| 镜头 | 各镜头文件里 `place(S.cam, {...})` 那一行：`az` 方位角、`el` 仰角、`dist` 距离、`look` 看向的点、`sx` / `sy` 画面偏移（像素） |
| 转场 | `web/main.js` 里 `black(...)` 那一行（切点前 0.15 秒压黑、切后 0.25 秒亮起）；收尾的渐黑在 `s_end.js` |
| 声音 | `tools/audio.py`：和弦、段落、各个音效的时间点。改完运行 `python tools/audio.py` |
| 封面 | `tools/cover.js` 的 `SHOTS`（第几秒、机位），`tools/cover_compose.py` 顶部的文字 |

改的时候建议的顺序：浏览器预览（`node tools/render.js preview`）→ 导出几张单帧给用户看 → 确认后直接渲染整片。

## 内容说明

- 片中读数和曲线都是示意值，不是某个真实器件的测量结果。图题和读数旁写了「示意」的地方请保留。
- 物理模型（`sim.js`）：V_{H} = I·B / (n·q·t)。硅霍尔片 n = 2×10¹⁶ cm⁻³、t = 1 µm；铜片 n = 8.5×10²⁸ m⁻³、t = 0.1 mm；工作电流都是 1 mA。B = 100 mT 时硅 31.2 mV、铜 0.073 nV，相差约 4.2×10⁸ 倍；B = 200 mT 时硅 62.4 mV。
- 方向约定：x 向右、y 向上、z 朝向镜头，薄片躺在 x–z 平面。电子沿 +x 漂移，磁场沿 −y（磁铁 N 极朝下）时，电子受力沿 +z，近侧边缘堆负电荷（青色「−」）、远侧边缘带正电（红色「+」）；磁铁翻面后对调。
- 画面上的偏转角放大约 20 倍（100 mT 时真实霍尔角约 0.77°，画面画成约 15°）；电荷堆积真实不到一皮秒，画面上按 0.5 秒量级画成逐渐堆积。
- 旋转电流按「霍尔信号随电流方向变号、零点误差不变」的常见简化画：四次读数一上一下，第 2、4 次整体反号后相加，信号留下、误差抵消。
- 电机是两极转子、三个霍尔互隔 120° 的六步换相示意；电流传感器是开环式（输出电压和被测电流成正比）；角度传感器的读数等于磁铁转角，B_{x}、B_{y} 是两个正弦分量。数值都是示意。
- 芯片是 SOT-23 三脚封装；裸片上的十字形霍尔片、放大器、模数转换、校准与输出是结构示意，尺寸已按看得清调整。
- 磁感线穿过物体的画法：线在物体表面处亮一个点，物体顶面以下、底面范围以内的一段变暗（透过物体看）。封装或薄片写不写深度、磁感线排在它之前还是之后，决定了线是「穿过」还是「被盖住」。
- 观感是「暗场 · 磁感线」（`look.js`），和前两部《MEMS 加速度计原理》的体积光 · 摄影棚、《MEMS 陀螺仪原理》的单光源 · 金属不同；`core.js` 里带样式的 2D 组件（读数面板、图表、标注、应用面板）本片不用。
- 交付版是 v1.1.0：v1.0.0 交付后按用户意见改了 6 处（磁感线更自然、穿过物体时不再像图层重叠、电荷堆积与音效对齐、铜片对比段加曲线、角度段磁铁与芯片的遮挡关系、近景透视开场），本仓库收录的就是 v1.1.0。

## 许可

- 代码、配乐、音效、画面：**MIT**，见[仓库根目录 LICENSE](../../LICENSE)。可以随便用、改、商用，保留版权声明即可。
- three.js r170：MIT（`LICENSES/three.js-MIT.txt`）。
- Noto Sans CJK SC / Noto Serif CJK SC：SIL Open Font License 1.1（`LICENSES/Noto-CJK-OFL.txt`），本包里的是按常用汉字裁剪后的版本。
- DejaVu Sans Mono：Bitstream Vera 许可（`LICENSES/DejaVu.txt`）。

用这套代码做出了别的东西，欢迎开 Issues 或 PR 说一声。
