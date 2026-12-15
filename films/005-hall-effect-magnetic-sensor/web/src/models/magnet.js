// 条形磁铁：镀镍银灰；N 端红色、S 端青色发光标记（色带上印着 N / S）。
// 磁感线（青色细线，带从 N 极流向 S 极的亮点）挂在同一个组里，磁铁翻面时一起转。
import { THREE, V, chamferBox, ALL, canvasTex, SANS } from '../core.js';
import { nickel, fieldLineMat, ribbonGeo, traceField, DEG } from '../look.js';

export const MAG = { len: 1.4, w: 0.7 };
// 磁感线的出发点：[与磁铁轴（N 极方向）的夹角, 方位角]。两个磁荷在磁铁内部，出发点围着 N 磁荷：
// 小角度的穿出 N 端面、几乎直着往前（穿过薄片、扫过芯片）；大角度的从侧面穿出、绕回 S 端，闭合成环。
// rings：[夹角（度）, 条数, 亮度系数（可省，默认 1）]。角度从轴线到 63° 均匀铺开：近轴处密，往外逐渐弯回 S 极，N 极出来的是一束连续的线，不是一把硬刺。
// 绕回 S 极的那几档把亮度系数调小，N 极出来的那一束才显眼。
// az0：整体转一个方位角（让绕回 S 端的那几圈不要正好有一条竖在镜头正前方）
const RINGS = {
  full: [[0, 1], [7, 3], [13, 5], [19, 6], [26, 6], [34, 7], [43, 8], [53, 8], [63, 8]],
  lite: [[0, 1], [9, 3], [17, 4], [26, 4], [38, 4, 0.6], [50, 5, 0.6], [63, 6, 0.6]],
};
// 每档第 4 个数（可省，默认 0）：这一档整体再转一个方位角（度）
const seeds = (az0, rings) => { const s = []; for (const [th, n, , off = 0] of rings) for (let i = 0; i < n; i++) s.push([th * DEG, n === 1 ? 0 : (i + 0.5) / n * 2 * Math.PI + az0 + off * DEG]); return s; };

