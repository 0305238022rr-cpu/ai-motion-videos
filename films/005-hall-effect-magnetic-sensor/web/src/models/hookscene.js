// 钩子（0–5 秒）和收尾（54.5–60 秒）共用的场景：一颗透视的霍尔芯片、一块悬在右上方的大磁铁、长而柔的磁感线穿过芯片和霍尔片
import { THREE, V } from '../core.js';
import { newLook, glowPoints } from '../look.js';
import { buildChip, CHIP, TOP as DIE_TOP } from './chip.js';
import { buildMagnet } from './magnet.js';

// 磁铁在芯片的右后上方，N 极朝向芯片；磁铁的轴线正对霍尔片（裸片中心），所以轴线那条磁感线正好穿过霍尔片
export const DIR = V(0.5, 0.7, -0.5).normalize(), CHIP_TOP = V(0, CHIP.Y0 + CHIP.H, 0), HALL = V(0, DIE_TOP, 0), UP = V(0, 1, 0);
export const BOX = { min: V(-CHIP.L / 2, CHIP.Y0, -CHIP.W / 2), max: V(CHIP.L / 2, CHIP.Y0 + CHIP.H, CHIP.W / 2) }, NP = 40;
// 大磁铁：磁感线一直画到 19（离磁铁中心），7 起缓慢淡出（开场磁铁离得远时，穿过芯片的那段也有六七成亮度）；线宽从 2.5 到 14 收窄到 55%。
// 穿过芯片的那一束 28 条：近轴 0–10° 加密（磁铁最近时，轴线那条正穿霍尔片中心，3° 的四条落在霍尔片四角，6° 的四条落在裸片上，其余从芯片四周穿过）；
// 绕回 S 极的圈 15 条，亮度减半，免得抢了主体。整束比默认方位角再转 75°，落点才落在霍尔片和裸片上
const RINGS = [[0, 1], [3, 4, 1, 75], [6, 4, 1, 75], [10, 5, 1, 75], [15, 5, 1, 75], [21, 5, 1, 75], [28, 5, 1, 75], [38, 5, 0.5], [50, 5, 0.5], [62, 5, 0.5]];
export const MAGNET = { len: 3.6, w: 1.8, maxR: 19, fade: [7, 19], width: 6, tap: 0.55, tw: [2.5, 14], near: 0.45, nw: [2.2, 5.5], rings: RINGS };

export function buildHookScene() {
  const L = newLook({ ei: 1, key: 2.6, angle: 0.26, floor: { unit: 3 } });
  const chip = buildChip(); L.scene.add(chip.group);
  const mag = buildMagnet(MAGNET); mag.medium(BOX.min, BOX.max, 1, 0.09, 0.75); mag.floor(0, 1.3); L.scene.add(mag.group);
  const G = glowPoints(NP, { size: 0.5, col: 0x9feaff }); G.pts.renderOrder = 12; L.scene.add(G.pts);   // 穿入点光斑：画在封装之后
  return { L, chip, mag, G };
}
// 磁铁摆到位（d：N 极面离霍尔片的距离；dir：磁铁所在的方向，N 极朝向芯片），并把磁感线穿过芯片表面的位置画成光斑
export function placeMagnet(sc, d, dir = DIR) {
  const { mag, G } = sc;
  mag.group.position.copy(HALL).addScaledVector(dir, d + mag.len / 2);
  mag.group.quaternion.setFromUnitVectors(UP, dir.clone().negate());
  mag.group.updateMatrixWorld(true);
  let n = 0;
  mag.pierce(BOX.min, BOX.max, (x, y, z, f, ax) => { if (n < NP) G.set(n++, x + (ax === 1 ? f * 0.02 : 0), y + (ax === 0 ? f * 0.02 : 0), z + (ax === 2 ? f * 0.02 : 0), ax === 0 && f > 0 ? 0.6 : 0.45); });
  for (let i = n; i < NP; i++) G.set(i, 0, -99, 0, 0); G.flush();
}
