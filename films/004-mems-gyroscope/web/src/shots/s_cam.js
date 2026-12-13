// 镜头 S6 应用 1（43–47 秒）：相机 · 光学防抖
// 机身在抖（手抖），镜头反向补偿；取景画面是稳像之后的结果，世界坐标里不动 → 屏里地平线不晃
import { THREE, V, W, H, setCam, proj, draw3D, vignette, txt, line, MONO, GOLD, CYAN, sm } from '../core.js';
import { newLook, aim, filmGrain, backdrop } from '../look.js';
import { title, callout, thinChart } from '../ui.js';
import { buildCamera } from '../models/camera.js';

const S = {};
const DEG = Math.PI / 180;
const T0 = 43.0, T1 = 47.0;
const K = 0.85;        // 镜头反向补偿的比例（青线幅值 / 金线幅值）
const F_BODY = 5.0;    // 焦距折算成机身单位（50 mm）
const EXAG = 12;       // 镜头位移的放大倍数（示意：让“反向移动”看得出来）

// 手抖：6–9 Hz 的不规则抖动 + 一点慢漂移。[幅度(°), 频率(Hz), 相位]
const WOB = {
  roll:  [[0.45, 6.2, 0.4], [0.22, 7.6, 2.1], [0.10, 8.9, 4.3], [0.60, 0.55, 1.1]],
  pitch: [[0.30, 6.7, 1.6], [0.15, 7.9, 3.4], [0.07, 9.3, 5.2], [0.38, 0.75, 0.4]],
  yaw:   [[0.22, 7.1, 0.9], [0.12, 8.4, 2.6], [0.05, 9.2, 4.8], [0.21, 0.45, 2.2]],
};
const TRN = [[0.22, 7.3, 0.7], [0.10, 8.6, 2.9], [0.16, 0.50, 1.4]];   // 平移（幅度按机身单位）

const wob = (list, u) => { let a = 0; for (const [amp, f, ph] of list) a += amp * Math.sin(2 * Math.PI * f * u + ph); return a; };

function shake(t) {
  const u = t - T0;
  return {
    roll: wob(WOB.roll, u) * DEG, pitch: wob(WOB.pitch, u) * DEG, yaw: wob(WOB.yaw, u) * DEG,
    dx: wob(TRN, u), dy: wob(TRN, u + 1.7) * 0.8, dz: wob(TRN, u + 3.1) * 0.5,
  };
}
// 陀螺仪测到的横滚角速度（°/s）：抖动角度对时间求导
function rollRate(t) {
  const u = t - T0; let w = 0;
  for (const [amp, f, ph] of WOB.roll) w += amp * f * 2 * Math.PI * Math.cos(2 * Math.PI * f * u + ph);
  return w;
}

// 机位：机身的静息坐标系里，后上方偏一侧 56°、仰角 15°
const DIST = 32, AZ = -56 * DEG, EL = 15 * DEG, FOV = 30;   // 负号：机位在机身左侧，镜筒从画面左边探出来
const BODY_Y = 5.0;        // 机身中心离地（悬空一点，下面有倒影）
const REST_YAW = 250 * DEG;   // 机身静息朝向：让背面正对柔光箱那一侧，同时侧板吃到一点光（主光在左后上方）

export function build() {
  S.C = buildCamera();
  S.rig = new THREE.Group();            // 静息姿态
  S.rig.position.set(0, BODY_Y, 0);
  S.rig.rotation.set(0, REST_YAW, 0);
  S.sh = new THREE.Group();              // 手抖（相对机身）
  S.rig.add(S.sh);
  S.sh.add(S.C.group);
  S.L = newLook({ ei: 1.6, floor: { unit: 13, f0: 0.12, k: 1.25, blur: 3.2, cap: 0.55 } });
  S.L.key.decay = 0;            // 场景尺度小（厘米级），关掉距离衰减，主光才照得亮
  S.L.key.intensity = 3.0;
  S.L.scene.add(S.rig);
  S.cam = new THREE.PerspectiveCamera(FOV, W / H, 1, 400);
  // 机身静息坐标系里的机位；视线往右偏一点，机身就落在画面偏左，右边留给曲线图
  const dir = V(Math.sin(AZ) * Math.cos(EL), Math.sin(EL), Math.cos(AZ) * Math.cos(EL));
  S.camPos = dir.clone().multiplyScalar(DIST);
  S.look = V(0, 0, 0);
  S.rig.updateMatrixWorld(true);
  S.camPos.applyMatrix4(S.rig.matrixWorld);
  // 视线的“右方向”偏 5.6 个单位 → 机身在画面里偏左，右边留给曲线图
  const right = V(Math.cos(AZ), 0, -Math.sin(AZ));
  S.look.addScaledVector(right, 5.6).applyMatrix4(S.rig.matrixWorld);
  // 轮廓光：从机身后上方（画面左侧、镜头对面）打一道冷色擦光。机身是黑的，没有这道光，轮廓就埋进暗背景里
  const toCam = S.camPos.clone().sub(S.rig.position).normalize(), side = V(toCam.z, 0, -toCam.x).normalize();
  S.rim = new THREE.SpotLight(0xb9d0ff, 18, 0, 0.36, 0.9, 0);
  S.rim.position.copy(S.rig.position).addScaledVector(toCam, -40).addScaledVector(side, -24).add(V(0, 24, 0));
  S.rim.target.position.copy(S.rig.position).add(V(0, 1.5, 0));
  S.L.scene.add(S.rim, S.rim.target);
}

