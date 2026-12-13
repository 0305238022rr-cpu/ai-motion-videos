// MEMS 加速度计原理 · 60 秒 · 1920×1080 · 60 帧 · 120 拍/分（一拍 0.5 秒，一小节 2 秒）
// 每一帧只由时间 t 决定：window.renderFrame(t) 画出第 t 秒的画面。改哪一段，就只需要重渲那一段。
import { W, H, ctx, SANS, SERIF, MONO, flash, black, caption, win, sm } from './src/core.js';
import * as chip from './src/shots/s_chip.js';
import * as phone from './src/shots/s_phone.js';
import * as fab from './src/shots/s_fab.js';
import * as axes from './src/shots/s_axes.js';
import * as apps from './src/shots/s_apps.js';

const SHOTS = [chip, phone, fab, axes, apps];
const CAPS = [
  [6.0, 12.8, '封装里面：一块悬空的硅，挂在弹簧上'],
  [15.3, 19.0, '静止时，两侧电容相等'],
  [19.4, 23.8, '一加速，质量块因为惯性滞后'],
  [25.4, 30.6, '位移只有几纳米，电容差却算得出来'],
  [31.8, 38.8, '它不是装上去的，而是像芯片一样“刻”出来的'],
  [40.0, 42.8, '三轴同时测量'],
];
function captions(t) { if (window.NOCAP) return; for (const [a, b, s] of CAPS) caption(s, win(t, a, b, 0.15, 0.22)); }

window.renderFrame = function (t) {
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none'; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  if (t < 5) phone.drawHook(t);
  else if (t < 31) chip.draw(t);
  else if (t < 39) fab.draw(t);
  else if (t < 43) axes.draw(t);
  else if (t < 47) apps.drawDrone(t);
  else if (t < 51) phone.drawApp(t);
  else if (t < 55) apps.drawAirbag(t);
  else phone.drawOutro(t);
  // 转场：段落之间闪白，55 秒闪黑
  if (!window.CLEAN) {
    for (const c of [5, 31, 39, 43, 47, 51]) flash(0.8 * Math.exp(-Math.abs(t - c) * 10) * (t < c ? sm(c - 0.2, c, t) : 1));
    black(sm(54.65, 55.0, t) * (1 - sm(55.25, 55.7, t)));   // 镜头切换放在全黑的时候：先压黑再切，不会出现“先暗一下、再黑一下”两次闪黑
  }
  captions(t);
  black(sm(59.55, 60.0, t));
  return true;
};
window.ready = (async () => {
  for (const f of [`500 40px ${SANS}`, `700 40px ${SANS}`, `800 40px ${SANS}`, `700 40px ${SERIF}`, `500 40px ${MONO}`, `700 40px ${MONO}`]) await document.fonts.load(f, '中文 Aa0');
  for (const s of SHOTS) s.build();
  return true;
})();
