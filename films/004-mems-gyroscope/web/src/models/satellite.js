// 小卫星：金色隔热包覆的方盒子机身 + 两侧对称伸出的太阳能板大翅膀 + 碟形天线
// 机身正面开一个圆窗，窗里能看见反作用轮（带辐条的金属圆盘）
// 坐标：正面向 +z，x 向右，y 向上
import { THREE, cbox, ALL, brush, canvasTex, metalMat } from '../core.js';
import { chrome, steel, gold } from '../look.js';

export const SAT = {
  WIN: 0.58,               // 正面圆窗半径
  FRONT: 1.00,             // 正面板外表面
  WHEEL_R: 0.46,           // 反作用轮半径
  WHEEL_Z: 0.58,           // 反作用轮所在的 z（贴近圆窗，看得清）
  CHIP: [-0.52, 1.12, 0.40],   // 陀螺仪芯片（顶面靠前靠左，斜朝镜头）
};

const BODY = 2.05;          // 机身边长（x / y）
const HALF = BODY / 2;      // 1.025
const DEPTH = 1.76;         // 机身厚度（z）
const PW = 2.15, PH = 1.48; // 太阳能板：长（x）× 高（y）
const BOOM = 0.55;          // 机身到板根的铰链杆长度
const TILT = 0.42;          // 翅膀上翘角：板面朝太阳

// 太阳能电池片贴图：深蓝底 + 栅格 + 细栅线
function cellTex() {
  return canvasTex(1024, 768, (g, w, h) => {
    g.fillStyle = '#070c26'; g.fillRect(0, 0, w, h);
    const cols = 4, rows = 6, gap = 10;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const cw = w / cols, ch = h / rows, x = i * cw + gap, y = j * ch + gap, bw = cw - gap * 2, bh = ch - gap * 2;
      const gr = g.createLinearGradient(x, y, x + bw, y + bh);
      gr.addColorStop(0, '#3159ad'); gr.addColorStop(0.5, '#1a3582'); gr.addColorStop(1, '#0e2058');
      g.fillStyle = gr; g.fillRect(x, y, bw, bh);
      g.strokeStyle = 'rgba(155,190,245,0.35)'; g.lineWidth = 2.4; g.strokeRect(x, y, bw, bh);
      g.strokeStyle = 'rgba(175,208,252,0.16)'; g.lineWidth = 1.2;
      for (let k = 1; k < 10; k++) { const xx = x + bw * k / 10; g.beginPath(); g.moveTo(xx, y); g.lineTo(xx, y + bh); g.stroke(); }
    }
  });
}

// 正面板：圆角方板挖一个圆窗（ExtrudeGeometry 的洞）
function frameGeo(holeR, size, depth) {
  const s = new THREE.Shape(), a = size / 2, r = 0.1;
  s.moveTo(-a + r, -a); s.lineTo(a - r, -a); s.quadraticCurveTo(a, -a, a, -a + r);
  s.lineTo(a, a - r); s.quadraticCurveTo(a, a, a - r, a); s.lineTo(-a + r, a);
  s.quadraticCurveTo(-a, a, -a, a - r); s.lineTo(-a, -a + r); s.quadraticCurveTo(-a, -a, -a + r, -a);
  const h = new THREE.Path(); h.absarc(0, 0, holeR, 0, Math.PI * 2, true); s.holes.push(h);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.018, bevelSegments: 1 });
  return g;
}

