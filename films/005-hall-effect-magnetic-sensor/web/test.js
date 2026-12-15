// 单镜头测试入口：web/test.html?shot=s_cam（镜头文件在 web/src/shots/，不带 .js）
// 配合渲染工具：$env:PAGE='web/test.html?shot=s_cam'; $env:PR='1.5'; node tools/render.js still out/cam 44.5 45.5
// 镜头模块要导出 build() 和 draw(t)（t 是成片里的绝对秒数）
import { W, H, ctx, SANS, SERIF, MONO } from './src/core.js';
const name = new URLSearchParams(location.search).get('shot');
const shot = await import(`./src/shots/${name}.js`);
window.renderFrame = function (t) {
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none'; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  shot.draw(t);
  return true;
};
window.ready = (async () => {
  for (const f of [`500 40px ${SANS}`, `700 40px ${SANS}`, `800 40px ${SANS}`, `700 40px ${SERIF}`, `500 40px ${MONO}`, `700 40px ${MONO}`]) await document.fonts.load(f, '中文 Aa0');
  shot.build();
  return true;
})();
