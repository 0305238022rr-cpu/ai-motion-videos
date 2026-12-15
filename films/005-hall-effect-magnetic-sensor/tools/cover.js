// 封面第一步：渲染两张不带字幕、读数和闪白的干净画面（钩子那一幕，第 2.4 秒：磁铁压在芯片上方，磁感线穿过透视的芯片）
//   node tools/cover.js            → out/cover_src/wide.png（16:9 封面用）、close.png（3:4 封面用）
// 第二步：python tools/cover_compose.py 在上面排标题字
const path = require('path'), fs = require('fs'), http = require('http');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const SHOTS = [
  // [文件名, 第几秒, 机位]：az / el（度）、dist、look 是相机绕 look 的方位；sx / sy（像素）让 look 落在画面里的位置（向右、向下为正）
  // look 取芯片和磁铁在画面上的中点；sy 取负值，让主体落在画面上半，给下面的标题字留位置
  ['wide', 2.4, { az: 22, el: 24, dist: 15, look: [1.0, 1.7, -1.0], sx: -100, sy: -100 }],
  ['close', 2.4, { az: 22, el: 24, dist: 15, look: [1.0, 1.7, -1.0], sx: -148, sy: -100 }],
];
// 机位换算：和 web/src/look.js 的 place() 同一个公式——相机放在 look 的 (az, el, dist) 方向，再平移视线
const DEG = Math.PI / 180;
function camOf({ az, el, dist, look, sx = 0, sy = 0 }) {
  const dir = [Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), Math.cos(az * DEG) * Math.cos(el * DEG)];
  const right = [Math.cos(az * DEG), 0, -Math.sin(az * DEG)], b = dir.map(v => -v);
  const up = [right[1] * b[2] - right[2] * b[1], right[2] * b[0] - right[0] * b[2], right[0] * b[1] - right[1] * b[0]];
  const ppm = 1080 / (2 * dist * Math.tan(15 * DEG)), k1 = -sx / ppm, k2 = sy / ppm;
  return { p: [0, 1, 2].map(i => look[i] + dir[i] * dist), l: [0, 1, 2].map(i => look[i] + right[i] * k1 + up[i] * k2) };
}

(async () => {
  const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.otf': 'font/otf', '.ttf': 'font/ttf' };
  const srv = http.createServer((req, res) => {
    const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const args = process.env.SOFT ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-gpu-rasterization'];
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => { console.error('[页面出错]', e.message); process.exit(2); });
  await page.goto('http://127.0.0.1:' + srv.address().port + '/web/index.html?pr=1.5');
  await page.waitForFunction(() => window.ready !== undefined, null, { timeout: 180000 }); await page.evaluate(() => window.ready);
  const canvas = await page.$('#out'), dir = path.join(ROOT, 'out', 'cover_src');
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, t, st] of SHOTS) {
    const cam = camOf(st);
    await page.evaluate(([t, cam]) => { window.NOCAP = true; window.CLEAN = true; window.COVERCAM = cam; window.renderFrame(t); }, [t, cam]);
    await canvas.screenshot({ path: path.join(dir, name + '.png') });
    console.log('已生成', path.join(dir, name + '.png'));
  }
  await browser.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