// o：len / w 磁铁尺寸；maxR 线最远画到离磁铁中心多远；fade [开始淡出, 完全淡出]（离磁铁中心的距离）；
//    rings 分档（'full' / 'lite' 或 [[夹角, 条数, 亮度系数?, 方位角偏移?], …]）；tap / tw 线宽从 1 收窄到 tap（离磁铁中心 tw[0] → tw[1]）；
//    near / nw 贴着磁极的一段线宽再乘 near（离磁铁中心 nw[0] → nw[1] 恢复）；vary 每条线淡出长度的差别
export function buildMagnet(o = {}) {
  const { len = MAG.len, w = MAG.w, maxR = len * 2.3, fade = [len * 1.35, len * 2.15], width = 6, az0 = 0.3, rings = 'full', tap = 1, tw = null, vary = 0.16, near = 1, nw = null } = o;
  const group = new THREE.Group();
  const body = new THREE.Mesh(chamferBox(-w / 2, w / 2, -len / 2, len / 2, -w / 2, w / 2, w * 0.07, ALL), nickel()); body.castShadow = true; group.add(body);
  // 发光标记：两端各一圈色带（N 红、S 青），四个侧面都印着字母
  const band = (ch, bg, y) => {
    const tex = canvasTex(256, 128, (g, cw, chh) => { g.fillStyle = bg; g.fillRect(0, 0, cw, chh); g.fillStyle = '#fff'; g.font = '800 92px ' + SANS; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, cw / 2, chh / 2 + 4); });
    const m = new THREE.Mesh(new THREE.BoxGeometry(w * 1.012, w * 0.5, w * 1.012), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); m.position.y = y; group.add(m);
  };
  band('N', '#ff4a3a', len * 0.3); band('S', '#35cfff', -len * 0.3);
  // 磁感线：每个出发点一条；离磁铁中心越远越淡、越细
  const def = typeof rings === 'string' ? RINGS[rings] : rings, dim = [];
  for (const [th, n, d = 1] of def) for (let i = 0; i < n; i++) dim.push(d);
  const lines = traceField({ len, w, seeds: seeds(az0, def), maxR, h: len * 0.02 }), mats = [];
  lines.forEach((pts, i) => {
    let L = 0; for (let k = 1; k < pts.length; k++) L += pts[k].distanceTo(pts[k - 1]);
    const r = (i * 0.618 + 0.13) % 1, k = 1 - vary + 2 * vary * r;   // 每条线的淡出长度略有差别：不在同一个半径齐刷刷地断掉
    const m = fieldLineMat({ width, pulses: Math.min(5, Math.max(2, Math.round(L / 5))), speed: 0.3, tap, tw: tw || [len * 0.6, fade[1] * k], near, nw: nw || [len * 0.6, len * 1.5] });
    m.uniforms.uR0.value = fade[0] * k; m.uniforms.uR1.value = fade[1] * k;
    const mesh = new THREE.Mesh(ribbonGeo(pts, r), m); mesh.frustumCulled = false; mesh.renderOrder = 3; group.add(mesh); mats.push(m);
  });
  return {
    group, body, len, w, mats, lines,
    set(alpha, flow = 1) { mats.forEach((m, i) => { m.uniforms.uA.value = alpha * dim[i]; m.uniforms.uFlow.value = flow; }); },
    // 磁感线穿过盒子（世界坐标的 min / max）时，在盒子表面处亮一个点；bs 是亮点的大小（世界单位）；inside：盒子顶面以下、底面范围以内那一段的亮度系数
    medium(min, max, k = 1, bs = 0.03, inside = 1) { for (const m of mats) { m.uniforms.uBc.value.copy(min).add(max).multiplyScalar(0.5); m.uniforms.uBh.value.copy(max).sub(min).multiplyScalar(0.5); m.uniforms.uMed.value = k; m.uniforms.uBs.value = bs; m.uniforms.uIn.value = inside; } },
    // 磁感线靠近台面（高度从 y0 到 y1）时淡出：线扎进台面的地方不会齐刷刷地断掉
    floor(y0, y1) { for (const m of mats) { m.uniforms.uFl.value = 1; m.uniforms.uFy.value.set(y0, y1); } },
    // 磁感线和盒子表面的交点（世界坐标）：cb(x, y, z, face, axis)，axis = 0 上/下表面（face = 1 上、-1 下）、1 左右（±x）、2 前后（±z）。调用前先 group.updateMatrixWorld()
    // 先把线段换到世界坐标再求交：磁铁常常是斜着放的，本地坐标里的 y 不是世界里的高度，直接拿本地 y 去比盒子的顶面会找错位置
    pierce(min, max, cb) {
      const e = group.matrixWorld.elements, P = p => [e[0] * p.x + e[4] * p.y + e[8] * p.z + e[12], e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13], e[2] * p.x + e[6] * p.y + e[10] * p.z + e[14]];
      const lo = [min.x, min.y, min.z], hi = [max.x, max.y, max.z];
      for (const pts of lines) for (let i = 1; i < pts.length; i++) {
        const a = P(pts[i - 1]), b = P(pts[i]);
        for (let k = 0; k < 3; k++) for (const face of [1, -1]) {
          const v = face > 0 ? hi[k] : lo[k];
          if ((a[k] - v) * (b[k] - v) >= 0) continue;
          const u = (v - a[k]) / (b[k] - a[k]), p = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u], o1 = (k + 1) % 3, o2 = (k + 2) % 3;
          if (p[o1] < lo[o1] || p[o1] > hi[o1] || p[o2] < lo[o2] || p[o2] > hi[o2]) continue;
          cb(p[0], p[1], p[2], face, k);
        }
      }
    },
  };
}
