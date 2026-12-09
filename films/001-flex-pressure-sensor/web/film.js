// 柔性压力传感器原理 · 60 秒 · 1920×1080 · 60 帧 · 120 拍/分（一拍 0.5 秒，一小节 2 秒）
// 每一帧只由时间 t 决定：window.renderFrame(t) 画出第 t 秒的画面。改哪一段，就只需要重渲那一段。
// 常改的地方见 README.md 的“常改的地方”。
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ParametricGeometry } from 'three/addons/geometries/ParametricGeometry.js';
import { makeParticles, analyze, H0, H1 } from './particles.js';

const W = 1920, H = 1080, PR = parseFloat(new URLSearchParams(location.search).get('pr') || '1.0');
const out = document.getElementById('out'), ctx = out.getContext('2d');
const glc = document.createElement('canvas');
const renderer = new THREE.WebGLRenderer({ canvas: glc, antialias: true, preserveDrawingBuffer: true, alpha: true });
renderer.setPixelRatio(PR); renderer.setSize(W, H, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.setClearColor(0, 0);
const ENV = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const bloomC = document.createElement('canvas'); bloomC.width = W / 4; bloomC.height = H / 4; const bctx = bloomC.getContext('2d');

// ================= 工具 =================
const SANS = '"Noto Sans CJK SC"', SERIF = '"Noto Serif CJK SC"', MONO = '"DejaVu Sans Mono"', GOLD = '#f0cf8a', CYAN = '#8fe6ff', RED = '#ff7a64';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, u) => a + (b - a) * u;
const sm = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const eio = u => (u = clamp(u), u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const eo = u => 1 - Math.pow(1 - clamp(u), 3);
const win = (t, a, b, fi = .25, fo = .25) => Math.min(sm(a, a + fi, t), 1 - sm(b - fo, b, t));
const steps = (t, times, dur = 0.4) => times.reduce((s, x) => s + eo((t - x) / dur), 0) / times.length;
const wob = t => 0.5 * Math.sin(t * 31.7) + 0.3 * Math.sin(t * 53.1 + 1.3) + 0.2 * Math.sin(t * 97.3 + 0.7);
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let x = s; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
function txt(s, x, y, o = {}) {
  const { size = 40, weight = 500, color = '#fff', align = 'center', font = SANS, ls = 0, shadow = 0.7, alpha = 1 } = o;
  if (alpha <= 0.003) return;
  ctx.save(); ctx.globalAlpha = clamp(alpha); ctx.font = `${weight} ${size}px ${font}`; ctx.textAlign = align; ctx.fillStyle = color;
  if (ls) ctx.letterSpacing = ls + 'px';
  if (shadow) { ctx.shadowColor = `rgba(0,0,0,${shadow})`; ctx.shadowBlur = size * 0.35; ctx.shadowOffsetY = 2; }
  ctx.fillText(s, Math.round(x), Math.round(y)); ctx.restore();
}
function tw(s, size, weight = 500, font = SANS) { ctx.save(); ctx.font = `${weight} ${size}px ${font}`; const w = ctx.measureText(s).width; ctx.restore(); return w; }
function line(x1, y1, x2, y2, col = '#fff', w = 2, a = 1) { if (a <= 0.003) return; ctx.save(); ctx.globalAlpha = clamp(a); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore(); }
function dot(x, y, r, col, a = 1) { if (a <= 0.003) return; ctx.save(); ctx.globalAlpha = clamp(a); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.restore(); }
function plate(x, y, w, h, a = 0.6, r = 12) { if (a <= 0.003) return; ctx.save(); ctx.globalAlpha = clamp(a) * 0.66; ctx.fillStyle = '#05070c'; ctx.beginPath(); ctx.roundRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h), r); ctx.fill(); ctx.restore(); }
function chip(s, x, y, a, col = GOLD, size = 30) { if (a <= 0.003) return; const w = tw(s, size, 700) + 40; ctx.save(); ctx.globalAlpha = clamp(a); ctx.fillStyle = 'rgba(8,10,16,0.78)'; ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(x, y - size - 6, w, size + 26, 10); ctx.fill(); ctx.stroke(); ctx.restore(); txt(s, x + 20, y + 4, { size, weight: 700, align: 'left', color: col, alpha: a, shadow: 0 }); return w; }
function chainRow(items, y, t, t0, dt, tEnd, size = 30, x0 = null, times = null) {
  const ws = items.map(s => tw(s, size, 700) + 40), gap = 52, total = ws.reduce((a, b) => a + b, 0) + gap * (items.length - 1);
  let x = x0 === null ? Math.round((W - total) / 2) : x0;
  items.forEach((s, i) => {
    const ti = times ? times[i] : t0 + i * dt, a = win(t, ti, tEnd, 0.18, 0.3);
    if (a > 0) { const p = eo((t - ti) / 0.3); chip(s, x, Math.round(y + (1 - p) * 14), a, i === items.length - 1 ? CYAN : GOLD, size); if (i > 0) txt('→', x - gap / 2, y + 2, { size, weight: 700, color: '#dfe6f2', alpha: a, shadow: 0 }); }
    x += ws[i] + gap;
  });
}
function arrowDown(x, y0, y1, col, a, w = 4) { if (a <= 0.003 || y1 - y0 < 10) return; line(x, y0, x, y1 - 14, col, w, a); ctx.save(); ctx.globalAlpha = clamp(a); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x - 12, y1 - 18); ctx.lineTo(x + 12, y1 - 18); ctx.lineTo(x, y1); ctx.closePath(); ctx.fill(); ctx.restore(); }
function bottomShade(h, a) { if (a <= 0.003) return; ctx.save(); ctx.globalAlpha = clamp(a); const g = ctx.createLinearGradient(0, H - h, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.45, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0.9)'); ctx.fillStyle = g; ctx.fillRect(0, H - h, W, h); ctx.restore(); }
const TMP = [0, 1, 2].map(() => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; });
function snap(i) { const g = TMP[i].getContext('2d'); g.globalAlpha = 1; g.globalCompositeOperation = 'copy'; g.drawImage(out, 0, 0); g.globalCompositeOperation = 'source-over'; return TMP[i]; }
function zoomDraw(src, amt, alpha) {
  if (alpha <= 0.003) return; let img = src;
  if (amt > 0.004) { const g = TMP[2].getContext('2d'), n = 7; g.globalCompositeOperation = 'source-over'; for (let k = 0; k < n; k++) { const sc = 1 + amt * k / (n - 1), w = W * sc, h = H * sc; g.globalAlpha = 1 / (k + 1); g.drawImage(src, (W - w) / 2, (H - h) / 2, w, h); } g.globalAlpha = 1; img = TMP[2]; }
  ctx.save(); ctx.globalAlpha = alpha; ctx.drawImage(img, 0, 0); ctx.restore();
}
// 放大镜圈：半径随时间变大，最后铺满全屏
function lensR(t) { if (t < 13.0) return 0; if (t < 13.3) return 100 * eo((t - 13.0) / 0.3); if (t < 13.6) return 100 + 30 * (t - 13.3) / 0.3; return 130 + 1070 * Math.pow(clamp((t - 13.6) / 0.75), 2.2); }
function lensRim(r) { const a = 1 - sm(650, 1050, r); if (a <= 0.003) return; ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = CYAN; ctx.lineWidth = 3; ctx.shadowColor = CYAN; ctx.shadowBlur = 18; ctx.beginPath(); ctx.arc(W / 2, H / 2, r, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
// 放大倍数：先贴在镜圈旁边跟着长，镜圈铺满后再收到左上角
function magnifier(t) {
  if (window.CLEAN) return;
  const a = win(t, 13.0, 16.7, 0.25, 0.3); if (a <= 0) return;
  const m = Math.pow(10, 3 * eio(clamp((t - 13.0) / 1.5))), ns = '×' + (m < 10 ? m.toFixed(1) : String(Math.round(m))), wN = tw(ns, 48, 700, MONO);
  // 贴在镜圈左上方：镜圈越大，它越往左上角走，最后正好落进左上角的读数框
  const r = lensR(t), rx = W / 2 - r * 0.707 - 16, ry = H / 2 - r * 0.707 - 8, k = sm(13.8, 14.15, t);
  plate(80, 64, 330, 116, a * k);
  txt('放大', lerp(rx - wN, 108, k), lerp(ry - 46, 124, k), { size: 30, align: 'left', weight: 700, alpha: a, shadow: 0.7 });
  txt(ns, lerp(rx - wN, 196, k), lerp(ry, 128, k), { size: 48, align: 'left', font: MONO, weight: 700, color: CYAN, alpha: a, shadow: 0.7 });
  txt('示意', 108, 160, { size: 20, align: 'left', color: '#9aa4b2', alpha: a * k, shadow: 0 });
}
function flash(a) { if (a <= 0.003) return; ctx.save(); ctx.globalAlpha = clamp(a); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
function black(a) { if (a <= 0.003) return; ctx.save(); ctx.globalAlpha = clamp(a); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
function background(c1, c2) { const g = ctx.createRadialGradient(W * 0.5, H * 0.42, 60, W * 0.5, H * 0.5, W * 0.75); g.addColorStop(0, c1); g.addColorStop(1, c2); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
let VIG; function vignette() { if (!VIG) { VIG = document.createElement('canvas'); VIG.width = W; VIG.height = H; const g = VIG.getContext('2d'); const gr = g.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 1.05); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.55)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); } ctx.drawImage(VIG, 0, 0); }
function bloomPass(b) { if (b <= 0) return; bctx.clearRect(0, 0, bloomC.width, bloomC.height); bctx.filter = 'blur(8px) brightness(0.56) contrast(6)'; bctx.drawImage(glc, 0, 0, bloomC.width, bloomC.height); bctx.filter = 'none'; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = b; ctx.drawImage(bloomC, 0, 0, W, H); ctx.restore(); }
function draw3D(scene, cam, bloom = 0.25) { renderer.render(scene, cam); ctx.drawImage(glc, 0, 0, W, H); bloomPass(bloom); }
function draw3DSplit(SL, CL, SR, CR, bloom = 0.25) {
  renderer.setScissorTest(true);
  renderer.setViewport(0, 0, W / 2, H); renderer.setScissor(0, 0, W / 2, H); renderer.render(SL, CL);
  renderer.setViewport(W / 2, 0, W / 2, H); renderer.setScissor(W / 2, 0, W / 2, H); renderer.render(SR, CR);
  renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H);
  ctx.drawImage(glc, 0, 0, W, H); bloomPass(bloom);
}
function proj(v, cam, x0 = 0, w = W) { const p = v.clone().project(cam); return { x: x0 + (p.x + 1) / 2 * w, y: (1 - p.y) / 2 * H }; }
function canvasTex(w, h, fn, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const noiseTex = (base, amt, seed, sz = 512) => canvasTex(sz, sz, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); const id = g.getImageData(0, 0, w, h), r = rng(seed); for (let i = 0; i < id.data.length; i += 4) { const n = (r() - 0.5) * amt; id.data[i] += n; id.data[i + 1] += n; id.data[i + 2] += n; } g.putImageData(id, 0, 0); });
const HALO = canvasTex(128, 128, g => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });
function newScene(ei = 0.6) { const s = new THREE.Scene(); s.environment = ENV; s.environmentIntensity = ei; return s; }
function keyLight(scene, pos, int = 2.5, size = 14) {
  const l = new THREE.DirectionalLight(0xffffff, int); l.position.copy(pos); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -0.0004; l.shadow.radius = 5;
  Object.assign(l.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 0.5, far: 120 }); scene.add(l); scene.add(l.target); return l;
}
const glowMat = (c, o = 0.9) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
const haloSprite = (c, o = 0.8) => new THREE.Sprite(new THREE.SpriteMaterial({ map: HALO, color: c, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
const pointsMat = (c, size, depthTest = true) => new THREE.PointsMaterial({ map: HALO, color: c, size, sizeAttenuation: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest, toneMapped: false });
function setCam(cam, pos, look, fov) { cam.position.copy(pos); cam.lookAt(look); if (fov) cam.fov = fov; cam.updateProjectionMatrix(); }
const V = (x, y, z) => new THREE.Vector3(x, y, z);
function frustumGeo(top, bottom, h) { const g = new THREE.CylinderGeometry(top / Math.SQRT2, bottom / Math.SQRT2, h, 4, 1); g.rotateY(Math.PI / 4); g.translate(0, h / 2, 0); return g; }
const MAT = {};
function mats() {
  MAT.gold = new THREE.MeshPhysicalMaterial({ color: 0xe6b25a, metalness: 1, roughness: 0.22 });
  MAT.silver = new THREE.MeshPhysicalMaterial({ color: 0xcfd5dd, metalness: 1, roughness: 0.2 });
  MAT.steel = new THREE.MeshPhysicalMaterial({ color: 0x8e959e, metalness: 1, roughness: 0.3, clearcoat: 0.3 });
  MAT.comp = new THREE.MeshPhysicalMaterial({ color: 0x2b2e35, roughness: 0.42, metalness: 0.35, clearcoat: 0.5, clearcoatRoughness: 0.3, map: noiseTex('#3a3d44', 60, 4) });
  MAT.pi = new THREE.MeshPhysicalMaterial({ color: 0xd88a2c, roughness: 0.25, clearcoat: 0.8 });
  MAT.white = new THREE.MeshPhysicalMaterial({ color: 0xeceef1, roughness: 0.26, clearcoat: 0.7, clearcoatRoughness: 0.18 });
  MAT.dark = new THREE.MeshStandardMaterial({ color: 0x1d1f24, roughness: 0.5, metalness: 0.4 });
  MAT.floor = new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.92, metalness: 0 });
}
function shadowFloor(S, y = 0, op = 0.5) { const m = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: op })); m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; S.add(m); return m; }
function floor(S, y = 0, col) { const m = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), col ? new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 }) : MAT.floor); m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; S.add(m); return m; }

