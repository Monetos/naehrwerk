/* ============================================================
   ui.js — gemeinsame Helfer, Konstanten, SVG-Charts, Formulare
   ============================================================ */

export const MEALS = ['Frühstück', 'Mittagessen', 'Abendessen', 'Snack'];
export const DEFAULT_TARGETS = { kcal: 2400, protein: 150, carbs: 250, fat: 70 };
export const MODELS = [
  { id: 'claude-haiku-4-5-20251001', label: 'Haiku 4.5 — schnell, ~½ Cent/Foto', cost: '~0,5 ct' },
  { id: 'claude-sonnet-4-6', label: 'Sonnet 4.6 — genauer, ~1–2 Cent/Foto', cost: '~1–2 ct' }
];
export const DEFAULT_MODEL = 'claude-haiku-4-5-20251001';

/* ---------- DOM ---------- */
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
export const el = (t) => document.createElement(t);
export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ---------- Zahlen ---------- */
export const num = (n) => Math.round(Number(n) || 0);
export const num1 = (n) => Math.round((Number(n) || 0) * 10) / 10;
export const pf = (v) => { const n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isNaN(n) ? 0 : n; };
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/* ---------- Datum ---------- */
export function todayStr(d = new Date()) {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
}
export function shift(s, days) {
  return todayStr(new Date(new Date(s + 'T00:00:00').getTime() + days * 864e5));
}
export function fmtDate(s) {
  const d = new Date(s + 'T00:00:00');
  if (s === todayStr()) return 'Heute';
  if (s === shift(todayStr(), -1)) return 'Gestern';
  return d.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
}
export function fmtShort(s) {
  return new Date(s + 'T00:00:00').toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
}
export function dayDiff(a, b) { return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 864e5); }
export function defaultMeal() {
  const h = new Date().getHours();
  return h < 11 ? MEALS[0] : h < 15 ? MEALS[1] : h < 19 ? MEALS[2] : MEALS[3];
}
/* Montag als Wochenstart */
export function weekStart(s) {
  const d = new Date(s + 'T00:00:00');
  const wd = (d.getDay() + 6) % 7; // Mo=0
  return shift(s, -wd);
}

/* ---------- Summen ---------- */
export function sumEntries(list) {
  return (list || []).reduce((a, e) => {
    a.kcal += e.kcal || 0; a.protein += e.protein || 0; a.carbs += e.carbs || 0; a.fat += e.fat || 0; return a;
  }, { kcal: 0, protein: 0, carbs: 0, fat: 0 });
}

/* ---------- Toast ---------- */
let toastT = null;
export function toast(msg, ms = 2200) {
  const t = $('#toast'); if (!t) return;
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms);
}

/* ============================================================
   SVG-Charts (handgezeichnet, keine Bibliothek)
   ============================================================ */

/* Ring (Makro/kcal) — wie v0 */
export function ring(label, val, target, colorVar, emphasize) {
  const r = 28, c = 2 * Math.PI * r;
  const pct = target > 0 ? Math.min(val / target, 1) : 0;
  const off = c * (1 - pct);
  const over = target > 0 && val > target;
  const sz = (r + 7) * 2;
  return `<div class="metric">
    <div class="ring-wrap" style="width:${sz}px;height:${sz}px">
      <svg width="${sz}" height="${sz}" viewBox="0 0 ${sz} ${sz}" role="img" aria-label="${esc(label)} ${num(val)} von ${num(target)}">
        <circle cx="${sz / 2}" cy="${sz / 2}" r="${r}" fill="none" stroke="var(--ring-bg)" stroke-width="6"/>
        <circle cx="${sz / 2}" cy="${sz / 2}" r="${r}" fill="none" stroke="${over ? 'var(--warn)' : colorVar}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 ${sz / 2} ${sz / 2})"/>
      </svg>
      <div class="ring-val"><span class="v" style="color:${over ? 'var(--warn)' : 'var(--ink)'}">${num(val)}</span><span class="t num">/${num(target)}</span></div>
    </div>
    <div class="lbl" style="${emphasize ? 'color:' + colorVar : ''}">${esc(label)}</div>
  </div>`;
}

/* Liniendiagramm.
   series: [{ pts:[[x,y],...], color, width, dash }]
   opts: { xMin,xMax,yMin,yMax, goal, goalColor, xticks:[{x,label}], height } */
