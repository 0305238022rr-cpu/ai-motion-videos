# 001 · 柔性压力传感器原理 · 60 秒科普动画

[← 返回合集首页](../../README.md) · 技术路线：纯代码（零外部素材）

一部 60 秒、1920×1080、60 帧/秒的科普动画。

**画面里的每一个 3D 模型、贴图、图表、文字，以及配乐和音效，全部由代码生成** —— 全片没有任何外部素材、没有一段现成的视频片段、没有一张下载的图。

[![分镜预览](docs/storyboard.jpg)](docs/preview.jpg)

> 🎬 **成片**：[B 站](https://www.bilibili.com/video/BV1EkCez9EmN/) · [抖音](https://www.douyin.com/video/7717142665750016229) · [mp4 原片（Releases，1080p60）](https://github.com/0305238022rr-cpu/ai-motion-videos/releases/tag/v1.0.0-flex-pressure-sensor)

---

## 先看这里：你想做什么？

| 我想…… | 怎么做 |
|---|---|
| **只要源码，不装任何东西** | 在[仓库首页](https://github.com/0305238022rr-cpu/ai-motion-videos)右上角点绿色 **`Code`** → **`Download ZIP`**，解压后进 `films/001-flex-pressure-sensor/`，这一层就是完整项目 |
| **想看成片** | 上面的 B 站 / 抖音链接；要原片就去 Releases 下 mp4（H.264 1080p60，45 MB） |
| **想跑起来、自己渲染一遍** | 见下面「三步跑起来」 |
| **想改字幕、改数据、换颜色** | 见「常见修改」表，改对应的一两个变量即可 |
| **想做成自己的科普视频** | 整套代码就是模板：换掉 `film.js` 里的文字和曲线即可，许可见文末 |

> 不需要会编程也能下载和观看。渲染才需要 Node.js。

---

## 三步跑起来

```bash
git clone https://github.com/0305238022rr-cpu/ai-motion-videos.git
cd ai-motion-videos/films/001-flex-pressure-sensor
npm install && npx playwright install chromium
```

然后：

```bash
npm run check                         # 逐项检查依赖（Node / ffmpeg / Python）
node tools/render.js preview          # 浏览器里预览，可拖进度条
node tools/render.js film out/film.mp4 # 渲染完整成片
```

**需要**：Node.js ≥ 18、ffmpeg（带 libx264）。改声音/封面才需要 Python + numpy + scipy + Pillow。

各系统完整安装命令、版本对照、渲染耗时估算、出错怎么办，都在 **[AGENTS.md](AGENTS.md)** —— 那份文档是写给 AI 助手照着执行也能装好的，可以直接丢给 Claude Code / Codex / Cursor。

### 怎么确认环境装对了

项目里给了 5 张「参考帧」（`参考帧/`），是从交付成片里截的。渲染这几帧再对比，平均差异小于 3 就算通过：

```bash
node tools/render.js still out/check 2.2 14 28.7 41.6 57.5
python3 tools/compare_ref.py
```

---

## 项目结构

```
001-flex-pressure-sensor/   ← 这一层就是完整项目，单独拷走也能跑
├─ AGENTS.md               安装、验证、渲染说明（给 AI 助手看）
├─ README.md               本文件
├─ package.json            Node 依赖（playwright 1.63.0）和快捷命令
├─ requirements.txt        Python 依赖（numpy、scipy、Pillow，只有改声音、做封面时需要）
├─ docs/                   README 用的预览图、分镜图
├─ web/
│  ├─ index.html           页面：加载字体和 three.js；网址加 ?preview 就是带进度条的预览
│  ├─ film.js              全片画面（所有镜头、文字、图表、转场都在这里）
│  ├─ particles.js         导电颗粒的位置、受压后的接触点、导电通路（最大流算法）
│  ├─ lib/                 three.js r170 和用到的 3 个扩展（不要升级）
│  └─ fonts/               中文和等宽字体（已按常用汉字裁剪）
├─ tools/
│  ├─ render.js            渲染：预览 / 单帧 / 片段 / 整片
│  ├─ audio.py             配乐 + 音效 → audio/mix.wav
│  ├─ cover.js             渲染封面用的干净画面
│  ├─ cover_compose.py     给封面排字（16:9、3:4）
│  ├─ check_env.js         检查依赖
│  └─ compare_ref.py       和参考帧对比，确认渲染结果一致
├─ audio/mix.wav           现成的配乐音效（交付成片用的就是它）
├─ 参考帧/                 从交付成片里截的 5 帧，用来核对环境
└─ LICENSES/               three.js、字体的许可证
```

## 全片时间表

| 时间 | 段落 | 画面 | 在 film.js 里找 |
|---|---|---|---|
| 0–5 秒 | 开头 | 小钢球落到薄膜上，1.0、2.0、2.5、2.75 秒……越弹越快，3 秒停稳；左上角电流曲线每落一次一个尖峰，停稳后保持一个平台；2 秒出片名 | `makeBounce`（`BA`）、`currentChart`、`renderFrame` 里 `'一层薄膜，'` |
| 5–13 秒 | 爆炸图 | 成品 → 五层在 7.0 / 7.5 / 8.0 / 8.5 秒逐层分开，每层飞入标签；11 秒高亮敏感层 | `B_SEP`、`drawLayers`（`names`、`notes`） |
| 13–14.4 秒 | 放大 | 敏感层上出现放大镜圈，倍数从 ×1 涨到 ×1000，镜圈扩到全屏进入微观 | `lensR`、`magnifier` |
| 14.4–30 秒 | 压阻原理 | 橡胶里的导电颗粒；18 / 20 / 22 / 24 秒四次加压，接触点和导电通路变多，右侧电阻曲线下降；26–28 秒因果链；28.4 秒"这就是'压阻效应'" | `drawParticles`（镜头）、`C_PRESS`、`Rof`、`particlesOverlay` |
| 30–40 秒 | 微结构增敏 | 平面和金字塔结构在 31.5 / 33 / 34.5 / 36 秒受同样的力；33–36.5 秒推近看金字塔；35 / 36 / 37.5 秒逐个出原因标签 | `drawCompare`、`D_PRESS`、`f1` / `f2` |
| 40–50 秒 | 电容式 \| 压电式 | 分屏；42 秒按下、45 秒松开、46.5 秒再按、48.5 秒再松 | `drawSplit`、`E_EV`、`ePress`、`eV` |
| 50–56 秒 | 三种常见应用 | 机械臂抓鸡蛋、机器人指尖按草莓、手腕贴片测脉搏，各 2 秒 | `APPS`、`drawGrip` / `gripF`、`drawFingertip` / `tipP`、`drawWrist` / `pulse` |
| 56–60 秒 | 收尾 | 55.6–56.6 秒闪黑；钢球轻轻落下并一直压着；总结一句 + 两张挑战卡片 | `BG`、`renderFrame` 里 `把"压力"变成了` 和 `cards` |

## 常见修改

| 想改的 | 去哪里改 |
|---|---|
| 字幕文字和出现时间 | `web/film.js` 的 `const CAPS = [...]`，每行是 `[开始秒, 结束秒, '文字']` |
| 片名 | `renderFrame` 里 `'一层薄膜，'` 和 `'怎么感觉到压力？'` |
| 收尾总结、两张挑战卡片 | `renderFrame` 里 `'一层薄膜，把"压力"变成了"电信号"'` 和 `const cards` |
| 应用段标题 | `const APPS`（三行标签）和 `'三种常见应用'` |
| 爆炸图每层的名字和说明 | `drawLayers` 里的 `names`、`notes` |
| 图表曲线和数值 | 电阻 `Rof`；平面 / 金字塔 `f1` / `f2`；电容 `drawSplit` 里的 `12 + 6.6 * ePress(tt)`；握力 `gripF`；指尖 `tipP`；脉搏 `pulse`、心率 `BEAT = 60 / 72` |
| 主色 | 文件开头的 `GOLD`、`CYAN`、`RED` |
| 镜头 | 各个 `draw…` 函数里的 `setCam(相机位置, 看向的点, 视角)`；颗粒段在 `drawParticles` 里分 4 个镜头 |
| 转场 | `renderFrame` 末尾：闪白在 `for (const c of [5, 30, 40, 50, 52, 54])`；56 秒闪黑是 `black(sm(55.6, 55.95, t) * (1 - sm(56.15, 56.6, t)))` |
| 声音 | `tools/audio.py`：配乐在 `PROG`（和弦）、`section()`（段落）、`MEL`（50–56 秒主旋律）；音效按段落写，每行 `sfx(声音, 时间, 音量, 声像)`。改完运行 `python3 tools/audio.py` |
| 封面 | `tools/cover.js` 的 `SHOTS`（机位），`tools/cover_compose.py` 顶部的文字 |

改的时候建议的顺序：浏览器预览（`node tools/render.js preview`）→ 导出几张单帧 → 渲染改动那几秒的带声片段 → 确认后渲染整片。

## 内容说明

- 片中的读数和曲线都是示意值：微观段压力每次加 5 kPa、最高 20 kPa，电阻曲线，电容 12→18.6 pF，压电电压（相对值），握力，指尖压力，心率 72 次/分。大部分图表的标题里写了"示意"或"典型波形"；电容、压电、握力这三张图的标题里没写，需要的话可以在 `drawSplit`、`drawGrip` 的 `title` 里加上。
- 微观段的"接触点"和"导电通路"数是用片中这一组颗粒按几何关系算出来的（每颗颗粒只算进一条通路），用来说明趋势，不是某个真实器件的测量值。
- 颗粒靠得很近但还没碰上时，电子也能"隧穿"过很薄的橡胶层导电；片中为了好懂，简化成了"接触"。
- 五层结构是一种典型结构，层厚做了放大；"放大 ×1000"是示意倍数。

## 许可

- 代码、配乐、音效、画面：**MIT**，见 [LICENSE](LICENSE)。可以随便用、改、商用，保留版权声明即可。
- three.js：MIT（`LICENSES/three.js-MIT.txt`）。
- Noto Sans CJK SC / Noto Serif CJK SC：SIL Open Font License 1.1（`LICENSES/Noto-CJK-OFL.txt`），本包里的是按常用汉字裁剪后的版本。
- DejaVu Sans Mono：Bitstream Vera 许可（`LICENSES/DejaVu.txt`）。

用这套代码做出了别的东西，欢迎开 Issues 或 PR 说一声。
