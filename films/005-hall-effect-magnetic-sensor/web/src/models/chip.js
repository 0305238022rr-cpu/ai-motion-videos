// SOT-23 三脚霍尔芯片 + 内部裸片（十字形霍尔片、放大器、模数转换、校准与输出三块电路、金线）。单位 mm。
// 结构示意：尺寸和布局已按看得清调整过。
import { THREE, V, chamferBox, ALL, canvasTex, rng, MONO, clamp, sm } from '../core.js';
import { gold, tin, dieBlue, packageBlack, glowPoints } from '../look.js';
import { plate } from './plate.js';

export const CHIP = { L: 2.9, W: 1.3, H: 1.0, Y0: 0.1 };
export const TOP = 0.3;   // 裸片顶面的高度（霍尔片在这里）
// 信号走的路（裸片坐标 [x, z]）：霍尔片 → 放大器 → 模数转换 → 校准 · 输出 → 输出焊盘
export const SIG_PATH = [[0, 0], [-0.33, 0], [-0.46, 0], [-0.46, -0.29], [0.46, -0.29], [0.46, -0.23], [0.52, -0.29], [0.52, -0.36]];

export function buildChip(o = {}) {
  const { L, W, H, Y0 } = CHIP, { label = ['HALL', '3A 2415'] } = o, group = new THREE.Group();   // label：顶面激光打标的两行字
  // ---- 塑封体：透视时变成半透明 ----
  const bodyMat = packageBlack({ transparent: true, opacity: 1 });
  // chamferBox 的几何以盒子中心为原点，网格要自己挪到中心（不挪的话盒子会一半埋在台面里）
  const body = new THREE.Mesh(chamferBox(-L / 2, L / 2, Y0, Y0 + H, -W / 2, W / 2, 0.07, ALL), bodyMat); body.position.y = Y0 + H / 2; body.castShadow = true; body.renderOrder = 10; group.add(body);
  // 顶面激光打标 + 1 脚圆点
  const mark = canvasTex(1024, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(196,202,212,0.6)'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 ' + (label[0].length > 4 ? 124 : 150) + 'px ' + MONO; g.fillText(label[0], w / 2 + 30, 210); g.font = '500 104px ' + MONO; g.fillText(label[1], w / 2 + 30, 380);
    g.beginPath(); g.arc(96, 92, 34, 0, 7); g.fill();
  });
  const markMat = new THREE.MeshBasicMaterial({ map: mark, transparent: true, depthWrite: false });
  const markM = new THREE.Mesh(new THREE.PlaneGeometry(L * 0.8, L * 0.4), markMat); markM.rotation.x = -Math.PI / 2; markM.position.y = Y0 + H + 0.002; markM.renderOrder = 11; group.add(markM);
  // 透视时的封装轮廓线：半透明的塑封体在暗场里几乎看不见，靠这圈细线才看得出芯片的外形（磁感线从里面穿过也读得出来）
  const edgeM = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(L, H, W)), new THREE.LineBasicMaterial({ color: 0xa9bdd8, transparent: true, opacity: 0, depthWrite: false }));
  edgeM.position.y = Y0 + H / 2; edgeM.renderOrder = 11; edgeM.visible = false; group.add(edgeM);
  // ---- 引脚：鸥翼形，1、2 脚在 −z 侧，3 脚在 +z 侧 ----
  // 镀锡引脚和引线框架：哑光银灰。压暗、粗糙一点，柔光箱的反射不会把顶面烧成一片白（金线落在白底上会看不见落点）
  const tm = tin({ color: 0xb4bac2, rough: 0.44 });
  const lead = (x, sz) => {
    const g = new THREE.Group();
    // 三个部件的几何都以中心为原点：肩从塑封体侧面伸出来，腿斜着下来，脚贴在台面上
    const sh = new THREE.Mesh(chamferBox(-0.2, 0.2, -0.05, 0.05, -0.12, 0.12, 0.02, ALL), tm); sh.position.set(0, 0.55, W / 2 + 0.10);
    const leg = new THREE.Mesh(chamferBox(-0.2, 0.2, -0.24, 0.24, -0.05, 0.05, 0.02, ALL), tm); leg.position.set(0, 0.32, W / 2 + 0.275); leg.rotation.x = -0.235;
    const foot = new THREE.Mesh(chamferBox(-0.2, 0.2, -0.045, 0.045, -0.16, 0.16, 0.02, ALL), tm); foot.position.set(0, 0.045, W / 2 + 0.44);
    g.add(sh, leg, foot); g.position.x = x; g.scale.z = sz; g.traverse(o => { o.castShadow = true; }); group.add(g);
  };
  lead(-0.95, -1); lead(0.95, -1); lead(0, 1);
  // ---- 引线框架：焊盘（裸片贴在这里）+ 三个脚伸进封装里面的那一段 ----
  const pad = new THREE.Mesh(chamferBox(-0.8, 0.8, 0.12, 0.2, -0.5, 0.5, 0.01, ALL), tm); pad.position.y = 0.16; group.add(pad);
  const finger = (x0, x1, z0, z1) => { const m = new THREE.Mesh(chamferBox(x0, x1, 0.5, 0.58, z0, z1, 0.01, ALL), tm); m.position.set((x0 + x1) / 2, 0.54, (z0 + z1) / 2); group.add(m); };
  finger(-1.15, -0.75, -W / 2, -0.22); finger(0.75, 1.15, -W / 2, -0.22); finger(-0.2, 0.2, 0.5, W / 2);
  // ---- 裸片 ----
  const die = new THREE.Mesh(chamferBox(-0.68, 0.68, 0.2, TOP, -0.42, 0.42, 0.008, ALL), dieBlue()); die.position.y = (0.2 + TOP) / 2; die.castShadow = true; group.add(die);
  // 十字形霍尔片
  const a = 0.05, b = 0.17, cr = [[a, b], [a, a], [b, a], [b, -a], [a, -a], [a, -b], [-a, -b], [-a, -a], [-b, -a], [-b, a], [-a, a], [-a, b]];
  const crossMat = gold({ emissive: 0xffb43a, emissiveIntensity: 0.25 });
  const cross = new THREE.Mesh(plate(cr, 0.022, [], 0.004), crossMat); cross.position.y = TOP; group.add(cross);
  // 三块电路：细线纹理，各一个底色；信号经过时亮一下
  const ctex = (base, line, seed) => canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h); const q = rng(seed); g.strokeStyle = line; g.fillStyle = line; g.lineWidth = 2;
    for (let i = 0; i < 30; i++) { const x = Math.floor(q() * 16) * 16, y = Math.floor(q() * 16) * 16, len = (1 + Math.floor(q() * 4)) * 16, d = Math.floor(q() * 4); g.beginPath(); g.moveTo(x, y); if (d === 0) g.lineTo(x + len, y); else if (d === 1) g.lineTo(x, y + len); else if (d === 2) { g.lineTo(x + len, y); g.lineTo(x + len, y + len); } else { g.lineTo(x, y + len); g.lineTo(x + len, y + len); } g.stroke(); }
    for (let i = 0; i < 16; i++) { const x = Math.floor(q() * 16) * 16, y = Math.floor(q() * 16) * 16; g.fillRect(x - 4, y - 4, 8, 8); }
  });
  const blocks = [];
  const block = (cx, cz, sx, sz, base, line, seed) => {
    const mat = new THREE.MeshStandardMaterial({ map: ctex(base, line, seed), roughness: 0.45, metalness: 0.5, emissive: line, emissiveIntensity: 0 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.03, sz), mat); m.position.set(cx, TOP + 0.015, cz); group.add(m); blocks.push({ mat, cx, cz, sx, sz }); return m;
  };
  const AMP = block(-0.46, 0.02, 0.26, 0.5, '#16303a', '#3f8fa0', 11), ADC = block(0.0, -0.29, 0.56, 0.14, '#1d2452', '#6f7fd8', 12), CAL = block(0.46, 0.02, 0.26, 0.5, '#3a2a18', '#b08a4a', 13);
  // 走线（细金线）、焊盘、金线
  const gm = gold({ emissive: 0xffb43a, emissiveIntensity: 0.12 });
  const trace = (x0, z0, x1, z1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(x1 - x0) + 0.012, 0.006, Math.abs(z1 - z0) + 0.012), gm); m.position.set((x0 + x1) / 2, TOP + 0.003, (z0 + z1) / 2); group.add(m); };
  for (let i = 1; i < SIG_PATH.length; i++) trace(SIG_PATH[i - 1][0], SIG_PATH[i - 1][1], SIG_PATH[i][0], SIG_PATH[i][1]);
  for (const [x, z] of [[-0.52, -0.36], [0.52, -0.36], [0, 0.36]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.008, 0.075), gold()); m.position.set(x, TOP + 0.004, z); group.add(m); }
  // 金线：两端各压一个焊球，线从焊球里竖着出来、拱过去、再竖着落进另一端的焊球。两端都垂直落在面上，不会像斜着削断的管子
  const wm = gold({ emissive: 0xffb43a, emissiveIntensity: 0.35 }), bm = gold({ emissive: 0xffb43a, emissiveIntensity: 0.2 }), ballGeo = new THREE.SphereGeometry(0.03, 20, 14);
  const wire = (x0, z0, x1, y1, z1, h0 = 0.3, h1 = 0.2) => {
    const p0 = V(x0, TOP + 0.012, z0), p3 = V(x1, y1, z1), curve = new THREE.CubicBezierCurve3(p0, V(x0, p0.y + h0, z0), V(x1, y1 + h1, z1), p3);
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.016, 10), wm); m.castShadow = true; group.add(m);
    for (const q of [p0, p3]) { const b = new THREE.Mesh(ballGeo, bm); b.scale.y = 0.72; b.position.copy(q); b.castShadow = true; group.add(b); }
    return curve;
  };
  // 每个引脚一根线：1 脚、2 脚（输出）、3 脚。不画接到裸片焊盘的那种短线：跨度只有线径的几倍，看着像一根竖着的金棍
  wire(-0.52, -0.36, -0.95, 0.58, -0.34); const wOut = wire(0.52, -0.36, 0.95, 0.58, -0.34); wire(0, 0.36, 0, 0.58, 0.57, 0.22, 0.14);
  // 信号光点：沿 SIG_PATH → 输出脚的金线 → 2 脚
  const pathPts = SIG_PATH.map(([x, z]) => V(x, TOP + 0.04, z));
  for (let i = 1; i <= 12; i++) pathPts.push(wOut.getPoint(i / 12));
  pathPts.push(V(0.95, 0.58, -0.66), V(0.95, 0.55, -0.9));
  const cum = [0]; for (let i = 1; i < pathPts.length; i++) cum.push(cum[i - 1] + pathPts[i].distanceTo(pathPts[i - 1]));
  const at = u => { const d = clamp(u) * cum[cum.length - 1]; let i = 1; while (i < cum.length - 1 && cum[i] < d) i++; return pathPts[i - 1].clone().lerp(pathPts[i], (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1)); };
  const E = glowPoints(1, { size: 0.2, col: 0xffe08a }); group.add(E.pts); E.pts.visible = false;
  // 霍尔片里的电子：沿 x 臂从左到右流过十字形霍尔片（钩子和收尾用；不传 flow 就不画）
  const NE = 14, EL = glowPoints(NE, { size: 0.075, col: 0xffd27a }); EL.pts.visible = false; group.add(EL.pts);
  const er = rng(57), ex = [], ez = [], esp = [];
  for (let i = 0; i < NE; i++) { ex.push((i + er()) / NE); ez.push((er() - 0.5) * 0.045); esp.push(0.8 + 0.4 * er()); }
  return {
    group, body, cross, crossMat, blocks, at, AMP, ADC, CAL,
    // xray：封装透视程度 0–1；sig：信号光点走到哪了（0–1，<0 不画）；glow：霍尔片和走线的亮度；flow：时间（秒），霍尔片里的电子按它流动
    set({ xray = 0, sig = -1, glow = 1, flow } = {}) {
      bodyMat.opacity = 1 - 0.86 * xray; bodyMat.depthWrite = xray < 0.02; markMat.opacity = 1 - xray;
      edgeM.material.opacity = 0.5 * xray; edgeM.visible = xray > 0.02;
      crossMat.emissiveIntensity = 0.25 * glow; gm.emissiveIntensity = 0.12 * glow;
      if (sig >= 0) {
        const p = at(sig); E.set(0, p.x, p.y, p.z, 1); E.flush(); E.pts.visible = true;
        for (const k of blocks) k.mat.emissiveIntensity = 0.55 * clamp(1 - Math.hypot(p.x - k.cx, p.z - k.cz) / 0.3);
      } else { E.pts.visible = false; for (const k of blocks) k.mat.emissiveIntensity = 0; }
      if (flow !== undefined) {
        for (let i = 0; i < NE; i++) { const s = (ex[i] + 0.55 * flow * esp[i]) % 1; EL.set(i, (s - 0.5) * 2 * b, TOP + 0.035, ez[i], sm(0, 0.15, s) * (1 - sm(0.85, 1, s))); }
        EL.flush(); EL.pts.visible = true;
      } else EL.pts.visible = false;
    },
  };
}
