// 镜头 S6 应用 2（47–51 秒）：无人机 · 姿态稳定
// 47.5 开始转向 → 48.5 阵风把偏航角速度推高 → 飞控按陀螺仪测到的角速度修正 → 50.0 稳在目标航向
// 地板上：金虚线 = 目标航向，青线 = 机头现在的朝向；曲线：陀螺仪测到的偏航角速度（金）对比指令（虚线）
import { THREE, V, W, H, ctx, proj, draw3D, vignette, sm, clamp, win, rng, txt, line, MONO, GOLD, CYAN } from '../core.js';
import { newLook, aim, filmGrain, backdrop } from '../look.js';
import { title, callout, thinChart } from '../ui.js';
import { buildDrone } from '../models/drone.js';
import { place } from './s_fork.js';

const S = {}, DEG = Math.PI / 180, T0 = 47, T1 = 51, FY = -1.9, TURN = 47.5, GUST = 48.5;   // FY：地板高度（机身离地 1.9，比模型自带的 2.3 矮一点，地板上的线和机身靠得更近）
// 机位在左前方：主光（look.js 里固定在左后上方）从画面左侧打过来，机身和顶壳才亮得起来
const CAM = { az: -0.7, el: 0.55, dist: 13.5, look: V(0, 0, 0), sx: -330, sy: -110 };

// 指令的偏航角速度（°/s）：47.5 起转向 30 °/s，快到目标航向时收回 0
const cmd = t => 30 * (sm(TURN, TURN + 0.12, t) - sm(48.6, 48.8, t));
// 陀螺仪测到的偏航角速度（°/s，不含噪声）：跟着指令走、慢半拍；48.5 阵风把它推到 62，飞控修正时刹过头到 -9，50.0 前回到 0
const meas0 = t => 30 * sm(TURN + 0.05, TURN + 0.4, t) + 32 * sm(GUST, 48.78, t) - 71 * sm(48.82, 49.42, t) + 9 * sm(49.42, 49.95, t);
// 悬停时有一点点小抖动，稳在目标航向后基本不动
const meas = t => meas0(t) + (0.5 * Math.sin(t * 23) + 0.3 * Math.sin(t * 37 + 1)) * (1 - 0.75 * sm(49.8, 50.3, t));

// 偏航角 = 角速度对时间的积分（查表）。整段一共转过 YAW_TOTAL，最后正好停在目标航向 PSI_T
const DT = 1 / 240, YAW = [0];
for (let i = 1; i <= Math.round((T1 - T0) / DT); i++) YAW.push(YAW[i - 1] + 0.5 * (meas0(T0 + (i - 1) * DT) + meas0(T0 + i * DT)) * DT);
const YAW_TOTAL = YAW[YAW.length - 1], PSI_T = -60 * DEG;
const yawAt = t => { const x = clamp((t - T0) / DT, 0, YAW.length - 1), i = Math.min(YAW.length - 2, Math.floor(x)); return PSI_T - YAW_TOTAL * DEG + (YAW[i] + (YAW[i + 1] - YAW[i]) * (x - i)) * DEG; };

// 地板上的线：从无人机正下方沿航向伸出去。dashed：金虚线；否则青线带箭头
function floorLine(col, z0, z1, dashed) {
  const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0, toneMapped: false, depthWrite: false, side: THREE.DoubleSide });
  const seg = (a, b, w) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.008, b - a), m); mesh.position.z = (a + b) / 2; g.add(mesh); };
  if (dashed) for (let z = z0; z < z1 - 0.05; z += 0.34) seg(z, Math.min(z1, z + 0.2), 0.07);
  else {
    seg(z0, z1, 0.055);
    const tri = new THREE.BufferGeometry().setFromPoints([V(-0.17, 0, z1 - 0.02), V(0.17, 0, z1 - 0.02), V(0, 0, z1 + 0.34)]);
    g.add(new THREE.Mesh(tri, m));
  }
  return { g, m };
}

export function build() {
  S.D = buildDrone();
  S.L = newLook({ ei: 1.6, key: 3.0, floor: { unit: 4, y: FY, f0: 0.1, k: 1.0, blur: 4.0, cap: 0.55 } });
  S.L.scene.add(S.D.group);
  S.tgt = floorLine(GOLD, 1.25, 3.05, true); S.tgt.g.position.set(0, FY + 0.02, 0); S.tgt.g.rotation.y = PSI_T;
  S.hdg = floorLine(CYAN, 1.25, 2.45, false); S.hdg.g.position.set(0, FY + 0.012, 0);
  S.L.scene.add(S.tgt.g, S.hdg.g);
  S.cam = new THREE.PerspectiveCamera(30, W / H, 0.5, 300);
  S.right = V(Math.cos(CAM.az), 0, -Math.sin(CAM.az));   // 画面向右对应的世界方向：阵风从画面左边吹来
  const r = rng(4711); S.wind = [];   // 风痕：[y, 每秒扫过的屏宽倍数, 相位, 长度]
  for (let i = 0; i < 9; i++) S.wind.push([i < 6 ? 235 + r() * 290 : 905 + r() * 100, 1.5 + r() * 0.9, r(), 260 + r() * 300]);
}

