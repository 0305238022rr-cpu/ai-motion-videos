// 镜头 S6（39–43 秒）：三轴。X、Y、Z 三个方向各有一个质量块：40 秒推 X，41 秒推 Y，42 秒推 Z
import { THREE, V, W, H, ctx, setCam, proj, draw3D, background, vignette, txt, line, dot, scaleBar, GOLD, CYAN, RED, SANS, SERIF, MONO, clamp, lerp, sm, eio, win } from '../core.js';
import { buildAxes, AX } from '../models/axes.js';

const S = {};
export const T_AX = [40.0, 41.0, 42.0];
const pulse = (t, t0) => (t >= t0 && t <= t0 + 1 ? Math.sin(Math.PI * (t - t0)) : 0);
const sg = (v, d = 2) => (v < -0.5 * Math.pow(10, -d) ? '−' : v > 0.5 * Math.pow(10, -d) ? '+' : ' ') + Math.abs(v).toFixed(d);
const NAMES = ['X', 'Y', 'Z'], COLS = [GOLD, CYAN, RED];

export function build() { S.P = buildAxes(); S.cam = new THREE.PerspectiveCamera(30, W / H, 50, 12000); }

export function draw(t) {
  const a = T_AX.map(t0 => pulse(t, t0)), push = eio((t - 39.0) / 0.9), D = lerp(3150, 2500, push), el = 50 * Math.PI / 180, look = V(-13, 0, 30);
  setCam(S.cam, look.clone().add(V(0, Math.sin(el) * D, Math.cos(el) * D)), look, 30);
  S.P.set(a[0], a[1], a[2]);
  background('#1b1f27', '#06070a'); draw3D(S.P.S, S.cam, 0.28); vignette();
  const P3 = (x, y, z) => proj(V(x, y, z), S.cam);

  // 标题
  const ta = win(t, 39.3, 42.9, 0.3, 0.2);
  txt('三轴加速度计：一个芯片，三个方向', 96, 120, { size: 34, align: 'left', weight: 700, color: GOLD, alpha: ta });
  txt('每个方向一个质量块，结构示意', 96, 162, { size: 22, align: 'left', color: '#aab', alpha: ta });
  // 比例尺
  const right = new THREE.Vector3().setFromMatrixColumn(S.cam.matrixWorld, 0), p0 = P3(look.x, look.y, look.z);
  scaleBar(96, 232, P3(look.x + 500, look.y, look.z).x - p0.x, '500 µm', ta);

  // 每个结构下面的名字和读数
  NAMES.forEach((n, k) => {
    const act = a[k] > 0.02, la = win(t, 39.45 + 0.1 * k, 42.9, 0.25, 0.2), cx = [AX.X, AX.Y + 60, AX.Z - 20][k], p = P3(cx, 0, 0);
    txt(`${n} 轴`, p.x - 20, 936, { size: 36, weight: 800, align: 'right', color: act ? COLS[k] : '#e8ecf2', alpha: la });
    txt(`a_{${n.toLowerCase()}} ${sg(a[k])} g`, p.x + 6, 936, { size: 32, align: 'left', font: MONO, weight: 700, color: act ? COLS[k] : '#8f9aab', alpha: la });
  });
  // 加速度箭头旁的 a
  { const al = clamp(a[0] * 4), p = P3(AX.X, 1, -262); txt('a_{x}', p.x, p.y - 50, { size: 40, font: SERIF, weight: 700, color: GOLD, alpha: al }); }
  { const al = clamp(a[1] * 4), p = P3(AX.Y + 262, 1, 0); txt('a_{y}', p.x + 62, p.y + 14, { size: 40, font: SERIF, weight: 700, color: CYAN, alpha: al }); }
  { const al = clamp(a[2] * 4), p = P3(AX.Z + 190, 40, 0); txt('a_{z}', p.x + 40, p.y - 110, { size: 40, font: SERIF, weight: 700, color: RED, alpha: al }); }

  // 右上角：坐标轴方向
  const ox = 1750, oy = 176;
  [[1, 0, 0, GOLD, 'X'], [0, 1, 0, CYAN, 'Y'], [0, 0, 1, RED, 'Z']].forEach(([x, y, z, col, n]) => {
    const q = P3(look.x + x * 100, look.y + y * 100, look.z + z * 100), dx = q.x - p0.x, dy = q.y - p0.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
    line(ox, oy, ox + ux * 64, oy + uy * 64, col, 3.5, ta); dot(ox + ux * 64, oy + uy * 64, 5, col, ta);
    txt(n, ox + ux * 88, oy + uy * 88 + 10, { size: 26, weight: 800, color: col, alpha: ta });
  });
}
