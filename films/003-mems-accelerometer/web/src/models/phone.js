// 手机（单位 cm）：中框、前后盖、屏幕（动态贴图）、内部主板 / 电池 / 芯片
import { THREE, V, canvasTex, RoundedBoxGeometry, haloSprite, richDraw, SANS, MONO, GOLD, CYAN, clamp, lerp } from '../core.js';
import { buildPcb } from './pcb.js';

export const PH = { W: 7.15, H: 14.7, D: 0.8, R: 1.05 };
const rr = (w, h, r) => { const s = new THREE.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2); s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return s; };
// 圆角平面，UV 归一化到 0–1
function flat(w, h, r) { const g = new THREE.ShapeGeometry(rr(w, h, r), 12), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + w / 2) / w, (p.getY(i) + h / 2) / h); return g; }
const sg = (v, d = 2) => (v < -0.005 ? '−' : v > 0.005 ? '+' : ' ') + Math.abs(v).toFixed(d);

export function buildPhone() {
  const g = new THREE.Group(), P = { group: g };
  const metal = (c, r = 0.3, m = 1) => new THREE.MeshPhysicalMaterial({ color: c, metalness: m, roughness: r });
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  // 中框 + 侧键
  const outer = rr(PH.W - 0.16, PH.H - 0.16, PH.R - 0.08); outer.holes.push(rr(PH.W - 0.6, PH.H - 0.6, PH.R - 0.3));
  const frame = add(new THREE.ExtrudeGeometry(outer, { depth: PH.D - 0.16, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 4, curveSegments: 16 }), metal(0x5a5e68, 0.28), 0, 0, -PH.D / 2 + 0.08);
  frame.castShadow = true;
  for (const [x, y, h] of [[PH.W / 2, 2.4, 1.1], [-PH.W / 2, 3.0, 0.7], [-PH.W / 2, 4.2, 0.7]]) add(new THREE.BoxGeometry(0.1, h, 0.26), metal(0x5a5e68, 0.28), x, y, 0);
  // 前盖、屏幕、后盖
  P.front = add(flat(PH.W - 0.56, PH.H - 0.56, PH.R - 0.28), new THREE.MeshPhysicalMaterial({ color: 0x050608, roughness: 0.08, clearcoat: 1, transparent: true, opacity: 1, shadowSide: THREE.DoubleSide }), 0, 0, 0.36); P.front.castShadow = true;
  const sc = document.createElement('canvas'); sc.width = 720; sc.height = 1564; P.sctx = sc.getContext('2d'); P.screenTex = new THREE.CanvasTexture(sc); P.screenTex.colorSpace = THREE.SRGBColorSpace; P.screenTex.anisotropy = 8;
  P.screen = add(flat(PH.W - 0.72, PH.H - 0.72, PH.R - 0.36), new THREE.MeshBasicMaterial({ map: P.screenTex, toneMapped: false, transparent: true, opacity: 1 }), 0, 0, 0.365);
  P.back = add(flat(PH.W - 0.56, PH.H - 0.56, PH.R - 0.28), new THREE.MeshPhysicalMaterial({ color: 0x20242c, metalness: 0.4, roughness: 0.22, clearcoat: 1, transparent: true, opacity: 1, depthWrite: false, shadowSide: THREE.DoubleSide }), 0, 0, -0.36); P.back.rotation.y = Math.PI; P.back.castShadow = true;
  // 内部：金属中板、电池、无线充电线圈、摄像头
  const mid = add(flat(PH.W - 0.56, PH.H - 0.56, PH.R - 0.28), metal(0x0d0f13, 0.5, 0.6), 0, 0, 0.3); mid.rotation.y = Math.PI;
  add(new RoundedBoxGeometry(5.5, 8.2, 0.46, 3, 0.12), new THREE.MeshPhysicalMaterial({ color: 0x191b20, roughness: 0.5, metalness: 0.35 }), 0, -2.4, 0);
  add(new THREE.TorusGeometry(1.7, 0.1, 8, 72), metal(0xb87333, 0.35), 0, -1.8, -0.29);
  add(new RoundedBoxGeometry(3.0, 3.0, 0.14, 4, 0.3), new THREE.MeshPhysicalMaterial({ color: 0x20242c, metalness: 0.4, roughness: 0.22, clearcoat: 1 }), -1.85, 5.5, -0.43);
  for (const [x, y] of [[-2.5, 6.15], [-2.5, 4.85], [-1.2, 5.5]]) {
    const l = add(new THREE.CylinderGeometry(0.5, 0.5, 0.1, 40), new THREE.MeshPhysicalMaterial({ color: 0x05060a, roughness: 0.05, clearcoat: 1 }), x, y, -0.52); l.rotation.x = Math.PI / 2;
    const ring = add(new THREE.TorusGeometry(0.52, 0.05, 8, 40), metal(0x8a8f99, 0.25), x, y, -0.53);
  }
  // 主板：走线、焊盘、过孔、丝印是程序画的贴图，元件是立体模型（models/pcb.js）。板面坐标从后盖看：x 向右、y 向上
  const CX = 1.5, CY = 4.2;
  const pcb = buildPcb({ chip: [-CX, CY - 4.6] }); pcb.group.position.set(0, 4.6, -0.15); pcb.group.rotation.y = Math.PI; g.add(pcb.group); P.pcbInfo = pcb.info;
  // 芯片：3 × 3 mm
  add(new RoundedBoxGeometry(0.3, 0.3, 0.09, 2, 0.012), new THREE.MeshPhysicalMaterial({ color: 0x2b2d33, roughness: 0.4, metalness: 0.4, clearcoat: 0.4 }), CX, CY, -0.195);
  const mk = canvasTex(256, 256, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = 'rgba(225,228,235,0.85)'; c.textAlign = 'center'; c.font = `700 44px ${MONO}`; c.fillText('MEMS', w / 2, 120); c.font = `700 26px ${MONO}`; c.fillText('A2S-3X', w / 2, 160); c.beginPath(); c.arc(40, 216, 12, 0, 7); c.fill(); });
  const mkM = add(new THREE.PlaneGeometry(0.28, 0.28), new THREE.MeshBasicMaterial({ map: mk, transparent: true, depthWrite: false }), CX, CY, -0.2405); mkM.rotation.y = Math.PI;
  P.chipPos = V(CX, CY, -0.24);
  P.glow = haloSprite(0x5fd0ff, 0); P.glow.scale.setScalar(1.1); P.glow.position.set(CX, CY, -0.27); P.glow.material.depthTest = false; P.glow.renderOrder = 10; g.add(P.glow);
  return P;
}