export function lineChart(series, opts = {}) {
  const W = 320, H = opts.height || 150;
  const PL = 30, PR = 8, PT = 10, PB = 20;
  const iw = W - PL - PR, ih = H - PT - PB;
  let { xMin, xMax, yMin, yMax } = opts;
  const allY = series.flatMap((s) => s.pts.map((p) => p[1]));
  if (opts.goal != null) allY.push(opts.goal);
  if (yMin == null) yMin = Math.min(...allY);
  if (yMax == null) yMax = Math.max(...allY);
  if (!isFinite(yMin) || !isFinite(yMax)) { yMin = 0; yMax = 1; }
  if (yMin === yMax) { yMin -= 1; yMax += 1; }
  const allX = series.flatMap((s) => s.pts.map((p) => p[0]));
  if (xMin == null) xMin = Math.min(...allX);
  if (xMax == null) xMax = Math.max(...allX);
  if (xMin === xMax) { xMin -= 1; xMax += 1; }
  const X = (x) => PL + (xMax === xMin ? iw / 2 : ((x - xMin) / (xMax - xMin)) * iw);
  const Y = (y) => PT + (1 - (y - yMin) / (yMax - yMin)) * ih;

  let svg = `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Verlaufsdiagramm">`;
  // y-Gitter min/mid/max
  [yMin, (yMin + yMax) / 2, yMax].forEach((yv) => {
    const y = Y(yv);
    svg += `<line x1="${PL}" y1="${y.toFixed(1)}" x2="${W - PR}" y2="${y.toFixed(1)}" stroke="var(--line)" stroke-width="1"/>`;
    svg += `<text x="2" y="${(y + 3).toFixed(1)}" font-size="9" fill="var(--muted)" font-family="Fira Code,monospace">${num1(yv)}</text>`;
  });
  // goal
  if (opts.goal != null) {
    const gy = Y(opts.goal);
    svg += `<line x1="${PL}" y1="${gy.toFixed(1)}" x2="${W - PR}" y2="${gy.toFixed(1)}" stroke="${opts.goalColor || 'var(--accent)'}" stroke-width="1.5" stroke-dasharray="4 3"/>`;
  }
  // series
  series.forEach((s) => {
    if (!s.pts.length) return;
    const d = s.pts.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join(' ');
    svg += `<path d="${d}" fill="none" stroke="${s.color || 'var(--accent)'}" stroke-width="${s.width || 2}" stroke-linejoin="round" stroke-linecap="round"${s.dash ? ` stroke-dasharray="${s.dash}"` : ''}/>`;
    if (s.dots) s.pts.forEach((p) => { svg += `<circle cx="${X(p[0]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="2.6" fill="${s.color || 'var(--accent)'}"/>`; });
  });
  // x-ticks
  (opts.xticks || []).forEach((t) => {
    svg += `<text x="${X(t.x).toFixed(1)}" y="${H - 6}" font-size="9" fill="var(--muted)" font-family="Fira Code,monospace" text-anchor="middle">${esc(t.label)}</text>`;
  });
  svg += `</svg>`;
  return svg;
}

/* Balkendiagramm.
   values:[numbers], labels:[strings], target:number, opts:{ height, highlight:bool[], unit } */
export function barChart(values, labels, target, opts = {}) {
  const n = values.length;
  const W = 320, H = opts.height || 150;
  const PL = 6, PR = 6, PT = 12, PB = 18;
  const iw = W - PL - PR, ih = H - PT - PB;
  const maxV = Math.max(target || 0, ...values, 1) * 1.08;
  const slot = iw / n, bw = Math.min(slot * 0.62, 30);
  const Y = (v) => PT + (1 - v / maxV) * ih;
  let svg = `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Balkendiagramm">`;
  // target line
  if (target) {
    const ty = Y(target);
    svg += `<line x1="${PL}" y1="${ty.toFixed(1)}" x2="${W - PR}" y2="${ty.toFixed(1)}" stroke="var(--accent)" stroke-width="1.5" stroke-dasharray="4 3"/>`;
  }
  values.forEach((v, i) => {
    const cx = PL + slot * i + slot / 2;
    const h = Math.max(0, (v / maxV) * ih);
    const y = PT + ih - h;
    const over = target && v > target;
    const hl = opts.highlight && opts.highlight[i];
    const col = over ? 'var(--warn)' : (hl ? 'var(--accent)' : 'var(--ring-bg)');
    svg += `<rect x="${(cx - bw / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${col}"/>`;
    if (v > 0) svg += `<text x="${cx.toFixed(1)}" y="${(y - 3).toFixed(1)}" font-size="8.5" fill="var(--muted)" font-family="Fira Code,monospace" text-anchor="middle">${num(v)}</text>`;
    if (labels && labels[i]) svg += `<text x="${cx.toFixed(1)}" y="${H - 5}" font-size="9" fill="var(--muted)" font-family="Fira Code,monospace" text-anchor="middle">${esc(labels[i])}</text>`;
  });
  svg += `</svg>`;
  return svg;
}

/* ============================================================
   Nährwert-Formular (geteilt von Foto/Manuell/Barcode)
   ============================================================ */
const UNITS = ['g', 'ml', 'Stück', 'Portion'];
export function editFields(p, v) {
  v = v || {};
  return `<label class="fld">Bezeichnung</label>
  <input id="${p}_name" value="${esc(v.name || '')}" autocomplete="off">
  <div class="row">
    <div><label class="fld">Menge</label><input id="${p}_amount" class="num" inputmode="decimal" value="${v.amount != null ? num(v.amount) : ''}"></div>
    <div><label class="fld">Einheit</label><select id="${p}_unit">${UNITS.map((u) => `<option ${u === (v.unit || 'g') ? 'selected' : ''}>${u}</option>`).join('')}</select></div>
  </div>
  <div class="row">
    <div><label class="fld">kcal</label><input id="${p}_kcal" class="num" inputmode="numeric" value="${v.kcal != null ? num(v.kcal) : ''}"></div>
    <div><label class="fld">Eiweiß g</label><input id="${p}_protein" class="num" inputmode="decimal" value="${v.protein != null ? num(v.protein) : ''}"></div>
  </div>
  <div class="row">
    <div><label class="fld">Kohlenh. g</label><input id="${p}_carbs" class="num" inputmode="decimal" value="${v.carbs != null ? num(v.carbs) : ''}"></div>
    <div><label class="fld">Fett g</label><input id="${p}_fat" class="num" inputmode="decimal" value="${v.fat != null ? num(v.fat) : ''}"></div>
  </div>`;
}
export function readFields(p) {
  const a = pf($('#' + p + '_amount').value);
  return {
    name: ($('#' + p + '_name').value || '').trim() || 'Eintrag',
    amount: a ? a : null,
    unit: $('#' + p + '_unit').value,
    kcal: num(pf($('#' + p + '_kcal').value)),
    protein: num(pf($('#' + p + '_protein').value)),
    carbs: num(pf($('#' + p + '_carbs').value)),
    fat: num(pf($('#' + p + '_fat').value))
  };
}
