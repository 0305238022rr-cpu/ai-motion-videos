// 观感：暗场 · 磁感线
// 近黑环境里只有一块偏暗的柔光箱 + 一盏冷白主光（顶后上方，软阴影）+ 哑光深灰台面（只在主光下显出一小圈微光）。
// 画面的主要亮度来自自发光元素：磁感线（青色）、电子（金色）、电荷、读数、通电线圈。
import { THREE, V, W, H, PR, ctx, renderer, setCam, canvasTex, metalMat, HALO, rng } from './core.js';

renderer.shadowMap.type = THREE.PCFShadowMap;   // PCFSoft 不吃 shadow.radius；要软阴影就用 PCF + radius

export const GOLD = '#f0cf8a', CYAN = '#8fe6ff', RED = '#ff7a64', WHITE = '#f2f4f7', GRAY = '#a9b1bf', COPPER = '#e9924f';
export const DEG = Math.PI / 180;
export const KEY_DIR = new THREE.Vector3(-0.38, 0.8, -0.46).normalize();   // 主光方向：顶后上方（x 向右，y 向上，z 朝向镜头）

// ================= 环境：近黑的房间 + 一块偏暗的柔光箱 =================
const gradTex = (top, bot) => canvasTex(4, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, top); gr.addColorStop(1, bot); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
function darkEnv() {
  const s = new THREE.Scene();
  const quad = (w, h, pos, mat, rot) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(...pos); if (rot) m.rotation.set(...rot); else m.lookAt(0, 0, 0); s.add(m); return m; };
  const wall = (top, bot) => new THREE.MeshBasicMaterial({ map: gradTex(top, bot), side: THREE.DoubleSide });
  // 墙面近黑：只留一点点灰，金属反射到的绝大部分是黑
  quad(90, 80, [0, 10, -44], wall('#191b1f', '#060607'));          // 后墙
  quad(90, 80, [0, 10, 44], wall('#1c1e22', '#070708'));           // 前墙（相机这一侧）
  quad(90, 80, [-44, 10, 0], wall('#1e2024', '#070708'));          // 左墙
  quad(90, 80, [44, 10, 0], wall('#111316', '#050506'));           // 右墙
  quad(90, 90, [0, 46, 0], wall('#0d0e10', '#0d0e10'), [Math.PI / 2, 0, 0]);   // 天花板
  quad(90, 90, [0, -24, 0], wall('#08090a', '#08090a'), [-Math.PI / 2, 0, 0]);  // 地面
  // 一块偏暗的柔光箱：只在金属和硅片上留一条柔和的边缘高光
  const soft = canvasTex(512, 384, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.filter = 'blur(18px)'; g.fillStyle = '#fff'; g.beginPath(); g.roundRect(46, 46, w - 92, h - 92, 40); g.fill(); g.filter = 'none';
    g.globalCompositeOperation = 'multiply'; const gr = g.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w * 0.62); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#a0a0a0'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  quad(28, 20, KEY_DIR.clone().multiplyScalar(36).toArray(), new THREE.MeshBasicMaterial({ map: soft, color: new THREE.Color(0xdfe9ff).multiplyScalar(5), side: THREE.DoubleSide }));
  // 正面（镜头这一侧）一块很暗的反光板：只为了让朝向镜头的金属面读得出是银灰。台面是哑光的，几乎不受它影响
  quad(46, 26, [6, 16, 40], new THREE.MeshBasicMaterial({ map: soft, color: new THREE.Color(0xcfd8e6).multiplyScalar(0.7), side: THREE.DoubleSide }));
  return new THREE.PMREMGenerator(renderer).fromScene(s, 0.03).texture;
}
export const ENV1 = darkEnv();

