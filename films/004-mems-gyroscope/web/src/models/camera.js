// 相机：旁轴风格小相机 —— 蒙皮机身 + 金属顶盖 + 方形遮光罩 + 背面 LCD + 顶盖上的陀螺仪芯片
// 单位：1 = 10 mm。背面朝 +Z（屏幕在这里），镜头朝 -Z（画面深处）
import { THREE, cbox, metalMat, brush, glowMat, haloSprite, rng } from '../core.js';
import { chrome, steel, gold } from '../look.js';

export const CAM = {
  W: 11.4, H: 5.9, D: 3.5,             // 机身（蒙皮）：114 × 59 × 35 mm
  TOP_W: 11.7, TOP_D: 3.7, TOP_H: 0.95,   // 顶盖：比机身宽一圈，形成一道台阶
  BOT_H: 0.42,
  LENS_X: -1.0, LENS_Y: 0.35, LENS_Z: -1.75,   // 光轴挂点（在机身前盖上）
  SCR_W: 6.7, SCR_H: 4.47,             // 屏幕 3:2
  SCR_X: -0.45, SCR_Y: -0.35, SCR_Z: 1.86,
};
export const VIEW = { W: 768, H: 512, FOCAL: 1067 };   // 取景画面：3:2，焦距按 50 mm / 36 mm 宽折算

