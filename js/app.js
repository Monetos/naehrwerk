/* ============================================================
   app.js — Routing, Init, Bottom-Nav, FAB, Onboarding, Einstellungen
   View-Vertrag: jedes Modul exportiert  view(ctx)  und optional
   async load(ctx) + wire(ctx).
   ============================================================ */
import { ready, state as dbState, getMeta, setMeta, delMeta, clearAll } from './db.js';
import {
  DEFAULT_TARGETS, MODELS, DEFAULT_MODEL, MEALS,
  esc, num, pf, defaultMeal, $, $$, toast
} from './ui.js';
import * as diary from './diary.js';
import * as add from './add.js';
import * as stats from './stats.js';
import * as weight from './weight.js';
import * as favorites from './favorites.js';
import * as backup from './backup.js';

/* ---------- App-State ---------- */
const state = {
  view: 'today',
  date: undefined,            // wird in init gesetzt (todayStr)
  targets: { ...DEFAULT_TARGETS },
  model: DEFAULT_MODEL,
  profile: {},
  addMeal: defaultMeal(),
  addTab: 'foto',
  photo: null,
  bc: null,
  statWeek: null,
  dayEntries: [],
  favs: [],
  weights: []
};

/* ---------- ctx ---------- */
const ctx = {
  state,
  go(view, patch) { if (patch) Object.assign(state, patch); state.view = view; scrollTop(); paint(); },
  rerender() { paint(); },
  openAdd(meal, tab) {
    state.photo = null; state.bc = null;
    state.addTab = tab || 'foto'; state.addMeal = meal || defaultMeal();
    state.view = 'add'; scrollTop(); paint();
  },
  async reloadTargets() {
    state.targets = await getMeta('targets', { ...DEFAULT_TARGETS });
    state.model = await getMeta('model', DEFAULT_MODEL);
    state.profile = await getMeta('profile', {});
  }
};
function scrollTop() { try { window.scrollTo({ top: 0 }); } catch (e) {} }

/* ============================================================
   Lokale Views: Onboarding, Mehr-Hub, Ziele, Einstellungen
   ============================================================ */
function modelOptions(sel) {
  return MODELS.map((m) => `<option value="${m.id}" ${m.id === sel ? 'selected' : ''}>${esc(m.label)}</option>`).join('');
}
function costHint(modelId) {
  const m = MODELS.find((x) => x.id === modelId) || MODELS[0];
  return `Geschätzte Kosten: <b>${m.cost}</b> pro Foto-Analyse.`;
}

const onboarding = {
  view() {
    return `<div class="onb">
      <img class="logo" src="assets/icon-192.png" alt="Nährwerk">
      <h1>Nährwerk</h1>
      <div class="lead">Dein persönliches Ernährungs- und Nährwert-Tagebuch – mit Foto-Analyse, Barcode, Gewicht und Statistik. Alle Daten bleiben auf deinem Gerät.</div>

      <div class="card">
        <h2 class="section" style="margin-top:0">Foto-Analyse aktivieren (optional)</h2>
        <div class="muted" style="font-size:13px;line-height:1.5;margin-bottom:8px">
          Für die Foto-Analyse nutzt Nährwerk deinen eigenen Anthropic-API-Key. Loggen, manuelle Eingabe, Barcode, Statistik und Gewicht funktionieren auch <b>ohne</b> Key und offline.
        </div>
        <label class="fld">API-Key (beginnt mit sk-ant-…)</label>
        <input id="ob_key" type="password" placeholder="sk-ant-…" autocomplete="off">
        <label class="fld">Modell</label>
        <select id="ob_model">${modelOptions(DEFAULT_MODEL)}</select>
        <div class="muted" id="ob_cost" style="font-size:12px;margin-top:6px">${costHint(DEFAULT_MODEL)}</div>
        <div class="warnbox" style="margin-top:10px;font-size:12px;line-height:1.45">
          <b>Sicherheit:</b> Verwende einen eigenen, jederzeit widerrufbaren Key und setze in der Anthropic-Console ein <b>Ausgabelimit</b>. Der Key wird nur lokal gespeichert – nie im Code, nie an Dritte.
        </div>
        <div class="sp10"></div>
        <button class="btn" id="ob_save">Speichern &amp; los</button>
        <button class="btn ghost" id="ob_skip" style="margin-top:8px">Ohne Key starten</button>
      </div>
    </div>`;
  },
  wire() {
    const ms = $('#ob_model'); if (ms) ms.onchange = () => { $('#ob_cost').innerHTML = costHint(ms.value); };
    $('#ob_save').onclick = async () => {
      const key = ($('#ob_key').value || '').trim();
      if (key) await setMeta('apiKey', key);
      await setMeta('model', $('#ob_model').value || DEFAULT_MODEL);
      await setMeta('onboarded', true);
      await ctx.reloadTargets();
      toast(key ? 'Foto-Analyse aktiviert' : 'Los geht’s');
      ctx.go('today');
    };
    $('#ob_skip').onclick = async () => {
      await setMeta('model', $('#ob_model').value || DEFAULT_MODEL);
      await setMeta('onboarded', true);
      ctx.go('today');
    };
  }
};