// ---------- 屏幕内容 ----------
function statusBar(c, w) {
  c.fillStyle = '#e6edf7'; c.font = `700 34px ${MONO}`; c.textAlign = 'left'; c.fillText('9:41', 54, 66);
  c.strokeStyle = '#e6edf7'; c.lineWidth = 3; c.beginPath(); c.roundRect(w - 130, 40, 66, 30, 8); c.stroke(); c.fillRect(w - 125, 45, 44, 20); c.fillRect(w - 62, 49, 5, 12);
  for (let i = 0; i < 4; i++) c.fillRect(w - 220 + i * 14, 62 - i * 7, 9, 8 + i * 7);
}
// 倾斜滚珠：s = { bx, by, ax, ay }
export function drawGame(c, w, h, s) {
  const bg = c.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#0f1f3d'); bg.addColorStop(1, '#05070d'); c.fillStyle = bg; c.fillRect(0, 0, w, h);
  statusBar(c, w);
  c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = `700 58px ${SANS}`; c.fillText('倾斜滚珠', w / 2, 210);
  c.fillStyle = '#9fb0c8'; c.font = `500 30px ${SANS}`; c.fillText('手机一歪，弹珠就滚', w / 2, 262);
  const cx = w / 2, cy = 700, R = 310;
  c.fillStyle = '#0a1426'; c.beginPath(); c.roundRect(cx - R, cy - R, 2 * R, 2 * R, 44); c.fill();
  c.strokeStyle = 'rgba(143,230,255,0.7)'; c.lineWidth = 5; c.stroke();
  c.fillStyle = 'rgba(143,230,255,0.16)'; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { c.beginPath(); c.arc(cx + i * 80, cy + j * 80, 4, 0, 7); c.fill(); }
  const mx = cx + s.bx * (R - 46), my = cy + s.by * (R - 46), gr = c.createRadialGradient(mx - 10, my - 12, 3, mx, my, 38);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.45, '#8fe6ff'); gr.addColorStop(1, '#1a6fd0');
  c.shadowColor = '#8fe6ff'; c.shadowBlur = 30; c.fillStyle = gr; c.beginPath(); c.arc(mx, my, 36, 0, 7); c.fill(); c.shadowBlur = 0;
  richDraw(c, `a_{x}  ${sg(s.ax)} g`, cx, 1170, { size: 44, weight: 700, font: MONO, color: GOLD }); richDraw(c, `a_{y}  ${sg(s.ay)} g`, cx, 1236, { size: 44, weight: 700, font: MONO, color: CYAN });
  c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.roundRect(cx - 110, h - 40, 220, 8, 4); c.fill();
}
// 桌面：s = { rot: 0–1（竖屏 → 横屏）, steps, pulse }
export function drawHome(c, w, h, s) {
  const bg = c.createLinearGradient(0, 0, w, h); bg.addColorStop(0, '#16233f'); bg.addColorStop(1, '#070a14'); c.fillStyle = bg; c.fillRect(0, 0, w, h);
  c.save(); c.translate(w / 2, h / 2); c.rotate(-Math.PI / 2 * s.rot);
  const cols = ['#3b82f6', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316'];
  const ring = (x, y, r, a) => {   // 步数环
    c.lineWidth = 30; c.strokeStyle = 'rgba(255,255,255,0.14)'; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke();
    c.strokeStyle = GOLD; c.lineCap = 'round'; c.beginPath(); c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(0.62 + 0.02 * s.steps + 0.02 * s.pulse)); c.stroke();
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = `700 ${Math.round(r * 0.5)}px ${MONO}`; c.fillText((2048 + s.steps).toLocaleString('en-US'), x, y + r * 0.16);
    c.fillStyle = '#b9c4d6'; c.font = `500 ${Math.round(r * 0.2)}px ${SANS}`; c.fillText('步数', x, y + r * 0.5);
  };
  const icons = (x0, y0, n, size, gap) => { for (let i = 0; i < n; i++) { c.fillStyle = cols[i % cols.length]; c.beginPath(); c.roundRect(x0 + i * (size + gap), y0, size, size, size * 0.26); c.fill(); c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.arc(x0 + i * (size + gap) + size / 2, y0 + size / 2, size * 0.22, 0, 7); c.fill(); } };
  // 竖屏布局
  if (s.rot < 1) { c.globalAlpha = 1 - s.rot; c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = `700 150px ${MONO}`; c.fillText('9:41', 0, -420); c.fillStyle = '#b9c4d6'; c.font = `500 40px ${SANS}`; c.fillText('12月12日 周六', 0, -350); ring(0, 60, 200, 0); icons(-306, 420, 4, 126, 38); }
  // 横屏布局
  if (s.rot > 0) { c.globalAlpha = s.rot; ring(-400, 0, 230, 0); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = `700 190px ${MONO}`; c.fillText('9:41', 330, -60); c.fillStyle = '#b9c4d6'; c.font = `500 46px ${SANS}`; c.fillText('12月12日 周六', 330, 30); icons(20, 130, 5, 110, 30); }
  c.restore();
}
// 弹珠位置：从 0 秒起按 1/120 秒步长积分，保证任意时刻可重现
export function marbleAt(t, tilt) {
  let px = 0.55, py = -0.5, vx = 0, vy = 0; const dt = 1 / 120, n = Math.round(t / dt);
  for (let i = 0; i < n; i++) {
    const [ax, ay] = tilt((i + 0.5) * dt); vx += (ax * 9 - vx * 1.1) * dt; vy += (ay * 9 - vy * 1.1) * dt; px += vx * dt; py += vy * dt;
    if (px > 1) { px = 1; vx = -vx * 0.45; } if (px < -1) { px = -1; vx = -vx * 0.45; } if (py > 1) { py = 1; vy = -vy * 0.45; } if (py < -1) { py = -1; vy = -vy * 0.45; }
  }
  return [px, py];
}
