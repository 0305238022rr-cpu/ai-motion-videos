// 三轴加速度计的裸片（单位 µm）：X、Y 两个梳齿式结构（和原理段是同一个结构），Z 一个跷跷板式结构
// 三个结构从左到右排成一排：X 的质量块沿 x 方向动，Y 的沿 z 方向动，Z 的跷跷板绕扭梁转动。
import { THREE, V, newScene, STUDIO, metalMat, grain, chamferBox, ALL, canvasTex, rng } from '../core.js';
import { buildMems } from './mems.js';

export const AX = { X: -530, Y: 90, Z: 700 };   // 三个结构中心的 x
// 材质和 models/mems.js 是同一套（去掉清漆层，靠摄影棚环境反射）
const phys = (color, metalness, roughness, emissive = 0x000000, tex = null) => metalMat(color, { metal: metalness, rough: roughness, emissive, tex });
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
// f：哪些面的棱要倒角（见 core.js 的 chamferBox）
function box(parent, mat, x0, x1, y0, y1, z0, z1, f) {
  const m = new THREE.Mesh(f ? chamferBox(Math.min(x0, x1), Math.max(x0, x1), y0, y1, Math.min(z0, z1), Math.max(z0, z1), Math.min(1.2, Math.min(Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0)) * 0.25), f) : new THREE.BoxGeometry(Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0)), mat);
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
}

export function buildAxes() {
  const S = newScene(1, STUDIO), P = { S };
  // 裸片
  const die = new THREE.Mesh(new THREE.BoxGeometry(2040, 160, 980), phys(0x28303b, 0.9, 0.24, 0x000000, grain(4))); die.position.set(-10, -80, 0); die.receiveShadow = true; S.add(die);
  const tex = canvasTex(2048, 984, (g, w, h) => {
    const s = w / 2040, X = x => (x + 1030) * s, Z = z => (z + 490) * s, r = rng(19);
    g.fillStyle = '#28303b'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(120,140,170,0.10)' : 'rgba(0,0,0,0.14)'; g.fillRect(r() * w, r() * h, 2 + r() * 3, 2 + r() * 3); }
    const pit = (x0, x1, z0, z1) => { g.fillStyle = '#141920'; g.beginPath(); g.roundRect(X(x0), Z(z0), (x1 - x0) * s, (z1 - z0) * s, 26); g.fill(); g.strokeStyle = 'rgba(150,185,230,0.28)'; g.lineWidth = 3; g.stroke(); };
    pit(AX.X - 372, AX.X + 372, -216, 216); pit(AX.Y - 216, AX.Y + 216, -372, 372); pit(AX.Z - 200, AX.Z + 150, -150, 150);   // 结构下方的腐蚀坑
    // 金线：每个焊盘一条，从焊盘一直走到器件的电极条 / 锚点上，末端压在部件下面（看不到断口）；远侧的端子接到上边一排焊盘
    g.lineCap = 'round'; g.lineJoin = 'round';
    const trace = pts => { g.beginPath(); pts.forEach(([x, z], i) => i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))); g.stroke(); };
    const wire = (pts, cx, cz) => {
      for (const [w, col] of [[14, 'rgba(0,0,0,0.5)'], [9, '#cda65a'], [3, 'rgba(255,236,180,0.85)']]) { g.strokeStyle = col; g.lineWidth = w; trace(pts); }
      if (cx !== undefined) { g.fillStyle = '#d8b060'; g.beginPath(); g.roundRect(X(cx - 10), Z(cz - 10), 20 * s, 20 * s, 4); g.fill(); }   // 接触点
    };
    const PZ = 410;
    wire([[-860, PZ], [-860, 115]], -860, 115);                                                    // X：左电极条
    wire([[-620, PZ], [-620, 300], [-470, 240], [-470, 113], [-501, 113]], -501, 113);             // X：下锚点
    wire([[-380, PZ], [-380, 300], [-199, 250], [-199, 115]], -199, 115);                          // X：右电极条
    wire([[-620, -PZ], [-620, -300], [-470, -240], [-470, -113], [-501, -113]], -501, -113);       // X：上锚点
    wire([[-142, PZ], [-142, -60], [-23, -60], [-23, -29]], -23, -29);                             // Y：左锚点
    wire([[90, PZ], [90, 346]], 90, 346);                                                          // Y：下电极条
    wire([[330, PZ], [330, -60], [203, -60], [203, -29]], 203, -29);                               // Y：右锚点
    wire([[90, -PZ], [90, -346]], 90, -346);                                                       // Y：上电极条
    wire([[480, PZ], [480, 300], [600, 230], [600, 60]]);                                          // Z：左电极（在跷跷板下面）
    wire([[640, PZ], [640, 300], [740, 250], [740, 137]], 740, 137);                               // Z：下锚点
    wire([[800, PZ], [800, 60]]);                                                                  // Z：右电极
    wire([[740, -PZ], [740, -137]], 740, -137);                                                    // Z：上锚点
    g.fillStyle = '#d8b060'; for (const [x, z] of [[-860, PZ], [-620, PZ], [-380, PZ], [-142, PZ], [90, PZ], [330, PZ], [480, PZ], [640, PZ], [800, PZ], [-620, -PZ - 60], [90, -PZ - 60], [740, -PZ - 60]]) { g.beginPath(); g.roundRect(X(x - 30), Z(z), 60 * s, 60 * s, 6); g.fill(); }
  });
  const topM = phys(0xffffff, 0.6, 0.26, 0x000000, grain(4)); topM.map = tex;   // setValues 没有返回值，不能直接当材质用
