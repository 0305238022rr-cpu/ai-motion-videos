// 镜头 S4 芯片里（27.5–34.5 秒）：封装变半透明，露出裸片（十字形霍尔片 + 三块电路 + 金线）；
// 推近霍尔片，电流方向像钟表指针一样每 0.5 秒转 90°，右侧读数曲线画出四级台阶，再翻正、合并
import { THREE, V, W, H, proj, draw3D, vignette, sm, eio, lerp, txt, dot, clamp } from '../core.js';
import { newLook, aim, place, filmGrain, backdrop, fieldT, GOLD, RED, DEG } from '../look.js';
import { title, callout, arrow } from '../ui.js';
import { buildChip } from '../models/chip.js';
import { spinAngle } from '../sim.js';
import { drawSpinChart } from '../hud.js';

const S = {}, C = V(0, 0.335, 0);   // 十字形霍尔片的中心
const blk = i => V(S.chip.blocks[i].cx, 0.34, S.chip.blocks[i].cz);

export function build() {
  S.L = newLook({ ei: 1.15, key: 3.2, angle: 0.22, floor: { unit: 3 } });
  S.chip = buildChip(); S.L.scene.add(S.chip.group);
  S.cam = new THREE.PerspectiveCamera(30, W / H, 0.3, 200);
}

export function draw(t) {
  fieldT(t);
  const xr = sm(28.5, 29.3, t), push = eio((t - 30.5) / 1.3), sig = (t - 29.0) / 1.4;
  S.chip.set({ xray: xr, sig: sig >= 0 && sig <= 1 ? sig : -1, glow: 1 + 0.8 * sm(30.5, 31, t) });
  place(S.cam, { az: 30 * DEG, el: 40 * DEG, dist: lerp(lerp(15.5, 11.5, eio((t - 27.5) / 1.0)), 6.4, push), look: V(0, 0.45, 0), sx: lerp(-250, -300, push), sy: lerp(40, 70, push) });
  aim(S.L, 20, V(0, 0.4, 0));
  backdrop({ cx: 720, cy: 580 });
  draw3D(S.L.scene, S.cam, 0.7);
  vignette(); filmGrain(t, 0.035);

  title('芯片里', '霍尔片 + 读出电路', '结构示意，尺寸已调整', sm(27.8, 28.2, t));
  // 裸片上的四块标注：28.5 / 29.0 / 29.5 / 30.0 秒
  const out = 1 - sm(30.5, 30.9, t);
  let a = sm(28.5, 28.8, t) * out; if (a > 0.003) callout(proj(C, S.cam), 470, 330, '霍尔片 · 十字形', null, a, { align: 'right' });
  a = sm(29.0, 29.3, t) * out; if (a > 0.003) callout(proj(blk(0), S.cam), 430, 810, '放大器', null, a, { align: 'right' });
  a = sm(29.5, 29.8, t) * out; if (a > 0.003) callout(proj(blk(1), S.cam), 780, 250, '模数转换', null, a);
  a = sm(30.0, 30.3, t) * out; if (a > 0.003) callout(proj(blk(2), S.cam), 980, 810, '校准 · 输出', null, a);
  a = sm(30.9, 31.3, t); if (a > 0.003) callout(proj(V(0.95, 0.6, -0.62), S.cam), 1110, 330, '输出', '开关 · 线性 · 角度', a);
  // 旋转电流：金色箭头 = 电流方向；红色小点 = 读霍尔电压的那一对臂
  const ca = sm(30.5, 30.8, t);
  if (ca > 0.003) {
    const ang = spinAngle(t), d = V(Math.cos(ang), 0, Math.sin(ang)), e = V(-d.z, 0, d.x);
    arrow(proj(C.clone().addScaledVector(d, -0.22), S.cam), proj(C.clone().addScaledVector(d, 0.22), S.cam), GOLD, ca, 5, 9, 20);
    for (const s of [-1, 1]) { const p = proj(C.clone().addScaledVector(e, s * 0.21), S.cam); dot(p.x, p.y, 9, RED, ca * 0.3); dot(p.x, p.y, 4.2, RED, ca); }
  }
  drawSpinChart(t, { alpha: sm(30.5, 30.9, t) });
}
