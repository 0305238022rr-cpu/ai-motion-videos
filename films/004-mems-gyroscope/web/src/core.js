// 公共库：渲染器、后期、缓动、文字、面板、图表、镜头工具
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const W = 1920, H = 1080;
export const PR = parseFloat(new URLSearchParams(location.search).get('pr') || '1.0');
export const out = document.getElementById('out'), ctx = out.getContext('2d');
export const glc = document.createElement('canvas');
export const renderer = new THREE.WebGLRenderer({ canvas: glc, antialias: true, preserveDrawingBuffer: true, alpha: true });
renderer.setPixelRatio(PR); renderer.setSize(W, H, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.setClearColor(0, 0);
renderer.localClippingEnabled = true;   // 制造镜头里用裁剪面做“释放”动画
export const ENV = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

// ================= 缓动与随机 =================
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, u) => a + (b - a) * u;
export const sm = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
export const eio = u => (u = clamp(u), u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
export const eo = u => 1 - Math.pow(1 - clamp(u), 3);
export const win = (t, a, b, fi = .25, fo = .25) => Math.min(sm(a, a + fi, t), 1 - sm(b - fo, b, t));
export const steps = (t, times, dur = 0.4) => times.reduce((s, x) => s + eo((t - x) / dur), 0) / times.length;
export const wob = t => 0.5 * Math.sin(t * 31.7) + 0.3 * Math.sin(t * 53.1 + 1.3) + 0.2 * Math.sin(t * 97.3 + 0.7);
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let x = s; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export function setCam(cam, pos, look, fov) { cam.position.copy(pos); cam.lookAt(look); if (fov) cam.fov = fov; cam.updateProjectionMatrix(); }
export function proj(v, cam, x0 = 0, w = W) { const p = v.clone().project(cam); return { x: x0 + (p.x + 1) / 2 * w, y: (1 - p.y) / 2 * H }; }

// ================= 场景与材质 =================
export function newScene(ei = 0.6, env = ENV) { const s = new THREE.Scene(); s.environment = env; s.environmentIntensity = ei; return s; }
export function keyLight(scene, pos, int = 2.5, size = 14) {
  const l = new THREE.DirectionalLight(0xffffff, int); l.position.copy(pos); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -0.0004; l.shadow.radius = 5;
  Object.assign(l.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 0.5, far: 120 }); scene.add(l); scene.add(l.target); return l;
}
export function rimLight(scene, pos, color = 0xa8c4ff, int = 1.5) { const l = new THREE.DirectionalLight(color, int); l.position.copy(pos); scene.add(l); return l; }
export const glowMat = (c, o = 0.9) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
export function canvasTex(w, h, fn, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
export const noiseTex = (base, amt, seed, sz = 512) => canvasTex(sz, sz, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); const id = g.getImageData(0, 0, w, h), r = rng(seed); for (let i = 0; i < id.data.length; i += 4) { const n = (r() - 0.5) * amt; id.data[i] += n; id.data[i + 1] += n; id.data[i + 2] += n; } g.putImageData(id, 0, 0); });
// ================= 金属质感 =================
// 摄影棚环境：暗房间 + 顶部柔光箱 + 几条灯带。金属表面反射的是这些灯，所以有高光、有渐变；换成均匀的亮房间就会像塑料
function studioEnv() {
  const s = new THREE.Scene(), C = (c, k = 1) => new THREE.Color(c).multiplyScalar(k);
  const quad = (w, h, pos, rot, mat) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(...pos); m.rotation.set(...rot); s.add(m); };
  const lit = (c, k) => new THREE.MeshBasicMaterial({ color: C(c, k), side: THREE.DoubleSide });
  // 亮度是线性辐射值：顶面反射柔光箱（最亮），朝镜头的侧壁和剖面反射前墙（中等），朝下的面反射地面（最暗）
  quad(90, 90, [0, -24, 0], [-Math.PI / 2, 0, 0], lit(0xffffff, 0.7));               // 地面（侧壁从斜上方看过去反射的是它，不能太暗）
  quad(90, 60, [0, 6, -44], [0, 0, 0], lit(0xe8eeff, 0.45));                        // 后墙
  quad(90, 60, [0, 6, 44], [0, Math.PI, 0], lit(0xfff6ea, 1.6));                    // 前墙（相机这一侧）：剖面和正对镜头的面反射它
  quad(90, 60, [-44, 6, 0], [0, Math.PI / 2, 0], lit(0xf4f6ff, 0.6));               // 左墙
  quad(90, 60, [44, 6, 0], [0, -Math.PI / 2, 0], lit(0xfff0e0, 0.45));              // 右墙
  quad(90, 90, [0, 30, 0], [Math.PI / 2, 0, 0], lit(0xffffff, 0.3));                // 天花板
  const soft = canvasTex(256, 256, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, '#fff'); gr.addColorStop(0.5, '#a8a8a8'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, false);
  quad(46, 44, [-2, 29, -14], [Math.PI / 2, 0, 0], new THREE.MeshBasicMaterial({ map: soft, color: C(0xffffff, 1.1), side: THREE.DoubleSide }));   // 顶部柔光箱：俯视 40°–90° 的顶面都反射到它
  quad(60, 2.2, [0, 9, -43], [0, 0, 0], lit(0xdfe8ff, 9));                          // 后墙灯带（冷）：落在倒角和背面
  quad(2.2, 40, [-43, 10, 0], [0, Math.PI / 2, 0], lit(0xfff1dc, 8));               // 左墙灯带（暖）
  quad(14, 9, [22, 12, 43], [0, Math.PI, 0], lit(0xffffff, 1.6));                   // 右前方的补光箱
  return new THREE.PMREMGenerator(renderer).fromScene(s, 0.03).texture;
}
export const STUDIO = studioEnv();
// 拉丝 + 颗粒：让金属表面不那么“完美”，粗糙度和凹凸都用它。UV 以 µm 为单位时 repeat 取 1/96（一张贴图铺 96 µm）
function grainTex() {
  return canvasTex(512, 512, (g, w, h) => {
    const id = g.createImageData(w, h), r = rng(1234), row = new Float32Array(h);
    for (let y = 0; y < h; y++) row[y] = r();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const st = 0.5 * row[y] + 0.25 * row[(y + 1) % h] + 0.25 * row[(y + h - 1) % h];            // 沿 U 方向的拉丝
      const br = 0.5 + 0.5 * Math.sin(x / w * 12.566 + row[(y * 7) % h] * 6.283);                 // 条纹沿长度方向缓慢起伏
      const v = 196 + 34 * st * (0.55 + 0.45 * br) + 12 * (r() - 0.5);                               // 灰度 0.73–0.95，平均约 0.82
      const k = (y * w + x) * 4; id.data[k] = id.data[k + 1] = id.data[k + 2] = v; id.data[k + 3] = 255;
    }
    g.putImageData(id, 0, 0);
  }, false);
}
const GRAIN = {};
export const grain = (rep = 1 / 96) => GRAIN[rep] || (GRAIN[rep] = (() => { const t = grainTex(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); return t; })());
// 盖板这类大块拉丝金属用：一张贴图铺满一个面（repeat = 1），一行纹理在屏幕上约等于一个像素；细颗粒贴图铺在大面上会被缩小成扫描线
function brushTex() {
  return canvasTex(1024, 256, (g, w, h) => {
    const id = g.createImageData(w, h), r = rng(4321), row = new Float32Array(h);
    for (let y = 0; y < h; y++) row[y] = r();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const st = 0.5 * row[y] + 0.25 * row[(y + 1) % h] + 0.25 * row[(y + h - 1) % h];            // 沿 U 方向的拉丝
      const br = 0.5 + 0.5 * Math.sin(x / w * 12.566 + row[(y * 7) % h] * 6.283);                 // 条纹沿长度方向缓慢起伏
      const v = 196 + 30 * st * (0.6 + 0.4 * br) + 8 * (r() - 0.5);                                // 灰度 0.75–0.93，平均约 0.82
      const k = (y * w + x) * 4; id.data[k] = id.data[k + 1] = id.data[k + 2] = v; id.data[k + 3] = 255;
    }
    g.putImageData(id, 0, 0);
  }, false);
}
const BRUSH = {};
export const brush = (repX = 1, repY = 1) => BRUSH[repX + '|' + repY] || (BRUSH[repX + '|' + repY] = (() => { const t = brushTex(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repX, repY); return t; })());
// 金属 / 硅的材质：不加清漆层（clearcoat 是塑料感的主要来源），靠环境反射出光泽。tex：拉丝贴图；bump：凹凸强度
export function metalMat(color, o = {}) {
  const { rough = 0.3, metal = 1, emissive = 0x000000, tex = null, bump = 0.5, ...rest } = o;
  const m = new THREE.MeshPhysicalMaterial({ color, metalness: metal, roughness: tex ? rough / 0.82 : rough, emissive, emissiveIntensity: 0, ...rest });
  if (tex) { m.roughnessMap = tex; m.bumpMap = tex; m.bumpScale = bump; }
  return m;
}
// 倒角盒子：把棱边磨掉一圈，高光会落在棱上（金属感的主要来源）。f 列出哪些面的棱要倒角，例如 { x0: 1, x1: 1, y1: 1, z1: 1 }；
// 两条棱的倒角在两面之间平滑过渡，看起来是圆角。UV 用盒子自身的尺寸（µm），贴图按 repeat 平铺；swapY：顶面 / 底面的拉丝方向沿 z
export function chamferBox(x0, x1, y0, y1, z0, z1, c = 0, f = {}, swapY = false) {
  const h = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2];   // 和 BoxGeometry 一样以中心为原点，调用方照旧按中心定位
  const on = [s => (s < 0 ? !!f.x0 : !!f.x1), s => (s < 0 ? !!f.y0 : !!f.y1), s => (s < 0 ? !!f.z0 : !!f.z1)], S = [-1, 1];
  const pos = [], nor = [], uv = [];
  const vert = (s, ax) => [0, 1, 2].map(k => s[k] * (h[k] - (k === ax || !on[k](s[k]) ? 0 : c)));   // 角 s 上、属于 ax 面的顶点
  const tri = (a, b, d, na, nb, nd) => {                                                              // na…：三个顶点各自的法线
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (Math.hypot(n[0], n[1], n[2]) < 1e-9) return;
    const flip = n[0] * (a[0] + b[0] + d[0]) + n[1] * (a[1] + b[1] + d[1]) + n[2] * (a[2] + b[2] + d[2]) < 0;
    for (const [p, q] of flip ? [[a, na], [d, nd], [b, nb]] : [[a, na], [b, nb], [d, nd]]) {
      pos.push(p[0], p[1], p[2]); nor.push(q[0], q[1], q[2]);
      if (Math.abs(q[0]) > 0.5) uv.push(p[2], p[1]); else if (Math.abs(q[1]) > 0.5) uv.push(swapY ? p[2] : p[0], swapY ? p[0] : p[2]); else uv.push(p[0], p[1]);
    }
  };
  const e = k => [0, 1, 2].map(i => (i === k ? 1 : 0));
  for (let k = 0; k < 3; k++) { const a = (k + 1) % 3, b = (k + 2) % 3;                                // 六个主面
    for (const s of S) { const n = e(k).map(v => v * s), q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { const t = [0, 0, 0]; t[k] = s; t[a] = u; t[b] = v; return t; });
      tri(vert(q[0], k), vert(q[1], k), vert(q[2], k), n, n, n); tri(vert(q[0], k), vert(q[2], k), vert(q[3], k), n, n, n); } }
  for (let k = 0; k < 3; k++) { const a = (k + 1) % 3, b = (k + 2) % 3;                                // 十二条棱的倒角面
    for (const sa of S) for (const sb of S) { if (!on[a](sa) || !on[b](sb)) continue;
      const na = e(a).map(v => v * sa), nb = e(b).map(v => v * sb), mk = (sk, ax) => { const t = [0, 0, 0]; t[k] = sk; t[a] = sa; t[b] = sb; return vert(t, ax); };
      tri(mk(-1, a), mk(1, a), mk(1, b), na, na, nb); tri(mk(-1, a), mk(1, b), mk(-1, b), na, nb, nb); } }
  for (const sx of S) for (const sy of S) for (const sz of S) {                                       // 八个角
    if (!on[0](sx) || !on[1](sy) || !on[2](sz)) continue; const s = [sx, sy, sz];
    tri(vert(s, 0), vert(s, 1), vert(s, 2), [sx, 0, 0], [0, sy, 0], [0, 0, sz]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
export const ALL = { x0: 1, x1: 1, y0: 1, y1: 1, z0: 1, z1: 1 };
export const cbox = (w, h, d, c, f = ALL, swapY = false) => chamferBox(-w / 2, w / 2, -h / 2, h / 2, -d / 2, d / 2, c, f, swapY);
export const HALO = canvasTex(128, 128, g => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });
export const haloSprite = (c, o = 0.8) => new THREE.Sprite(new THREE.SpriteMaterial({ map: HALO, color: c, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
export function shadowFloor(S, y = 0, op = 0.5) { const m = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ opacity: op })); m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; S.add(m); return m; }
export { THREE, RoundedBoxGeometry };

// ================= 后期：辉光、景深、暗角 =================
const B1 = document.createElement('canvas'); B1.width = W / 4; B1.height = H / 4; const b1 = B1.getContext('2d');
const B2 = document.createElement('canvas'); B2.width = W / 8; B2.height = H / 8; const b2 = B2.getContext('2d');
export function bloomPass(k) {
  if (k <= 0) return;
  b1.clearRect(0, 0, B1.width, B1.height); b1.filter = 'blur(4px) brightness(0.55) contrast(6)'; b1.drawImage(glc, 0, 0, B1.width, B1.height); b1.filter = 'none';
  b2.clearRect(0, 0, B2.width, B2.height); b2.filter = 'blur(5px)'; b2.drawImage(B1, 0, 0, B2.width, B2.height); b2.filter = 'none';
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = clamp(k); ctx.drawImage(B1, 0, 0, W, H); ctx.globalAlpha = clamp(k * 0.8); ctx.drawImage(B2, 0, 0, W, H); ctx.restore();
}
const DC = document.createElement('canvas'); DC.width = W; DC.height = H; const dctx = DC.getContext('2d');
// 景深（近似）：以 (cx, cy) 为圆心，r0 以内保持清晰，r1 以外完全模糊
export function dofPass(cx, cy, r0, r1, blur) {
  if (blur < 0.3) return;
  dctx.globalCompositeOperation = 'copy'; dctx.filter = `blur(${blur.toFixed(1)}px)`; dctx.drawImage(glc, 0, 0, W, H); dctx.filter = 'none';
  dctx.globalCompositeOperation = 'destination-in'; const g = dctx.createRadialGradient(cx, cy, r0, cx, cy, r1); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)'); dctx.fillStyle = g; dctx.fillRect(0, 0, W, H);
  ctx.drawImage(DC, 0, 0);
}
let VIG; export function vignette() { if (!VIG) { VIG = document.createElement('canvas'); VIG.width = W; VIG.height = H; const g = VIG.getContext('2d'); const gr = g.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 1.05); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.55)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); } ctx.drawImage(VIG, 0, 0); }
export function background(c1, c2, cx = W * 0.5, cy = H * 0.42) { const g = ctx.createRadialGradient(cx, cy, 60, W * 0.5, H * 0.5, W * 0.75); g.addColorStop(0, c1); g.addColorStop(1, c2); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
// 画面抖动：下一次 draw3D 把 3D 画面放大 2% 再平移 (x, y) 像素，四边不会露黑；画完自动复位
let SHX = 0, SHY = 0; export function shake(x, y) { SHX = x; SHY = y; }
export function draw3D(scene, cam, bloom = 0.25) {
  renderer.setViewport(0, 0, W, H); renderer.render(scene, cam);
  if (SHX || SHY) ctx.drawImage(glc, -19 + SHX, -11 + SHY, W + 38, H + 22); else ctx.drawImage(glc, 0, 0, W, H);
  SHX = SHY = 0; bloomPass(bloom);
}
// 放大镜：在 (cx, cy) 画一个半径 r 的圆窗，里面是同一场景用另一台相机拍的画面
export function lens(cx, cy, r, scene, cam, ring = CYAN, alpha = 1) {
  if (alpha <= 0.003) return;
  const d = Math.round(r * 2), x = Math.round(cx - r), y = Math.round(cy - r);
  renderer.setViewport(x, H - y - d, d, d); renderer.setScissor(x, H - y - d, d, d); renderer.setScissorTest(true); renderer.render(scene, cam);
  renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H);
  ctx.save(); ctx.globalAlpha = clamp(alpha); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip(); ctx.fillStyle = '#0b0f15'; ctx.fillRect(x, y, d, d);
  ctx.drawImage(glc, x * PR, y * PR, d * PR, d * PR, x, y, d, d); ctx.restore();
  ctx.save(); ctx.globalAlpha = clamp(alpha); ctx.strokeStyle = ring; ctx.lineWidth = 3; ctx.shadowColor = ring; ctx.shadowBlur = 16; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
}
export function flash(a) { if (a <= 0.003) return; ctx.save(); ctx.globalAlpha = clamp(a); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
export function black(a) { if (a <= 0.003) return; ctx.save(); ctx.globalAlpha = clamp(a); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.restore(); }

// ================= 文字与面板 =================
export const SANS = '"Noto Sans CJK SC"', SERIF = '"Noto Serif CJK SC"', MONO = '"DejaVu Sans Mono", "Noto Sans CJK SC"', GOLD = '#f0cf8a', CYAN = '#8fe6ff', RED = '#ff7a64';
// 文字里的 _{…} 画成下标：'a_{x}'、'C_{1}'、'竖直方向加速度 a_{z}（示意）'
const SUBRE = /_\{([^}]*)\}/;
function splitSub(s) { const out = []; let rest = s; for (;;) { const m = SUBRE.exec(rest); if (!m) { if (rest) out.push([rest, false]); return out; } if (m.index) out.push([rest.slice(0, m.index), false]); out.push([m[1], true]); rest = rest.slice(m.index + m[0].length); } }
const subFont = (size, weight, font, sub) => `${weight} ${sub ? Math.round(size * 0.62) : size}px ${font}`;
// 量宽度（c 是任意 2D 上下文）
export function richWidth(c, s, size, weight = 500, font = SANS) { let w = 0; for (const [t, sub] of splitSub(s)) { c.font = subFont(size, weight, font, sub); w += c.measureText(t).width; } return w; }
// 画字（c 是任意 2D 上下文；下标用小一号的字、往下挪一点），返回总宽度
export function richDraw(c, s, x, y, o = {}) {
  const { size = 40, weight = 500, color = '#fff', align = 'center', font = SANS, ls = 0 } = o, ps = splitSub(s);
  const ws = ps.map(([t, sub]) => { c.font = subFont(size, weight, font, sub); return c.measureText(t).width + ls * t.length; });
  const w = ws.reduce((a, b) => a + b, 0); let cx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  c.textAlign = 'left'; c.fillStyle = color; if (ls) c.letterSpacing = ls + 'px';
  ps.forEach(([t, sub], k) => { c.font = subFont(size, weight, font, sub); c.fillText(t, Math.round(cx), Math.round(y + (sub ? size * 0.2 : 0))); cx += ws[k]; });
  return w;
}
export function txt(s, x, y, o = {}) {
  const { size = 40, shadow = 0.7, alpha = 1 } = o;
  if (alpha <= 0.003) return;
  ctx.save(); ctx.globalAlpha = clamp(alpha);
  if (shadow) { ctx.shadowColor = `rgba(0,0,0,${shadow})`; ctx.shadowBlur = size * 0.35; ctx.shadowOffsetY = 2; }
  richDraw(ctx, s, x, y, o); ctx.restore();
}
export function tw(s, size, weight = 500, font = SANS) { ctx.save(); const w = richWidth(ctx, s, size, weight, font); ctx.restore(); return w; }
export function line(x1, y1, x2, y2, col = '#fff', w = 2, a = 1) { if (a <= 0.003) return; ctx.save(); ctx.globalAlpha = clamp(a); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore(); }
export function dot(x, y, r, col, a = 1) { if (a <= 0.003) return; ctx.save(); ctx.globalAlpha = clamp(a); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.restore(); }
export function plate(x, y, w, h, a = 0.6, r = 12) {
  if (a <= 0.003) return; ctx.save(); ctx.globalAlpha = clamp(a) * 0.66; ctx.fillStyle = '#05070c'; ctx.beginPath(); ctx.roundRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h), r); ctx.fill();
  ctx.globalAlpha = clamp(a) * 0.5; ctx.strokeStyle = 'rgba(150,175,215,0.22)'; ctx.lineWidth = 1; ctx.stroke(); ctx.restore();
}
export function chip(s, x, y, a, col = GOLD, size = 30) {
  if (a <= 0.003) return; const w = tw(s, size, 700) + 40; ctx.save(); ctx.globalAlpha = clamp(a); ctx.fillStyle = 'rgba(8,10,16,0.78)'; ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(x, y - size - 6, w, size + 26, 10); ctx.fill(); ctx.stroke(); ctx.restore();
  txt(s, x + 20, y + 4, { size, weight: 700, align: 'left', color: col, alpha: a, shadow: 0 }); return w;
}
export function chainRow(items, y, t, t0, dt, tEnd, size = 30, x0 = null, times = null) {
  const ws = items.map(s => tw(s, size, 700) + 40), gap = 52, total = ws.reduce((a, b) => a + b, 0) + gap * (items.length - 1);
  let x = x0 === null ? Math.round((W - total) / 2) : x0;
  items.forEach((s, i) => {
    const ti = times ? times[i] : t0 + i * dt, a = win(t, ti, tEnd, 0.18, 0.3);
    if (a > 0) { const p = eo((t - ti) / 0.3); chip(s, x, Math.round(y + (1 - p) * 14), a, i === items.length - 1 ? CYAN : GOLD, size); if (i > 0) txt('→', x - gap / 2, y + 2, { size, weight: 700, color: '#dfe6f2', alpha: a, shadow: 0 }); }
    x += ws[i] + gap;
  });
}
// 引线标签：p 是画面上的点，文字在 (lx, ly)
export function callout(p, lx, ly, title, sub, a, col = '#fff', size = 34) {
  if (a <= 0.003) return;
  line(p.x + 6, p.y, lx - 20, ly - 12, col, 1.5, a * 0.7); dot(p.x, p.y, 5, col, a);
  txt(title, lx, ly, { size, align: 'left', weight: 700, color: col, alpha: a });
  if (sub) txt(sub, lx, ly + 40, { size: 24, align: 'left', color: '#c9ced8', alpha: a });
}
// 读数面板：rows = [[标签, 数值, 颜色], ...]
export function readout(x, y, w, rows, a, rowH = 50) {
  if (a <= 0.003) return; plate(x, y, w, rows.length * rowH + 36, a);
  rows.forEach(([label, value, col], i) => { const yy = y + 52 + i * rowH;
    txt(label, x + 26, yy, { size: 26, align: 'left', color: '#cfd6e2', alpha: a, shadow: 0 });
    txt(value, x + w - 26, yy, { size: 32, align: 'right', font: MONO, weight: 700, color: col || '#fff', alpha: a, shadow: 0 }); });
}
// 比例尺：px 是这段长度在画面上的像素数
export function scaleBar(x, y, px, label, a) {
  if (a <= 0.003 || px < 4) return; ctx.save(); ctx.globalAlpha = clamp(a); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 6; ctx.beginPath(); ctx.moveTo(x, y - 9); ctx.lineTo(x, y); ctx.lineTo(x + px, y); ctx.lineTo(x + px, y - 9); ctx.stroke(); ctx.restore();
  txt(label, x + px / 2, y - 16, { size: 26, font: MONO, weight: 700, alpha: a });
}
// 应用段左上角的面板：第几个应用 + 标题 + 一句话说明（应用段不放字幕，只用这块面板）
export function appHeader(t, t0, t1, idx, title, desc) {
  const a = win(t, t0 + 0.25, t1 - 0.05, 0.25, 0.2); if (a <= 0.003) return;
  const x = 80, y = 64, w = 600;
  plate(x, y, w, 156, a);
  ctx.save(); ctx.globalAlpha = clamp(a); ctx.fillStyle = GOLD; ctx.beginPath(); ctx.roundRect(x, y + 14, 5, 128, 2); ctx.fill(); ctx.restore();
  txt(`应用 ${idx} / 3`, x + 30, y + 48, { size: 24, align: 'left', weight: 700, color: CYAN, alpha: a, shadow: 0 });
  for (let k = 0; k < 3; k++) dot(x + w - 36 - (2 - k) * 28, y + 40, k === idx - 1 ? 7 : 5, k === idx - 1 ? GOLD : '#566173', a);
  txt(title, x + 30, y + 100, { size: 42, align: 'left', weight: 800, alpha: a, shadow: 0 });
  txt(desc, x + 30, y + 138, { size: 24, align: 'left', color: '#c9ced8', alpha: a, shadow: 0 });
}
export function bottomShade(h, a) { if (a <= 0.003) return; ctx.save(); ctx.globalAlpha = clamp(a); const g = ctx.createLinearGradient(0, H - h, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.45, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0.9)'); ctx.fillStyle = g; ctx.fillRect(0, H - h, W, h); ctx.restore(); }
export function caption(s, a) {
  if (a <= 0.003) return;
  ctx.save(); ctx.globalAlpha = a * 0.55; const g = ctx.createLinearGradient(0, H - 190, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.85)'); ctx.fillStyle = g; ctx.fillRect(0, H - 190, W, 190); ctx.restore();
  txt(s, W / 2, H - 70, { size: 44, ls: 1, shadow: 0.9, alpha: a });
}

// 折线图
export function chart(o) {
  const { x, y, w, h, alpha = 1, title, xl, yl, xr, yr, series = [], xt = [], yt = [], legend = false, hline = null, compact = false } = o;
  if (alpha <= 0.003) return;
  plate(x, y, w, h, alpha);
  if (title) txt(title, x + 22, compact ? y + 34 : y + 40, { size: compact ? 22 : 26, align: 'left', weight: 700, alpha, color: '#e8ecf2', shadow: 0 });
  const px = x + (compact ? 62 : 70), py = y + (compact ? 52 : 84), pw = w - (compact ? 84 : 100), ph = h - (compact ? 86 : 134), ts = compact ? 16 : 18;
  const M = (vx, vy) => [px + (vx - xr[0]) / (xr[1] - xr[0]) * pw, py + ph - (vy - yr[0]) / (yr[1] - yr[0]) * ph];
  ctx.save(); ctx.globalAlpha = alpha * 0.25; ctx.strokeStyle = '#9fb0c8'; ctx.lineWidth = 1;
  for (const v of yt) { const [, yy] = M(xr[0], v); ctx.beginPath(); ctx.moveTo(px, yy); ctx.lineTo(px + pw, yy); ctx.stroke(); }
  ctx.restore();
  line(px, py, px, py + ph, '#c9d2de', 1.5, alpha); line(px, py + ph, px + pw, py + ph, '#c9d2de', 1.5, alpha);
  for (const v of yt) { const [, yy] = M(xr[0], v); txt(String(v), px - 10, yy + 6, { size: ts, align: 'right', font: MONO, color: '#9aa4b2', alpha, shadow: 0 }); }
  for (const v of xt) { const [xx] = M(v, yr[0]); txt(String(v), xx, py + ph + (compact ? 20 : 24), { size: ts, font: MONO, color: '#9aa4b2', alpha, shadow: 0 }); }
  if (xl) txt(xl, compact ? x + w - 22 : px + pw, compact ? y + 34 : py + ph + 46, { size: compact ? 17 : 20, align: 'right', color: '#b8c2d0', alpha, shadow: 0 });
  if (yl && !compact) txt(yl, px - 40, py - 14, { size: 19, align: 'left', color: '#b8c2d0', alpha, shadow: 0 });
  if (hline) { const [, yy] = M(xr[0], hline.v); ctx.save(); ctx.globalAlpha = alpha * 0.8; ctx.strokeStyle = hline.color; ctx.lineWidth = 1.5; ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.moveTo(px, yy); ctx.lineTo(px + pw, yy); ctx.stroke(); ctx.restore(); if (hline.label) txt(hline.label, px + pw, yy - 8, { size: 18, align: 'right', color: hline.color, alpha, shadow: 0, weight: 700 }); }
  let ly = y + 40;
  for (const sr of series) {
    if (!sr.pts || sr.pts.length < 2) continue;
    ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = sr.color; ctx.lineWidth = sr.width || 3.5; ctx.lineJoin = 'round'; ctx.shadowColor = sr.color; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.rect(px, py - 4, pw, ph + 8); ctx.clip(); ctx.beginPath();
    sr.pts.forEach(([vx, vy], i) => { const [xx, yy] = M(vx, vy); if (i) ctx.lineTo(xx, yy); else ctx.moveTo(xx, yy); });
    ctx.stroke(); ctx.restore();
    if (sr.head !== false) { const [vx, vy] = sr.pts[sr.pts.length - 1]; const [xx, yy] = M(vx, vy); dot(xx, yy, 6, sr.color, alpha); dot(xx, yy, 12, sr.color, alpha * 0.25); }
    if (legend && sr.label) { line(x + w - 210, ly - 8, x + w - 180, ly - 8, sr.color, 4, alpha); txt(sr.label, x + w - 170, ly, { size: 22, align: 'left', color: sr.color, alpha, shadow: 0, weight: 700 }); ly += 32; }
  }
}