// 折线图
function chart(o) {
  const { x, y, w, h, alpha = 1, title, xl, yl, xr, yr, series = [], xt = [], yt = [], legend = false } = o;
  if (alpha <= 0.003) return;
  plate(x, y, w, h, alpha);
  if (title) txt(title, x + 22, y + 40, { size: 26, align: 'left', weight: 700, alpha, color: '#e8ecf2', shadow: 0 });
  const px = x + 70, py = y + 84, pw = w - 100, ph = h - 134;
  const M = (vx, vy) => [px + (vx - xr[0]) / (xr[1] - xr[0]) * pw, py + ph - (vy - yr[0]) / (yr[1] - yr[0]) * ph];
  ctx.save(); ctx.globalAlpha = alpha * 0.25; ctx.strokeStyle = '#9fb0c8'; ctx.lineWidth = 1;
  for (const v of yt) { const [, yy] = M(xr[0], v); ctx.beginPath(); ctx.moveTo(px, yy); ctx.lineTo(px + pw, yy); ctx.stroke(); }
  ctx.restore();
  line(px, py, px, py + ph, '#c9d2de', 1.5, alpha); line(px, py + ph, px + pw, py + ph, '#c9d2de', 1.5, alpha);
  for (const v of yt) { const [, yy] = M(xr[0], v); txt(String(v), px - 10, yy + 7, { size: 18, align: 'right', font: MONO, color: '#9aa4b2', alpha, shadow: 0 }); }
  for (const v of xt) { const [xx] = M(v, yr[0]); txt(String(v), xx, py + ph + 24, { size: 18, font: MONO, color: '#9aa4b2', alpha, shadow: 0 }); }
  if (xl) txt(xl, px + pw, py + ph + 46, { size: 20, align: 'right', color: '#b8c2d0', alpha, shadow: 0 });
  if (yl) txt(yl, px - 40, py - 14, { size: 19, align: 'left', color: '#b8c2d0', alpha, shadow: 0 });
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
function caption(s, a) {
  if (a <= 0.003) return;
  ctx.save(); ctx.globalAlpha = a * 0.55; const g = ctx.createLinearGradient(0, H - 190, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.85)'); ctx.fillStyle = g; ctx.fillRect(0, H - 190, W, 190); ctx.restore();
  txt(s, W / 2, H - 70, { size: 44, ls: 1, shadow: 0.9, alpha: a });
}
const APPS = ['① 机械臂抓握：握紧但不捏碎', '② 机器人指尖：力度刚刚好', '③ 贴在手腕上：测脉搏'];
function appHeader(t) {
  const a = win(t, 50.35, 55.7, 0.3, 0.2); if (a <= 0) return;
  const k = t < 52 ? 0 : t < 54 ? 1 : 2, t0 = 50 + 2 * k + 0.35, wd = Math.max(...APPS.map(x => tw(x, 34, 700))) + 64;
  plate(70, 56, wd, 124, a, 12);
  txt('三种常见应用', 102, 100, { size: 28, align: 'left', weight: 800, color: GOLD, alpha: a, shadow: 0 });
  const ta = sm(t0, t0 + 0.25, t), p = eo((t - t0) / 0.35);
  txt(APPS[k], 102 - Math.round((1 - p) * 20), 154, { size: 34, align: 'left', weight: 700, alpha: a * ta, shadow: 0 });
}

// ================= 小钢球 + 传感器薄膜（开头 0–5 秒 / 结尾 56–60 秒） =================
const F = {};
function buildBallScene() {
  const S = newScene(0.42); F.S = S; shadowFloor(S, -0.005, 0.55);
  // 小钢球：从上方落到薄膜上，弹几下停住（球心在组原点上方 0.5，组原点就是球底）
  F.ball = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.5, 96, 64), new THREE.MeshPhysicalMaterial({ color: 0xdfe4ea, metalness: 1, roughness: 0.1, clearcoat: 0.3, clearcoatRoughness: 0.1 }));
  ball.position.y = 0.5; ball.castShadow = true; F.ball.add(ball);
  F.low = V(0, 0, 0); S.add(F.ball);
  // 薄膜：一块柔性电路（琥珀色聚酰亚胺 + 金色走线 + 中间的敏感区）
  const FW = 6.4, FD = 4.4, PX = 320;
  const draw = (g, w, h, metal) => {
    g.fillStyle = metal ? '#000' : '#c27626'; g.fillRect(0, 0, w, h);
    if (!metal) { const r = rng(4); for (let i = 0; i < 900; i++) { g.globalAlpha = 0.05; g.fillStyle = r() < 0.5 ? '#9a5a18' : '#e8a04c'; g.beginPath(); g.arc(r() * w, r() * h, 10 + r() * 60, 0, 7); g.fill(); } g.globalAlpha = 1; }
    const cx = w / 2 + 0.5 * PX, cy = h / 2, S2 = 1.3 * PX;
    g.fillStyle = metal ? '#fff' : '#d8a84e'; g.lineWidth = 0.1 * PX; g.strokeStyle = g.fillStyle;
    g.beginPath(); g.roundRect(cx - S2 - 24, cy - S2 - 24, 2 * S2 + 48, 2 * S2 + 48, 30); g.stroke();
    for (const off of [-0.55, 0.55]) { g.beginPath(); g.moveTo(cx - S2 - 24, cy + off * PX); g.lineTo(0, cy + off * PX); g.stroke(); }
    if (!metal) {
      g.fillStyle = '#2b2c31'; g.beginPath(); g.roundRect(cx - S2, cy - S2, 2 * S2, 2 * S2, 20); g.fill();
      const r = rng(6); for (let i = 0; i < 2600; i++) { g.fillStyle = r() < 0.5 ? 'rgba(200,205,215,0.35)' : 'rgba(20,20,24,0.6)'; g.fillRect(cx - S2 + r() * 2 * S2, cy - S2 + r() * 2 * S2, 2, 2); }
      g.fillStyle = 'rgba(255,248,235,0.85)'; g.font = `600 ${0.22 * PX}px ${MONO}`; g.textAlign = 'left';
      g.fillText('+', 0.25 * PX, cy - 0.7 * PX); g.fillText('-', 0.25 * PX, cy + 0.95 * PX); g.fillText('FPS-01', w - 1.5 * PX, h - 0.3 * PX);
      for (const [mx, my] of [[0.3, 0.3], [w / PX - 0.3, 0.3], [w / PX - 0.3, h / PX - 0.3]]) { g.fillRect(mx * PX - 18, my * PX - 2, 36, 4); g.fillRect(mx * PX - 2, my * PX - 18, 4, 36); }
    }
  };
  const filmCol = canvasTex(2048, 1408, (g, w, h) => draw(g, w, h, false)), filmMet = canvasTex(2048, 1408, (g, w, h) => draw(g, w, h, true), false);
  const geo = new THREE.PlaneGeometry(FW, FD, 128, 88); geo.rotateX(-Math.PI / 2); F.base = geo.attributes.position.array.slice();
  F.film = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ map: filmCol, metalnessMap: filmMet, metalness: 1, roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.15, side: THREE.DoubleSide }));
  F.film.position.set(0, 0.03, 0); F.film.receiveShadow = true; F.film.castShadow = true; S.add(F.film);
  const tailCol = canvasTex(832, 320, (g, w, h) => { g.fillStyle = '#c27626'; g.fillRect(0, 0, w, h); g.fillStyle = '#d8a84e'; for (const off of [-0.55, 0.55]) g.fillRect(0, h / 2 + off * PX - 16, w - 120, 32); for (let k = 0; k < 2; k++) g.fillRect(w - 110, h / 2 + (k ? 0.55 : -0.55) * PX - 50, 90, 100); });
  const tail = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.0), new THREE.MeshPhysicalMaterial({ map: tailCol, metalness: 0.5, roughness: 0.3, clearcoat: 0.9 }));
  tail.rotation.x = -Math.PI / 2; tail.rotation.z = Math.PI; tail.position.set(-FW / 2 - 1.3, 0.031, 0); tail.receiveShadow = true; S.add(tail);
  F.glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: HALO, color: 0x3cbcff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); F.glow.rotation.x = -Math.PI / 2; S.add(F.glow);
  keyLight(S, V(-6, 11, 7), 1.75, 9);
  const rim = new THREE.DirectionalLight(0xa8c4ff, 1.6); rim.position.set(6, 4, -8); S.add(rim);
  S.add(new THREE.HemisphereLight(0x9aa6bc, 0x15120f, 0.35));
  F.cam = new THREE.PerspectiveCamera(30, W / H, 0.05, 200);
}
const CX = 0.5, CZ = 0.1;
// 按压量：0 = 刚碰到，1 = 压到最深（0.2 厘米）；悬空时为负，表示离开薄膜的高度
// 小钢球的下落和弹跳（每一次弹起的时间减半：1.0 → 2.0 → 2.5 → 2.75 …，3 秒停稳）
function makeBounce(t0, h0, tHit, T1, k = 0.5) {
  const g = 2 * h0 / ((tHit - t0) ** 2), hits = [[tHit, g * (tHit - t0)]], flights = [];
  let c = tHit, T = T1;
  while (T > 0.006) { flights.push([c, T, g * T / 2]); c += T; hits.push([c, g * T / 2]); T *= k; }
  return { t0, h0, g, hits, flights, tRest: c };
}
const BA = makeBounce(0.0, 2.2, 1.0, 1.0), BG = makeBounce(56.05, 0.75, 56.5, 0.2);
function ballState(t) {
  const B = t < 30 ? BA : BG; let y = 0;
  if (t < B.t0) y = B.h0;
  else if (t < B.hits[0][0]) { const x = t - B.t0; y = B.h0 - 0.5 * B.g * x * x; }
  else for (const [c, T, v] of B.flights) if (t >= c && t < c + T) { const x = t - c; y = v * x - 0.5 * B.g * x * x; break; }
  const rest = sm(B.tRest - 0.05, B.tRest + 0.12, t), v0 = B.hits[0][1];
  let imp = 0; for (const [c, v] of B.hits) { const x = t - c; if (x >= 0 && x < 0.4) imp += (v / v0) * (x / 0.025) * Math.exp(1 - x / 0.025); }
  imp = Math.min(imp, 1.2);
  return { y, dent: 0.035 * rest + 0.085 * imp, sig: Math.min(1, 0.06 + 0.5 * rest + 0.85 * imp), glow: clamp(0.55 * rest + imp) };
}
function drawBallScene(t, mode) {
  const bs = ballState(t), depth = bs.dent;
  // 薄膜凹陷
  const pa = F.film.geometry.attributes.position, b = F.base;
  for (let i = 0; i < pa.count; i++) { const x = b[i * 3], z = b[i * 3 + 2], d2 = (x - CX) ** 2 + (z - CZ) ** 2; pa.array[i * 3 + 1] = -depth * Math.exp(-d2 / 0.9); }
  pa.needsUpdate = true; F.film.geometry.computeVertexNormals();
  F.ball.position.set(CX, 0.03 - depth + bs.y + 0.002, CZ);
  const g = bs.glow;
  F.glow.position.set(CX, 0.04, CZ); F.glow.scale.setScalar(1.0 + 1.9 * g); F.glow.material.opacity = 0.62 * g;
  let tg, az, el, dist;
  if (mode === 'a') { const u = clamp(t / 5.0); tg = V(CX, lerp(0.95, 0.75, u), CZ); az = lerp(0.55, 0.0, u); el = lerp(0.2, 0.42, u); dist = lerp(7.8, 7.0, u); }
  else { const u = clamp((t - 56) / 4); tg = V(CX, 0.8, CZ); az = lerp(0.48, 0.4, u); el = lerp(0.44, 0.4, u); dist = lerp(8.4, 7.6, u); }
  const cp = tg.clone().add(V(dist * Math.cos(el) * Math.sin(az), dist * Math.sin(el), dist * Math.cos(el) * Math.cos(az)));
  setCam(F.cam, cp, tg, 30);
  background('#1a1d24', '#07080b');
  draw3D(F.S, F.cam, 0.12);
  vignette();
  return g;
}
// 电流曲线：用按压量推出来（示意）
const sigI = t => ballState(t).sig + 0.012 * wob(t * 3);
function currentChart(t, t0, a, x = 80, y = 70) {
  const pts = []; for (let k = 0; k <= 240; k++) { const tt = t - 4 + 4 * k / 240; if (tt < t0) continue; pts.push([tt - t + 4, sigI(tt)]); }
  chart({ x, y, w: 520, h: 270, alpha: a, title: '电流 I（示意）', xl: '时间', yl: '', xr: [0, 4], yr: [0, 1], yt: [], xt: [], series: [{ pts, color: CYAN }] });
}

