// node film/site_shots.mjs <outdir> [width height]  — screenshots of the site loader and scroll positions
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [out, w = '1440', h = '900'] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
const errs = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !m.text().includes('GPU stall')) errs.push(m.text().slice(0, 300)); });
page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
await page.goto('http://localhost:8123/index.html');
for (const [ms, name] of [[1500, 'ld1'], [2400, 'ld2'], [5800, 'ld3'], [6200, 'ld4']]) {
  await page.waitForTimeout(ms === 1500 ? 1500 : ms - (ms === 2400 ? 1500 : ms === 5800 ? 2400 : 5800));
  await page.screenshot({ path: `${out}/${name}.png` });
}
await page.waitForFunction(() => !document.body.classList.contains('is-loading'), null, { timeout: 30000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/s00.png` });
const total = await page.evaluate(() => document.getElementById('story').offsetHeight - innerHeight);
for (const f of [0.05, 0.2, 0.3, 0.4, 0.5, 0.62, 0.8, 0.95]) {
  await page.evaluate((y) => window.scrollTo(0, y), Math.round(total * f));
  await page.waitForTimeout(2600);
  await page.screenshot({ path: `${out}/s${String(Math.round(f * 100)).padStart(2, '0')}.png` });
}
await page.evaluate(() => window.scrollTo(0, document.getElementById('finale').offsetTop));
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/s_fin.png` });
await page.screenshot({ path: `${out}/s_fin_full.png`, fullPage: false });
console.log(errs.slice(0, 20).join('\n') || 'no errors');
await browser.close();
