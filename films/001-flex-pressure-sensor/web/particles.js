// 导电颗粒复合材料：生成颗粒、按压缩量求接触点和导电通路（浏览器和 node 都能用）
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let x = s; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
export const H0 = 2.4, H1 = 1.62, BX = 8.0, BZ = 3.0;

// 颗粒：一部分沿竖直方向松散成串（压紧后才会连起来），其余随机散布
export function makeParticles(seed = 3, cols = 13, filler = 75) {
  const r = rng(seed), P = [];
  const ok = p => P.every(q => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) > (p.r + q.r) * 1.18) && Math.abs(p.x) < BX / 2 - p.r && Math.abs(p.z) < BZ / 2 - p.r;
  const centers = [];
  for (let t = 0; centers.length < cols && t < 4000; t++) { const c = { x: (r() - 0.5) * (BX - 0.9), z: (r() - 0.5) * (BZ - 0.8) }; if (centers.every(o => Math.hypot(o.x - c.x, o.z - c.z) > 0.62)) centers.push(c); }
  for (const c of centers) {
    // 每一串：间隙按“压缩到同一比例时一起合上”的方式分配，串与串之间合上的早晚不同
    let n, radii, D;
    for (let tries = 0; tries < 50; tries++) { n = r() < 0.5 ? 6 : 7; radii = Array.from({ length: n }, () => 0.12 + 0.045 * r()); D = radii.reduce((a, b) => a + 2 * b, 0); if (D < H0 - 0.12 && D > H1 * 1.02) break; }
    const m = [radii[0]]; for (let k = 1; k < n; k++) m.push(radii[k - 1] + radii[k]); m.push(radii[n - 1]);
    const w = m.map(v => v * (0.55 + 0.45 * r())), ws = w.reduce((a, b) => a + b, 0), slack = H0 - D;
    let y = 0;
    for (let k = 0; k < n; k++) {
      y += slack * w[k] / ws + radii[k];
      const p = { x: c.x + (r() - 0.5) * 0.1, y, z: c.z + (r() - 0.5) * 0.1, r: radii[k] };
      if (ok(p)) P.push(p);
      y += radii[k];
    }
  }
  for (let t = 0; P.length < centers.length * 6 + filler && t < 20000; t++) {
    const rad = 0.12 + 0.06 * r();
    const p = { x: (r() - 0.5) * (BX - 0.5), y: rad + 0.06 + r() * (H0 - 2 * rad - 0.12), z: (r() - 0.5) * (BZ - 0.5), r: rad };
    if (ok(p)) P.push(p);
  }
  return P;
}

// s：当前厚度 / 原厚度。返回压缩后的位置、接触、最大并行导电通路
export function analyze(P, H) {
  const s = H / H0, n = P.length;
  const Q = P.map(p => ({ x: p.x * (1 + 0.07 * (1 - s)), y: p.y * s, z: p.z, r: p.r }));
  // 颗粒是硬的、不会被压扁：互相顶住（简单松弛）
  for (let it = 0; it < 8; it++) {
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = Q[i], b = Q[j], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz), m = a.r + b.r;
      if (d < m && d > 1e-6) { const k = (m - d) / d / 2; a.x -= dx * k; a.y -= dy * k; a.z -= dz * k; b.x += dx * k; b.y += dy * k; b.z += dz * k; }
    }
    for (const q of Q) { q.y = Math.min(H - q.r, Math.max(q.r, q.y)); }
  }
  const E = [], adj = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const a = Q[i], b = Q[j], d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    if (d < (a.r + b.r) * 1.045) { E.push([i, j]); adj[i].push(j); adj[j].push(i); }
  }
  const top = Q.map(q => H - q.y - q.r < 0.03), bot = Q.map(q => q.y - q.r < 0.03);
  // 节点不相交的最大流：TOP → … → BOT
  const N2 = 2 * n + 2, SRC = 2 * n, SNK = 2 * n + 1, cap = new Map(), g = Array.from({ length: N2 }, () => []);
  const addE = (u, v) => { const k = u * N2 + v; if (!cap.has(k)) { g[u].push(v); g[v].push(u); cap.set(k, 0); if (!cap.has(v * N2 + u)) cap.set(v * N2 + u, 0); } cap.set(k, cap.get(k) + 1); };
  for (let i = 0; i < n; i++) addE(2 * i, 2 * i + 1);
  for (const [i, j] of E) { addE(2 * i + 1, 2 * j); addE(2 * j + 1, 2 * i); }
  for (let i = 0; i < n; i++) { if (top[i]) addE(SRC, 2 * i); if (bot[i]) addE(2 * i + 1, SNK); }
  let flow = 0;
  while (true) {
    const prev = new Int32Array(N2).fill(-1); prev[SRC] = SRC; const qu = [SRC];
    for (let h = 0; h < qu.length && prev[SNK] < 0; h++) { const u = qu[h]; for (const v of g[u]) if (prev[v] < 0 && cap.get(u * N2 + v) > 0) { prev[v] = u; qu.push(v); } }
    if (prev[SNK] < 0) break;
    for (let v = SNK; v !== SRC; v = prev[v]) { const u = prev[v]; cap.set(u * N2 + v, cap.get(u * N2 + v) - 1); cap.set(v * N2 + u, cap.get(v * N2 + u) + 1); }
    flow++;
  }
  // 取出每条通路（沿着有流量的边走）
  const paths = [];
  const used = (u, v) => { const k = v * N2 + u; return cap.get(k) > 0 && ((u === SRC) || (u % 2 === 1 && v % 2 === 0) || (u % 2 === 0 && v === u + 1)); };
  const usedOut = new Set();
  for (const v0 of g[SRC]) {
    if (!(cap.get(v0 * N2 + SRC) > 0)) continue;
    const path = []; let v = v0, guard = 0;
    while (v !== SNK && guard++ < 400) {
      const i = v >> 1; path.push(i); const vo = 2 * i + 1;
      let nxt = -1;
      for (const w of g[vo]) { if (w === SNK && cap.get(SNK * N2 + vo) > 0 && !usedOut.has(vo + ':' + w)) { nxt = w; break; } }
      if (nxt < 0) for (const w of g[vo]) { if (w !== SRC && w % 2 === 0 && w !== 2 * i && cap.get(w * N2 + vo) > 0 && !usedOut.has(vo + ':' + w)) { nxt = w; break; } }
      if (nxt < 0) break;
      usedOut.add(vo + ':' + nxt); v = nxt;
    }
    if (v === SNK) paths.push(path);
  }
  const nContact = E.length + top.filter(Boolean).length + bot.filter(Boolean).length;
  return { Q, E, top, bot, flow, paths, nContact };
}
