# AI 动效视频合集

**用 AI 智能体从零做出来的动效 / 科普视频，源码全部开放。**

> ▶ 观看成片：[B 站](https://www.bilibili.com/video/BV1EkCez9EmN/) · [抖音](https://www.douyin.com/video/7717142665750016229)

这个仓库收集我自己用 Claude、DeepSeek、Gemini 等智能体做出来的动效视频。共同点是：**每一帧画面、每一条音频都是代码跑出来的** —— 没有剪辑软件里拖的时间轴，也没有下载来的素材。

两条技术路线：

| 路线 | 怎么做 | 状态 |
|---|---|---|
| **纯代码** | three.js / Canvas / WebGL 逐帧绘制，配乐和音效用 numpy 合成。**零外部素材**，`git clone` 后重渲能得到一模一样的片子 | 已有作品（001、003） |
| **Blender 渲染** | 智能体驱动 Blender 做建模、材质、动画，bpy 脚本可复现，再合成音轨 | 已有作品（002） |

---

## 作品

| # | 作品 | 规格 | 技术路线 | 源码 | 成片 |
|---|---|---|---|---|---|
| 001 | 《柔性压力传感器原理》 | 60 秒 · 1920×1080 · 60 fps | 纯代码：three.js r170 + Canvas 2D + numpy 合成音轨 | [films/001-flex-pressure-sensor](films/001-flex-pressure-sensor/) | [B 站](https://www.bilibili.com/video/BV1EkCez9EmN/) · [抖音](https://www.douyin.com/video/7717142665750016229) · [mp4](https://github.com/0305238022rr-cpu/ai-motion-videos/releases/tag/v1.0.0-flex-pressure-sensor) |
| 002 | 《有机-无机杂化闪烁体玻璃（含室温磷光）》 | 79 秒 · 1920×1080 · 24 fps | Blender 4.2 Cycles 程序化建场 + PangoCairo 2D 图表 | [films/002-scintillator-glass](films/002-scintillator-glass/) | [mp4](https://github.com/0305238022rr-cpu/ai-motion-videos/releases/tag/v1.0.0-scintillator-glass) |
| 003 | 《MEMS 加速度计原理》 | 60 秒 · 1920×1080 · 60 fps | 纯代码：three.js r170 + Canvas 2D + numpy 合成音轨 | [films/003-mems-accelerometer](films/003-mems-accelerometer/) | [mp4](https://github.com/0305238022rr-cpu/ai-motion-videos/releases/tag/v1.0.0-mems-accelerometer) |
| 004 | 《MEMS 陀螺仪原理》 | 60 秒 · 1920×1080 · 60 fps | 纯代码：three.js r170（单光源 · 金属质感）+ Canvas 2D + numpy/scipy 合成音轨 | [films/004-mems-gyroscope](films/004-mems-gyroscope/) | [mp4](https://github.com/0305238022rr-cpu/ai-motion-videos/releases/tag/v1.0.0-mems-gyroscope) |
| 005 | 《霍尔效应磁传感器》 | 60 秒 · 1920×1080 · 60 fps | 纯代码：three.js r170（暗场 · 磁感线）+ Canvas 2D + numpy/scipy 合成音轨 | [films/005-hall-effect-magnetic-sensor](films/005-hall-effect-magnetic-sensor/) | [mp4](https://github.com/0305238022rr-cpu/ai-motion-videos/releases/tag/v1.1.0-hall-effect-magnetic-sensor) |

[![《柔性压力传感器原理》分镜](films/001-flex-pressure-sensor/docs/storyboard.jpg)](films/001-flex-pressure-sensor/docs/preview.jpg)
[![《有机-无机杂化闪烁体玻璃》分镜](films/002-scintillator-glass/docs/storyboard.jpg)](films/002-scintillator-glass/docs/preview.jpg)
[![《MEMS 加速度计原理》分镜](films/003-mems-accelerometer/docs/storyboard.jpg)](films/003-mems-accelerometer/docs/preview.jpg)
[![《MEMS 陀螺仪原理》分镜](films/004-mems-gyroscope/docs/storyboard.jpg)](films/004-mems-gyroscope/docs/preview.jpg)
[![《霍尔效应磁传感器》分镜](films/005-hall-effect-magnetic-sensor/docs/storyboard.jpg)](films/005-hall-effect-magnetic-sensor/docs/preview.jpg)

---

## 下载与使用

| 我想…… | 怎么做 |
|---|---|
| **只下载源码，不装任何东西** | 本页右上角绿色 **`Code`** 按钮 → **`Download ZIP`** |
| **直接要成片 mp4 文件** | **[Releases](https://github.com/0305238022rr-cpu/ai-motion-videos/releases)** 里下载（1080p60 原片，不是从视频网站扒的压缩版） |
| **跑某一部片子** | 见下面「三行跑起来」 |
| **先在手机上看一遍** | 见作品表里的 B 站 / 抖音链接 |
| **拿这套代码做自己的视频** | `films/` 下每部都是完整模板，许可见文末 |

> 为什么成片放在 Releases 而不是直接塞进仓库：`.mp4` 一旦 `git push` 进去就永久留在提交历史里，
> 之后删掉文件也降不下仓库体积，每个人 `git clone` 都要多下几十 MB。Releases 是独立存储，
> 不占仓库体积，想换版本随时删。

### 三行跑起来（以 001 为例）

```bash
git clone https://github.com/0305238022rr-cpu/ai-motion-videos.git
cd ai-motion-videos/films/001-flex-pressure-sensor
npm install && npx playwright install chromium && node tools/render.js preview
```

每一部片子的 `AGENTS.md` 里都有完整的依赖清单、各系统安装命令、渲染耗时和排错表 —— **可以直接把那个文件丢给 AI 助手照着装**。

---

## 仓库结构

```
ai-motion-videos/
├─ README.md                        本文件：合集索引
├─ AGENTS.md                        新增作品必须遵守的目录 / 发布约定
├─ LICENSE                          默认 MIT；各作品可另行声明
└─ films/
   ├─ 001-flex-pressure-sensor/     《柔性压力传感器原理》
   │  ├─ README.md                  这一部讲什么、时间表、改哪里
   │  ├─ AGENTS.md                  装环境、验证、渲染（给 AI 助手）
   │  ├─ web/ three.js + Canvas 逐帧绘制
   │  ├─ tools/ 渲染、音频合成、封面、参考帧比对
   │  ├─ audio/mix.wav
   │  ├─ 参考帧/                    从交付成片截的帧，用来校验环境
   │  ├─ docs/                      预览图、分镜
   │  ├─ LICENSES/                  第三方素材许可证
   │  └─ LICENSE
   ├─ 002-scintillator-glass/       《有机-无机杂化闪烁体玻璃》
   │  ├─ README.md
   │  ├─ AGENTS.md
   │  ├─ requirements.txt           2D 渲染依赖
   │  ├─ scripts/                   Blender 建场 · PangoCairo 2D · 剪辑混音
   │  ├─ data/timeline_config.json  79 秒版分镜表（每镜秒数/帧数）
   │  ├─ subtitles/                 配音版时间轴字幕
   │  ├─ assets/                    片头片尾背景
   │  ├─ docs/                      预览图、分镜
   │  └─ LICENSES/
   ├─ 003-mems-accelerometer/       《MEMS 加速度计原理》
   │  ├─ README.md
   │  ├─ AGENTS.md
   │  ├─ web/                       three.js 场景（src/models、src/shots）+ Canvas 逐帧绘制
   │  ├─ tools/                     渲染、音频合成、封面、参考帧比对、字体覆盖检查
   │  ├─ audio/mix.wav
   │  ├─ 参考帧/                    从交付成片截的 9 帧，用来校验环境
   │  ├─ docs/                      预览图、分镜
   │  └─ LICENSES/
   ├─ 004-mems-gyroscope/           《MEMS 陀螺仪原理》
   │  ├─ README.md
   │  ├─ AGENTS.md
   │  ├─ web/                       three.js 场景（src/models、src/shots）+ Canvas 逐帧绘制
   │  ├─ tools/                     渲染、音频合成、封面、参考帧比对、字体覆盖检查
   │  ├─ audio/mix.wav
   │  ├─ 参考帧/                    从交付成片截的 9 帧，用来校验环境
   │  ├─ docs/                      预览图、分镜
   │  └─ LICENSES/
   └─ 005-hall-effect-magnetic-sensor/  《霍尔效应磁传感器》
      ├─ README.md
      ├─ AGENTS.md
      ├─ web/                       three.js 场景（src/models、src/shots）+ Canvas 逐帧绘制
      ├─ tools/                     渲染、音频合成、封面、参考帧比对、字体覆盖检查
      ├─ audio/mix.wav
      ├─ 参考帧/                    从交付成片 v1.1.0 截的 9 帧，用来校验环境
      ├─ docs/                      预览图、分镜
      └─ LICENSES/
```

## 加一部新作品的约定

短版（完整版见 [AGENTS.md](AGENTS.md)）：

1. 新建 `films/<下一个序号>-<英文短名>/`，序号连续、小写加连字符；
2. 片子内部自带 `README.md` + `AGENTS.md`，**能被人从零复现**（依赖版本锁定、素材自带、给参考帧）；
3. **成片 mp4、`.blend`、资产包不进 Git**，挂到 Releases，tag 用 `vX.Y.Z-<短名>`；
4. 更新根目录 README 的作品表。

## 许可

- 仓库根目录与各作品默认 **MIT**（见 [LICENSE](LICENSE)）：可以随便用、改、商用，保留版权声明即可。
- 某部作品若另行授权，以该作品目录下的 `LICENSE` 为准。
- 第三方素材（字体、three.js、模型等）各自遵循其许可证，逐部列在对应目录的 `LICENSES/` 里。

用这套代码做出了别的东西，欢迎开 Issues 或 PR 说一声。
