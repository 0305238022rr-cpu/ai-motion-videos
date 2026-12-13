// 陀螺：镜面铬机身 + 金色螺旋纹 + 横柄。尖端立在 y = 0，机身最大半径 1，高约 2.6
import { THREE, metalMat, canvasTex } from '../core.js';
import { chrome, gold } from '../look.js';
import { topProfile } from '../topfall.js';

// 螺旋纹贴图：u 绕机身一圈，v 从尖端到穹顶。N 条金纹沿机身盘旋而上
function spiralTex(N, K, frac) {
  const W = 2048, H = 1024, a = 0.5 - frac / 2, b = 0.5 + frac / 2, aa = N / W * 1.5;
  const mask = (x, y) => { const ph = ((x / W * N + (1 - y / (H - 1)) * K) % 1 + 1) % 1, s = Math.min(Math.abs(ph - a), Math.abs(ph - b)), e = ph > a && ph < b ? s : -s, m = Math.min(1, Math.max(0, 0.5 + e / aa)); return m * m * (3 - 2 * m); };
  const col = canvasTex(W, H, g => { const id = g.createImageData(W, H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const m = mask(x, y), i = (y * W + x) * 4; id.data[i] = 232 + 4 * m; id.data[i + 1] = 237 - 61 * m; id.data[i + 2] = 245 - 181 * m; id.data[i + 3] = 255; } g.putImageData(id, 0, 0); });
  const rgh = canvasTex(W, H, g => { const id = g.createImageData(W, H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = (0.05 + 0.17 * mask(x, y)) * 255, i = (y * W + x) * 4; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; } g.putImageData(id, 0, 0); }, false);
  col.wrapS = rgh.wrapS = THREE.RepeatWrapping;
  return { col, rgh };
}

export function buildTop() {
  const tiltG = new THREE.Group(), spinG = new THREE.Group(); tiltG.add(spinG);
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; spinG.add(m); return m; };
  // 机身轮廓和 topfall.js 的仿真共用同一份：下半部是尖头（半径随高度按幂增长），最宽处一圈小圆角，上半部是椭圆穹顶
  const pts = topProfile().map(([r, y]) => new THREE.Vector2(r, y));
  const tex = spiralTex(3, 1.2, 0.24);
  add(new THREE.LatheGeometry(pts, 160), metalMat(0xffffff, { rough: 1, map: tex.col, roughnessMap: tex.rgh }));
  // 柄、金环、横柄
  const mChrome = chrome(), mGold = gold();
  add(new THREE.CylinderGeometry(0.13, 0.13, 0.98, 64), mChrome, 0, 2.05, 0);
  const ring = (r, t, y) => { const g = new THREE.TorusGeometry(r, t, 24, 96); g.rotateX(Math.PI / 2); add(g, mGold, 0, y, 0); };
  ring(0.155, 0.04, 1.6); ring(0.15, 0.035, 2.02);
  const rod = new THREE.CylinderGeometry(0.042, 0.042, 1.5, 32); rod.rotateZ(Math.PI / 2); add(rod, mGold, 0, 2.3, 0);
  for (const sx of [-1, 1]) add(new THREE.SphereGeometry(0.085, 32, 24), mGold, sx * 0.75, 2.3, 0);
  add(new THREE.CylinderGeometry(0.175, 0.175, 0.17, 48), mGold, 0, 2.3, 0);
  add(new THREE.SphereGeometry(0.15, 48, 32), mGold, 0, 2.55, 0);
  // spin：自转角；tilt：轴的倾斜（弧度）；dir：倾斜方向。倾斜绕尖端转，尖端始终立在原点
  function set(spin, tilt = 0, dir = 0) { spinG.rotation.y = spin; tiltG.quaternion.setFromAxisAngle(new THREE.Vector3(Math.cos(dir), 0, Math.sin(dir)), tilt); }
  // 按刚体仿真给的姿态摆放：q 是姿态四元数 [x, y, z, w]（已含自转），tip 是尖端位置（外层 group 缩放后的场景单位）
  function pose(q, tip) { tiltG.quaternion.set(q[0], q[1], q[2], q[3]); tiltG.position.set(tip[0], tip[1], tip[2]); }
  return { group: tiltG, set, pose };
}
