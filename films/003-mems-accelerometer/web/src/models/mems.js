// MEMS 传感结构（俯视，尺寸单位 µm，x 为敏感轴）：质量块 + 弹簧梁 + 左右两组梳齿
import { THREE, metalMat, grain, cbox, ALL } from '../core.js';

export const DIM = { MW: 280, MD: 200, T: 14, LIFT: 3, FW: 8, GAP: 8, FL: 150, N: 6, PITCH: 32, FIX0: 176, FIX1: 316, BARX: 331, BARW: 30, BARL: 230, OVL: 114 };
const HW = DIM.MW / 2, HD = DIM.MD / 2, TH = DIM.T + DIM.LIFT;

export function buildMems() {
  const group = new THREE.Group();
  // 硅和金属：不用清漆层，靠摄影棚环境反射出光泽；拉丝贴图让高光有纹理
  const GT = grain();
  const mMass = metalMat(0x657a96, { rough: 0.32, emissive: 0xd9a441, tex: GT }), mFixL = metalMat(0x8a93a0, { rough: 0.28, emissive: 0x2fb8ff, tex: GT }), mFixR = metalMat(0x8a93a0, { rough: 0.28, emissive: 0x2fb8ff, tex: GT }), mSpring = metalMat(0xb89a5a, { rough: 0.24, emissive: 0xe0a83a });
  const mov = new THREE.Group(), fix = new THREE.Group(); group.add(mov, fix);
  const add = (parent, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };

  // 质量块：带释放孔的悬空硅板。棱边和孔口都倒角，高光落在板边和孔边
  const sh = new THREE.Shape(); sh.moveTo(-HW, -HD); sh.lineTo(HW, -HD); sh.lineTo(HW, HD); sh.lineTo(-HW, HD); sh.closePath();
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 2; j++) { const h = new THREE.Path(), cx = i * 36, cz = (j + 0.5) * 36, r = 6; h.moveTo(cx - r, cz - r); h.lineTo(cx - r, cz + r); h.lineTo(cx + r, cz + r); h.lineTo(cx + r, cz - r); h.closePath(); sh.holes.push(h); }
  const BT = 1.4;   // 倒角宽度；bevelOffset 取负值，外形尺寸不变
  const mg = new THREE.ExtrudeGeometry(sh, { depth: DIM.T - 2 * BT, bevelEnabled: true, bevelThickness: BT, bevelSize: BT, bevelOffset: -BT, bevelSegments: 1 });
  mg.rotateX(-Math.PI / 2); mg.translate(0, BT, 0);
  add(mov, mg, mMass, 0, DIM.LIFT, 0);
  // 活动梳齿：跟着质量块动
  const fg = cbox(DIM.FL, DIM.T, DIM.FW, 1.2);
  for (let i = 0; i < DIM.N; i++) for (const sx of [-1, 1]) add(mov, fg, mMass, sx * (HW + DIM.FL / 2), DIM.LIFT + DIM.T / 2, (i - (DIM.N - 1) / 2) * DIM.PITCH);
  // 固定梳齿和固定电极条
  const fl = DIM.FIX1 - DIM.FIX0, fgeo = cbox(fl, TH, DIM.FW, 1.2), bgeo = cbox(DIM.BARW, TH, DIM.BARL, 1.2, ALL, true);
  for (let i = 0; i < DIM.N - 1; i++) for (const sx of [-1, 1]) add(fix, fgeo, sx < 0 ? mFixL : mFixR, sx * (DIM.FIX0 + fl / 2), TH / 2, (i - (DIM.N - 2) / 2) * DIM.PITCH);
  for (const sx of [-1, 1]) add(fix, bgeo, sx < 0 ? mFixL : mFixR, sx * DIM.BARX, TH / 2, 0);
  // 梳齿间隙里的“电容”发光条：长度 = 两侧梳齿的重叠长度
  const sgeo = new THREE.BoxGeometry(1, 0.6, DIM.GAP - 1.2), mStripL = new THREE.MeshBasicMaterial({ color: 0xffc860, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), mStripR = mStripL.clone(); mStripR.color.set(0x66d8ff);
  const stripsL = [], stripsR = [];
  for (let i = 0; i < DIM.N; i++) for (const dz of [-1, 1]) { const z = (i - (DIM.N - 1) / 2) * DIM.PITCH + dz * (DIM.FW / 2 + DIM.GAP / 2); for (const sx of [-1, 1]) { const m = new THREE.Mesh(sgeo, sx < 0 ? mStripL : mStripR); m.position.set(0, TH + 0.4, z); fix.add(m); (sx < 0 ? stripsL : stripsR).push(m); } }
  // 弹簧梁：上下各一组 U 形折叠梁，一端连质量块，一端连锚点（梁会被拉伸变形，保持直角边）
  const bw = 4, by = DIM.LIFT + DIM.T / 2, springs = [];
  for (const s of [1, -1]) {
    const A = new THREE.Mesh(new THREE.BoxGeometry(bw, DIM.T, 1), mSpring), B = new THREE.Mesh(new THREE.BoxGeometry(bw, DIM.T, 1), mSpring), C = new THREE.Mesh(new THREE.BoxGeometry(44 + bw, DIM.T, bw), mSpring);
    for (const m of [A, B, C]) { m.castShadow = true; m.receiveShadow = true; group.add(m); }
    add(mov, cbox(12, DIM.T, 14, 1.0), mMass, -20, by, s * 107); add(fix, cbox(18, TH, 14, 1.0), mFixR, 20, TH / 2, s * 113);
    springs.push({ s, A, B, C });
  }
  const beam = (m, p0, p1) => { m.position.set((p0[0] + p1[0]) / 2, by, (p0[1] + p1[1]) / 2); m.scale.z = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]); m.rotation.y = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]); };
  function setSprings(dx) {
    for (const { s, A, B, C } of springs) { beam(A, [-20 + dx, s * 112], [-20 + dx / 2, s * 182]); beam(B, [20, s * 118], [20 + dx / 2, s * 182]); C.position.set(dx / 2, by, s * 184); }
  }
  // dx：画面位移（µm）；gL / gR：左右两侧电容相对静止时的变化（0–1）；power：通电发光程度
  function set(dx, gL = 0, gR = 0, power = 0) {
    mov.position.x = dx; setSprings(dx);
    const oL = DIM.OVL - dx, oR = DIM.OVL + dx;
    for (const m of stripsL) { m.position.x = -(DIM.FIX0 + oL / 2); m.scale.x = oL; }
    for (const m of stripsR) { m.position.x = DIM.FIX0 + oR / 2; m.scale.x = oR; }
    mStripL.opacity = power * (0.1 + 0.75 * gL); mStripR.opacity = power * (0.1 + 0.75 * gR);
    mFixL.emissiveIntensity = power * (0.18 + 1.0 * gL); mFixR.emissiveIntensity = power * (0.18 + 1.0 * gR);
    mSpring.emissiveIntensity = 0.7 * power; mMass.emissiveIntensity = 0.1 * power;
  }
  set(0);
  return { group, set, mats: { mMass, mFixL, mFixR, mSpring } };
}
