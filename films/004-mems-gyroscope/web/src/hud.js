// S3 原理段（13–33 秒）的 2D 叠加层：标题、HUD（Ω 表盘、读数、曲线、臂尖轨迹）、驱动 / 科里奥利力箭头、公式、标注、结论
// 3D 画面由 s_fork.js 画完后调用 drawHud(t, cam)。画面上的位移用 sim.js 的 xvis / zvis（侧向位移放大 500 倍、相位滞后放大到 LAGVIS）
import { V, W, ctx, proj, txt, tw, line, dot, sm, clamp, bottomShade, MONO } from './core.js';
import { title, callout, thinChart, GRAY } from './ui.js';
import { TH, FORK } from './models/fork.js';
import { PACK, Y_STR, FLOOR } from './models/pack.js';
import { omega, fcor, F100, zd, xvis, zvis, LAGVIS, cap, yaw } from './sim.js';

const GOLD = '#f0cf8a', CYAN = '#8fe6ff', X0 = 1336, X1 = 1830;
const FY = Y_STR + PACK.RISE + FLOOR + TH;   // 音叉顶面的高度（13 秒以后三层已经分开）
const ZA = -30;                              // 箭头所在的 z：两臂中段
const fmt = (v, d, u) => (v < -0.5 * 10 ** -d ? '-' : '+') + Math.abs(v).toFixed(d) + u;   // 不会出“-0.00”

// 实心箭头：p0 → p1（屏幕坐标）
function arrow(p0, p1, col, a, w = 7, hw = 12, hl = 26) {
  if (a <= 0.003) return;
  const dx = p1.x - p0.x, dy = p1.y - p0.y, L = Math.hypot(dx, dy); if (L < 3) return;
  const ux = dx / L, uy = dy / L, h = Math.min(hl, L * 0.6);
  ctx.save(); ctx.globalAlpha = clamp(a); ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(2,6,14,0.6)'; ctx.lineWidth = w + 5; ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x - ux * h * 0.8, p1.y - uy * h * 0.8); ctx.stroke();   // 先垫一圈深色，箭头压在亮硅面上也看得清
  ctx.strokeStyle = col; ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 14; ctx.lineWidth = w;
  ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x - ux * h * 0.8, p1.y - uy * h * 0.8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p1.x - ux * h - uy * hw, p1.y - uy * h + ux * hw); ctx.lineTo(p1.x - ux * h + uy * hw, p1.y - uy * h - ux * hw); ctx.closePath(); ctx.fill();
  ctx.restore();
}

// Ω 表盘：-150…+150 °/s，0 在正上方，顺时针为正
function dial(cx, cy, r, om, a) {
  const A = v => (-135 + 270 * (v + 150) / 300) * Math.PI / 180 - Math.PI / 2;
  ctx.save(); ctx.globalAlpha = clamp(a); ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(159,176,200,0.35)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, r, A(-150), A(150)); ctx.stroke();
  if (Math.abs(om) > 0.5) { ctx.strokeStyle = GOLD; ctx.lineWidth = 5; ctx.shadowColor = GOLD; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(cx, cy, r, Math.min(A(0), A(om)), Math.max(A(0), A(om))); ctx.stroke(); ctx.shadowBlur = 0; }
  ctx.restore();
  for (const v of [-100, 0, 100]) { const an = A(v), c = Math.cos(an), s = Math.sin(an); line(cx + c * (r - 9), cy + s * (r - 9), cx + c * (r + 9), cy + s * (r + 9), v === 0 ? '#fff' : '#c9d2de', 2, a); }
  const an = A(om); line(cx, cy, cx + Math.cos(an) * (r - 6), cy + Math.sin(an) * (r - 6), '#fff', 3, a); dot(cx, cy, 5, '#fff', a);
}

