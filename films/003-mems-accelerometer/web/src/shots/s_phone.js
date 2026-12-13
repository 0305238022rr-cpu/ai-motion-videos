// 镜头 S1（0–5 秒 钩子）、S7 中段（47–51 秒 手机应用）、S8（55–60 秒 收尾）：都用到手机
import { THREE, V, W, H, ctx, newScene, STUDIO, keyLight, rimLight, shadowFloor, setCam, proj, draw3D, lens, background, vignette, txt, tw, line, dot, plate, callout, readout, chart, appHeader, bottomShade, GOLD, CYAN, SERIF, MONO, clamp, lerp, sm, eio, eo, win } from '../core.js';
import { buildPhone, drawGame, drawHome, marbleAt, PH } from '../models/phone.js';
import { buildMems } from '../models/mems.js';

const S = {};
// 钩子里的倾斜（单位 g）：0.5 秒右倾、1.0 秒左倾、1.5 秒前倾、2.0 秒斜倾、2.5 秒回正
const TK = [[0, 0, 0], [0.5, 0.34, 0], [1.0, -0.34, 0], [1.5, 0, 0.26], [2.0, 0.26, -0.26], [2.5, 0, 0]];
export function tilt1(t) { let i = 1; while (i < TK.length - 1 && t >= TK[i][0]) i++; const a = TK[i - 1], b = TK[i], u = sm(b[0] - 0.2, b[0], t); return [lerp(a[1], b[1], u), lerp(a[2], b[2], u)]; }
// 收尾里的倾斜：缓慢左右摆
export const tilt8 = t => [0.3 * Math.sin(2 * Math.PI * 0.45 * (t - 55.7)) * sm(55.7, 56.4, t), 0.07 * Math.sin(2 * Math.PI * 0.31 * (t - 55.7))];
// 应用段：47.5 秒竖屏转横屏；48.5 秒起每 0.5 秒一步
export const STEPS = [48.5, 49.0, 49.5, 50.0, 50.5];
const sg = (v, d = 2) => (v < -0.005 ? '−' : v > 0.005 ? '+' : ' ') + Math.abs(v).toFixed(d);

export function build() {
  S.scene = newScene(0.45); shadowFloor(S.scene, -8.6, 0.4);
  S.phone = buildPhone(); S.scene.add(S.phone.group);
  keyLight(S.scene, V(-9, 14, 18), 2.0, 16); rimLight(S.scene, V(10, 6, -12), 0x8fb4ff, 1.6); S.scene.add(new THREE.HemisphereLight(0x9aa6bc, 0x15120f, 0.35));
  S.cam = new THREE.PerspectiveCamera(30, W / H, 0.05, 400);
  // 收尾的放大镜：芯片里的结构（单独一个小场景，俯视）
  S.ls = newScene(1, STUDIO); S.mems = buildMems(); S.ls.add(S.mems.group);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshPhysicalMaterial({ color: 0x141920, roughness: 0.5, metalness: 0.4 })); ground.rotation.x = -Math.PI / 2; S.ls.add(ground);
  const lk = new THREE.DirectionalLight(0xffffff, 1.8); lk.position.set(-300, 600, 400); S.ls.add(lk); S.ls.add(new THREE.HemisphereLight(0xaab8d0, 0x101216, 0.5));
  S.lensCam = new THREE.PerspectiveCamera(30, 1, 10, 5000); S.lensCam.up.set(0, 0, -1);
}
const paint = (t, fn) => { S.phone.sctx.save(); fn(S.phone.sctx, 720, 1564); S.phone.sctx.restore(); S.phone.screenTex.needsUpdate = true; };

