// 晶圆和中心那颗正在做的裸片（示意）：晶圆（镜面硅片 + 划片道网格）、裸片（光刻胶图案 → 刻蚀 → 释放 → 真空封装）
// 单位 µm。晶圆顶面在 y = 0；结构做在顶面以下 THW（音叉厚度 + 牺牲层厚度）这一层里，刻蚀就是把这一层场硅去掉
import { THREE, cbox, ALL, grain, metalMat, canvasTex, rng } from '../core.js';
import { silicon, gold } from '../look.js';
import { plate } from './plate.js';
import { buildFork, FORK } from './fork.js';

export const WAF = { R: 50000, T: 525, PITCH: 2000, STREET: 60, LIFT: 16, DIE: 1940, RINGX: 390, RINGZ: 470, RINGW: 26, RINGH: 5 };
export const THW = FORK.T + WAF.LIFT;   // 38

// 音叉在裸片上的 footprint（俯视，白色 = 有结构），给光刻胶图案当遮罩。尺寸直接取 fork.js 的同一套数
function footprintMask() {
  const N = 2048, k = N / 2000, X = x => (x + 1000) * k, Z = z => (z + 1000) * k;
  return canvasTex(N, N, g => {
    g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.fillStyle = '#fff';
    const R = (x0, x1, z0, z1) => g.fillRect(X(Math.min(x0, x1)), Z(Math.min(z0, z1)), Math.abs(x1 - x0) * k, Math.abs(z1 - z0) * k);
    const { XC, TW, Z0, Z1, DZ, DH, DB, DP, DW, DN, SP, SW, SN, SZ0, SZ1, FZ, FB, SPR } = FORK;
    const zm0 = DZ - DH, zm1 = DZ + DH, d0 = 7, dN = d0 + DP * (DN - 1);
    for (const sx of [-1, 1]) {
      const xc = sx * XC, hw = TW / 2, xe = xc + sx * hw;
      R(xc - hw, xc + hw, Z0, Z1);
      R(xe - sx * 3, xe + sx * (dN + 3), zm0 - DB, zm0);
      for (let i = 0; i < DN; i++) { const x = xe + sx * (d0 + DP * i); R(x - DW / 2, x + DW / 2, zm0 - 2, zm1 - 6); }
      for (let i = 0; i < DN - 1; i++) { const x = xe + sx * (d0 + DP / 2 + DP * i); R(x - DW / 2, x + DW / 2, zm0 + 6, zm1 + 2); }
      R(xe + sx * (d0 + DP / 2 - 6), xe + sx * (dN + 9), zm1, zm1 + DB);
      for (let i = 0; i < SN; i++) { const x = xc + (i - (SN - 1) / 2) * SP; R(x - SW / 2, x + SW / 2, SZ0, Z0 + 3); }
      for (let i = 0; i < SN - 1; i++) { const x = xc + (i - (SN - 2) / 2) * SP; R(x - SW / 2, x + SW / 2, FZ - 2, SZ1); }
      R(xc - SN * SP / 2 + 4, xc + SN * SP / 2 - 4, FZ - FB, FZ);
      for (const [zl, ze] of SPR) { R(xe, xe + sx * 23, zl - 3, zl + 3); R(xe + sx * 17, xe + sx * 63, ze - 3, ze + 3); R(xe + sx * 60, xe + sx * 75, zl - 3, zl + 3); R(xe + sx * 73, xe + sx * 113, zl - 20, zl + 20); }
    }
    g.beginPath(); [[-155, 206], [155, 206], [155, 270], [25, 270], [25, 315], [-25, 315], [-25, 270], [-155, 270]].forEach(([x, z], i) => i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))); g.closePath(); g.fill();
    R(-45, 45, 315, 375);
  }, false);
}

