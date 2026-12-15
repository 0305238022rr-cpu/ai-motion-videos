// 霍尔效应磁传感器 · 60 秒 · 1920×1080 · 60 帧 · 120 拍/分（一拍 0.5 秒，一小节 2 秒）
// 每一帧只由时间 t 决定：window.renderFrame(t) 画出第 t 秒的画面。改哪一段，就只需要重渲那一段。
// 镜头：S1 钩子 0–5 → S2 原理 5–24 → S3 为什么用半导体 24–27.5（和 S2 同一个镜头）→ S4 芯片里 27.5–34.5 → S5 电机 34.5–41.5 → S6 电流 41.5–48 → S7 角度 48–54.5 → S8 收尾 54.5–60
import { W, H, ctx, SANS, SERIF, MONO, black, caption, win, sm } from './src/core.js';
import * as hook from './src/shots/s_hook.js';
import * as princ from './src/shots/s_princ.js';
import * as chip from './src/shots/s_chip.js';
import * as motor from './src/shots/s_motor.js';
import * as curr from './src/shots/s_curr.js';
import * as angle from './src/shots/s_angle.js';
import * as end from './src/shots/s_end.js';

const SHOTS = [hook, princ, chip, motor, curr, angle, end];
// 镜头表：[从第几秒起, 镜头]。切换点都落在 0.5 秒格子上
const CUTS = [[0, hook], [5, princ], [27.5, chip], [34.5, motor], [41.5, curr], [48, angle], [54.5, end]];
// 字幕：[入, 出, 文字]。换镜头后约 1 秒出字；停留时间 ≥ 字数 ÷ 4 + 1.2 秒；钩子、对比、应用、收尾不放字幕
const CAPS = [
  [6.0, 10.0, '电子在薄片里定向流动'],
  [10.5, 14.5, '磁场把电子推向一侧'],
  [15.0, 19.5, '电荷堆积，直到两种力平衡'],
  [19.5, 24.0, '两侧的电压差：霍尔电压'],
  [30.5, 34.5, '旋转电流，抵消零点误差'],
];
function captions(t) { if (window.NOCAP) return; for (const [a, b, s] of CAPS) caption(s, win(t, a, b, 0.15, 0.22)); }

window.renderFrame = function (t) {
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none'; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  let s = CUTS[0][1]; for (const [a, m] of CUTS) if (t >= a) s = m;
  s.draw(t);
  if (!window.CLEAN) for (const [c] of CUTS.slice(1)) black(t < c ? sm(c - 0.15, c, t) : 1 - sm(c, c + 0.25, t));   // 切镜：切点前 0.15 秒压黑、切后 0.25 秒亮起，不用闪白
  captions(t);
  return true;
};
window.ready = (async () => {
  for (const f of ['500 40px ' + SANS, '700 40px ' + SANS, '800 40px ' + SANS, '700 40px ' + SERIF, '500 40px ' + MONO, '700 40px ' + MONO]) await document.fonts.load(f, '中文 Aa0');
  for (const s of SHOTS) s.build();
  return true;
})();
