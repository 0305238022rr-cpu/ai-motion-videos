// 芯片封装（单位 µm）：LGA 基板 + 盖板 + MEMS 裸片 + 读出电路裸片 + 金线
import { THREE, V, newScene, STUDIO, metalMat, grain, brush, canvasTex, RoundedBoxGeometry, shadowFloor, rng } from '../core.js';

export const DIE = { x: -520, y: 650, w: 1500, d: 1100 };          // MEMS 裸片顶面的中心
export const ASIC = { x: 820, y: 600, w: 800, d: 800 };
const GOLD = 0xe6b25a;

export function buildChip() {
  const S = newScene(1, STUDIO), P = { S };
  const gold = metalMat(GOLD, { rough: 0.22 });
  // 基板：去掉清漆层，改成半哑光的层压板
  const sub = new THREE.Mesh(new RoundedBoxGeometry(3000, 350, 3000, 3, 30), new THREE.MeshPhysicalMaterial({ color: 0x1b2a25, roughness: 0.42, metalness: 0.3 }));
  sub.position.y = 175; sub.castShadow = true; sub.receiveShadow = true; S.add(sub);
  const subTex = canvasTex(2048, 2048, (g, w, h) => {
    g.fillStyle = '#1b2a25'; g.fillRect(0, 0, w, h); const r = rng(21), s = w / 2900, X = x => (x + 1450) * s, Z = z => (z + 1450) * s;
    g.strokeStyle = 'rgba(70,120,100,0.55)'; g.lineWidth = 7; g.lineCap = 'round';
    for (let i = 0; i < 70; i++) { let x = (r() - 0.5) * 2800, z = (r() - 0.5) * 2800; g.beginPath(); g.moveTo(X(x), Z(z)); for (let k = 0; k < 3; k++) { if (r() < 0.5) x += (r() < 0.5 ? -1 : 1) * (80 + r() * 260); else z += (r() < 0.5 ? -1 : 1) * (80 + r() * 260); g.lineTo(X(x), Z(z)); } g.stroke(); }
    g.fillStyle = 'rgba(120,170,150,0.5)'; for (let i = 0; i < 160; i++) { g.beginPath(); g.arc(X((r() - 0.5) * 2800), Z((r() - 0.5) * 2800), 5, 0, 7); g.fill(); }
  });
  const subTop = new THREE.Mesh(new THREE.PlaneGeometry(2900, 2900), new THREE.MeshPhysicalMaterial({ map: subTex, roughness: 0.42, metalness: 0.3 }));
  subTop.rotation.x = -Math.PI / 2; subTop.position.y = 350.4; subTop.receiveShadow = true; S.add(subTop);
  // 盖板（带激光打标）
  P.lid = new THREE.Group(); P.lid.position.y = 675; S.add(P.lid);
  // 盖板：顶面是拉丝金属；侧壁冲压成型，粗糙一点、越靠近上棱越亮（金属侧壁会反射出这样的明暗过渡）
  const sideTex = canvasTex(4, 256, (g, w, h) => { const gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, '#999999'); gr.addColorStop(0.55, '#b0b0b0'); gr.addColorStop(1, '#d9d9d9'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const lidTop = metalMat(0xb9bec6, { rough: 0.36, tex: brush(1, 1), bump: 0.25 }), lidSide = metalMat(0xb9bec6, { rough: 0.42, tex: brush(1, 0.22), bump: 0.2, map: sideTex });
  const lidM = new THREE.Mesh(new RoundedBoxGeometry(3000, 650, 3000, 3, 50), [lidSide, lidSide, lidTop, lidSide, lidSide, lidSide]); lidM.castShadow = true; P.lid.add(lidM);
  const markTex = canvasTex(1024, 1024, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(40,44,52,0.82)'; g.textAlign = 'center'; g.font = `700 150px "DejaVu Sans Mono"`; g.fillText('MEMS', w / 2, 430); g.font = `700 78px "DejaVu Sans Mono"`; g.fillText('A2S-3X', w / 2, 560); g.beginPath(); g.arc(150, 874, 44, 0, 7); g.fill(); });
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshBasicMaterial({ map: markTex, transparent: true, depthWrite: false })); mark.rotation.x = -Math.PI / 2; mark.position.y = 325.5; P.lid.add(mark);
  // MEMS 裸片
  const si = metalMat(0x28303b, { rough: 0.24, metal: 0.9, tex: grain(4) });
  const die = new THREE.Mesh(new THREE.BoxGeometry(DIE.w, 300, DIE.d), si); die.position.set(DIE.x, 500, 0); die.castShadow = true; die.receiveShadow = true; S.add(die);
  const dieTex = canvasTex(2048, 1502, (g, w, h) => {
    const s = w / DIE.w, X = x => (x + DIE.w / 2) * s, Z = z => (z + DIE.d / 2) * s, r = rng(7);
    g.fillStyle = '#28303b'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(120,140,170,0.10)' : 'rgba(0,0,0,0.14)'; g.fillRect(r() * w, r() * h, 2 + r() * 3, 2 + r() * 3); }
    g.fillStyle = '#141920'; g.beginPath(); g.roundRect(X(-400), Z(-240), 800 * s, 480 * s, 26); g.fill();               // 结构下方的腐蚀坑
    g.strokeStyle = 'rgba(150,185,230,0.28)'; g.lineWidth = 3; g.stroke();
    g.strokeStyle = '#c9a25a'; g.lineWidth = 6; g.lineCap = 'round'; g.lineJoin = 'round';
    const pad = (x, z, w2 = 56) => { g.fillStyle = '#d8b060'; g.beginPath(); g.roundRect(X(x - w2 / 2), Z(z - w2 / 2), w2 * s, w2 * s, 6); g.fill(); };
    for (const sx of [-1, 1]) for (const z of [-96, -32, 32, 96]) { g.beginPath(); g.moveTo(X(sx * 346), Z(z)); g.lineTo(X(sx * 470), Z(z)); g.lineTo(X(sx * 560), Z(z * 1.7)); g.lineTo(X(sx * 700), Z(z * 1.7)); g.stroke(); pad(sx * 700, z * 1.7); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { g.beginPath(); g.moveTo(X(sx * 331), Z(sz * 115)); g.lineTo(X(sx * 420), Z(sz * 210)); g.lineTo(X(sx * 420), Z(sz * 500)); g.stroke(); pad(sx * 420, sz * 500); }
  });
  const dieTop = new THREE.Mesh(new THREE.PlaneGeometry(DIE.w, DIE.d), metalMat(0xffffff, { rough: 0.32, metal: 0.7, tex: grain(4), bump: 0.15, map: dieTex }));
  dieTop.rotation.x = -Math.PI / 2; dieTop.position.set(DIE.x, DIE.y + 0.3, 0); dieTop.receiveShadow = true; S.add(dieTop);
  // 读出电路裸片
  const asic = new THREE.Mesh(new THREE.BoxGeometry(ASIC.w, 250, ASIC.d), si); asic.position.set(ASIC.x, 475, 0); asic.castShadow = true; asic.receiveShadow = true; S.add(asic);
  const asicTex = canvasTex(1024, 1024, (g, w, h) => {
    const r = rng(33), cols = ['#6a4fb0', '#3f8f9a', '#b08a3a', '#8a4a7a', '#4a6fb0', '#3a9a7a'];
    g.fillStyle = '#2a2f3c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) { const x = 70 + r() * (w - 260), y = 70 + r() * (h - 260), ww = 50 + r() * 190, hh = 40 + r() * 150; g.globalAlpha = 0.55 + r() * 0.4; g.fillStyle = cols[Math.floor(r() * cols.length)]; g.fillRect(x, y, ww, hh); g.globalAlpha = 1; g.strokeStyle = 'rgba(255,255,255,0.16)'; g.lineWidth = 2; g.strokeRect(x, y, ww, hh); }
    g.strokeStyle = 'rgba(210,190,140,0.35)'; g.lineWidth = 2; for (let i = 0; i < 60; i++) { const y = 80 + r() * (h - 160); g.beginPath(); g.moveTo(60, y); g.lineTo(w - 60, y); g.stroke(); }
    g.fillStyle = '#d8b060'; for (let i = 0; i < 6; i++) for (const x of [48, w - 48]) g.fillRect(x - 26, 150 + i * 128 - 26, 52, 52);
  });
  const asicTop = new THREE.Mesh(new THREE.PlaneGeometry(ASIC.w, ASIC.d), metalMat(0xffffff, { rough: 0.24, metal: 0.9, tex: grain(4), bump: 0.15, map: asicTex }));
  asicTop.rotation.x = -Math.PI / 2; asicTop.position.set(ASIC.x, ASIC.y + 0.3, 0); asicTop.receiveShadow = true; S.add(asicTop);
  // 金线
  P.wireM = gold.clone(); P.wireM.transparent = true; P.wires = new THREE.Group(); S.add(P.wires);
  const wire = (a, b, h) => { const m = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5); m.y += h; const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, m, b), 22, 9, 6), P.wireM); t.castShadow = true; P.wires.add(t); };
  const padBox = (x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(90, 6, 90), gold); m.position.set(x, 353, z); m.receiveShadow = true; S.add(m); };
  for (let i = 0; i < 6; i++) { const z = -200 + i * 80; wire(V(DIE.x + 700, DIE.y + 4, z * 0.96), V(ASIC.x - 340, ASIC.y + 4, z * 0.8), 250); wire(V(ASIC.x + 340, ASIC.y + 4, z * 0.8), V(1390, 356, z * 0.8), 380); padBox(1390, z * 0.8); }
  for (const sz of [-1, 1]) for (const x of [-420, 420]) { wire(V(DIE.x + x, DIE.y + 4, sz * 500), V(DIE.x + x * 1.1, 356, sz * 920), 360); padBox(DIE.x + x * 1.1, sz * 920); }
  shadowFloor(S, 0, 0.5);
  return P;
}
