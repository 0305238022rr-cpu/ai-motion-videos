// 镜头 S2 + S3（5–33 秒）：芯片封装 → 三层竖向分开 → 俯冲到结构层看音叉 → 通电起振 → 原理（驱动、旋转、科里奥利力、读出）。一个连续镜头
// 13 秒以后芯片按 sim.js 的 yaw(t) 绕 y 轴慢慢偏转，2D 叠加层（HUD、箭头、公式、结论）在 ../hud.js
import { THREE, V, W, H, ctx, setCam, proj, draw3D, vignette, scaleBar, sm, eio, lerp } from '../core.js';
import { newLook, aim, filmGrain, backdrop } from '../look.js';
import { title, callout, scrimTop } from '../ui.js';
import { drawHud } from '../hud.js';
import { buildPack, PACK, Y_STR, Y_LID, FLOOR } from '../models/pack.js';
import { TH } from '../models/fork.js';
import { xvis, zvis, LAGVIS, yaw } from '../sim.js';

const S = {}, DEG = Math.PI / 180, CHIP_TOP = PACK.SUB + PACK.STR + PACK.LID;
// 机位：A 芯片合着 → B 三层分开 → C 音叉特写（13 秒以后一直停在 C）
// az / el：方位角和仰角；dist：相机到 look 的距离；sx / sy：look 在画面上偏离中心的像素（向右、向下为正）
const CAM = {
  A: { az: 44 * DEG, el: 25 * DEG, dist: 8300, look: V(0, 360, 0), sx: -150, sy: -20 },   // 和钩子里芯片镜头的收尾机位完全相同：5 秒处不切镜、不闪白，镜头停住后三层才分开
  B: { az: 44 * DEG, el: 28 * DEG, dist: 16000, look: V(0, 2710, 0), sx: 40, sy: -32 },
  C: { az: 0.66, el: 0.6, dist: 1500, look: V(0, Y_STR + PACK.RISE + FLOOR + 13, 0), sx: -269, sy: 0 },
};
export const mix = (a, b, u) => ({ az: lerp(a.az, b.az, u), el: lerp(a.el, b.el, u), dist: Math.exp(lerp(Math.log(a.dist), Math.log(b.dist), u)), look: a.look.clone().lerp(b.look, u), sx: lerp(a.sx, b.sx, u), sy: lerp(a.sy, b.sy, u) });
const camAt = t => t < 8 ? mix(CAM.A, CAM.B, eio((t - 5.5) / 1.0)) : mix(CAM.B, CAM.C, eio((t - 8.0) / 1.0));
// 相机放在 look 的 (az, el, dist) 方向，再平移视线让 look 落在画面 (sx, sy) 处
export function place(cam, st) {
  const dir = V(Math.sin(st.az) * Math.cos(st.el), Math.sin(st.el), Math.cos(st.az) * Math.cos(st.el));
  const right = V(Math.cos(st.az), 0, -Math.sin(st.az)), up = right.clone().cross(dir.clone().negate());
  const ppm = H / (2 * st.dist * Math.tan(15 * DEG));   // 目标深度处每 µm 的像素数
  const tgt = st.look.clone().addScaledVector(right, -st.sx / ppm).addScaledVector(up, st.sy / ppm);
  setCam(cam, st.look.clone().addScaledVector(dir, st.dist), tgt, 30);
  return { ppm, right, tgt };
}
// 白 → 金：通电后“驱动梳齿”的标注变金色
const warm = u => 'rgb(' + [[255, 240], [255, 207], [255, 138]].map(([a, b]) => Math.round(a + (b - a) * u)).join(',') + ')';

export function build() {
  S.P = buildPack();
  S.L = newLook({ floor: { unit: PACK.W, f0: 0.1, k: 1.3, blur: 3.5, cap: 0.5 } }); S.L.scene.add(S.P.group);
  S.cam = new THREE.PerspectiveCamera(30, W / H, 60, 160000);
}

