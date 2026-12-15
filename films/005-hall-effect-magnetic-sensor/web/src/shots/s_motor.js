// 镜头 S5 应用 1（34.5–41.5 秒）：无刷电机 · 换相。三个霍尔芯片读出转子磁极位置，线圈按六步顺序两两通电，转子被推着转起来
import { THREE, V, W, H, ctx, proj, draw3D, vignette, sm, txt, line, clamp, MONO } from '../core.js';
import { newLook, aim, place, filmGrain, backdrop, fieldT, GOLD, CYAN, GRAY, DEG } from '../look.js';
import { title, callout, chartRows } from '../ui.js';
import { buildMotor } from '../models/motor.js';
import { MOT, STEPS, STEP_SPANS, rotor, stepIndex, hallField, hallOut } from '../sim.js';

const S = {}, X = 1276, CW = 548, WD = 2.6;   // WD：时序图的时间窗（秒）

export function build() {
  S.L = newLook({ ei: 1, key: 2.6, angle: 0.12, floor: { unit: 3, y: -0.14 } });
  S.M = buildMotor(); S.L.scene.add(S.M.group);
  S.cam = new THREE.PerspectiveCamera(30, W / H, 0.3, 200);
}

export function draw(t) {
  fieldT(t);
  const th = rotor(t), si = stepIndex(th), on = STEPS[si].slice(0, 3);
  const ci = STEP_SPANS.findIndex(s => t >= s[0] && t < s[1]), span = STEP_SPANS[Math.max(0, ci)], u = clamp((t - span[0]) / (span[1] - span[0]));
  const ph = { A: 0, B: 0, C: 0 };
  // 通电的两相（同一相的两个线圈一起亮）：换相后 0.08 秒亮起，之后略降；上一步就在通电的那一相不闪
  const s3 = STEPS[span[2]][3], prev3 = ci > 0 ? STEPS[STEP_SPANS[ci - 1][2]][3] : '';
  for (const k of ['A', 'B', 'C']) if (s3.includes(k)) ph[k] = prev3.includes(k) ? 1 - 0.15 * u : sm(0, 0.08, t - span[0]) * (1 - 0.15 * u);
  S.M.set({ th, on, ph });
  place(S.cam, { az: 28 * DEG, el: 42 * DEG, dist: 13.2, look: V(0, 0.5, 0), sx: -270, sy: 30 });
  aim(S.L, 30, V(0, 0.4, 0));
  backdrop({ cx: 720, cy: 560 });
  draw3D(S.L.scene, S.cam, 0.7);
  vignette(); filmGrain(t, 0.035);

  title('应用 1/3', '无刷电机 · 换相', '转子磁铁在哪，线圈就通哪一相', sm(34.8, 35.2, t));
  let a = sm(35.5, 35.8, t);
  if (a > 0.003) callout(proj(S.M.chips[1].pos, S.cam), 1000, 880, '霍尔锁存器 ×3 · 互隔 120°', null, a);
  a = sm(37.0, 37.3, t);
  if (a > 0.003) callout(proj(V(-1.92 * Math.cos(60 * DEG), 1.07, 1.92 * Math.sin(60 * DEG)), S.cam), 392, 880, '线圈 · 按六步顺序通电', null, a, { align: 'right' });   // 右对齐：文字左端和片名左边线对齐，整句不会被画面左缘裁掉

  // 右侧两行时序图：转子磁场正弦 + 三路方波，随时间向左滚动、随转速加快变密；淡色竖带标出六步，当前步提亮并标出通电的两相
  const ca = sm(34.9, 35.3, t), x0 = t - WD, N = 260, pB = [], pH = [[], [], []];
  for (let i = 0; i <= N; i++) { const x = x0 + WD * i / N; if (x < MOT.T0) continue; const q = rotor(x); pB.push([x, hallField(0, q)]); for (let k = 0; k < 3; k++) pH[k].push([x, (0.7 - k * 0.7) + (hallOut(k, q) ? 0.2 : -0.2)]); }
  const band = ({ px, py, pw, ph: hh }) => {
    STEP_SPANS.forEach(([a0, a1], j) => {
      const u0 = Math.max(a0, x0), u1 = Math.min(a1, t); if (u1 <= u0) return;
      ctx.fillStyle = j === ci ? 'rgba(240,207,138,0.16)' : 'rgba(240,207,138,0.05)';
      ctx.fillRect(px + (u0 - x0) / WD * pw, py, (u1 - u0) / WD * pw, hh);
    });
  };
  chartRows({
    x: X, y: 392, w: CW, rowH: 128, gap: 30, xr: [x0, t], alpha: ca, band,
    rows: [
      { title: '转子磁场（示意）', yr: [-1.25, 1.25], yt: [-1, 0, 1], series: [{ pts: pB, color: CYAN, width: 2.2 }] },
      { title: '霍尔输出 H1 / H2 / H3（示意）', yr: [-1.15, 1.15], yt: [], series: [{ pts: pH[0], color: GOLD, width: 2 }, { pts: pH[1], color: '#e6ebf3', width: 2 }, { pts: pH[2], color: '#8fd0ff', width: 2 }] },
    ],
  });
  const px = X + 44, pw = CW - 44;
  for (let k = 0; k < 3; k++) txt('H' + (k + 1), px - 9, 392 + 158 + 18 + 128 - (0.7 - k * 0.7 + 1.15) / 2.3 * 128 + 6, { size: 15, align: 'right', font: MONO, color: '#8e99a8', alpha: ca, shadow: 0 });
  // 当前步通电的两相：固定写在第一行标题的右端，不跟着竖带跳
  txt('当前通电 ' + STEPS[span[2]][3], X + CW, 392, { size: 20, weight: 700, align: 'right', color: GOLD, alpha: ca, shadow: 0.6 });
  // 时间轴：只画刻度、不标秒数（窗口在滚动、转速还在变，标秒数反而看不懂），右端写“时间 →”
  const ya = 392 + 128 + 158;
  for (let s = Math.ceil(x0 * 2) / 2; s <= t; s += 0.5) { const xx = px + (s - x0) / WD * pw; line(xx, ya, xx, ya + (Number.isInteger(s) ? 6 : 4), '#8e99a8', 1, ca * 0.8); }
  txt('时间 →', px + pw, ya + 24, { size: 15, align: 'right', color: '#8e99a8', alpha: ca, shadow: 0 });
  txt('开关量输出：只有 0 和 1', X, ya + 70, { size: 20, align: 'left', color: GRAY, alpha: ca });
}
