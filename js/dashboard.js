/* ============================================================
   dashboard.js — Tagesziele-Dashboard (§7.5), Protein-Fokus.
   Reine Render-Funktion; wird in der Heute-Ansicht verwendet.
   ============================================================ */
import { ring, esc, num, sumEntries, MEALS } from './ui.js';

const MEAL_GREENS = ['#2f7d54', '#4a9b6e', '#74b994', '#a9d3bd'];

/* entries: Liste des Tages, targets: {kcal,protein,carbs,fat} */
export function dashboardCard(entries, targets) {
  const tt = sumEntries(entries), tg = targets;
  const kpct = tg.kcal > 0 ? Math.min(tt.kcal / tg.kcal, 1) * 100 : 0;
  const krem = tg.kcal - tt.kcal;
  const pPct = tg.protein > 0 ? Math.round(tt.protein / tg.protein * 100) : 0;
  const pRem = Math.max(0, tg.protein - tt.protein);
  const proteinHit = tg.protein > 0 && tt.protein >= tg.protein;

  // Eiweiß-Verteilung über die Mahlzeiten
  const perMeal = MEALS.map((m) => sumEntries(entries.filter((e) => e.meal === m)).protein);
  const pTotal = perMeal.reduce((a, b) => a + b, 0);
  const split = pTotal > 0
    ? MEALS.map((m, i) => `<span style="width:${(perMeal[i] / pTotal * 100).toFixed(1)}%;background:${MEAL_GREENS[i]}"></span>`).join('')
    : '<span style="width:100%;background:var(--ring-bg)"></span>';
  const legend = MEALS.map((m, i) => `<span><i style="background:${MEAL_GREENS[i]}"></i>${esc(m.slice(0, 5))} ${num(perMeal[i])} g</span>`).join('');

  return `<div class="card kcal-hero">
    <div style="display:flex;justify-content:space-between;align-items:center">
      <div class="muted" style="font-weight:700;font-size:12px;letter-spacing:.02em">KALORIEN</div>
      ${proteinHit ? '<span class="pill">✓ Eiweiß-Ziel erreicht</span>' : ''}
    </div>
    <div style="margin-top:2px"><span class="big">${num(tt.kcal)}</span> <span class="muted num">/ ${num(tg.kcal)} kcal</span></div>
    <div class="bar"><span style="width:${kpct}%;${tt.kcal > tg.kcal ? 'background:var(--warn)' : ''}"></span></div>
    <div class="muted num" style="font-size:12px;margin-top:6px">${krem >= 0 ? num(krem) + ' kcal übrig' : num(-krem) + ' kcal über Ziel'}</div>

    <div class="metrics" style="margin-top:16px">
      ${ring('Eiweiß', tt.protein, tg.protein, 'var(--protein)', true)}
      ${ring('Kohlenh.', tt.carbs, tg.carbs, 'var(--carbs)')}
      ${ring('Fett', tt.fat, tg.fat, 'var(--fat)')}
    </div>

    <div style="margin-top:16px;padding-top:12px;border-top:1px solid var(--line)">
      <div style="display:flex;justify-content:space-between;align-items:baseline">
        <span style="font-weight:800;font-size:13px;color:var(--protein)">Eiweiß im Fokus</span>
        <span class="num" style="font-weight:600">${num(tt.protein)} / ${num(tg.protein)} g · ${pPct}%</span>
      </div>
      <div class="muted" style="font-size:12px;margin-top:2px">${pRem > 0 ? 'Noch ' + num(pRem) + ' g bis zum Ziel.' : 'Tagesziel erreicht – stark fürs Muskelwachstum.'}</div>
      <div class="protein-split">${split}</div>
      <div class="legend">${legend}</div>
    </div>
  </div>`;
}