// ================= 爆炸图 =================
const B = {};
function silverMeshTex() { return canvasTex(1024, 1024, (g, w, h) => { g.clearRect(0, 0, w, h); const r = rng(8); g.strokeStyle = 'rgba(235,240,250,0.95)'; g.lineCap = 'round'; for (let i = 0; i < 900; i++) { const x = r() * w, y = r() * h, a = r() * Math.PI, L = 40 + r() * 140; g.lineWidth = 1 + r() * 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke(); } }); }
function gridTex() { return canvasTex(1024, 1024, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(60, 60, w - 120, h - 120); g.clearRect(110, 110, w - 220, h - 220); for (let i = 0; i < 9; i++) g.fillRect(110 + i * 100, 110, 24, h - 220); }, false); }
function buildLayers() {
  const S = newScene(0.5); B.S = S; const LW = 8.4, LD = 5.6; B.LW = LW; B.LD = LD; B.L = []; B.mats = [];
  const add = (mats, ...ms) => { const g = new THREE.Group(); ms.forEach(m => g.add(m)); S.add(g); B.L.push(g); B.mats.push(mats); return g; };
  const m0 = new THREE.MeshPhysicalMaterial({ color: 0xdfefff, transmission: 1, thickness: 0.3, roughness: 0.14, ior: 1.41, clearcoat: 0.4, clearcoatRoughness: 0.25, transparent: true });
  add([m0], new THREE.Mesh(new RoundedBoxGeometry(LW, 0.22, LD, 4, 0.08), m0));
  const m1 = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 0.9, thickness: 0.05, roughness: 0.12, transparent: true }), m1b = new THREE.MeshStandardMaterial({ map: silverMeshTex(), transparent: true, metalness: 1, roughness: 0.25 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(LW - 0.2, LD - 0.2), m1b); mesh.rotation.x = -Math.PI / 2; mesh.position.y = -0.045;
  add([m1, m1b], new THREE.Mesh(new RoundedBoxGeometry(LW, 0.08, LD, 3, 0.03), m1), mesh);
  // 敏感层：橡胶里掺导电颗粒（表面能看见颗粒的闪点）
  const m2 = new THREE.MeshPhysicalMaterial({ color: 0x34363d, roughness: 0.4, metalness: 0.5, clearcoat: 0.5, transparent: true, map: canvasTex(1024, 1024, (g, w, h) => { g.fillStyle = '#3a3c42'; g.fillRect(0, 0, w, h); const r = rng(14); for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(210,215,225,0.55)' : 'rgba(15,15,18,0.7)'; g.beginPath(); g.arc(r() * w, r() * h, 1 + r() * 2.2, 0, 7); g.fill(); } }) });
  add([m2], new THREE.Mesh(new RoundedBoxGeometry(LW, 0.3, LD, 3, 0.08), m2));
  const m3 = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 0.85, thickness: 0.05, roughness: 0.15, transparent: true }), m3b = new THREE.MeshStandardMaterial({ color: 0xe9b65a, metalness: 1, roughness: 0.22, alphaMap: gridTex(), transparent: true });
  const gold = new THREE.Mesh(new THREE.PlaneGeometry(LW - 0.3, LD - 0.3), m3b); gold.rotation.x = -Math.PI / 2; gold.position.y = 0.035;
  add([m3, m3b], new THREE.Mesh(new RoundedBoxGeometry(LW, 0.06, LD, 3, 0.02), m3), gold);
  const m4 = new THREE.MeshPhysicalMaterial({ color: 0xe0902e, transmission: 0.55, thickness: 0.12, roughness: 0.18, ior: 1.7, clearcoat: 0.8, attenuationColor: new THREE.Color(0xc06010), attenuationDistance: 0.6, transparent: true });
  const lead = new THREE.Mesh(new RoundedBoxGeometry(1.8, 0.06, 2.4, 3, 0.02), m4); lead.position.set(LW / 2 + 0.85, 0, 1.0);
  const pins = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.07, 1.6), MAT.gold); pins.position.set(LW / 2 + 1.5, 0.01, 1.0);
  add([m4], new THREE.Mesh(new RoundedBoxGeometry(LW, 0.12, LD, 3, 0.04), m4), lead, pins);
  B.edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(LW + 0.12, 0.42, LD + 0.12)), new THREE.LineBasicMaterial({ color: 0x8fe6ff, transparent: true, opacity: 0 })); S.add(B.edge);
  shadowFloor(S, -1.8, 0.4);
  keyLight(S, V(-10, 22, 12), 1.8, 16);
  const rim = new THREE.DirectionalLight(0x9ec0ff, 1.4); rim.position.set(10, 8, -12); S.add(rim);
  B.cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 200);
}
const B_SEP = [7.0, 7.5, 8.0, 8.5];
function drawLayers(t) {
  let y = 0; const ys = [];
  const TIGHT = [0.15, 0.19, 0.18, 0.09]; for (let i = 4; i >= 0; i--) { if (i === 4) { ys[i] = 0; continue; } const sep = eo((t - B_SEP[3 - i]) / 0.4); y += lerp(TIGHT[i], 1.6, sep); ys[i] = y; }
  const rot = 0.25 * (1 - eio((t - 5) / 2.0));
  B.L.forEach((g, i) => { g.position.y = ys[i]; g.rotation.y = rot; });
  const hl = sm(11.0, 11.5, t);
  B.mats.forEach((ms, i) => ms.forEach(m => { const base = m.userData.o ?? (m.userData.o = m.opacity ?? 1); m.opacity = i === 2 ? base : base * (1 - 0.72 * hl); }));
  B.edge.position.y = ys[2]; B.edge.material.opacity = 0.9 * hl * (0.7 + 0.3 * Math.sin(t * 8));
  // 机位
  const u = clamp((t - 5) / 9);
  const az = lerp(-1.25, -0.42, eio(u)), el = lerp(0.62, 0.55, u), d = lerp(19.5, 25, eio((t - 6.6) / 2.4)) - 6 * eio((t - 11.2) / 2.0);
  const lk = V(0.6, lerp(0.3, 2.6, eio((t - 6.8) / 2.4)), 0); lk.lerp(V(0, ys[2], 0), eio((t - 11.2) / 2.0));
  const cp = V(d * Math.cos(el) * Math.sin(az), d * Math.sin(el), d * Math.cos(el) * Math.cos(az)).add(V(0.6, 0, 0));
  const z = Math.pow(clamp((t - 12.8) / 1.6), 2.2); if (z > 0) { cp.lerp(V(0.2, ys[2] + 0.22, 0.75), z); lk.lerp(V(0.2, ys[2], -0.8), z); }
  setCam(B.cam, cp, lk, 30);
  background('#1b1f27', '#06070a'); draw3D(B.S, B.cam, 0.12); vignette();
  const names = ['封装层', '上电极', '敏感层', '下电极', '柔性基底'], notes = ['透明硅胶，防水耐磨', '银纳米线，透明又导电', '橡胶里掺着导电颗粒', '金属电极，把信号引出来', '聚酰亚胺薄膜，能弯能卷'];
  const la = 1 - sm(13.0, 13.3, t);
  names.forEach((n, i) => {
    const k = (i === 4 ? 9.0 : B_SEP[3 - i]) + 0.1, a = la * sm(k, k + 0.3, t) * (i === 2 ? 1 : 1 - 0.55 * hl); if (a <= 0) return;
    const p = proj(V(B.LW / 2 - 0.15, ys[i], B.LD / 2 - 0.15), B.cam), lx = 1420 + (1 - eo((t - k) / 0.35)) * 160, ly = 200 + i * 150;
    line(p.x + 6, p.y, lx - 20, ly - 12, i === 2 ? GOLD : '#fff', 1.5, a * 0.7); dot(p.x, p.y, 5, i === 2 ? GOLD : '#fff', a);
    txt(n, lx, ly, { size: i === 2 ? 40 : 34, align: 'left', weight: 700, color: i === 2 ? GOLD : '#fff', alpha: a });
    txt(notes[i], lx, ly + 40, { size: 24, align: 'left', color: '#c9ced8', alpha: a });
  });
  const ta = win(t, 5.9, 13.0, 0.3, 0.3);
  txt('成品：柔性压力传感器', 96, 120, { size: 34, align: 'left', weight: 700, color: GOLD, alpha: ta * (1 - sm(6.8, 7.1, t)) });
  txt('拆开看：五层，总厚度不到 1 毫米', 96, 120, { size: 34, align: 'left', weight: 700, color: GOLD, alpha: ta * sm(7.0, 7.3, t) });
  txt('结构示意，层厚已放大', 96, 162, { size: 22, align: 'left', color: '#aab', alpha: ta });
}

