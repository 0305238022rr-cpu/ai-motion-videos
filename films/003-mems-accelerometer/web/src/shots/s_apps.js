// 镜头 S7 的两个应用：43–47 秒 无人机（姿态稳定）、51–55 秒 汽车（安全气囊）。应用段不放字幕，只用左上角面板
import { THREE, V, W, H, ctx, setCam, proj, draw3D, background, vignette, txt, line, dot, callout, chart, appHeader, shake, GOLD, CYAN, RED, MONO, clamp, lerp, sm, eo, win } from '../core.js';
import { buildDrone } from '../models/drone.js';
import { buildCar, CAR } from '../models/car.js';

const S = {};
const sg = (v, d = 2) => (v < -0.5 * Math.pow(10, -d) ? '−' : v > 0.5 * Math.pow(10, -d) ? '+' : '') + Math.abs(v).toFixed(d);
// 分段平滑的关键帧曲线：K = [[时间, 数值], ...]
const kf = (t, K) => { if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (t <= K[i][0]) { const a = K[i - 1], b = K[i]; return lerp(a[1], b[1], sm(a[0], b[0], t)); } return K[K.length - 1][1]; };

export function build() {
  S.D = buildDrone(); S.Dcam = new THREE.PerspectiveCamera(30, W / H, 0.1, 300);
  S.C = buildCar(); S.Ccam = new THREE.PerspectiveCamera(24, W / H, 0.5, 300);
}

// ---------- 无人机：阵风把机体吹歪，飞控靠加速度计测出倾斜并纠正 ----------
const ROLL = [[44.0, 0], [44.3, 19], [44.95, -6], [45.4, 1.5], [45.8, 0]];   // 横滚角（°）
const DRIFT = [[44.0, 0], [44.65, 1.15], [45.0, 1.3], [45.8, 0.15], [46.3, 0]];         // 被吹出去的距离
export function drawDrone(t) {
  const roll = kf(t, ROLL), dx = kf(t, DRIFT), a = win(t, 43.05, 46.95, 0.3, 0.15);
  S.D.set({ roll: roll * Math.PI / 180, dx: 0.6 + dx, dy: 0.07 * Math.sin(t * 2.3), t, pwL: clamp(roll / 19), pwR: clamp(-roll / 8), glow: 0.45 + 0.45 * clamp(Math.abs(roll) / 10) });
  setCam(S.Dcam, V(3.0, 1.9, 13), V(3.0, -0.5, 0), 30);
  background('#1a1d24', '#07080b'); draw3D(S.D.S, S.Dcam, 0.18); vignette();
  appHeader(t, 43, 47, 1, '无人机 · 姿态稳定', '阵风一吹就歪，飞控立刻纠正');
  // 阵风：几道风痕从左吹到右
  const ga = win(t, 43.95, 44.95, 0.08, 0.35);
  if (ga > 0) {
    ctx.save(); ctx.lineCap = 'round'; ctx.lineWidth = 3;
    for (let k = 0; k < 10; k++) {
      const u = (t - 43.98 - k * 0.03) / 0.6; if (u < 0 || u > 1) continue;
      const y = 330 + (k * 97) % 330, x = lerp(60, 1180, u), L = 170 + (k * 61) % 150;
      const gr = ctx.createLinearGradient(x - L, 0, x, 0); gr.addColorStop(0, 'rgba(190,225,255,0)'); gr.addColorStop(1, 'rgba(190,225,255,' + (Math.sin(Math.PI * u) * 0.6).toFixed(3) + ')');
      ctx.strokeStyle = gr; ctx.beginPath(); ctx.moveTo(x - L, y); ctx.lineTo(x, y); ctx.stroke();
    }
    ctx.restore();
    txt('阵风', 96, 300, { size: 30, weight: 700, color: '#cfe6ff', align: 'left', alpha: ga });
  }
  // 图表：横滚角随时间
  const pts = []; for (let k = 0; k <= 240; k++) { const tt = 43 + (t - 43) * k / 240; pts.push([tt, kf(tt, ROLL)]); }
  chart({ x: 1250, y: 330, w: 590, h: 330, alpha: a, title: '横滚角（°，示意）', xl: '时间 s', yl: '°', xr: [43, 47], yr: [-10, 25], xt: [43, 44, 45, 46, 47], yt: [-10, 0, 10, 20], hline: { v: 0, color: '#8f9aab', label: '水平' }, series: [{ pts, color: GOLD }] });
  txt('横滚 ' + sg(roll, 1) + '°', 1816, 316, { size: 30, align: 'right', weight: 700, color: GOLD, alpha: a });
  txt('横向加速度 a_{x} ' + sg(Math.sin(roll * Math.PI / 180)) + ' g', 1816, 700, { size: 28, align: 'right', font: MONO, weight: 700, color: CYAN, alpha: a });
  // 标注
  S.D.group.updateMatrixWorld(true);
  const pc = proj(S.D.chip.getWorldPosition(new THREE.Vector3()), S.Dcam), ca = win(t, 45.5, 46.95, 0.2, 0.2);
  callout(pc, pc.x + 240, pc.y - 150, '加速度计', '测出倾斜，飞控立刻纠正', ca, CYAN, 34);
}

