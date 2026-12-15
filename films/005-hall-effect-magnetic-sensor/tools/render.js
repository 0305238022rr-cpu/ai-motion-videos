// 渲染工具：Node.js + Playwright（无头 Chromium）+ ffmpeg
//
//   node tools/render.js preview                                   启动本地预览，用浏览器打开打印出来的网址
//   node tools/render.js still <文件夹> <秒> [<秒> ...]             导出单帧 PNG（1920×1080），例：still out/look 2.2 28.7
//   node tools/render.js range <输出.mp4> <起始帧> <结束帧>          只渲染一段画面，不含声音（60 帧 = 1 秒，结束帧不含）
//   node tools/render.js film  <输出.mp4> [--jobs N] [--from 秒] [--to 秒]
//                                                                  成片：分 N 段并行渲染 → 拼接 → 配上 audio/mix.wav
//
// 环境变量（都可以不设）：
//   PR=1.5      像素倍率（超采样）。1.0 最快，1.5 抗锯齿更好
//   SOFT=1      强制软件渲染（SwiftShader）。默认用显卡（快很多）
//   CHROME=...  指定浏览器可执行文件（不用 Playwright 自带的 Chromium 时）
//   PAGE=...    换一个页面，默认 web/index.html（单镜头测试：PAGE='web/test.html?shot=s_cam'）
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const FPS = 60, TOTAL = 3600, W = 1920, H = 1080;
// 色彩标记：BT.709、有限范围。ffmpeg 9 的 -color_primaries / -color_trc 写不进 H.264 的文件头（只有矩阵和范围写得进去），
// 所以再用 h264_metadata 把三项都补写一次。可以用 ffprobe 核对：color_space / color_primaries / color_transfer 都是 bt709，color_range 是 tv。
const TAGS = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
  '-bsf:v', 'h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1:video_full_range_flag=0'];
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.otf': 'font/otf', '.ttf': 'font/ttf', '.wav': 'audio/wav', '.png': 'image/png', '.jpg': 'image/jpeg' };

// 本地静态服务器（以项目根目录为根，页面在 /web/index.html）
function serve() {
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      const f = path.join(ROOT, u === '/' ? 'web/index.html' : u);
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('not found'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    });
    srv.listen(Number(process.env.PORT || 0), '127.0.0.1', () => resolve(srv));
  });
}

function launchArgs() {
  if (process.env.SOFT) return ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];   // 软件渲染：慢一些，但每台电脑结果一致
  return ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-gpu-rasterization'];                                   // 显卡渲染
}

async function openPage(srv) {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: launchArgs() });
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', e => { console.error('[页面出错]', e.message); process.exit(2); });
  page.on('console', m => { if (m.type() === 'error') console.error('[控制台]', m.text()); });
  const pg = process.env.PAGE || 'web/index.html';   // PAGE：换一个页面（单镜头测试用 web/test.html?shot=…）
  await page.goto(`http://127.0.0.1:${srv.address().port}/${pg}${pg.includes('?') ? '&' : '?'}pr=${process.env.PR || '1.0'}`);
  await page.waitForFunction(() => window.ready !== undefined, null, { timeout: 180000 });
  await page.evaluate(() => window.ready);
  return { browser, page, canvas: await page.$('#out') };
}

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const c = spawn(cmd, args, { stdio: 'inherit' });
    c.on('error', reject);
    c.on('close', code => code ? reject(new Error(`${cmd} 退出码 ${code}`)) : resolve());
  });
}

async function still(dir, times) {
  fs.mkdirSync(dir, { recursive: true });
  const srv = await serve(), { browser, page, canvas } = await openPage(srv);
  for (const s of times) {
    const t = parseFloat(s), t0 = Date.now();
    await page.evaluate(t => window.renderFrame(t), t);
    const file = path.join(dir, `t${t.toFixed(2)}.png`);
    await canvas.screenshot({ path: file });
    console.log(`${file}  (${Date.now() - t0} ms)`);
  }
  await browser.close(); srv.close();
}

