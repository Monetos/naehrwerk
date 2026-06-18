/* ============================================================
   barcode.js — Barcode-Scan (BarcodeDetector) + Open Food Facts (§7.2)
   Manuelle Eingabe als Fallback. Gefundene Produkte werden gecacht
   (products-Store) und sind beim zweiten Mal offline verfügbar.
   ============================================================ */
import { getProduct, putProduct, addEntry, putFavorite } from './db.js';
import { MEALS, esc, num, num1, pf, uid, defaultMeal, $, $$, toast } from './ui.js';

const OFF_FIELDS = 'product_name,brands,nutriments';
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
const supported = () => ('BarcodeDetector' in window);

let stream = null, scanTimer = null;

/* ---------- Open Food Facts ---------- */
function parseOFF(code, p) {
  const n = (p && p.nutriments) || {};
  let kcal = n['energy-kcal_100g'];
  if (kcal == null && n['energy-kj_100g'] != null) kcal = n['energy-kj_100g'] / 4.184;
  return {
    barcode: code,
    name: (p && p.product_name) || 'Produkt',
    brands: (p && p.brands) || '',
    per100: { kcal: num(kcal), protein: num1(n['proteins_100g']), carbs: num1(n['carbohydrates_100g']), fat: num1(n['fat_100g']) },
    ts: Date.now()
  };
}
/* wirft bei Netzfehler; liefert null bei "nicht gefunden" */
async function fetchOFF(code) {
  const url = 'https://world.openfoodfacts.org/api/v2/product/' + encodeURIComponent(code) + '.json?fields=' + OFF_FIELDS;
  const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const j = await res.json();
  if (j.status !== 1 || !j.product) return null;
  return parseOFF(code, j.product);
}

async function doLookup(ctx, code) {
  code = String(code || '').trim();
  if (!code) return;
  const bc = ctx.state.bc = { code, loading: true };
  ctx.rerender();
  let product = null, fromCache = false, neterr = false;
  try {
    product = await fetchOFF(code);
  } catch (e) {
    neterr = true;
    product = await getProduct(code) || null;
    fromCache = !!product;
  }
  if (product && !fromCache) { await putProduct(product); }
  if (!product && !fromCache && neterr === false) {
    // gefunden? nein -> evtl. doch Cache (z. B. selbst gespeichert)
    product = await getProduct(code) || null; fromCache = !!product;
  }
  ctx.state.bc = { code, product, fromCache, error: product ? '' : (neterr ? 'Offline und nicht im Cache.' : 'Produkt nicht gefunden.'), loading: false };
  ctx.rerender();
}

/* ---------- Live-Scan ---------- */
export function stopScan() {
  if (scanTimer) { clearInterval(scanTimer); scanTimer = null; }
  if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
}
async function startScan(ctx) {
  if (!supported()) { toast('Live-Scan nicht verfügbar – bitte Barcode manuell eingeben.'); return; }
  const host = $('#bcScan'); if (!host) return;
  host.style.display = 'block';
  host.innerHTML = `<div class="scanwrap"><video id="bcVideo" playsinline muted></video><div class="scanframe"></div><div class="scanhint">Barcode in den Rahmen halten</div></div>
    <button class="btn ghost" id="bcStop">Scan stoppen</button>`;
  const video = $('#bcVideo');
  $('#bcStop').onclick = () => { stopScan(); host.style.display = 'none'; host.innerHTML = ''; };
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    video.srcObject = stream; await video.play();
  } catch (e) {
    stopScan(); host.innerHTML = ''; host.style.display = 'none';
    toast('Kamera nicht freigegeben – bitte Barcode manuell eingeben.'); return;
  }
  let det; try { det = new window.BarcodeDetector({ formats: FORMATS }); } catch (e) { det = new window.BarcodeDetector(); }
  scanTimer = setInterval(async () => {
    if (!video || video.readyState < 2) return;
    try {
      const codes = await det.detect(video);
      if (codes && codes.length) {
        const code = codes[0].rawValue;
        stopScan(); host.style.display = 'none'; host.innerHTML = '';
        doLookup(ctx, code);
      }
    } catch (_) { /* einzelner Frame fehlgeschlagen – weiter */ }
  }, 350);
}