// 臂尖轨迹：横轴是驱动位移 x_{d}（µm），纵轴是侧向位移 z（µm，画面上放大 500 倍）。Ω = 0 时是一条直线，Ω ≠ 0 时是椭圆
function traj(x, y, w, h, t, a) {
  txt('臂尖轨迹（示意）', x, y, { size: 22, weight: 700, align: 'left', color: '#e6ebf3', alpha: a });
  const cx = x + w / 2, cy = y + 20 + (h - 20) / 2, k = Math.min((w - 16) / 11, (h - 36) / 8.4);   // px / µm
  line(cx - 5.4 * k, cy, cx + 5.4 * k, cy, '#c9d2de', 1, a * 0.45); line(cx, cy - 3.9 * k, cx, cy + 3.9 * k, '#c9d2de', 1, a * 0.45);
  txt('x_{d}', cx + 5.4 * k, cy + 22, { size: 18, align: 'right', color: GRAY, alpha: a }); txt('z', cx + 9, cy - 3.9 * k + 6, { size: 18, align: 'left', color: GRAY, alpha: a });
  ctx.save(); ctx.lineCap = 'round'; ctx.shadowColor = CYAN; ctx.shadowBlur = 8; ctx.strokeStyle = CYAN; ctx.lineWidth = 2.5;   // 最近 1.25 秒的轨迹，越新越亮
  const N = 150, T = 1.25; let px = null, py = null;
  for (let i = 0; i <= N; i++) {
    const s = t - T + T * i / N, qx = cx + xvis(s) * k, qy = cy - zvis(s, LAGVIS) * k;
    if (px !== null) { ctx.globalAlpha = clamp(a * (0.08 + 0.92 * Math.pow(i / N, 1.5))); ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(qx, qy); ctx.stroke(); }
    px = qx; py = qy;
  }
  ctx.restore();
  dot(cx + xvis(t) * k, cy - zvis(t, LAGVIS) * k, 10, '#fff', a * 0.25); dot(cx + xvis(t) * k, cy - zvis(t, LAGVIS) * k, 4.5, '#fff', a);
  const om = omega(t), on = Math.abs(om) >= 5;
  txt(on ? (om > 0 ? 'Ω ≠ 0：椭圆' : 'Ω 反向：椭圆反向') : 'Ω = 0：直线', cx, y + h + 26, { size: 20, weight: 700, color: on ? GOLD : GRAY, alpha: a });
}

