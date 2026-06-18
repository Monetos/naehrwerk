/* ============================================================
   backup.js — Export/Import inkl. Migration aus v0 (§9)
   v0-Export: {app, version:1, targets, favorites, diary:{'YYYY-MM-DD':[...]}}
   ============================================================ */
import { getMeta, setMeta, getFavorites, putFavorite, getWeights, putWeight, allEntries, addEntry } from './db.js';
import { DEFAULT_TARGETS, esc, num, uid, todayStr, $, toast } from './ui.js';

export async function buildExport() {
  const targets = await getMeta('targets', { ...DEFAULT_TARGETS });
  const profile = await getMeta('profile', {});
  const favorites = await getFavorites();
  const weights = await getWeights();
  const entries = await allEntries();
  const diary = {};
  for (const e of entries) { (diary[e.date] = diary[e.date] || []).push(e); }
  return { app: 'naehrwerk', version: 2, exportedAt: new Date().toISOString(), targets, profile, favorites, weights, diary };
}

/* akzeptiert v1 (v0) und v2 */
export async function importData(d) {
  const counts = { entries: 0, favorites: 0, weights: 0 };
  if (!d || typeof d !== 'object') throw new Error('Kein Objekt');
  if (d.targets) await setMeta('targets', { ...DEFAULT_TARGETS, ...d.targets });
  if (d.profile && typeof d.profile === 'object') await setMeta('profile', d.profile);
  if (Array.isArray(d.favorites)) {
    for (const f of d.favorites) { await putFavorite({ id: f.id || uid(), ts: f.ts || Date.now(), name: f.name || 'Favorit', ref: f.ref || 100, unit: f.unit || 'g', kcal: num(f.kcal), protein: num(f.protein), carbs: num(f.carbs), fat: num(f.fat), barcode: f.barcode }); counts.favorites++; }
  }
  if (Array.isArray(d.weights)) {
    for (const w of d.weights) { if (w && w.date) { await putWeight({ date: w.date, kg: Number(w.kg) || 0, ts: w.ts || Date.now() }); counts.weights++; } }
  }
  if (d.diary && typeof d.diary === 'object') {
    for (const date of Object.keys(d.diary)) {
      const arr = d.diary[date]; if (!Array.isArray(arr)) continue;
      for (const e of arr) {
        await addEntry({ id: e.id || uid(), date, ts: e.ts || Date.parse(e.time) || Date.now(),
          meal: e.meal || 'Snack', name: e.name || 'Eintrag', amount: e.amount != null ? e.amount : null, unit: e.unit || 'g',
          kcal: num(e.kcal), protein: num(e.protein), carbs: num(e.carbs), fat: num(e.fat), source: e.source || 'manuell' });
        counts.entries++;
      }
    }
  }
  return counts;
}

/* ---------- View (Route 'backup') ---------- */
export function view(ctx) {
  return `<div class="datebar"><button class="navd" data-back aria-label="Zurück">‹</button><div class="dlabel">Backup</div><span style="width:40px"></span></div>
  <div class="card">
    <h2 class="section" style="margin-top:0">Exportieren</h2>
    <div class="muted" style="font-size:12px;margin-bottom:8px">Sichere deine Daten regelmäßig: exportieren und die Datei sicher ablegen. Funktioniert offline.</div>
    <button class="btn sec" id="exportBtn">Daten exportieren</button>
    <textarea id="exportBox" style="margin-top:10px;min-height:90px;display:none" readonly></textarea>
    <button class="btn ghost" id="copyExport" style="margin-top:8px;display:none">In Zwischenablage kopieren</button>
  </div>
  <div class="card">
    <h2 class="section" style="margin-top:0">Importieren</h2>
    <div class="muted" style="font-size:12px;margin-bottom:8px">JSON aus einem Backup einfügen. Auch v0-Backups (<span class="num">naehrwerk.html</span>) werden migriert.</div>
    <label class="fld">JSON einfügen</label>
    <textarea id="importBox" placeholder="Hier zuvor exportiertes JSON einfügen…"></textarea>
    <div class="sp8"></div>
    <button class="btn ghost" id="importBtn">Daten importieren</button>
    <div id="ioMsg" class="muted" style="font-size:12px;margin-top:8px"></div>
  </div>`;
}

export function wire(ctx) {
  const back = $('[data-back]'); if (back) back.onclick = () => ctx.go('more');
  $('#exportBtn').onclick = async () => {
    const data = await buildExport(); const box = $('#exportBox');
    box.value = JSON.stringify(data, null, 2); box.style.display = 'block'; $('#copyExport').style.display = 'block';
    try {
      const blob = new Blob([box.value], { type: 'application/json' }); const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = 'naehrwerk-backup-' + todayStr() + '.json';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (e) {}
    toast('Exportiert');
  };
  $('#copyExport').onclick = async () => {
    const box = $('#exportBox');
    try { await navigator.clipboard.writeText(box.value); $('#copyExport').textContent = 'Kopiert ✓'; }
    catch (e) { box.style.display = 'block'; box.focus(); box.select(); try { document.execCommand('copy'); $('#copyExport').textContent = 'Kopiert ✓'; } catch (_) {} }
  };
  $('#importBtn').onclick = async () => {
    const txt = ($('#importBox').value || '').trim(); const msg = $('#ioMsg');
    if (!txt) { msg.textContent = 'Bitte JSON einfügen.'; return; }
    let d; try { d = JSON.parse(txt); } catch (e) { msg.textContent = 'Ungültiges JSON.'; return; }
    try {
      const c = await importData(d);
      await ctx.reloadTargets();
      msg.textContent = `Import erfolgreich: ${c.entries} Einträge, ${c.favorites} Favoriten, ${c.weights} Gewichte.`;
      toast('Import erfolgreich'); setTimeout(() => ctx.go('today'), 700);
    } catch (e) { msg.textContent = 'Import fehlgeschlagen: ' + (e.message || e); }
  };
}
