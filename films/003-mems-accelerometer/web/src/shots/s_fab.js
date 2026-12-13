// 镜头 S5（31–39 秒）：制造。剖面里依次做三步：光刻（33 秒）、刻蚀（34 秒）、释放（35 秒）
import { THREE, V, W, H, ctx, setCam, proj, draw3D, background, vignette, txt, line, dot, callout, chip, GOLD, CYAN, SANS, clamp, lerp, sm, eio, eo, win } from '../core.js';
import { buildFab, F } from '../models/fab.js';

const S = {};
export const STEPS = [['光刻', '紫外线透过掩膜，把图案“印”到光刻胶上', 33.0], ['刻蚀', '把没被保护的硅去掉，一直刻到氧化层', 34.0], ['释放', '溶掉氧化层，结构就悬空了', 35.0]];
const T_END = 36.0, END = 38.85;   // 36 秒：三步都做完
// 机位：[时间, 仰角°, 偏航°, 距离, 看向的点]。31–32.5 秒从俯视降到看剖面，之后缓慢环绕
const CAM = [[31.0, 58, -16, 1560, [30, 30, -110]], [32.5, 24, -6, 1215, [45, 25, -70]], [39.0, 25, -2, 1195, [45, 25, -70]]];
function camAt(t) {
  let i = 0; while (i < CAM.length - 2 && t >= CAM[i + 1][0]) i++;
  const a = CAM[i], b = CAM[i + 1], u = i === 0 ? eio((t - a[0]) / (b[0] - a[0])) : sm(a[0], b[0], t);
  const el = lerp(a[1], b[1], u) * Math.PI / 180, yaw = lerp(a[2], b[2], u) * Math.PI / 180, D = lerp(a[3], b[3], u);
  const look = V(lerp(a[4][0], b[4][0], u), lerp(a[4][1], b[4][1], u) + 16 * win(t, 32.95, 34.05, 0.3, 0.3), lerp(a[4][2], b[4][2], u));   // 掩膜出现时整体往下让一点
  return { pos: look.clone().add(V(Math.sin(yaw) * Math.cos(el) * D, Math.sin(el) * D, Math.cos(yaw) * Math.cos(el) * D)), look };
}

export function build() { S.P = buildFab(); S.cam = new THREE.PerspectiveCamera(30, W / H, 30, 9000); }

