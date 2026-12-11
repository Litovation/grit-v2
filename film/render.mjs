// Capture the intro film frame by frame.
//   python3 -m http.server 8123 -d site &
//   node film/render.mjs film/out/frames [workers=3] [fps=30]
// Frames that already exist are skipped, so an interrupted render can be resumed.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const { chromium } = createRequire(import.meta.url)('playwright');

const out = process.argv[2] || 'film/out/frames';
const workers = +(process.argv[3] || 3);
const fps = +(process.argv[4] || 30);
const url = process.env.FILM_URL || 'http://localhost:8123/film/index.html?capture=1';
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });

async function worker(k) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => console.error('page error', e.message));
  await page.goto(url);
  await page.evaluate(() => window.FILM_READY);
  const duration = await page.evaluate(() => window.FILM.duration);
  const total = Math.round(duration * fps);
  const t0 = Date.now();
  let done = 0;
  for (let i = k; i < total; i += workers) {
    const file = path.join(out, `f${String(i).padStart(5, '0')}.jpg`);
    if (fs.existsSync(file)) continue;
    await page.evaluate((t) => window.renderFrame(t), i / fps);
    await page.screenshot({ path: file + '.tmp', type: 'jpeg', quality: 94 });
    fs.renameSync(file + '.tmp', file);
    done++;
    if (done % 40 === 0) console.log(`worker ${k}: frame ${i}/${total}, ${((Date.now() - t0) / done / 1000).toFixed(2)} s/frame`);
  }
  await page.close();
}

await Promise.all(Array.from({ length: workers }, (_, k) => worker(k)));
await browser.close();
console.log('done');