const more = {
  view() {
    const item = (v, ic, label, sub) => `<button class="btn ghost" data-go="${v}" style="text-align:left;display:flex;align-items:center;gap:12px;margin-bottom:10px">
      <span style="font-size:20px">${ic}</span><span><span style="font-weight:800;display:block">${label}</span><span class="muted" style="font-size:12px;font-weight:400">${sub}</span></span></button>`;
    const warn = dbState.inMemory
      ? `<div class="card warnbox">Dauerhafte Speicherung ist hier nicht verfügbar – Daten bleiben nur für diese Sitzung. (${esc(dbState.reason || 'IndexedDB')})</div>` : '';
    return `<div class="datebar"><div class="dlabel">Mehr</div></div>
    ${warn}
    <div class="card">
      ${item('targets', '🎯', 'Tagesziele', 'kcal &amp; Makros, Protein-Fokus')}
      ${item('fav', '★', 'Favoriten', 'Stammprodukte verwalten')}
      ${item('settings', '🔑', 'Einstellungen', 'API-Key &amp; Modell für die Foto-Analyse')}
      ${item('backup', '💾', 'Backup', 'Export/Import &amp; v0-Migration')}
    </div>
    <div class="card">
      <h2 class="section" style="margin-top:0">Als App installieren</h2>
      <div class="muted" style="font-size:13px;line-height:1.5">Im Browser-Menü „Zum Startbildschirm hinzufügen" wählen – dann läuft Nährwerk im Vollbild, mit eigenem Icon und offline.</div>
    </div>
    <div class="card center">
      <div style="font-family:'Source Serif 4',serif;font-size:16px">Nährwerk</div>
      <div class="muted" style="font-size:12px">v1.0 · persönlich · dependency-frei &amp; offline-first</div>
    </div>`;
  },
  wire() { $$('[data-go]').forEach((b) => b.onclick = () => ctx.go(b.dataset.go)); }
};

const targets = {
  view() {
    const t = state.targets;
    return `<div class="datebar"><button class="navd" data-back aria-label="Zurück">‹</button><div class="dlabel">Tagesziele</div><span style="width:40px"></span></div>
    <div class="card">
      <div class="muted" style="font-size:12px;margin-bottom:8px">Für den Muskelaufbau zählt vor allem das Eiweiß-Ziel.</div>
      <div class="row">
        <div><label class="fld">kcal</label><input id="t_kcal" class="num" inputmode="numeric" value="${num(t.kcal)}"></div>
        <div><label class="fld">Eiweiß g</label><input id="t_protein" class="num" inputmode="numeric" value="${num(t.protein)}"></div>
      </div>
      <div class="row">
        <div><label class="fld">Kohlenh. g</label><input id="t_carbs" class="num" inputmode="numeric" value="${num(t.carbs)}"></div>
        <div><label class="fld">Fett g</label><input id="t_fat" class="num" inputmode="numeric" value="${num(t.fat)}"></div>
      </div>
      <div class="sp10"></div>
      <button class="btn" id="t_save">Ziele speichern</button>
    </div>`;
  },
  wire() {
    const back = $('[data-back]'); if (back) back.onclick = () => ctx.go('more');
    $('#t_save').onclick = async () => {
      const t = { kcal: num(pf($('#t_kcal').value)), protein: num(pf($('#t_protein').value)), carbs: num(pf($('#t_carbs').value)), fat: num(pf($('#t_fat').value)) };
      await setMeta('targets', t); state.targets = t; toast('Ziele gespeichert'); ctx.go('today');
    };
  }
};

