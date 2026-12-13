// 镜头 S1（0–5 秒）：陀螺在亮面地板上旋转 → 减速、片名入 → 熄灯 → 亮灯，芯片封装落在光里
// 3.3 秒是分界：之前画陀螺，之后画芯片，中间用压黑盖住切换；片名全程保留
import { THREE, V, W, H, ctx, SANS, setCam, proj, draw3D, vignette, dofPass, sm, eio, lerp, txt, black } from '../core.js';
import { newLook, aim, filmGrain, backdrop } from '../look.js';
import { callout } from '../ui.js';
import { buildTop } from '../models/top.js';
import { buildPack, PACK } from '../models/pack.js';
import { place } from './s_fork.js';

const S = {}, DEG = Math.PI / 180, CHIP_TOP = PACK.SUB + PACK.STR + PACK.LID;

export function build() {
  S.top = buildTop(); S.L1 = newLook({ floor: { unit: 3, f0: 0.1, k: 1.3, blur: 1.6 } }); S.L1.scene.add(S.top.group);
  S.cam1 = new THREE.PerspectiveCamera(30, W / H, 0.3, 420);
  S.P = buildPack(); S.P.setExplode(0); S.L2 = newLook({ floor: { unit: PACK.W, f0: 0.1, k: 1.3, blur: 3.5, cap: 0.5 } }); S.L2.scene.add(S.P.group);
  S.cam2 = new THREE.PerspectiveCamera(30, W / H, 60, 160000);
}

// 陀螺：低机位缓推，镜面铬 + 金色螺旋纹 + 横柄，地板上有倒影。2.5 秒起减速，轴歪得更厉害
function drawTop(t) {
  const spin = t < 2.5 ? 13 * t : 32.5 + 13 * (t - 2.5) - 6.25 * (t - 2.5) ** 2;
  S.top.set(spin, 0.055 + 0.02 * Math.sin(2 * Math.PI * 0.8 * t) + 0.16 * sm(2.5, 3.1, t), 2 * Math.PI * 0.35 * t);
  const u = eio(t / 3.3), dist = lerp(9.4, 7.7, u);
  setCam(S.cam1, V(0, 0.72 + 0.1 * u, dist), V(0, 0.82, 0), 30);
  aim(S.L1, dist * 0.77, V(0, 0, 0));
  backdrop();
  S.L1.floor.update(S.cam1);
  draw3D(S.L1.scene, S.cam1, 0.55);
  dofPass(W / 2, H * 0.4, 360, 1000, 3);
  vignette(); filmGrain(t, 0.035);
}

// 芯片：3.4–3.8 秒从上方落到光里，弹两下；镜头推近
function drawChip(t) {
  const drop = t < 3.4 ? 1500 : t < 3.8 ? 1500 * (1 - ((t - 3.4) / 0.4) ** 2) : t < 4.05 ? 70 * Math.sin(Math.PI * (t - 3.8) / 0.25) : t < 4.2 ? 14 * Math.sin(Math.PI * (t - 4.05) / 0.15) : 0;
  S.P.group.position.y = drop;
  const st = { az: 44 * DEG, el: 25 * DEG, dist: lerp(15000, 8300, eio((t - 3.3) / 1.7)), look: V(0, 360, 0), sx: -150, sy: -20 };
  const { tgt } = place(S.cam2, st);
  aim(S.L2, 16000, tgt);   // 主光放远一些：盖板上的高光是一小团，不糊成一片白（和 S2 开头一致）
  backdrop();
  S.L2.floor.update(S.cam2);
  draw3D(S.L2.scene, S.cam2, 0.5);
  vignette(); filmGrain(t, 0.035);
  const a = sm(4.2, 4.5, t);
  if (a > 0.003) { const p = proj(V(PACK.W / 2, CHIP_TOP + drop, -PACK.W / 2), S.cam2); callout(p, 1400, p.y - 36, 'MEMS 陀螺仪', '3 × 3 mm · 里面没有转动的零件', a); }
}

// 片名分段：全角引号在字体里墨迹贴着被引的字、外侧留白，按字宽排会一边挤一边空；这里按墨迹的左右边界排，引号两侧的间隙一样大
const TITLE = [['不转的陀螺仪，', '#fff'], ['怎么测出', '#f0cf8a'], ['“', '#f0cf8a'], ['转', '#f0cf8a'], ['”', '#f0cf8a'], ['？', '#f0cf8a']];
const isQuote = q => q === '“' || q === '”';
function titleParts() {
  if (S.tp) return S.tp;
  ctx.save(); ctx.font = `800 80px ${SANS}`;
  const ink = TITLE.map(([q]) => { const m = ctx.measureText(q); return { L: m.actualBoundingBoxLeft, R: m.actualBoundingBoxRight, w: m.width }; });
  ctx.restore();
  const GAP = 14;   // 引号和相邻的字之间，按墨迹留的间隙（像素）
  const xs = [0];
  for (let i = 1; i < TITLE.length; i++) xs.push(isQuote(TITLE[i][0]) || isQuote(TITLE[i - 1][0]) ? xs[i - 1] + ink[i - 1].R + GAP + ink[i].L : xs[i - 1] + ink[i - 1].w);
  const left = xs[0] - ink[0].L, right = xs[xs.length - 1] + ink[ink.length - 1].R, x0 = Math.round((W - (right - left)) / 2 - left);
  S.tp = TITLE.map(([q, col], i) => [q, Math.round(x0 + xs[i]), col]);
  return S.tp;
}

export function draw(t) {
  if (t < 3.3) drawTop(t); else drawChip(t);
  black(t < 3.3 ? sm(3.0, 3.3, t) : 1 - sm(3.3, 3.6, t));   // 熄灯 3.0–3.3，亮灯 3.3–3.6
  // 片名：白字「不转的陀螺仪，」+ 金字「怎么测出“转”？」，2.5 秒入
  const ta = sm(2.5, 2.9, t) * (1 - sm(4.78, 4.98, t));
  if (ta > 0.003) for (const [q, x, col] of titleParts()) txt(q, x, 918, { size: 80, weight: 800, align: 'left', color: col, alpha: ta, shadow: 0.9 });
}
