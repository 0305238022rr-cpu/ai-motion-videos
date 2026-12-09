# 第三方素材与字体说明

本仓库**不打包**字体文件和音频素材，只记录来源与许可。你在复现时自己安装 / 自行准备。

## 字体（必需，装任意一个即可）

| 字体 | 用途 | 许可 | 来源 |
|---|---|---|---|
| MiSans | 2D 文字的优先字体（`gfx_common.py:19` 的 `FONT_FAMILY` 第一位） | 小米 MiSans 字体许可（免费商用，见官方页面） | https://hyperos.mi.com/font/ |
| Noto Sans CJK SC | 兜底中文字体，也是 `.ass` 字幕声明的字体 | SIL Open Font License 1.1 | https://github.com/notofonts/noto-cjk |

字体文件不随仓库分发，装到系统里由 Pango/fontconfig 自动匹配即可。

## 背景音乐

成片里的 BGM 来自**商业素材库**，版权不在本项目作者手上：

- 因此 **`bgm.mp3` 不在仓库里**，也不在任何 Release 附件里；
- 仓库里的成片 mp4 内嵌了这段 BGM，属于作品展示用途；如果你要把画面用于商业场景，请替换成你自己有授权的音乐；
- 重新混音时，把新 BGM 放到 `build/uploaded/bgm.mp3` 即可，时长和响度见 `scripts/21_slice_and_assemble_v12.py`。

## 软件

| 软件 | 用途 | 许可 |
|---|---|---|
| Blender 4.2 | 3D 建场与 Cycles 渲染 | GPL v3+（只作为工具使用，输出画面不受 GPL 约束） |
| Pango / cairo | 2D 文字与矢量绘制 | LGPL / MPL |
| ffmpeg | 帧序列编码、混音、字幕烧录 | LGPL / GPL（取决于编译选项） |
| Pillow / numpy | 2D 辅助 | MIT / BSD |

## 旁白

旁白为 AI 语音合成生成，原始录音块未提供。若要发布配音版，请注意所用 TTS 服务的使用条款，并自行确认声音用于公开发布的授权。
