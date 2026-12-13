// 四旋翼无人机（单位约 0.25 m，示意）：x 向右、y 向上、z 朝向镜头（机头朝 +z，前灯绿、后灯红）。倾斜 = 绕 z 轴转（横滚）
// 上一部自带灯光、网格地板和雾；现在只留模型本身，场景、主光和地板由镜头按新观感搭（见 shots/s_drone.js）
import { THREE, V, canvasTex, RoundedBoxGeometry, haloSprite } from '../core.js';

export const DR = { MX: 1.5, MZ: 1.2, FLOOR: -2.3 };
const phys = (color, metalness, roughness) => new THREE.MeshPhysicalMaterial({ color, metalness, roughness, clearcoat: 0.5, clearcoatRoughness: 0.3 });

export function buildDrone() {
  const P = { group: new THREE.Group() }, g = P.group;
  const mBody = phys(0x2b3038, 0.55, 0.38), mShell = phys(0x4a5564, 0.5, 0.3), mArm = phys(0x1b1e24, 0.6, 0.45), mMotor = phys(0x9aa0a9, 0.9, 0.26), mDark = phys(0x0b0c0f, 0.3, 0.35);
  const add = (geo, mat, x, y, z, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  const strut = (mat, a, b, w, h) => { const d = b.clone().sub(a), m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d.length()), mat); m.position.copy(a).addScaledVector(d, 0.5); m.lookAt(b); m.castShadow = true; g.add(m); return m; };
  // 机身、顶壳、电池、云台相机
  add(new RoundedBoxGeometry(1.5, 0.4, 0.92, 4, 0.13), mBody, 0, 0, 0);
  add(new RoundedBoxGeometry(1.04, 0.24, 0.72, 4, 0.1), mShell, -0.04, 0.22, 0);
  add(new RoundedBoxGeometry(0.6, 0.13, 0.4, 2, 0.04), mDark, -0.2, 0.38, 0);
  add(new THREE.SphereGeometry(0.17, 28, 20), mDark, 0.1, -0.3, 0.5);
  add(new THREE.CylinderGeometry(0.09, 0.09, 0.1, 24), phys(0x1a2a44, 0.6, 0.1), 0.1, -0.3, 0.63).rotation.x = Math.PI / 2;
  // 桨盘贴图：旋翼转起来的一团模糊
  const propTex = canvasTex(256, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h); c.translate(w / 2, h / 2);
    const cg = c.createConicGradient(0, 0, 0);
    for (let i = 0; i <= 8; i++) cg.addColorStop(i / 8, i % 2 ? 'rgba(210,230,255,0.34)' : 'rgba(210,230,255,0.07)');
    c.fillStyle = cg; c.beginPath(); c.arc(0, 0, 126, 0, 7); c.fill();
    c.globalCompositeOperation = 'destination-in';
    const rg = c.createRadialGradient(0, 0, 6, 0, 0, 126); rg.addColorStop(0, 'rgba(0,0,0,0)'); rg.addColorStop(0.14, 'rgba(0,0,0,1)'); rg.addColorStop(0.8, 'rgba(0,0,0,0.85)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = rg; c.fillRect(-128, -128, 256, 256);
  });
  const mBlade = new THREE.MeshBasicMaterial({ color: 0x0c0e12, transparent: true, opacity: 0.3, depthWrite: false });
  P.props = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const m = V(sx * DR.MX, 0.08, sz * DR.MZ);
    strut(mArm, V(sx * 0.55, 0.0, sz * 0.3), m, 0.16, 0.1);
    add(new THREE.CylinderGeometry(0.2, 0.2, 0.28, 28), mMotor, m.x, 0.2, m.z);
    add(new THREE.CylinderGeometry(0.15, 0.17, 0.1, 28), mDark, m.x, 0.39, m.z);
    const hub = new THREE.Group(); hub.position.set(m.x, 0.5, m.z); g.add(hub);
    add(new THREE.BoxGeometry(1.5, 0.014, 0.13), mBlade, 0, 0, 0, hub);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.78, 48), new THREE.MeshBasicMaterial({ map: propTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, opacity: 0.7 }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.02; hub.add(disc);
    const col = sz > 0 ? 0x7dffb0 : 0xff5a4a;   // 前灯绿、后灯红
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshBasicMaterial({ color: col, toneMapped: false })); led.position.set(m.x, -0.03, m.z); g.add(led);
    const hs = haloSprite(col, 0.7); hs.scale.setScalar(0.55); hs.position.copy(led.position); g.add(hs);
    P.props.push({ hub, disc, sx, dir: sx * sz });
  }
  // 起落架
  for (const s of [-1, 1]) { strut(mArm, V(0.38, -0.18, s * 0.3), V(0.5, -0.86, s * 0.66), 0.06, 0.06); strut(mArm, V(-0.38, -0.18, s * 0.3), V(-0.5, -0.86, s * 0.66), 0.06, 0.06); add(new THREE.BoxGeometry(1.5, 0.06, 0.07), mArm, 0, -0.88, s * 0.66); }
  // 陀螺仪芯片标记：顶面发青光的一小块 + 光晕
  P.chip = add(new THREE.BoxGeometry(0.2, 0.05, 0.2), new THREE.MeshBasicMaterial({ color: 0x8fe6ff, toneMapped: false }), 0.3, 0.345, 0);
  P.glow = haloSprite(0x5fd0ff, 0.5); P.glow.scale.setScalar(0.9); P.glow.position.set(0.3, 0.4, 0); P.glow.material.depthTest = false; P.glow.renderOrder = 10; g.add(P.glow);

  // roll：横滚角（弧度，右倾为正）；dx / dy：位置；pwL / pwR：左右电机功率 0–1（桨盘越亮越快）
  P.set = ({ roll, dx, dy, t, pwL, pwR, glow }) => {
    g.position.set(dx, dy, 0); g.rotation.z = -roll;
    for (const p of P.props) { const pw = p.sx < 0 ? pwL : pwR; p.hub.rotation.y = p.dir * (t * 9.5 + (p.sx > 0 ? 1.3 : 0)); p.disc.rotation.z = p.hub.rotation.y * 0.37; p.disc.material.opacity = 0.45 + 0.5 * pw; }
    P.glow.material.opacity = glow;
  };
  return P;
}