// ================= 导电颗粒：压阻原理 =================
const C = {};
function buildParticles() {
  const S = newScene(0.45); C.S = S;
  C.P = makeParticles(23); const n = C.P.length;
  C.gm = new THREE.MeshPhysicalMaterial({ color: 0xe0ac58, metalness: 1, roughness: 0.42 });
  C.bot = new THREE.Mesh(new RoundedBoxGeometry(9.2, 0.34, 3.9, 3, 0.06), C.gm); C.bot.position.y = -0.17; C.bot.receiveShadow = true; S.add(C.bot);
  C.top = new THREE.Mesh(new RoundedBoxGeometry(9.2, 0.34, 3.9, 3, 0.06), C.gm); S.add(C.top);
  const pi = new THREE.Mesh(new RoundedBoxGeometry(9.6, 0.4, 4.2, 3, 0.08), MAT.pi); pi.position.y = -0.54; S.add(pi);
  C.matrix = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1, 3.2), new THREE.MeshPhysicalMaterial({ color: 0x9ec4ea, transparent: true, opacity: 0.14, roughness: 0.5, specularIntensity: 0.25, depthWrite: false })); S.add(C.matrix);
  C.edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(8.2, 1, 3.2)), new THREE.LineBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.3 })); S.add(C.edges);
  const sg = new THREE.SphereGeometry(1, 28, 18);
  C.normal = new THREE.InstancedMesh(sg, new THREE.MeshPhysicalMaterial({ color: 0x3a3c43, metalness: 0.75, roughness: 0.28, clearcoat: 0.6 }), n);
  C.active = new THREE.InstancedMesh(sg, new THREE.MeshPhysicalMaterial({ color: 0x40505e, metalness: 0.5, roughness: 0.25, emissive: 0x23a6ff, emissiveIntensity: 0.8, clearcoat: 0.6 }), n);
  C.normal.castShadow = true; S.add(C.normal, C.active);
  C.cGeo = new THREE.BufferGeometry(); C.cGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 600), 3));
  C.contacts = new THREE.Points(C.cGeo, pointsMat(0xbff4ff, 0.3)); C.contacts.material.opacity = 0.6; S.add(C.contacts);
  C.pGeo = new THREE.BufferGeometry(); C.pGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 1500), 3));
  C.pulses = new THREE.Points(C.pGeo, pointsMat(0x9ff0ff, 0.34, false)); C.pulses.renderOrder = 5; S.add(C.pulses);
  keyLight(S, V(-6, 14, 9), 1.6, 10);
  const rim = new THREE.DirectionalLight(0x8fd0ff, 1.4); rim.position.set(6, 5, -10); S.add(rim);
  C.cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 200);
  C.cache = new Map();
  let best = 0, bs = -1e9; C.P.forEach((p, i) => { const sc = 2 * p.z - Math.abs(p.x - 0.6) - Math.abs(p.y - 1.3); if (sc > bs) { bs = sc; best = i; } }); C.lab = best;
  let gb = null, gs = -1; for (let gx = -3.0; gx <= 0.5; gx += 0.1) for (let gy = 0.45; gy <= H0 - 0.45; gy += 0.05) { let md = 1e9; for (const p of C.P) if (p.z > 0.2) md = Math.min(md, Math.hypot(p.x - gx, p.y - gy) - p.r); if (md > gs) { gs = md; gb = { x: gx, y: gy }; } } C.gap = gb;
}
const C_PRESS = [18.0, 20.0, 22.0, 24.0];
const cH = t => H0 - (H0 - H1) * steps(t, C_PRESS, 0.45);
function cState(t) { const H = cH(t), k = Math.round(H * 2000); if (!C.cache.has(k)) { if (C.cache.size > 400) C.cache.clear(); C.cache.set(k, analyze(C.P, H)); } return { H, a: C.cache.get(k) }; }
function drawParticles(t) {
  const { H, a } = cState(t), n = C.P.length;
  C.top.position.y = H + 0.17; C.matrix.scale.y = H; C.matrix.position.y = H / 2; C.edges.scale.y = H; C.edges.position.y = H / 2;
  const on = new Uint8Array(n); a.paths.forEach(p => p.forEach(i => on[i] = 1));
  const m = new THREE.Matrix4(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  a.Q.forEach((q, i) => { m.makeScale(q.r, q.r, q.r).setPosition(q.x, q.y, q.z); C.normal.setMatrixAt(i, on[i] ? zero : m); C.active.setMatrixAt(i, on[i] ? m : zero); });
  C.normal.instanceMatrix.needsUpdate = true; C.active.instanceMatrix.needsUpdate = true;
  // 接触点发光
  const cp = C.cGeo.attributes.position.array; let k = 0;
  for (const [i, j] of a.E) { if (k >= 590) break; const A = a.Q[i], Bq = a.Q[j], w = A.r / (A.r + Bq.r); cp[k * 3] = lerp(A.x, Bq.x, w); cp[k * 3 + 1] = lerp(A.y, Bq.y, w); cp[k * 3 + 2] = lerp(A.z, Bq.z, w); k++; }
  a.Q.forEach((q, i) => { if (k < 590 && a.top[i]) { cp[k * 3] = q.x; cp[k * 3 + 1] = H; cp[k * 3 + 2] = q.z; k++; } if (k < 590 && a.bot[i]) { cp[k * 3] = q.x; cp[k * 3 + 1] = 0; cp[k * 3 + 2] = q.z; k++; } });
  C.cGeo.setDrawRange(0, k); C.cGeo.attributes.position.needsUpdate = true;
  // 电流：沿每条通路流动的光点（从上电极流到下电极）
  const pp = C.pGeo.attributes.position.array; let np = 0;
  a.paths.forEach((path, pi) => {
    const pts = [V(a.Q[path[0]].x, H, a.Q[path[0]].z), ...path.map(i => V(a.Q[i].x, a.Q[i].y, a.Q[i].z)), V(a.Q[path[path.length - 1]].x, 0, a.Q[path[path.length - 1]].z)];
    const seg = []; let L = 0; for (let s = 1; s < pts.length; s++) { const l = pts[s].distanceTo(pts[s - 1]); seg.push(l); L += l; }
    for (let d = ((t * 1.8 + pi * 0.137) % 0.3); d < L && np < 1490; d += 0.3) {
      let acc = 0, s = 0; while (s < seg.length - 1 && acc + seg[s] < d) { acc += seg[s]; s++; }
      const u = (d - acc) / seg[s], P = pts[s].clone().lerp(pts[s + 1], u); pp[np * 3] = P.x; pp[np * 3 + 1] = P.y; pp[np * 3 + 2] = P.z; np++;
    }
  });
  C.pGeo.setDrawRange(0, np); C.pGeo.attributes.position.needsUpdate = true;
  // 机位：拉近 → 侧面 → 斜上方特写 → 拉远
  let cpos, lk, fov = 30;
  const shot2 = tt => { const u = (tt - 17) / 4; return [V(lerp(2.2, 2.7, u), lerp(1.9, 1.75, u), lerp(10.8, 10.2, u)), V(2.6, 1.0, 0)]; };
  if (t < 16.8) { const u = eio(clamp((t - 13.0) / 2.6)), dz = 0.45 * sm(15.6, 16.8, t); cpos = V(lerp(0.0, 1.9, u), lerp(2.6, 3.0, u), lerp(14.6, 15.2, u) - dz); lk = V(lerp(0.0, 1.9, u), lerp(1.05, 1.0, u), 0); }
  else if (t < 17.8) { const g = eio((t - 16.8) / 1.0), [p2, l2] = shot2(17.8); cpos = V(1.9, 3.0, 14.75).lerp(p2, g); lk = V(1.9, 1.0, 0).lerp(l2, g); }
  else if (t < 21) { [cpos, lk] = shot2(t); }
  else if (t < 25) { const u = (t - 21) / 4; cpos = V(lerp(-4.4, -3.8, u), lerp(2.3, 2.1, u), lerp(9.4, 8.8, u)); lk = V(0.9, 0.95, 0); }
  else { const u = eio((t - 25) / 4); cpos = V(lerp(-0.6, 1.9, u), lerp(2.6, 3.0, u), lerp(12.6, 15.2, u)); lk = V(lerp(1.4, 1.9, u), 1.0, 0); }
  if (window.COVERCAM) { const c = window.COVERCAM; cpos = V(...c.p); lk = V(...c.l); fov = c.fov || fov; }
  setCam(C.cam, cpos, lk, fov);
  background('#0f141c', '#040507'); draw3D(C.S, C.cam, 0.3); vignette();
  return { a, H };
}
const cP = t => 20 * steps(t, C_PRESS, 0.45);
const Rof = P => 1.4 + 48.6 * Math.exp(-P / 4.2);
function particlesOverlay(t, st) {
  if (window.CLEAN) return 0;
  const P = cP(t);
  // 标注（刚放大时）
  const la = win(t, 15.0, 16.6, 0.3, 0.25);
  if (la > 0) {
    const q = st.a.Q[C.lab], pq = proj(V(q.x, q.y + q.r, q.z), C.cam);
    const yTop = proj(V(q.x, st.H + 0.34, 1.95), C.cam).y, ly = yTop - 56;
    dot(pq.x, pq.y, 5, '#fff', la); line(pq.x, pq.y, pq.x + 70, ly + 10, '#fff', 1.5, la); txt('导电颗粒', pq.x + 78, ly, { size: 32, align: 'left', weight: 700, alpha: la });
    const pm = proj(V(C.gap.x, C.gap.y * st.H / H0, 1.6), C.cam);
    const yBot = proj(V(C.gap.x, -0.34, 1.95), C.cam).y + 64;
    dot(pm.x, pm.y, 5, '#fff', la); line(pm.x, pm.y, pm.x - 40, yBot - 34, '#fff', 1.5, la); txt('橡胶（不导电）', pm.x - 40, yBot, { size: 32, align: 'center', weight: 700, alpha: la });
    const pt = proj(V(-2.9, st.H + 0.17, 1.96), C.cam); txt('上电极', pt.x, pt.y + 9, { size: 26, weight: 700, color: '#fff', alpha: la, shadow: 0.9 });
    const pb = proj(V(-2.9, -0.17, 1.96), C.cam); txt('下电极', pb.x, pb.y + 9, { size: 26, weight: 700, color: '#fff', alpha: la, shadow: 0.9 });
  }
  // 读数
  const ra = win(t, 15.0, 29.9, 0.3, 0.3);
  plate(1390, 76, 460, 182, ra);
  txt('压力', 1416, 124, { size: 26, align: 'left', color: '#cfd6e2', alpha: ra }); txt(`${P.toFixed(1)} kPa`, 1826, 124, { size: 34, align: 'right', font: MONO, weight: 700, color: GOLD, alpha: ra });
  txt('接触点', 1416, 176, { size: 26, align: 'left', color: '#cfd6e2', alpha: ra }); txt(String(st.a.nContact), 1826, 176, { size: 34, align: 'right', font: MONO, weight: 700, color: '#fff', alpha: ra });
  txt('导电通路', 1416, 228, { size: 26, align: 'left', color: '#cfd6e2', alpha: ra }); txt(String(st.a.flow), 1826, 228, { size: 34, align: 'right', font: MONO, weight: 700, color: CYAN, alpha: ra });
  // 电阻曲线（右侧同步画出来）
  const pts = []; for (let k = 0; k <= 80; k++) { const p = P * k / 80; pts.push([p, Rof(p)]); }
  chart({ x: 1390, y: 276, w: 460, h: 360, alpha: win(t, 16.0, 29.9, 0.35, 0.3), title: '电阻随压力下降（示意）', xl: '压力 kPa', yl: 'R / kΩ', xr: [0, 20], yr: [0, 50], xt: [0, 5, 10, 15, 20], yt: [0, 25, 50], series: [{ pts, color: CYAN }] });
  // 因果链
  chainRow(['压力 ↑', '颗粒靠拢', '接触点 ↑', '导电通路 ↑', '电阻 ↓'], 132, t, 26.0, 0.5, 29.9, 30, 96);
  { const a = win(t, 28.4, 29.9, 0.25, 0.3), p = eo((t - 28.4) / 0.35); txt('这就是“压阻效应”', 96 - Math.round((1 - p) * 20), 228, { size: 44, weight: 800, align: 'left', color: GOLD, alpha: a }); }
  return P;
}

// ================= 平面 vs 金字塔 =================
const D = {};
function buildCompare() {
  const S = newScene(0.5); D.S = S; shadowFloor(S, -0.57, 0.5);
  D.blocks = [];
  for (const [side, kind] of [[-1, 'flat'], [1, 'pyr']]) {
    const g = new THREE.Group(); g.position.x = side * 5.0; S.add(g);
    const be = new THREE.Mesh(new RoundedBoxGeometry(6.8, 0.26, 3.6, 3, 0.05), MAT.gold); be.position.y = -0.13; be.receiveShadow = true; g.add(be);
    const sub = new THREE.Mesh(new RoundedBoxGeometry(7.2, 0.3, 4.0, 3, 0.06), MAT.pi); sub.position.y = -0.41; g.add(sub);
    const b = { g, kind };
    if (kind === 'flat') { b.slab = new THREE.Mesh(new RoundedBoxGeometry(6.4, 1, 3.2, 3, 0.06), MAT.comp); b.slab.castShadow = true; g.add(b.slab); }
    else {
      const base = new THREE.Mesh(new RoundedBoxGeometry(6.4, 0.16, 3.2, 3, 0.04), MAT.comp); base.position.y = 0.08; g.add(base);
      b.pyr = []; b.halo = [];
      for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { const m = new THREE.Mesh(frustumGeo(0.1, 0.95, 0.9), MAT.comp); m.position.set((i - 2.5) * 1.05, 0.16, (j - 1) * 1.05); m.castShadow = true; g.add(m); b.pyr.push(m); const h = haloSprite(0x8fe6ff, 0); g.add(h); b.halo.push(h); }
    }
    b.topE = new THREE.Mesh(new RoundedBoxGeometry(6.8, 0.2, 3.6, 3, 0.05), new THREE.MeshPhysicalMaterial({ color: 0xd8e0ea, metalness: 0.9, roughness: 0.18, transparent: true, opacity: 0.55 })); g.add(b.topE);
    b.piston = new THREE.Group(); const cyl = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.8, 48), MAT.steel); cyl.position.y = 0.4; cyl.castShadow = true; const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.8, 0.35, 48), MAT.steel); cap.position.y = 0.97; b.piston.add(cyl, cap); g.add(b.piston);
    D.blocks.push(b);
  }
  keyLight(S, V(-8, 16, 10), 1.9, 14);
  const rim = new THREE.DirectionalLight(0x9ec0ff, 1.5); rim.position.set(8, 6, -10); S.add(rim);
  D.cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 200);
}
const D_PRESS = [31.5, 33.0, 34.5, 36.0];
function drawCompare(t) {
  const p = steps(t, D_PRESS, 0.4);
  for (const b of D.blocks) {
    let top;
    if (b.kind === 'flat') { const h = 1.0 * (1 - 0.035 * p); b.slab.scale.y = h; b.slab.position.y = h / 2; top = h; }
    else { const tw = lerp(0.1, 0.66, p), hp = lerp(0.9, 0.6, p); if (b.geo) b.geo.dispose(); b.geo = frustumGeo(tw, 0.95, hp); b.pyr.forEach((m, i) => { m.geometry = b.geo; b.halo[i].position.set(m.position.x, 0.16 + hp + 0.02, m.position.z); b.halo[i].scale.setScalar(0.4 + 1.8 * tw); b.halo[i].material.opacity = 0.2 + 0.7 * p; }); top = 0.16 + hp; }
    b.topE.position.y = top + 0.1; b.piston.position.y = top + 0.2;
  }
  let cp, lk;
  if (t < 33) { const u = (t - 30) / 3; cp = V(lerp(-0.8, 0, u), 3.9, lerp(21.5, 20.5, u)); lk = V(0, -0.55, 0); }
  else if (t < 36.5) { const u = (t - 33) / 3.5; cp = V(lerp(10.0, 9.4, u), lerp(2.6, 2.4, u), lerp(13.4, 12.5, u)); lk = V(5.0, -0.55, 0); }
  else { const u = (t - 36.5) / 3.5; cp = V(lerp(0.6, 0, u), 4.1, lerp(21.0, 20.2, u)); lk = V(0, -0.55, 0); }
  setCam(D.cam, cp, lk, 30);
  background('#141923', '#050608'); draw3D(D.S, D.cam, 0.28); vignette();
  // 标签：结构名、同样的力
  const na = win(t, 30.9, 33.3, 0.3, 0.2), fa = win(t, 30.9, 39.9, 0.3, 0.3);
  for (const b of D.blocks) {
    const q = proj(V(b.g.position.x, b.piston.position.y + 1.15, 0), D.cam);
    if (t < 33) txt(b.kind === 'flat' ? '平面' : '金字塔微结构', q.x, 150, { size: 40, weight: 800, color: b.kind === 'flat' ? '#fff' : GOLD, alpha: na });
    const y1 = q.y - 10, y0 = Math.max(t >= 36.5 ? 190 : t >= 33 ? 30 : 178, y1 - 110);
    arrowDown(q.x, y0, y1, '#fff', fa); txt('F', q.x + 22, (y0 + y1) / 2 + 12, { size: 32, weight: 700, font: SERIF, align: 'left', alpha: fa });
  }
  txt('同样大小的力', W / 2, 230, { size: 30, weight: 700, color: '#dfe6f2', alpha: win(t, 31.0, 33.0, 0.3, 0.2) });
  const P = 10 * p, f1 = x => 7 * (1 - Math.exp(-x / 6)), f2 = x => 86 * (1 - Math.exp(-x / 2.2));
  const s1 = [], s2 = []; for (let k = 0; k <= 60; k++) { const x = P * k / 60; s1.push([x, f1(x)]); s2.push([x, f2(x)]); }
  chart({ x: 470, y: 612, w: 980, h: 290, alpha: win(t, 31.1, 39.9, 0.3, 0.3), title: '同样的压力，信号变化差多少（示意）', xl: '压力 kPa', yl: '信号变化 %', xr: [0, 10], yr: [0, 100], xt: [0, 5, 10], yt: [0, 50, 100], legend: true, series: [{ pts: s1, color: '#c9ced8', label: '平面' }, { pts: s2, color: GOLD, label: '金字塔' }] });
  { const an = win(t, 34.6, 39.9, 0.3, 0.3), cx0 = 540, cy0 = 852, cw = 880, chh = 156; txt('更陡', cx0 + 0.16 * cw - 14, cy0 - 0.445 * chh - 26, { size: 30, weight: 800, color: GOLD, align: 'right', alpha: an, shadow: 0 }); txt('几乎不变', cx0 + 0.36 * cw, cy0 - 0.045 * chh - 14, { size: 24, weight: 700, color: '#c9ced8', alpha: an, shadow: 0 }); }
  chainRow(['塔尖受力面小', '压强大、形变大', '更灵敏'], 132, t, 35.0, 1.0, 39.9, 30, 96, [35.0, 36.0, 37.5]);
}

