// 音叉结构（示意）：两根悬空的硅臂 + 驱动梳齿 + 检测梳齿 + 折叠弹簧梁 + 锚点
// 单位 µm；芯片平躺在 x–z 平面；驱动沿 x，检测沿 z，旋转轴沿 y
// 两组梳齿的齿都沿 z：驱动梳齿靠齿隙变化产生沿 x 的静电力；检测梳齿靠重叠面积变化测出沿 z 的侧向位移。
// 画出来的尺寸是示意：真实器件的齿隙 2 µm、重叠 114 µm，这里放大成 8 µm、68 µm（驱动振幅 ±5 µm 时齿不会相碰）
import { THREE, cbox, ALL, brush } from '../core.js';
import { silicon, steel, gold } from '../look.js';
import { plate } from './plate.js';

export const FORK = {
  T: 22, LIFT: 4, XC: 120, TW: 70, Z0: -250, Z1: 200,   // 臂：厚度、悬空高度、中心线的 x、宽、z 范围（Z0 是臂尖）
  DZ: -55, DH: 50, DB: 20,                              // 驱动梳齿：中心 z、半长、汇流条宽
  DP: 28, DW: 6, DN: 4,                                 // 齿距（相邻两齿的中心距）、齿宽、活动齿数
  SP: 28, SW: 6, SN: 6,                                 // 检测梳齿：同上
  SZ0: -330, SZ1: -262, FZ: -345, FB: 26,               // 检测梳齿：活动齿尖的 z、固定齿尖的 z、固定条内沿的 z、固定条宽
  SPR: [[-236, -158], [190, 35]],                       // 两组弹簧梁：接硅臂一端的 z、折叠端的 z
};
export const TH = FORK.T + FORK.LIFT;   // 结构顶面离腔底的高度