export function buildDie() {
  const g = new THREE.Group(), { LIFT, DIE, RINGX, RINGZ, RINGW, RINGH } = WAF, TH = THW, H0 = TH - 0.6;
  // 场硅：刻蚀前顶面在 y = -0.6（比音叉顶面低一点，免得和光刻胶图案抢同一个平面），刻蚀时顶面降到 -TH
  const field = new THREE.Mesh(cbox(DIE, H0, DIE, 0, {}), silicon()); field.receiveShadow = true; g.add(field);
  const fork = buildFork({ lift: LIFT }); fork.group.position.y = -TH; g.add(fork.group);
  // 牺牲层：垫在硅臂、驱动梳齿的活动部分、检测梳齿的活动齿下面；释放时从上面往下溶掉
  const mSac = new THREE.MeshPhysicalMaterial({ color: 0xa9bfe6, metalness: 0.1, roughness: 0.55, emissive: 0x8fe6ff, emissiveIntensity: 0 });
  const sac = new THREE.Group(); sac.position.y = -TH; g.add(sac);
  const sbox = (x0, x1, z0, z1) => { const m = new THREE.Mesh(cbox(Math.abs(x1 - x0), LIFT, Math.abs(z1 - z0), 0, {}), mSac); m.position.set((x0 + x1) / 2, LIFT / 2, (z0 + z1) / 2); m.receiveShadow = true; sac.add(m); };
  for (const sx of [-1, 1]) {
    const xc = sx * FORK.XC, hw = FORK.TW / 2, xe = xc + sx * hw, zm0 = FORK.DZ - FORK.DH, zm1 = FORK.DZ + FORK.DH;
    sbox(xc - hw, xc + hw, FORK.Z0, FORK.Z1);
    sbox(xe - sx * 3, xe + sx * (7 + FORK.DP * (FORK.DN - 1) + 3), zm0 - FORK.DB, zm1 - 6);
    sbox(xc - FORK.SN * FORK.SP / 2, xc + FORK.SN * FORK.SP / 2, FORK.SZ0, FORK.Z0 + 3);
  }
  // 金密封圈：刻蚀后露出来，盖板落在它上面
  const mRing = gold({ emissive: 0xffb040 });
  const ring = new THREE.Mesh(plate([[-RINGX, -RINGZ], [RINGX, -RINGZ], [RINGX, RINGZ], [-RINGX, RINGZ]], RINGH, [[0, 0, RINGX - RINGW, RINGZ - RINGW]], 1.2), mRing); ring.position.y = -TH; g.add(ring);
  // 光刻胶图案：平面 + 遮罩，裁剪面跟着紫外光带走（只露出扫过的部分）
  const clip = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);   // 保留 x ≤ 常数 的部分
  const mPat = new THREE.MeshPhysicalMaterial({ color: 0xffc56e, metalness: 0.2, roughness: 0.5, emissive: 0xff9a2a, emissiveIntensity: 0.22, alphaMap: footprintMask(), alphaTest: 0.5, transparent: true, clippingPlanes: [clip] });
  const pat = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), mPat); pat.rotation.x = -Math.PI / 2; pat.position.y = 0.35; g.add(pat);
  // 紫外光带：一道竖着的紫色光幕 + 落在硅面上的一条亮线
  const add = (o) => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, ...o });
  const mBand = add({ map: canvasTex(8, 256, (c, w, h) => { const gr = c.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); }), color: new THREE.Color(0x9a5cff).multiplyScalar(2.6) });
  const band = new THREE.Mesh(new THREE.PlaneGeometry(2000, 340), mBand); band.rotation.y = Math.PI / 2; band.position.y = 170; g.add(band);
  const mLine = add({ map: canvasTex(64, 4, (c, w, h) => { const gr = c.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); }), color: new THREE.Color(0xb48cff).multiplyScalar(3) });
  const line = new THREE.Mesh(new THREE.PlaneGeometry(150, 2000), mLine); line.rotation.x = -Math.PI / 2; line.position.y = 0.8; g.add(line);
  // 刻蚀时场硅顶面上的一层辉光
  const mEtch = add({ color: new THREE.Color(0x7a6cff).multiplyScalar(1.4) });
  const etchG = new THREE.Mesh(new THREE.PlaneGeometry(DIE, DIE), mEtch); etchG.rotation.x = -Math.PI / 2; g.add(etchG);
  // 透明盖板：玻璃框 + 顶板 + 棱线 + 板面中心一团柔光
  const lid = new THREE.Group(); g.add(lid);
  const mGlass = new THREE.MeshPhysicalMaterial({ color: 0xcfe2ff, metalness: 0, roughness: 0.08, transparent: true, opacity: 0.16, envMapIntensity: 1.3, depthWrite: false });
  const GH = TH + 8;
  lid.add(new THREE.Mesh(plate([[-RINGX, -RINGZ], [RINGX, -RINGZ], [RINGX, RINGZ], [-RINGX, RINGZ]], GH, [[0, 0, RINGX - RINGW, RINGZ - RINGW]], 1.5), mGlass));
  const topP = new THREE.Mesh(cbox(2 * RINGX, 18, 2 * RINGZ, 3, ALL), mGlass); topP.position.y = GH + 9; lid.add(topP);
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(2 * RINGX, GH + 18, 2 * RINGZ)), new THREE.LineBasicMaterial({ color: 0xd6e8ff, transparent: true, opacity: 0.5 })); edge.position.y = (GH + 18) / 2; lid.add(edge);
  const sheen = new THREE.Mesh(new THREE.PlaneGeometry(560, 660), new THREE.MeshBasicMaterial({ map: canvasTex(256, 256, (c, w, h) => { const gr = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.32)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); }), transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  sheen.rotation.x = -Math.PI / 2; sheen.position.set(50, GH + 18.6, -30); lid.add(sheen);

  // o：sweep 光带位置（x），band 光带亮度，etch 刻蚀进度，strip 去胶，etchGlow 刻蚀辉光，rel 释放进度，relGlow 释放辉光，
  //    ring 密封圈发光，lidY 盖板高度（null = 不显示），forkOn 是否显示音叉，dx 驱动位移，power 驱动梳齿发光
  function set(o) {
    const { sweep = -2000, band: bandK = 0, etch = 0, strip = 0, etchGlow = 0, rel = 0, relGlow = 0, ring = 0, lidY = null, forkOn = false, dx = 0, power = 0 } = o;
    pat.visible = sweep > -1000 && strip < 0.999; clip.constant = sweep; mPat.opacity = 1 - strip;
    band.visible = line.visible = bandK > 0.003; mBand.opacity = 0.75 * bandK; mLine.opacity = bandK; band.position.x = line.position.x = sweep;
    const topY = -0.6 - (TH - 0.6) * etch; field.visible = etch < 0.999; field.scale.y = Math.max(0.001, (topY + TH) / H0); field.position.y = topY - H0 * field.scale.y / 2;
    etchG.visible = etchGlow > 0.003; mEtch.opacity = 0.3 * etchGlow; etchG.position.y = topY + 0.4;
    fork.group.visible = forkOn; fork.set(dx, 0, power, 0);
    sac.visible = rel < 0.999; sac.scale.y = Math.max(0.001, 1 - rel); mSac.emissiveIntensity = relGlow;
    mRing.emissiveIntensity = ring;
    lid.visible = lidY !== null; if (lidY !== null) lid.position.y = lidY;
  }
  set({});
  return { group: g, set };
}

