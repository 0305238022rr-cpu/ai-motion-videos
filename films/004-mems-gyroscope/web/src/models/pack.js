// 封装三层（示意）：基板（焊盘、走线、读出芯片）+ 结构层（带腔体，音叉悬在腔体里）+ 盖板
// 单位 µm；芯片 3 × 3 mm，平躺在 x–z 平面，y 向上。合上时三层贴在一起；setExplode(u) 让结构层升 RISE、盖板升 2·RISE
import { THREE, cbox, ALL, brush, grain, metalMat } from '../core.js';
import { silicon, steel, gold } from '../look.js';
import { plate } from './plate.js';
import { buildFork } from './fork.js';

export const PACK = { W: 3000, SUB: 300, STR: 200, LID: 220, DIE: 2900, CAVX: 1000, CAVZ: 1300, CAVD: 150, RISE: 2600 };
export const Y_STR = PACK.SUB, Y_LID = PACK.SUB + PACK.STR, FLOOR = PACK.STR - PACK.CAVD;   // 结构层、盖板底面的高度；腔底在结构层里的高度

export function buildPack() {
  const group = new THREE.Group();
  const add = (parent, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  const { W, SUB, STR, LID, DIE, CAVX, CAVZ, CAVD, RISE } = PACK, hw = W / 2, hd = DIE / 2, cx = CAVX / 2, cz = CAVZ / 2;
  const sq = (h) => [[-h, -h], [h, -h], [h, h], [-h, h]];

  // ---------- 基板：深色板子，四周金焊盘，中心是读出电路芯片，走线以 45° 扇出 ----------
  const sub = new THREE.Group(); group.add(sub);
  const mSub = metalMat(0x141b2a, { rough: 0.55, metal: 0.35, tex: grain(1 / 600) }), mGold = gold(), mAsic = metalMat(0x0b1326, { rough: 0.3, metal: 0.8, tex: grain(1 / 150) });
  add(sub, cbox(W, SUB, W, 14, ALL, true), mSub, 0, SUB / 2, 0);
  add(sub, cbox(900, 26, 900, 3), mAsic, 0, SUB + 13, 0);
  add(sub, plate(sq(450), 3, [[0, 0, 425]], 1), mGold, 0, SUB + 26, 0);
  const padG = cbox(120, 6, 120, 2), NS = 11, PITCH = 230, EZ = hw - 90, IZ = hw - 400, AX = 450;
  const rot = (x, z, k) => { const c = [1, 0, -1, 0][k], s = [0, 1, 0, -1][k]; return [c * x + s * z, -s * x + c * z]; };
  for (let k = 0; k < 4; k++) for (let i = 0; i < NS; i++) {
    const u = (i - (NS - 1) / 2) * PITCH, s = Math.sign(u), d = Math.abs(u) > IZ ? Math.abs(u) - AX : IZ - AX;   // 斜线段一直走到芯片边缘
    const seg = (a, b) => { const [x0, z0] = rot(a[0], a[1], k), [x1, z1] = rot(b[0], b[1], k); const m = add(sub, cbox(18, 4, Math.hypot(x1 - x0, z1 - z0) + 9, 1.5), mGold, (x0 + x1) / 2, SUB + 2, (z0 + z1) / 2); m.rotation.y = Math.atan2(x1 - x0, z1 - z0); };
    const [px, pz] = rot(u, EZ, k); add(sub, padG, mGold, px, SUB + 3, pz);
    seg([u, EZ - 55], [u, IZ]); seg([u, IZ], [u - s * d, IZ - d]);
  }

  // ---------- 结构层：深色硅片，中间一个腔体，音叉悬在腔体里 ----------
  // 表面做成哑光：俯冲到特写时它铺满画面，标注和字幕要压得住
  const str = new THREE.Group(); str.position.y = Y_STR; group.add(str);
  const mDie = silicon({ color: 0x17356e, rough: 0.62, tex: grain(1 / 600), envMapIntensity: 0.7 }), mFloor = metalMat(0x0c1a3a, { rough: 0.6, metal: 0.9, tex: grain(1 / 300) });
  add(str, plate(sq(hd), 30, [[0, 0, 470]], 3), mDie, 0, 0, 0);                         // 底面开一个凹槽放读出芯片
  add(str, cbox(DIE, FLOOR - 30, DIE, 0, {}), mDie, 0, 30 + (FLOOR - 30) / 2, 0);      // 腔底下面的硅
  add(str, plate(sq(hd), CAVD, [[0, 0, cx, cz]], 3), mDie, 0, FLOOR, 0);               // 腔壁
  add(str, cbox(CAVX - 4, 1.2, CAVZ - 4, 0.6), mFloor, 0, FLOOR + 0.3, 0);             // 腔底
  add(str, plate([[-cx - 22, -cz - 22], [cx + 22, -cz - 22], [cx + 22, cz + 22], [-cx - 22, cz + 22]], 8, [[0, 0, cx + 6, cz + 6]], 1.5), mGold, 0, STR, 0);   // 腔口的金密封圈（细一圈，特写时不挡标注）
  const fork = buildFork(); fork.group.position.y = FLOOR; str.add(fork.group);

  // ---------- 盖板：拉丝钢。粗糙度取小一些，让柔光箱在顶面上映出一块有边界的亮区，而不是整面发白 ----------
  const lid = new THREE.Group(); lid.position.y = Y_LID; group.add(lid);
  add(lid, cbox(W, LID, W, 14, ALL, true), steel({ color: 0x6c7688, rough: 0.26, tex: brush(1 / W, 1 / W), envMapIntensity: 0.35 }), 0, LID / 2, 0);
  add(lid, new THREE.CylinderGeometry(110, 110, 2, 48), metalMat(0x4a5262, { rough: 0.5, tex: brush(1 / W, 1 / W) }), 1230, LID + 1, 1230);   // 一角的小圆点：芯片的 1 脚标记

  function setExplode(u) { str.position.y = Y_STR + RISE * u; lid.position.y = Y_LID + 2 * RISE * u; }
  return { group, sub, str, lid, fork, setExplode };
}
