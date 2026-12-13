// 观感：单光源 · 金属
// 一块柔光箱（左后上方）+ 一盏主光（软阴影）+ 深色亮面地板（带倒影）。
// 金属表面只反射这一块光，不加轮廓光；墙面是极暗的渐变，托住金属不至于全黑。
import { THREE, W, H, PR, ctx, renderer, canvasTex, metalMat, grain, rng } from './core.js';

renderer.shadowMap.type = THREE.PCFShadowMap;   // PCFSoft 不吃 shadow.radius；要软阴影就用 PCF + radius

export const KEY_DIR = new THREE.Vector3(-0.55, 0.7, -0.45).normalize();   // 主光方向：左后上方（x 向右，y 向上，z 朝向镜头）

// ================= 环境：只有一块柔光箱 =================
const gradTex = (top, bot) => canvasTex(4, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, top); gr.addColorStop(1, bot); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
function singleEnv() {
  const s = new THREE.Scene();
  const quad = (w, h, pos, mat, rot) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(...pos); if (rot) m.rotation.set(...rot); else m.lookAt(0, 0, 0); s.add(m); return m; };
  const wall = (top, bot) => new THREE.MeshBasicMaterial({ map: gradTex(top, bot), side: THREE.DoubleSide });
  // 渐变墙：上亮下暗，越靠近柔光箱越亮。偏中性的暗灰，只带一点冷色，铬面才像铬而不是蓝玻璃
  quad(90, 80, [0, 10, -44], wall('#5a6172', '#10131a'));          // 后墙
  quad(90, 80, [0, 10, 44], wall('#6e7588', '#14171f'));           // 前墙（相机这一侧）
  quad(90, 80, [-44, 10, 0], wall('#7a8194', '#171b25'));          // 左墙
  quad(90, 80, [44, 10, 0], wall('#454b59', '#0d1016'));           // 右墙
  quad(90, 90, [0, 46, 0], wall('#2a2e39', '#2a2e39'), [Math.PI / 2, 0, 0]);   // 天花板
  const fl = canvasTex(256, 256, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, '#58617c'); gr.addColorStop(0.5, '#262c3d'); gr.addColorStop(1, '#0c0e14'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  quad(90, 90, [0, -24, 0], new THREE.MeshBasicMaterial({ map: fl, side: THREE.DoubleSide }), [-Math.PI / 2, 0, 0]);   // 地面：灯下有一圈微光
  // 柔光箱：边缘发虚的矩形，中心略亮
  const soft = canvasTex(512, 384, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.filter = 'blur(18px)'; g.fillStyle = '#fff'; g.beginPath(); g.roundRect(46, 46, w - 92, h - 92, 40); g.fill(); g.filter = 'none';
    g.globalCompositeOperation = 'multiply'; const gr = g.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w * 0.62); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#b4b4b4'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  quad(30, 21, KEY_DIR.clone().multiplyScalar(36).toArray(), new THREE.MeshBasicMaterial({ map: soft, color: new THREE.Color(0xffffff).multiplyScalar(9), side: THREE.DoubleSide }));
  return new THREE.PMREMGenerator(renderer).fromScene(s, 0.03).texture;
}
export const ENV1 = singleEnv();

// ================= 材质 =================
export const chrome = (o = {}) => metalMat(0xe8edf5, { rough: 0.05, ...o });                              // 镜面铬
export const steel = (o = {}) => metalMat(0x98a4b6, { rough: 0.36, ...o });                               // 拉丝钢
export const gold = (o = {}) => metalMat(0xe0a83c, { rough: 0.22, ...o });                                // 金
export const silicon = (o = {}) => metalMat(0x1f4488, { rough: 0.3, metal: 0.9, tex: grain(), ...o });    // 深蓝硅片

