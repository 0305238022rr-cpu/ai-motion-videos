# 先读这两个文件

- **AGENTS.md**：依赖清单、各系统的安装命令、环境验证（必须做第 3 步，和参考帧对比）、渲染命令、修改规则、常见问题。
- **README.md**：文件结构、全片时间表、常见修改要改哪里。

最常用的命令：`npm run check`（检查依赖）、`node tools/render.js preview`（浏览器预览）、渲染成片（macOS / Linux：`PR=1.5 node tools/render.js film out/film.mp4 --jobs 4`；Windows PowerShell：`$env:PR='1.5'; node tools/render.js film out/film.mp4 --jobs 4`）。
