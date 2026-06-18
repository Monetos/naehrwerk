/* Visuelle Smoke-Screenshots (kein Abnahmetest). node test/shots.mjs */
import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url)); const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'shots'); fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html'; const fp = path.join(ROOT, p); if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' }); fs.createReadStream(fp).pipe(res); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port + '/';

const today = new Date(); const ds = (d) => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 6e4); return z.toISOString().slice(0, 10); };
const day = (n) => ds(new Date(today.getTime() - n * 864e5));
const diary = {}; const meals = ['Frühstück', 'Mittagessen', 'Abendessen', 'Snack'];
for (let i = 0; i < 9; i++) { const dt = day(i); diary[dt] = [
  { meal: 'Frühstück', name: 'Haferflocken mit Skyr', amount: 350, unit: 'g', kcal: 420, protein: 32, carbs: 55, fat: 9, source: 'manuell' },
  { meal: 'Mittagessen', name: 'Hähnchen, Reis, Brokkoli', amount: 500, unit: 'g', kcal: 640, protein: 52, carbs: 70, fat: 14, source: 'foto' },
  { meal: 'Abendessen', name: 'Lachs mit Kartoffeln', amount: 450, unit: 'g', kcal: 580, protein: 40, carbs: 45, fat: 22, source: 'foto' },
  { meal: 'Snack', name: 'Proteinshake', amount: 300, unit: 'ml', kcal: 180, protein: 30, carbs: 6, fat: 3, source: 'favorit' }
]; }
const weights = []; for (let i = 27; i >= 0; i--) weights.push({ date: day(i), kg: Math.round((80 - (27 - i) * 0.05 + Math.sin(i) * 0.25) * 10) / 10 });
const sample = { app: 'naehrwerk', version: 2, targets: { kcal: 2400, protein: 150, carbs: 250, fat: 70 }, profile: { goalWeightKg: 76, heightCm: 182 }, favorites: [{ id: 'f1', name: 'Proteinshake', ref: 300, unit: 'ml', kcal: 180, protein: 30, carbs: 6, fat: 3 }], weights, diary };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.route('**/sw.js', (r) => r.abort());
const page = await ctx.newPage();
await page.goto(base + 'index.html');
await page.waitForSelector('#ob_save');
await page.screenshot({ path: path.join(OUT, '1-onboarding.png') });
await page.click('#ob_skip');
await page.waitForSelector('.kcal-hero');
// Daten importieren
await page.evaluate(() => document.querySelector('[data-v="more"]').click());
await page.waitForSelector('[data-go="backup"]'); await page.click('[data-go="backup"]');
await page.waitForSelector('#importBox');
await page.fill('#importBox', JSON.stringify(sample));
await page.click('#importBtn');
await page.waitForSelector('.kcal-hero', { timeout: 8000 });
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(OUT, '2-today-dashboard.png'), fullPage: true });
await page.click('[data-v="stats"]'); await page.waitForSelector('.chart'); await page.waitForTimeout(300);
await page.screenshot({ path: path.join(OUT, '3-stats.png'), fullPage: true });
await page.click('[data-v="weight"]'); await page.waitForSelector('.chart'); await page.waitForTimeout(300);
await page.screenshot({ path: path.join(OUT, '4-weight.png'), fullPage: true });
await page.click('#fab'); await page.waitForSelector('.tabs'); await page.waitForTimeout(200);
await page.screenshot({ path: path.join(OUT, '5-add.png') });
await browser.close(); srv.close();
console.log('shots written to', OUT);