// ================= 分屏：电容式 | 压电式 =================
const E = {};
function buildSplit() {
  // 左：电容
  const L = newScene(0.5); E.L = L;
  const pdms = new THREE.MeshPhysicalMaterial({ color: 0xbfe0ff, roughness: 0.1, clearcoat: 1, transparent: true, opacity: 0.42, iridescence: 0.3, depthWrite: false });
  E.cb = new THREE.Mesh(new RoundedBoxGeometry(8, 0.24, 3.4, 3, 0.05), MAT.gold); E.cb.position.y = -0.12; L.add(E.cb);
  E.cpyr = []; for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) { const m = new THREE.Mesh(frustumGeo(0.3, 1.2, 1.5), pdms); m.position.set((i - 2) * 1.5, 0, (j - 0.5) * 1.5); L.add(m); E.cpyr.push(m); }
  E.ct = new THREE.Mesh(new RoundedBoxGeometry(8, 0.2, 3.4, 3, 0.05), MAT.gold); L.add(E.ct);
  E.field = []; const fm = glowMat(0x86d8ff, 0.7);
  for (let i = -12; i <= 12; i++) for (let j = -2; j <= 2; j++) { const x = i * 0.31, z = j * 0.6; const lx = ((x / 1.5) % 1 + 1.5) % 1 - 0.5; if (Math.abs(lx) < 0.2) continue; const c = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1, 6), fm.clone()); c.position.set(x, 0, z); L.add(c); E.field.push(c); }
  E.cq = []; const pmm = new THREE.MeshStandardMaterial({ color: 0xff7a5c, emissive: 0xff5a3c, emissiveIntensity: 1.2 }), nmm = new THREE.MeshStandardMaterial({ color: 0x6cc8ff, emissive: 0x3ca8ff, emissiveIntensity: 1.2 }), sg = new THREE.SphereGeometry(0.1, 14, 10);
  for (let i = 0; i < 24; i++) { const x = -3.7 + ((i * 0.618034) % 1) * 7.4; const a = new THREE.Mesh(sg, pmm), b = new THREE.Mesh(sg, nmm); b.position.set(x, 0.02, 1.75); L.add(a, b); E.cq.push([a, b]); }
  E.cpis = new THREE.Group(); { const c = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.7, 40), MAT.steel); c.position.y = 0.35; const r = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.75, 0.3, 40), MAT.steel); r.position.y = 0.85; E.cpis.add(c, r); } L.add(E.cpis);
  keyLight(L, V(-6, 14, 9), 2.0, 9); { const r = new THREE.DirectionalLight(0x8fd0ff, 1.6); r.position.set(6, 5, -10); L.add(r); }
  // 右：压电晶体
  const R = newScene(0.5); E.R = R;
  E.pb = new THREE.Mesh(new RoundedBoxGeometry(8, 0.24, 3.4, 3, 0.05), MAT.gold); E.pb.position.y = -0.12; R.add(E.pb);
  E.pt = new THREE.Mesh(new RoundedBoxGeometry(8, 0.2, 3.4, 3, 0.05), MAT.gold); R.add(E.pt);
  E.lat = new THREE.Group(); R.add(E.lat);
  const an = new THREE.MeshPhysicalMaterial({ color: 0x9fb2cc, metalness: 0.25, roughness: 0.3, clearcoat: 0.6 }), ca = new THREE.MeshPhysicalMaterial({ color: 0xf0a040, metalness: 0.3, roughness: 0.3, emissive: 0x8a4a10, emissiveIntensity: 0.5 });
  E.an = []; E.ca = [];
  const sA = new THREE.SphereGeometry(0.28, 24, 16), sC = new THREE.SphereGeometry(0.17, 20, 14);
  for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 2; k++) { const m = new THREE.Mesh(sA, an); m.userData.p = V((i - 3) * 1.05, 0.3 + j * 0.62, (k - 0.5) * 1.1); E.lat.add(m); E.an.push(m); }
  for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 2; k++) { const m = new THREE.Mesh(sC, ca); m.userData.p = V((i - 2.5) * 1.05, 0.61 + j * 0.62, (k - 0.5) * 1.1); E.lat.add(m); E.ca.push(m); }
  E.pq = []; for (let i = 0; i < 24; i++) { const x = -3.7 + ((i * 0.618034) % 1) * 7.4; const a = new THREE.Mesh(sg, pmm), b = new THREE.Mesh(sg, nmm); R.add(a, b); E.pq.push([a, b, x]); }
  E.ppis = E.cpis.clone(); R.add(E.ppis);
  keyLight(R, V(-6, 14, 9), 2.0, 9); { const r = new THREE.DirectionalLight(0x8fd0ff, 1.6); r.position.set(6, 5, -10); R.add(r); }
  E.camL = new THREE.PerspectiveCamera(32, (W / 2) / H, 0.1, 200); E.camR = new THREE.PerspectiveCamera(32, (W / 2) / H, 0.1, 200);
}
const E_EV = [[42.0, 1], [45.0, -1], [46.5, 1], [48.5, -1]];
const ePress = t => clamp(eo((t - 42.0) / 0.25) - eo((t - 45.0) / 0.25) + eo((t - 46.5) / 0.25) - eo((t - 48.5) / 0.25));
const eV = t => E_EV.reduce((s, [t0, sg]) => t < t0 ? s : s + sg * (1 - Math.exp(-(t - t0) / 0.05)) * Math.exp(-(t - t0) / 0.42), 0);
function drawSplit(t) {
  const pr = ePress(t);
  // 左
  const gap = lerp(1.5, 1.0, pr), g = frustumGeo(0.3, 1.2 + 0.15 * pr, gap); if (E.cg) E.cg.dispose(); E.cg = g; E.cpyr.forEach(m => m.geometry = g);
  E.ct.position.y = gap + 0.1; E.cpis.position.y = gap + 0.2;
  const dens = 0.4 + 0.6 * pr; E.field.forEach((c, i) => { c.position.y = gap / 2; c.scale.y = gap - 0.04; c.material.opacity = (((i * 0.7548776662) % 1) < dens ? 1 : 0) * (0.4 + 0.45 * pr) * (0.8 + 0.2 * Math.sin(t * 6 + i)); });
  const nq = Math.round(lerp(8, 24, pr)); E.cq.forEach(([a, b], i) => { a.visible = b.visible = i < nq; a.position.set(b.position.x, gap - 0.02, 1.75); });
  // 右
  const sq = 1 - 0.1 * pr, dy = -0.12 * pr, Vt = eV(t);
  E.an.forEach(m => m.position.set(m.userData.p.x, m.userData.p.y * sq, m.userData.p.z));
  E.ca.forEach(m => m.position.set(m.userData.p.x, m.userData.p.y * sq + dy, m.userData.p.z));
  const topY = 0.3 + 2 * 0.62 * sq + 0.36; E.pt.position.y = topY + 0.1; E.ppis.position.y = topY + 0.2;
  const nV = Math.round(Math.min(1, Math.abs(Vt)) * 24); E.pq.forEach(([a, b, x], i) => { a.visible = b.visible = i < nV; const up = Vt >= 0; a.position.set(x, up ? topY - 0.02 : 0.02, 1.75); b.position.set(x, up ? 0.02 : topY - 0.02, 1.75); });
  setCam(E.camL, V(-1.0 + 0.4 * Math.sin(t * 0.3), 2.9, 18.4), V(0, 0.3, 0), 32);
  setCam(E.camR, V(1.0 - 0.4 * Math.sin(t * 0.3), 2.9, 18.4), V(0, 0.3, 0), 32);
  background('#121722', '#040507');
  draw3DSplit(E.L, E.camL, E.R, E.camR, 0.2);
  vignette();
  const a = win(t, 40.2, 49.9, 0.3, 0.3), slide = 1 - eo((t - 40.0) / 0.5);
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = 'rgba(200,220,255,0.5)'; ctx.fillRect(W / 2 - 1, 0, 2, H); ctx.restore();
  txt('电容式', W / 4 - slide * 200, 100, { size: 46, weight: 800, color: GOLD, alpha: a }); txt('压电式', 3 * W / 4 + slide * 200, 100, { size: 46, weight: 800, color: GOLD, alpha: a });
  txt('间距 d 变小 → 电容 C 变大', W / 4, 146, { size: 26, color: '#dfe6f2', alpha: a * sm(41.4, 41.8, t) });
  txt('晶体受压 → 正负电荷中心错开 → 出电压', 3 * W / 4, 146, { size: 26, color: '#dfe6f2', alpha: a * sm(41.4, 41.8, t) });
  txt('C = εS / d', W / 4, 196, { size: 32, font: SERIF, weight: 700, alpha: a * sm(41.6, 42, t) }); txt('Q = d₃₃ · F', 3 * W / 4, 196, { size: 32, font: SERIF, weight: 700, alpha: a * sm(41.6, 42, t) });
  const cs = [], vs = []; for (let k = 0; k <= 300; k++) { const tt = 41 + (t - 41) * k / 300; if (tt < 41) continue; cs.push([tt, 12 + 6.6 * ePress(tt) + 0.08 * wob(tt * 2)]); vs.push([tt, eV(tt) + 0.015 * wob(tt * 4)]); }
  const ca = win(t, 41.2, 49.9, 0.3, 0.3);
  chart({ x: 110, y: 690, w: 740, h: 250, alpha: ca, title: '压着不放，电容一直保持', xl: '时间', yl: 'C / pF', xr: [41, 50], yr: [10, 20], yt: [10, 15, 20], series: [{ pts: cs, color: CYAN }] });
  chart({ x: W / 2 + 110, y: 690, w: 740, h: 250, alpha: ca, title: '只在按下、松开那一下出信号', xl: '时间', yl: 'U（相对值）', xr: [41, 50], yr: [-1.1, 1.1], yt: [-1, 0, 1], series: [{ pts: vs, color: GOLD }] });
}

