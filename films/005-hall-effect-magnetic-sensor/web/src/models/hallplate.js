// 半导体薄片（霍尔片）：深蓝灰、半透明；两端是金电极（电流从左端进、右端出），近、远两侧各一个霍尔电压探针；
// 约 300 个金色电子在里面定向漂移。薄片不写深度、先画；电子加色混合、后画。
// o.mat：薄片材质（默认半透明硅；对比段的铜片传铜）；o.edge：棱边勾线的颜色（null 不画）；o.onTop：电子画在顶面上（不透明的薄片用）；
// o.glow：电荷堆积时两条边缘的辉光（默认开；铜片不开）
import { THREE, chamferBox, ALL, rng, sm, clamp, canvasTex } from '../core.js';
import { gold, siliconGlass, glowPoints, CYAN, RED } from '../look.js';

export const PL = { L: 3.4, W: 1.7, T: 0.07, N: 300, V: 0.8, M: 0.07, NP: 80 };   // NP：穿入点光斑的个数上限（对比段两块薄片各二十多个）
export function buildHallPlate(o = {}) {
  const { L = PL.L, W = PL.W, T = PL.T, n = PL.N, v = PL.V, seed = 77, mat = siliconGlass(), edge = 0x8fb0e0, onTop = false, glow = true } = o, M = PL.M;
  const group = new THREE.Group();
  const body = new THREE.Mesh(chamferBox(-L / 2, L / 2, -T / 2, T / 2, -W / 2, W / 2, T * 0.3, ALL), mat);
  body.renderOrder = 1; group.add(body);
  // 棱边勾一圈细线：半透明的薄片在暗场里靠它才看得出轮廓
  let edges = null;
  if (edge !== null) {
    edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(L, T, W)), new THREE.LineBasicMaterial({ color: edge, transparent: true, opacity: 0.5, depthWrite: false }));
    edges.renderOrder = 1; group.add(edges);
  }
  const gm = gold();
  for (const sx of [-1, 1]) { const m = new THREE.Mesh(chamferBox(-0.13, 0.13, -T / 2 - 0.035, T / 2 + 0.035, -W / 2 - 0.035, W / 2 + 0.035, 0.015, ALL), gm); m.position.x = sx * (L / 2 + 0.03); m.castShadow = true; group.add(m); }
  for (const sz of [-1, 1]) { const m = new THREE.Mesh(chamferBox(-0.17, 0.17, -T / 2 - 0.035, T / 2 + 0.035, -0.09, 0.09, 0.015, ALL), gm); m.position.z = sz * (W / 2 + 0.06); m.castShadow = true; group.add(m); }
  // 电荷堆积：近、远两条边缘亮起青（负电荷）/ 红（正电荷）辉光。贴图在 v = 1 一侧最亮；平放以后不带翻转的那条最亮的一边朝 −z
  let egN = null, egF = null;
  if (glow) {
    const tex = canvasTex(8, 64, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, false);
    const mk = (z, flip) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.36, 0.44), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2; if (flip) m.rotation.z = Math.PI; m.position.set(0, T / 2 + 0.004, z); m.renderOrder = 2; group.add(m); return m;
    };
    egN = mk(W / 2 - 0.22, true); egF = mk(-(W / 2 - 0.22), false);   // 两条都是最亮的一边朝外
  }
  // 电子：沿薄片长度方向匀速漂移并循环；横向位置 = 入射位置 + 偏转量（偏转量 ∝ 霍尔角 × 已走过的长度），靠近右端电极处收回，不越出薄片边缘
  const E = glowPoints(n, { size: 0.17, col: 0xffc24a }); group.add(E.pts);
  if (onTop) E.m.depthTest = false;   // 画在顶面上的电子不做深度测试，否则光点的下半边会被薄片本身挡掉
  const r = rng(seed), x0 = [], z0 = [], sp = [], yj = [];
  for (let i = 0; i < n; i++) { x0.push((i + r()) / n * L); z0.push((((i * 0.6180339) % 1) - 0.5) * (W - 2 * M)); sp.push(0.8 + 0.4 * r()); yj.push((r() - 0.5) * T * 0.6); }
  // 穿入点光斑：磁感线穿过薄片上、下表面的位置各一个（镜头每帧算好交点，用 pierce() 设位置和亮度）
  const G = glowPoints(PL.NP, { size: 0.3, col: 0x9feaff }); group.add(G.pts);
  // t：时间；tan：画面上的霍尔角正切（带符号，正 = 推向近侧 +z）；pw：路径弯曲指数（2 = 弯的，1 = 直的）；
  // ch：边缘辉光的强度（0–1）；sg：+1 时近侧边缘是负电荷（青）、远侧是正电荷（红），−1 对调
  function set(t, tan, pw, ch = 0, sg = 1) {
    for (let i = 0; i < n; i++) {
      const s = ((x0[i] + v * sp[i] * t) % L) / L, x = s * L - L / 2;      // s：已走过的长度占薄片长度的比例
      const z = clamp(z0[i] + tan * L * Math.pow(s, pw) * (1 - sm(0.62, 0.97, s)), -W / 2 + M, W / 2 - M);
      E.set(i, x, onTop ? T / 2 + 0.012 : yj[i], z, sm(0, 0.06, s) * (1 - sm(0.94, 1, s)));
    }
    E.flush();
    if (egN) { egN.material.opacity = 0.62 * clamp(ch); egF.material.opacity = 0.62 * clamp(ch); egN.material.color.set(sg > 0 ? CYAN : RED); egF.material.color.set(sg > 0 ? RED : CYAN); }
  }
  return { group, body, mat, edges, set, L, W, T, pierce(i, x, y, z, k) { G.set(i, x, y, z, k); }, endPierce(n) { for (let i = n; i < PL.NP; i++) G.set(i, 0, -99, 0, 0); G.flush(); } };
}
