// 电流传感器（示意）：一根铜母排穿过带气隙的铁氧体磁芯，霍尔芯片立在气隙里，芯片的厚度方向对着气隙里的磁场方向。
// 磁芯把母排周围的磁场聚到气隙里；被测电流和芯片不接触。结构示意：尺寸按看得清调整过。
import { THREE, V, chamferBox, ALL, rng, clamp, sm } from '../core.js';
import { copper, tin, ferrite, packageBlack, gold, fieldLineMat, ribbonGeo, glowPoints, ENV1 } from '../look.js';
import { buildChip } from './chip.js';

export const CS = { YB: 5.1, RO: 4.6, RI: 2.4, DX: 2.6, GAP: 2.0, LEN: 14, BW: 2.2, BT: 0.7, YC: 9.4 };   // YC：芯片中心的高度（霍尔片在气隙的上半截，芯片上沿露出磁芯顶面）
const box = (group, x0, x1, y0, y1, z0, z1, mat, c = 0.004) => { const m = new THREE.Mesh(chamferBox(x0, x1, y0, y1, z0, z1, c, ALL), mat); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); group.add(m); return m; };

// 磁芯：带一个槽口（气隙，在正上方）的圆环，截面是矩形；圆环的轴沿 x
function coreGeo() {
  const { RO, RI, GAP, DX, YB } = CS, g = GAP / 2, a0 = Math.asin(g / RO), a1 = Math.asin(g / RI), P = Math.PI / 2, bev = 0.06;
  const sh = new THREE.Shape();
  sh.absarc(0, 0, RO, P + a0, P - a0 + 2 * Math.PI, false);   // 外圆：从槽口一侧绕一圈到另一侧
  sh.absarc(0, 0, RI, P + a1, P - a1 + 2 * Math.PI, true);    // 内圆：反方向绕回来
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: DX - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: 1, curveSegments: 96 });
  geo.rotateY(Math.PI / 2); geo.translate(-DX / 2 + bev, YB, 0);   // 拉伸方向转到 x；形状的上下转到 y
  return geo;
}

