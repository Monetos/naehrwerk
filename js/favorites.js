/* ============================================================
   favorites.js — Stammprodukte (CRUD) + Schnell-Eintrag.
   Exportiert auch Helfer für den "Favorit"-Tab im Hinzufügen-Screen.
   ============================================================ */
import { getFavorites, putFavorite, deleteFavorite, addEntry } from './db.js';
import { MEALS, esc, num, pf, uid, defaultMeal, todayStr, $, $$, toast } from './ui.js';

export async function load(ctx) { ctx.state.favs = await getFavorites(); }

function qAddForm(f) {
  return `<div style="border:1px dashed var(--line);border-radius:12px;padding:12px;margin-top:10px" data-qform="${esc(f.id)}">
    <div class="row">
      <div><label class="fld">Menge (${esc(f.unit || 'g')})</label><input class="num q_amt" inputmode="decimal" value="${num(f.ref)}"></div>
      <div><label class="fld">Mahlzeit</label><select class="q_meal">${MEALS.map((m) => `<option ${m === defaultMeal() ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
    </div>
    <div class="sp8"></div>
    <button class="btn" data-qsave="${esc(f.id)}">Eintragen</button>
  </div>`;
}

export function favCard(f, manage) {
  return `<div class="card">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
      <div style="min-width:0">
        <div style="font-weight:800">${esc(f.name)}</div>
        <div class="muted num" style="font-size:12px;margin-top:2px">pro ${num(f.ref)} ${esc(f.unit || 'g')}: ${num(f.kcal)} kcal · E ${num(f.protein)} · K ${num(f.carbs)} · F ${num(f.fat)}${f.barcode ? ' · ▮ ' + esc(f.barcode) : ''}</div>
      </div>
      ${manage ? `<button class="del" data-delfav="${esc(f.id)}" aria-label="Favorit löschen">✕</button>` : ''}
    </div>
    <div class="sp8"></div>
    <button class="btn sec" data-qadd="${esc(f.id)}">＋ Eintragen</button>
    <div data-qhost="${esc(f.id)}"></div>
  </div>`;
}

export function newFavForm() {
  return `<div class="card dashed">
    <label class="fld">Bezeichnung</label><input id="nf_name" placeholder="z. B. Huel Black Edition Shake">
    <div class="row">
      <div><label class="fld">Referenzmenge</label><input id="nf_ref" class="num" inputmode="decimal" placeholder="100"></div>
      <div><label class="fld">Einheit</label><select id="nf_unit">${['g', 'ml', 'Stück', 'Portion'].map((u) => `<option>${u}</option>`).join('')}</select></div>
    </div>
    <div class="muted" style="font-size:11px;margin-top:4px">Nährwerte beziehen sich auf die Referenzmenge (z. B. Angaben pro 100 g von der Verpackung).</div>
    <div class="row" style="margin-top:8px">
      <div><label class="fld">kcal</label><input id="nf_kcal" class="num" inputmode="numeric"></div>
      <div><label class="fld">Eiweiß g</label><input id="nf_protein" class="num" inputmode="decimal"></div>
    </div>
    <div class="row">
      <div><label class="fld">Kohlenh. g</label><input id="nf_carbs" class="num" inputmode="decimal"></div>
      <div><label class="fld">Fett g</label><input id="nf_fat" class="num" inputmode="decimal"></div>
    </div>
    <div class="sp10"></div>
    <button class="btn" id="saveFav">Favorit speichern</button>
  </div>`;
}

/* Schnell-Eintrag-Wiring (für Management + Picker gleich). */
export function wireQuickAdd(ctx) {
  $$('[data-qadd]').forEach((b) => b.onclick = () => {
    const id = b.dataset.qadd, host = document.querySelector('[data-qhost="' + cssEsc(id) + '"]');
    if (!host) return;
    if (host.innerHTML) { host.innerHTML = ''; return; }
    const f = (ctx.state.favs || []).find((x) => x.id === id); if (!f) return;
    host.innerHTML = qAddForm(f);
    const save = host.querySelector('[data-qsave]');
    if (save) save.onclick = async () => {
      const amt = pf(host.querySelector('.q_amt').value) || f.ref;
      const meal = host.querySelector('.q_meal').value;
      const k = amt / (f.ref || 1);
      await addEntry({ id: uid(), date: ctx.state.date, ts: Date.now(), meal, name: f.name,
        amount: amt, unit: f.unit, kcal: num(f.kcal * k), protein: num(f.protein * k),
        carbs: num(f.carbs * k), fat: num(f.fat * k), source: 'favorit' });
      toast(f.name + ' eingetragen'); ctx.go('today');
    };
  });
}
function cssEsc(s) { return String(s).replace(/"/g, '\\"'); }

/* ---------- Management-Ansicht (unter „Mehr") ---------- */
export function view(ctx) {
  const favs = ctx.state.favs || [];
  const list = favs.length
    ? favs.map((f) => favCard(f, true)).join('')
    : '<div class="card muted center" style="font-size:13px">Noch keine Favoriten. Lege Stammprodukte an (z. B. deinen Shake) für schnelles, exaktes Eintragen.</div>';
  return `<div class="datebar"><button class="navd" data-back aria-label="Zurück">‹</button><div class="dlabel">Favoriten</div><span style="width:40px"></span></div>
  <button class="btn sec" id="newFav" style="margin-bottom:14px">＋ Neuer Favorit</button>
  <div id="newFavForm"></div>
  ${list}`;
}

export function wire(ctx) {
  const back = $('[data-back]'); if (back) back.onclick = () => ctx.go('more');
  const nf = $('#newFav');
  if (nf) nf.onclick = () => {
    const c = $('#newFavForm');
    if (c.innerHTML) { c.innerHTML = ''; return; }
    c.innerHTML = newFavForm();
    const sb = $('#saveFav');
    if (sb) sb.onclick = async () => {
      const g = (id) => $('#' + id);
      const f = { id: uid(), ts: Date.now(), name: (g('nf_name').value || '').trim() || 'Favorit',
        ref: pf(g('nf_ref').value) || 100, unit: g('nf_unit').value,
        kcal: num(pf(g('nf_kcal').value)), protein: num(pf(g('nf_protein').value)),
        carbs: num(pf(g('nf_carbs').value)), fat: num(pf(g('nf_fat').value)) };
      await putFavorite(f); toast('Favorit gespeichert'); ctx.rerender();
    };
  };
  $$('[data-delfav]').forEach((b) => b.onclick = async () => { await deleteFavorite(b.dataset.delfav); toast('Favorit gelöscht'); ctx.rerender(); });
  wireQuickAdd(ctx);
}
