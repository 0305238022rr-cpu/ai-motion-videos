// 镜头 S8 收尾（54.5–60 秒）：回到钩子的场景。磁铁悬在芯片上方像钟摆一样缓慢摆动，长而柔的磁感线穿过透视的芯片、扫过里面的霍尔片；
// 镜头缓慢后拉；总结句；59.55 秒起渐黑
import { THREE, V, W, H, SANS, draw3D, vignette, dofPass, black, sm, eio, lerp, txt, tw } from '../core.js';
import { aim, place, filmGrain, backdrop, fieldT, GOLD, DEG } from '../look.js';
import { buildHookScene, placeMagnet, DIR } from '../models/hookscene.js';
import { hookOutD } from '../sim.js';

const S = {}, SUM_A = '一片硅，', SUM_B = '读出了看不见的磁场';   // 总结句：白字 + 金字

export function build() {
  S.sc = buildHookScene(); S.L = S.sc.L;
  S.cam = new THREE.PerspectiveCamera(30, W / H, 0.5, 400);
}

export function draw(t) {
  fieldT(t);
  // 磁铁：悬在芯片上方，像钟摆一样慢慢左右摆（周期 4.5 秒），离芯片的距离轻轻起伏；N 极始终朝向芯片
  const ph = 9 * DEG * Math.sin(2 * Math.PI * (t - 55) / 4.5), d = 2.8 + 0.5 * Math.sin(2 * Math.PI * (t - 55) / 3.0 + 0.8);
  const dir = V(DIR.x * Math.cos(ph) - DIR.y * Math.sin(ph), DIR.x * Math.sin(ph) + DIR.y * Math.cos(ph), DIR.z);
  placeMagnet(S.sc, d, dir);
  S.sc.mag.set(1, 1);
  S.sc.chip.set({ xray: 0.85, sig: -1, glow: 1.6 + 1.8 * hookOutD(d) / 2.4, flow: t });
  const u = eio((t - 54.5) / 5.5);
  place(S.cam, { az: 22 * DEG, el: 28 * DEG, dist: lerp(16.5, 22.5, u), look: V(0, 1.5, 0), sx: lerp(-150, -30, u), sy: lerp(110, 95, u) });
  aim(S.L, 26, V(1.3, 0.6, -0.9));
  backdrop({ cx: 940, cy: 560 });
  draw3D(S.L.scene, S.cam, 0.7);
  dofPass(940, 520, 520, 1300, 2.2);
  vignette(); filmGrain(t, 0.035);

  // 总结句：白字「一片硅，」+ 金字「读出了看不见的磁场」，55.0 秒入
  const ta = sm(55.0, 55.5, t);
  if (ta > 0.003) {
    const size = 76, wa = tw(SUM_A, size, 800), wb = tw(SUM_B, size, 800), x0 = Math.round((W - wa - wb) / 2);
    txt(SUM_A, x0, 1006, { size, weight: 800, align: 'left', color: '#fff', alpha: ta, shadow: 0.9 });
    txt(SUM_B, x0 + wa, 1006, { size, weight: 800, align: 'left', color: GOLD, alpha: ta, shadow: 0.9 });
  }
  black(sm(59.55, 60.0, t));
}