export function drawHud(t, cam) {
  const a = sm(13.0, 13.4, t) * (1 - sm(32.7, 33.0, t));
  // 左上角标题：12.9 秒起从下方淡入，接替「拆开看」那一行（暗底由 s_fork.js 一直垫着，这里不重复画）
  const ti = sm(12.9, 13.3, t);
  if (ti > 0.003) title('原理：振动 + 科里奥利力', '振动慢放 · 侧向位移放大 500 倍', ti * (1 - sm(32.7, 33.0, t)), { dy: 16 * (1 - ti) });
  if (a <= 0.003) return;
  // 右侧信息栏底下垫一层向右渐深的暗底：密封圈的金线会从读数后面穿过
  ctx.save(); const g = ctx.createLinearGradient(1180, 0, 1340, 0); g.addColorStop(0, 'rgba(2,5,11,0)'); g.addColorStop(1, 'rgba(2,5,11,0.6)'); ctx.fillStyle = g;
  for (let y = 0; y < 900; y += 5) { const k = y < 720 ? 1 : 1 - (y - 720) / 180; if (k <= 0) break; ctx.globalAlpha = clamp(a * k); ctx.fillRect(1180, y, W - 1180, 5); }   // 底边渐隐，看不出暗底的边
  ctx.restore();

  const om = omega(t), ya = yaw(t), c = Math.cos(ya), s = Math.sin(ya);
  const rot = (x, y, z) => V(c * x + s * z, y, -s * x + c * z);   // 芯片绕 y 轴转过的角度
  const xd = xvis(t), zv = zvis(t, LAGVIS);
  // 金色双向箭头「驱动」：13.3–17.0 秒
  const da = sm(13.3, 13.6, t) * (1 - sm(16.8, 17.1, t));
  if (da > 0.003) {
    const p0 = proj(rot(-55, FY + 16, ZA), cam), p1 = proj(rot(55, FY + 16, ZA), cam);
    arrow(p1, p0, GOLD, da); arrow(p0, p1, GOLD, da);
    txt('驱动', (p0.x + p1.x) / 2, (p0.y + p1.y) / 2 - 24, { size: 30, weight: 700, color: GOLD, alpha: da });
  }
  // 青色 F 箭头：垂直于驱动方向，长度跟着科里奥利力走（两端为零、中点最大）；两臂受力相反
  const f = fcor(t) / F100;
  if (Math.abs(f) > 0.04) for (const sx of [-1, 1]) {
    const bx = sx * (FORK.XC + xd), bz = ZA + sx * zv, len = 105 * sx * f;
    arrow(proj(rot(bx, FY + 16, bz), cam), proj(rot(bx, FY + 16, bz + len), cam), CYAN, a * sm(0.04, 0.2, Math.abs(f)));
  }
  const fp = proj(rot(FORK.XC - 80, FY + 16, ZA), cam);   // “F”标在右臂内侧，不跟着箭头来回跳
  txt('F', fp.x, fp.y + 12, { size: 34, weight: 700, color: CYAN, alpha: a * sm(20, 60, Math.abs(om)) });

  // HUD：Ω 表盘 + 数值、三行读数
  dial(X0 + 62, 178, 54, om, a);
  txt('角速度 Ω（示意）', X0 + 150, 150, { size: 22, align: 'left', color: GRAY, alpha: a });
  txt(Math.abs(om) < 0.5 ? '0 °/s' : fmt(om, 0, ' °/s'), X0 + 150, 208, { size: 44, weight: 700, align: 'left', font: MONO, color: Math.abs(om) < 0.5 ? '#fff' : GOLD, alpha: a });
  const z = zd(t, LAGVIS), cz = cap(z);
  for (const [i, lab, val, col] of [[0, '驱动位移 x_{d}', fmt(xd, 2, ' µm'), GOLD], [1, '侧向位移 z', fmt(z * 1e9, 1, ' nm'), CYAN], [2, '电容差 ΔC', fmt((cz.C2 - cz.C1) * 1e15, 3, ' fF'), '#fff']]) {
    const y = 268 + i * 40;
    txt(lab, X0, y, { size: 24, align: 'left', color: '#c9d2de', alpha: a }); txt(val, X1, y, { size: 26, weight: 700, align: 'right', font: MONO, color: col, alpha: a });
  }
  // 细线图：侧向位移 z（nm），13–33 秒从左画到右
  const pts = []; for (let q = 13; q <= t + 1e-6; q += 1 / 60) pts.push([q, zd(q, LAGVIS) * 1e9]);
  thinChart({ x: X0, y: 398, w: 292, h: 150, alpha: a, title: '侧向位移 z（nm）', xr: [13, 33], yr: [-9, 9], yt: [-7, 0, 7], series: [{ pts, color: CYAN, width: 2 }] });
  traj(X0 + 320, 398, 174, 150, t, a);

  // 公式和两行说明：23.0 / 24.0 / 25.0 秒，28.6 秒前收掉
  const fa = a * (1 - sm(28.3, 28.7, t));
  txt('F = 2·m·Ω·v', X0, 650, { size: 42, weight: 700, align: 'left', font: MONO, color: GOLD, alpha: fa * sm(23.0, 23.3, t) });
  txt('100 °/s → 侧向位移约 7 nm', X0, 702, { size: 26, align: 'left', alpha: fa * sm(24.0, 24.3, t) });
  txt('比驱动振幅小 700 倍', X0, 744, { size: 26, align: 'left', alpha: fa * sm(25.0, 25.3, t) });
  // 27.0 秒：检测梳齿标注
  const ca = sm(27.0, 27.3, t) * (1 - sm(28.4, 28.7, t));
  if (ca > 0.003) callout(proj(rot(FORK.XC, FY, -358), cam), 1040, 215, '检测梳齿', '侧向位移 → 电容差', ca, { col: CYAN });
  // 29.0–32.8 秒：结论
  const ka = sm(29.0, 29.4, t) * (1 - sm(32.6, 32.9, t));
  if (ka > 0.003) {
    bottomShade(260, ka);
    // 科里奥利力不是和振动并列的“原料”，而是振动加转动才出现的：F = 2·m·Ω·v。测出这个力（经侧向位移、电容差）就得到角速度
    const s1 = '振动 + 转动 → 科里奥利力 → 测出', s2 = '角速度', w1 = tw(s1, 56, 800), w2 = tw(s2, 56, 800), x = Math.round((W - w1 - w2) / 2);
    txt(s1, x, 986, { size: 56, weight: 800, align: 'left', alpha: ka }); txt(s2, x + w1, 986, { size: 56, weight: 800, align: 'left', color: GOLD, alpha: ka });
  }
}
