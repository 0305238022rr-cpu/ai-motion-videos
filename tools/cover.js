// 封面第一步：渲染两张不带字幕、读数和闪白的干净画面（微观颗粒那一幕，第 27 秒，导电通路全亮）
//   node tools/cover.js            → out/cover_src/wide.png（16:9 封面用）、close.png（3:4 封面用）
// 第二步：python3 tools/cover_compose.py 在上面排标题字
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const http = require('http');

const ROOT = path.resolve(__dirname, '..');
const SHOTS = [
  // [文件名, 第几秒, 机位：相机位置 p、看向 l、视角 fov]
  ['wide', 27.0, { p: [0.0, 2.5, 12.8], l: [0.0, 0.35, 0], fov: 30 }],
  ['close', 27.0, { p: [0.6, 1.7, 7.4], l: [0.6, 0.95, 0], fov: 30 }],
];

(async () => {
  const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.otf': 'font/otf', '.ttf': 'font/ttf' };
  const srv = http.createServer((req, res) => {
    const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const args = process.env.GPU ? ['--ignore-gpu-blocklist'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => { console.error('[页面出错]', e.message); process.exit(2); });
  await page.goto(`http://127.0.0.1:${srv.address().port}/web/index.html?pr=1.25`);
  await page.waitForFunction(() => window.ready !== undefined, null, { timeout: 180000 }); await page.evaluate(() => window.ready);
  const canvas = await page.$('#out'), dir = path.join(ROOT, 'out', 'cover_src');
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, t, cam] of SHOTS) {
    await page.evaluate(([t, cam]) => { window.NOCAP = true; window.CLEAN = true; window.COVERCAM = cam; window.renderFrame(t); }, [t, cam]);
    await canvas.screenshot({ path: path.join(dir, name + '.png') });
    console.log('已生成', path.join(dir, name + '.png'));
  }
  await browser.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
