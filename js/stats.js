/* ============================================================
   stats.js — Wochen-/Verlaufsstatistik (§7.4)
   Wochenansicht: SVG-Balken Tages-kcal vs. Ziel, Durchschnitte
   (Eiweiß hervorgehoben), Woche ◀▶, Eiweiß-Ziel-Quote.
   Verlauf: Durchschnitts-kcal der letzten 8 Wochen.
   ============================================================ */
import { getEntriesRange } from './db.js';
import { barChart, esc, num, sumEntries, weekStart, shift, todayStr, fmtShort, dayDiff, $, $$ } from './ui.js';

const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

export async function load(ctx) {
  if (!ctx.state.statWeek) ctx.state.statWeek = weekStart(todayStr());
  const ws = ctx.state.statWeek, we = shift(ws, 6);
  const trendFrom = shift(ws, -49); // 7 vorherige Wochen + aktuelle = 8
  ctx.state.trendEntries = await getEntriesRange(trendFrom, we);
}

function dayTotals(entries, date) { return sumEntries(entries.filter((e) => e.date === date)); }

function weekAgg(entries, ws, targets) {
  const days = WD.map((_, i) => shift(ws, i));
  const tot = days.map((d) => dayTotals(entries, d));
  const withData = tot.filter((t) => t.kcal > 0);
  const n = withData.length || 1;
  const avg = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  withData.forEach((t) => { avg.kcal += t.kcal; avg.protein += t.protein; avg.carbs += t.carbs; avg.fat += t.fat; });
  Object.keys(avg).forEach((k) => avg[k] = Math.round(avg[k] / n));
  const proteinHits = tot.filter((t) => t.kcal > 0 && targets.protein > 0 && t.protein >= targets.protein).length;
  return { days, tot, withDataCount: withData.length, avg, proteinHits };
}

export function view(ctx) {
  const entries = ctx.state.trendEntries || [];
  const tg = ctx.state.targets;
  const ws = ctx.state.statWeek, we = shift(ws, 6);
  const wk = weekAgg(entries, ws, tg);
  const nextDisabled = ws >= weekStart(todayStr());

  const kcalVals = wk.tot.map((t) => t.kcal);
  const highlight = wk.tot.map((t) => t.kcal > 0);
  const bars = barChart(kcalVals, WD, tg.kcal, { highlight, height: 160 });

  // Verlauf: 8 Wochen
  const weeks = [];
  for (let i = 7; i >= 0; i--) {
    const w0 = shift(ws, -7 * i);
    const a = weekAgg(entries, w0, tg);
    weeks.push({ ws: w0, avgKcal: a.avg.kcal, hits: a.proteinHits, withData: a.withDataCount });
  }
  const trendVals = weeks.map((w) => w.avgKcal);
  const trendLabels = weeks.map((w) => fmtShort(w.ws).slice(0, 5));
  const trendBars = barChart(trendVals, trendLabels, tg.kcal, { highlight: weeks.map((w) => w.avgKcal > 0), height: 150 });
  const totHits = weeks.reduce((a, w) => a + w.hits, 0);
  const totDays = weeks.reduce((a, w) => a + w.withData, 0);
  const hitPct = totDays ? Math.round(totHits / totDays * 100) : 0;

  return `<div class="datebar">
    <button class="navd" data-w="-1" aria-label="Vorherige Woche">‹</button>
    <div class="dlabel" style="font-size:16px">${esc(fmtShort(ws))} – ${esc(fmtShort(we))}</div>
    <button class="navd" data-w="1" aria-label="Nächste Woche" ${nextDisabled ? 'disabled' : ''}>›</button>
  </div>

  <div class="card">
    <h2 class="section" style="margin-top:0">Kalorien pro Tag</h2>
    ${bars}
    <div class="chartcap"><span>gestrichelt = Ziel ${num(tg.kcal)} kcal</span><span>${wk.withDataCount}/7 Tage erfasst</span></div>
  </div>

  <div class="card">
    <h2 class="section" style="margin-top:0">Wochendurchschnitt</h2>
    <div class="muted" style="font-size:12px;margin-bottom:6px">Mittel über Tage mit Einträgen.</div>
    <div class="statline" style="border-top:none"><span style="font-weight:800;color:var(--protein)">Eiweiß</span><span class="k" style="color:var(--protein)">${num(wk.avg.protein)} / ${num(tg.protein)} g</span></div>
    <div class="statline"><span>Kalorien</span><span class="k">${num(wk.avg.kcal)} / ${num(tg.kcal)} kcal</span></div>
    <div class="statline"><span>Kohlenhydrate</span><span class="k">${num(wk.avg.carbs)} / ${num(tg.carbs)} g</span></div>
    <div class="statline"><span>Fett</span><span class="k">${num(wk.avg.fat)} / ${num(tg.fat)} g</span></div>
    <div class="info" style="margin-top:12px">An <b>${wk.proteinHits} von 7</b> Tagen hast du dein Eiweiß-Ziel erreicht.</div>
  </div>

  <div class="card">
    <h2 class="section" style="margin-top:0">Verlauf · 8 Wochen</h2>
    <div class="muted" style="font-size:12px;margin-bottom:6px">Durchschnittliche Kalorien je Woche.</div>
    ${trendBars}
    <div class="info" style="margin-top:10px">Eiweiß-Ziel-Quote der letzten 8 Wochen: <b>${hitPct}%</b> der erfassten Tage.</div>
  </div>`;
}

export function wire(ctx) {
  $$('[data-w]').forEach((b) => { if (!b.disabled) b.onclick = () => ctx.go('stats', { statWeek: shift(ctx.state.statWeek, 7 * Number(b.dataset.w)) }); });
}
