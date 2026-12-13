// 三轴陀螺仪（示意）：深蓝裸片上三组音叉，外面套三个互相垂直的细金环
// 单位 µm。裸片 1000 × 1000 平躺在 x–z 平面（底面 y = 40，顶面 y = 90）；三个环半径 820，环心在原点
// X 环绕 x 轴转 → X 组音叉（在 +x 侧，臂沿 z）绕 x 轴倾斜
// Y 环绕 y 轴转 → Y 组音叉（吊在片子中间，臂沿 x）走椭圆：驱动位移（x）+ 侧向位移（z）
// Z 环绕 z 轴转 → Z 组音叉（在 +z 侧，臂沿 x）绕 z 轴倾斜
import { THREE, grain } from '../core.js';
import { silicon, steel, gold } from '../look.js';
import { plate } from './plate.js';

export const TRI = {
  DIE: 1000, DT: 50, Y0: 40, Y1: 90,      // 裸片：边长、厚度、底面高度、顶面高度
  R: 820, TUBE: 14,                       // 环：半径、线粗
  PX: 330, PZ: 330, PY: 250,              // 三组音叉的位置：x 组在 +x，z 组在 +z，y 组吊在片子中间
  FW: 95, FG: 55, FB: 80, FZ: 300, FT: 16,// 音叉：外半宽、槽半宽、底座长、臂长、厚度
  EX: 120, EZ: 62,                         // y 组椭圆：驱动方向半轴（x）、侧向半轴（z）
};

