/* ============================================================
   test/run.mjs — Abnahmetests (§10), eigenständig per Node + Playwright.
   Start:  node test/run.mjs           (Server wird selbst gestartet)
   Voraussetzung: npm i playwright && npx playwright install chromium
   ============================================================ */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const IMGS = path.join(__dirname, 'imgs');

/* ---------- winziger statischer Server ---------- */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2'
};
function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p === '/') p = '/index.html';
      const fp = path.join(ROOT, path.normalize(p).replace(/^(\.\.[/\\])+/, ''));
      if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('404'); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
      fs.createReadStream(fp).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

/* ---------- Mini-Test-Harness ---------- */
let pass = 0, fail = 0; const fails = [];
function ok(cond, msg) { if (cond) { pass++; console.log('  \x1b[32m✓\x1b[0m ' + msg); } else { fail++; fails.push(msg); console.log('  \x1b[31m✗ ' + msg + '\x1b[0m'); } }
async function section(name, fn) { console.log('\n\x1b[1m' + name + '\x1b[0m'); try { await fn(); } catch (e) { fail++; fails.push(name + ': ' + (e.message || e)); console.log('  \x1b[31m✗ Ausnahme: ' + (e.message || e) + '\x1b[0m'); } }

const b64 = (f) => fs.readFileSync(path.join(IMGS, f)).toString('base64');
const buf = (f) => fs.readFileSync(path.join(IMGS, f));

/* Antwort, die Claude liefern würde (gemockt) */
const CLAUDE_JSON = JSON.stringify({
  gericht: 'Testteller', items: [{ name: 'Reis', menge_g: 200, kcal: 260, eiweiss_g: 6, kohlenhydrate_g: 56, fett_g: 1 }],
  summe: { kcal: 520, eiweiss_g: 20, kohlenhydrate_g: 70, fett_g: 12 }, konfidenz: 'hoch', annahmen: 'Standardportion'
});
const OFF_JSON = { status: 1, product: { product_name: 'Testmüsli', brands: 'Marke', nutriments: { 'energy-kcal_100g': 380, 'proteins_100g': 12, 'carbohydrates_100g': 60, 'fat_100g': 8 } } };

