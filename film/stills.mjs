// node film/stills.mjs <outdir> t1 t2 ...   (needs `python3 -m http.server 8123 -d site`)
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [out, ...ts] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); });
page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
await page.goto('http://localhost:8123/film/index.html?capture=1');
await page.waitForFunction(() => window.FILM_READY, null, { timeout: 60000 });
await page.evaluate(() => window.FILM_READY);
for (const t of ts) {
  const s = Date.now();
  await page.evaluate((t) => window.renderFrame(t), parseFloat(t));
  await page.screenshot({ path: `${out}/t${String(t).padStart(5, '0')}.png` });
  console.log(t, Date.now() - s, 'ms');
}
console.log(errs.slice(0, 20).join('\n'));
await browser.close();
