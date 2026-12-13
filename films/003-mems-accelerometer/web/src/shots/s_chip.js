// 镜头 S2–S4（5–31 秒）：芯片封装 → MEMS 结构 → 原理。一个连续长镜头，没有硬切
import { THREE, V, W, H, ctx, setCam, proj, draw3D, lens, background, vignette, dofPass, txt, line, dot, plate, callout, readout, chart, scaleBar, chainRow, GOLD, CYAN, SANS, SERIF, MONO, clamp, lerp, sm, eio, eo, win } from '../core.js';
import { buildMems, DIM } from '../models/mems.js';
import { buildChip, DIE, ASIC } from '../models/chip.js';
import { accel, disp, cap, X1, XVIS } from '../sim.js';

const SX = DIE.x, SY = DIE.y, TH = DIM.T + DIM.LIFT, S = {};
// 机位关键帧：[时间, 相机位置, 看向的点]
const KEY = [
  [5.0, [0, 4200, 9800], [0, 500, 0]],
  [6.0, [0, 3300, 7200], [0, 450, 0]],
  [7.0, [0, 3300, 7200], [0, 450, 0]],
  [9.0, [SX + 120, SY + 1200, 1200], [SX + 120, SY, 0]],
  [10.2, [SX + 120, SY + 1200, 1200], [SX + 120, SY, 0]],
  [13.0, [SX + 330, SY + 420, 760], [SX + 250, SY, 0]],
  [15.0, [SX + 181, SY + 1310, 493 - 85], [SX + 181, SY, -85]],
];
const bez = (a, c, b, u) => [0, 1, 2].map(i => (1 - u) * (1 - u) * a[i] + 2 * u * (1 - u) * c[i] + u * u * b[i]);
function camAt(t) {
  if (t >= 15) { const k = 1 - 0.03 * sm(15, 31, t), p = KEY[6][1], l = KEY[6][2]; return { pos: V(l[0] + (p[0] - l[0]) * k, l[1] + (p[1] - l[1]) * k, l[2] + (p[2] - l[2]) * k), look: V(...l) }; }
  if (t >= 10.2) {   // 10.2–15 秒：一条贝塞尔曲线，经过 13 秒的关键帧
    const u = eio((t - 10.2) / 4.8), a = KEY[4], k = KEY[5], b = KEY[6], c = i => [0, 1, 2].map(j => 2 * k[i][j] - (a[i][j] + b[i][j]) / 2);
    return { pos: V(...bez(a[1], c(1), b[1], u)), look: V(...bez(a[2], c(2), b[2], u)) };
  }
  let i = 0; while (i < 3 && t >= KEY[i + 1][0]) i++;
  const [t0, p0, l0] = KEY[i], [t1, p1, l1] = KEY[i + 1], u = eio((t - t0) / (t1 - t0));
  return { pos: V(lerp(p0[0], p1[0], u), lerp(p0[1], p1[1], u), lerp(p0[2], p1[2], u)), look: V(lerp(l0[0], l1[0], u), lerp(l0[1], l1[1], u), lerp(l0[2], l1[2], u)) };
}