export function draw(t) {
  const c = camAt(t); setCam(S.cam, c.pos, c.look, 30);
  const o = {
    t, cut: eio((t - 32.5) / 0.45), mask: eio((t - 33.0) / 0.35), lift: eio((t - 33.65) / 0.3),
    uv: win(t, 33.3, 33.75, 0.08, 0.1), expose: sm(33.35, 33.7, t), develop: eio((t - 33.75) / 0.25),
    etch: eio((t - 34.0) / 0.75), strip: eio((t - 34.8) / 0.2), release: eio((t - 35.0) / 0.8),
    dx: t >= 36 ? 3 * Math.exp(-(t - 36) * 2.0) * Math.sin(2 * Math.PI * 1.5 * (t - 36)) : 0,
  };
  S.P.set(o);
  background('#1b1f27', '#06070a'); draw3D(S.P.S, S.cam, 0.22); vignette();
  const P3 = (x, y, z) => proj(V(x, y, z), S.cam);

  // 标题
  const ta = win(t, 31.25, END, 0.3, 0.3);
  txt('制造：像芯片一样“刻”出来', 96, 120, { size: 34, align: 'left', weight: 700, color: GOLD, alpha: ta });
  txt('剖面示意，纵向比例已夸大', 96, 162, { size: 22, align: 'left', color: '#aab', alpha: ta });

  // 32.5 秒：切开。一道亮线沿剖面扫过
  const ca = win(t, 32.2, 32.95, 0.2, 0.35);
  if (ca > 0) { const a = P3(F.X0, F.TOP + F.RES, 0), b = P3(F.X1, F.TOP + F.RES, 0); line(a.x, a.y, b.x, b.y, CYAN, 9, ca * 0.25); line(a.x, a.y, b.x, b.y, '#e8fbff', 2.5, ca); }

  // 剖面上各层的名字（32.6–33.9 秒）
  const la = win(t, 32.6, 33.95, 0.25, 0.25);
  if (la > 0) {
    [['光刻胶', F.TOP + F.RES / 2, '#ff9a52'], ['硅结构层', F.OX + F.SI / 2, '#c3cde0'], ['牺牲层', F.OX / 2, CYAN], ['硅衬底', -F.SUB / 2, '#96a1b3']].forEach(([s, y, col], k) => {
      const a = la * sm(32.6 + k * 0.1, 32.85 + k * 0.1, t), p = P3(F.X1, y, 0);
      line(p.x + 5, p.y, p.x + 26, p.y, col, 1.5, a * 0.8); dot(p.x, p.y, 4, col, a);
      txt(s, p.x + 34, p.y + 9, { size: 26, align: 'left', weight: 700, color: col, alpha: a });
    });
  }

  // 右上角：三步的进度
  STEPS.forEach(([name, , tk], k) => {
    const a = win(t, tk, END, 0.18, 0.3); if (a <= 0) return;
    const act = t >= tk && t < (STEPS[k + 1]?.[2] ?? T_END), x = 1236 + k * 204, y = 104 + Math.round((1 - eo((t - tk) / 0.3)) * 12);
    chip(`${'①②③'[k]} ${name}`, x, y, a, act ? CYAN : GOLD, 30);
    if (k > 0) txt('→', x - 32, y + 2, { size: 30, weight: 700, color: '#dfe6f2', alpha: a, shadow: 0 });
  });
  let cur = STEPS.findIndex(([, , tk]) => t >= tk); if (cur >= 0 && t >= T_END) cur = -1;
  if (cur >= 0) txt(STEPS[cur][1], 1840, 162, { size: 26, align: 'right', color: '#e8ecf2', alpha: win(t, STEPS[cur][2], STEPS[cur + 1]?.[2] ?? T_END, 0.15, 0.15) });
  else txt('结果：硅结构悬空，可以自由移动', 1840, 162, { size: 28, align: 'right', weight: 700, color: GOLD, alpha: win(t, T_END, END, 0.25, 0.3) });

  // 掩膜、紫外线（33.0–33.9 秒）
  const ma = win(t, 33.05, 33.8, 0.2, 0.2);
  if (ma > 0) { const p = P3(-300, S.P.maskY + 14, -150); txt('掩膜', p.x, p.y, { size: 30, weight: 700, alpha: ma }); }
  if (o.uv > 0.003) {
    const y0 = S.P.maskY, y1 = F.TOP + F.RES;
    for (const [z, xs] of [[-24, [160, 200, 240, 280]], [-56, [160, 200, 240, 280]], [-150, [200, 300, 400]], [-235, [200, 300, 400]]])
      for (const x of xs) for (const sx of [-1, 1]) { const a = P3(sx * x, y0, z), b = P3(sx * x, y1, z); line(a.x, a.y, b.x, b.y, '#a070ff', 7, o.uv * 0.16); line(a.x, a.y, b.x, b.y, '#dcc8ff', 2, o.uv * 0.6); }
    const p = P3(-300, (y0 + y1) / 2, 0); txt('紫外线', p.x, p.y + 10, { size: 30, weight: 700, color: '#c9a8ff', alpha: o.uv });
  }
  // 刻蚀（34.0–34.8 秒）、释放（35.0–35.8 秒）
  const ea = win(t, 34.05, 34.8, 0.15, 0.2);
  if (ea > 0) { const p = P3(-300, F.TOP + 30, 0); txt('等离子体', p.x, p.y, { size: 30, weight: 700, color: '#9fe6ff', alpha: ea }); }
  const ra = win(t, 35.0, 35.85, 0.12, 0.25);
  if (ra > 0) { const fx = S.P.clip.constant, p = P3(clamp(fx, F.X0 + 60, F.X1 - 60), F.OX / 2, 0); callout(p, p.x - 70, p.y + 104, '溶掉牺牲层', null, ra, CYAN, 30); }

  // 结果（36.5 / 37.0 / 37.5 秒）：质量块、间隙、锚点
  { const a = win(t, 36.5, END, 0.25, 0.3), p = P3(40, F.TOP, -40); callout(p, p.x - 60, 262, '悬空的质量块', null, a, GOLD, 32); }
  { const a = win(t, 37.0, END, 0.25, 0.3), p = P3(214, F.OX / 2, 0); callout(p, p.x - 90, p.y + 150, '间隙', '质量块可以自由移动', a, '#fff', 30); }
  { const a = win(t, 37.5, END, 0.25, 0.3), p = P3(331, 14, 0); callout(p, p.x + 40, p.y + 150, '锚点', '固定在衬底上', a, CYAN, 30); }
}
