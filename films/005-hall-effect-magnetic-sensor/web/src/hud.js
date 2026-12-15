// 2D 叠加层：原理段（标注、力箭头、电荷、读数、两行曲线、公式）和芯片里的旋转电流读数曲线
import { V, W, ctx, proj, txt, line, dot, sm, clamp, eio, MONO } from './core.js';
import { GOLD, CYAN, RED, WHITE, GRAY, COPPER } from './look.js';
import { title, callout, chartRows, readout, arrow } from './ui.js';
import { B, hallV, build, SPIN, K_CU } from './sim.js';
import { PL } from './models/hallplate.js';

const X = 1276, CW = 548, CY = 372, RH = 116, GAP = 34;
const num = (v, d) => (Math.abs(v) < 0.5 * 10 ** -d ? '' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d);   // 不会出“-0.0”

// 原理段（5–24 秒）。3D 画面由 s_princ.js 画完后调用。读数、曲线都来自 sim.js
export function drawPrincHud(t, cam, cuX = -5) {
  const Bv = B(t), Vv = hallV(t), bu = build(t), ab = Math.abs(Bv), sg = Bv >= 0 ? 1 : -1;
  const end = 1 - sm(23.9, 24.3, t);   // 24 秒起交给“为什么用半导体”：曲线和读数淡出
  const L = PL.L, Wd = PL.W;
  // ---- 左上角标题：10 秒起副字换成示意说明 ----
  const ta = sm(5.2, 5.6, t) * end;
  title('原理', '霍尔效应', '1879 年，埃德温·霍尔在金箔上发现', ta, { sa: ta * (1 - sm(9.8, 10.2, t)) });
  const s2 = ta * sm(10.2, 10.6, t);
  if (s2 > 0.003) txt('示意：偏转角放大约 20 倍', 120, 164, { size: 24, align: 'left', color: GRAY, alpha: s2 });
  // ---- 标注 ----
  let a = sm(6.0, 6.3, t) * (1 - sm(9.6, 9.9, t));
  if (a > 0.003) callout(proj(V(-L / 2 + 0.35, 0, Wd / 2), cam), 330, 880, '半导体薄片（霍尔片）', null, a, { align: 'right' });
  a = sm(6.5, 6.8, t) * (1 - sm(14.1, 14.4, t));
  if (a > 0.003) callout(proj(V(0.9, 0, 0.4), cam), 1000, 880, '电子', null, a);
  a = sm(10.0, 10.3, t) * (1 - sm(19.2, 19.5, t));
  if (a > 0.003) { const p = proj(V(0.72, 0.62, 0), cam); callout(p, p.x + 120, p.y - 30, '磁场 B', null, a); }
  a = sm(20.5, 20.8, t) * (1 - sm(21.8, 22.0, t));
  if (a > 0.003) { const p = proj(V(0.38, 2.0, 0), cam); callout(p, p.x + 120, p.y - 10, '磁场加倍，电压加倍', null, a); }
  a = sm(22.0, 22.3, t) * end;
  if (a > 0.003) { const p = proj(V(0.38, 2.0, 0), cam); callout(p, p.x + 120, p.y - 10, '方向一反，正负对调', null, a); }
  // ---- 力箭头：洛伦兹力（白）推向近侧，电场力（红）拉回远侧；18 秒两者等大。磁场反向后两个箭头一起反向 ----
  // 箭头以薄片中线为中心、长度随磁场变，最长也只到薄片边缘以内（不压到边缘上的电荷）；标签写在中点旁边
  const k = clamp(ab / 100, 0, 1.25), ya = 0.08, len = 0.9 * k, zc = 0.45, xl = -0.95, xe = -0.62;
  const la = sm(11.5, 11.8, t) * sm(10, 60, ab) * end;
  if (la > 0.003) {
    const p0 = proj(V(xl, ya, -zc * sg), cam), p1 = proj(V(xl, ya, (-zc + len) * sg), cam);
    arrow(p0, p1, '#ffffff', la);
    txt('洛伦兹力', (p0.x + p1.x) / 2 - 22, (p0.y + p1.y) / 2 + 9, { size: 24, weight: 700, align: 'right', color: '#fff', alpha: la });
  }
  const ea = sm(15.5, 15.8, t) * sm(10, 60, ab) * end;
  if (ea > 0.003) {
    const p0 = proj(V(xe, ya, zc * sg), cam), p1 = proj(V(xe, ya, (zc - len * bu) * sg), cam);
    arrow(p0, p1, RED, ea);
    txt('电场力', (p0.x + p1.x) / 2 + 22, (p0.y + p1.y) / 2 + 9, { size: 24, weight: 700, align: 'left', color: RED, alpha: ea });
  }
  // ---- 电荷：近侧边缘青色「−」、远侧边缘红色「+」，依次出现；磁场反向后对调 ----
  const nx = 9;
  for (let i = 0; i < nx; i++) {
    const x = -L / 2 + 0.3 + i * (L - 0.6) / (nx - 1), t0 = 14.5 + i * 0.3, ai = sm(t0, t0 + 0.12, t) * sm(15, 70, ab) * end;
    if (ai <= 0.003) continue;
    const fl = (1 - sm(t0 + 0.06, t0 + 0.5, t));   // 出现时闪一下：每下滴答都有看得见的来源
    for (const sz of [1, -1]) {
      const p = proj(V(x, 0, sz * (Wd / 2 + 0.16)), cam), neg = sz * sg > 0, col = neg ? CYAN : RED;
      ctx.save(); ctx.globalAlpha = clamp(ai); ctx.shadowColor = col; ctx.shadowBlur = 12 + 22 * fl; ctx.fillStyle = col; ctx.font = '700 ' + (30 + 9 * fl).toFixed(1) + 'px ' + MONO; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(neg ? '−' : '+', p.x, p.y); ctx.restore();
    }
  }
  // ---- 近、远两侧探针之间的霍尔电压读数（红）----
  const va = sm(19.5, 19.9, t) * end;
  if (va > 0.003) {
    const pn = proj(V(0, 0, Wd / 2 + 0.06), cam), pf = proj(V(0, 0, -Wd / 2 - 0.06), cam), pl = proj(V(0, 0, Wd / 2 + 0.55), cam);
    line(pf.x, pf.y, pn.x, pn.y, RED, 2, va * 0.9);
    txt('V_{H} = ' + num(Vv, 0) + ' mV', pl.x, pl.y + 8, { size: 30, weight: 700, font: MONO, color: RED, alpha: va });
  }
  // ---- 右栏：读数、两行曲线（共用时间轴）、公式 ----
  const ra = sm(19.5, 19.9, t) * end;
  readout(X, 252, '磁场 B', num(Bv, 0) + ' mT', ra, { col: CYAN, size: 30 });
  readout(X, 298, '霍尔电压 V_{H}', num(Vv, 0) + ' mV', ra, { col: RED, size: 30 });
  const ptsB = [], ptsV = [], tEnd = Math.min(t, 24);
  for (let x = 10; x <= tEnd + 1e-6; x += 1 / 60) ptsB.push([x, B(x)]);
  for (let x = 14.5; x <= tEnd + 1e-6; x += 1 / 60) ptsV.push([x, hallV(x)]);
  chartRows({
    x: X, y: CY, w: CW, rowH: RH, gap: GAP, xr: [5, 24], alpha: end, xt: [5, 10, 15, 20, 24], xLabel: '秒',
    rows: [
      { title: '磁场（mT，示意）', yr: [-250, 250], yt: [-200, 0, 200], alpha: sm(10.0, 10.4, t), series: [{ pts: ptsB, color: CYAN, width: 2.2 }] },
      { title: '霍尔电压（mV，示意）', yr: [-80, 80], yt: [-62, 0, 62], alpha: sm(14.5, 14.9, t), series: [{ pts: ptsV, color: RED, width: 2.2 }] },
    ],
  });
  const fa = sm(19.8, 20.2, t) * end;
  txt('V_{H} = I·B / (n·q·t)', X, 742, { size: 38, weight: 700, align: 'left', font: MONO, color: WHITE, alpha: fa });
  txt('I 电流 · B 磁场 · n 载流子浓度 · q 电荷量 · t 厚度', X, 784, { size: 20, align: 'left', color: GRAY, alpha: fa });
  // ---- 为什么用半导体（24–27.5 秒）：标题、两块薄片的标注、右侧两条读数曲线、一句结论 ----
  if (t > 24.0) {
    title('', '为什么用半导体', '同样的电流和磁场', sm(24.3, 24.7, t));
    let a = sm(25.6, 25.85, t);
    if (a > 0.003) callout(proj(V(cuX - 1.0, 0, Wd / 2 + 0.06), cam), 230, 820, '铜片', null, a, { align: 'right' });   // 文字放在磁感线扇面之外
    a = sm(25.8, 26.05, t);
    if (a > 0.003) callout(proj(V(1.0, 0, Wd / 2 + 0.06), cam), 900, 960, '硅片', null, a);   // 写在薄片近侧边缘的下方
    a = sm(26.0, 26.25, t);
    if (a > 0.003) { txt('相差约 4 亿倍', X, 752, { size: 46, weight: 800, align: 'left', color: GOLD, alpha: a, shadow: 0.9 }); txt('示意', X, 792, { size: 20, align: 'left', color: '#8e99a8', alpha: a, shadow: 0 }); }   // 结论句放在右栏曲线下面
    // 右侧：硅、铜两个读数 + 曲线。25.0 秒起两块磁铁一起降下：硅的线从 0 升到 31 mV，铜的线停在 0（0.07 nV）
    const ca = sm(24.5, 24.9, t), pS = [], pC = [];
    for (let x = 25.0; x <= t + 1e-6; x += 1 / 60) { pS.push([x, Math.max(0, hallV(x))]); pC.push([x, 0]); }
    if (ca > 0.003) {
      line(X - 30, 321, X - 8, 321, RED, 3, ca); readout(X, 330, '硅', Math.max(0, Vv).toFixed(0) + ' mV', ca, { col: RED, size: 30 });
      line(X - 30, 365, X - 8, 365, COPPER, 3, ca); readout(X, 374, '铜', (K_CU * Math.max(0, Bv) * 1e-3).toFixed(2) + ' nV', ca, { col: COPPER, size: 30 });
      chartRows({ x: X, y: 430, w: CW, rowH: 200, xr: [24.5, 27.5], alpha: ca, xt: [25, 26, 27], xLabel: '秒',
        rows: [{ title: '霍尔电压（mV，示意）', yr: [0, 40], yt: [0, 20, 40], series: [{ pts: pS, color: RED, width: 2.4 }, { pts: pC, color: COPPER, width: 2.4 }] }] });
    }
  }
}