// ================= 应用：抓握 / 指尖 / 脉搏 =================
const A = {};
function eggGeometry(h = 5.7, w = 4.4) { const pts = []; for (let i = 0; i <= 96; i++) { const th = i / 96 * Math.PI; pts.push(new THREE.Vector2(Math.max(Math.sin(th) * (w / 2) * (1 - 0.1 * Math.cos(th)), 1e-4), -Math.cos(th) * h / 2)); } return new THREE.LatheGeometry(pts, 160); }
function buildGrip() {
  const S = newScene(0.42); A.S = S; shadowFloor(S, 0, 0.55);
  const eggTex = canvasTex(1024, 512, (g, w, h) => { g.fillStyle = '#ead6bb'; g.fillRect(0, 0, w, h); const r = rng(3); for (let i = 0; i < 4200; i++) { g.globalAlpha = 0.04 + r() * 0.12; g.fillStyle = r() < 0.5 ? '#b5845a' : '#fff7ec'; g.beginPath(); g.arc(r() * w, r() * h, 0.5 + r() * 2.4, 0, 7); g.fill(); } });
  A.egg = new THREE.Mesh(eggGeometry(), new THREE.MeshPhysicalMaterial({ map: eggTex, roughness: 0.66, sheen: 0.35, sheenColor: new THREE.Color(0xfff0e0) })); A.egg.castShadow = true; S.add(A.egg);
  A.grip = new THREE.Group(); S.add(A.grip);
  const top = new THREE.Mesh(new RoundedBoxGeometry(10.5, 1.7, 3.4, 6, 0.42), MAT.white); top.position.y = 10.4; top.castShadow = true; A.grip.add(top);
  const rail = new THREE.Mesh(new RoundedBoxGeometry(9.2, 0.5, 1.2, 4, 0.12), MAT.steel); rail.position.y = 9.45; A.grip.add(rail);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 3, 48), MAT.steel); neck.position.y = 12.6; A.grip.add(neck);
  const pad = new THREE.MeshPhysicalMaterial({ color: 0x15161a, roughness: 0.7, sheen: 0.5, sheenColor: new THREE.Color(0x334455) });
  A.fingers = []; A.taxels = [];
  for (const sgn of [-1, 1]) {
    const f = new THREE.Group(); f.userData.sgn = sgn; A.grip.add(f); A.fingers.push(f);
    const body = new THREE.Mesh(new RoundedBoxGeometry(1.0, 6.0, 2.2, 6, 0.28), MAT.white); body.position.set(sgn * 0.95, 6.85, 0); body.castShadow = true; f.add(body);
    const tip = new THREE.Mesh(new RoundedBoxGeometry(0.64, 2.7, 2.05, 6, 0.24), pad); tip.position.set(sgn * 0.2, 4.95, 0); f.add(tip);
    const joint = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 2.4, 48), MAT.steel); joint.rotation.x = Math.PI / 2; joint.position.set(sgn * 0.95, 9.75, 0); f.add(joint);
    const tg = new RoundedBoxGeometry(0.19, 0.19, 0.04, 2, 0.02);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 10; j++) { const z = (i - 3.5) * 0.23, y = 4.95 + (j - 4.5) * 0.23; const m = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ color: 0x0c0d10, emissive: 0x0a1a3a, emissiveIntensity: 0.4 })); m.position.set(-sgn * 0.13, y, z); m.rotation.y = Math.PI / 2; m.userData.d = Math.hypot(z / 0.55, (y - 5.0) / 0.7); f.add(m); A.taxels.push(m); }
  }
  keyLight(S, V(-9, 18, 11), 2.0, 16); { const r = new THREE.DirectionalLight(0x8fb4ff, 1.7); r.position.set(9, 7, -11); S.add(r); }
  A.cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 300);
}
const gripF = t => clamp(sm(50.55, 50.8, t) * 0.6 + 0.4 * sm(50.9, 51.4, t)) * (1 + 0.025 * wob(t * 2.5));
function drawGrip(t) {
  const u = t - 50, close = eio((u - 0.15) / 0.45), lift = eio((u - 0.95) / 1.0), f = gripF(t);
  A.egg.position.set(0, 2.85 + lift * 1.8, 0); A.egg.rotation.set(0, 0.4, 0.06);
  A.grip.position.y = -2.1 + lift * 1.8; const gx = 2.52 + (1 - close) * 1.6; A.fingers.forEach(g => g.position.x = g.userData.sgn * gx);
  A.taxels.forEach(m => { const p = Math.exp(-m.userData.d * m.userData.d) * f; m.material.emissive.setHSL(0.6 - 0.6 * p, 0.9, 0.06 + 0.5 * p); m.material.emissiveIntensity = 0.5 + 2.8 * p; });
  setCam(A.cam, V(lerp(10.5, 8.0, eio(u / 2)), lerp(8.6, 8.0, u / 2), lerp(29, 24.5, eio(u / 2))), V(3.4, 5.9 + 0.6 * lift, 0), 30);
  background('#1a1d24', '#07080b'); draw3D(A.S, A.cam, 0.1); vignette();
  const pts = []; for (let k = 0; k <= 200; k++) { const tt = 50 + (t - 50) * k / 200; pts.push([tt - 50, 1.8 * gripF(tt)]); }
  chart({ x: 1290, y: 300, w: 560, h: 300, alpha: win(t, 50.15, 51.95, 0.2, 0.12), title: '握力', xl: '时间 s', yl: 'F / N', xr: [0, 2], yr: [0, 2.5], xt: [0, 1, 2], yt: [0, 1, 2], series: [{ pts, color: GOLD }] });
}
// 机器人指尖 + 草莓
const R2 = {};
const berryR = v => 1.45 * Math.pow(v, 0.6) * Math.sqrt(Math.max(0, 1 - Math.pow(v, 7)));
function buildFingertip() {
  const S = newScene(0.42); R2.S = S; shadowFloor(S, 0, 0.55);
  // 草莓（平躺在桌面上）
  const prof2 = []; for (let i = 0; i <= 72; i++) { const v = i / 72; prof2.push(new THREE.Vector2(Math.max(1e-4, berryR(v)), v * 3.0)); }
  const NS = 260, sUV = []; for (let i = 0; i < NS; i++) { const v = 0.05 + 0.86 * (i / NS), a = i * 2.39996; sUV.push([((a / (2 * Math.PI)) % 1 + 1) % 1, v]); }
  const sTex = canvasTex(1024, 1024, (g, w, h) => {
    const gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, '#d9242c'); gr.addColorStop(0.75, '#c2121d'); gr.addColorStop(1, '#9f0e17'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const r = rng(12); for (let i = 0; i < 900; i++) { g.globalAlpha = 0.06; g.fillStyle = r() < 0.5 ? '#7a0710' : '#ff5a4a'; g.beginPath(); g.arc(r() * w, r() * h, 6 + r() * 30, 0, 7); g.fill(); } g.globalAlpha = 1;
  });
  const dimp = canvasTex(1024, 1024, (g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); for (const [u, v] of sUV) for (const du of [-1, 0, 1]) { const cx = (u + du) * w, cy = (1 - v) * h; const gr = g.createRadialGradient(cx, cy, 0, cx, cy, 22); gr.addColorStop(0, '#1a1a1a'); gr.addColorStop(1, 'rgba(128,128,128,0)'); g.fillStyle = gr; g.beginPath(); g.ellipse(cx, cy, 11, 22, 0, 0, 7); g.fill(); } }, false);
  R2.berry = new THREE.Group(); S.add(R2.berry);
  const bm = new THREE.Mesh(new THREE.LatheGeometry(prof2, 128), new THREE.MeshPhysicalMaterial({ map: sTex, bumpMap: dimp, bumpScale: 2.2, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.22, sheen: 0.25, sheenColor: new THREE.Color(0xff9a8a) })); bm.castShadow = true; R2.berry.add(bm);
  const seedG = new THREE.SphereGeometry(0.036, 8, 6); seedG.scale(1, 1.8, 1);
  const seeds = new THREE.InstancedMesh(seedG, new THREE.MeshStandardMaterial({ color: 0xe0bd58, roughness: 0.45 }), NS); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  sUV.forEach(([u, v], i) => { const ph = u * 2 * Math.PI, r = berryR(v) * 0.985, r2 = berryR(v + 0.01) * 0.985; const tg = V((r2 - r) * Math.sin(ph), 0.03, (r2 - r) * Math.cos(ph)).normalize(); q.setFromUnitVectors(V(0, 1, 0), tg); m4.compose(V(r * Math.sin(ph), v * 3.0, r * Math.cos(ph)), q, V(1, 1, 1)); seeds.setMatrixAt(i, m4); });
  R2.berry.add(seeds);
  const leafG = new THREE.CircleGeometry(0.6, 20); leafG.scale(0.32, 1, 1); leafG.translate(0, 0.55, 0);
  const leafM = new THREE.MeshStandardMaterial({ color: 0x3f8a2e, roughness: 0.6, side: THREE.DoubleSide });
  for (let k = 0; k < 8; k++) { const lf = new THREE.Mesh(leafG, leafM); const a = k / 8 * Math.PI * 2; lf.position.set(0.12 * Math.sin(a), 2.97, 0.12 * Math.cos(a)); lf.rotation.set(Math.PI / 2 + 0.12, a, 0, 'YXZ'); lf.castShadow = true; R2.berry.add(lf); }
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.6, 10), leafM); stem.position.y = 3.25; stem.rotation.x = 0.25; R2.berry.add(stem);
  R2.berry.rotation.z = -Math.PI / 2; R2.bx = -1.6; R2.ry = 1.14; R2.berry.position.set(R2.bx, R2.ry, 0);
  // 机器人手指：三节，指尖是黑色橡胶指腹，里面是触觉传感阵列
  R2.base = new THREE.Group(); S.add(R2.base);
  const seg = (L, wd) => { const g = new THREE.Group(); const sh = new THREE.Mesh(new RoundedBoxGeometry(wd, L, wd * 0.9, 5, wd * 0.3), MAT.white); sh.position.y = -L / 2; sh.castShadow = true; const j = new THREE.Mesh(new THREE.CylinderGeometry(wd * 0.36, wd * 0.36, wd * 0.96, 32), MAT.steel); j.rotation.x = Math.PI / 2; g.add(sh, j); return g; };
  R2.s1 = seg(3.0, 1.15); R2.s2 = seg(2.2, 1.05); R2.s3 = seg(1.8, 1.0);
  R2.base.add(R2.s1); R2.s1.add(R2.s2); R2.s2.position.y = -3.0; R2.s2.add(R2.s3); R2.s3.position.y = -2.2;
  R2.s1.rotation.z = 1.0; R2.s2.rotation.z = -0.45; R2.s3.rotation.z = -0.38;
  const padM = new THREE.MeshPhysicalMaterial({ color: 0x18191d, roughness: 0.65, sheen: 0.5, sheenColor: new THREE.Color(0x334455) });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.5, 40, 24), padM); dome.scale.set(1.0, 0.72, 0.9); dome.position.y = -1.8; dome.castShadow = true; R2.s3.add(dome);
  const flex = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.03, 8, 48), new THREE.MeshPhysicalMaterial({ color: 0xd88a2c, roughness: 0.3, clearcoat: 0.8 })); flex.rotation.x = Math.PI / 2; flex.scale.set(1, 0.9, 1); flex.position.y = -1.8; R2.s3.add(flex);
  // 让指腹最低点正好落在草莓顶上
  R2.base.updateMatrixWorld(true); const pa = dome.geometry.attributes.position, v = new THREE.Vector3(); let low = null;
  for (let i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i); dome.localToWorld(v); if (!low || v.y < low.y) low = v.clone(); }
  const xc = 0.5, vC = (xc - R2.bx) / 3.0; R2.topY = R2.ry + berryR(vC); R2.xc = xc;
  R2.bp = V(xc - low.x, R2.topY - low.y, -low.z);
  R2.glow = haloSprite(0x5fd0ff, 0); R2.glow.scale.setScalar(1.1); S.add(R2.glow);
  keyLight(S, V(-7, 14, 9), 2.0, 10); { const r = new THREE.DirectionalLight(0xffd0c0, 1.1); r.position.set(7, 5, -8); S.add(r); }
  R2.cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 200);
}
const tipP = t => clamp(sm(52.5, 52.8, t)) * (0.9 + 0.1 * sm(52.8, 53.3, t)) * (1 + 0.03 * wob(t * 3));
function heatMap(x, y, w, h, p, a, title) {
  if (a <= 0.003) return; plate(x, y, w, h, a); txt(title, x + 22, y + 40, { size: 26, align: 'left', weight: 700, alpha: a, color: '#e8ecf2', shadow: 0 });
  const nx = 12, ny = 5, gx = x + 22, gy = y + 62, cw = (w - 44) / nx, ch = (h - 80) / ny;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const v = p * Math.exp(-(((i - 6.4) / 2.6) ** 2) - (((j - 2.2) / 1.4) ** 2));
    const c = v < 0.5 ? [lerp(20, 30, v * 2), lerp(40, 190, v * 2), lerp(80, 255, v * 2)] : [lerp(30, 255, v * 2 - 1), lerp(190, 120, v * 2 - 1), lerp(255, 60, v * 2 - 1)];
    ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = `rgb(${c.map(Math.round).join(',')})`; ctx.beginPath(); ctx.roundRect(Math.round(gx + i * cw + 2), Math.round(gy + j * ch + 2), Math.round(cw - 4), Math.round(ch - 4), 4); ctx.fill(); ctx.restore();
  }
}
function drawFingertip(t) {
  const u = t - 52, p = tipP(t), app = 1 - eio((t - 52.0) / 0.5), sx = 1 - 0.05 * p;
  R2.berry.scale.set(sx, 1, 1 + 0.03 * p); R2.berry.position.y = R2.ry * sx;
  R2.base.position.set(R2.bp.x - 0.5 * app, R2.bp.y + 1.3 * app - R2.topY * 0.05 * p, R2.bp.z);
  R2.glow.position.set(R2.xc, R2.topY * sx + 0.02, 0.35); R2.glow.material.opacity = 0.75 * p;
  setCam(R2.cam, V(lerp(2.6, 2.1, u / 2), lerp(3.7, 3.4, u / 2), lerp(10.6, 9.6, eio(u / 2))), V(1.0, 2.25, 0), 30);
  background('#1c1a1c', '#070607'); draw3D(R2.S, R2.cam, 0.12); vignette();
  const pts = []; for (let k = 0; k <= 200; k++) { const tt = 52 + (t - 52) * k / 200; pts.push([tt - 52, 12 * tipP(tt)]); }
  const a = win(t, 52.1, 53.95, 0.2, 0.12);
  chart({ x: 1290, y: 210, w: 560, h: 290, alpha: a, title: '指尖压力（示意）', xl: '时间 s', yl: 'kPa', xr: [0, 2], yr: [0, 16], xt: [0, 1, 2], yt: [0, 8, 16], series: [{ pts, color: '#ff8a7a' }] });
  heatMap(1290, 520, 560, 240, p, a, '触觉阵列：哪里在受力');
}
// 手腕脉搏
const PW = {};
const armR = x => 2.15 - 0.25 * (11 - x) / 22;
function buildWrist() {
  const S = newScene(0.32); PW.S = S; shadowFloor(S, -2.0, 0.5);
  const col = canvasTex(2048, 1024, (g, w, h) => { g.fillStyle = '#c48a6f'; g.fillRect(0, 0, w, h); const r = rng(31); for (let i = 0; i < 5000; i++) { g.globalAlpha = 0.035 + r() * 0.04; g.fillStyle = r() < 0.5 ? '#a86a54' : '#e0aa8e'; g.beginPath(); g.arc(r() * w, r() * h, 3 + r() * 20, 0, 7); g.fill(); } g.globalAlpha = 0.09; g.strokeStyle = '#5f73a0'; g.lineWidth = 9; for (const x0 of [0.22, 0.3]) { g.beginPath(); g.moveTo(w * x0, 0); g.bezierCurveTo(w * (x0 + 0.03), h * 0.3, w * (x0 - 0.02), h * 0.7, w * (x0 + 0.01), h); g.stroke(); } });
  const bump = canvasTex(2048, 1024, (g, w, h) => { const id = g.createImageData(w, h), r = rng(5); for (let i = 0; i < w * h; i++) { const v = 128 + (r() - 0.5) * 36; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255; } g.putImageData(id, 0, 0); }, false);
  const skin = new THREE.MeshPhysicalMaterial({ map: col, bumpMap: bump, bumpScale: 0.5, roughness: 0.6, sheen: 0.3, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xffb8a0) });
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.15, 22, 160, 1), skin); arm.rotation.z = Math.PI / 2; arm.scale.z = 0.72; arm.castShadow = true; arm.receiveShadow = true; S.add(arm);
  const ptex = canvasTex(1024, 512, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(246,240,230,0.72)'; g.beginPath(); g.roundRect(8, 8, w - 16, h - 16, 90); g.fill(); g.strokeStyle = '#d9a24e'; g.lineWidth = 12; g.lineJoin = 'round'; g.beginPath(); for (let k = 0; k <= 12; k++) { const x = 120 + k * 64; g.lineTo(x, k % 2 ? 130 : 382); } g.stroke(); g.beginPath(); g.arc(w / 2, h / 2, 78, 0, 7); g.fillStyle = 'rgba(50,52,60,0.95)'; g.fill(); g.lineWidth = 7; g.stroke(); });
  PW.cx = -3.0; PW.a0 = 0.55; PW.patch = new THREE.Mesh(new ParametricGeometry((u, v, tgt) => { const x = PW.cx - 1.6 + 3.2 * u, a = PW.a0 + (0.5 - v) * 0.9, r = armR(x) + 0.025; tgt.set(x, r * Math.cos(a), r * Math.sin(a) * 0.72); }, 48, 24), new THREE.MeshPhysicalMaterial({ map: ptex, transparent: true, roughness: 0.22, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false })); S.add(PW.patch);
  PW.rings = []; for (let k = 0; k < 3; k++) { const r = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.42, 64), glowMat(0xff8a7a, 0)); const rr = armR(PW.cx) + 0.07, ca = Math.cos(PW.a0), sa = Math.sin(PW.a0); r.position.set(PW.cx, rr * ca, rr * sa * 0.72); r.lookAt(r.position.clone().add(V(0, 0.72 * ca, sa))); S.add(r); PW.rings.push(r); }
  keyLight(S, V(-6, 12, 8), 1.6, 10); { const r = new THREE.DirectionalLight(0xa8c4ff, 1.2); r.position.set(6, 4, -8); S.add(r); }
  PW.cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 200);
}
// 桡动脉脉搏波：主波、潮波、重搏切迹和重搏波（典型波形示意）
const BEAT = 60 / 72;
const pulse = t => { const ph = ((t % BEAT) + BEAT) % BEAT / BEAT, gss = (m, s) => Math.exp(-((ph - m) ** 2) / (2 * s * s)); return 0.05 + 1.0 * gss(0.13, 0.045) + 0.52 * gss(0.27, 0.06) + 0.3 * gss(0.47, 0.055) + 0.02 * wob(t); };
function drawWrist(t) {
  const u = t - 54, pv = pulse(t);
  PW.rings.forEach((r, k) => { const ph = (((t - 0.08) / BEAT - k / 3) % 1 + 1) % 1; r.scale.setScalar(1 + 3.2 * ph); r.material.opacity = 0.75 * (1 - ph) * (1 - ph); });
  PW.patch.position.set(0, 0.02 * clamp(pv - 0.1) * Math.cos(PW.a0), 0.02 * clamp(pv - 0.1) * Math.sin(PW.a0));
  setCam(PW.cam, V(lerp(-0.4, -0.8, u / 2), lerp(6.6, 6.3, u / 2), lerp(11.2, 10.4, eio(u / 2))), V(-1.5, 0.7, 0), 30);
  background('#1b1c22', '#070708'); draw3D(PW.S, PW.cam, 0.12); vignette();
  const pts = []; for (let k = 0; k <= 260; k++) { const tt = t - 3 + 3 * k / 260; pts.push([tt - t + 3, pulse(tt)]); }
  const a = win(t, 54.1, 55.95, 0.2, 0.12);
  chart({ x: 1290, y: 260, w: 560, h: 320, alpha: a, title: '腕部脉搏波（典型波形）', xl: '最近 3 秒', yl: '', xr: [0, 3], yr: [0, 1.2], series: [{ pts, color: '#ff8a7a' }] });
  txt('心率 72 次/分', 1290 + 540, 246, { size: 28, align: 'right', weight: 700, color: '#ff8a7a', alpha: a });
}