export function build() {
  S.P = buildChip(); S.scene = S.P.S;
  S.mems = buildMems(); S.mems.group.position.set(SX, SY, 0); S.scene.add(S.mems.group);
  S.cam = new THREE.PerspectiveCamera(30, W / H, 40, 40000);
  S.lensCam = new THREE.PerspectiveCamera(30, 1, 5, 3000); S.lensCam.up.set(0, 0, -1);
  const key = new THREE.DirectionalLight(0xffffff, 2.0); key.castShadow = true; key.shadow.mapSize.set(4096, 4096); key.shadow.bias = -0.0006; key.shadow.normalBias = 1.5; key.shadow.radius = 3; S.scene.add(key, key.target); S.key = key;
  const rim = new THREE.DirectionalLight(0x8fb8ff, 1.3); rim.position.set(3000, 2200, -3600); S.scene.add(rim);
  S.scene.add(new THREE.HemisphereLight(0xaab8d0, 0x101216, 0.3));
  // 加速度箭头：平躺在芯片表面、结构后方，长度和方向随加速度变化
  const sh = new THREE.Shape(); sh.moveTo(0, -15); sh.lineTo(150, -15); sh.lineTo(150, -42); sh.lineTo(230, 0); sh.lineTo(150, 42); sh.lineTo(150, 15); sh.lineTo(0, 15); sh.closePath();
  const ag = new THREE.ExtrudeGeometry(sh, { depth: 3, bevelEnabled: false }); ag.rotateX(-Math.PI / 2);
  S.arrow = new THREE.Mesh(ag, new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); S.arrow.position.set(SX, SY + 1, -232); S.scene.add(S.arrow);
  // 质量块静止时的轮廓
  const gm = new THREE.MeshBasicMaterial({ color: 0x8fe6ff, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false }), hw = DIM.MW / 2, hd = DIM.MD / 2;
  S.ghost = new THREE.Group();
  for (const [w, d, x, z] of [[DIM.MW, 1.6, 0, hd], [DIM.MW, 1.6, 0, -hd], [1.6, DIM.MD, hw, 0], [1.6, DIM.MD, -hw, 0]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.6, d), gm); m.position.set(x, TH + 0.7, z); S.ghost.add(m); }
  S.ghost.position.set(SX, SY, 0); S.scene.add(S.ghost);
}

const sgn = (v, d = 2) => (v < -0.5 * Math.pow(10, -d) ? '−' : v > 0.5 * Math.pow(10, -d) ? '+' : ' ') + Math.abs(v).toFixed(d);
// 放大镜里的屏幕坐标
const lensXY = (v, cx, cy, r) => { const p = v.clone().project(S.lensCam); return { x: cx - r + (p.x + 1) * r, y: cy - r + (1 - p.y) * r }; };