export function draw(t) {
  // ---------- 模型：偏航 + 阵风造成的轻微横滚和侧移 ----------
  const psi = yawAt(t), u = t - GUST, gg = t < GUST ? 0 : Math.exp(-u * 2.4);
  const roll = 0.11 * gg * Math.sin(2 * Math.PI * 1.7 * u), push = 0.26 * sm(GUST, GUST + 0.35, t) * (1 - sm(49.1, 50.0, t));
  const glow = 0.3 + 0.7 * win(t, GUST - 0.05, 49.9, 0.2, 0.5);   // 阵风一来，芯片亮起：陀螺仪在测
  S.D.set({ roll, dx: 0, dy: 0.05 * gg * Math.sin(2 * Math.PI * 2.3 * u), t, pwL: 0.62, pwR: 0.62, glow });
  S.D.group.rotation.y = psi;
  S.D.group.position.x = push * S.right.x; S.D.group.position.z = push * S.right.z;
  S.hdg.g.position.x = push * S.right.x; S.hdg.g.position.z = push * S.right.z; S.hdg.g.rotation.y = psi;
  const la = sm(47.3, 47.7, t); S.tgt.m.opacity = 0.9 * la; S.hdg.m.opacity = 0.95 * la;

  const { tgt } = place(S.cam, CAM);
  aim(S.L, CAM.dist, tgt);
  backdrop();
  S.L.floor.update(S.cam);
  draw3D(S.L.scene, S.cam, 0.5);
  vignette(); filmGrain(t, 0.035);

  // ---------- 阵风：几道从左往右扫过的风痕 ----------
  const wa = win(t, GUST - 0.08, GUST + 0.8, 0.1, 0.35);
  if (wa > 0.003) {
    ctx.save();
    for (const [y, sp, ph, len] of S.wind) {
      const x = -len + (((t - GUST + 0.08) * sp + ph) % 1) * (W + 2 * len);
      const g = ctx.createLinearGradient(x, 0, x + len, 0);
      g.addColorStop(0, 'rgba(205,228,255,0)'); g.addColorStop(0.75, 'rgba(205,228,255,' + (0.42 * wa).toFixed(3) + ')'); g.addColorStop(1, 'rgba(205,228,255,0)');
      ctx.fillStyle = g; ctx.fillRect(x, y, len, 2.5);
    }
    ctx.restore();
  }

  // ---------- 左上角标题 + 地板上的“目标航向” ----------
  const ta = sm(47.3, 47.7, t);
  title('应用 2/3　无人机 · 姿态稳定', '转得快慢，陀螺仪说了算', ta, { scrim: 0.45 });
  if (la > 0.003) {
    const e = proj(V(Math.sin(PSI_T) * 3.1, FY, Math.cos(PSI_T) * 3.1), S.cam);
    txt('目标航向', e.x - 14, e.y + 8, { size: 22, weight: 700, align: 'right', color: GOLD, alpha: la });
  }

  // ---------- 右侧细线图：偏航角速度 ----------
  const cx = 1260, cy = 560, cw = 610, ch = 320, pg = [], pc = [];
  for (let x = T0; x <= t + 1e-6; x += 1 / 60) { pg.push([x, meas(x)]); pc.push([x, cmd(x)]); }
  thinChart({
    x: cx, y: cy, w: cw, h: ch, alpha: ta, title: '偏航角速度（°/s，示意）', xr: [T0, T1], yr: [-20, 70], yt: [0, 20, 40, 60],
    series: [{ pts: pc, color: '#c9d2de', width: 1.8, dash: [8, 6], head: false }, { pts: pg, color: GOLD, width: 2.6 }],
  });
  // 图例
  line(cx + 318, cy - 8, cx + 348, cy - 8, GOLD, 3.5, ta);
  txt('陀螺仪测得', cx + 358, cy, { size: 22, align: 'left', weight: 700, color: GOLD, alpha: ta });
  ctx.save(); ctx.globalAlpha = ta; ctx.strokeStyle = '#c9d2de'; ctx.lineWidth = 2; ctx.setLineDash([7, 5]); ctx.beginPath(); ctx.moveTo(cx + 490, cy - 8); ctx.lineTo(cx + 522, cy - 8); ctx.stroke(); ctx.restore();
  txt('目标', cx + 532, cy, { size: 22, align: 'left', weight: 700, color: '#c9d2de', alpha: ta });
  // 横轴：秒
  const px0 = cx + 46, pw = cw - 46;
  for (let k = 0; k <= 4; k++) {
    const v = T0 + k, xx = px0 + (k / 4) * pw;
    txt(k === 0 ? '47 s' : k === 4 ? '51 s' : String(v), xx, cy + ch + 24, { size: 17, font: MONO, color: '#8e99a8', align: k === 0 ? 'left' : k === 4 ? 'right' : 'center', shadow: 0, alpha: ta });
  }
  // 48.5 秒：阵风
  const ga = sm(GUST, GUST + 0.2, t);
  if (ga > 0.003) {
    const gx = px0 + (48.78 - T0) / 4 * pw, gy = cy + ch - (62 + 20) / 90 * (ch - 20);
    txt('阵风', gx + 14, gy + 4, { size: 20, weight: 700, align: 'left', color: '#e6ebf3', alpha: ga, shadow: 0 });
  }

  // ---------- 49.5 秒：陀螺仪标注 ----------
  const ca = sm(49.5, 49.9, t);
  if (ca > 0.003) {
    S.D.group.updateMatrixWorld(true);
    const p = proj(S.D.chip.getWorldPosition(V(0, 0, 0)), S.cam);
    callout(p, 800, 250, '陀螺仪 · 测出转得多快，飞控立刻修正', null, ca, { col: '#f0cf8a', size: 32 });
  }
}
