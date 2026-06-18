/* ============================================================
   add.js — Hinzufügen-Screen mit Tabs: Foto · Barcode · Manuell · Favorit
   Foto: Human-in-the-Loop (editierbares Prüf-Formular vor dem Speichern).
   ============================================================ */
import { addEntry, putFavorite, getFavorites } from './db.js';
import { MEALS, esc, num, uid, editFields, readFields, fmtDate, todayStr, $, $$, toast } from './ui.js';
import { fileToImage, selfTest } from './image.js';
import { analyzePhoto } from './api.js';
import { favCard, wireQuickAdd } from './favorites.js';
import { barcodeView, barcodeWire, stopScan } from './barcode.js';

const TABS = [['foto', '📷 Foto'], ['barcode', '▮ Barcode'], ['manuell', '✎ Manuell'], ['favorit', '★ Favorit']];

export async function load(ctx) { ctx.state.favs = await getFavorites(); }

/* ---------- Foto ---------- */
function resultForm(ctx, r) {
  const items = (r.items || []).map((i) => `<div class="num" style="font-size:12px;color:var(--accent-ink);opacity:.85">• ${esc(i.name)} – ${num(i.menge_g)} g · ${num(i.kcal)} kcal</div>`).join('');
  const konf = r.konfidenz || 'mittel';
  const kc = { niedrig: 'var(--warn)', mittel: 'var(--carbs)', hoch: 'var(--accent)' }[konf] || 'var(--carbs)';
  const su = r.summe || {};
  return `<div class="card">
    <div class="info" style="margin-bottom:12px">
      <span class="badge" style="background:${kc};color:#fff">Konfidenz: ${esc(konf)}</span>
      ${r.annahmen ? `<div style="margin-top:6px">${esc(r.annahmen)}</div>` : ''}
      ${items ? `<div style="margin-top:8px">${items}</div>` : ''}
      <div style="margin-top:6px;font-size:11px;opacity:.8">Schätzung – bitte Werte prüfen und ggf. korrigieren.</div>
    </div>
    ${editFields('r', { name: r.gericht || 'Mahlzeit', amount: r._amount, unit: 'g', kcal: su.kcal, protein: su.eiweiss_g, carbs: su.kohlenhydrate_g, fat: su.fett_g })}
    <div class="sp8"></div>
    <button class="btn" id="saveFoto">In ${esc(ctx.state.addMeal)} speichern</button>
  </div>`;
}
function fotoView(ctx) {
  const ph = ctx.state.photo || {};
  return `<div class="card">
    ${ph.b64 ? `<img class="preview" src="data:${ph.mime};base64,${ph.b64}" alt="Foto der Mahlzeit">` : ''}
    <label class="photo-btn" for="fileIn">${ph.b64 ? '↺ Anderes Foto wählen' : '📷 Foto aufnehmen oder wählen'}</label>
    <input id="fileIn" type="file" accept="image/*" capture="environment" style="display:none">
    <label class="fld">Zusätzliche Angaben (optional)</label>
    <textarea id="zusatz" placeholder="z. B. großer Teller, ca. 200 g Reis, Vollmilch"></textarea>
    <div class="sp10"></div>
    <button class="btn" id="analyzeBtn" ${ph.b64 ? '' : 'disabled'}>Mit Claude analysieren</button>
    <div id="analyzeMsg" class="muted" style="font-size:12px;margin-top:8px;line-height:1.4"></div>
    <button class="btn ghost" id="selftestBtn" style="margin-top:10px;font-size:13px;padding:9px">🔧 Selbsttest (Bild-Pipeline)</button>
    <div id="selftestOut" style="display:none;font-size:11px;font-family:'Fira Code',monospace;margin-top:8px;line-height:1.5;word-break:break-word;color:var(--muted)"></div>
  </div>
  ${ph.result ? resultForm(ctx, ph.result) : ''}`;
}

/* ---------- Manuell ---------- */
function manuellView() {
  return `<div class="card">
    ${editFields('m', { unit: 'g' })}
    <label style="display:flex;align-items:center;gap:8px;margin-top:12px;font-size:13px;font-weight:700;color:var(--muted)">
      <input type="checkbox" id="m_fav" style="width:auto"> Als Favorit speichern
    </label>
    <div class="sp10"></div>
    <button class="btn" id="saveManuell">Speichern</button>
  </div>`;
}

/* ---------- Favorit-Picker ---------- */
function favoritView(ctx) {
  const favs = ctx.state.favs || [];
  return favs.length
    ? favs.map((f) => favCard(f, false)).join('')
    : '<div class="card muted center" style="font-size:13px">Noch keine Favoriten. Lege unter „Mehr ▸ Favoriten" Stammprodukte an.</div>';
}