export function drawHook(t) {
  const [ax, ay] = tilt1(t), ph = S.phone, spin = eio((t - 2.5) / 1.4), push = eio((t - 3.9) / 1.1);
  ph.group.rotation.set(-Math.asin(ay), Math.PI * spin + 0.22 * Math.sin(0.9 * t) * (1 - spin), -Math.asin(ax));
  ph.back.material.opacity = 1 - 0.92 * sm(3.0, 3.7, t); ph.glow.material.opacity = sm(3.2, 3.6, t) * (1 - sm(4.2, 4.7, t)) * (0.5 + 0.12 * Math.sin(t * 7));
  const [bx, by] = marbleAt(t, tilt1); paint(t, (c, w, h) => drawGame(c, w, h, { bx, by, ax, ay }));
  ph.group.updateMatrixWorld(true);
  const chipW = ph.chipPos.clone().applyMatrix4(ph.group.matrixWorld), D = 38.4 * Math.pow(1.9 / 38.4, push);
  const look = V(0, -1.5, 0).lerp(chipW, eio((t - 3.9) / 0.6)), dir = V(0, 0.06, 1).normalize();   // 视线先对准芯片，再继续推近
  setCam(S.cam, look.clone().addScaledVector(dir, D), look, 30);
  background('#1a1d24', '#07080b'); draw3D(S.scene, S.cam, 0.14); vignette();
  // 读数面板
  const pa = win(t, 0.5, 4.3, 0.3, 0.3);
  if (pa > 0) {
    readout(80, 70, 520, [['a_{x}', sg(ax) + ' g', GOLD], ['a_{y}', sg(ay) + ' g', CYAN]], pa, 46);
    const pts = []; for (let k = 0; k <= 150; k++) { const tt = 2.5 * k / 150; if (tt > t) break; pts.push([tt, tilt1(tt)[0]]); }
    chart({ x: 80, y: 206, w: 520, h: 176, alpha: pa, compact: true, title: 'a_{x} 随时间（g）', xr: [0, 2.5], yr: [-0.5, 0.5], yt: [-0.3, 0, 0.3], xt: [0, 0.5, 1, 1.5, 2, 2.5], series: [{ pts, color: GOLD }] });
  }
  // 片名
  const ta = win(t, 2.5, 5.0, 0.12, 0.05), p = eo((t - 2.5) / 0.45);
  if (ta > 0) {
    bottomShade(380, 0.8 * ta);
    const wA = tw('一颗芯片，', 84, 700, SERIF) + 20, wB = tw('怎么感觉到“动”？', 84, 700, SERIF) + 32, xj = Math.round(W / 2 - (wA + wB) / 2 + wA), y = H - 190 + (1 - p) * 20;
    txt('一颗芯片，', xj, y, { size: 84, font: SERIF, weight: 700, alpha: ta, align: 'right', ls: 4 }); txt('怎么感觉到“动”？', xj, y, { size: 84, font: SERIF, weight: 700, alpha: ta * sm(2.75, 3.0, t), align: 'left', color: GOLD, ls: 4 });
  }
  const ca = win(t, 4.2, 5.0, 0.25, 0.05);
  if (ca > 0) { const pc = proj(chipW, S.cam); callout(pc, pc.x + 250, pc.y + 150, 'MEMS 加速度计', '3 × 3 mm', ca, CYAN, 36); }
}

export function drawApp(t) {
  const ph = S.phone, rot = eio((t - 47.5) / 0.6), n = STEPS.filter(x => t >= x).length, pulse = Math.exp(-Math.max(0, t - (STEPS[n - 1] ?? -9)) * 6) * (n ? 1 : 0);
  const bob = n ? 0.28 * Math.abs(Math.sin(Math.PI * (t - 48.5) / 0.5)) * (1 - sm(50.6, 51, t)) : 0;
  ph.group.position.set(-3.2, -0.6 + bob, 0); ph.group.rotation.set(-0.12, 0.18 - 0.1 * rot, -Math.PI / 2 * rot);
  ph.back.material.opacity = 1; ph.front.material.opacity = 1; ph.screen.material.opacity = 1; ph.glow.material.opacity = 0;
  paint(t, (c, w, h) => drawHome(c, w, h, { rot, steps: n, pulse }));
  setCam(S.cam, V(lerp(0.6, 0.2, rot), 0.4, lerp(41, 38, rot)), V(0.4, -1.2, 0), 30);
  background('#1a1d24', '#07080b'); draw3D(S.scene, S.cam, 0.14); vignette();
  appHeader(t, 47, 51, 2, '手机 · 计步与转屏', '每走一步，竖直方向都有一个加速度脉冲');
  // 信号曲线：竖直方向加速度，步行时每一步一个脉冲
  const az = tt => { let v = 0.02 * Math.sin(tt * 9); for (const s of STEPS) { const x = tt - s; if (x >= 0) v += 0.42 * (x / 0.05) * Math.exp(1 - x / 0.05) + 0.12 * Math.exp(-x / 0.12); } return v; };
  const a = win(t, 47.2, 50.95, 0.25, 0.12), pts = []; for (let k = 0; k <= 200; k++) { const tt = 47 + (t - 47) * k / 200; pts.push([tt, az(tt)]); }
  chart({ x: 1250, y: 300, w: 590, h: 320, alpha: a, title: '竖直方向加速度 a_{z}（示意）', xl: '时间 s', yl: 'g', xr: [47, 51], yr: [0, 0.7], xt: [47, 48, 49, 50, 51], yt: [0, 0.3, 0.6], series: [{ pts, color: CYAN }] });
  txt(`步数 ${2048 + n}`, 1250 + 566, 286, { size: 30, align: 'right', weight: 700, color: GOLD, alpha: a });
}

