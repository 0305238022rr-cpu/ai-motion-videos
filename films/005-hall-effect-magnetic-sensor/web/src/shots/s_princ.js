// 镜头 S2 原理（5–24 秒）+ S3 为什么用半导体（24–27.5 秒，同一个镜头不切镜）：
// 一片半导体薄片悬在暗场里，约 300 个金色电子从左向右流过；磁铁降下来（N 极朝下），青色磁感线穿过薄片，电子被推向近侧边缘；
// 电荷堆积，两种力平衡，出现霍尔电压。24 秒起磁铁翻回并升到远处，一块同样大小的铜片带着同样的磁铁从左侧滑入；
// 25.0–25.8 秒两块磁铁一起降到工作高度：硅的读数升到 31 mV，铜的读数几乎不动（右侧两条曲线）
import { THREE, V, W, H, draw3D, vignette, sm, eio, lerp, clamp } from '../core.js';
import { newLook, aim, place, filmGrain, backdrop, fieldT, copper, ENV1, DEG } from '../look.js';
import { buildHallPlate, PL } from '../models/hallplate.js';
import { buildMagnet } from '../models/magnet.js';
import { B, tanH, pathPow, build as chargeBuild } from '../sim.js';
import { drawPrincHud } from '../hud.js';

const S = {}, MAG_Y = 1.15 + 0.7, CU_X = -5.0, LIFT = 2.8;   // 磁铁中心的高度（磁铁长 1.4，底面离薄片 1.15）；铜片停在硅片左边 5.0；LIFT：磁铁升到远处时抬高多少
const MAG = { maxR: 3.2, fade: [1.9, 3.0], width: 6, az0: 350 * DEG, rings: 'lite', tap: 0.6 };
const BOX = { min: V(-PL.L / 2, -PL.T / 2, -PL.W / 2), max: V(PL.L / 2, PL.T / 2, PL.W / 2) }, CU_MIN = V(), CU_MAX = V();

export function build() {
  S.L = newLook({ ei: 1, key: 2.2, floor: false });
  S.P = buildHallPlate(); S.L.scene.add(S.P.group);
  S.mag = buildMagnet(MAG); S.mag.medium(BOX.min, BOX.max, 1, 0.022, 0.5); S.L.scene.add(S.mag.group);
  // 对比段：同样大小的铜片、同样的一块磁铁、同样的电子流，整组从左侧滑入
  S.C = new THREE.Group(); S.L.scene.add(S.C);
  // 铜片顶面正对柔光箱，整面反光会烧白：单独指定环境贴图并压低反射强度（rough 再大一点，让高光散开）
  S.Cu = buildHallPlate({ mat: copper({ rough: 0.5, envMap: ENV1, envMapIntensity: 0.35 }), edge: null, onTop: true, seed: 91, glow: false }); S.C.add(S.Cu.group);
  S.Cu.mat.depthWrite = false;   // 铜片本体不写深度：薄片下面的磁感线才画得上来，和硅片一样看得出线是穿过去的（否则线在铜片表面就断了）
  S.mag2 = buildMagnet(MAG); S.mag2.medium(BOX.min, BOX.max, 1, 0.022, 0.5); S.mag2.group.position.set(0, MAG_Y, 0); S.mag2.group.rotation.x = Math.PI; S.C.add(S.mag2.group);   // 和硅片那块一样：N 极朝下
  S.cam = new THREE.PerspectiveCamera(30, W / H, 0.3, 200);
}

export function draw(t) {
  fieldT(t);
  const Bv = B(t), ab = Math.abs(Bv), sg = Bv >= 0 ? 1 : -1;
  S.P.set(t, tanH(t), pathPow(t), chargeBuild(t) * clamp(ab / 100) * (1 - sm(23.9, 24.3, t)), sg);
  // 磁铁：10.0–10.5 从上方降下；20.5–21.3 靠近薄片；22.0–22.6 翻面（S 极朝下）；
  // 24.0–24.6 翻回 N 极朝下并升到远处（读数回 0），25.0–25.8 降回工作高度（对比：和铜片那块一起降下）
  const drop = sm(10.0, 10.5, t), near = sm(20.5, 21.3, t) - sm(24.0, 24.6, t), flip = sm(22.0, 22.6, t) - sm(24.0, 24.6, t), up = sm(24.0, 24.6, t), down = sm(25.0, 25.8, t);
  S.mag.group.position.set(0, MAG_Y + (1 - drop) * LIFT - 0.22 * near + LIFT * (up - down), 0);
  S.mag.group.rotation.x = Math.PI * (1 - flip);   // 0：N 极朝下；π：S 极朝下
  S.mag.set(0.2 + 0.8 * drop, 0.6 + 0.4 * clamp(ab / 100, 0, 1));
  // 对比段（24.0–27.5 秒）：铜片 24.0–25.0 从左侧滑入（磁铁先在高处）；铜里的电子几乎不偏转
  const u = eio((t - 24.0) / 1.0);
  S.C.visible = t > 24.0;
  if (S.C.visible) { S.C.position.x = CU_X - (1 - u) * 7.5; S.Cu.set(t, 0, 1); S.mag2.group.position.y = MAG_Y + LIFT * (1 - down); S.mag2.set(1, 1); }
  // 磁感线穿过薄片上、下表面的位置：各一个光斑
  S.mag.group.updateMatrixWorld(true);
  let n = 0;
  S.mag.pierce(BOX.min, BOX.max, (x, y, z, f, ax) => { if (ax === 0 && n < PL.NP) S.P.pierce(n++, x, y + f * 0.006, z, 0.32); });
  if (S.C.visible) {
    S.mag2.group.updateMatrixWorld(true);
    CU_MIN.copy(BOX.min); CU_MIN.x += S.C.position.x; CU_MAX.copy(BOX.max); CU_MAX.x += S.C.position.x;
    S.mag2.pierce(CU_MIN, CU_MAX, (x, y, z, f, ax) => { if (ax === 0 && n < PL.NP) S.P.pierce(n++, x, y + f * 0.006, z, 0.32); });
  }
  S.P.endPierce(n);
  // 镜头：5–24 秒缓慢环绕（方位角 17° → 26°）；24.0–25.0 拉远并移到两块薄片的中点、整体左移给右栏的曲线让位；
  // 主光跟着移过去，并把光斑放宽到能照全两块薄片
  place(S.cam, { az: lerp(17, 26, (t - 5) / 19) * DEG, el: 35 * DEG, dist: lerp(lerp(9.9, 9.2, eio((t - 5.5) / 4.5)), 16.5, u), look: V(lerp(0, CU_X / 2, u), 0.5, 0), sx: lerp(-215, -330, u), sy: lerp(40, 110, u) });
  aim(S.L, 22, V(lerp(0, CU_X / 2, u), 0.6, 0));
  S.L.key.angle = lerp(0.16, 0.30, u);
  backdrop({ cx: lerp(760, 800, u), cy: 560 });
  draw3D(S.L.scene, S.cam, 0.7);
  vignette(); filmGrain(t, 0.035);
  drawPrincHud(t, S.cam, CU_X);
}
