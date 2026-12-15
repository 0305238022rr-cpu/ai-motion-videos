// 版式：左上角（金色小标签 + 白色粗体标题 + 灰色副字，标题左侧一条金色竖线）、标注、读数、多行细线图、箭头
import { txt, tw, line, dot, ctx, clamp, MONO } from './core.js';
import { GOLD, WHITE, GRAY } from './look.js';

export { caption } from './core.js';   // 字幕：白字居中，底部压一层暗渐变

// 左上角标题。tag：金色小标签（「原理」「芯片里」「应用 1/3」）；head：白色粗体；sub：灰色副字（sa：副字的不透明度）
export function title(tag, head, sub, a, o = {}) {
  if (a <= 0.003) return;
  const { x = 96, y = 112, size = 44, sa = a } = o;
  ctx.save(); ctx.globalAlpha = clamp(a); ctx.fillStyle = GOLD; ctx.shadowColor = GOLD; ctx.shadowBlur = 10; ctx.beginPath(); ctx.roundRect(x, y - 52, 4, 104, 2); ctx.fill(); ctx.restore();
  if (tag) txt(tag, x + 24, y - 28, { size: 22, weight: 700, align: 'left', color: GOLD, alpha: a, ls: 2 });
  txt(head, x + 24, y + 14, { size, weight: 800, align: 'left', color: WHITE, alpha: a });
  if (sub && sa > 0.003) txt(sub, x + 24, y + 52, { size: 24, align: 'left', color: GRAY, alpha: sa });
}

// 标注：金色小圆点 + 细引线 + 白字 + 灰副字。p 是物体上的点（画面坐标），文字在 (lx, ly)。
// align = 'left'：文字从 lx 向右排（文字在点的右边）；'right'：文字以 lx 为右端（文字在点的左边）
export function callout(p, lx, ly, head, sub, a, o = {}) {
  if (a <= 0.003) return;
  const { col = GOLD, size = 30, align = 'left', subSize = 22 } = o, s = align === 'left' ? 1 : -1;
  const ex = lx - s * 30, ey = ly - 11;   // 折点
  line(p.x, p.y, ex, ey, col, 1.2, a * 0.7); line(ex, ey, lx - s * 8, ey, col, 1.2, a * 0.7);
  dot(p.x, p.y, 7.5, col, a * 0.22); dot(p.x, p.y, 3.6, col, a);
  txt(head, lx, ly, { size, weight: 700, align, color: '#fff', alpha: a });
  if (sub) txt(sub, lx, ly + 34, { size: subSize, align, color: GRAY, alpha: a });
}

// 实心箭头 p0 → p1（屏幕坐标）。先垫一圈深色，箭头压在亮面上也看得清
export function arrow(p0, p1, col, a, w = 6, hw = 11, hl = 24) {
  if (a <= 0.003) return;
  const dx = p1.x - p0.x, dy = p1.y - p0.y, L = Math.hypot(dx, dy); if (L < 3) return;
  const ux = dx / L, uy = dy / L, h = Math.min(hl, L * 0.6);
  ctx.save(); ctx.globalAlpha = clamp(a); ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(2,4,8,0.6)'; ctx.lineWidth = w + 5; ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x - ux * h * 0.8, p1.y - uy * h * 0.8); ctx.stroke();
  ctx.strokeStyle = col; ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 14; ctx.lineWidth = w;
  ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x - ux * h * 0.8, p1.y - uy * h * 0.8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p1.x - ux * h - uy * hw, p1.y - uy * h + ux * hw); ctx.lineTo(p1.x - ux * h + uy * hw, p1.y - uy * h - ux * hw); ctx.closePath(); ctx.fill();
  ctx.restore();
}