// ================= 字幕 =================
const CAPS = [
  [5.9, 9.5, '拆开看，它是一块五层的“三明治”'],
  [9.7, 14.0, '关键在敏感层：橡胶里掺着导电颗粒'],
  [14.9, 18.6, '放大到微米级：颗粒被橡胶隔开'],
  [18.8, 22.8, '一压，颗粒靠拢，接触点越来越多'],
  [23.0, 27.6, '通路变多，电阻一路往下掉'],
  [30.8, 36.2, '同样的力，分别压平面和金字塔结构'],
  [40.9, 45.4, '柔性压力传感器还有两种常见原理：电容式和压电式'],
  [45.6, 49.8, '电容测“压了多少”，压电测“按下那一下”'],
];
function captions(t) { if (window.NOCAP) return; for (const [a, b, s] of CAPS) caption(s, win(t, a, b, 0.15, 0.22)); }

// ================= 主时间线 =================
window.renderFrame = function (t) {
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none'; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  if (t < 5) {
    const g = drawBallScene(t, 'a');
    currentChart(t, 0.0, win(t, 0.9, 5.0, 0.3, 0.05));
    const ta = win(t, 2.0, 5.0, 0.12, 0.05), p = eo((t - 2.0) / 0.45);
    if (ta > 0) { bottomShade(380, 0.8 * ta); const wA = tw('一层薄膜，', 84, 700, SERIF) + 20, wB = tw('怎么感觉到压力？', 84, 700, SERIF) + 32, xj = Math.round(W / 2 - (wA + wB) / 2 + wA); txt('一层薄膜，', xj, H - 190 + (1 - p) * 20, { size: 84, font: SERIF, weight: 700, alpha: ta, align: 'right', ls: 4 }); txt('怎么感觉到压力？', xj, H - 190 + (1 - p) * 20, { size: 84, font: SERIF, weight: 700, alpha: ta * sm(2.25, 2.5, t), align: 'left', color: GOLD, ls: 4 }); }
  } else if (t < 13.0) drawLayers(t);
  else if (t < 14.4) {   // 敏感层上出现一个放大镜圈，镜圈越扩越大，铺满全屏就进入微观
    const st = drawParticles(t); particlesOverlay(t, st); const Bc = snap(1);
    drawLayers(t); const A = snap(0);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    zoomDraw(A, 0.12 * sm(13.6, 14.35, t), 1);
    const r = lensR(t);
    if (r > 0.5) { ctx.save(); ctx.beginPath(); ctx.arc(W / 2, H / 2, r, 0, Math.PI * 2); ctx.clip(); ctx.drawImage(Bc, 0, 0); ctx.restore(); lensRim(r); }
  }
  else if (t < 30) { const st = drawParticles(t); particlesOverlay(t, st); }
  else if (t < 40) drawCompare(t);
  else if (t < 50) drawSplit(t);
  else if (t < 52) { drawGrip(t); appHeader(t); }
  else if (t < 54) { drawFingertip(t); appHeader(t); }
  else if (t < 56) { drawWrist(t); appHeader(t); }
  else {
    drawBallScene(t, 'g'); currentChart(t, 56.0, win(t, 56.9, 59.85, 0.3, 0.3));
    const a = win(t, 57.0, 59.85, 0.35, 0.3);
    if (a > 0) bottomShade(420, 0.85 * a);
    txt('一层薄膜，把“压力”变成了“电信号”', W / 2, H - 250, { size: 62, font: SERIF, weight: 700, alpha: a, ls: 2 });
    const cards = [['挑战 ① 耐久性', '反复按上万次，还要一样准', 57.6], ['挑战 ② 规模化', '大面积、低成本地造出来', 58.1]], cwd = 470, cgap = 36;
    cards.forEach(([h1, h2, tc], k) => { const ca = win(t, tc, 59.85, 0.2, 0.3); if (ca <= 0) return; const x = W / 2 - cwd - cgap / 2 + k * (cwd + cgap), y = H - 190 + Math.round((1 - eo((t - tc) / 0.3)) * 14);
      ctx.save(); ctx.globalAlpha = ca; ctx.fillStyle = 'rgba(8,10,16,0.78)'; ctx.strokeStyle = CYAN; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(x, y, cwd, 112, 12); ctx.fill(); ctx.stroke(); ctx.restore();
      txt(h1, x + cwd / 2, y + 48, { size: 34, weight: 800, color: CYAN, alpha: ca, shadow: 0 }); txt(h2, x + cwd / 2, y + 90, { size: 25, color: '#d5dbe6', alpha: ca, shadow: 0 }); });
  }
  // 转场闪白
  if (!window.CLEAN) for (const c of [5, 30, 40, 50, 52, 54]) flash((c === 52 || c === 54 ? 0.35 : c === 50 ? 0.6 : 0.8) * Math.exp(-Math.abs(t - c) * 10) * (t < c ? sm(c - 0.2, c, t) : 1));
  magnifier(t);
  if (!window.CLEAN) black(sm(55.6, 55.95, t) * (1 - sm(56.15, 56.6, t)));   // 56 秒：长闪黑
  captions(t);
  black(sm(59.55, 60.0, t));
  return true;
};
window.ready = (async () => {
  for (const f of [`500 40px ${SANS}`, `700 40px ${SANS}`, `800 40px ${SANS}`, `700 40px ${SERIF}`, `500 40px ${MONO}`, `600 40px ${MONO}`, `700 40px ${MONO}`]) await document.fonts.load(f, '中文 Aa0');
  mats(); buildBallScene(); buildLayers(); buildParticles(); buildCompare(); buildSplit(); buildGrip(); buildFingertip(); buildWrist();
  return true;
})();