/* ---------- View ---------- */
export function view(ctx) {
  const tab = ctx.state.addTab;
  const sub = ctx.state.date === todayStr() ? '' : `<div class="sub" style="margin-top:-8px;margin-bottom:8px">wird zu „${esc(fmtDate(ctx.state.date))}" hinzugefügt</div>`;
  let body = '';
  if (tab === 'foto') body = fotoView(ctx);
  else if (tab === 'barcode') body = barcodeView(ctx);
  else if (tab === 'manuell') body = manuellView();
  else body = favoritView(ctx);
  return `<div class="datebar"><div class="dlabel">Hinzufügen</div><button class="navd" id="closeAdd" aria-label="Schließen">✕</button></div>
  ${sub}
  <div class="tabs">${TABS.map(([id, lbl]) => `<button data-tab="${id}" class="${tab === id ? 'on' : ''}">${lbl}</button>`).join('')}</div>
  <div class="card">
    <label class="fld">Mahlzeit</label>
    <div class="chips" id="mealChips">${MEALS.map((m) => `<button class="chip ${m === ctx.state.addMeal ? 'on' : ''}" data-m="${m}">${m}</button>`).join('')}</div>
  </div>
  ${body}`;
}

/* ---------- Aktionen ---------- */
async function onFile(ctx, e) {
  const f = e.target.files && e.target.files[0]; if (!f) return;
  const msg = $('#analyzeMsg'); if (msg) msg.textContent = 'Lade Bild …';
  try {
    const r = await fileToImage(f);
    if (!r || !r.data) throw new Error('leer');
    ctx.state.photo = { b64: r.data, mime: r.mime || 'image/jpeg', result: null };
    ctx.rerender();
  } catch (err) {
    if (msg) msg.innerHTML = '<b>Bild konnte nicht geladen werden.</b><br>Diagnose: ' + esc(err && err.message || '?') + '<br>Bitte tippe „🔧 Selbsttest" und schick mir das Ergebnis.';
  }
}
async function analyze(ctx) {
  const ph = ctx.state.photo; if (!ph || !ph.b64) return;
  const btn = $('#analyzeBtn'), msg = $('#analyzeMsg'), zEl = $('#zusatz');
  const zusatz = zEl ? zEl.value.trim() : '';
  btn.disabled = true; btn.innerHTML = '<span class="spin"></span>Analysiere…'; if (msg) msg.textContent = '';
  try {
    const r = await analyzePhoto(ph.b64, ph.mime, zusatz);
    ctx.state.photo.result = r; ctx.rerender();
  } catch (err) {
    btn.disabled = false; btn.textContent = 'Mit Claude analysieren';
    if (msg) {
      if (err.code === 'NO_KEY') msg.innerHTML = 'Kein API-Key hinterlegt. Richte ihn unter „Mehr ▸ Einstellungen" ein – oder trage die Werte über „Manuell" ein.';
      else msg.innerHTML = 'Analyse fehlgeschlagen (' + esc(err.message || 'Fehler') + '). Du kannst die Werte über den Tab „Manuell" eintragen.';
    }
    if (err.code === 'NO_KEY') toast('API-Key fehlt – unter „Mehr ▸ Einstellungen"');
  }
}
async function runSelfTest() {
  const box = $('#selftestOut'); if (!box) return;
  box.style.display = 'block'; box.textContent = 'Prüfe …';
  const r = await selfTest();
  box.innerHTML = '<b>Umgebung:</b><br>' + esc(r.env) + '<br><br><b>Bild-Pipeline:</b><br>' + esc(r.result);
}
async function saveFoto(ctx) {
  const v = readFields('r');
  await addEntry({ id: uid(), date: ctx.state.date, ts: Date.now(), meal: ctx.state.addMeal,
    name: v.name, amount: v.amount, unit: v.unit, kcal: v.kcal, protein: v.protein, carbs: v.carbs, fat: v.fat, source: 'foto' });
  ctx.state.photo = null; toast('Gespeichert'); ctx.go('today');
}
async function saveManuell(ctx) {
  const v = readFields('m'); const favBox = $('#m_fav');
  if (favBox && favBox.checked) {
    await putFavorite({ id: uid(), ts: Date.now(), name: v.name, ref: v.amount || 100, unit: v.unit, kcal: v.kcal, protein: v.protein, carbs: v.carbs, fat: v.fat });
  }
  await addEntry({ id: uid(), date: ctx.state.date, ts: Date.now(), meal: ctx.state.addMeal,
    name: v.name, amount: v.amount, unit: v.unit, kcal: v.kcal, protein: v.protein, carbs: v.carbs, fat: v.fat, source: 'manuell' });
  toast('Gespeichert'); ctx.go('today');
}

export function wire(ctx) {
  const ca = $('#closeAdd'); if (ca) ca.onclick = () => { stopScan(); ctx.go('today'); };
  $$('.tabs button').forEach((b) => b.onclick = () => { stopScan(); ctx.go('add', { addTab: b.dataset.tab }); });
  $$('#mealChips .chip').forEach((b) => b.onclick = () => ctx.go('add', { addMeal: b.dataset.m }));

  const tab = ctx.state.addTab;
  if (tab === 'foto') {
    const fi = $('#fileIn'); if (fi) fi.onchange = (e) => onFile(ctx, e);
    const ab = $('#analyzeBtn'); if (ab) ab.onclick = () => analyze(ctx);
    const sf = $('#saveFoto'); if (sf) sf.onclick = () => saveFoto(ctx);
    const st = $('#selftestBtn'); if (st) st.onclick = runSelfTest;
  } else if (tab === 'barcode') {
    barcodeWire(ctx);
  } else if (tab === 'manuell') {
    const sm = $('#saveManuell'); if (sm) sm.onclick = () => saveManuell(ctx);
  } else {
    wireQuickAdd(ctx);
  }
}