export function draw(t) {
  const cover = window.COVERCAM;   // 封面：指定机位（相对结构中心），只画 3D 画面，不画读数和标注
  const c = cover ? { pos: V(SX + cover.p[0], SY + cover.p[1], cover.p[2]), look: V(SX + cover.l[0], SY + cover.l[1], cover.l[2]) } : camAt(t);
  setCam(S.cam, c.pos, c.look, 30);
  S.P.lid.position.y = 675 + 2800 * eio((t - 6.0) / 0.9);
  S.P.wireM.opacity = 1 - sm(9.6, 10.4, t); S.P.wires.visible = t < 10.45;   // 推近结构后金线淡出，不抢画面
  // 阴影范围跟着镜头走：远景盖住整颗芯片，近景只盖住结构（阴影更清晰）
  const dist = c.pos.distanceTo(c.look), half = clamp(dist * 0.75, 520, 2400), sc = S.key.shadow.camera;
  sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.near = 800; sc.far = 15000; sc.updateProjectionMatrix();
  S.key.target.position.copy(c.look); S.key.position.set(c.look.x - 2600, c.look.y + 5200, c.look.z + 3400); S.key.target.updateMatrixWorld();
  // 物理量
  const a = accel(t), x = disp(t), dx = x * XVIS, gL = clamp(-dx / (X1 * XVIS)), gR = clamp(dx / (X1 * XVIS)), power = sm(13.2, 14.4, t);
  S.mems.set(dx, gL, gR, power);
  S.arrow.visible = t > 18 && Math.abs(a) > 0.02; S.arrow.material.opacity = 0.95 * clamp(Math.abs(a) * 4); S.arrow.scale.x = a; S.arrow.position.x = SX - 115 * a;
  S.ghost.visible = t > 18.5;
  background('#1b1f27', '#06070a');
  if (cover) { draw3D(S.scene, S.cam, 0.3); vignette(); return; }
  draw3D(S.scene, S.cam, t < 13 ? 0.14 : 0.3);
  dofPass(W / 2, H / 2, 430, 980, 4.5 * sm(5.0, 5.6, t) * (1 - sm(12.0, 13.2, t)));
  vignette();

  // ---------- 5–13 秒：封装与结构 ----------
  const ta = win(t, 5.3, 12.9, 0.3, 0.3), tb = sm(6.7, 6.95, t);
  txt(t < 6.9 ? '一颗 3×3 毫米的芯片' : '打开封装：MEMS 结构 + 读出电路', 96, 120, { size: 34, align: 'left', weight: 700, color: GOLD, alpha: ta * (t < 6.9 ? 1 - sm(6.6, 6.9, t) : sm(6.95, 7.25, t)) });
  txt(t < 6.9 ? 'MEMS 加速度计（封装尺寸示意）' : '结构示意，尺寸已调整', 96, 162, { size: 22, align: 'left', color: '#aab', alpha: ta });
  const da = win(t, 6.5, 7.9, 0.25, 0.3);
  if (da > 0) {
    const p1 = proj(V(DIE.x, DIE.y, -DIE.d / 2), S.cam), p2 = proj(V(ASIC.x, ASIC.y, -ASIC.d / 2), S.cam);
    callout(p1, p1.x - 60, p1.y - 150, 'MEMS 结构', '把加速度变成电容变化', da, CYAN, 32); callout(p2, p2.x - 60, p2.y - 150, '读出电路（ASIC）', '把电容差变成电压', da, GOLD, 32);
  }
  const la = 1 - sm(10.2, 10.7, t);
  if (la > 0) {
    const parts = [['弹簧梁', '弹性支撑', V(SX, SY + TH, -150), 330, 7.5], ['质量块', '悬空的硅', V(SX + 60, SY + TH, -50), 470, 8.0], ['固定电极', '固定在芯片上', V(SX + 331, SY + TH, -70), 610, 8.5], ['活动梳齿', '跟着质量块动', V(SX + 250, SY + TH, 80), 750, 9.0]];
    for (const [n, sub, wp, ly, tk] of parts) { const k = tk + 0.1, al = la * sm(k, k + 0.3, t); if (al > 0) callout(proj(wp, S.cam), 1420 + (1 - eo((t - k) / 0.35)) * 160, ly, n, sub, al, n === '质量块' ? GOLD : '#fff', n === '质量块' ? 40 : 34); }
  }
  // 比例尺：3 mm → 500 µm → 100 µm
  const sa = sm(5.3, 5.7, t) * (1 - sm(30.5, 30.9, t));
  if (sa > 0) {
    const right = new THREE.Vector3().setFromMatrixColumn(S.cam.matrixWorld, 0), p0 = proj(c.look, S.cam);
    const bar = (L, label, al) => { if (al > 0.003) scaleBar(96, 930, proj(c.look.clone().addScaledVector(right, L), S.cam).x - p0.x, label, sa * al); };
    bar(3000, '3 mm', 1 - sm(6.6, 6.85, t)); bar(500, '500 µm', sm(6.75, 7.0, t) * (1 - sm(10.0, 10.25, t))); bar(100, '100 µm', sm(10.15, 10.4, t));
  }

  // ---------- 15–31 秒：原理 ----------
  if (t >= 15) {
    const out = 1 - sm(30.5, 30.9, t), ra = sm(15.0, 15.3, t) * out, ca = sm(16.0, 16.35, t) * out, cc = cap(x);
    const pA = [], pB = []; for (let k = 0; k <= 240; k++) { const tt = 15 + (t - 15) * k / 240; pA.push([tt, accel(tt)]); pB.push([tt, cap(disp(tt)).dC * 1e15]); }
    readout(1390, 76, 460, [['加速度 a', sgn(a) + ' g', GOLD], ['质量块位移 x', sgn(x * 1e9) + ' nm', '#fff'], ['C_{1}', (cc.C1 * 1e15).toFixed(4) + ' fF', GOLD], ['C_{2}', (cc.C2 * 1e15).toFixed(4) + ' fF', CYAN], ['电容差 ΔC', sgn(cc.dC * 1e15, 3) + ' fF', '#fff']], ra, 44);
    chart({ x: 1390, y: 350, w: 460, h: 170, alpha: ca, compact: true, title: '加速度 a（g）', xr: [15, 31], yr: [-1.3, 1.3], yt: [-1, 0, 1], xt: [15, 19, 23, 27, 31], series: [{ pts: pA, color: GOLD }] });
    chart({ x: 1390, y: 536, w: 460, h: 170, alpha: ca, compact: true, title: '电容差 ΔC（fF）', xr: [15, 31], yr: [-0.035, 0.035], yt: [-0.025, 0, 0.025], xt: [15, 19, 23, 27, 31], series: [{ pts: pB, color: CYAN }] });
    // C_{1}、C_{2} 和加速度箭头标注
    const lb = sm(15.5, 15.8, t) * out, pL = proj(V(SX - 246, SY + TH, -128), S.cam), pR = proj(V(SX + 246, SY + TH, -128), S.cam);
    txt('C_{1}', pL.x, pL.y, { size: 40, weight: 800, color: GOLD, alpha: lb }); txt('C_{2}', pR.x, pR.y, { size: 40, weight: 800, color: CYAN, alpha: lb });
    if (Math.abs(a) > 0.05) { const pa = proj(V(SX - 115 * a, SY + 4, -232), S.cam); txt('a', pa.x - 34 * Math.sign(a), pa.y + 14, { size: 44, font: SERIF, weight: 700, color: GOLD, alpha: clamp(Math.abs(a) * 4) * out }); }
    const ha = win(t, 15.2, 24.7, 0.3, 0.3);
    txt('原理：质量块 + 弹簧 + 梳齿电容', 96, 120, { size: 34, align: 'left', weight: 700, color: GOLD, alpha: ha });
    txt('位移已放大 1000 倍', 96, 162, { size: 22, align: 'left', color: '#aab', alpha: ha * sm(18.6, 19.0, t) });
    // 局部放大镜：右侧梳齿的间隙
    const za = sm(17.0, 17.3, t) * out;
    if (za > 0) {
      const cx = 1620, cy = 860, r = 115, pc = proj(V(SX + 262, SY + TH, 62), S.cam), ux = (pc.x - cx) / Math.hypot(pc.x - cx, pc.y - cy), uy = (pc.y - cy) / Math.hypot(pc.x - cx, pc.y - cy);
      ctx.save(); ctx.globalAlpha = za; ctx.strokeStyle = CYAN; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(pc.x, pc.y, 26, 0, 7); ctx.stroke(); ctx.restore();
      line(pc.x + ux * 26, pc.y + uy * 26, cx + ux * r, cy + uy * r, CYAN, 2, za * 0.8);
      setCam(S.lensCam, V(SX + 262, SY + 150, 0), V(SX + 262, SY, 0), 30);
      lens(cx, cy, r, S.scene, S.lensCam, CYAN, za);
      const g0 = lensXY(V(SX + 240, SY + TH, 4), cx, cy, r), g1 = lensXY(V(SX + 240, SY + TH, 12), cx, cy, r), xd = g0.x;
      ctx.save(); ctx.globalAlpha = za; ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(xd, g0.y); ctx.lineTo(xd, g1.y); ctx.moveTo(xd - 7, g0.y); ctx.lineTo(xd + 7, g0.y); ctx.moveTo(xd - 7, g1.y); ctx.lineTo(xd + 7, g1.y); ctx.stroke(); ctx.restore();
      txt('间隙 2 µm', xd + 16, (g0.y + g1.y) / 2 + 8, { size: 22, align: 'left', weight: 700, alpha: za, shadow: 0.9 });
      txt('局部放大', cx, cy - r - 14, { size: 22, weight: 700, color: '#cfd6e2', alpha: za, shadow: 0.6 });
    }
    // 公式、尺度、因果链
    const fa = win(t, 25.0, 27.9, 0.3, 0.25);
    if (fa > 0) {
      txt('x = m·a / k', 96, 150, { size: 56, font: SERIF, weight: 700, align: 'left', alpha: fa });
      txt('1 g  →  位移约 3 nm', 96, 206, { size: 28, align: 'left', color: '#e8ecf2', alpha: fa * sm(26.0, 26.3, t) });
      txt('不到头发丝直径的万分之一', 96, 248, { size: 26, align: 'left', color: '#c9ced8', alpha: fa * sm(27.0, 27.3, t) });
    }
    chainRow(['加速度', '质量块位移', '电容差 ΔC', '电压'], 150, t, 28.0, 0.5, 30.8, 30, 96);
    { const al = win(t, 29.4, 30.8, 0.25, 0.3), p = eo((t - 29.4) / 0.35); txt('惯性 + 电容：这就是 MEMS 加速度计', 96 - Math.round((1 - p) * 20), 236, { size: 44, weight: 800, align: 'left', color: GOLD, alpha: al }); }
  }
}