// ================= 材质 =================
export const nickel = (o = {}) => metalMat(0xc3c8cf, { rough: 0.34, ...o });        // 镀镍磁铁：银灰
export const gold = (o = {}) => metalMat(0xe0a83c, { rough: 0.24, ...o });          // 金电极
export const copper = (o = {}) => metalMat(0xd2733a, { rough: 0.36, ...o });        // 铜
export const tin = (o = {}) => metalMat(0xcdd2d8, { rough: 0.36, ...o });           // 镀锡引脚、引线框架
export const steel = (o = {}) => metalMat(0x767e8a, { rough: 0.52, ...o });         // 硅钢片（电机定子）
export const ferrite = (o = {}) => new THREE.MeshStandardMaterial({ color: 0x2c2e32, roughness: 0.92, metalness: 0.05, ...o });      // 铁氧体磁芯：深灰哑光
export const packageBlack = (o = {}) => new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.5, metalness: 0.05, ...o });   // 黑色塑料封装
export const dieBlue = (o = {}) => metalMat(0x24395c, { rough: 0.34, metal: 0.6, ...o });                                          // 裸片：深蓝
// 霍尔片：深蓝灰、半透明，能看到里面的电子。不写深度、先画（透明排序见方案第十一节）
export const siliconGlass = (o = {}) => new THREE.MeshPhysicalMaterial({ color: 0x3b5884, roughness: 0.32, metalness: 0.1, transparent: true, opacity: 0.6, depthWrite: false, emissive: 0x0b1830, emissiveIntensity: 1, ...o });

// ================= 台面：哑光深灰 =================
// 不反光，只在主光下显出一小圈微光和物体的软阴影；向外渐隐到背景里，看不到地平线。先画（renderOrder 最小），后面的半透明物体不会被它盖掉
let FADE;
const fadeTex = () => FADE || (FADE = canvasTex(256, 256, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, w * 0.03, w / 2, h / 2, w * 0.25); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, false));
export function matteFloor(scene, o = {}) {
  const { unit = 3, y = 0, color = 0x3d3f44 } = o;
  const base = new THREE.Mesh(new THREE.PlaneGeometry(unit * 40, unit * 40), new THREE.MeshStandardMaterial({ color, roughness: 0.96, metalness: 0, transparent: true, alphaMap: fadeTex() }));
  base.renderOrder = -1; base.rotation.x = -Math.PI / 2; base.position.y = y; base.receiveShadow = true; scene.add(base);
  return base;
}

// ================= 一套带主光和台面的场景 =================
// floor 传 false 不放台面（薄片悬在暗场里的镜头）；主光不写死距离：每个镜头用 aim() 让它对准目标
export function newLook(o = {}) {
  const { ei = 1, key = 2.4, angle = 0.16, penumbra = 1, floor = {} } = o;
  const scene = new THREE.Scene(); scene.environment = ENV1; scene.environmentIntensity = ei;
  const k = new THREE.SpotLight(0xdfe9ff, key, 0, angle, penumbra, 0);
  k.castShadow = true; k.shadow.mapSize.set(1024, 1024); k.shadow.bias = -0.0003; k.shadow.radius = 6;
  scene.add(k, k.target);
  const L = { scene, key: k, floor: floor === false ? null : matteFloor(scene, floor) };
  aim(L, 8);
  return L;
}
// 主光对准 target，放在 distance 远的地方；阴影范围按这个距离取
export function aim(L, distance, target = new THREE.Vector3()) {
  const k = L.key;
  k.position.copy(target).addScaledVector(KEY_DIR, distance); k.target.position.copy(target); k.target.updateMatrixWorld();
  k.shadow.camera.near = distance * 0.35; k.shadow.camera.far = distance * 2.0; k.shadow.normalBias = distance * 0.0008;
  k.shadow.camera.updateProjectionMatrix();
}