// ================= 蒙皮贴图 =================
// 荔枝纹：一堆随机软斑，先亮后暗。做两张 —— 灰度那张当凹凸，黑压一张当底色
let LEATHER;
function leatherMaps() {
  if (LEATHER) return LEATHER;
  const N = 512;
  const b = document.createElement('canvas'); b.width = b.height = N;
  const gb = b.getContext('2d');
  gb.fillStyle = '#808080'; gb.fillRect(0, 0, N, N);
  const r = rng(2024);
  for (let i = 0; i < 1200; i++) {                      // 荔枝纹：细密一点，远看才是皮纹不是泡泡
    const x = r() * N, y = r() * N, rad = 6 + r() * 9;
    const gr = gb.createRadialGradient(x - rad * 0.35, y - rad * 0.35, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(255,255,255,0.34)');
    gr.addColorStop(0.5, 'rgba(150,150,150,0.14)');
    gr.addColorStop(1, 'rgba(0,0,0,0.30)');
    gb.fillStyle = gr; gb.beginPath(); gb.arc(x, y, rad, 0, 7); gb.fill();
  }
  const bump = new THREE.CanvasTexture(b);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping; bump.repeat.set(0.2, 0.2); bump.anisotropy = 8;
  const c = document.createElement('canvas'); c.width = c.height = N;
  const gc = c.getContext('2d');
  gc.fillStyle = '#141416'; gc.fillRect(0, 0, N, N);
  const r2 = rng(2024);
  for (let i = 0; i < 1200; i++) {
    const x = r2() * N, y = r2() * N, rad = 6 + r2() * 9;
    const gr = gc.createRadialGradient(x - rad * 0.3, y - rad * 0.3, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(116,112,120,0.26)');
    gr.addColorStop(0.55, 'rgba(54,52,58,0.12)');
    gr.addColorStop(1, 'rgba(0,0,0,0.18)');
    gc.fillStyle = gr; gc.beginPath(); gc.arc(x, y, rad, 0, 7); gc.fill();
  }
  const col = new THREE.CanvasTexture(c); col.colorSpace = THREE.SRGBColorSpace;
  col.wrapS = col.wrapT = THREE.RepeatWrapping; col.repeat.set(0.2, 0.2); col.anisotropy = 8;
  LEATHER = { col, bump };
  return LEATHER;
}

// ================= 取景画面 =================
// 远处的风景：天空、海、远山、一座灯塔。画在屏幕贴图上，内容不随机身转（稳像之后的结果）
function ridge(g, W, hz, amp, col, seed) {
  g.beginPath(); g.moveTo(0, hz);
  let x = 0;
  const r = (s => () => (s = (s * 9301 + 49297) % 233280) / 233280)(seed);
  while (x < W) {
    const w = 40 + r() * 90, h = amp * (0.35 + r() * 0.8);
    g.lineTo(x + w * 0.5, hz - h); g.lineTo(x + w, hz - h * 0.25);
    x += w;
  }
  g.lineTo(W, hz); g.closePath();
  g.fillStyle = col; g.fill();
}

function lighthouse(g, cx, hz, h) {
  const w = h * 0.19;
  // 小岛
  g.fillStyle = '#24333a';
  g.beginPath(); g.ellipse(cx, hz + 1, w * 2.4, h * 0.06, 0, 0, 7); g.fill();
  // 塔身（上窄下宽）
  g.beginPath();
  g.moveTo(cx - w * 0.5, hz); g.lineTo(cx + w * 0.5, hz);
  g.lineTo(cx + w * 0.34, hz - h * 0.78); g.lineTo(cx - w * 0.34, hz - h * 0.78); g.closePath();
  g.fillStyle = '#e8eef2'; g.fill();
  g.fillStyle = '#b4473c'; g.fillRect(cx - w * 0.44, hz - h * 0.42, w * 0.88, h * 0.14);
  // 灯室
  g.fillStyle = '#20282e'; g.fillRect(cx - w * 0.36, hz - h * 0.92, w * 0.72, h * 0.14);
  // 灯光
  const lg = g.createRadialGradient(cx, hz - h * 0.85, 1, cx, hz - h * 0.85, w * 2.6);
  lg.addColorStop(0, 'rgba(255,244,206,1)'); lg.addColorStop(0.25, 'rgba(255,226,150,0.75)'); lg.addColorStop(1, 'rgba(255,226,150,0)');
  g.fillStyle = lg; g.fillRect(cx - w * 3, hz - h * 1.3, w * 6, h * 0.9);
}

function drawScene(g, W, H) {
  const hz = Math.round(H * 0.55);
  const sky = g.createLinearGradient(0, 0, 0, hz);
  sky.addColorStop(0, '#3d6d9e'); sky.addColorStop(0.55, '#93b8d6'); sky.addColorStop(1, '#e2ebf0');
  g.fillStyle = sky; g.fillRect(0, 0, W, hz);
  const sea = g.createLinearGradient(0, hz, 0, H);
  sea.addColorStop(0, '#4b7e89'); sea.addColorStop(0.3, '#2a545f'); sea.addColorStop(1, '#0d1f27');
  g.fillStyle = sea; g.fillRect(0, hz, W, H - hz);
  // 落日的一点暖光
  const sun = g.createRadialGradient(W * 0.74, hz - 6, 4, W * 0.74, hz - 6, W * 0.46);
  sun.addColorStop(0, 'rgba(255,240,205,0.8)'); sun.addColorStop(1, 'rgba(255,240,205,0)');
  g.fillStyle = sun; g.fillRect(0, 0, W, H);
  ridge(g, W, hz, H * 0.20, '#718da6', 7);
  ridge(g, W, hz, H * 0.13, '#3f566a', 31);
  lighthouse(g, W * 0.30, hz, H * 0.30);
  // 海面上的光带
  g.fillStyle = 'rgba(255,238,200,0.10)';
  for (let i = 0; i < 7; i++) g.fillRect(W * 0.74 - 26 - i * 6, hz + 6 + i * 13, 52 + i * 12, 2);
  // 水平基准线：细金线，就是“地平线不晃”的那条参照
  g.strokeStyle = 'rgba(255,216,140,0.95)'; g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(0, hz + 0.5); g.lineTo(W, hz + 0.5); g.stroke();
  g.beginPath(); g.moveTo(W * 0.5 - 22, hz - 7); g.lineTo(W * 0.5 - 22, hz + 7); g.moveTo(W * 0.5 + 22, hz - 7); g.lineTo(W * 0.5 + 22, hz + 7); g.stroke();
}

// 取景画面的叠加层（对焦框、中心十字）：它长在屏上，跟着机身一起晃，画面本身不晃
function drawOverlay(g, W, H) {
  const m = Math.round(W * 0.05), len = Math.round(W * 0.07);
  g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 2; g.lineJoin = 'miter';
  for (const [cx, cy, sx, sy] of [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]]) {
    g.beginPath(); g.moveTo(cx, cy + sy * len); g.lineTo(cx, cy); g.lineTo(cx + sx * len, cy); g.stroke();
  }
  g.strokeStyle = 'rgba(255,255,255,0.32)'; g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(W / 2 - 13, H / 2); g.lineTo(W / 2 + 13, H / 2);
  g.moveTo(W / 2, H / 2 - 13); g.lineTo(W / 2, H / 2 + 13);
  g.stroke();
}

export function buildCamera() {
  const group = new THREE.Group();      // 机身（手抖加在这一层）
  const barrel = new THREE.Group();     // 镜筒挂点：机身前盖上
  const lens = new THREE.Group();       // 镜筒（相对机身做反向补偿）
  barrel.position.set(CAM.LENS_X, CAM.LENS_Y, CAM.LENS_Z);
  barrel.add(lens); group.add(barrel);
  const add = (parent, geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
    m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };
  const cyl = (r, h, seg = 48) => { const g = new THREE.CylinderGeometry(r, r, h, seg); g.rotateX(Math.PI / 2); return g; };

  const L = leatherMaps();
  const mLeather = metalMat(0xffffff, { map: L.col, bumpMap: L.bump, bumpScale: 0.55, rough: 0.8, metal: 0.05 });
  const mTop = steel({ color: 0x323741, rough: 0.3, metal: 0.88, tex: brush(3, 1) });
  const mBot = steel({ color: 0x272b33, rough: 0.32, metal: 0.85, tex: brush(3, 1) });
  const mDial = metalMat(0x474e58, { rough: 0.3, metal: 0.9, flatShading: true });
  const mDark = metalMat(0x11141a, { rough: 0.7, metal: 0.2 });
  const mHood = metalMat(0x2e343d, { rough: 0.33, metal: 0.6 });
  const mBarrel = steel({ color: 0x262b33, rough: 0.26, metal: 0.88 });
  const mGlass = metalMat(0x05070c, { rough: 0.04, metal: 0.6 });
  const mChrome = chrome();
  const mGold = gold();
  const mMark = metalMat(0xdfe4ec, { rough: 0.4, metal: 0.2 });
  const mRed = metalMat(0xd23a2c, { rough: 0.2, metal: 0.45, emissive: 0x3a0b06, emissiveIntensity: 0.9 });

  // ---------- 机身：蒙皮壳 + 顶盖 + 底盖 ----------
  add(group, cbox(CAM.W, CAM.H, CAM.D, 0.42), mLeather);
  add(group, cbox(CAM.TOP_W, CAM.TOP_H, CAM.TOP_D, 0.22), mTop, 0, CAM.H / 2 + CAM.TOP_H / 2, 0);
  add(group, cbox(CAM.W + 0.2, CAM.BOT_H, CAM.D + 0.15, 0.16), mBot, 0, -CAM.H / 2 - CAM.BOT_H / 2, 0);
  // 手柄：相机右侧（+X）鼓出来的一块蒙皮
  add(group, cbox(1.5, 4.9, 3.3, 0.5), mLeather, 5.35, -0.1, -0.35);

  // ---------- 正面：镜头座 + 红色圆标 ----------
  add(group, cyl(2.85, 0.38, 56), mTop, 0).position.set(CAM.LENS_X, CAM.LENS_Y, CAM.LENS_Z + 0.15);
  add(group, cyl(0.52, 0.18, 32), mRed, 0).position.set(3.6, 1.85, -CAM.D / 2 - 0.04);   // 正面红色圆标
  const ring = new THREE.TorusGeometry(0.6, 0.06, 10, 32);
  add(group, ring, mChrome, 3.6, 1.85, -CAM.D / 2 - 0.05);

  // ---------- 两侧背带环 ----------
  for (const sx of [-1, 1]) {
    const lug = new THREE.TorusGeometry(0.16, 0.045, 10, 24); lug.rotateY(Math.PI / 2);
    add(group, lug, mDial, sx * (CAM.W / 2 + 0.02), 2.25, 0.15);
    const seat = new THREE.CylinderGeometry(0.26, 0.26, 0.12, 20); seat.rotateZ(Math.PI / 2);
    add(group, seat, mDial, sx * (CAM.W / 2 - 0.05), 2.25, 0.15);
  }

  // ---------- 底面：脚架孔 ----------
  const trip = new THREE.CylinderGeometry(0.4, 0.4, 0.12, 24);
  add(group, trip, mChrome, 0, -CAM.H / 2 - CAM.BOT_H - 0.03, 0);

  // ---------- 顶盖：拨盘 / 金色按钮 / 热靴 / 快门钮 / 陀螺仪芯片 ----------
  const TOP_Y = CAM.H / 2 + CAM.TOP_H;              // 顶盖上表面 3.9
  add(group, cyl(0.95, 0.36, 34), mDial, 0).position.set(-4.7, TOP_Y + 0.18, 0.05);      // 主拨盘（滚花）
  add(group, cyl(0.8, 0.07, 34), mDark, 0).position.set(-4.7, TOP_Y + 0.38, 0.05);
  add(group, new THREE.BoxGeometry(0.08, 0.05, 0.5), mMark, -4.7, TOP_Y + 0.42, -0.24);   // 拨盘刻线
  add(group, new THREE.BoxGeometry(0.09, 0.05, 0.2), mRed, -4.7, TOP_Y + 0.42, -0.46);     // 拨盘上的红色指示点
  add(group, cyl(0.4, 0.3, 28), mGold, 0).position.set(-2.95, TOP_Y + 0.15, 0.4);          // 金色按钮
  add(group, cbox(1.55, 0.2, 1.1, 0.05), mChrome, -1.5, TOP_Y + 0.1, 0.05);                // 热靴
  add(group, cbox(1.2, 0.1, 0.82, 0.03), mDark, -1.5, TOP_Y + 0.16, 0.05);
  add(group, cyl(0.72, 0.32, 32), mDial, 0).position.set(0.6, TOP_Y + 0.16, 0.25);          // 副拨盘
  add(group, cyl(0.5, 0.26, 26), mDial, 0).position.set(2.3, TOP_Y + 0.13, 0.2);
  add(group, cyl(0.58, 0.12, 28), mChrome, 0).position.set(4.75, TOP_Y + 0.06, -1.05);      // 快门钮的座
  add(group, cyl(0.42, 0.26, 28), mChrome, 0).position.set(4.75, TOP_Y + 0.23, -1.05);
  // 陀螺仪芯片：一个小方块，顶面发青光
  const gyro = add(group, cbox(1.4, 0.18, 1.4, 0.05), mDark, 3.6, TOP_Y + 0.09, 1.0);
  const gy = add(group, new THREE.PlaneGeometry(1.12, 1.12), glowMat(0x8fe6ff, 0.9), 3.6, TOP_Y + 0.19, 1.0);
  gy.rotation.x = -Math.PI / 2;
  const halo = haloSprite(0x8fe6ff, 0.55); halo.position.set(3.6, TOP_Y + 0.4, 1.0); halo.scale.set(2.9, 2.9, 1);
  group.add(halo);

  // ---------- 镜筒（会反向移动） ----------
  add(lens, cyl(2.0, 4.05, 48), mBarrel, 0, 0, -2.175);
  add(lens, cyl(2.15, 0.95, 40), mDial, 0, 0, -1.9);        // 对焦环（滚花）
  add(lens, cyl(2.12, 0.8, 48), mChrome, 0, 0, -3.6);      // 镜筒前端的银色亮圈
  add(lens, cyl(1.72, 0.5, 40), mDark, 0, 0, -3.95);
  add(lens, cyl(1.58, 0.08, 40), mGlass, 0, 0, -4.25);
  // 方形遮光罩：后面一圈方框法兰（中间空的，镜筒穿过去）+ 前面的四片侧板
  const HW = 5.0, WT = 0.65, HT = 0.5, HD = 1.0, HB = -3.55, HZ = -4.15, PW = 4.7;
  add(lens, cbox(HW, WT, 0.26, 0.06), mHood, 0, (HW - WT) / 2, HB);
  add(lens, cbox(HW, WT, 0.26, 0.06), mHood, 0, -(HW - WT) / 2, HB);
  add(lens, cbox(WT, HW - 2 * WT, 0.26, 0.06), mHood, (HW - WT) / 2, 0, HB);
  add(lens, cbox(WT, HW - 2 * WT, 0.26, 0.06), mHood, -(HW - WT) / 2, 0, HB);
  add(lens, cbox(PW, HT, HD, 0.06), mHood, 0, PW / 2 - HT / 2, HZ);
  add(lens, cbox(PW, HT, HD, 0.06), mHood, 0, -PW / 2 + HT / 2, HZ);
  add(lens, cbox(HT, PW, HD, 0.06), mHood, PW / 2 - HT / 2, 0, HZ);
  add(lens, cbox(HT, PW, HD, 0.06), mHood, -PW / 2 + HT / 2, 0, HZ);

  // ---------- 背面：取景眼罩 + LCD + 按键 ----------
  add(group, cbox(1.15, 0.9, 0.45, 0.12), mDark, -4.9, 2.1, 1.95);       // 眼罩
  add(group, cbox(0.78, 0.56, 0.08, 0.03), mGlass, -4.9, 2.1, 1.78);      // 取景窗玻璃
  add(group, cbox(7.3, 5.05, 0.18, 0.08), mDark, CAM.SCR_X, CAM.SCR_Y, 1.76);  // 屏框
  add(group, cyl(0.5, 0.22, 26), mDial, 4.4, 1.95, 1.86);               // 背面主转盘
  add(group, cyl(0.2, 0.2, 18), mChrome, 4.4, 0.5, 1.85);               // 摇杆
  add(group, cyl(0.22, 0.14, 18), mChrome, 4.4, -0.65, 1.83);
  add(group, cyl(0.22, 0.14, 18), mChrome, 4.4, -1.55, 1.83);
  add(group, cyl(0.3, 0.14, 20), mChrome, 4.4, -2.35, 1.83);

  // ---------- 背面 LCD ----------
  const cv = document.createElement('canvas'); cv.width = VIEW.W; cv.height = VIEW.H;
  const vg = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(CAM.SCR_W, CAM.SCR_H),
    new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  scr.position.set(CAM.SCR_X, CAM.SCR_Y, CAM.SCR_Z); group.add(scr);

  // 每帧重画取景画面：c 是机身的抖动量，画面反向补偿 → 世界坐标里不动
  function paint(c) {
    const W = VIEW.W, H = VIEW.H, cx = W / 2, cy = H / 2, S2P = VIEW.W / CAM.SCR_W;
    vg.setTransform(1, 0, 0, 1, 0, 0); vg.clearRect(0, 0, W, H);
    vg.save();
    vg.translate(cx, cy);
    vg.rotate(c.roll);                                  // 反向横滚
    vg.translate(-c.yaw * VIEW.FOCAL, c.pitch * VIEW.FOCAL);   // 偏航 / 俯仰带来的画面位移
    vg.translate(-c.dx * S2P, c.dy * S2P);              // 机身平移：画面反向移
    vg.translate(-cx, -cy);
    drawScene(vg, W, H);
    vg.restore();
    drawOverlay(vg, W, H);
    tex.needsUpdate = true;
  }
  paint({ roll: 0, pitch: 0, yaw: 0, dx: 0, dy: 0 });

  return {
    group, barrel, lens, gyro,
    paint,
    gyroPos: () => gyro.getWorldPosition(new THREE.Vector3()),
  };
}