// ---------- 汽车：碰撞瞬间减速度猛增，超过阈值就弹出气囊 ----------
const dec = tau => (tau < 0 ? 0 : 38 * (tau / 0.05) * Math.exp(1 - tau / 0.05));   // 减速度（g，示意）
const XB = 6.0;   // 障碍物迎撞面
export function drawAirbag(t) {
  const C = S.C, tau = t - 52.0, X0 = XB - CAR.XF, crush = sm(0, 0.16, tau), bump = Math.sin(Math.PI * clamp(tau / 0.45));
  const x = tau < 0 ? X0 - 6 * (52 - t) : X0 + 0.575 * crush - 0.3 * sm(0.2, 0.95, tau);
  const F = 0.42 * sm(0, 0.24, tau) - 0.14 * sm(0.25, 0.5, tau) - 0.2 * sm(0.55, 1.0, tau);
  const ub = clamp((tau - 0.25) / 0.18), bag = tau < 0.25 ? 0 : eo(ub) + 0.12 * Math.sin(Math.PI * ub) * (1 - ub);
  C.set({ x, y: 0.1 * bump, pitch: -0.04 * bump, crush, spin: (tau < 0 ? x : X0 + 0.575 * crush) - X0 + 6, lean: 0.2 - F, arm: 0.45 * sm(0.03, 0.3, tau),
    nod: -(0.35 * sm(0, 0.22, tau) - 0.3 * sm(0.3, 0.7, tau) - 0.1 * sm(0.8, 1.3, tau)), bag, press: sm(0.3, 0.5, tau) - 0.6 * sm(0.6, 1.2, tau),
    sig: sm(0.03, 0.1, tau) * (1 - 0.7 * sm(1.2, 2.0, tau)), pu: clamp((tau - 0.03) / 0.22), glow: 0.35 + 0.65 * (tau >= 0 ? Math.exp(-tau * 1.5) : 0), tau, x0: X0 });
  if (tau >= 0 && tau < 0.7) { const amp = 16 * Math.exp(-tau * 7); shake(amp * Math.sin(tau * 83), amp * Math.cos(tau * 67)); }
  setCam(S.Ccam, V(3.6, 3.8, 25), V(5.3, 1.6, 0), 24);
  background('#1a1d24', '#07080b'); draw3D(C.S, S.Ccam, 0.2); vignette();
  appHeader(t, 51, 55, 3, '汽车 · 安全气囊', '碰撞瞬间减速度猛增，超过阈值就弹出气囊');
  // 图表：减速度随时间
  const a = win(t, 51.3, 54.95, 0.25, 0.12), pts = [];
  for (let k = 0; k <= 300; k++) { const tt = 51.5 + (Math.min(t, 53.5) - 51.5) * k / 300; if (tt > t) break; pts.push([tt, dec(tt - 52)]); }
  const cx = 1250, cy = 330, cw = 590, ch = 380;
  chart({ x: cx, y: cy, w: cw, h: ch, alpha: a, title: '减速度（g，示意）', xl: '时间 s', yl: 'g', xr: [51.5, 53.5], yr: [0, 45], xt: [51.5, 52, 52.5, 53, 53.5], yt: [0, 10, 20, 30, 40], hline: { v: 10, color: RED, label: '触发阈值' }, series: [{ pts, color: CYAN }] });
  const MX = v => cx + 70 + (v - 51.5) / 2 * (cw - 100), MY = v => cy + 84 + (ch - 134) - v / 45 * (ch - 134);
  // 越过阈值的那一刻
  const ra = a * sm(52.0, 52.08, t);
  if (ra > 0) { ctx.save(); ctx.globalAlpha = ra; ctx.strokeStyle = RED; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(MX(52.005), MY(10), 9, 0, 7); ctx.stroke(); ctx.restore(); }
  // 气囊弹出的时刻
  const ba = a * sm(52.25, 52.35, t);
  if (ba > 0) { ctx.save(); ctx.globalAlpha = ba * 0.9; ctx.strokeStyle = GOLD; ctx.lineWidth = 1.5; ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.moveTo(MX(52.25), MY(45)); ctx.lineTo(MX(52.25), MY(0)); ctx.stroke(); ctx.restore(); txt('气囊弹出', MX(52.25) + 10, MY(45) + 4, { size: 22, align: 'left', weight: 700, color: GOLD, alpha: ba, shadow: 0 }); }
  txt('画面为慢放 · 数值为示意', cx + cw - 22, cy + ch + 34, { size: 22, align: 'right', color: '#8f9aab', alpha: a });
  // 标注
  C.group.updateMatrixWorld(true);
  const pc = proj(C.chip.getWorldPosition(new THREE.Vector3()), S.Ccam), pb = proj(C.bag.getWorldPosition(new THREE.Vector3()), S.Ccam);
  callout(pc, pc.x - 30, 890, '加速度计', '检测到碰撞', win(t, 53.0, 54.95, 0.2, 0.2), CYAN, 34);
  callout(pb, pb.x + 90, pb.y - 210, '气囊', '几十毫秒内弹出', win(t, 53.5, 54.95, 0.2, 0.2), GOLD, 34);
}