export function drawOutro(t) {
  const [ax, ay] = tilt8(t), ph = S.phone;
  ph.group.position.set(-5.6, 1.9, 0); ph.group.rotation.set(-Math.asin(ay) + 0.1, 0.2, -Math.asin(ax));
  ph.back.material.opacity = 0.55; ph.front.material.opacity = 0.22; ph.screen.material.opacity = 0.5; ph.glow.material.opacity = 0.85 + 0.15 * Math.sin(t * 5);
  const [bx, by] = marbleAt(t - 55, tilt8); paint(t, (c, w, h) => drawGame(c, w, h, { bx, by, ax, ay }));
  setCam(S.cam, V(0, 0.6, 46), V(0, -0.6, 0), 30);
  background('#1a1d24', '#07080b'); draw3D(S.scene, S.cam, 0.16); vignette();
  ph.group.updateMatrixWorld(true);
  // 放大镜：芯片里的质量块随倾斜左右摆
  const cx = 1390, cy = 430, r = 250, pc = proj(ph.chipPos.clone().applyMatrix4(ph.group.matrixWorld), S.cam), ux = (pc.x - cx) / Math.hypot(pc.x - cx, pc.y - cy), uy = (pc.y - cy) / Math.hypot(pc.x - cx, pc.y - cy);
  const dx = -ax / 0.3 * 6; S.mems.set(dx, clamp(-dx / 6), clamp(dx / 6), 1);
  setCam(S.lensCam, V(0, 760, 0), V(0, 0, 0), 30);
  const la = sm(56.0, 56.3, t);   // 引线和放大镜一起出现：不会出现“线伸出去、尽头什么都没有”的一段
  line(pc.x + ux * 10, pc.y + uy * 10, cx + ux * r, cy + uy * r, CYAN, 2, 0.8 * la); dot(pc.x, pc.y, 7, CYAN, la);
  lens(cx, cy, r, S.ls, S.lensCam, CYAN, la);
  txt('芯片内部（俯视，位移已放大）', cx, cy - r - 22, { size: 26, weight: 700, color: '#e8ecf2', alpha: sm(56.0, 56.3, t) });
  txt(`a_{x} ${sg(ax)} g`, cx, cy + r + 46, { size: 34, font: MONO, weight: 700, color: GOLD, alpha: sm(56.0, 56.3, t) });
  // 总结 + 两张挑战卡片
  const a = win(t, 56.0, 59.85, 0.35, 0.3);
  if (a > 0) bottomShade(420, 0.85 * a);
  txt('一块硅上的弹簧和电容，量出了每一次加速', W / 2, H - 250, { size: 62, font: SERIF, weight: 700, alpha: a, ls: 2 });
  const cards = [['挑战 ① 温漂', '零偏随温度变化，要不断校准', 56.5], ['挑战 ② 噪声', '微小信号容易被噪声淹没', 57.0]], cwd = 500, cgap = 36;
  cards.forEach(([h1, h2, tc], k) => {
    const ca = win(t, tc, 59.85, 0.2, 0.3); if (ca <= 0) return;
    const x = W / 2 - cwd - cgap / 2 + k * (cwd + cgap), y = H - 190 + Math.round((1 - eo((t - tc) / 0.3)) * 14);
    ctx.save(); ctx.globalAlpha = ca; ctx.fillStyle = 'rgba(8,10,16,0.78)'; ctx.strokeStyle = CYAN; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(x, y, cwd, 112, 12); ctx.fill(); ctx.stroke(); ctx.restore();
    txt(h1, x + cwd / 2, y + 48, { size: 34, weight: 800, color: CYAN, alpha: ca, shadow: 0 }); txt(h2, x + cwd / 2, y + 90, { size: 25, color: '#d5dbe6', alpha: ca, shadow: 0 });
  });
}
