// 制造工艺的剖面模型（单位 µm）：硅衬底 + 氧化层（牺牲层）+ 硅结构层 + 光刻胶
// 剖面在 z = 0（模型只保留 z ≤ 0 的后半边）。纵向比例夸大：真实的结构层约 5 µm、间隙约 2 µm，这里画成 56 和 24。
// 图案（质量块、梳齿、弹簧梁、锚点）和 models/mems.js 是同一套尺寸，所以“刻出来”的就是前面那个结构。
import { THREE, V, newScene, STUDIO, metalMat, grain, brush, chamferBox } from '../core.js';
import { DIM } from './mems.js';

export const F = { X0: -440, X1: 440, Z0: -260, SUB: 90, OX: 24, SI: 56, RES: 10, TOP: 80, MASK: 50 };
// f：哪些面的棱要倒角（见 core.js 的 chamferBox）；不传就是直角盒子
function box(parent, mat, x0, x1, y0, y1, z0, z1, f) {
  const m = new THREE.Mesh(f ? chamferBox(Math.min(x0, x1), Math.max(x0, x1), y0, y1, Math.min(z0, z1), Math.max(z0, z1), 3, f) : new THREE.BoxGeometry(Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0)), mat);
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
}

// 结构层的图案（后半边）。y0–y1：厚度范围；anchorTo：锚点向下延伸到的高度（硅结构是 0；光刻胶和掩膜图案只做在顶面）
// 返回 g（全部）、mov（质量块 + 活动梳齿）、fix（固定梳齿 + 锚点）、spr（弹簧梁）
export function pattern(matM, matF, matS, y0, y1, anchorTo) {
  const g = new THREE.Group(), mov = new THREE.Group(), fix = new THREE.Group(), spr = new THREE.Group(); g.add(mov, fix, spr);
  const HW = DIM.MW / 2, HD = DIM.MD / 2, fw = DIM.FW / 2;
  // 质量块：z ∈ [-100, 0]，带释放孔（剖面 z = 0 在两排孔之间，所以剖面上是一整块）
  const sh = new THREE.Shape(); sh.moveTo(-HW, 0); sh.lineTo(HW, 0); sh.lineTo(HW, HD); sh.lineTo(-HW, HD); sh.closePath();
  for (let i = -3; i <= 3; i++) for (const cy of [18, 54, 90]) { const h = new THREE.Path(), cx = i * 36; h.moveTo(cx - 6, cy - 6); h.lineTo(cx - 6, cy + 6); h.lineTo(cx + 6, cy + 6); h.lineTo(cx + 6, cy - 6); h.closePath(); sh.holes.push(h); }
  const mg = new THREE.ExtrudeGeometry(sh, { depth: y1 - y0, bevelEnabled: false }); mg.rotateX(-Math.PI / 2);
  const mass = new THREE.Mesh(mg, matM); mass.position.y = y0; mass.castShadow = mass.receiveShadow = true; mov.add(mass);
  for (const sx of [-1, 1]) {
    for (const zc of [-80, -48, -16]) box(mov, matM, sx * HW, sx * (HW + DIM.FL), y0, y1, zc - fw, zc + fw);            // 活动梳齿
    for (const zc of [-64, -32, 0]) box(fix, matF, sx * DIM.FIX0, sx * DIM.FIX1, y0, y1, zc - fw, Math.min(zc + fw, 0));   // 固定梳齿
    box(fix, matF, sx * DIM.FIX1, sx * (DIM.FIX1 + DIM.BARW), anchorTo, y1, -DIM.BARL / 2, 0);                          // 固定电极条（锚在衬底上）
  }
  // 弹簧梁（z < 0 的一组）和它的锚点
  box(mov, matM, -26, -14, y0, y1, -114, -100); box(spr, matS, -22, -18, y0, y1, -182, -112); box(spr, matS, 18, 22, y0, y1, -182, -118); box(spr, matS, -22, 22, y0, y1, -186, -182);
  box(fix, matF, 11, 29, anchorTo, y1, -120, -106);
  return { g, mov, fix, spr };
}

const C_RES = new THREE.Color(0xe0702a), C_EXP = new THREE.Color(0xf6e3a0), E_RES = new THREE.Color(0x7a2c08), E_EXP = new THREE.Color(0x6a5a20);
// 金属反光会把颜色压得更浓，基色往黄偏一点，渲染出来的橙色才和原来一样；被曝光的部分提亮，保住原来的浅黄
const B_RES = new THREE.Color(0xe0843a);

