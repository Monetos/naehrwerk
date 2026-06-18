# Nährwerk — persönliche PWA (Stufe 2)

Eigenständige, offline-fähige, auf dem Android-Homescreen installierbare Progressive Web App
für persönliches Ernährungs- und Nährwert-Tracking mit Claude-Foto-Analyse, Barcode-Scan,
Gewichts-Tracking und Statistik. Gebaut aus dem v0-Prototyp `naehrwerk.html` gemäß
`naehrwerk-cowork-brief.md`. Kein Framework, kein Bundler, keine CDN-Abhängigkeit zur Laufzeit.

## Schnellstart (lokal)

ES-Module brauchen einen http-Server (kein `file://`):

```bash
cd naehrwerk
python3 -m http.server 8080
# Browser: http://localhost:8080
```

Beim ersten Start führt das Onboarding durch die optionale Foto-Analyse:
einen eigenen Anthropic-API-Key eingeben (oder „Ohne Key starten"). Der Key wird
**nur lokal** (IndexedDB) gespeichert, nie im Code. Modell wählbar
(Default Haiku 4.5 ≈ ½ ct/Foto, Option Sonnet 4.6 ≈ 1–2 ct/Foto).

> Sicherheitshinweis: dedizierten, jederzeit widerrufbaren Key verwenden und in der
> Anthropic-Console ein **Ausgabelimit** setzen.

## Deployment auf GitHub Pages

Den Inhalt des Ordners `naehrwerk/` in ein Repo legen (oder als `/docs`-Ordner) und Pages
aktivieren. Alle Pfade sind relativ (`./`), läuft daher auch unter `username.github.io/repo/`.
PWA/Service-Worker brauchen HTTPS — GitHub Pages liefert das automatisch.
Auf dem Handy: Chrome-Menü ▸ „Zum Startbildschirm hinzufügen".

## Projektstruktur

```
naehrwerk/
  index.html            App-Shell
  manifest.webmanifest  PWA-Manifest (standalone, Icons 192/512)
  sw.js                 Service Worker (App-Shell cache-first; api/OFF network-first)
  css/styles.css        Designsystem + selbst gehostete @font-face
  js/
    app.js        Routing, Init, Bottom-Nav, FAB, Onboarding, Einstellungen
    db.js         IndexedDB-Wrapper + Stores (In-Memory-Fallback)
    api.js        Claude-Call (Key + dangerous-direct-browser-access-Header), Prompt, Parse
    image.js      Bild-Pipeline (3-fach abgesichert, 1:1 aus v0) + Selbsttest
    ui.js         gemeinsame Helfer, SVG-Ring/Linien-/Balken-Charts, Formulare
    diary.js      Heute: Mahlzeiten, Tagesnavigation
    dashboard.js  Tagesziele-Dashboard (Protein-Fokus, Verteilung über Mahlzeiten)
    add.js        Hinzufügen: Foto · Barcode · Manuell · Favorit
    favorites.js  Stammprodukte (CRUD) + Schnell-Eintrag
    barcode.js    BarcodeDetector + Open Food Facts (+ Produkt-Cache)
    weight.js     Gewichts-Tracking + SVG-Linienchart (7-Tage-Mittel, Ziel)
    stats.js      Wochen-/Verlaufsstatistik (SVG-Balken)
    backup.js     Export/Import + v0-Migration
  assets/
    icon-192.png  icon-512.png
    fonts/        Source Serif 4 / Nunito Sans / Fira Code (woff2, selbst gehostet)
  test/
    run.mjs       Playwright-Abnahmetests (§10)
    shots.mjs     visuelle Smoke-Screenshots (optional)
    imgs/         Beispiel-Lebensmittelfotos (JPG/PNG/WEBP/groß)
```

## Tests

```bash
cd naehrwerk
npm install            # installiert playwright (devDependency)
npx playwright install chromium
npm test               # node test/run.mjs
```

Abgedeckt (alle grün):

1. **Bild-Pipeline** `fileToImage` mit JPG/PNG/WEBP/groß — im normalen **und** im
   `sandbox="allow-scripts"`-iframe (opaque origin). Beide liefern Daten.
2. **Foto-Flow** mit gemockter `/v1/messages` → Upload → Prüf-Formular → Tagebucheintrag.
3. **Barcode** mit gemocktem Open Food Facts → Lookup → korrekt skalierter Eintrag.
4. **Persistenz** über Reload (IndexedDB).
5. **Selbsttest-Button** meldet „Pipeline OK".

## Datenmodell (IndexedDB)

`meta` (apiKey, model, targets, profile), `entries` (Index `date`), `favorites`,
`weights` (Key `date`, überschreibbar), `products` (OFF-Cache, Key `barcode`).

## Migration aus v0

Backup ▸ Importieren akzeptiert sowohl neue v2-Backups als auch v0-Exporte
(`{app, version:1, targets, favorites, diary:{…}}`). Bestehende v0-Daten gehen nicht verloren.

## Definition of Done

- [x] PWA installierbar (Manifest + SW), Homescreen-Icon, Vollbild
- [x] Offline: Loggen, Manuell, Favoriten, Statistik, Gewicht ohne Netz
- [x] Key-Onboarding + Modellwahl + Kosten-Hinweis; Key nur lokal
- [x] Foto-Analyse mit eigenem Key + Header; Prüf-Formular vor dem Speichern
- [x] Bild-Pipeline = getestete 3-Methoden-Variante (kein Blob-URL/`<img>`)
- [x] Barcode-Scan + OFF-Lookup + Produkt-Cache
- [x] Gewichts-Tracking mit SVG-Chart; Wochen-/Verlaufsstatistik; Protein-Dashboard
- [x] Backup-Export/-Import inkl. v0-Migration
- [x] Designsystem aus v0; kein Schul-Branding; dependency-frei/offline-first
- [x] Playwright-Tests grün; Selbsttest vorhanden

---
Nährwerk · persönlich
