// MEMS 陀螺仪原理 · 60 秒 · 1920×1080 · 60 帧 · 120 拍/分（一拍 0.5 秒，一小节 2 秒）
// 每一帧只由时间 t 决定：window.renderFrame(t) 画出第 t 秒的画面。改哪一段，就只需要重渲那一段。
// 镜头：S1 钩子 0–5 → S2 拆开看 + S3 原理 5–33 → S4 制造 33–39 → S5 三轴 39–43 → S6 相机 43–47 / 无人机 47–51 / 卫星 51–55 → S7 收尾 55–60
import { W, H, ctx, SANS, SERIF, MONO, flash, black, caption, win, sm } from './src/core.js';
import * as top from './src/shots/s_top.js';
import * as fork from './src/shots/s_fork.js';
import * as fab from './src/shots/s_fab.js';
import * as tri from './src/shots/s_tri.js';
import * as cam from './src/shots/s_cam.js';
import * as drone from './src/shots/s_drone.js';
import * as sat from './src/shots/s_sat.js';
import * as end from './src/shots/s_end.js';

const SHOTS = [top, fork, fab, tri, cam, drone, sat, end];
// 镜头表：[从第几秒起, 镜头]。切换点都落在 0.5 秒格子上
const CUTS = [[0, top], [5, fork], [33, fab], [39, tri], [43, cam], [47, drone], [51, sat]];
const FLASHS = [33, 39, 43, 47, 51];   // 镜头切换处的闪白（5 秒不切镜：钩子的芯片镜头和「拆开看」是同一个场景、同一个机位，直接连着播）
// 字幕：[入, 出, 文字]。换镜头后约 1 秒出字；停留时间 ≥ 字数 ÷ 4 + 1.2 秒
const CAPS = [
  [6.0, 12.8, '拆开看：两根悬空的硅臂，像一把音叉'],
  [13.3, 17.0, '先让两根硅臂来回振动'],
  [17.4, 22.2, '一转，科里奥利力把硅臂推向侧面'],
  [23.4, 28.6, '侧向位移只有几纳米，电容差算得出来'],
  [33.8, 38.8, '像芯片一样刻出来，再抽成真空封好'],
  [40.0, 42.8, '三轴同时测量'],
];
function captions(t) { if (window.NOCAP) return; for (const [a, b, s] of CAPS) caption(s, win(t, a, b, 0.15, 0.22)); }

window.renderFrame = function (t) {
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none'; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  if (t < 55.25) { let s = CUTS[0][1]; for (const [a, m] of CUTS) if (t >= a) s = m; s.draw(t); }
  else end.draw(t);
  if (!window.CLEAN) {
    for (const c of FLASHS) flash(0.8 * Math.exp(-Math.abs(t - c) * 10) * (t < c ? sm(c - 0.2, c, t) : 1));
    // 卫星 → 收尾：54.65–55.25 压黑，55.25 切到收尾场景后渐亮；59.55–60 渐黑
    black(t < 55.25 ? sm(54.65, 55.25, t) : Math.max(1 - sm(55.25, 55.7, t), sm(59.55, 60, t)));
  }
  captions(t);
  return true;
};
window.ready = (async () => {
  for (const f of [`500 40px ${SANS}`, `700 40px ${SANS}`, `800 40px ${SANS}`, `700 40px ${SERIF}`, `500 40px ${MONO}`, `700 40px ${MONO}`]) await document.fonts.load(f, '中文 Aa0');
  for (const s of SHOTS) s.build();
  return true;
})();
