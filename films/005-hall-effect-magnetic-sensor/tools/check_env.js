// 检查运行环境：node tools/check_env.js（或 npm run check）。必需项全部 ✓ 才算装好；✗ 后面有处理办法。
const { execSync, spawnSync } = require('child_process');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
let bad = 0;
const ok = m => console.log('✓ ' + m);
const no = (m, hint) => { bad++; console.log('✗ ' + m + (hint ? '\n    → ' + hint : '')); };
const warn = (m, hint) => console.log('! ' + m + (hint ? '\n    → ' + hint : ''));

(async () => {
  // 1. Node.js
  const major = Number(process.versions.node.split('.')[0]);
  major >= 18 ? ok('Node.js ' + process.versions.node) : no('Node.js 版本太低：' + process.versions.node, '需要 18 或更高（建议 20 或 22 LTS）');

  // 2. ffmpeg（需要 libx264 和 aac 编码器）
  try {
    const v = execSync('ffmpeg -hide_banner -version', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().split('\n')[0];
    const enc = execSync('ffmpeg -hide_banner -encoders', { stdio: ['ignore', 'pipe', 'ignore'] }).toString();
    enc.includes('libx264') && /\baac\b/.test(enc) ? ok(v) : no('ffmpeg 缺少 libx264 或 aac 编码器', '换一个完整版 ffmpeg（macOS：brew install ffmpeg）');
  } catch { no('找不到 ffmpeg', 'macOS：brew install ffmpeg；Windows：winget install Gyan.FFmpeg（装完重开终端）；Linux：sudo apt install ffmpeg'); }

  // 3. Playwright + Chromium + WebGL2（默认用显卡；SOFT=1 强制软件渲染）
  let pw = null;
  try { pw = require('playwright'); ok('playwright ' + require('playwright/package.json').version); }
  catch { no('找不到 playwright', '在项目文件夹里运行 npm install'); }
  if (pw) {
    try {
      const args = process.env.SOFT ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-gpu-rasterization'];
      const b = await pw.chromium.launch({ executablePath: process.env.CHROME || undefined, args });
      const p = await b.newPage();
      const gl = await p.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); if (!g) return null; const e = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(g.VERSION) + '；' + (e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '渲染器未知'); });
      await b.close();
      gl ? ok('Chromium 能启动，WebGL2 可用（' + gl + '）') : no('Chromium 能启动，但 WebGL2 不可用', '试试 SOFT=1（软件渲染，慢一些），或者用 CHROME=本机 Chrome 的路径');
    } catch (e) { no('Chromium 启动失败：' + String(e.message).split('\n')[0], '运行 npx playwright install chromium（Linux 用 npx playwright install --with-deps chromium），或设置 CHROME=本机 Chrome 的路径'); }
  }

  // 4. 打包自带的文件
  const need = ['web/index.html', 'web/test.html', 'web/test.js', 'web/main.js', 'web/src/core.js', 'web/src/look.js', 'web/src/ui.js', 'web/src/hud.js', 'web/src/sim.js',
    'web/src/models/magnet.js', 'web/src/models/hallplate.js', 'web/src/models/chip.js', 'web/src/models/motor.js', 'web/src/models/currentsense.js', 'web/src/models/anglesense.js', 'web/src/models/hookscene.js', 'web/src/models/plate.js',
    'web/src/shots/s_hook.js', 'web/src/shots/s_princ.js', 'web/src/shots/s_chip.js', 'web/src/shots/s_motor.js', 'web/src/shots/s_curr.js', 'web/src/shots/s_angle.js', 'web/src/shots/s_end.js',
    'web/lib/three.module.js', 'web/lib/addons/environments/RoomEnvironment.js', 'web/lib/addons/geometries/RoundedBoxGeometry.js', 'web/lib/addons/geometries/ParametricGeometry.js',
    'web/fonts/NotoSansCJKsc-Medium.otf', 'web/fonts/NotoSansCJKsc-Bold.otf', 'web/fonts/NotoSansCJKsc-Black.otf', 'web/fonts/NotoSerifCJKsc-Bold.otf', 'web/fonts/DejaVuSansMono.ttf', 'web/fonts/DejaVuSansMono-Bold.ttf',
    'tools/render.js', 'tools/audio.py', 'tools/cover.js', 'tools/cover_compose.py', 'tools/compare_ref.py', 'tools/font_coverage.js', 'audio/mix.wav'];
  const miss = need.filter(f => !fs.existsSync(path.join(ROOT, f)));
  miss.length ? miss.forEach(f => no('缺少文件 ' + f, '重新解压源码包')) : ok('打包的 three.js r170、字体、源码、音轨都在');

  // 5. Python（只有改声音、重做封面、对比参考帧才需要）。项目里有 .venv 虚拟环境时优先用它
  //    有的 Windows 环境里 python 是 .cmd 转发脚本，Node 不能直接启动它，所以整条命令交给系统 shell 执行
  const venvPy = [path.join(ROOT, '.venv', 'bin', 'python'), path.join(ROOT, '.venv', 'Scripts', 'python.exe')].find(f => fs.existsSync(f));
  const q = c => /[\s"]/.test(c) ? '"' + c + '"' : c;
  const sh = (cmd, o) => spawnSync(cmd, { shell: true, ...o });
  const py = [venvPy, 'python3', 'python', 'py'].filter(Boolean).find(c => sh(q(c) + ' --version').status === 0);
  if (!py) warn('找不到 Python（只有改声音、重做封面、对比参考帧才需要）', '装 Python 3.9 或更高，再按 AGENTS.md 第 2 步建虚拟环境、安装 requirements.txt');
  else {
    // 代码从标准输入读进去，命令行上不出现引号和括号，哪种 shell 都不会解析出错
    const r = sh(q(py) + ' -', { input: 'import numpy, scipy, PIL\nprint("numpy", numpy.__version__, "scipy", scipy.__version__, "Pillow", PIL.__version__)\n' });
    r.status === 0 ? ok('Python（命令：' + py + '）' + r.stdout.toString().trim()) : warn('Python（命令：' + py + '）缺少 numpy / scipy / Pillow（只有改声音、重做封面、对比参考帧才需要）', '按 AGENTS.md 第 2 步建虚拟环境，再运行 pip install -r requirements.txt');
  }

  console.log(bad ? '\n有 ' + bad + ' 项没通过，按上面的提示处理后再运行一次。' : '\n必需的依赖全部通过，可以渲染了。下一步：渲染几帧和“参考帧”对比（见 AGENTS.md 第 3 步）。');
  process.exit(bad ? 1 : 0);
})();