// ================= 机位 =================
// 相机放在 look 的 (az, el, dist) 方向，再平移视线让 look 落在画面 (sx, sy) 处（像素，向右、向下为正）
export function place(cam, st) {
  const dir = V(Math.sin(st.az) * Math.cos(st.el), Math.sin(st.el), Math.cos(st.az) * Math.cos(st.el));
  const right = V(Math.cos(st.az), 0, -Math.sin(st.az)), up = right.clone().cross(dir.clone().negate());
  const ppm = H / (2 * st.dist * Math.tan(15 * DEG));   // 目标深度处每个单位长度的像素数
  const tgt = st.look.clone().addScaledVector(right, -st.sx / ppm).addScaledVector(up, st.sy / ppm);
  setCam(cam, st.look.clone().addScaledVector(dir, st.dist), tgt, 30);
  return { ppm, right, up, tgt };
}
export const mix = (a, b, u) => ({ az: a.az + (b.az - a.az) * u, el: a.el + (b.el - a.el) * u, dist: Math.exp(Math.log(a.dist) + (Math.log(b.dist) - Math.log(a.dist)) * u), look: a.look.clone().lerp(b.look, u), sx: a.sx + (b.sx - a.sx) * u, sy: a.sy + (b.sy - a.sy) * u });

// ================= 背景：中性黑，中心极弱的径向提亮 =================
export function backdrop(o = {}) {
  const { base = '#050506', glow = 'rgba(36,37,40,0.5)', cx = W / 2, cy = H * 0.47, r = 900 } = o;
  ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(cx, cy, 30, cx, cy, r); g.addColorStop(0, glow); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

// ================= 后期：轻微的静态颗粒 =================
let GR;
export function filmGrain(t, k = 0.035) {
  if (k <= 0) return;
  if (!GR) { GR = document.createElement('canvas'); GR.width = GR.height = 512; const g = GR.getContext('2d'), id = g.createImageData(512, 512), r = rng(2026); for (let i = 0; i < id.data.length; i += 4) { const v = r() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; } g.putImageData(id, 0, 0); }
  // 颗粒是静态的：每一帧用同一个图案。静帧上和“每帧换一个偏移”看不出区别，但每帧都换的话，编码器要为整幅噪声花掉九成以上的码率
  ctx.save(); ctx.globalAlpha = k; ctx.globalCompositeOperation = 'lighter';
  for (let y = 0; y < H; y += 512) for (let x = 0; x < W; x += 512) ctx.drawImage(GR, x, y);
  ctx.restore();
}

// ================= 磁感线 =================
// 屏幕空间等宽的发光带：每个点沿切线展开成一条朝向相机的带子，片元里按离中心线的距离画“细亮芯 + 柔光晕”，
// 再叠一个沿线流动的亮点（从 N 极流向 S 极）。不依赖后期辉光：core.js 的 bloomPass 有亮度阈值，细线会被滤掉。
const FU = { uT: { value: 0 }, uRes: { value: new THREE.Vector2(W * PR, H * PR) } };
export const fieldT = t => { FU.uT.value = t; };
const FIELD_VS = `
attribute vec3 aTan; attribute float aSide; attribute float aU; attribute float aPh;
uniform vec2 uRes; uniform float uW; uniform float uTap; uniform vec2 uTw; uniform float uNear; uniform vec2 uNw;
varying float vS; varying float vU; varying float vPh; varying float vR; varying vec3 vW;
void main() {
  vec4 c0 = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vec4 c1 = projectionMatrix * modelViewMatrix * vec4(position + aTan * 0.02, 1.0);
  vec2 d = (c1.xy / c1.w - c0.xy / c0.w) * uRes;
  float l = length(d);
  vec2 dir = l > 1e-4 ? d / l : vec2(1.0, 0.0);
  float r = length(position);
  float wk = mix(1.0, uTap, smoothstep(uTw.x, uTw.y, r));   // 线宽随离磁铁的距离收窄：远端更细
  wk *= mix(uNear, 1.0, smoothstep(uNw.x, uNw.y, r));        // 贴着磁极的那一段收得更细：线在这里最密，不至于叠成一片白
  c0.xy += vec2(-dir.y, dir.x) * aSide * uW * wk / uRes * 2.0 * c0.w;
  gl_Position = c0; vS = aSide; vU = aU; vPh = aPh; vR = r;
  vW = (modelMatrix * vec4(position, 1.0)).xyz;
}`;
const FIELD_FS = `
uniform vec3 uCol; uniform float uA; uniform float uT; uniform float uFlow; uniform float uK; uniform float uSp; uniform float uR0; uniform float uR1;
uniform vec3 uBc; uniform vec3 uBh; uniform float uMed; uniform float uBs; uniform float uFl; uniform vec2 uFy; uniform float uIn;
varying float vS; varying float vU; varying float vPh; varying float vR; varying vec3 vW;
float sdBox(vec3 p, vec3 b) { vec3 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0); }
void main() {
  float d = abs(vS);
  float core = 1.0 - smoothstep(0.10, 0.26, d);
  float halo = exp(-d * d * 4.5) * 0.22;
  float ph = fract(vU * uK - uT * uSp + vPh);
  float q = (ph - 0.5) * 5.5;
  float pulse = exp(-q * q);
  float fade = 1.0 - smoothstep(uR0, uR1, vR); fade *= fade;   // 平方：远端淡得更柔，不会在半空留下一圈明显的边
  // 穿过物体：线在物体表面处亮成一个点（uMed = 0 不启用）；靠近台面时淡出（uFl = 0 不启用）
  vec3 rel = vW - uBc;
  float sd = sdBox(rel, uBh);
  float bead = exp(-sd * sd / (uBs * uBs)) * uMed;
  vec2 fp = vec2(step(abs(rel.x), uBh.x), step(abs(rel.z), uBh.z));
  float fl = mix(1.0, smoothstep(uFy.x, uFy.y, vW.y), uFl * (1.0 - fp.x * fp.y));
  // 在物体顶面以下、底面范围以内的那一段（透过物体看）：变暗一些（uIn = 1 不启用）
  float low = fp.x * fp.y * (1.0 - smoothstep(uBc.y + uBh.y - 0.03, uBc.y + uBh.y + 0.03, vW.y));
  fl *= mix(1.0, uIn, low);
  float a = uA * fade * fl * (core * (0.55 + 1.2 * uFlow * pulse) + halo * (0.5 + 1.0 * uFlow * pulse));
  a += uA * fade * bead * (core * 1.5 + halo * 1.3);
  vec3 col = mix(uCol, vec3(1.0), clamp(bead * core * 0.6, 0.0, 1.0));
  gl_FragColor = vec4(col * a, 1.0);
  #include <colorspace_fragment>
}`;
// width：带子的半宽（像素）；pulses：一条线上有几个流动亮点；speed：亮点流速（每秒走几段）；
// tap / tw：线宽从 1 收窄到 tap（离磁铁中心 uTw.x → uTw.y）；med / bs：穿过物体时表面亮点的强度和大小（世界单位）；fl / fy：靠近台面时淡出；
// inside：物体顶面以下、底面范围以内的那一段的亮度系数（透过物体看）；near / nw：离磁铁中心 nw[0] 以内线宽乘 near，到 nw[1] 恢复原宽（默认 1 不收）
export function fieldLineMat(o = {}) {
  const { col = 0x8fe6ff, width = 6, pulses = 2, speed = 0.3, tap = 1, tw = [1, 2], med = 0, bs = 0.03, fl = 0, fy = [0, 1], inside = 1, near = 1, nw = [1, 2] } = o;
  return new THREE.ShaderMaterial({
    uniforms: { uT: FU.uT, uRes: FU.uRes, uCol: { value: new THREE.Color(col) }, uW: { value: width * PR }, uA: { value: 1 }, uFlow: { value: 1 }, uK: { value: pulses }, uSp: { value: speed }, uR0: { value: 1e6 }, uR1: { value: 1e6 + 1 },
      uTap: { value: tap }, uTw: { value: new THREE.Vector2(tw[0], tw[1]) }, uNear: { value: near }, uNw: { value: new THREE.Vector2(nw[0], nw[1]) }, uBc: { value: new THREE.Vector3() }, uBh: { value: new THREE.Vector3(1, 1, 1) }, uMed: { value: med }, uBs: { value: bs }, uFl: { value: fl }, uFy: { value: new THREE.Vector2(fy[0], fy[1]) }, uIn: { value: inside } },
    vertexShader: FIELD_VS, fragmentShader: FIELD_FS, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    // 纯加色：颜色相加、alpha 不动。three 自带的 AdditiveBlending 会把 alpha 也加上去，淡出的线尾会变成不透明的黑线压在背景上
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
}
// 把一条折线做成带子：每个点两个顶点（左右各一），aU 沿弧长 0–1，aPh 是这条线的随机相位
export function ribbonGeo(pts, phase = 0) {
  const n = pts.length, pos = [], tan = [], side = [], u = [], ph = [], idx = [], cum = [0];
  for (let i = 1; i < n; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const L = cum[n - 1] || 1;
  for (let i = 0; i < n; i++) {
    const t = pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize();
    for (const s of [-1, 1]) { pos.push(pts[i].x, pts[i].y, pts[i].z); tan.push(t.x, t.y, t.z); side.push(s); u.push(cum[i] / L); ph.push(phase); }
    if (i < n - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aTan', new THREE.Float32BufferAttribute(tan, 3));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1)); g.setAttribute('aU', new THREE.Float32BufferAttribute(u, 1)); g.setAttribute('aPh', new THREE.Float32BufferAttribute(ph, 1));
  g.setIndex(idx); return g;
}
// 两磁极模型：N 极 +q、S 极 −q，两个磁荷放在磁铁内部（离两端各 0.3·len），磁铁轴沿本地 y，N 在 +y。
// 场线从 N 磁荷周围半径 0.26·len 的球面上出发，沿磁场方向积分（RK4）：穿出磁铁表面后，大角度的绕回 S 端、钻进磁铁本体即停，
// 小角度的几乎直着往前，到 maxR 为止。seeds：[[与磁铁轴的夹角, 方位角], …]
export function traceField(o) {
  const { len = 1.4, w = 0.7, seeds, maxR = 4.5, h = 0.03, steps = 900, inset = 0.3, rho = 0.26 * len } = o;
  const N = V(0, len * (0.5 - inset), 0), S = V(0, -len * (0.5 - inset), 0), hw = w / 2, hl = len / 2;
  const inside = p => Math.abs(p.x) < hw && Math.abs(p.z) < hw && Math.abs(p.y) < hl;
  const Bv = p => { const a = p.clone().sub(N), b = p.clone().sub(S), ra = a.length(), rb = b.length(); return a.multiplyScalar(1 / (ra * ra * ra)).sub(b.multiplyScalar(1 / (rb * rb * rb))); };
  return seeds.map(([th, ph]) => {
    const p = N.clone().add(V(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)).multiplyScalar(rho)), pts = [p.clone()];
    let out = !inside(p);
    for (let i = 0; i < steps; i++) {
      const k1 = Bv(p).normalize(), k2 = Bv(p.clone().addScaledVector(k1, h / 2)).normalize(), k3 = Bv(p.clone().addScaledVector(k2, h / 2)).normalize(), k4 = Bv(p.clone().addScaledVector(k3, h)).normalize();
      p.addScaledVector(k1.add(k2.multiplyScalar(2)).add(k3.multiplyScalar(2)).add(k4).normalize(), h); pts.push(p.clone());
      if (inside(p)) { if (out) break; } else out = true;   // 出去以后再钻回磁铁本体：到 S 端了
      if (p.length() > maxR) break;
    }
    return pts;
  });
}

// ================= 发光粒子 =================
// n 个加色混合的光点：set(i, x, y, z, k) 设第 i 个的位置和亮度（0–1），改完调 flush()
export function glowPoints(n, o = {}) {
  const { size = 0.1, col = 0xf0cf8a } = o;
  const pos = new Float32Array(n * 3), colr = new Float32Array(n * 3), base = new THREE.Color(col);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(colr, 3));
  const m = new THREE.PointsMaterial({ map: HALO, size, sizeAttenuation: true, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 4;
  return {
    pts, m, pos,
    set(i, x, y, z, k = 1) { pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; colr[i * 3] = base.r * k; colr[i * 3 + 1] = base.g * k; colr[i * 3 + 2] = base.b * k; },
    flush() { g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; },
  };
}