// 旋转电流的读数曲线：四个相位各画一级台阶（金色是霍尔信号，一上一下交替；红色是叠在上面的零点误差）；
// 32.5 秒起第 2、4 级整体翻正，台阶合成一条平直的金线，红色部分对消归零。
export function drawSpinChart(t, o = {}) {
  const { x = X, y = 560, w = CW, h = 240, alpha = 1 } = o;
  if (alpha <= 0.003) return;
  const T0 = SPIN.T0, yr = [-1.7, 1.9], px = x + 44, pw = w - 44, py = y + 22, ph = h - 22;
  const M = (vx, vy) => [px + (vx - T0) / 4 * pw, py + ph - (vy - yr[0]) / (yr[1] - yr[0]) * ph];
  const a = alpha, flip = eio((t - SPIN.FLIP) / 0.6), merge = sm(SPIN.MERGE, SPIN.MERGE + 0.7, t);
  txt(t < SPIN.FLIP + 0.3 ? '原始读数（示意）' : '合并后：信号留下，误差为零', x, y, { size: 21, weight: 700, align: 'left', color: '#dfe5ee', alpha: a, shadow: 0.6 });
  const lx = x + w - 236;   // 图例
  line(lx, y - 7, lx + 26, y - 7, GOLD, 3, a); txt('霍尔信号', lx + 34, y, { size: 17, align: 'left', color: GOLD, alpha: a, shadow: 0 });
  line(lx + 122, y - 7, lx + 148, y - 7, RED, 3, a); txt('零点误差', lx + 156, y, { size: 17, align: 'left', color: RED, alpha: a, shadow: 0 });
  for (const [v, lab] of [[1, '+'], [0, '0'], [-1, '−']]) { const [, gy] = M(T0, v); line(px, gy, px + pw, gy, '#9fb0c8', 1, a * (v === 0 ? 0.38 : 0.13)); txt(lab, px - 9, gy + 6, { size: 15, align: 'right', font: MONO, color: '#8e99a8', alpha: a, shadow: 0 }); }
  line(px, py + ph, px + pw, py + ph, '#c9d2de', 1.2, a * 0.55);
  for (let i = 0; i < 4; i++) txt('相位 ' + (i + 1), M(T0 + (i + 0.5) * SPIN.DT, 0)[0], py + ph + 24, { size: 16, color: '#8e99a8', alpha: a, shadow: 0 });
  // 第 i 级的金色（信号）画在 s，红色（误差）画在 s + e；翻正时第 2、4 级的 s 从 −1 变 +1、e 从 +E 变 −E；合并时 e 归零
  const lv = i => { const odd = i % 2 === 1; return { s: (odd ? -1 : 1) * SPIN.S * (odd ? 1 - 2 * flip : 1), e: SPIN.E * (odd ? 1 - 2 * flip : 1) * (1 - merge) }; };
  for (let i = 0; i < 4; i++) {
    const ta = T0 + i * SPIN.DT, te = Math.min(t, ta + SPIN.DT); if (t <= ta) break;
    const { s, e } = lv(i), [x0, yg] = M(ta, s), [x1, yr2] = M(te, s + e);
    if (Math.abs(yr2 - yg) > 0.5) { ctx.save(); ctx.globalAlpha = clamp(a * 0.22); ctx.fillStyle = RED; ctx.fillRect(x0, Math.min(yr2, yg), x1 - x0, Math.abs(yr2 - yg)); ctx.restore(); line(x0, yr2, x1, yr2, RED, 2.2, a * 0.95); }
    if (i) line(x0, M(ta, lv(i - 1).s)[1], x0, yg, GOLD, 2.2, a * 0.9);
    line(x0, yg, x1, yg, GOLD, 2.4, a * 0.95);
    if (te < ta + SPIN.DT) { dot(x1, yg, 9, GOLD, a * 0.22); dot(x1, yg, 3.6, GOLD, a); }
  }
  if (merge > 0.003) {
    const [, ym] = M(T0, SPIN.S);
    ctx.save(); ctx.globalAlpha = clamp(a * merge); ctx.strokeStyle = '#fff3cf'; ctx.lineWidth = 2.6; ctx.shadowColor = GOLD; ctx.shadowBlur = 14; ctx.beginPath(); ctx.moveTo(px, ym); ctx.lineTo(px + pw, ym); ctx.stroke(); ctx.restore();
    txt('信号', px + pw - 6, ym - 14, { size: 18, weight: 700, align: 'right', color: GOLD, alpha: a * merge, shadow: 0 });
    txt('误差 = 0', px + pw - 6, ym + 28, { size: 18, weight: 700, align: 'right', color: '#c9d2de', alpha: a * merge, shadow: 0 });
  }
}
