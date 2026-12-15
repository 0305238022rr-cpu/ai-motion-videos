// 镜头 S7 应用 3（48–54.5 秒）：位置检测 · 角度。转轴上的圆片磁铁在芯片正上方转过 450°，磁感线跟着转：从 N 半片下来落在芯片顶面和侧面，穿过芯片再回到 S 半片；
// 青色箭头贴在芯片顶面上，是芯片处的磁场方向；右侧：表盘、读数，以及 B_{x}、B_{y} 两条正弦叠在一行里
import { THREE, V, W, H, ctx, proj, draw3D, vignette, sm, eio, lerp, txt, line, clamp, MONO } from '../core.js';
import { newLook, aim, place, filmGrain, backdrop, fieldT, GOLD, CYAN, GRAY, DEG } from '../look.js';
import { title, callout, chartRows, readout } from '../ui.js';
import { buildAngleSense, AS } from '../models/anglesense.js';
import { angTheta, angBx, angBy } from '../sim.js';

const S = {}, X = 1276, CW = 548, AZ = 24 * DEG, XR = 0;

// 表盘：俯视（0° 在右，逆时针为正），和 3D 画面里箭头的转法一致
function dial(th, a) {
  if (a <= 0.003) return;
  const cx = 1362, cy = 316, r = 72;
  ctx.save(); ctx.globalAlpha = clamp(a); ctx.strokeStyle = '#c9d2de'; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
  for (let d = 0; d < 360; d += 30) { const an = -d * DEG, L = d % 90 === 0 ? 14 : 8; ctx.beginPath(); ctx.moveTo(cx + Math.cos(an) * r, cy + Math.sin(an) * r); ctx.lineTo(cx + Math.cos(an) * (r - L), cy + Math.sin(an) * (r - L)); ctx.stroke(); }
  ctx.strokeStyle = ctx.fillStyle = CYAN; ctx.shadowColor = CYAN; ctx.shadowBlur = 12; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(-th) * (r - 8), cy + Math.sin(-th) * (r - 8)); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, 7); ctx.fill(); ctx.restore();
  for (const [s, x, y] of [['0°', cx + r + 22, cy + 6], ['90°', cx, cy - r - 12], ['180°', cx - r - 28, cy + 6], ['270°', cx, cy + r + 26]]) txt(s, x, y, { size: 15, font: MONO, color: '#8e99a8', alpha: a, shadow: 0 });
}

export function build() {
  S.L = newLook({ ei: 1, key: 2.6, angle: 0.16, floor: { unit: 3, y: -AS.BT } });
  S.A = buildAngleSense(); S.L.scene.add(S.A.group);
  S.cam = new THREE.PerspectiveCamera(30, W / H, 0.5, 400);
}

export function draw(t) {
  fieldT(t);
  const th = angTheta(t), deg = Math.round(th / DEG) % 360, fa = sm(48.4, 48.8, t);   // fa：磁场方向箭头和轴线
  S.A.set({ th, xray: XR, arrow: fa });
  place(S.cam, { az: AZ, el: 30 * DEG, dist: lerp(18, 17, eio((t - 48) / 6.5)), look: V(0, 1.7, 0), sx: -300, sy: 40 });
  aim(S.L, 26, V(0, 1.0, 0));
  backdrop({ cx: 700, cy: 560 });
  draw3D(S.L.scene, S.cam, 0.7);
  vignette(); filmGrain(t, 0.035);

  title('应用 3/3', '位置检测 · 角度', '磁铁转多少度，芯片读多少度', sm(48.3, 48.7, t));
  // 转轴中心 → 芯片中心：一条细虚线（从磁铁下沿露出来的地方画起），一眼看出芯片在磁铁正下方
  if (fa > 0.003) {
    const c = S.cam.position, D = Math.hypot(c.x, c.z), y0 = (AS.YM - AS.T / 2 - AS.R * c.y / D) / (1 - AS.R / D);
    const p0 = proj(V(0, y0, 0), S.cam), p1 = proj(V(0, 1.1, 0), S.cam);
    ctx.save(); ctx.globalAlpha = 0.7 * fa; ctx.strokeStyle = '#e6ecf5'; ctx.lineWidth = 1.6; ctx.setLineDash([7, 6]); ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke(); ctx.restore();
  }
  let a = sm(49.5, 49.8, t);
  if (a > 0.003) callout(proj(V(-0.5, AS.YM + 0.62, 0.25), S.cam), 560, 330, '磁铁 · 装在转轴上', null, a, { align: 'right' });
  a = sm(50.5, 50.8, t);
  if (a > 0.003) callout(proj(V(1.0, 1.0, 0.5), S.cam), 930, 900, '3D 霍尔 · 读出磁场方向', null, a);

  // 右侧：表盘 + 读数 + 一行两条正弦
  const ca = sm(48.5, 48.9, t);
  dial(th, ca);
  txt('芯片读数', 1516, 286, { size: 20, align: 'left', color: GRAY, alpha: ca });
  readout(1516, 336, 'θ =', deg + '°', ca, { col: CYAN, size: 44 });
  txt('（示意）', 1516, 372, { size: 18, align: 'left', color: '#8e99a8', alpha: ca, shadow: 0 });
  const pX = [], pY = [];
  for (let x = 49.0; x <= t + 1e-6; x += 1 / 60) { pX.push([x, angBx(x)]); pY.push([x, angBy(x)]); }
  chartRows({
    x: X, y: 520, w: CW, rowH: 170, xr: [48, 54.5], alpha: ca, xt: [48, 50, 52, 54], xLabel: '秒',
    rows: [{ title: 'B_{x}、B_{y}（示意）', yr: [-1.3, 1.3], yt: [-1, 0, 1], series: [{ pts: pX, color: GOLD, width: 2.4 }, { pts: pY, color: CYAN, width: 2.4 }] }],
  });
  // 图例：写在图题右端
  line(X + CW - 170, 513, X + CW - 144, 513, GOLD, 3, ca); txt('B_{x}', X + CW - 136, 520, { size: 18, align: 'left', color: GOLD, alpha: ca, shadow: 0 });
  line(X + CW - 76, 513, X + CW - 50, 513, CYAN, 3, ca); txt('B_{y}', X + CW - 42, 520, { size: 18, align: 'left', color: CYAN, alpha: ca, shadow: 0 });
  txt('角度输出：0–360°', X, 782, { size: 20, align: 'left', color: GRAY, alpha: ca });
}