export function buildSatellite() {
  const root = new THREE.Group();      // 卫星整体
  const rollG = new THREE.Group();     // 随卫星滚动的部分
  root.add(rollG);
  // 太阳是点状强光：金属度留一半，太阳才能在表面压出明确的明暗交界（纯金属只剩一点高光，其余全黑）
  const mFoil = gold({ tex: brush(2, 2), rough: 0.45, bump: 2.6, metal: 0.62 });   // 金色隔热包覆
  const mFrame = steel({ color: 0x74808f, tex: brush(1, 1), rough: 0.34, bump: 0.7, metal: 0.58 });  // 正面金属面板
  const mChrome = chrome({ rough: 0.16 });                                // 反作用轮、铰链杆
  const mWheel = metalMat(0xd6e0f0, { rough: 0.30, metal: 0.4 });         // 轮辐：金属度低一点，腔里才看得清转动
  const mCell = metalMat(0xffffff, { rough: 0.42, metal: 0.45, map: cellTex() });  // 电池片
  const mRail = metalMat(0xa9b4c4, { rough: 0.38, metal: 0.62 });        // 板框 / 加强梁
  const mBack = metalMat(0xb6bec9, { rough: 0.85, metal: 0.08 });         // 板背面
  const mChip = metalMat(0x1f4488, { rough: 0.25, metal: 0.5, emissive: 0x35d2ff });
  const mMark = metalMat(0x9fe9ff, { rough: 0.35, metal: 0.1, emissive: 0x35d2ff });
  const mDark = metalMat(0x0d1016, { rough: 0.9, metal: 0.15 });
  const mDish = steel({ rough: 0.2, metal: 0.5, side: THREE.DoubleSide });
  const add = (parent, geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };

  // 机身外壳：金色隔热包覆（背 + 四面）
  add(rollG, cbox(BODY, BODY, 0.12, 0.02, ALL), mFoil, 0, 0, -0.94);
  add(rollG, cbox(0.12, BODY, DEPTH, 0.02, ALL), mFoil, -HALF + 0.06, 0, -0.02);
  add(rollG, cbox(0.12, BODY, DEPTH, 0.02, ALL), mFoil, HALF - 0.06, 0, -0.02);
  add(rollG, cbox(BODY - 0.24, 0.12, DEPTH, 0.02, ALL), mFoil, 0, HALF - 0.06, -0.02);
  add(rollG, cbox(BODY - 0.24, 0.12, DEPTH, 0.02, ALL), mFoil, 0, -HALF + 0.06, -0.02);

  // 正面板：金属 + 圆窗
  add(rollG, frameGeo(SAT.WIN, BODY, 0.16), mFrame, 0, 0, SAT.FRONT - 0.16);

  // 圆窗里的腔体：深色圆筒 + 底板
  const tube = new THREE.CylinderGeometry(0.72, 0.72, 1.20, 48, 1, true); tube.rotateX(Math.PI / 2);
  const tm = new THREE.Mesh(tube, metalMat(0x525a66, { rough: 0.5, metal: 0.55, side: THREE.BackSide }));
  tm.position.z = 0.08; tm.receiveShadow = true; rollG.add(tm);
  add(rollG, new THREE.CircleGeometry(0.72, 48), mDark, 0, 0, -0.52);
  // 腔内补光：太阳照进圆窗后的反射，示意。衰减设为 0，轮盘各处亮度才均匀
  const fill = new THREE.PointLight(0xcfe2f8, 5.5, 0, 0); fill.position.set(0.14, 0.30, 0.34); rollG.add(fill);

  // 反作用轮：轮毂 + 6 根辐条 + 轮缘（绕自身 z 轴转）
  const wheelG = new THREE.Group(); wheelG.position.z = SAT.WHEEL_Z; rollG.add(wheelG);
  add(wheelG, new THREE.CylinderGeometry(0.05, 0.05, 0.9, 20).rotateX(Math.PI / 2), mDark, 0, 0, -0.46);
  add(wheelG, new THREE.CylinderGeometry(0.13, 0.13, 0.18, 32).rotateX(Math.PI / 2), mChrome, 0, 0, 0);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2, sp = add(wheelG, cbox(0.32, 0.06, 0.08, 0.012, ALL), mWheel, Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0);
    sp.rotation.z = a;
  }
  add(wheelG, new THREE.TorusGeometry(SAT.WHEEL_R, 0.05, 14, 64), mChrome, 0, 0, 0);

  // 两侧的大太阳能板翅膀：铰链 + 杆 + 铝边框 + 深蓝电池片（整片朝阳上翘）
  for (const s of [-1, 1]) {
    const wg = new THREE.Group();
    wg.position.set(s * HALF, 0, 0);
    wg.rotation.x = -TILT;                                   // 板面上翘，正面朝阳
    rollG.add(wg);
    add(wg, new THREE.CylinderGeometry(0.10, 0.10, 0.26, 20).rotateZ(Math.PI / 2), mChrome, s * 0.09, 0, 0);            // 铰链
    add(wg, new THREE.CylinderGeometry(0.055, 0.055, BOOM + 0.10, 16).rotateZ(Math.PI / 2), mChrome, s * (BOOM / 2 + 0.04), 0, 0);        // 主杆
    add(wg, new THREE.CylinderGeometry(0.032, 0.032, BOOM + 0.02, 12).rotateZ(Math.PI / 2), mChrome, s * (BOOM / 2 + 0.04), 0, 0.17);   // 副杆（轭）
    add(wg, cbox(0.10, PH * 0.86, 0.26, 0.02, ALL), mRail, s * (BOOM + 0.02), 0, 0.08);                                  // 板根加强梁
    const px = s * (BOOM + PW / 2);
    add(wg, cbox(PW, PH, 0.07, 0.016, ALL), mRail, px, 0, 0);                                                          // 铝边框
    add(wg, cbox(0.07, PH - 0.16, 0.10, 0.012, ALL), mRail, px, 0, 0.045);                                             // 中间分隔条
    const seg = (PW - 0.16 - 0.07) / 2;
    for (const q of [-1, 1]) {
      const cell = new THREE.Mesh(new THREE.PlaneGeometry(seg, PH - 0.16), mCell);
      cell.position.set(px + q * (0.035 + seg / 2), 0, 0.037); cell.receiveShadow = true; wg.add(cell);
    }
    const back = new THREE.Mesh(new THREE.PlaneGeometry(PW - 0.16, PH - 0.16), mBack);
    back.position.set(px, 0, -0.037); back.rotation.y = Math.PI; back.receiveShadow = true; wg.add(back);
  }

  // 碟形天线：锅形反射面 + 馈源 + 立柱
  add(rollG, new THREE.CylinderGeometry(0.08, 0.11, 0.44, 14), mRail, 0.58, 1.20, -0.10);
  const dishG = new THREE.Group(); dishG.position.set(0.58, 1.42, -0.10); dishG.rotation.set(-0.50, 0, 0.28); rollG.add(dishG);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.38, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.45), mDish);
  dish.rotation.x = Math.PI; dish.castShadow = true; dishG.add(dish);
  add(dishG, new THREE.CylinderGeometry(0.015, 0.015, 0.40, 10), mChrome, 0, 0.06, 0);
  add(dishG, new THREE.CylinderGeometry(0.05, 0.05, 0.06, 16), mChrome, 0, 0.26, 0);
  // 两根鞭状天线（顶面靠后）
  for (const [x, z, tilt, len] of [[-0.08, -0.58, 0.10, 0.56], [0.16, -0.66, -0.08, 0.46]])
    add(rollG, new THREE.CylinderGeometry(0.014, 0.014, len, 8).rotateZ(tilt), mChrome, x, 1.025 + len / 2 - 0.05, z);

  // 陀螺仪芯片（顶面靠前靠左，斜朝镜头看得清）+ 青色标记环
  const [cx, cy, cz] = SAT.CHIP;
  const chipG = new THREE.Group(); chipG.position.set(cx, cy, cz); chipG.rotation.x = -0.55; rollG.add(chipG);
  add(chipG, cbox(0.40, 0.40, 0.06, 0.016, ALL), mChip, 0, 0, 0);
  add(chipG, new THREE.TorusGeometry(0.30, 0.018, 10, 48), mMark, 0, 0, 0.046);

  // roll：卫星滚动角（弧度）；wheel：反作用轮自转角（弧度）
  function set(roll, wheel, glow) {
    rollG.rotation.z = roll; wheelG.rotation.z = wheel;
    mChip.emissiveIntensity = glow * 1.5; mMark.emissiveIntensity = glow * 1.9;
  }
  set(0, 0, 0);
  // 局部坐标 → 世界坐标（卫星固定在原点，只绕 z 转）
  const point = p => new THREE.Vector3(p.x, p.y, p.z).applyAxisAngle(new THREE.Vector3(0, 0, 1), rollG.rotation.z);
  return {
    group: root, set, point,
    chip: new THREE.Vector3(cx, cy, cz),
    wheel: new THREE.Vector3(0, 0, SAT.WHEEL_Z),
  };
}