export function buildFork(o = {}) {
  const LIFT = o.lift ?? FORK.LIFT, TH = FORK.T + LIFT;   // o.lift：悬空高度（µm），制造镜头里牺牲层画厚一点
  const group = new THREE.Group();
  const mSi = silicon(), mFix = steel({ tex: brush(1 / 900, 1 / 250) }), mSpring = gold();
  // 梳齿单独用一份材质：驱动梳齿通电发金光，检测梳齿工作时发青光
  const mDrvM = silicon({ emissive: 0xffa42a }), mDrvF = steel({ tex: brush(1 / 900, 1 / 250), emissive: 0xffa42a });
  const mSenM = silicon({ emissive: 0x38d6ff }), mSenF = steel({ tex: brush(1 / 900, 1 / 250), emissive: 0x38d6ff });
  const fix = new THREE.Group(), movL = new THREE.Group(), movR = new THREE.Group(), midL = new THREE.Group(), midR = new THREE.Group();
  group.add(fix, movL, movR, midL, midR);
  const add = (parent, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  const box = (parent, mat, x0, x1, y0, y1, z0, z1, c = 1.2, swapY = false) => add(parent, cbox(Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0), c, ALL, swapY), mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const { T, XC, TW, Z0, Z1, DZ, DH, DB, DP, DW, DN, SP, SW, SN, SZ0, SZ1, FZ, FB, SPR } = FORK;
  const springs = [];
  for (const sx of [-1, 1]) {
    const mov = sx < 0 ? movL : movR, mid = sx < 0 ? midL : midR, xc = sx * XC, hw = TW / 2, xe = xc + sx * hw;
    // 音叉臂：悬空的硅板，中间一排释放孔
    const holes = []; for (let i = 0; i < 9; i++) holes.push([xc, -200 + i * 45, 7]);
    add(mov, plate([[xc - hw, Z0], [xc + hw, Z0], [xc + hw, Z1], [xc - hw, Z1]], T, holes), mSi, 0, LIFT, 0);
    // 驱动梳齿（臂的外侧）：活动齿连着硅臂，固定齿连着外侧的固定条
    const zm0 = DZ - DH, zm1 = DZ + DH, d0 = 7, dN = d0 + DP * (DN - 1);
    box(mov, mDrvM, xe - sx * 3, xe + sx * (dN + 3), LIFT, TH, zm0 - DB, zm0, 1.2);
    for (let k = 0; k < DN; k++) { const x = xe + sx * (d0 + DP * k); box(mov, mDrvM, x - DW / 2, x + DW / 2, LIFT, TH, zm0 - 2, zm1 - 6, 1.0); }
    for (let k = 0; k < DN - 1; k++) { const x = xe + sx * (d0 + DP / 2 + DP * k); box(fix, mDrvF, x - DW / 2, x + DW / 2, 0, TH, zm0 + 6, zm1 + 2, 1.0); }
    box(fix, mDrvF, xe + sx * (d0 + DP / 2 - 6), xe + sx * (dN + 9), 0, TH, zm1, zm1 + DB, 1.6, true);
    // 检测梳齿（臂尖后方）：活动齿跟着硅臂沿 z 滑动，重叠面积的变化就是电容差
    for (let i = 0; i < SN; i++) { const x = xc + (i - (SN - 1) / 2) * SP; box(mov, mSenM, x - SW / 2, x + SW / 2, LIFT, TH, SZ0, Z0 + 3, 0.8); }
    for (let i = 0; i < SN - 1; i++) { const x = xc + (i - (SN - 2) / 2) * SP; box(fix, mSenF, x - SW / 2, x + SW / 2, 0, TH, FZ - 2, SZ1, 0.8); }
    box(fix, mSenF, xc - SN * SP / 2 + 4, xc + SN * SP / 2 - 4, 0, TH, FZ - FB, FZ, 1.6, true);
    // 折叠弹簧梁：一端接硅臂，一端接锚点；硅臂一动，两根长梁跟着弯，折叠端只走一半
    for (const [zl, ze] of SPR) {
      const y0 = LIFT + 2, y1 = TH - 2, e = 3 * Math.sign(ze - zl);
      box(mov, mSpring, xe, xe + sx * 23, y0, y1, zl - 3, zl + 3, 0.8);
      box(mid, mSpring, xe + sx * 17, xe + sx * 63, y0, y1, ze - 3, ze + 3, 0.8);
      box(fix, mFix, xe + sx * 60, xe + sx * 75, 0, TH, zl - 3, zl + 3, 0.8);
      box(fix, mFix, xe + sx * 73, xe + sx * 113, 0, TH, zl - 20, zl + 20, 1.6);
      const mk = () => add(group, new THREE.BoxGeometry(DW, y1 - y0, 1), mSpring);
      springs.push({ sx, zl, ze, e, xa: xe + sx * 20, xb: xe + sx * 60, a: mk(), b: mk() });
    }
  }
  // 叉柄：两根臂后面的固定底座，中间是锚在腔底的锚点
  add(fix, plate([[-155, 206], [155, 206], [155, 270], [25, 270], [25, 315], [-25, 315], [-25, 270], [-155, 270]], T), mSi, 0, LIFT, 0);
  box(fix, mFix, -45, 45, 0, TH, 315, 375, 1.6);

  const beam = (m, x0, z0, x1, z1) => { m.position.set((x0 + x1) / 2, LIFT + 2 + (TH - LIFT - 4) / 2, (z0 + z1) / 2); m.scale.z = Math.hypot(x1 - x0, z1 - z0); m.rotation.y = Math.atan2(x1 - x0, z1 - z0); };
  // dx、dz：右臂的驱动位移和侧向位移（画面上的 µm），左臂取反；power、sense：驱动 / 检测梳齿的发光程度（0–1）
  function set(dx = 0, dz = 0, power = 0, sense = 0) {
    movL.position.set(-dx, 0, -dz); movR.position.set(dx, 0, dz); midL.position.set(-dx / 2, 0, -dz / 2); midR.position.set(dx / 2, 0, dz / 2);
    for (const s of springs) {
      const ox = s.sx * dx, oz = s.sx * dz;
      beam(s.a, s.xa + ox, s.zl + oz - s.e, s.xa + ox / 2, s.ze + oz / 2 + s.e);
      beam(s.b, s.xb, s.zl - s.e, s.xb + ox / 2, s.ze + oz / 2 + s.e);
    }
    mDrvM.emissiveIntensity = 1.2 * power; mDrvF.emissiveIntensity = 0.6 * power;   // 固定齿本身是亮钢，发光减半，免得冲成白色
    mSenM.emissiveIntensity = 1.0 * sense; mSenF.emissiveIntensity = 0.5 * sense;
  }
  set();
  return { group, set, mats: { mSi, mFix, mSpring, mDrvM, mDrvF, mSenM, mSenF } };
}