// ================= 地板：深色亮面 + 倒影 =================
// 倒影的做法：把相机关于地面镜像成一台虚拟相机，先把场景画进一张离屏图，再由地面按屏幕位置取样叠上去。
let FADE;
const fadeTex = () => FADE || (FADE = canvasTex(256, 256, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, w * 0.05, w / 2, h / 2, w * 0.25); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, false));
export function mirrorFloor(scene, o = {}) {
  const { unit = 3, y = 0, color = 0x16223f, rough = 0.55, f0 = 0.1, k = 1, blur = 1.2, cap = 1 } = o;
  const size = unit * 40, fade0 = unit * 2, fade1 = unit * 10;   // 地板从 fade0 起向外渐隐到背景里，看不到地平线
  // 地面本身的镜面反光要压住：粗糙度取大一些、环境反射取弱一些，主光在地面上只留一团柔光；物体的倒影另算
  const base = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshPhysicalMaterial({ color, roughness: rough, metalness: 0, specularIntensity: 0.3, envMapIntensity: 0.25, transparent: true, alphaMap: fadeTex() }));
  // 地板先画（renderOrder 最小）：半透明物体按离镜头的远近排序，比地板中心远的会先画、随后被地板盖掉（无人机后面那只桨盘就是这样消失的）
  base.renderOrder = -1;
  base.rotation.x = -Math.PI / 2; base.position.y = y; base.receiveShadow = true; scene.add(base);
  // 倒影分两步：先画进 rtA（开抗锯齿），再拷贝到 rtB（高光封顶 + 生成多级模糊）。
  // 金属棱上的镜面反光只有零点几个像素宽、亮度却是 HDR 级别，不封顶的话会在地板上落成一串亮点
  const rw = Math.round(W * PR / 2), rh = Math.round(H * PR / 2);
  const rtA = new THREE.WebGLRenderTarget(rw, rh, { type: THREE.HalfFloatType, samples: 4 });
  const rtB = new THREE.WebGLRenderTarget(rw, rh, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const clampScene = new THREE.Scene(), clampCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { tSrc: { value: rtA.texture }, cap: { value: cap } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `uniform sampler2D tSrc; uniform float cap; varying vec2 vUv;
      void main() { vec3 c = texture2D(tSrc, vUv).rgb; if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0); gl_FragColor = vec4(min(c, vec3(cap)), 1.0); }`,
    depthTest: false, depthWrite: false, toneMapped: false,
  }));
  quad.frustumCulled = false; clampScene.add(quad);
  const refl = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShaderMaterial({
    uniforms: { tRefl: { value: rtB.texture }, texM: { value: new THREE.Matrix4() }, f0: { value: f0 }, k: { value: k }, blur: { value: blur }, fade0: { value: fade0 }, fade1: { value: fade1 } },
    vertexShader: `uniform mat4 texM; varying vec4 vUv; varying vec3 vW;
      void main() { vUv = texM * vec4(position, 1.0); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform sampler2D tRefl; uniform float f0, k, blur, fade0, fade1; varying vec4 vUv; varying vec3 vW;
      void main() {
        vec3 V = normalize(cameraPosition - vW);
        float F = f0 + (1.0 - f0) * pow(1.0 - clamp(V.y, 0.0, 1.0), 5.0);   // 越贴地平线倒影越强
        float fade = 1.0 - smoothstep(fade0, fade1, length(vW.xz));
        vec3 r = textureProj(tRefl, vUv, blur).rgb;
        gl_FragColor = vec4(r * (F * k * fade), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  refl.rotation.x = -Math.PI / 2; refl.position.y = y + unit * 0.0005; refl.renderOrder = 2; scene.add(refl);
  const vcam = new THREE.PerspectiveCamera(), p = new THREE.Vector3(), d = new THREE.Vector3(), u = new THREE.Vector3(), tg = new THREE.Vector3();
  function update(camera) {
    camera.updateMatrixWorld(); refl.updateMatrixWorld(true);
    p.setFromMatrixPosition(camera.matrixWorld); d.set(0, 0, -1).transformDirection(camera.matrixWorld); u.set(0, 1, 0).transformDirection(camera.matrixWorld);
    vcam.position.set(p.x, 2 * y - p.y, p.z); vcam.up.set(u.x, -u.y, u.z);
    vcam.lookAt(tg.set(p.x + d.x, 2 * y - p.y - d.y, p.z + d.z));
    vcam.projectionMatrix.copy(camera.projectionMatrix); vcam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    vcam.updateMatrixWorld(true);
    refl.material.uniforms.texM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse).multiply(refl.matrixWorld);
    base.visible = false; refl.visible = false;
    renderer.setRenderTarget(rtA); renderer.render(scene, vcam);
    renderer.setRenderTarget(rtB); renderer.render(clampScene, clampCam);
    renderer.setRenderTarget(null);
    base.visible = true; refl.visible = true;
  }
  return { base, refl, update, vcam };
}

// ================= 一套带主光和地板的场景 =================
// floor 里的 unit 是场景的大致尺度（陀螺约 3，芯片约 3000 µm），地板大小和渐隐范围按它缩放；floor 传 false 则不放地板；
// 主光不写死距离：每个镜头用 aim() 让它跟着镜头走
export function newLook(o = {}) {
  const { ei = 1, key = 1.9, angle = 0.5, penumbra = 0.9, floor = {} } = o;
  const scene = new THREE.Scene(); scene.environment = ENV1; scene.environmentIntensity = ei;
  const k = new THREE.SpotLight(0xffffff, key, 0, angle, penumbra, 0);
  k.castShadow = true; k.shadow.mapSize.set(2048, 2048); k.shadow.bias = -0.0003; k.shadow.radius = 8;
  scene.add(k, k.target);
  const L = { scene, key: k, floor: floor === false ? null : mirrorFloor(scene, floor) };   // floor: false → 不放地板（太空镜头）
  aim(L, 8);
  return L;
}
// 主光对准 target，放在镜头距离的 2.2 倍远的地方；阴影范围按这个距离取，镜头推近时阴影跟着变细
export function aim(L, distance, target = new THREE.Vector3()) {
  const d = distance * 2.2, k = L.key;
  k.position.copy(target).addScaledVector(KEY_DIR, d); k.target.position.copy(target); k.target.updateMatrixWorld();
  k.shadow.camera.near = d * 0.35; k.shadow.camera.far = d * 2.0; k.shadow.normalBias = distance * 0.0008;
  k.shadow.camera.updateProjectionMatrix();
}

// ================= 背景：深蓝黑渐变 =================
// 竖向渐变（上深蓝、地平线处近黑）+ 主体后方一团柔光。3D 地板向外渐隐后露出的就是它
export function backdrop(o = {}) {
  const { top = '#0b1424', mid = '#04070d', glow = 'rgba(30,48,84,0.6)', gy = 0.38, gr = 640 } = o;
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, top); g.addColorStop(0.55, mid); g.addColorStop(1, '#020308'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const r = ctx.createRadialGradient(W / 2, H * gy, 40, W / 2, H * gy, gr); r.addColorStop(0, glow); r.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = r; ctx.fillRect(0, 0, W, H);
}

// ================= 后期：轻微颗粒 =================
let GR;
export function filmGrain(t, k = 0.035) {
  if (k <= 0) return;
  if (!GR) { GR = document.createElement('canvas'); GR.width = GR.height = 512; const g = GR.getContext('2d'), id = g.createImageData(512, 512), r = rng(2026); for (let i = 0; i < id.data.length; i += 4) { const v = r() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; } g.putImageData(id, 0, 0); }
  // 颗粒是静态的：每一帧用同一个图案。静帧上和“每帧换一个偏移”看不出区别，但每帧都换的话，编码器要为整幅噪声花掉九成以上的码率（实测 20–22 秒：每帧都换 65 Mbps，不换约 5 Mbps）
  const ox = 0, oy = 0;
  ctx.save(); ctx.globalAlpha = k; ctx.globalCompositeOperation = 'lighter';
  for (let y = -oy; y < H; y += 512) for (let x = -ox; x < W; x += 512) ctx.drawImage(GR, x, y);
  ctx.restore();
}
