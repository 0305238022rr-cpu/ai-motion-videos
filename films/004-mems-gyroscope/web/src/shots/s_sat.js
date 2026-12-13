// 镜头 S6 应用 3（51–55 秒）：卫星 · 姿态控制
// 太空黑底 + 地球弧线，太阳是唯一光源（硬边明暗交界）；卫星缓慢滚动，
// 52 秒反作用轮反向加速，角速度降到 0，卫星稳住不转。
import { THREE, V, W, H, ctx, setCam, proj, draw3D, vignette, sm, clamp, rng, txt, line, MONO, GOLD, CYAN } from '../core.js';
import { newLook, filmGrain } from '../look.js';
import { title, callout, thinChart } from '../ui.js';
import { buildSatellite } from '../models/satellite.js';

const S = {}, DEG = Math.PI / 180;
const T0 = 51.0, T1 = 52.0, T2 = 53.6, W0 = 12;   // 开始 / 反作用轮起转 / 卫星稳住 / 初始角速度

// 角速度（°/s）：52 秒前 12，52–53.6 秒平滑降到 0
const omega = t => W0 * (1 - sm(T1, T2, t));
// 滚动角 = 角速度对时间的积分（度）。第二段积分为 ∫(1-sm)dt = u - u³/D² + u⁴/(2D³)
function rollDeg(t) {
  const D = T2 - T1, u = clamp(t - T1, 0, D);
  return W0 * (clamp(t - T0, 0, T1 - T0) + u - u * u * u / (D * D) + u * u * u * u / (2 * D * D * D));
}
// 反作用轮：52 秒起反向加速；wheelU 是 0→1 的加速过程，角度是它的积分
const TW = 53.4, WD = TW - T1;
const wheelU = t => sm(T1, TW, t);
function wheelAngle(t) {
  const u = clamp(t - T1, 0, WD);
  return -5.0 * (u * u * u / (WD * WD) - u * u * u * u / (2 * WD * WD * WD));
}

// 机位：方位角 / 仰角 / 距离；sx / sy：卫星在画面上偏离中心的像素（向右、向下为正）
// 机身居中在画面 (820, 470) 附近，两侧大翅膀刚好不出画，也压不到左上角标题和右侧图表
const CAM = { az: 20 * DEG, el: 20 * DEG, dist: 15.0, fov: 30, sx: -140, sy: -70 };
const SUN = V(0.55, 0.48, 0.68).normalize();          // 太阳方向（由卫星指向太阳）

// 太阳：方向和强度都由我们定，不走 look.js 的摄影棚布光
function aimSun(L, target, dist) {
  const k = L.key;
  k.position.copy(target).addScaledVector(SUN, dist);
  k.target.position.copy(target); k.target.updateMatrixWorld();
  k.shadow.camera.near = dist * 0.3; k.shadow.camera.far = dist * 2.4;
  k.shadow.camera.updateProjectionMatrix();
}

function place(cam) {
  const st = CAM;
  const dir = V(Math.sin(st.az) * Math.cos(st.el), Math.sin(st.el), Math.cos(st.az) * Math.cos(st.el));
  const right = V(Math.cos(st.az), 0, -Math.sin(st.az));
  const up = right.clone().cross(dir.clone().negate());
  const ppm = H / (2 * st.dist * Math.tan(15 * DEG));
  const tgt = V(0, 0, 0).addScaledVector(right, -st.sx / ppm).addScaledVector(up, st.sy / ppm);
  setCam(cam, tgt.clone().addScaledVector(dir, st.dist), tgt, st.fov);
}

// ================= 太空背景：黑底 + 星点 + 下方地球弧线 =================
const EX = 780, ER = 1700, EY = 930;    // 地球弧：圆心 x / 半径 / 弧顶 y

