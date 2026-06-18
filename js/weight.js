/* ============================================================
   weight.js — Gewichts-/Fortschritts-Tracking (§7.3)
   Ein Wert pro Tag (überschreibbar), SVG-Linienchart, optionales
   7-Tage-Mittel, aktuelles Gewicht, eigenes Ziel, wöchentl. Veränderung.
   Neutral gehalten – nur eigene Daten und das eigene Ziel.
   ============================================================ */
import { getWeights, putWeight, deleteWeight, getMeta, setMeta } from './db.js';
import { lineChart, esc, num, num1, pf, todayStr, fmtShort, dayDiff, shift, $, $$, toast } from './ui.js';

export async function load(ctx) {
  ctx.state.weights = await getWeights();
  ctx.state.profile = await getMeta('profile', {});
}

function movingAvg(weights) {
  // echtes 7-Tage-Mittel (kalenderbasiert)
  return weights.map((w, i) => {
    const lo = shift(w.date, -6);
    const win = weights.filter((x) => x.date >= lo && x.date <= w.date);
    const avg = win.reduce((a, x) => a + x.kg, 0) / win.length;
    return [dayDiff(weights[0].date, w.date), avg];
  });
}

function weekChange(weights) {
  if (weights.length < 2) return null;
  const last = weights[weights.length - 1];
  const target = shift(last.date, -7);
  let prev = null;
  for (const w of weights) { if (w.date <= target) prev = w; }
  if (!prev) prev = weights[0];
  const days = dayDiff(prev.date, last.date) || 1;
  return (last.kg - prev.kg) * (7 / days); // auf 7 Tage normiert
}

export function view(ctx) {
  const weights = ctx.state.weights || [];
  const profile = ctx.state.profile || {};
  const goal = profile.goalWeightKg != null ? Number(profile.goalWeightKg) : null;
  const today = todayStr();
  const todayVal = (weights.find((w) => w.date === today) || {}).kg;
  const current = weights.length ? weights[weights.length - 1].kg : null;
  const wc = weekChange(weights);

  let chart = '<div class="muted center" style="font-size:13px;padding:20px 0">Noch keine Gewichtsdaten. Trag dein erstes Gewicht ein.</div>';
  if (weights.length) {
    const raw = weights.map((w) => [dayDiff(weights[0].date, w.date), w.kg]);
    const series = [{ pts: raw, color: 'var(--accent)', width: 2, dots: weights.length <= 30 }];
    if (weights.length >= 4) series.push({ pts: movingAvg(weights), color: 'var(--muted)', width: 1.5, dash: '3 3' });
    const xticks = [{ x: 0, label: fmtShort(weights[0].date) }];
    if (weights.length > 1) xticks.push({ x: dayDiff(weights[0].date, weights[weights.length - 1].date), label: fmtShort(weights[weights.length - 1].date) });
    chart = lineChart(series, { goal, goalColor: 'var(--accent-ink)', xticks, height: 160 });
  }

  const kpis = `<div class="kpi">
    <div><div class="n">${current != null ? num1(current) : '–'}</div><div class="l">aktuell (kg)</div></div>
    <div><div class="n">${goal != null ? num1(goal) : '–'}</div><div class="l">Ziel (kg)</div></div>
    <div><div class="n">${wc != null ? (wc >= 0 ? '+' : '') + num1(wc) : '–'}</div><div class="l">Δ / Woche</div></div>
  </div>`;

  return `<div class="datebar"><div class="dlabel">Gewicht</div></div>

  <div class="card">
    <label class="fld">Gewicht heute (kg)</label>
    <div class="row">
      <div style="flex:2"><input id="w_kg" class="num" inputmode="decimal" value="${todayVal != null ? num1(todayVal) : ''}" placeholder="z. B. 78,5"></div>
      <div style="flex:1"><button class="btn" id="w_save">Speichern</button></div>
    </div>
    <div class="muted" style="font-size:11px;margin-top:6px">Ein Wert pro Tag – erneutes Speichern überschreibt den heutigen Eintrag.</div>
  </div>

  <div class="card">
    <h2 class="section" style="margin-top:0">Verlauf</h2>
    ${kpis}
    <div style="height:10px"></div>
    ${chart}
    ${weights.length >= 4 ? '<div class="legend"><span><i style="background:var(--accent)"></i>Gewicht</span><span><i style="background:var(--muted)"></i>7-Tage-Mittel</span>' + (goal != null ? '<span><i style="background:var(--accent-ink)"></i>Ziel</span>' : '') + '</span></div>' : ''}
  </div>

  <div class="card">
    <h2 class="section" style="margin-top:0">Ziel &amp; Profil</h2>
    <div class="row">
      <div><label class="fld">Zielgewicht (kg)</label><input id="w_goal" class="num" inputmode="decimal" value="${goal != null ? num1(goal) : ''}" placeholder="z. B. 75"></div>
      <div><label class="fld">Größe (cm, optional)</label><input id="w_height" class="num" inputmode="numeric" value="${profile.heightCm != null ? num(profile.heightCm) : ''}" placeholder="z. B. 180"></div>
    </div>
    <div class="sp10"></div>
    <button class="btn sec" id="w_savegoal">Ziel speichern</button>
  </div>

  ${weights.length ? `<div class="card">
    <h2 class="section" style="margin-top:0">Einträge</h2>
    ${weights.slice().reverse().slice(0, 14).map((w) => `<div class="statline"><span>${esc(fmtShort(w.date))}</span><span><span class="k">${num1(w.kg)} kg</span> <button class="del" data-delw="${esc(w.date)}" aria-label="Löschen">✕</button></span></div>`).join('')}
  </div>` : ''}`;
}

export function wire(ctx) {
  const save = $('#w_save');
  if (save) save.onclick = async () => {
    const kg = pf($('#w_kg').value);
    if (!kg) { toast('Bitte Gewicht eingeben'); return; }
    await putWeight({ date: todayStr(), kg, ts: Date.now() });
    toast('Gewicht gespeichert'); ctx.rerender();
  };
  const sg = $('#w_savegoal');
  if (sg) sg.onclick = async () => {
    const profile = { ...(ctx.state.profile || {}) };
    const g = pf($('#w_goal').value), h = pf($('#w_height').value);
    profile.goalWeightKg = g || null; profile.heightCm = h || null;
    await setMeta('profile', profile); toast('Ziel gespeichert'); ctx.rerender();
  };
  $$('[data-delw]').forEach((b) => b.onclick = async () => { await deleteWeight(b.dataset.delw); toast('Eintrag gelöscht'); ctx.rerender(); });
}