export function buildFab() {
  const S = newScene(1, STUDIO), P = { S };
  P.clip = new THREE.Plane(V(1, 0, 0), 1e6);                        // 释放：氧化层从左到右被溶掉（x < 释放前沿 的部分不画）
  // 硅和金属不加清漆层（清漆是塑料感的来源），靠摄影棚环境反射；氧化层和光刻胶是光滑的介质，折射率调高一点，反光更明显
  const GT = grain();
  const subM = metalMat(0x323a48, { rough: 0.62, metal: 0.75, tex: GT });      // 衬底：粗糙度偏高，避免顶面在斜视角下反光发亮（间隙要显得是暗的）
  const oxM = metalMat(0x4fb4ea, { rough: 0.2, metal: 0, emissive: 0x1c7fb8, ior: 2.0 }); oxM.emissiveIntensity = 0.3; oxM.clippingPlanes = [P.clip];
  const siM = metalMat(0x56657a, { rough: 0.32, tex: GT }), siF = metalMat(0x8a93a0, { rough: 0.28, tex: GT }), siS = metalMat(0xb89a5a, { rough: 0.24 });
  const resM = metalMat(B_RES, { rough: 0.3, metal: 0.55, emissive: E_RES, tex: brush(1 / 900, 1 / 400), ior: 2.3 }); resM.emissiveIntensity = 0.4;     // 光刻胶：没被曝光的部分（带一点金属反光，像阳极氧化的铝）
  const expM = resM.clone();                                                       // 被曝光的部分：颜色从深橙变成浅黄
  const chromeM = metalMat(0x0c0e12, { rough: 0.32 });
  const glassM = new THREE.MeshPhysicalMaterial({ color: 0x9fd0ff, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.16, depthWrite: false });
  const frameM = metalMat(0x8f96a3, { rough: 0.28 });
  const glowM = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const X0 = F.X0, X1 = F.X1, Z0 = F.Z0, TOP = F.TOP, HS = F.SI - 0.4, HR = F.RES - 0.4;

  // 衬底、氧化层
  // 整块晶圆的棱边倒角（z = 0 的剖面那几条棱不倒，剖开之前前后两半合起来是一整块）
  box(S, subM, X0, X1, -F.SUB, 0, Z0, 0, { x0: 1, x1: 1, y0: 1, z0: 1 });
  P.ox = box(S, oxM, X0 + 0.5, X1 - 0.5, 0, F.OX, Z0, -0.5, { x0: 1, x1: 1, z0: 1 });
  // 结构层：图案一直在，沟槽里的硅（fill）刻蚀时从上往下变薄，露出图案的侧壁
  P.st = pattern(siM, siF, siS, F.OX, TOP, 0); S.add(P.st.g);
  P.fill = box(S, siM, X0 + 0.5, X1 - 0.5, F.OX, TOP - 0.4, Z0, -0.5, { x0: 1, x1: 1, z0: 1 });
  // 光刻胶：整面的一层（sheet，被曝光的部分）+ 留在图案上的一层（res）
  P.sheet = box(S, expM, X0, X1, TOP, TOP + HR, Z0, 0, { x0: 1, x1: 1, y1: 1, z0: 1 });
  P.res = pattern(resM, resM, resM, TOP, TOP + F.RES, TOP); S.add(P.res.g);
  // 掩膜：玻璃板 + 铬图案（和结构同形）+ 边框
  P.mask = new THREE.Group(); S.add(P.mask);
  const gl = box(P.mask, glassM, X0, X1, 0, 10, Z0, 0); gl.castShadow = false;
  const mk = pattern(chromeM, chromeM, chromeM, 10, 14, 10); P.mask.add(mk.g);
  for (const [a, b, c, d] of [[X0 - 8, X1 + 8, -8, 0], [X0 - 8, X1 + 8, Z0, Z0 + 8], [X0 - 8, X0, Z0, 0], [X1, X1 + 8, Z0, 0]]) box(P.mask, frameM, a, b, -3, 15, c, d);
  // 发光层：紫外线、刻蚀前沿、释放前沿
  P.uvGlow = box(S, glowM(0x9a6bff), X0, X1, 0, 1, Z0, 0); P.uvGlow.castShadow = false;
  P.etchGlow = box(S, glowM(0x66d8ff), X0, X1, 0, 3, Z0, -0.5); P.etchGlow.castShadow = false;
  P.relGlow = box(S, glowM(0xc8f4ff), -2.5, 2.5, 0, F.OX, Z0, 0); P.relGlow.castShadow = false;
  // 前半块（z ∈ [0, 120]）：32.5 秒“切开”时移走，露出剖面
  P.front = new THREE.Group(); S.add(P.front);
  P.frontM = [subM, oxM, siM, resM].map(m => { const c = m.clone(); c.transparent = true; c.clippingPlanes = null; return c; });
  box(P.front, P.frontM[0], X0, X1, -F.SUB, 0, 0, 120, { x0: 1, x1: 1, y0: 1, z1: 1 }); box(P.front, P.frontM[1], X0, X1, 0, F.OX, 0, 120, { x0: 1, x1: 1, z1: 1 }); box(P.front, P.frontM[2], X0, X1, F.OX, TOP, 0, 120, { x0: 1, x1: 1, z1: 1 }); box(P.front, P.frontM[3], X0, X1, TOP, TOP + F.RES, 0, 120, { x0: 1, x1: 1, y1: 1, z1: 1 });

  const key = new THREE.DirectionalLight(0xffffff, 2.1); key.position.set(-420, 900, 760); key.castShadow = true; key.shadow.mapSize.set(4096, 4096); key.shadow.bias = -0.0005; key.shadow.normalBias = 1.2; key.shadow.radius = 3;
  Object.assign(key.shadow.camera, { left: -760, right: 760, top: 560, bottom: -560, near: 200, far: 3400 }); key.shadow.camera.updateProjectionMatrix(); S.add(key, key.target);
  const rim = new THREE.DirectionalLight(0x8fb8ff, 0.9); rim.position.set(900, 200, -400); S.add(rim);
  S.add(new THREE.HemisphereLight(0xaab8d0, 0x101216, 0.35));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.ShadowMaterial({ opacity: 0.45 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -F.SUB; floor.receiveShadow = true; S.add(floor);

  // o：各步进度（0–1）。cut 切开；mask 掩膜下降；lift 掩膜升起；uv 紫外线；expose 曝光变色；develop 显影；etch 刻蚀；strip 去胶；release 释放；dx 质量块晃动（µm）
  P.set = o => {
    const { t = 0, cut = 0, mask = 0, lift = 0, uv = 0, expose = 0, develop = 0, etch = 0, strip = 0, release = 0, dx = 0 } = o;
    P.front.visible = cut < 0.999; P.front.position.set(0, -50 * cut, 170 * cut); for (const m of P.frontM) m.opacity = 1 - cut;
    const my = TOP + F.RES + F.MASK + 520 * (1 - mask) + 520 * lift; P.mask.visible = mask > 0.001 && lift < 0.999; P.mask.position.y = my; P.maskY = my;
    const ek = 1 + 0.5 * expose; expM.color.copy(B_RES).lerp(C_EXP, expose).multiplyScalar(ek); expM.emissive.copy(E_RES).lerp(E_EXP, expose).multiplyScalar(ek);
    P.uvGlow.visible = uv > 0.003; P.uvGlow.material.opacity = uv * 0.15; P.uvGlow.scale.y = Math.max(1, my - TOP - F.RES); P.uvGlow.position.y = TOP + F.RES + P.uvGlow.scale.y / 2;
    const k = 1 - develop; P.sheet.visible = k > 0.01; P.sheet.scale.y = k; P.sheet.position.y = TOP + HR * k / 2;
    const h = HS * (1 - etch); P.fill.visible = h > 0.3; P.fill.scale.y = Math.max(h, 0.3) / HS; P.fill.position.y = F.OX + h / 2;
    P.etchGlow.visible = etch > 0.003 && etch < 0.997; P.etchGlow.position.y = F.OX + h + 1.5; P.etchGlow.material.opacity = 0.5 + 0.22 * Math.sin(t * 61) + 0.12 * Math.sin(t * 173);
    const ks = 1 - strip; P.res.g.visible = ks > 0.01 && expose > 0.001;   // 曝光之前整面都是同一种颜色，图案不用画 P.res.g.scale.y = ks; P.res.g.position.y = TOP * (1 - ks);
    const front = (X0 - 6) + (X1 - X0 + 12) * release; P.clip.constant = -front; P.relGlow.visible = release > 0.003 && release < 0.997; P.relGlow.position.x = front; P.relGlow.material.opacity = 0.75 + 0.2 * Math.sin(t * 47);
    P.st.mov.position.x = dx;
  };
  P.set({});
  return P;
}
