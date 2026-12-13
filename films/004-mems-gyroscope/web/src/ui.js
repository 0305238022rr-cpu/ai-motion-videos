// 版式：金色黑体粗体标题 + 灰色副字；右侧引线标注；白字居中字幕
// HUD、Ω 表盘、细线图、步骤条、应用标题等做到对应镜头时再往这里加
import { txt, tw, line, dot, ctx, clamp, W, MONO } from './core.js';

export { caption } from './core.js';   // 字幕：白字居中，底部压一层暗渐变

export const GRAY = '#a9b1bf';

// 左上角标题：金色粗体 + 灰色副字
// 标题底下的暗底：向左上角渐隐（0–1），背景亮的时候字才压得住。和标题文字分开画，换句时暗底不跟着闪
export function scrimTop(k) {
  if (k <= 0.003) return;
  const x = 96, y = 118;
  ctx.save(); ctx.globalAlpha = clamp(k); const g = ctx.createRadialGradient(x + 24, y - 58, 120, x + 24, y - 58, 820); g.addColorStop(0, 'rgba(2,5,11,0.62)'); g.addColorStop(1, 'rgba(2,5,11,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, 900); ctx.restore();
}

// 金色粗体 + 灰色副字。dy / sdy：标题 / 副字上下挪的像素；sa：副字的不透明度（默认跟标题一样）——换句时用
export function title(head, sub, a, o = {}) {
  if (a <= 0.003) return;
  const { x = 96, y = 118, size = 40, scrim = 0, dy = 0, sdy = 0, sa = a } = o;
  // scrim：标题底下垫一层向左上角渐隐的暗底（0–1），背景亮的时候字才压得住
  if (scrim > 0.003) scrimTop(scrim);
  if (head) txt(head, x, y + dy, { size, weight: 800, align: 'left', color: '#f0cf8a', alpha: a });
  if (sub && sa > 0.003) txt(sub, x, y + 44 + dy + sdy, { size: 24, align: 'left', color: GRAY, alpha: sa });
}

// 引线标注：p 是画面上的点，文字在 (lx, ly)。细引线 + 圆点，白粗体 + 灰副字
export function callout(p, lx, ly, head, sub, a, o = {}) {
  if (a <= 0.003) return;
  const { col = '#fff', size = 34 } = o, ex = lx - 30, ey = ly - 12;
  line(p.x, p.y, ex, ey, col, 1.5, a * 0.75); line(ex, ey, lx - 8, ey, col, 1.5, a * 0.75);
  dot(p.x, p.y, 4.5, col, a);
  txt(head, lx, ly, { size, weight: 700, align: 'left', color: col, alpha: a });
  if (sub) txt(sub, lx, ly + 38, { size: 24, align: 'left', color: GRAY, alpha: a });
}

// 无边框细线图：一条基线 + 几条极淡的横线 + 细字刻度，不垫底板
// o：{ x, y, w, h, alpha, title, xr: [横轴起, 横轴止], yr: [纵轴最小, 纵轴最大], yt: [刻度值…], series: [{ pts: [[横, 纵], …], color, width, dash, head }], hline: { v, label, color }, head }
// series 里的 dash：画成虚线（如 [8, 6]）；head: false 不画线头圆点
export function thinChart(o) {
  const { x, y, w, h, alpha = 1, title, xr, yr, yt = [], series = [], hline = null, head = true } = o;
  if (alpha <= 0.003) return;
  if (title) txt(title, x, y, { size: 22, weight: 700, align: 'left', color: '#e6ebf3', alpha });
  const px = x + 46, py = y + 20, pw = w - 46, ph = h - 20;
  const M = (vx, vy) => [px + (vx - xr[0]) / (xr[1] - xr[0]) * pw, py + ph - (vy - yr[0]) / (yr[1] - yr[0]) * ph];
  for (const v of yt) { const [, yy] = M(xr[0], v); line(px, yy, px + pw, yy, '#9fb0c8', 1, alpha * (v === 0 ? 0.4 : 0.15)); txt(String(v), px - 10, yy + 6, { size: 16, align: 'right', font: MONO, color: '#8e99a8', alpha, shadow: 0 }); }
  line(px, py + ph, px + pw, py + ph, '#c9d2de', 1.5, alpha * 0.8);
  if (hline) { const [, yy] = M(xr[0], hline.v); ctx.save(); ctx.globalAlpha = clamp(alpha) * 0.85; ctx.strokeStyle = hline.color || '#f0cf8a'; ctx.lineWidth = 1.5; ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.moveTo(px, yy); ctx.lineTo(px + pw, yy); ctx.stroke(); ctx.restore();
    if (hline.label) txt(hline.label, px + pw, yy - 8, { size: 18, align: 'right', weight: 700, color: hline.color || '#f0cf8a', alpha, shadow: 0 }); }
  for (const sr of series) {
    if (!sr.pts || sr.pts.length < 2) continue;
    ctx.save(); ctx.globalAlpha = clamp(alpha); ctx.strokeStyle = sr.color; ctx.lineWidth = sr.width || 2.5; ctx.lineJoin = 'round'; ctx.shadowColor = sr.color; ctx.shadowBlur = sr.dash ? 0 : 8; if (sr.dash) ctx.setLineDash(sr.dash);
    ctx.beginPath(); ctx.rect(px, py - 4, pw, ph + 8); ctx.clip(); ctx.beginPath();
    sr.pts.forEach(([vx, vy], i) => { const [xx, yy] = M(vx, vy); if (i) ctx.lineTo(xx, yy); else ctx.moveTo(xx, yy); });
    ctx.stroke(); ctx.restore();
    if (head) { const [vx, vy] = sr.pts[sr.pts.length - 1], [xx, yy] = M(vx, vy); dot(xx, yy, 10, sr.color, alpha * 0.25); dot(xx, yy, 4.5, sr.color, alpha); }
  }
}

// 步骤条：items = ['光刻', '刻蚀', '释放', '真空封装']；cur：当前是第几步（0 起；-1 表示还没开始）。当前步金色加下划线，做完的白色，没到的灰色
export function stepBar(x, y, items, cur, a) {
  if (a <= 0.003) return;
  let px = x;
  items.forEach((s, i) => {
    const w = tw(s, 28, 700), on = cur === i, done = cur > i;
    txt(s, px, y, { size: 28, weight: 700, align: 'left', color: on ? '#f0cf8a' : done ? '#e6ebf3' : '#6f7a8c', alpha: a });
    if (on) { ctx.save(); ctx.globalAlpha = clamp(a); ctx.fillStyle = '#f0cf8a'; ctx.shadowColor = '#f0cf8a'; ctx.shadowBlur = 10; ctx.fillRect(px, y + 13, w, 3); ctx.restore(); }
    px += w;
    if (i < items.length - 1) { txt('→', px + 14, y, { size: 24, align: 'left', color: '#6f7a8c', alpha: a }); px += 28 + tw('→', 24) + 14; }
  });
}
