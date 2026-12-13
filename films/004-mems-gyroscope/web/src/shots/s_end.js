// 镜头 S7（55–60 秒）：芯片在光里，旁边那只陀螺还在转 → 转速掉下来、轴越歪越厉害 → 轮缘着地，绕着尖端滚小半圈停住
// 和 S1 呼应：开场是陀螺在转，收尾是它停下来、歪倒。陀螺的运动来自 topfall.js 的刚体仿真，不是手调的动画
// 压黑 / 渐黑由 main.js 统一处理
import { THREE, V, W, H, setCam, draw3D, vignette, sm, lerp, txt, tw, bottomShade } from '../core.js';
import { newLook, aim, filmGrain, backdrop, ENV1 } from '../look.js';
import { buildTop } from '../models/top.js';
import { buildPack } from '../models/pack.js';
import { place } from './s_fork.js';
import { simulate, sampleAt } from '../topfall.js';

const S = {}, DEG = Math.PI / 180;
const TOP_R = 1300;            // 陀螺最大半径 1 → 1300 µm（示意：只比芯片大一点，芯片才是主角）
const T0 = 55.25, T_HIT = 56.5;   // 镜头从黑里亮起来时陀螺已经在减速；仿真里轮缘着地的时刻对齐到 56.5 秒（一拍）
const P0 = V(4315, 0, -2260);  // 陀螺一开始立在哪儿（尖端位置）
const AZ = 116 * DEG;          // 停稳时对称轴指向的方位角（atan2(x, z)）：大致是画面右方、略偏向镜头
const SETTLE = 0.12;           // 停稳以后把剩下的极慢蠕动压成一条指数尾巴（秒）

export function build() {
  S.P = buildPack(); S.P.setExplode(0); S.top = buildTop();
  S.L = newLook({ key: 1.25, floor: { unit: 5000, f0: 0.1, k: 1.3, blur: 3.0, cap: 0.5 } });   // 主光调弱一点：盖板上的高光不至于糊成一片白
  S.L.scene.add(S.P.group, S.top.group);
  // 盖板是拉丝钢，这个机位正对着柔光箱在盖板上的反射方向，反射会糊成一大片白。
  // three.js r170 里，材质用的是场景环境时 material.envMapIntensity 不生效（被 scene.environmentIntensity 顶掉）；给材质单独指定环境贴图才压得住
  S.P.lid.children[0].material.envMap = ENV1; S.P.lid.children[0].material.envMapIntensity = 0.18;
  S.top.group.scale.setScalar(TOP_R);
  S.cam = new THREE.PerspectiveCamera(30, W / H, 100, 400000);
  // 仿真只在 build 时算一遍。绕竖直轴整体转一个角度，让停稳时的轴指向 AZ（仿真里倒下的方向是随机的，不转的话每次都不一样）
  S.sim = simulate({ muRim: 0.12, cR: 0.12 });
  const p = sampleAt(S.sim, S.sim.tRest + SETTLE), q = p.q;
  S.phi = AZ - Math.atan2(2 * (q[0] * q[1] - q[2] * q[3]), 2 * (q[1] * q[2] + q[0] * q[3]));
  S.tau0 = S.sim.tHit - (T_HIT - T0);   // 仿真时间 τ = S.tau0 + (t − T0)
}

// 仿真时间：t 过了停稳时刻以后，按指数收敛到「停稳 + SETTLE」，不再慢慢蠕动
function tauOf(t) { const x = S.tau0 + (t - T0), r = S.sim.tRest; return x <= r ? x : r + SETTLE * (1 - Math.exp(-(x - r) / SETTLE)); }

export function draw(t) {
  const tau = tauOf(t), p = sampleAt(S.sim, tau), c = Math.cos(S.phi), s = Math.sin(S.phi), h = S.phi / 2, ch = Math.cos(h), sh = Math.sin(h), q = p.q;
  // 绕 y 轴转 S.phi，再平移到 P0
  S.top.pose([ch * q[0] + sh * q[2], ch * q[1] + sh * q[3], ch * q[2] - sh * q[0], ch * q[3] - sh * q[1]], [P0.x + TOP_R * (p.tip[0] * c + p.tip[2] * s), P0.y + TOP_R * p.tip[1], P0.z + TOP_R * (-p.tip[0] * s + p.tip[2] * c)]);
  const u = sm(55.25, 60, t), st = { az: lerp(0.52, 0.80, u), el: 0.5, dist: 13500, look: V(2410, 500, -1370), sx: 0, sy: 0 };
  const { tgt } = place(S.cam, st);
  aim(S.L, st.dist, tgt);
  backdrop();
  S.L.floor.update(S.cam);
  draw3D(S.L.scene, S.cam, 0.5);
  vignette(); filmGrain(t, 0.035);
  // 56.0 总结；56.5 副句：跟着轮缘着地那一拍进来，两行连着读，副句在画面上多停 0.5 秒
  const a1 = sm(56.0, 56.4, t), a2 = sm(56.5, 56.9, t);
  bottomShade(300, a1);
  const s1 = '不依靠“陀螺”的旋转，', s2 = '陀螺仪也能正常工作', w1 = tw(s1, 56, 800), w2 = tw(s2, 56, 800), x = Math.round((W - w1 - w2) / 2);
  txt(s1, x, 902, { size: 56, weight: 800, align: 'left', alpha: a1, shadow: 0.9 }); txt(s2, x + w1, 902, { size: 56, weight: 800, align: 'left', color: '#f0cf8a', alpha: a1, shadow: 0.9 });
  txt('陀螺仪测转动，加速度计测平动，合起来就是惯性测量单元（IMU）', W / 2, 960, { size: 30, color: '#dfe5ee', alpha: a2, shadow: 0.9 });
}