async function range(out, f0, f1) {
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  const srv = await serve(), { browser, page, canvas } = await openPage(srv);
  // 截图用 PNG（无损）。交给 ffmpeg 时显式转成 BT.709、有限范围（电视和网页视频的通用做法）的 yuv420p，并写进文件头；
  // 不转的话，播放器会按 BT.709 解码实际是 BT.601 的数据，颜色会偏一点。
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
    '-vf', 'scale=out_color_matrix=bt709:out_range=limited:flags=accurate_rnd+full_chroma_int,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14',
    ...TAGS, out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((resolve, reject) => { ff.on('error', reject); ff.on('close', code => code ? reject(new Error('ffmpeg 退出码 ' + code)) : resolve()); });
  const t0 = Date.now();
  for (let f = f0; f < f1; f++) {
    await page.evaluate(t => window.renderFrame(t), f / FPS);
    const buf = await canvas.screenshot({ type: 'png' });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if ((f - f0) % 120 === 0) console.log(`[${path.basename(out)}] 第 ${f} 帧（${((Date.now() - t0) / (f - f0 + 1)).toFixed(0)} 毫秒/帧）`);
  }
  ff.stdin.end(); await done;
  await browser.close(); srv.close();
  console.log(`[${path.basename(out)}] 完成：帧 ${f0}–${f1 - 1}`);
}

async function film(out, opts) {
  const from = Math.max(0, parseFloat(opts.from ?? 0)), to = Math.min(TOTAL / FPS, parseFloat(opts.to ?? TOTAL / FPS));
  const f0 = Math.round(from * FPS), f1 = Math.round(to * FPS);
  const defJobs = process.env.SOFT ? Math.max(1, Math.floor(os.cpus().length / 2)) : 4;
  const jobs = Math.max(1, Math.min(Number(opts.jobs || defJobs), Math.ceil((f1 - f0) / 30)));
  const tmp = path.join(path.dirname(path.resolve(out)), `.tmp_render_${Date.now()}`);
  fs.mkdirSync(tmp, { recursive: true });
  console.log(`渲染 ${from}–${to} 秒（帧 ${f0}–${f1 - 1}），分 ${jobs} 段并行……`);
  const parts = [], t0 = Date.now();
  for (let k = 0; k < jobs; k++) {
    const a = f0 + Math.round((f1 - f0) * k / jobs), b = f0 + Math.round((f1 - f0) * (k + 1) / jobs), p = path.join(tmp, `part_${k}.mp4`);
    parts.push({ p, done: run(process.execPath, [__filename, 'range', p, String(a), String(b)]) });
  }
  await Promise.all(parts.map(x => x.done));
  fs.writeFileSync(path.join(tmp, 'list.txt'), parts.map(x => `file '${x.p.replace(/'/g, "'\\''")}'`).join('\n'));
  const video = path.join(tmp, 'video.mp4');
  await run('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', path.join(tmp, 'list.txt'), '-c', 'copy', video]);
  const audio = path.join(ROOT, 'audio', 'mix.wav');
  await run('ffmpeg', ['-v', 'error', '-y', '-i', video, '-ss', String(from), '-t', String(to - from), '-i', audio,
    '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-preset', 'medium', '-crf', '15', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
    ...TAGS, '-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart', out]);
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`完成：${out}（用时 ${((Date.now() - t0) / 60000).toFixed(1)} 分钟）`);
}

async function preview() {
  const srv = await serve();
  console.log(`预览地址：http://127.0.0.1:${srv.address().port}/web/index.html?preview`);
  console.log('（在浏览器里打开；空格播放 / 暂停，← → 走一帧，Shift+← → 走一秒；网址加 &t=12.5 从第 12.5 秒开始。按 Ctrl+C 结束）');
}

(async () => {
  const [mode, ...rest] = process.argv.slice(2);
  const opts = {}, pos = [];
  for (let i = 0; i < rest.length; i++) { if (rest[i].startsWith('--')) opts[rest[i].slice(2)] = rest[++i]; else pos.push(rest[i]); }
  if (mode === 'preview') return preview();
  if (mode === 'still' && pos.length >= 2) return still(pos[0], pos.slice(1));
  if (mode === 'range' && pos.length === 3) return range(pos[0], Number(pos[1]), Number(pos[2]));
  if (mode === 'film' && pos.length >= 1) return film(pos[0], opts);
  console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(0, 14).join('\n'));
  process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
