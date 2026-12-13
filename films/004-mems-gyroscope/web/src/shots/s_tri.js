// 镜头 S5（39–43 秒）：三轴。裸片 + 三组音叉 + 三个互相垂直的万向环
// 40.0 秒 x 环转、x 组音叉跟着倾斜；41.0 秒 y 环转、y 组音叉走椭圆；42.0 秒 z 环转、z 组音叉跟着倾斜
import { THREE, V, W, H, setCam, proj, draw3D, vignette, sm, eio, lerp, txt, tw, MONO, GOLD } from '../core.js';
import { newLook, aim, backdrop, filmGrain } from '../look.js';
import { title } from '../ui.js';
import { buildTri, TRI } from '../models/tri.js';

const S = {}, DEG = Math.PI / 180;
const LOOK = V(0, 40, 0);                   // 看的点：环心略上方
const STEP = 0.9;                            // 一步转完用的时间
// 三个轴：起点秒、转角、读数
const AXES = [
  { k: 'x', t0: 40.0, ang: 30 * DEG, head: 'ω_{x}', name: '俯仰', base: 42, amp: 7, ph: 0.7 },
  { k: 'y', t0: 41.0, ang: 25 * DEG, head: 'ω_{y}', name: '偏航', base: 55, amp: 6, ph: 2.1 },
  { k: 'z', t0: 42.0, ang: 35 * DEG, head: 'ω_{z}', name: '横滚', base: 31, amp: 8, ph: 4.0 },
];
// 音叉组在场景里的位置（世界坐标）
const FPOS = { x: V(TRI.PX, TRI.Y1 + 60, 0), y: V(0, TRI.PY, 0), z: V(0, TRI.Y1 + 60, TRI.PZ) };

export function build() {
  S.T = buildTri();
  S.L = newLook({ floor: { unit: 1200, y: -900, f0: 0.1, k: 1.25, blur: 3.2, cap: 0.55 } });
  S.L.scene.add(S.T.group);
  S.cam = new THREE.PerspectiveCamera(30, W / H, 50, 60000);
}

// 机位：固定方位、极慢推近（39–43 秒缩 10%）
function camAt(t) {
  const u = eio((t - 39) / 4);
  const az = lerp(36 * DEG, 31 * DEG, u), el = 38 * DEG, dist = lerp(4500, 4050, u);
  return { dir: V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)), dist };
}

// 标记珠在世界里的位置（环转起来珠子跟着跑）
function beadPos(k, a) {
  const R = TRI.R;
  if (k === 'x') return V(0, R * Math.cos(a), R * Math.sin(a));
  if (k === 'y') return V(R * Math.cos(a), 0, -R * Math.sin(a));
  return V(-R * Math.cos(a), -R * Math.sin(a), 0);
}

export function draw(t) {
  const { dir, dist } = camAt(t);
  setCam(S.cam, LOOK.clone().addScaledVector(dir, dist), LOOK, 30);
  aim(S.L, dist, LOOK);

  // 三个环的角度：缓入缓出的一步
  const ang = AXES.map(a => a.ang * eio((t - a.t0) / STEP));
  // 当前这一步对应的音叉组亮金色
  const gl = [
    sm(40.0, 40.35, t) * (1 - sm(41.0, 41.35, t)),
    sm(41.0, 41.35, t) * (1 - sm(42.0, 42.35, t)),
    sm(42.0, 42.35, t),
  ];
  // y 组走椭圆：驱动位移（x）+ 侧向位移（z）
  const eamp = eio((t - 41.0) / STEP), ph = 2 * Math.PI * (t - 41.0);
  const ex = TRI.EX * eamp * Math.cos(ph), ez = TRI.EZ * eamp * Math.sin(ph);
  const vib = 2.5 * DEG * Math.sin(2 * Math.PI * (t - 13));      // 音叉自身的小幅振动
  const ellFade = 1 - 0.6 * sm(42.0, 42.5, t);          // z 环转起来以后，y 组的椭圆轨迹淡下去
  S.T.set({ ax: ang[0], ay: ang[1], az: ang[2], vib, ex, ez, gx: gl[0], gy: gl[1], gz: gl[2], ell: eamp, ellFade });

  backdrop();
  S.L.floor.update(S.cam);
  draw3D(S.L.scene, S.cam, 0.5);
  vignette(); filmGrain(t, 0.035);

  // 左上角标题
  title('三轴陀螺仪：一个芯片，三个方向', '每个方向一组音叉，结构示意', sm(39.3, 39.75, t), { scrim: 0.35 });

  // 三个环旁边的「x 环」标注 + 音叉组上方的小字母
  AXES.forEach((a, k) => {
    const on = gl[k] > 0.35, col = on ? GOLD : '#93a0b2';
    const p = proj(beadPos(a.k, ang[k]), S.cam);
    const dx = p.x - W / 2, dy = p.y - H / 2, len = Math.hypot(dx, dy) || 1;
    txt(a.k.toUpperCase() + ' 环', p.x + dx / len * 36, p.y + dy / len * 36 + 7, { size: 21, weight: 700, align: 'center', color: col, alpha: 0.95 });
    const q = proj(FPOS[a.k], S.cam);
    txt(a.k.toUpperCase(), q.x, q.y - 40, { size: 26, weight: 700, align: 'center', color: col, alpha: 0.95 });
  });

  // 底部读数：一行三个，从左到右排；没有底板的细字，数值是随时间变的示意值
  const X0 = 96, GAP = 235, Y1 = 928, Y2 = 966;
  AXES.forEach((a, k) => {
    const al = sm(a.t0, a.t0 + 0.4, t);
    if (al <= 0.003) return;
    const x = X0 + k * GAP;
    txt(a.head, x, Y1, { size: 30, weight: 700, align: 'left', color: GOLD, alpha: al });
    txt(a.name, x + tw(a.head, 30, 700) + 12, Y1, { size: 24, align: 'left', color: '#a9b1bf', alpha: al });
    const v = a.base + a.amp * Math.sin(t * 1.7 + a.ph);
    txt(v.toFixed(1) + ' °/s', x, Y2, { size: 26, weight: 500, font: MONO, align: 'left', color: '#e8edf5', alpha: al });
  });
  const sa = sm(40.0, 40.4, t);
  if (sa > 0.003) txt('示意', X0 + 2 * GAP + 162, Y2, { size: 20, align: 'left', color: '#7d8797', alpha: sa });
}
