// 镜头 S4（33–39 秒）：晶圆 → 推向其中一颗裸片 → 光刻 → 刻蚀 → 释放 → 真空封装
// 四步的进度都在 draw(t) 里按时间算；步骤条和标题在 ui.js
import { THREE, V, W, H, setCam, proj, draw3D, vignette, sm, eio, eo, lerp, clamp, win } from '../core.js';
import { newLook, aim, filmGrain, backdrop } from '../look.js';
import { title, callout, stepBar } from '../ui.js';
import { buildWafer, WAF, THW } from '../models/wafer.js';
import { place, mix } from './s_fork.js';

const S = {};
// 机位：W 整片晶圆 → D 一颗裸片 → F 音叉特写
const CAM = {
  W: { az: 0.85, el: 0.62, dist: 170000, look: V(0, 0, 0), sx: 0, sy: 0 },
  D: { az: 0.66, el: 0.66, dist: 6400, look: V(0, -10, 0), sx: 0, sy: 0 },
  F: { az: 0.66, el: 0.62, dist: 2100, look: V(0, -THW + 19, 0), sx: -170, sy: 10 },
};
const camAt = t => t < 34.9 ? mix(CAM.W, CAM.D, eio((t - 33) / 1.0)) : mix(CAM.D, CAM.F, eio((t - 34.9) / 1.1));

export function build() {
  S.wafer = buildWafer();
  S.L = newLook({ floor: { unit: 50000, y: -(THW + WAF.T), f0: 0.1, k: 1.3, blur: 2, cap: 0.5 } }); S.L.scene.add(S.wafer.group);
  S.cam = new THREE.PerspectiveCamera(30, W / H, 10, 6000000);
}

export function draw(t) {
  // 晶圆减速转到位（33–34 秒），之后停住
  const u = clamp((t - 33) / 1.0);
  S.wafer.group.rotation.y = 0.3 * (2 * u - u * u);
  // ① 光刻 34.0–35.0：紫外光带从左扫到右，留下音叉图案
  const sweep = -1040 + 2080 * sm(34.1, 34.8, t), band = win(t, 34.05, 34.9, 0.1, 0.12);
  // ② 刻蚀 35.0–36.0：图案周围的硅被去掉，音叉凸出来；末尾去掉光刻胶
  const etch = eio((t - 35.0) / 0.8), strip = sm(35.72, 35.98, t), etchGlow = win(t, 35.0, 35.85, 0.1, 0.15) * (0.65 + 0.35 * Math.sin(t * 40));
  // ③ 释放 36.0–37.0：牺牲层溶掉，两臂悬空，轻轻晃几下
  const rel = sm(36.05, 36.75, t), relGlow = win(t, 36.0, 36.8, 0.1, 0.2);
  const boing = t > 36.6 ? 1.4 * Math.exp(-(t - 36.6) * 4) * Math.sin(2 * Math.PI * 3 * (t - 36.6)) : 0;
  // ④ 真空封装 37.0 起：透明盖板落下，密封圈亮起，腔内两臂振动
  const drop = t < 37.0 ? null : t < 37.5 ? 900 * (1 - eo((t - 37.0) / 0.5)) : t < 37.62 ? 16 * Math.sin(Math.PI * (t - 37.5) / 0.12) : 0;
  const ring = t < 37.45 ? 0 : 1.6 * Math.exp(-(t - 37.5) * 1.6) * sm(37.45, 37.55, t) + 0.25 * sm(37.45, 37.6, t);
  const power = sm(37.6, 38.1, t), dx = 5 * power * Math.cos(2 * Math.PI * (t - 37.6)) + boing;
  S.wafer.die.set({ sweep, band, etch, strip, etchGlow, rel, relGlow, ring, lidY: drop === null ? null : -THW + WAF.RINGH + drop, forkOn: t >= 34.95, dx, power });

  const st = camAt(t);
  S.cam.near = st.dist * 0.05; S.cam.far = st.dist * 30;
  const { tgt } = place(S.cam, st);
  aim(S.L, st.dist, tgt);
  backdrop();
  S.L.floor.update(S.cam);
  draw3D(S.L.scene, S.cam, 0.5);
  vignette(); filmGrain(t, 0.035);

  const ta = sm(33.3, 33.7, t);
  title('制造：一次做一整片，再抽成真空', '工艺示意', ta, { scrim: 0.8 });
  stepBar(96, 238, ['光刻', '刻蚀', '释放', '真空封装'], t < 34 ? -1 : t < 35 ? 0 : t < 36 ? 1 : t < 37 ? 2 : 3, ta);
  const ca = sm(37.5, 37.8, t);
  // 引线指在密封圈里、硅臂旁边的空地上（盖板下面的空腔），不指在发光的梳齿上
  if (ca > 0.003) callout(proj(V(315, -THW, -80), S.cam), 1400, 330, '真空腔', '空气阻尼小，振动持久', ca);
}