export function buildTri() {
  const group = new THREE.Group();
  const { DIE, DT, Y0, Y1, R, TUBE, PX, PZ, PY, FW, FG, FB, FZ, FT, EX, EZ } = TRI;
  const AX = new THREE.Vector3(1, 0, 0), AZ = new THREE.Vector3(0, 0, 1), AY = new THREE.Vector3(0, 1, 0);
  // 各组音叉的朝向（绕 y 轴）：x 组臂沿 -z，z 组臂沿 +x。倾斜要叠在朝向上面：直接 setFromAxisAngle 会把朝向覆盖掉，x 组的臂会转到 +z 一侧、随 x 环转进裸片里
  const QYX = new THREE.Quaternion().setFromAxisAngle(AY, Math.PI), QYZ = new THREE.Quaternion().setFromAxisAngle(AY, Math.PI / 2);
  const add = (parent, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  const sq = h => [[-h, -h], [h, -h], [h, h], [-h, h]];

  // ---------- 裸片：哑光深蓝硅，四角焊盘 ----------
  const mDie = silicon({ color: 0x14315f, rough: 0.6, tex: grain(1 / 600) }), mPad = gold({ rough: 0.5, color: 0xa87c2e });
  add(group, plate(sq(DIE / 2), DT, [], 3), mDie, 0, Y0, 0);
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) add(group, plate(sq(55), 3, [], 1), mPad, x * 420, Y1, z * 420);

  // ---------- 三个万向环：细金环 + 环上的标记珠（环一转，珠子绕着环跑） ----------
  const mRing = { x: gold({ emissive: 0xffa42a }), y: gold({ emissive: 0xffa42a }), z: gold({ emissive: 0xffa42a }) };
  const mBead = { x: gold({ emissive: 0xffa42a, rough: 0.1 }), y: gold({ emissive: 0xffa42a, rough: 0.1 }), z: gold({ emissive: 0xffa42a, rough: 0.1 }) };
  const mkRing = (ax, mat, beadMat, beadPos) => {
    const g = new THREE.Group();
    const geo = new THREE.TorusGeometry(R, TUBE, 14, 128);
    if (ax === 'x') geo.rotateY(Math.PI / 2);      // 环面在 y–z 平面
    if (ax === 'y') geo.rotateX(Math.PI / 2);      // 环面在 x–z 平面
    add(g, geo, mat);
    add(g, new THREE.SphereGeometry(30, 20, 14), beadMat, beadPos[0], beadPos[1], beadPos[2]);
    return g;
  };
  const rings = {
    x: mkRing('x', mRing.x, mBead.x, [0, R, 0]),
    y: mkRing('y', mRing.y, mBead.y, [R, 0, 0]),
    z: mkRing('z', mRing.z, mBead.z, [-R, 0, 0]),
  };
  group.add(rings.x, rings.y, rings.z);

  // ---------- 三组音叉：两根悬空的硅臂 + 底座，立在柱子上的小转轴 ----------
  const mFork = {
    x: silicon({ color: 0x4279cc, rough: 0.52, envMapIntensity: 0.85, emissive: 0xffa42a }),
    y: silicon({ color: 0x4279cc, rough: 0.52, envMapIntensity: 0.85, emissive: 0xffa42a }),
    z: silicon({ color: 0x4279cc, rough: 0.52, envMapIntensity: 0.85, emissive: 0xffa42a }),
  };
  const C_BLUE = new THREE.Color(0x4279cc), C_GOLD = new THREE.Color(0xe0a83c);
  const TX = (FW + FG) / 2;
  const fpts = [[-FW, -FB], [FW, -FB], [FW, 0], [FG, 0], [FG, FZ], [-FG, FZ], [-FG, 0], [-FW, 0]];   // 音叉轮廓（u 形）
  const fholes = [[-TX, 120, 10], [TX, 120, 10], [-TX, 215, 10], [TX, 215, 10]];                    // 释放孔
  const mkFork = (mat, x, y, z, ry) => {
    const g = new THREE.Group();
    g.position.set(x, y, z); g.rotation.y = ry;   // 局部 +z 是臂的方向
    add(g, plate(fpts, FT, fholes, 1.4), mat);
    return g;
  };
  const forks = {
    x: mkFork(mFork.x, PX, Y1 + 60, 0, Math.PI),            // 臂沿 -z
    y: mkFork(mFork.y, 0, PY, 0, -Math.PI / 2),             // 臂沿 -x
    z: mkFork(mFork.z, 0, Y1 + 60, PZ, Math.PI / 2),         // 臂沿 +x
  };
  group.add(forks.x, forks.y, forks.z);
  const mSteel = steel({ rough: 0.3 });
  const post = (x, z, h, r) => add(group, new THREE.CylinderGeometry(r, r * 1.12, h, 24), mSteel, x, Y1 + h / 2, z);
  post(PX, 0, 60, 44);
  post(0, PZ, 60, 44);
  post(0, 0, PY - Y1, 38);

  // ---------- y 组的椭圆轨迹（贴着臂尖的一圈细金线 + 走在上面的亮点） ----------
  const mEll = new THREE.MeshBasicMaterial({ color: 0xf0cf8a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const ell = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 96), mEll);
  ell.geometry.rotateX(Math.PI / 2);
  ell.scale.set(EX, 1, EZ);
  ell.position.set(-FZ, PY + 22, 0);    // 中心在 y 组音叉臂尖的静止位置（抬到臂上方，免得被臂挡住）
  group.add(ell);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(14, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff0c0, toneMapped: false }));
  group.add(dot);

  // set：ax/ay/az 是三个环的角度；vib 是音叉自身的小幅振动；ex/ez 是 y 组的椭圆位移；gx/gy/gz 是发光程度
  function set(s) {
    rings.x.rotation.x = s.ax; rings.y.rotation.y = s.ay; rings.z.rotation.z = s.az;
    forks.x.quaternion.setFromAxisAngle(AX, s.ax + s.vib).multiply(QYX);   // x 组跟着 x 环倾斜（臂沿 -z，抬高）
    forks.z.quaternion.setFromAxisAngle(AZ, s.az + s.vib).multiply(QYZ);   // z 组跟着 z 环倾斜（臂沿 +x，抬高）
    forks.y.position.set(s.ex, PY, s.ez);
    mFork.x.color.copy(C_BLUE).lerp(C_GOLD, s.gx);
    mFork.y.color.copy(C_BLUE).lerp(C_GOLD, s.gy);
    mFork.z.color.copy(C_BLUE).lerp(C_GOLD, s.gz);
    mFork.x.emissiveIntensity = 0.3 * s.gx;
    mFork.y.emissiveIntensity = 0.3 * s.gy;
    mFork.z.emissiveIntensity = 0.3 * s.gz;
    mRing.x.emissiveIntensity = 0.1 * s.gx;
    mRing.y.emissiveIntensity = 0.1 * s.gy;
    mRing.z.emissiveIntensity = 0.1 * s.gz;
    mBead.x.emissiveIntensity = 0.25 + 0.9 * s.gx;
    mBead.y.emissiveIntensity = 0.25 + 0.9 * s.gy;
    mBead.z.emissiveIntensity = 0.25 + 0.9 * s.gz;
    mEll.opacity = 0.6 * s.ell * s.ellFade;
    ell.visible = dot.visible = s.ell > 0.01;
    dot.position.set(-FZ + s.ex, PY + 22, s.ez);
  }
  set({ ax: 0, ay: 0, az: 0, vib: 0, ex: 0, ez: 0, gx: 0, gy: 0, gz: 0, ell: 0, ellFade: 1 });
  return { group, rings, forks, set };
}
