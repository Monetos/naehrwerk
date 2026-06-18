/* ============================================================
   image.js — Bild-Pipeline (1:1 aus v0, §3.2)
   Dreifach abgesichert: createImageBitmap -> FileReader -> arrayBuffer.
   Bewusst dependency-frei gehalten, damit der Selbsttest/Playwright die
   Funktion auch in einem opaque-origin <iframe sandbox="allow-scripts">
   als klassisches Script ausführen kann.
   ============================================================ */

export function cleanMime(file) {
  const m = (file && file.type) || 'image/jpeg';
  return /^image\/(jpeg|png|gif|webp)$/.test(m) ? m : 'image/jpeg';
}
export function errStr(e) {
  return ((e && e.name) ? e.name + ': ' : '') + String(e && e.message || e).slice(0, 90);
}

/* Liefert {data, mime, via}. Drei unabhängige Wege, jeder gekapselt; bei
   Totalausfall wirft die Funktion einen Fehler mit Diagnose. */
export async function fileToImage(file) {
  const diag = [];
  // 1) createImageBitmap -> Canvas -> JPEG (verkleinert = kleinste Anfrage)
  try {
    if (typeof createImageBitmap === 'function') {
      const bmp = await createImageBitmap(file);
      const max = 1100, w = bmp.width, h = bmp.height, s = Math.min(1, max / Math.max(w, h));
      const cw = Math.max(1, Math.round(w * s)), ch = Math.max(1, Math.round(h * s));
      const c = document.createElement('canvas'); c.width = cw; c.height = ch;
      const ctx = c.getContext('2d'); ctx.drawImage(bmp, 0, 0, cw, ch); if (bmp.close) bmp.close();
      const data = c.toDataURL('image/jpeg', 0.82).split(',')[1];
      if (data && data.length > 50) return { data, mime: 'image/jpeg', via: 'bitmap' };
      diag.push('bitmap:leer');
    } else diag.push('bitmap:n/a');
  } catch (e) { diag.push('bitmap:' + errStr(e)); }
  // 2) FileReader.readAsDataURL (Originalbytes)
  try {
    const dataURL = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result || '')); fr.onerror = () => rej(fr.error || new Error('onerror')); fr.readAsDataURL(file); });
    const i = dataURL.indexOf(','), b = i >= 0 ? dataURL.slice(i + 1) : dataURL;
    if (b && b.length > 50) return { data: b, mime: cleanMime(file), via: 'reader' };
    diag.push('reader:leer');
  } catch (e) { diag.push('reader:' + errStr(e)); }
  // 3) arrayBuffer -> btoa (Originalbytes, letzter Ausweg)
  try {
    const buf = file.arrayBuffer ? await file.arrayBuffer() : await new Response(file).arrayBuffer();
    const bytes = new Uint8Array(buf); let bin = ''; const CH = 0x8000;
    for (let i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    const b = btoa(bin);
    if (b && b.length > 50) return { data: b, mime: cleanMime(file), via: 'buffer' };
    diag.push('buffer:leer');
  } catch (e) { diag.push('buffer:' + errStr(e)); }
  const err = new Error(diag.join(' | ')); err._diag = diag; throw err;
}

/* 2x2-PNG als eingebettetes Testbild (unabhängig von Kamera/Datei). */
export const TEST_PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGM8EaDBwMDAxMDAwMDAAAAPygFEiUmOcwAAAABJRU5ErkJggg==';
export function b64ToFile(b64, type, name) {
  const bin = atob(b64); const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new File([arr], name || 'img', { type: type || 'image/png' });
}

/* Selbsttest: prüft Umgebung + Pipeline ohne Kamera. Liefert {env, result, ok}. */
export async function selfTest() {
  const env = [
    'createImageBitmap=' + (typeof createImageBitmap === 'function'),
    'FileReader=' + (typeof FileReader === 'function'),
    'Blob.arrayBuffer=' + (typeof Blob !== 'undefined' && !!Blob.prototype && typeof Blob.prototype.arrayBuffer === 'function'),
    'btoa=' + (typeof btoa === 'function'),
    'fetch=' + (typeof fetch === 'function'),
    'BarcodeDetector=' + ('BarcodeDetector' in (typeof window !== 'undefined' ? window : {})),
    'indexedDB=' + (typeof indexedDB !== 'undefined')
  ].join(' · ');
  let result, ok = false;
  try {
    const r = await fileToImage(b64ToFile(TEST_PNG_B64, 'image/png', 't.png'));
    result = 'Pipeline OK (via ' + r.via + ', mime=' + r.mime + ', ' + r.data.length + ' Zeichen)'; ok = true;
  } catch (e) { result = 'Pipeline FEHLER: ' + (e && e.message || e); }
  return { env, result, ok };
}
