// 镜头 S6 应用 2（41.5–48 秒）：电流测量 · 隔离。铜母排穿过带气隙的铁氧体磁芯，霍尔芯片在气隙里读磁场；
// 右侧两行曲线共用一条时间轴：被测电流、芯片输出（形状一样，输出按比例缩放）
import { THREE, V, W, H, proj, draw3D, vignette, sm, eio, lerp, txt, MONO } from '../core.js';
import { newLook, aim, place, filmGrain, backdrop, fieldT, GOLD, RED, GRAY, DEG } from '../look.js';
import { title, callout, chartRows, readout, arrow } from '../ui.js';
import { buildCurrentSense, CS } from '../models/currentsense.js';
import { curI, curOut, curDrift } from '../sim.js';

const S = {}, X = 1276, CW = 548, TOP = CS.YB + CS.BT / 2;

export function build() {
  S.L = newLook({ ei: 1, key: 2.6, angle: 0.14, floor: { unit: 3 } });
  S.C = buildCurrentSense(); S.L.scene.add(S.C.group);
  S.cam = new THREE.PerspectiveCamera(30, W / H, 0.5, 400);
}

export function draw(t) {
  fieldT(t);
  const I = curI(t);
  S.C.set({ I, drift: curDrift(t), t });
  place(S.cam, { az: 40 * DEG, el: 38 * DEG, dist: lerp(31, 29.6, eio((t - 41.5) / 6.5)), look: V(0, 4.9, 0), sx: -300, sy: 40 });
  aim(S.L, 34, V(0, 3.0, 0));
  backdrop({ cx: 700, cy: 560 });
  draw3D(S.L.scene, S.cam, 0.7);
  vignette(); filmGrain(t, 0.035);

  title('应用 2/3', '电流测量 · 隔离', '导线不用断开，磁场把电流告诉芯片', sm(41.8, 42.2, t));
  // 电流方向（约定方向）：金色箭头；母排上的电子光点朝反方向漂移
  const ia = sm(42.0, 42.4, t);
  if (ia > 0.003) { arrow(proj(V(-5.6, TOP, 0), S.cam), proj(V(-3.4, TOP, 0), S.cam), GOLD, ia, 5, 10, 22); txt('I', proj(V(-3.0, TOP, 0), S.cam).x, proj(V(-3.0, TOP, 0), S.cam).y + 10, { size: 30, weight: 700, font: MONO, color: GOLD, alpha: ia }); }
  let a = sm(42.5, 42.8, t);
  if (a > 0.003) callout(proj(V(4.6, TOP, 0.5), S.cam), 930, 900, '导线 · 被测电流', null, a);
  a = sm(43.0, 43.3, t);
  if (a > 0.003) callout(proj(V(CS.DX / 2, CS.YB - 0.6, 3.6), S.cam), 400, 930, '磁芯 · 把磁场聚到气隙', null, a, { align: 'right' });
  a = sm(44.0, 44.3, t);
  if (a > 0.003) callout(proj(V(0.9, CS.YC + 0.3, 0.5), S.cam), 880, 250, '霍尔片 · 在气隙里读磁场', null, a);

  // 右侧：读数 + 两行曲线
  const ca = sm(41.9, 42.3, t), ptsI = [], ptsV = [];
  for (let x = 42.0; x <= t + 1e-6; x += 1 / 60) { ptsI.push([x, curI(x)]); ptsV.push([x, curOut(x)]); }
  readout(X, 338, '电流（示意）', I.toFixed(0) + ' A', ca, { col: GOLD, size: 30 });
  readout(X + CW, 338, '输出', curOut(t).toFixed(2) + ' V', ca, { col: RED, size: 30, align: 'right' });
  chartRows({
    x: X, y: 392, w: CW, rowH: 128, gap: 30, xr: [41.5, 48], alpha: ca, xt: [42, 44, 46, 48], xLabel: '秒',
    rows: [
      { title: '被测电流（A，示意）', yr: [0, 230], yt: [0, 100, 200], series: [{ pts: ptsI, color: GOLD, width: 2.4 }] },
      { title: '芯片输出（V，示意）', yr: [0, 2.3], yt: [0, 1, 2], series: [{ pts: ptsV, color: RED, width: 2.4 }] },
    ],
  });
  txt('线性输出：电压和电流成正比', X, 770, { size: 20, align: 'left', color: GRAY, alpha: ca });
}