function spaceBg() {
  ctx.fillStyle = '#000308'; ctx.fillRect(0, 0, W, H);
  for (const [x, y, s] of S.stars) {
    ctx.globalAlpha = 0.16 + s * 0.5; ctx.fillStyle = s > 0.8 ? '#dfe9ff' : '#9fb4d8';
    ctx.beginPath(); ctx.arc(x, y, 0.7 + s * 1.5, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  earth();
}

// 地球：下方一段弧线，夜面很深，边缘一圈蓝色大气辉光
function earth() {
  const cy = EY + ER;
  ctx.save();
  ctx.beginPath(); ctx.arc(EX, cy, ER, 0, 7); ctx.clip();
  const g = ctx.createLinearGradient(0, EY - 20, 0, H);
  g.addColorStop(0, '#0d1d38'); g.addColorStop(0.45, '#050b18'); g.addColorStop(1, '#01030a');
  ctx.fillStyle = g; ctx.fillRect(0, EY - 30, W, H - EY + 30);
  ctx.restore();
  // 大气辉光（弧线外侧一层薄雾）
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(EX, cy, ER, 0, Math.PI * 2); ctx.clip('evenodd');
  const r = ctx.createRadialGradient(EX, EY, 40, EX, EY, 900);
  r.addColorStop(0, 'rgba(46,116,224,0.30)'); r.addColorStop(0.35, 'rgba(26,70,160,0.10)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = r; ctx.fillRect(0, 0, W, H);
  ctx.restore();
  // 亮边
  ctx.save();
  ctx.shadowColor = 'rgba(80,170,255,0.95)'; ctx.shadowBlur = 46;
  ctx.strokeStyle = 'rgba(170,225,255,0.92)'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(EX, cy, ER, 0, 7); ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.shadowColor = 'rgba(60,140,255,0.7)'; ctx.shadowBlur = 80;
  ctx.strokeStyle = 'rgba(70,150,250,0.30)'; ctx.lineWidth = 16;
  ctx.beginPath(); ctx.arc(EX, cy, ER, 0, 7); ctx.stroke();
  ctx.restore();
}

// ================= 曲线图（细线图） =================
const CH = { x: 1400, y: 500, w: 460, h: 250 };
function chart(t, a) {
  const px = CH.x + 46, pw = CH.w - 46, py = CH.y + 20, ph = CH.h - 20;
  const g = [], c = [];
  for (let tt = T0; tt <= t + 1e-6; tt += 0.05) { g.push([tt, omega(tt)]); c.push([tt, 14 * wheelU(tt)]); }
  if (g.length < 2) { g.push([T0, omega(T0)], [T0 + 0.05, omega(T0 + 0.05)]); c.push([T0, 0], [T0 + 0.05, 0]); }
  thinChart({
    x: CH.x, y: CH.y, w: CH.w, h: CH.h, alpha: a, title: '角速度（°/s，示意）',
    xr: [51, 55], yr: [0, 16], yt: [0, 4, 8, 12, 16],
    series: [{ pts: g, color: GOLD, width: 2.6 }, { pts: c, color: CYAN, width: 2.2 }],
  });
  // 横轴刻度（细线图自带刻度只有纵轴）
  for (const v of [51, 52, 53, 54, 55]) {
    const xx = px + (v - 51) / 4 * pw;
    txt(String(v), xx, py + ph + 24, { size: 16, font: MONO, align: 'center', color: '#8e99a8', alpha: a, shadow: 0 });
  }
  txt('秒', px + pw + 10, py + ph + 24, { size: 16, font: MONO, align: 'left', color: '#8e99a8', alpha: a, shadow: 0 });
  // 图例：金线 = 卫星角速度，青线 = 反作用轮转速（不标数值）
  const ly = py + ph + 66;
  line(CH.x, ly - 8, CH.x + 26, ly - 8, GOLD, 3, a);
  txt('卫星角速度', CH.x + 36, ly, { size: 19, align: 'left', weight: 700, color: GOLD, alpha: a, shadow: 0 });
  line(CH.x + 158, ly - 8, CH.x + 184, ly - 8, CYAN, 3, a);
  txt('反作用轮转速（示意）', CH.x + 194, ly, { size: 19, align: 'left', weight: 700, color: CYAN, alpha: a, shadow: 0 });
}

export function build() {
  S.sat = buildSatellite();
  S.L = newLook({ floor: false, ei: 0.14, key: 4.4, angle: 0.55, penumbra: 0.1 });
  S.L.key.shadow.radius = 1.2;                       // 硬边阴影（太阳）
  S.L.scene.add(S.sat.group);
  S.cam = new THREE.PerspectiveCamera(30, W / H, 1, 400);
  const r = rng(70707); S.stars = [];
  for (let i = 0; i < 150; i++) { const s = r(); if (s > 0.94) continue; S.stars.push([r() * W, r() * H * 0.84, s]); }
}

export function draw(t) {
  // 模型状态：滚动角、反作用轮自转、芯片标记亮度
  const glow = sm(53.0, 53.35, t);
  S.sat.set(rollDeg(t) * DEG, wheelAngle(t), glow);
  place(S.cam);
  aimSun(S.L, V(0, 0, 0), 18);
  spaceBg();
  draw3D(S.L.scene, S.cam, 0.5);
  vignette(); filmGrain(t, 0.035);

  // 左上角标题：约 51.3 秒淡入，保持到 55 秒
  const ta = sm(51.3, 51.65, t);
  title('应用 3/3　卫星 · 姿态控制', '慢慢转动的卫星，靠陀螺仪稳住', ta, { scrim: ta * 0.5 });

  chart(t, ta);

  // 53.0 秒：陀螺仪；53.5 秒：反作用轮。两条标注上下错开，引线不交叉
  const ca = sm(53.0, 53.3, t);
  if (ca > 0.003) callout(proj(S.sat.point(S.sat.chip), S.cam), 170, 240, '陀螺仪 · 测出角速度', null, ca, { size: 32 });
  const cb = sm(53.5, 53.8, t);
  if (cb > 0.003) callout(proj(S.sat.point(S.sat.wheel), S.cam), 170, 790, '反作用轮 · 反向加速，把姿态稳住', null, cb, { size: 32 });
}
