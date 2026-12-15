// 角度传感器（示意）：黑色电路板上的 3D 霍尔芯片；正上方是装在转轴上的圆片磁铁（径向充磁：N、S 各占一半）。
// 芯片在磁铁正下方，读到的是磁铁平面内、从 N 极一侧指向 S 极一侧的磁场；磁铁一转，磁场方向跟着转。结构示意：尺寸按看得清调整过。
// 封装不透明：磁感线排在封装之后画，靠深度测试决定线在芯片前面还是后面；磁场方向箭头贴在芯片顶面上。
import { THREE, V, chamferBox, ALL, canvasTex, glowMat, rng, SANS, MONO } from '../core.js';
import { tin, steel, ferrite, packageBlack, gold, fieldLineMat, ribbonGeo, glowPoints, DEG } from '../look.js';
import { buildChip, CHIP } from './chip.js';

export const AS = { R: 1.5, T: 0.6, YM: 2.9, BX: 9, BZ: 7, BT: 0.14 };
const NP = 24;   // 穿入点光斑的个数上限
const box = (group, x0, x1, y0, y1, z0, z1, mat, c = 0.004) => { const m = new THREE.Mesh(chamferBox(x0, x1, y0, y1, z0, z1, c, ALL), mat); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); group.add(m); return m; };

// 圆片磁铁的磁感线：两个磁荷放在圆片内部（离圆心各 0.62R）。每条线从过圆心、垂直于 N–S 轴的平面上一点出发，
// 沿磁场方向积分（RK4）到 S 极一侧、钻进圆片本体为止；N 极一侧是它的镜像（两磁荷对称）。
// 磁铁本地坐标：N 极在 +x，圆片躺在 x–z 平面，y 是转轴（芯片在 −y 一侧）。seeds：[到圆心的距离, 绕 N–S 轴的方位角]；
// 方位角 180° 是正下方（芯片那一侧），0° 是正上方，±90° 在圆片平面内
function traceDisc(o) {
  const { R, T, a, seeds, maxR = 4.2, h = 0.03, steps = 700 } = o;
  const N = V(a, 0, 0), S = V(-a, 0, 0);
  const inside = p => Math.hypot(p.x, p.z) < R && Math.abs(p.y) < T / 2;
  const Bv = p => { const u = p.clone().sub(N), v = p.clone().sub(S), ru = u.length(), rv = v.length(); return u.multiplyScalar(1 / (ru * ru * ru)).sub(v.multiplyScalar(1 / (rv * rv * rv))); };
  return seeds.map(([r0, ph]) => {
    const p = V(0, r0 * Math.cos(ph), r0 * Math.sin(ph)), half = [p.clone()];
    for (let i = 0; i < steps; i++) {
      const k1 = Bv(p).normalize(), k2 = Bv(p.clone().addScaledVector(k1, h / 2)).normalize(), k3 = Bv(p.clone().addScaledVector(k2, h / 2)).normalize(), k4 = Bv(p.clone().addScaledVector(k3, h)).normalize();
      p.addScaledVector(k1.add(k2.multiplyScalar(2)).add(k3.multiplyScalar(2)).add(k4).normalize(), h); half.push(p.clone());
      if (inside(p) || p.length() > maxR) break;
    }
    return [...half.slice(1).reverse().map(q => V(-q.x, q.y, q.z)), ...half];   // 从 N 极一侧到 S 极一侧
  });
}