/* ---------- View (Tab im Hinzufügen-Screen) ---------- */
export function barcodeView(ctx) {
  const bc = ctx.state.bc || {};
  let result = '';
  if (bc.loading) {
    result = `<div class="card"><div class="muted"><span class="spin" style="border-color:var(--ring-bg);border-top-color:var(--accent)"></span>Suche ${esc(bc.code)} …</div></div>`;
  } else if (bc.product) {
    const p = bc.product, per = p.per100;
    result = `<div class="card">
      <div class="info" style="margin-bottom:12px">
        <div style="font-weight:800">${esc(p.name)}${p.brands ? ' · ' + esc(p.brands) : ''}</div>
        <div class="num" style="font-size:12px;margin-top:4px">pro 100 g: ${num(per.kcal)} kcal · E ${num1(per.protein)} · K ${num1(per.carbs)} · F ${num1(per.fat)}</div>
        <div style="font-size:11px;margin-top:4px;opacity:.8">Barcode ${esc(p.barcode)}${bc.fromCache ? ' · aus Cache (offline)' : ' · Open Food Facts'}</div>
      </div>
      <div class="row">
        <div><label class="fld">Menge (g/ml)</label><input id="bc_amt" class="num" inputmode="decimal" value="100"></div>
        <div><label class="fld">Mahlzeit</label><select id="bc_meal">${MEALS.map((m) => `<option ${m === ctx.state.addMeal ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
      </div>
      <div class="sp10"></div>
      <button class="btn" id="bc_save">Eintragen</button>
      <button class="btn ghost" id="bc_fav" style="margin-top:8px">★ Als Favorit speichern</button>
    </div>`;
  } else if (bc.error) {
    result = `<div class="card"><div class="warnbox">${esc(bc.error)} Du kannst die Werte über den Tab „Manuell" eintragen.</div></div>`;
  }
  return `<div class="card">
    <label class="fld">Barcode</label>
    <div class="row">
      <div style="flex:2"><input id="bc_input" inputmode="numeric" placeholder="EAN/UPC eingeben" value="${esc(bc.code || '')}"></div>
      <div style="flex:1"><button class="btn" id="bc_search">Suchen</button></div>
    </div>
    ${supported() ? '<button class="btn sec" id="bc_scan" style="margin-top:10px">📷 Barcode scannen</button>' : '<div class="muted" style="font-size:12px;margin-top:8px">Live-Scan auf diesem Gerät nicht verfügbar – Barcode bitte eintippen.</div>'}
    <div id="bcScan" style="display:none;margin-top:10px"></div>
  </div>
  ${result}`;
}

export function barcodeWire(ctx) {
  const inp = $('#bc_input'), search = $('#bc_search');
  if (search) search.onclick = () => doLookup(ctx, inp ? inp.value : '');
  if (inp) inp.onkeydown = (e) => { if (e.key === 'Enter') doLookup(ctx, inp.value); };
  const scan = $('#bc_scan'); if (scan) scan.onclick = () => startScan(ctx);

  const save = $('#bc_save');
  if (save) save.onclick = async () => {
    const p = ctx.state.bc.product, amt = pf($('#bc_amt').value) || 100, meal = $('#bc_meal').value, k = amt / 100;
    await addEntry({ id: uid(), date: ctx.state.date, ts: Date.now(), meal, name: p.name,
      amount: amt, unit: 'g', kcal: num(p.per100.kcal * k), protein: num(p.per100.protein * k),
      carbs: num(p.per100.carbs * k), fat: num(p.per100.fat * k), source: 'barcode' });
    stopScan(); toast(p.name + ' eingetragen'); ctx.go('today');
  };
  const fav = $('#bc_fav');
  if (fav) fav.onclick = async () => {
    const p = ctx.state.bc.product;
    await putFavorite({ id: uid(), ts: Date.now(), name: p.name, ref: 100, unit: 'g',
      kcal: p.per100.kcal, protein: p.per100.protein, carbs: p.per100.carbs, fat: p.per100.fat, barcode: p.barcode });
    toast('Als Favorit gespeichert');
  };
}