const top = new THREE.Mesh(new THREE.PlaneGeometry(2040, 980), topM); top.rotation.x = -Math.PI / 2; top.position.set(-10, 0.4, 0); top.receiveShadow = true; S.add(top);
  // X、Y：梳齿式
  P.mx = buildMems(); P.mx.group.position.set(AX.X, 0, 0); S.add(P.mx.group);
  P.my = buildMems(); P.my.group.position.set(AX.Y, 0, 0); P.my.group.rotation.y = Math.PI / 2; S.add(P.my.group);
  // Z：跷跷板。板的重心偏在支点左边（左边比右边长），所以竖直方向的加速度会让它倾斜
  const zg = new THREE.Group(); zg.position.set(AX.Z, 0, 0); S.add(zg);
  const GT = grain();
  const mFix = phys(0x8a93a0, 1, 0.28, 0x000000, GT), mMass = phys(0x56657a, 1, 0.32, 0xd9a441, GT), mBeam = phys(0xb89a5a, 1, 0.24, 0xe0a83a);
  const mEl = phys(0xc9a25a, 1, 0.28, 0xffb040, GT), mEr = phys(0xc9a25a, 1, 0.28, 0xffb040, GT);
  const PX = 40, PY = 35;   // 支点位置
  for (const s of [-1, 1]) { box(zg, mFix, PX - 14, PX + 14, 0, 44, s * 115, s * 137, ALL); box(zg, mBeam, PX - 3, PX + 3, PY - 4, PY + 4, s * 75, s * 115); }
  box(zg, mEl, -160, -10, 0, 3, -60, 60, ALL); box(zg, mEr, 55, 105, 0, 3, -60, 60, ALL);
  P.zp = new THREE.Group(); P.zp.position.set(PX, PY, 0); zg.add(P.zp);
  const sh = new THREE.Shape(); sh.moveTo(-210, -75); sh.lineTo(70, -75); sh.lineTo(70, 75); sh.lineTo(-210, 75); sh.closePath();
  for (const cx of [-180, -140, -100, -60, -20]) for (const cz of [-50, 0, 50]) { const h = new THREE.Path(); h.moveTo(cx - 6, cz - 6); h.lineTo(cx - 6, cz + 6); h.lineTo(cx + 6, cz + 6); h.lineTo(cx + 6, cz - 6); h.closePath(); sh.holes.push(h); }
  const pg = new THREE.ExtrudeGeometry(sh, { depth: 16.8, bevelEnabled: true, bevelThickness: 0.6, bevelSize: 0.6, bevelOffset: -0.6, bevelSegments: 1 }); pg.rotateX(-Math.PI / 2); pg.translate(0, 0.6, 0);
  const plate = new THREE.Mesh(pg, mMass); plate.position.y = -9; plate.castShadow = plate.receiveShadow = true; P.zp.add(plate);
  // 加速度箭头：平躺在片子上（Z 的竖起来），长度和方向随加速度变化
  const ash = new THREE.Shape(); ash.moveTo(0, -15); ash.lineTo(150, -15); ash.lineTo(150, -42); ash.lineTo(230, 0); ash.lineTo(150, 42); ash.lineTo(150, 15); ash.lineTo(0, 15); ash.closePath();
  const ag = new THREE.ExtrudeGeometry(ash, { depth: 3, bevelEnabled: false }); ag.rotateX(-Math.PI / 2);
  const arrow = () => { const m = new THREE.Mesh(ag, new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); S.add(m); return m; };
  P.ax = arrow(); P.ay = arrow(); P.ay.rotation.y = -Math.PI / 2; P.az = arrow(); P.az.rotation.z = Math.PI / 2;

  const key = new THREE.DirectionalLight(0xffffff, 2.0); key.position.set(-900, 2200, 1300); key.castShadow = true; key.shadow.mapSize.set(4096, 4096); key.shadow.bias = -0.0005; key.shadow.normalBias = 1.5; key.shadow.radius = 3;
  Object.assign(key.shadow.camera, { left: -1300, right: 1300, top: 900, bottom: -900, near: 500, far: 6000 }); key.shadow.camera.updateProjectionMatrix(); S.add(key, key.target);
  const rim = new THREE.DirectionalLight(0x8fb8ff, 1.0); rim.position.set(1200, 700, -1400); S.add(rim);
  S.add(new THREE.HemisphereLight(0xaab8d0, 0x101216, 0.3));

  // ax / ay / az：三个方向的加速度（g）。质量块滞后于加速度（画面位移放大）
  P.set = (ax, ay, az) => {
    const pw = 0.3 + 0.7 * Math.max(Math.abs(ax), Math.abs(ay), Math.abs(az)), DX = 9;
    P.mx.set(-DX * ax, clamp(ax), clamp(-ax), pw); P.my.set(-DX * ay, clamp(ay), clamp(-ay), pw);
    P.zp.rotation.z = 0.085 * az; mEl.emissiveIntensity = 0.25 + 1.4 * clamp(az); mEr.emissiveIntensity = 0.25 + 1.4 * clamp(-az);
    mMass.emissiveIntensity = 0.1 * pw; mBeam.emissiveIntensity = 0.6 * pw;
    const up = (m, a) => { m.visible = Math.abs(a) > 0.02; m.material.opacity = 0.95 * clamp(Math.abs(a) * 4); m.scale.x = a; };
    up(P.ax, ax); P.ax.position.set(AX.X - 115 * ax, 1, -262);
    up(P.ay, ay); P.ay.position.set(AX.Y + 262, 1, -115 * ay);
    up(P.az, az); P.az.position.set(AX.Z + 190, 40 - 115 * az, 0);
  };
  P.set(0, 0, 0);
  return P;
}