export function buildAngleSense() {
  const { R, T, YM, BX, BZ, BT } = AS, group = new THREE.Group();
  // ---- 黑色电路板 ----
  const board = box(group, -BX / 2, BX / 2, -BT, 0, -BZ / 2, BZ / 2, new THREE.MeshStandardMaterial({ color: 0x101114, roughness: 0.5, metalness: 0.15 }), 0.04); board.castShadow = board.receiveShadow = true;
  // 丝印的角度盘：0° 在 +x，90° 在 −z（远侧），每 10° 一格
  const dial = canvasTex(1024, 1024, (g, w) => {
    g.clearRect(0, 0, w, w); g.translate(w / 2, w / 2); g.strokeStyle = g.fillStyle = 'rgba(214,220,230,0.9)';
    g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 465, 0, 7); g.stroke();
    for (let d = 0; d < 360; d += 10) { const a = -d * DEG, L = d % 90 === 0 ? 44 : d % 30 === 0 ? 28 : 14; g.lineWidth = d % 30 === 0 ? 3 : 2; g.beginPath(); g.moveTo(Math.cos(a) * 465, Math.sin(a) * 465); g.lineTo(Math.cos(a) * (465 - L), Math.sin(a) * (465 - L)); g.stroke(); }
    g.font = '700 46px ' + MONO; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const [d, s] of [[0, '0°'], [90, '90°'], [180, '180°'], [270, '270°']]) { const a = -d * DEG; g.fillText(s, Math.cos(a) * 362, Math.sin(a) * 362); }
  });
  const dm = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 6.6), new THREE.MeshBasicMaterial({ map: dial, transparent: true, depthWrite: false, opacity: 0.7 })); dm.rotation.x = -Math.PI / 2; dm.position.y = 0.006; dm.renderOrder = 1; group.add(dm);
  // ---- 3D 霍尔芯片 + 焊盘、走线、过孔 ----
  const chip = buildChip({ mark: ['3D HALL', '3A 2415'] }); group.add(chip.group);
  const gm = gold({ emissive: 0xffb43a, emissiveIntensity: 0.08 });
  const seg = (x0, z0, x1, z1, w = 0.06) => { const L = Math.hypot(x1 - x0, z1 - z0), m = new THREE.Mesh(new THREE.BoxGeometry(L + w, 0.01, w), gm); m.position.set((x0 + x1) / 2, 0.005, (z0 + z1) / 2); m.rotation.y = -Math.atan2(z1 - z0, x1 - x0); group.add(m); };
  const via = (x, z) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.014, 20), gm); m.position.set(x, 0.007, z); group.add(m); };
  for (const [x, z] of [[-0.95, -1.09], [0.95, -1.09], [0, 1.09]]) box(group, x - 0.27, x + 0.27, 0, 0.014, z - 0.23, z + 0.23, gm, 0.003);
  for (const s of [-1, 1]) { seg(s * 0.95, -1.09, s * 0.95, -2.2); seg(s * 0.95, -2.2, s * 1.65, -2.9); via(s * 1.65, -2.9); }
  seg(0, 1.09, 0, 1.95); seg(0, 1.95, 0.7, 2.65); via(0.7, 2.65);
  // 板上的被动元件：两只陶瓷电容、一只电阻，各带焊盘和一小段走线
  const cer = new THREE.MeshStandardMaterial({ color: 0x8f7350, roughness: 0.62, metalness: 0.05 }), tm = tin({ color: 0xb4bac2, rough: 0.44 });
  const part = (x, z, h, mat) => { const g = new THREE.Group(); box(g, -0.24, 0.24, 0, h, -0.17, 0.17, mat, 0.02); box(g, -0.42, -0.24, 0, h + 0.02, -0.18, 0.18, tm, 0.02); box(g, 0.24, 0.42, 0, h + 0.02, -0.18, 0.18, tm, 0.02); g.position.set(x, 0, z); g.rotation.y = Math.PI / 2; group.add(g); };
  part(3.75, -2.2, 0.34, cer); part(3.75, -1.2, 0.34, cer); part(-3.7, 2.3, 0.2, packageBlack());
  seg(3.75, -2.62, 3.75, -3.1); via(3.75, -3.1); seg(3.75, -1.62, 3.75, -1.78); seg(3.75, -0.78, 3.75, -0.5); via(3.75, -0.5);
  seg(-3.7, 1.88, -3.7, 1.6); via(-3.7, 1.6); seg(-3.7, 2.72, -3.7, 3.05); via(-3.7, 3.05);

  // ---- 转轴 + 圆片磁铁（一起转）----
  const mag = new THREE.Group(); mag.position.y = YM; group.add(mag);
  const rm = ferrite({ color: 0x34363b, roughness: 0.6 });
  for (const [col, th0, ch, lc, x] of [[0xff4a3a, 0, 'N', '#ffd2ca', 0.62], [0x35cfff, Math.PI, 'S', '#caf3ff', -0.62]]) {
    const half = new THREE.Mesh(new THREE.CylinderGeometry(R, R, T, 64, 1, false, th0, Math.PI), rm); half.castShadow = true; mag.add(half);
    const side = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.006, R + 0.006, 0.1, 64, 1, true, th0 + 0.08, Math.PI - 0.16), glowMat(col, 0.95)); side.position.y = T / 2 - 0.09; mag.add(side);
    const top = new THREE.Mesh(new THREE.RingGeometry(R * 0.82, R * 0.96, 64, 1, th0 - Math.PI / 2 + 0.08, Math.PI - 0.16), glowMat(col, 0.75)); top.rotation.x = -Math.PI / 2; top.position.y = T / 2 + 0.004; mag.add(top);
    const tex = canvasTex(128, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = lc; g.font = '800 100px ' + SANS; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, w / 2, h / 2 + 6); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.56), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })); m.rotation.x = -Math.PI / 2; m.position.set(x, T / 2 + 0.008, 0); m.renderOrder = 2; mag.add(m);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 40), steel()); hub.position.y = T / 2 + 0.2; hub.castShadow = true; mag.add(hub);
  const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.12, 16), packageBlack()); screw.rotation.z = Math.PI / 2; screw.position.set(0.55, T / 2 + 0.2, 0); mag.add(screw);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 11, 32), tin()); shaft.position.y = T / 2 + 0.4 + 5.5; shaft.castShadow = true; mag.add(shaft);
  box(mag, 0.2, 0.33, T / 2 + 0.9, T / 2 + 2.3, -0.07, 0.07, steel({ color: 0x4a505a, rough: 0.6 }), 0.02);   // 轴上的平键：转轴在转，看得见
  // 磁感线：下面 7 条（3 条从正下方穿过芯片，2 条贴着芯片前后两侧穿进去，2 条从芯片旁边掠过）、上面 3 条、圆片平面内绕边缘的 2 条
  const seeds = [[2.5, 180], [2.2, 180], [1.9, 180], [2.3, 165], [2.3, 195], [2.5, 150], [2.5, 210], [1.9, 0], [1.9, 40], [1.9, -40], [1.85, 90], [1.85, -90]].map(([r, p]) => [r, p * DEG]);
  const mats = [], lines = traceDisc({ R, T, a: 0.62 * R, seeds });
  // 芯片盒子（世界坐标，不随磁铁转）：磁感线靠近它的表面时亮一个点
  const BMIN = [-CHIP.L / 2, CHIP.Y0, -CHIP.W / 2], BMAX = [CHIP.L / 2, CHIP.Y0 + CHIP.H, CHIP.W / 2];
  lines.forEach((pts, i) => {
    const m = fieldLineMat({ width: 5, pulses: 2, speed: 0.3, med: 1, bs: 0.06, inside: 0.75 });
    m.uniforms.uR0.value = 3.3; m.uniforms.uR1.value = 4.6; m.uniforms.uBc.value.set(0, CHIP.Y0 + CHIP.H / 2, 0); m.uniforms.uBh.value.set(CHIP.L / 2, CHIP.H / 2, CHIP.W / 2);
    const mesh = new THREE.Mesh(ribbonGeo(pts, (i * 0.618 + 0.13) % 1), m); mesh.frustumCulled = false; mesh.renderOrder = 12; mag.add(mesh); mats.push(m);   // 排在封装（10）和打标（11）之后画：封装不透明时，靠深度测试决定线在芯片前面还是后面
  });
  // 穿入点光斑：排在封装之后画（renderOrder 比封装大），不会被半透明的封装盖掉
  const G = glowPoints(NP, { size: 0.5, col: 0x9feaff }); G.pts.renderOrder = 12; group.add(G.pts);
  // 磁场方向箭头：躺在芯片顶面上（略高于顶面），随磁铁一起转。青白色、深色描边、带一圈柔光
  const atex = canvasTex(512, 192, (g, w, h) => {
    const cy = h / 2, x0 = 58, x1 = w - 58, hw = 15, hd = 46, hl = 92;
    const path = () => { g.beginPath(); g.moveTo(x0, cy - hw); g.lineTo(x1 - hl, cy - hw); g.lineTo(x1 - hl, cy - hd); g.lineTo(x1, cy); g.lineTo(x1 - hl, cy + hd); g.lineTo(x1 - hl, cy + hw); g.lineTo(x0, cy + hw); g.closePath(); };
    // 先铺一圈青色的柔光，再压一圈深色描边（加色混合压不住底色，箭头在深蓝的裸片上、亮线下面都读得出轮廓），最后填青白色的箭头本体
    g.shadowColor = 'rgba(120,225,255,0.9)'; g.shadowBlur = 26; g.fillStyle = 'rgba(120,225,255,0.55)'; path(); g.fill(); g.fill();
    g.shadowBlur = 0; g.lineJoin = 'round'; g.lineWidth = 12; g.strokeStyle = 'rgba(4,16,34,0.92)'; path(); g.stroke();
    const gr = g.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, '#6fdcff'); gr.addColorStop(1, '#e4fbff'); g.fillStyle = gr; path(); g.fill();
  });
  const arw = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 0.58125), new THREE.MeshBasicMaterial({ map: atex, transparent: true, depthWrite: false, toneMapped: false }));
  arw.rotation.order = 'YXZ'; arw.rotation.x = -Math.PI / 2; arw.position.y = CHIP.Y0 + CHIP.H + 0.02; arw.renderOrder = 13; group.add(arw);
  return {
    group, mag, chip, board,
    // th：磁铁转角（弧度）。0° 时 N 极在 −x、S 极在 +x，芯片处的磁场指向 +x
    // xray：封装透视程度；arrow：磁场方向箭头的亮度；alpha / flow：磁感线的亮度和流动
    set({ th, alpha = 1, flow = 1, xray = 0.85, arrow = 1 }) {
      mag.rotation.y = th + Math.PI;
      for (const m of mats) { m.uniforms.uA.value = alpha; m.uniforms.uFlow.value = flow; }
      chip.set({ xray, glow: 1.6 });
      arw.rotation.y = th; arw.material.opacity = arrow; arw.visible = arrow > 0.003;
      // 磁感线和芯片表面的交点（世界坐标）：每处一个光斑
      mag.updateMatrixWorld(true);
      const e = mag.matrixWorld.elements; let n = 0;
      for (const pts of lines) for (let i = 1; i < pts.length && n < NP; i++) {
        const a = pts[i - 1], b = pts[i];
        if (a.y > -1.7 && b.y > -1.7) continue;   // 磁铁本地坐标：芯片顶面在 y = −1.8，高处的线段不用算
        const A = [e[0] * a.x + e[4] * a.y + e[8] * a.z + e[12], e[1] * a.x + e[5] * a.y + e[9] * a.z + e[13], e[2] * a.x + e[6] * a.y + e[10] * a.z + e[14]];
        const B = [e[0] * b.x + e[4] * b.y + e[8] * b.z + e[12], e[1] * b.x + e[5] * b.y + e[9] * b.z + e[13], e[2] * b.x + e[6] * b.y + e[10] * b.z + e[14]];
        for (let k = 0; k < 3; k++) for (const sgn of [-1, 1]) {
          const v = sgn > 0 ? BMAX[k] : BMIN[k];
          if ((A[k] - v) * (B[k] - v) >= 0) continue;
          const u = (v - A[k]) / (B[k] - A[k]), P = [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, A[2] + (B[2] - A[2]) * u], o1 = (k + 1) % 3, o2 = (k + 2) % 3;
          if (P[o1] < BMIN[o1] || P[o1] > BMAX[o1] || P[o2] < BMIN[o2] || P[o2] > BMAX[o2]) continue;
          P[k] += sgn * 0.02; G.set(n++, P[0], P[1], P[2], 0.6);
        }
      }
      for (let i = n; i < NP; i++) G.set(i, 0, -99, 0, 0);
      G.flush();
    },
  };
}