async function main() {
  const srv = await serve();
  const base = 'http://127.0.0.1:' + srv.address().port + '/';
  const browser = await chromium.launch();

  /* ---- Test 1: Bild-Pipeline (normal + opaque-origin iframe) ---- */
  await section('1 · Bild-Pipeline (fileToImage)', async () => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await ctx.route('**/sw.js', (r) => r.abort());
    await page.goto(base + 'index.html');
    for (const f of ['food.jpg', 'food.png', 'food.webp', 'big.jpg']) {
      const mime = f.endsWith('png') ? 'image/png' : f.endsWith('webp') ? 'image/webp' : 'image/jpeg';
      const r = await page.evaluate(async ({ data, mime }) => {
        const mod = await import('/js/image.js');
        const bin = atob(data); const arr = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        const res = await mod.fileToImage(new File([arr], 't', { type: mime }));
        return { ok: !!(res && res.data && res.data.length > 50), via: res.via, len: res.data.length };
      }, { data: b64(f), mime });
      ok(r.ok, `normal: ${f} → ${r.len} Zeichen (via ${r.via})`);
    }
    // opaque origin: sandbox="allow-scripts" (kein allow-same-origin)
    const imgSrc = fs.readFileSync(path.join(ROOT, 'js', 'image.js'), 'utf8').replace(/export\s+/g, '');
    for (const f of ['food.png', 'big.jpg']) {
      const mime = f.endsWith('png') ? 'image/png' : 'image/jpeg';
      const r = await page.evaluate(({ src, data, mime }) => new Promise((resolve) => {
        const iframe = document.createElement('iframe');
        iframe.setAttribute('sandbox', 'allow-scripts');
        const html = '<script>' + src + '\nwindow.addEventListener("message",async(ev)=>{try{const{data,mime}=ev.data;const bin=atob(data);const arr=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)arr[i]=bin.charCodeAt(i);const res=await fileToImage(new File([arr],"t",{type:mime}));parent.postMessage({ok:!!(res&&res.data&&res.data.length>50),via:res.via,len:res.data.length},"*");}catch(e){parent.postMessage({ok:false,err:String(e&&e.message||e)},"*");}});<\/script>';
        iframe.srcdoc = html;
        const to = setTimeout(() => resolve({ ok: false, err: 'timeout' }), 9000);
        function onMsg(ev) { if (ev.data && typeof ev.data.ok === 'boolean') { clearTimeout(to); window.removeEventListener('message', onMsg); resolve(ev.data); } }
        window.addEventListener('message', onMsg);
        iframe.onload = () => { try { iframe.contentWindow.postMessage({ data, mime }, '*'); } catch (e) {} };
        document.body.appendChild(iframe);
      }), { src: imgSrc, data: b64(f), mime });
      ok(r.ok, `opaque-iframe: ${f} → ${r.ok ? r.len + ' Zeichen (via ' + r.via + ')' : 'FEHLER ' + r.err}`);
    }
    await ctx.close();
  });

  /* ---- Tests 2–4: ein Kontext (Persistenz braucht denselben Origin/Storage) ---- */
  const ctx = await browser.newContext();
  await ctx.route('**/sw.js', (r) => r.abort());
  await ctx.route('**/v1/messages', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'msg_test', type: 'message', role: 'assistant', model: 'test', stop_reason: 'end_turn', content: [{ type: 'text', text: CLAUDE_JSON }] }) }));
  await ctx.route('**/api/v2/product/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(OFF_JSON) }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { fails.push('pageerror: ' + e.message); console.log('  \x1b[31m! pageerror: ' + e.message + '\x1b[0m'); });

  await section('2 · Foto-Flow (gemockte API)', async () => {
    await page.goto(base + 'index.html');
    await page.waitForSelector('#ob_save', { timeout: 8000 });        // Onboarding
    await page.fill('#ob_key', 'sk-ant-test-key');
    await page.click('#ob_save');
    await page.waitForSelector('.kcal-hero', { timeout: 8000 });       // Heute
    await page.click('#fab');
    await page.waitForSelector('#fileIn', { state: 'attached', timeout: 8000 });
    await page.setInputFiles('#fileIn', { name: 'food.jpg', mimeType: 'image/jpeg', buffer: buf('food.jpg') });
    await page.waitForSelector('#analyzeBtn:not([disabled])', { timeout: 8000 });
    await page.click('#analyzeBtn');
    await page.waitForSelector('#saveFoto', { timeout: 8000 });
    const kcal = await page.inputValue('#r_kcal');
    ok(kcal === '520', 'Prüf-Formular übernimmt Summe (kcal=' + kcal + ')');
    await page.click('#saveFoto');
    await page.waitForSelector('.kcal-hero', { timeout: 8000 });
    const txt = await page.textContent('#main');
    ok(/Testteller/.test(txt), 'Tagebuch enthält Foto-Eintrag „Testteller"');
    ok(/520/.test(txt), 'kcal des Foto-Eintrags sichtbar');
  });

  await section('3 · Barcode-Flow (gemocktes Open Food Facts)', async () => {
    await page.click('#fab');
    await page.waitForSelector('[data-tab="barcode"]', { timeout: 8000 });
    await page.click('[data-tab="barcode"]');
    await page.waitForSelector('#bc_input', { timeout: 8000 });
    await page.fill('#bc_input', '4011200296908');
    await page.click('#bc_search');
    await page.waitForSelector('#bc_save', { timeout: 8000 });
    await page.fill('#bc_amt', '50');                                   // 50 g → Faktor 0,5
    await page.click('#bc_save');
    await page.waitForSelector('.kcal-hero', { timeout: 8000 });
    const txt = await page.textContent('#main');
    ok(/Testmüsli/.test(txt), 'Tagebuch enthält Barcode-Eintrag „Testmüsli"');
    ok(/190/.test(txt), 'Werte korrekt skaliert (380 kcal/100 g → 190 für 50 g)');
  });

  await section('4 · Persistenz (IndexedDB über Reload)', async () => {
    await page.reload();
    await page.waitForSelector('.kcal-hero', { timeout: 8000 });
    const txt = await page.textContent('#main');
    ok(/Testteller/.test(txt) && /Testmüsli/.test(txt), 'Einträge überleben den Reload');
  });

  await section('5 · Selbsttest-Button', async () => {
    await page.click('#fab');
    await page.waitForSelector('#selftestBtn', { timeout: 8000 });
    ok(true, 'Selbsttest-Button vorhanden');
    await page.click('#selftestBtn');
    await page.waitForFunction(() => { const e = document.querySelector('#selftestOut'); return e && /Pipeline OK/.test(e.textContent); }, { timeout: 8000 });
    ok(true, 'Selbsttest meldet „Pipeline OK"');
  });

  await ctx.close();
  await browser.close();
  srv.close();

  console.log('\n\x1b[1mErgebnis:\x1b[0m ' + pass + ' bestanden, ' + fail + ' fehlgeschlagen');
  if (fail) { console.log('\x1b[31mFehlgeschlagen:\x1b[0m\n - ' + fails.join('\n - ')); process.exit(1); }
  console.log('\x1b[32mAlle Tests grün.\x1b[0m');
}
main().catch((e) => { console.error(e); process.exit(1); });