export function buildWafer() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(WAF.R, WAF.R, WAF.T, 160), metalMat(0x0c1a3a, { rough: 0.6, metal: 0.9, tex: grain(1 / 300) }));
  body.position.y = -THW - WAF.T / 2; body.receiveShadow = true; g.add(body);
  // 裸片阵列：每片都垫在晶圆体上；离中心越远歪得越多，转动时高光一片片扫过。中心那一片留给 buildDie
  const cells = [], r = rng(7);
  for (let ix = -26; ix <= 26; ix++) for (let iz = -26; iz <= 26; iz++) { const x = ix * WAF.PITCH, z = iz * WAF.PITCH; if (Math.hypot(x, z) > WAF.R - 1100 || (ix === 0 && iz === 0)) continue; cells.push([x, z]); }
  const dies = new THREE.InstancedMesh(new THREE.BoxGeometry(WAF.DIE, THW, WAF.DIE), silicon(), cells.length); dies.receiveShadow = true;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), c = new THREE.Color();
  cells.forEach(([x, z], i) => {
    const far = Math.min(1, Math.max(0, (Math.hypot(x, z) - 3000) / 9000)), a = far * 1.3 * Math.PI / 180;
    e.set((r() - 0.5) * 2 * a, 0, (r() - 0.5) * 2 * a); q.setFromEuler(e); p.set(x, -THW / 2, z); m.compose(p, q, s); dies.setMatrixAt(i, m);
    c.setScalar(0.9 + 0.1 * r()); dies.setColorAt(i, c);
  });
  g.add(dies);
  const die = buildDie(); g.add(die.group);
  return { group: g, die };
}