// 读数：标签（灰）+ 数值（等宽细字），无底板。align = 'left'：从 x 向右排；'right'：以 x 为右端
export function readout(x, y, label, value, a, o = {}) {
  if (a <= 0.003) return;
  const { col = WHITE, size = 28, align = 'left', lab = '#c9d2de' } = o;
  const wl = tw(label, size - 4, 500), wv = tw(value, size, 500, MONO), gap = 14;
  const x0 = align === 'left' ? x : x - wl - gap - wv;
  txt(label, x0, y, { size: size - 4, align: 'left', color: lab, alpha: a });
  txt(value, x0 + wl + gap, y, { size, align: 'left', font: MONO, weight: 500, color: col, alpha: a });
}

// 多行细线图：rows 共用一条时间轴 xr（秒）。细线、无底板、小字号，每行线头带一个滑动亮点。
// o：{ x, y, w, rows: [{ title, yr: [最小, 最大], yt: [刻度…], alpha, series: [{ pts: [[秒, 值], …], color, width, dash, head }] }], rowH, gap, xr, alpha, xt: [刻度秒…], xLabel }
// band(k)：在画曲线之前调用，用来在图区里画竖带（电机六步）之类的底图，k = { px, py, pw, ph } 是这一行图区的位置和大小
export function chartRows(o) {
  const { x, y, w, rows, rowH = 116, gap = 34, xr, alpha = 1, xt = [], xLabel = '', band = null } = o;
  if (alpha <= 0.003) return;
  const px = x + 44, pw = w - 44;
  rows.forEach((r, i) => {
    const a = alpha * (r.alpha ?? 1); if (a <= 0.003) return;
    const yy = y + i * (rowH + gap), py = yy + 18, ph = rowH - 18;
    const M = (vx, vy) => [px + (vx - xr[0]) / (xr[1] - xr[0]) * pw, py + ph - (vy - r.yr[0]) / (r.yr[1] - r.yr[0]) * ph];
    if (r.title) txt(r.title, x, yy, { size: 21, weight: 700, align: 'left', color: '#dfe5ee', alpha: a, shadow: 0.6 });
    if (band) { ctx.save(); ctx.globalAlpha = clamp(a); band({ px, py, pw, ph, M, row: i }); ctx.restore(); }
    for (const v of r.yt) { const [, gy] = M(xr[0], v); line(px, gy, px + pw, gy, '#9fb0c8', 1, a * (v === 0 ? 0.38 : 0.13)); txt(String(v), px - 9, gy + 6, { size: 15, align: 'right', font: MONO, color: '#8e99a8', alpha: a, shadow: 0 }); }
    line(px, py + ph, px + pw, py + ph, '#c9d2de', 1.2, a * 0.55);
    for (const sr of r.series) {
      const pts = sr.pts; if (!pts || pts.length < 2) continue;
      ctx.save(); ctx.globalAlpha = clamp(a * (sr.dim ?? 0.9)); ctx.strokeStyle = sr.color; ctx.lineWidth = sr.width || 2; ctx.lineJoin = 'round'; if (sr.dash) ctx.setLineDash(sr.dash);
      ctx.beginPath(); ctx.rect(px, py - 4, pw, ph + 8); ctx.clip(); ctx.beginPath();
      pts.forEach(([vx, vy], k) => { const [xx, y2] = M(vx, vy); if (k) ctx.lineTo(xx, y2); else ctx.moveTo(xx, y2); });
      ctx.stroke(); ctx.restore();
      if (sr.head !== false) { const [vx, vy] = pts[pts.length - 1], [xx, y2] = M(vx, vy); dot(xx, y2, 9, sr.color, a * 0.22); dot(xx, y2, 3.6, sr.color, a); }
    }
  });
  // 共用的时间轴刻度：只有一行可见时紧贴这一行，第二行淡入时跟着往下挪
  const vis = rows.reduce((s, r) => s + clamp(r.alpha ?? 1), 0);
  const yb = y + vis * (rowH + gap) - gap + 22;
  for (const v of xt) { const xx = px + (v - xr[0]) / (xr[1] - xr[0]) * pw; txt(String(v), xx, yb, { size: 15, font: MONO, color: '#8e99a8', alpha, shadow: 0 }); }
  if (xLabel) txt(xLabel, px + pw, yb + 24, { size: 15, align: 'right', color: '#8e99a8', alpha, shadow: 0 });
}