export function buildCurrentSense() {
  const { YB, RO, DX, LEN, BW, BT, YC } = CS, group = new THREE.Group();
  // ---- 底座 + 磁芯 ----
  const base = box(group, -1.8, 1.8, 0, 0.9, -3.4, 3.4, packageBlack({ roughness: 0.7 }), 0.08); base.castShadow = base.receiveShadow = true;
  const core = new THREE.Mesh(coreGeo(), ferrite({ color: 0x5a5e66, roughness: 0.75 })); core.castShadow = core.receiveShadow = true; group.add(core);
  // ---- 铜母排：沿 x 穿过磁芯，两端各一个镀锡螺栓 ----
  // 母排顶面整条都反到柔光箱：压住环境反射（要先指定 envMap，envMapIntensity 才生效），不然正对柔光箱的那一块会烧白
  const bm = copper({ rough: 0.5 }); bm.envMap = ENV1; bm.envMapIntensity = 0.3;
  const bar = box(group, -LEN / 2, LEN / 2, YB - BT / 2, YB + BT / 2, -BW / 2, BW / 2, bm, 0.06); bar.castShadow = true;
  for (const sx of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.07, 40), tin()); w.position.set(sx * 6.0, YB + BT / 2 + 0.035, 0); w.castShadow = true; group.add(w);
    const hd = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.28, 6), tin({ color: 0xb9bfc7, rough: 0.42 })); hd.position.set(sx * 6.0, YB + BT / 2 + 0.21, 0); hd.castShadow = true; group.add(hd);
  }
  // ---- 气隙里的霍尔芯片：竖着立在小电路板上；1、2 脚朝上，3 脚朝下 ----
  const chip = buildChip(); chip.group.rotation.x = Math.PI / 2; chip.group.position.set(0, YC, -0.6); group.add(chip.group);   // 芯片厚度（本地 y）转到世界 z，脚底贴着电路板
  const pcb = box(group, -2.1, 2.1, 7.9, 11.3, -0.95, -0.7, new THREE.MeshStandardMaterial({ color: 0x1f6b55, roughness: 0.6, metalness: 0.2 }), 0.02); pcb.castShadow = true;
  const gm = gold({ emissive: 0xffb43a, emissiveIntensity: 0.1 }), zp = -0.7, yb = 10.9, yt = 11.3;   // yb / yt：接插件的底和顶
  for (const [x, y] of [[-0.95, YC + 1.09], [0.95, YC + 1.09], [0, YC - 1.09]]) box(group, x - 0.27, x + 0.27, y - 0.23, y + 0.23, zp, zp + 0.014, gm, 0.003);   // 三个焊盘
  box(group, -0.98, -0.92, yb, YC + 1.09, zp, zp + 0.01, gm); box(group, 0.92, 0.98, yb, YC + 1.09, zp, zp + 0.01, gm);                  // 1、2 脚往上走到接插件
  box(group, 0, 1.53, YC - 1.12, YC - 1.06, zp, zp + 0.01, gm); box(group, 1.47, 1.53, YC - 1.12, yb + 0.23, zp, zp + 0.01, gm); box(group, 1.47, 1.62, yb + 0.17, yb + 0.23, zp, zp + 0.01, gm);   // 3 脚绕到右边再上去
  box(group, -1.6, 1.6, yb, yt, zp, -0.3, packageBlack(), 0.03);                                                                         // 接插件
  for (const x of [-0.95, 0, 0.95]) box(group, x - 0.08, x + 0.08, yb + 0.12, yb + 0.28, -0.3, 0.2, tin(), 0.02);
  // ---- 磁感线：绕着母排的三个圈，画在磁芯朝镜头那一面的前面；电流沿 +x 时，磁场从磁芯顶上往前（+z）绕 ----
  const xf = DX / 2 + 0.05;
  const loops = [2.95, 3.5, 4.05].map((r, i) => {
    const pts = []; for (let k = 0; k <= 240; k++) { const a = k / 240 * Math.PI * 2; pts.push(V(xf, YB + r * Math.cos(a), r * Math.sin(a))); }
    const m = fieldLineMat({ width: 6, pulses: 3, speed: 0.3 }); m.uniforms.uT = { value: 0 };   // 流动相位自己积分：电流越大流得越快
    const mesh = new THREE.Mesh(ribbonGeo(pts, i * 0.37), m); mesh.frustumCulled = false; mesh.renderOrder = 3; group.add(mesh); return m;
  });
  // ---- 母排上的电子：金色光点，漂移方向和电流方向相反；电流越大漂得越快 ----
  const NE = 120, E = glowPoints(NE, { size: 0.4, col: 0xffc24a }); group.add(E.pts);
  const r = rng(311), ex = [], ez = [], ey = [];
  for (let i = 0; i < NE; i++) { ex.push((i + r()) / NE * LEN); ez.push((r() - 0.5) * (BW - 0.5)); ey.push(r() * 0.05); }
  return {
    group, chip, bar, core, YB, BT,
    // I：被测电流（A）；drift：电子漂移走过的路程（sim.js 的 curDrift）；t：时间（秒）
    set({ I, drift, t }) {
      const k = clamp(I / 100, 0, 1);
      for (const m of loops) { m.uniforms.uA.value = 0.95 * Math.pow(clamp(I / 120), 0.7); m.uniforms.uFlow.value = 1; m.uniforms.uT.value = 0.25 * t + 0.12 * drift; }
      for (let i = 0; i < NE; i++) {
        const s = (((ex[i] - drift) % LEN) + LEN) % LEN;
        E.set(i, s - LEN / 2, YB + BT / 2 + 0.05 + ey[i], ez[i], sm(0, 0.8, s) * (1 - sm(LEN - 0.8, LEN, s)) * (0.5 + 0.5 * k));
      }
      E.flush();
    },
  };
}