const settings = {
  view() {
    const hasKey = !!state._keyMasked;
    return `<div class="datebar"><button class="navd" data-back aria-label="Zurück">‹</button><div class="dlabel">Einstellungen</div><span style="width:40px"></span></div>
    <div class="card">
      <h2 class="section" style="margin-top:0">Foto-Analyse</h2>
      <div class="${hasKey ? 'info' : 'warnbox'}" style="font-size:13px">${hasKey ? 'API-Key hinterlegt (' + esc(state._keyMasked) + ').' : 'Kein API-Key hinterlegt – Foto-Analyse ist deaktiviert.'}</div>
      <label class="fld">API-Key ${hasKey ? 'ersetzen' : 'eingeben'} (sk-ant-…)</label>
      <input id="se_key" type="password" placeholder="${hasKey ? 'leer lassen, um zu behalten' : 'sk-ant-…'}" autocomplete="off">
      <label class="fld">Modell</label>
      <select id="se_model">${modelOptions(state.model)}</select>
      <div class="muted" id="se_cost" style="font-size:12px;margin-top:6px">${costHint(state.model)}</div>
      <div class="warnbox" style="margin-top:10px;font-size:12px;line-height:1.45"><b>Tipp:</b> dedizierten, widerrufbaren Key verwenden und in der Anthropic-Console ein Ausgabelimit setzen. Key wird nur lokal gespeichert.</div>
      <div class="sp10"></div>
      <button class="btn" id="se_save">Speichern</button>
      ${hasKey ? '<button class="btn warn" id="se_clear" style="margin-top:8px">API-Key entfernen</button>' : ''}
    </div>
    <div class="card">
      <h2 class="section" style="margin-top:0">Daten</h2>
      <div class="muted" style="font-size:12px;margin-bottom:8px">Alle lokalen Daten dieser App unwiderruflich löschen.</div>
      <button class="btn warn" id="se_wipe">Alle Daten löschen</button>
    </div>`;
  },
  wire() {
    const back = $('[data-back]'); if (back) back.onclick = () => ctx.go('more');
    const ms = $('#se_model'); if (ms) ms.onchange = () => { $('#se_cost').innerHTML = costHint(ms.value); };
    $('#se_save').onclick = async () => {
      const k = ($('#se_key').value || '').trim();
      if (k) await setMeta('apiKey', k);
      await setMeta('model', $('#se_model').value || DEFAULT_MODEL);
      state.model = $('#se_model').value || DEFAULT_MODEL;
      await refreshKeyMask();
      toast('Einstellungen gespeichert'); ctx.rerender();
    };
    const clr = $('#se_clear'); if (clr) clr.onclick = async () => { await delMeta('apiKey'); await refreshKeyMask(); toast('API-Key entfernt'); ctx.rerender(); };
    $('#se_wipe').onclick = async () => {
      if (!window.confirm('Wirklich ALLE Daten (Einträge, Favoriten, Gewicht, Ziele, Key) löschen?')) return;
      await clearAll(); await ctx.reloadTargets(); await refreshKeyMask();
      toast('Alle Daten gelöscht'); ctx.go('today');
    };
  }
};

async function refreshKeyMask() {
  const k = await getMeta('apiKey');
  state._keyMasked = k ? ('••••' + String(k).slice(-4)) : '';
}

/* ---------- View-Registry ---------- */
const views = { today: diary, add, stats, weight, more, targets, settings, fav: favorites, backup, onboarding };

const NAV_KEY = { today: 'today', stats: 'stats', weight: 'weight', more: 'more', targets: 'more', settings: 'more', fav: 'more', backup: 'more' };

/* ---------- Render ---------- */
const inMemoryBanner = '<div class="card warnbox">Hinweis: Dauerhafte Speicherung ist hier nicht verfügbar – Einträge bleiben nur für diese Sitzung.</div>';

async function paint() {
  const v = views[state.view] || views.today;
  try { if (v.load) await v.load(ctx); } catch (e) { /* defensiv */ }
  let html;
  try { html = v.view(ctx); } catch (e) { html = '<div class="card warnbox">Render-Fehler: ' + esc(e.message || e) + '</div>'; }
  if (state.view === 'today' && dbState.inMemory) html = inMemoryBanner + html;
  const main = $('#main'); main.innerHTML = html;
  try { if (v.wire) v.wire(ctx); } catch (e) {}
  updateChrome();
}

function updateChrome() {
  const onb = state.view === 'onboarding';
  const header = $('#appHeader'), nav = $('#nav'), fab = $('#fab');
  header.style.display = onb ? 'none' : 'flex';
  nav.style.display = onb ? 'none' : 'flex';
  fab.style.display = (onb || state.view === 'add') ? 'none' : 'flex';
  const navKey = NAV_KEY[state.view] || '';
  $$('#nav button').forEach((b) => b.classList.toggle('active', b.dataset.v === navKey));
  $('#headerSub').textContent = dbState.inMemory ? 'persönlich · nur diese Sitzung' : 'persönlich';
}

function bindChrome() {
  $$('#nav button').forEach((b) => b.onclick = () => ctx.go(b.dataset.v));
  $('#fab').onclick = () => ctx.openAdd();
}

/* ---------- Service Worker ---------- */
function registerSW() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});
    });
  }
}

/* ---------- Init ---------- */
import { todayStr } from './ui.js';
async function init() {
  await ready;
  state.date = todayStr();
  await ctx.reloadTargets();
  await refreshKeyMask();
  const onboarded = await getMeta('onboarded', false);
  state.view = onboarded ? 'today' : 'onboarding';
  bindChrome();
  await paint();
  registerSW();
  if (dbState.inMemory) toast('Speicherung eingeschränkt – nur diese Sitzung.', 4000);
}
init();
