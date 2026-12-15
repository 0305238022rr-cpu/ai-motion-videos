// 镜头 S1 钩子（0–5 秒）：近景开场，芯片封装半透明，看得见裸片、十字形霍尔片和金线；磁铁从右上方压下来，
// 青色磁感线穿过芯片和霍尔片，霍尔片变亮，一个光点沿金线跑到输出脚；镜头后拉成全景，右侧输出电压曲线跟着起伏
import { THREE, V, W, H, ctx, SANS, proj, setCam, draw3D, vignette, dofPass, sm, eio, lerp, txt } from '../core.js';
import { aim, place, mix, filmGrain, backdrop, fieldT, GOLD, RED, DEG } from '../look.js';
import { callout, chartRows, readout } from '../ui.js';
import { buildHookScene, placeMagnet, DIR } from '../models/hookscene.js';
import { CHIP } from '../models/chip.js';
import { hookDist, hookOut } from '../sim.js';

const S = {};
// 机位：近景（开场：芯片在左下，磁铁的 N 极面在右上角）→ 全景（2.2 秒起：芯片在左下，右侧放曲线）
const CAM0 = { az: 26 * DEG, el: 31 * DEG, dist: 12.6, look: V(1.5, 2.5, -1.6), sx: 0, sy: 0 };
const CAM1 = { az: 22 * DEG, el: 28 * DEG, dist: 20.2, look: V(0, 1.0, 0), sx: -440, sy: 150 };

export function build() {
  S.sc = buildHookScene(); S.L = S.sc.L;
  S.cam = new THREE.PerspectiveCamera(30, W / H, 0.5, 400);
}

// 片名分段：全角引号在字体里墨迹贴着被引的字、外侧留白，按字宽排会一边挤一边空；这里按墨迹的左右边界排，引号两侧的间隙一样大
const TITLE = [['一颗芯片，怎么', '#fff'], ['“', GOLD], ['看见', GOLD], ['”', GOLD], ['磁场？', GOLD]];
const isQuote = q => q === '“' || q === '”';
function titleParts() {
  if (S.tp) return S.tp;
  ctx.save(); ctx.font = '800 76px ' + SANS;
  const ink = TITLE.map(([q]) => { const m = ctx.measureText(q); return { L: m.actualBoundingBoxLeft, R: m.actualBoundingBoxRight, w: m.width }; });
  ctx.restore();
  const GAP = 13;   // 引号和相邻的字之间，按墨迹留的间隙（像素）
  const xs = [0];
  for (let i = 1; i < TITLE.length; i++) xs.push(isQuote(TITLE[i][0]) || isQuote(TITLE[i - 1][0]) ? xs[i - 1] + ink[i - 1].R + GAP + ink[i].L : xs[i - 1] + ink[i - 1].w);
  const left = xs[0] - ink[0].L, right = xs[xs.length - 1] + ink[ink.length - 1].R, x0 = Math.round((W - (right - left)) / 2 - left);
  S.tp = TITLE.map(([q, col], i) => [q, Math.round(x0 + xs[i]), col]);
  return S.tp;
}

export function draw(t) {
  fieldT(t);
  const d = hookDist(t), out = hookOut(t), k = out / 2.4, u = eio(t / 2.2);
  placeMagnet(S.sc, d, DIR);
  S.sc.mag.set(0.85 + 0.15 * sm(0, 0.6, t), 1);
  // 芯片：封装透视；霍尔片和走线随磁场变亮；信号光点沿金线跑到输出脚（磁场两次升到峰值各跑一趟）；霍尔片里有电子在流
  const sig = t < 2.6 ? (t - 0.7) / 1.3 : t < 3.3 ? -1 : (t - 3.3) / 1.0;
  S.sc.chip.set({ xray: 0.85, sig: sig >= 0 && sig <= 1 ? sig : -1, glow: 1 + 2.4 * k, flow: t });
  const cover = window.COVERCAM;   // 封面：用外部给的机位拍一张不带文字的干净画面（tools/cover.js）
  if (cover) setCam(S.cam, V(...cover.p), V(...cover.l), 30);
  else place(S.cam, mix(CAM0, CAM1, u));
  aim(S.L, 26, V(1.3, 0.6, -0.9));   // 主光对准芯片和磁铁之间：台面上只留一小圈微光
  backdrop({ cx: lerp(700, 760, u), cy: 560 });
  draw3D(S.L.scene, S.cam, 0.7);
  dofPass(lerp(700, 760, u), lerp(690, 540, u), lerp(520, 460, u), lerp(1300, 1200, u), lerp(2.0, 2.4, u));
  vignette(); filmGrain(t, 0.035);

  if (window.CLEAN) return;
  // 片名：白字「一颗芯片，怎么」+ 金字「“看见”磁场？」，2.0 秒入
  const ta = sm(2.0, 2.4, t) * (1 - sm(4.75, 4.95, t));
  if (ta > 0.003) for (const [q, x, col] of titleParts()) txt(q, x, 1006, { size: 76, weight: 800, align: 'left', color: col, alpha: ta, shadow: 0.9 });
  // 右侧：输出电压曲线 + 实时读数
  const ca = sm(0.5, 0.9, t), pts = [];
  for (let x = 0; x <= t + 1e-6; x += 1 / 60) pts.push([x, hookOut(x)]);
  chartRows({ x: 1300, y: 610, w: 520, rows: [{ title: '输出电压（示意）', yr: [0, 3], yt: [0, 1, 2, 3], series: [{ pts, color: RED, width: 2.4 }] }], rowH: 190, xr: [0, 5], alpha: ca, xt: [0, 1, 2, 3, 4, 5], xLabel: '秒' });
  readout(1820, 574, '输出', hookOut(t).toFixed(1) + ' V', ca, { col: RED, align: 'right', size: 32 });
  // 4.0 秒：芯片标注
  const ka = sm(4.0, 4.35, t);
  if (ka > 0.003) callout(proj(V(-1.25, CHIP.Y0 + CHIP.H, 0.25), S.cam), 400, 560, '霍尔效应磁传感器', '不接触 · 不连线', ka, { align: 'right' });
}