export function draw(t) {
  const s = shake(t);
  // ---------- 机身：转 + 移 ----------
  S.sh.rotation.set(s.pitch, s.yaw, s.roll);
  S.sh.position.set(s.dx, s.dy, s.dz);
  // ---------- 镜头：反向补偿（反向转 + 反向移） ----------
  S.C.lens.rotation.set(-K * s.pitch, -K * s.yaw, -K * s.roll);
  S.C.lens.position.set(K * s.yaw * F_BODY * EXAG, K * s.pitch * F_BODY * EXAG, 0);
  // ---------- 取景画面：反向补偿机身运动 → 世界坐标里不动 ----------
  S.C.paint({ roll: K * s.roll, pitch: K * s.pitch, yaw: K * s.yaw, dx: s.dx, dy: s.dy });

  setCam(S.cam, S.camPos, S.look, FOV);
  aim(S.L, DIST, S.rig.position);
  // 背景用纯黑：这个机位几乎平视，地板平面的远端边缘落在画面 y≈105 处，边缘上方露出的就是背景；
  // 默认的深蓝背景比这一带没被照亮的地板亮，会在画面顶上留下一条浅色带
  backdrop({ top: '#000000', mid: '#000000', glow: 'rgba(0,0,0,0)' });
  S.L.floor.update(S.cam);
  draw3D(S.L.scene, S.cam, 0.5);
  vignette(); filmGrain(t, 0.035);

  // ---------- 左上角标题 ----------
  const ta = sm(43.3, 43.85, t);
  title('应用 1/3　相机 · 光学防抖', '手在抖，画面不抖', ta, { scrim: 0.45 });

  // ---------- 45.5 秒：陀螺仪标注 ----------
  const ga = sm(45.5, 45.9, t);
  if (ga > 0.003) {
    const p = proj(S.C.gyroPos(), S.cam);
    callout(p, 1148, 232, '陀螺仪 · 测出抖动，镜头反向移动', null, ga, { col: '#f0cf8a', size: 32 });
  }

  // ---------- 右侧细线图：角速度 ----------
  const cx = 1226, cy = 592, cw = 648, ch = 322;
  const pg = [], pc = [];
  for (let u = T0; u <= t + 1e-6; u += 1 / 60) { const w = rollRate(u); pg.push([u, w]); pc.push([u, -K * w]); }
  thinChart({
    x: cx, y: cy, w: cw, h: ch, alpha: 1,
    title: '角速度（°/s，示意）', xr: [T0, T1], yr: [-40, 40], yt: [-40, -20, 0, 20, 40],
    series: [
      { pts: pg, color: GOLD, width: 2.2 },
      { pts: pc, color: CYAN, width: 2.2 },
    ],
  });
  // 图例
  line(cx + 318, cy - 8, cx + 348, cy - 8, GOLD, 3.5, 1);
  txt('机身抖动', cx + 358, cy, { size: 22, align: 'left', weight: 700, color: GOLD });
  line(cx + 468, cy - 8, cx + 498, cy - 8, CYAN, 3.5, 1);
  txt('镜头补偿', cx + 508, cy, { size: 22, align: 'left', weight: 700, color: CYAN });
  // 横轴：秒
  const px0 = cx + 46, pw = cw - 46;
  for (let k = 0; k <= 4; k++) {
    const v = T0 + k, xx = px0 + (k / 4) * pw;
    txt(k === 0 ? '43 s' : k === 4 ? '47 s' : String(v), xx, cy + ch + 24, { size: 17, font: MONO, color: '#8e99a8', align: k === 0 ? 'left' : k === 4 ? 'right' : 'center', shadow: 0 });
  }
}
