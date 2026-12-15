// 无刷电机剖视（示意）：定子六个齿各带一个铜线圈，两极转子（红色 N、青色 S），三个霍尔芯片互隔 120°。
// 结构示意：尺寸按看得清调整过。单位是示意尺度。
import { THREE, V, RoundedBoxGeometry, chamferBox, ALL, canvasTex, SANS, glowMat, haloSprite } from '../core.js';
import { steel, tin, ferrite, packageBlack, DEG } from '../look.js';
import { TOOTH, HALL } from '../sim.js';

export const MO = { RO: 2.6, RB: 2.12, RT: 1.3, RR: 1.02, HS: 0.95, RCH: 1.3 };
// 圆环板，底面在 y0
const ring = (r0, r1, y0, y1, bevel = 0.03) => {
  const sh = new THREE.Shape(); sh.absarc(0, 0, r1, 0, Math.PI * 2, false);
  const h = new THREE.Path(); h.absarc(0, 0, r0, 0, Math.PI * 2, true); sh.holes.push(h);
  const g = new THREE.ExtrudeGeometry(sh, { depth: y1 - y0 - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 72 });
  g.rotateX(-Math.PI / 2); g.translate(0, y0 + bevel, 0); return g;
};

export function buildMotor() {
  const group = new THREE.Group(), HS = MO.HS;
  // ---- 端盖（底座）----
  const base = new THREE.Mesh(new THREE.CylinderGeometry(MO.RO + 0.16, MO.RO + 0.16, 0.14, 96), packageBlack({ roughness: 0.7 })); base.position.y = -0.07; base.castShadow = base.receiveShadow = true; group.add(base);
  // ---- 定子：轭环 + 六个齿（方位见 sim.js 的 TOOTH）----
  const st = steel();
  const yoke = new THREE.Mesh(ring(MO.RB, MO.RO, 0, HS), st); yoke.castShadow = yoke.receiveShadow = true; group.add(yoke);
  for (const [name, deg] of Object.entries(TOOTH)) {
    const g = new THREE.Group();
    // 齿身和极靴：盒子几何以中心为原点，网格要挪到中心（x 是半径方向，不挪的话会埋在转子里）
    const tooth = new THREE.Mesh(chamferBox(MO.RT + 0.12, MO.RB + 0.02, 0, HS, -0.23, 0.23, 0.02, ALL), st); tooth.position.set((MO.RT + 0.12 + MO.RB + 0.02) / 2, HS / 2, 0); g.add(tooth);
    const shoe = new THREE.Mesh(chamferBox(MO.RT, MO.RT + 0.16, 0, HS, -0.39, 0.39, 0.03, ALL), st); shoe.position.set(MO.RT + 0.08, HS / 2, 0); g.add(shoe);
    g.rotation.y = -deg * DEG; g.traverse(o => { o.castShadow = true; }); group.add(g);
  }
  // ---- 线圈：每个齿一个，绕组纹理；通电时金色辉光（按相 A / B / C 共用材质）----
  const bands = canvasTex(32, 512, (g, w, h) => { for (let y = 0; y < h; y += 16) { const gr = g.createLinearGradient(0, y, 0, y + 16); gr.addColorStop(0, '#4a2410'); gr.addColorStop(0.3, '#e08a4e'); gr.addColorStop(0.65, '#c46c38'); gr.addColorStop(1, '#5e2f14'); g.fillStyle = gr; g.fillRect(0, y, w, 16); } });
  const glowBands = canvasTex(32, 512, (g, w, h) => { for (let y = 0; y < h; y += 16) { const gr = g.createLinearGradient(0, y, 0, y + 16); gr.addColorStop(0, '#000'); gr.addColorStop(0.45, '#fff'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, y, w, 16); } });
  const coilMat = {}, halos = { A: [], B: [], C: [] };
  for (const k of ['A', 'B', 'C']) coilMat[k] = new THREE.MeshStandardMaterial({ map: bands, color: 0xcfcfcf, roughness: 0.42, metalness: 0.85, emissive: 0xffb84a, emissiveMap: glowBands, emissiveIntensity: 0 });   // color 压暗一点：没通电的线圈和通电的拉开差距
  const coilGeo = new RoundedBoxGeometry(0.58, HS + 0.12, 1.02, 4, 0.12);   // 只比铁芯高一点：线圈太高会挡住它后面那颗霍尔芯片
  for (const [name, deg] of Object.entries(TOOTH)) {
    const ph = name[0], g = new THREE.Group();
    const m = new THREE.Mesh(coilGeo, coilMat[ph]); m.position.set(1.79, HS / 2, 0); m.castShadow = true; g.add(m);
    const hl = haloSprite(0xffc860, 0); hl.scale.set(2.0, 2.0, 1); hl.position.set(1.79, HS + 0.16, 0); hl.renderOrder = 5; g.add(hl); halos[ph].push(hl);
    g.rotation.y = -deg * DEG; group.add(g);
  }
  // ---- 转子：两极磁铁（N 红、S 青）+ 轮毂 + 轴 ----
  const rotor = new THREE.Group(); group.add(rotor);
  const hr = HS * 0.98, rm = ferrite(), topY = HS / 2 + 0.02 + hr / 2;   // 转子磁铁用深灰铁氧体：顶面正对柔光箱，镀镍会过曝成一片白；topY 是磁铁顶面的高度
  for (const [col, th0] of [[0xff4a3a, 0], [0x35cfff, Math.PI]]) {
    const half = new THREE.Mesh(new THREE.CylinderGeometry(MO.RR, MO.RR, hr, 48, 1, false, th0, Math.PI), rm); half.position.y = HS / 2 + 0.02; half.castShadow = true; rotor.add(half);
    const side = new THREE.Mesh(new THREE.CylinderGeometry(MO.RR + 0.006, MO.RR + 0.006, 0.09, 48, 1, true, th0 + 0.08, Math.PI - 0.16), glowMat(col, 0.95)); side.position.y = hr - 0.08; rotor.add(side);
    const top = new THREE.Mesh(new THREE.RingGeometry(MO.RR * 0.82, MO.RR * 0.96, 48, 1, th0 - Math.PI / 2 + 0.08, Math.PI - 0.16), glowMat(col, 0.75)); top.rotation.x = -Math.PI / 2; top.position.y = topY + 0.004; rotor.add(top);
  }
  const letter = (ch, col, x) => {
    const tex = canvasTex(128, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = col; g.font = '800 100px ' + SANS; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, w / 2, h / 2 + 6); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })); m.rotation.x = -Math.PI / 2; m.position.set(x, topY + 0.008, 0); m.renderOrder = 2; rotor.add(m);
  };
  letter('N', '#ffd2ca', 0.5); letter('S', '#caf3ff', -0.5);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, hr + 0.06, 32), steel()); hub.position.y = HS / 2 + 0.02; rotor.add(hub);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.7, 24), tin()); shaft.position.y = hr + 0.3; shaft.castShadow = true; rotor.add(shaft);
  // ---- 三个霍尔芯片：装在三个齿顶上，各带一个状态灯（N 极朝向它时亮）----
  const chips = HALL.map(deg => {
    // g 在圆心、转一个方位角；芯片本体 c 放在 g 里的半径上（芯片不能直接放在半径上再自转，那样只会原地打转）
    const g = new THREE.Group(), c = new THREE.Group();
    const pcb = new THREE.Mesh(chamferBox(-0.2, 0.2, 0, 0.04, -0.36, 0.36, 0.01, ALL), new THREE.MeshStandardMaterial({ color: 0x1f6b55, roughness: 0.6, metalness: 0.2 })); pcb.position.y = 0.02; c.add(pcb);
    const ic = new THREE.Mesh(chamferBox(-0.14, 0.14, 0.04, 0.24, -0.24, 0.24, 0.02, ALL), packageBlack()); ic.position.y = 0.14; ic.castShadow = true; c.add(ic);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), new THREE.MeshBasicMaterial({ color: 0x2a2d33, toneMapped: false })); led.position.set(0, 0.27, 0.12); c.add(led);
    const halo = haloSprite(0xffe2a0, 0); halo.scale.set(0.9, 0.9, 1); halo.position.set(0, 0.3, 0.12); halo.renderOrder = 5; c.add(halo);
    c.position.set(MO.RCH, HS, 0); g.add(c); g.rotation.y = -deg * DEG; group.add(g);
    return { g, led, halo, pos: V(Math.cos(deg * DEG) * MO.RCH, HS + 0.26, Math.sin(deg * DEG) * MO.RCH) };
  });
  return {
    group, rotor, chips, coilMat, halos, MO,
    // th：转子角（弧度）；on：[H1, H2, H3]；ph：{ A, B, C } 三相通电程度 0–1
    set({ th, on, ph }) {
      rotor.rotation.y = -th;
      chips.forEach((c, i) => { c.led.material.color.setHex(on[i] ? 0xffe2a0 : 0x2a2d33); c.halo.material.opacity = on[i] ? 0.9 : 0; });
      for (const k of ['A', 'B', 'C']) { coilMat[k].emissiveIntensity = 2.0 * ph[k]; for (const h of halos[k]) h.material.opacity = 0.6 * ph[k]; }
    },
  };
}
