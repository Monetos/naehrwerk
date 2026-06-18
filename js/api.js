/* ============================================================
   api.js — Direkter Claude-Aufruf aus dem Browser (§3.1, §6)
   Key + Modell stammen aus IndexedDB (meta), nie aus dem Code.
   ============================================================ */
import { getMeta } from './db.js';
import { DEFAULT_MODEL } from './ui.js';

const ENDPOINT = 'https://api.anthropic.com/v1/messages';

const SYSTEM = 'Du bist ein präziser Ernährungsanalyse-Assistent. Antworte ausschließlich mit gültigem JSON nach dem vorgegebenen Schema – ohne Markdown, ohne Code-Fences, ohne weiteren Text.';
const SCHEMA = '{"gericht":"string","items":[{"name":"string","menge_g":0,"kcal":0,"eiweiss_g":0,"kohlenhydrate_g":0,"fett_g":0}],"summe":{"kcal":0,"eiweiss_g":0,"kohlenhydrate_g":0,"fett_g":0},"konfidenz":"niedrig|mittel|hoch","annahmen":"string"}';

export function buildUserText(zusatz) {
  return 'Analysiere die Mahlzeit auf dem Foto und schätze die Nährwerte realistisch (ganze Zahlen). '
    + 'Wenn die Portionsgröße unklar ist, nimm eine typische Portion an und beschreibe die Annahme im Feld "annahmen".'
    + (zusatz ? (' Zusätzliche Angaben: ' + zusatz + '.') : '')
    + ' Antworte NUR mit JSON exakt nach diesem Schema: ' + SCHEMA;
}

/* Robustes Parsen: Text-Blöcke joinen, erstes { bis letztes } ausschneiden. */
export function parseClaudeJson(data) {
  let t = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
  const a = t.indexOf('{'), z = t.lastIndexOf('}');
  if (a >= 0 && z > a) t = t.slice(a, z + 1);
  const r = JSON.parse(t);
  return normalize(r);
}

export function normalize(r) {
  r = r || {};
  if (!Array.isArray(r.items)) r.items = [];
  r.summe = r.summe || {};
  if (!r.konfidenz) r.konfidenz = 'mittel';
  const tg = r.items.reduce((s, i) => s + (Number(i.menge_g) || 0), 0);
  r._amount = tg || null;
  return r;
}

export async function hasKey() { return !!(await getMeta('apiKey')); }

/* Wirft Error mit .code: NO_KEY | BAD_KEY | RATE | HTTP | PARSE | NETWORK */
export async function analyzePhoto(b64, mime, zusatz) {
  const apiKey = await getMeta('apiKey');
  const model = (await getMeta('model')) || DEFAULT_MODEL;
  if (!apiKey) { const e = new Error('Kein API-Key hinterlegt. Bitte in den Einstellungen einrichten.'); e.code = 'NO_KEY'; throw e; }

  let res;
  try {
    res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model,
        max_tokens: 1024,
        system: SYSTEM,
        messages: [{
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: mime || 'image/jpeg', data: b64 } },
            { type: 'text', text: buildUserText(zusatz) }
          ]
        }]
      })
    });
  } catch (e) {
    const err = new Error('Netzwerkfehler – bist du online? Foto-Analyse braucht Internet.'); err.code = 'NETWORK'; throw err;
  }

  if (!res.ok) {
    let detail = '';
    try { const j = await res.json(); detail = (j && j.error && j.error.message) || ''; } catch (_) {}
    let err;
    if (res.status === 401) { err = new Error('API-Key abgelehnt – bitte Key prüfen.'); err.code = 'BAD_KEY'; }
    else if (res.status === 429) { err = new Error('Limit oder Rate erreicht (429). Später erneut versuchen oder Ausgabelimit prüfen.'); err.code = 'RATE'; }
    else { err = new Error('Serverfehler HTTP ' + res.status + (detail ? ' – ' + detail : '')); err.code = 'HTTP'; }
    err.status = res.status; throw err;
  }

  let data;
  try { data = await res.json(); } catch (e) { const err = new Error('Antwort unlesbar.'); err.code = 'PARSE'; throw err; }
  try { return parseClaudeJson(data); }
  catch (e) { const err = new Error('Antwort war kein gültiges JSON. Bitte erneut versuchen oder manuell eintragen.'); err.code = 'PARSE'; throw err; }
}
