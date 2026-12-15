// 平板：pts 是 [x, z] 轮廓，holes 是 [x, z, 半边长 x, 半边长 z] 的方孔；四边和孔口都倒角，底面在 y = 0
import { THREE } from '../core.js';

export function plate(pts, T, holes = [], BT = 1.4) {
  const sh = new THREE.Shape(); pts.forEach(([x, z], i) => i ? sh.lineTo(x, -z) : sh.moveTo(x, -z)); sh.closePath();
  for (const [x, z, hx, hz = hx] of holes) { const h = new THREE.Path(); h.moveTo(x - hx, -z - hz); h.lineTo(x - hx, -z + hz); h.lineTo(x + hx, -z + hz); h.lineTo(x + hx, -z - hz); h.closePath(); sh.holes.push(h); }
  const g = new THREE.ExtrudeGeometry(sh, { depth: T - 2 * BT, bevelEnabled: true, bevelThickness: BT, bevelSize: BT, bevelOffset: -BT, bevelSegments: 1 });
  g.rotateX(-Math.PI / 2); g.translate(0, BT, 0); return g;
}
