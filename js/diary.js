/* ============================================================
   diary.js — Heute-Ansicht: Dashboard + Mahlzeiten + Tagesnav
   ============================================================ */
import { getEntriesByDate, deleteEntry } from './db.js';
import { dashboardCard } from './dashboard.js';
import { MEALS, esc, num, sumEntries, fmtDate, shift, todayStr, $$, toast } from './ui.js';

const SRC_ICON = { foto: ' · 📷', favorit: ' · ★', barcode: ' · ▮', manuell: '' };

export async function load(ctx) {
  ctx.state.dayEntries = await getEntriesByDate(ctx.state.date);
}

function mealBlock(m, entries) {
  const es = entries.filter((e) => e.meal === m);
  const st = es.reduce((a, e) => a + (e.kcal || 0), 0);
  const rows = es.map((e) => `<div class="entry">
    <div style="min-width:0">
      <div class="e-name">${esc(e.name)}</div>
      <div class="e-meta">${e.amount ? num(e.amount) + ' ' + esc(e.unit || 'g') + ' · ' : ''}E ${num(e.protein)} · K ${num(e.carbs)} · F ${num(e.fat)}${SRC_ICON[e.source] || ''}</div>
    </div>
    <div style="display:flex;align-items:center;gap:4px">
      <span class="e-k">${num(e.kcal)}</span>
      <button class="del" data-del="${esc(e.id)}" title="Löschen" aria-label="Eintrag löschen">✕</button>
    </div>
  </div>`).join('');
  return `<div class="card">
    <div class="meal-head">
      <div><span class="name">${m}</span>${st ? `<span class="sub num">${num(st)} kcal</span>` : ''}</div>
      <button class="add-mini" data-meal="${m}" aria-label="Zu ${m} hinzufügen">＋</button>
    </div>
    ${rows || '<div class="muted" style="font-size:13px;padding:4px 0 0">Noch nichts eingetragen.</div>'}
  </div>`;
}

export function view(ctx) {
  const { date, dayEntries, targets } = ctx.state;
  const nextDisabled = date >= todayStr();
  return `<div class="datebar">
    <button class="navd" data-nav="-1" aria-label="Vorheriger Tag">‹</button>
    <div class="dlabel">${esc(fmtDate(date))}</div>
    <button class="navd" data-nav="1" aria-label="Nächster Tag" ${nextDisabled ? 'disabled' : ''}>›</button>
  </div>
  ${dashboardCard(dayEntries, targets)}
  <h2 class="section">Mahlzeiten</h2>
  ${MEALS.map((m) => mealBlock(m, dayEntries)).join('')}`;
}

export function wire(ctx) {
  $$('.navd').forEach((b) => { if (!b.disabled) b.onclick = () => ctx.go('today', { date: shift(ctx.state.date, Number(b.dataset.nav)) }); });
  $$('.add-mini').forEach((b) => b.onclick = () => ctx.openAdd(b.dataset.meal));
  $$('[data-del]').forEach((b) => b.onclick = async () => {
    await deleteEntry(b.dataset.del); toast('Eintrag gelöscht'); ctx.rerender();
  });
}