export function draw(t) {
  const ex = eio((t - 5.5) / 1.0);          // 5.5–6.5 秒：三层竖向分开
  S.P.setExplode(ex);
  // 13 秒以后：芯片绕 y 轴慢慢偏转；检测梳齿从 27.0 秒起发青光
  S.P.group.rotation.y = t >= 13 ? yaw(t) : 0;
  // 通电：驱动梳齿亮起，两臂反相振动（振幅 1 秒内升到满幅）。要在画 3D 之前设好，单帧导出时这一帧才带发光
  S.P.fork.set(xvis(t), zvis(t, LAGVIS), sm(11.5, 11.8, t), sm(27.0, 27.4, t));
  const st = camAt(t), { ppm, right, tgt } = place(S.cam, st);
  const cover = window.COVERCAM;            // 封面：用外部给的机位拍一张不带文字的干净画面
  if (cover) { const o = CAM.C.look; setCam(S.cam, o.clone().add(V(...cover.p)), o.clone().add(V(...cover.l)), 30); }
  aim(S.L, t < 8 ? CAM.B.dist : st.dist, tgt);   // 合着和三层分开时主光都放在三层分开时的距离上：离得远，盖板上的高光不会糊成一大片白；俯冲后跟着镜头走，阴影才够细
  backdrop();
  S.L.floor.update(S.cam);
  draw3D(S.L.scene, S.cam, 0.5);
  vignette(); filmGrain(t, 0.035);
  if (cover) return;
  // 俯冲途中基板从字幕后面经过：底部多压一层暗渐变，字幕不被金走线打散
  const sh = sm(7.95, 8.25, t) * (1 - sm(8.75, 9.05, t));
  if (sh > 0.003) { ctx.save(); ctx.globalAlpha = sh * 0.6; const g = ctx.createLinearGradient(0, H - 330, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.9)'); ctx.fillStyle = g; ctx.fillRect(0, H - 330, W, 330); ctx.restore(); }

  // 5.0–5.65 秒：钩子里那条「MEMS 陀螺仪」标注跨过 5 秒接着显示（两个镜头机位相同，中间没有切镜），三层分开前收掉
  const ca0 = 1 - sm(5.35, 5.65, t);
  if (ca0 > 0.003) { const p = proj(V(PACK.W / 2, CHIP_TOP, -PACK.W / 2), S.cam); callout(p, 1400, p.y - 36, 'MEMS 陀螺仪', '3 × 3 mm · 里面没有转动的零件', ca0); }
  // 左上角标题。11.5 秒通电后副标题换成“两臂反相振动，外部冲击相互抵消”：旧句上移淡出、新句从下方淡入，错开 0.05 秒，不叠字
  // 12.7–13.3 秒整行换成「原理」那一行（hud.js 接着画）：旧的上移淡出、新的从下方淡入，中间不空帧
  // 俯冲到特写后，标题底下垫一层暗底：密封圈的金线从标题后面穿过。暗底从 8.4 秒一直垫到本镜头结束，中间不撤
  const ta = sm(5.25, 5.6, t), out = sm(12.7, 13.05, t), u1 = sm(11.4, 11.7, t), u2 = sm(11.65, 11.95, t);
  scrimTop(sm(8.4, 9.0, t));
  title('拆开看：一颗 3×3 毫米的芯片', null, ta * (1 - out), { dy: -16 * out });
  title(null, '结构示意，尺寸已调整', ta, { sa: (1 - out) * (1 - u1), sdy: -10 * u1 });
  title(null, '两臂反相振动，外部冲击相互抵消', ta, { sa: (1 - out) * u2, sdy: 10 * (1 - u2) });

  // 6.5 / 7.0 / 7.5 秒：三层标注
  const la = 1 - sm(7.85, 8.1, t);
  if (la > 0) {
    const ys = Y_STR + PACK.RISE * ex, yl = Y_LID + 2 * PACK.RISE * ex, hw = PACK.W / 2, hd = PACK.DIE / 2;
    for (const [head, sub, wp, tk] of [
      ['盖板', '扣在结构层上，腔体抽成真空', V(hw, yl + PACK.LID / 2, -hw), 6.5],
      ['音叉结构', '两根悬空的硅臂', V(hd, ys + PACK.STR / 2, -hd), 7.0],
      ['基板', '读出电路和焊盘', V(hw, PACK.SUB / 2, -hw), 7.5]]) {
      const a = la * sm(tk, tk + 0.3, t); if (a <= 0) continue;
      const p = proj(wp, S.cam); callout(p, 1400, p.y + 12, head, sub, a);
    }
  }
  // 9.0 / 9.5 / 10.0 / 10.5 秒：音叉的四个部件（标注从上到下按部件在画面上的高低排，引线不交叉）
  const fa = 1 - sm(12.6, 12.9, t), fy = Y_STR + PACK.RISE * ex + FLOOR, pw = sm(11.5, 11.8, t);
  if (fa > 0) for (const [head, sub, x, z, ly, tk, col] of [
    ['检测梳齿', '差分电容', 162, -305, 300, 10.0, '#fff'],
    ['弹簧梁', '弹性支撑', 175, -200, 540, 10.5, '#fff'],
    ['驱动梳齿', '静电驱动', 190, -100, 680, 9.5, warm(pw)],
    ['音叉臂', '悬空的硅', 120, 180, 820, 9.0, '#fff']]) {
    const a = fa * sm(tk, tk + 0.3, t); if (a > 0) callout(proj(V(x, fy + TH, z), S.cam), 1420, ly, head, sub, a, { col });
  }
  // 比例尺：3 mm → 500 µm → 100 µm
  const p0 = proj(st.look, S.cam).x, bar = (L, label, a) => { if (a > 0.003) scaleBar(96, 930, proj(st.look.clone().addScaledVector(right, L), S.cam).x - p0, label, a); };
  bar(3000, '3 mm', sm(5.3, 5.6, t) * (1 - sm(7.9, 8.1, t)));
  bar(500, '500 µm', sm(8.05, 8.2, t) * (1 - sm(180, 260, 500 * ppm)));
  bar(100, '100 µm', sm(50, 80, 100 * ppm));
  // 13 秒以后：原理段的 HUD、箭头、公式、结论
  if (t >= 12.9) drawHud(t, S.cam);
}
