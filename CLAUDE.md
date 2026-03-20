# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Projekt

**ferieninfo** schätzt das Besucheraufkommen an Freizeitzielen basierend auf Schulferien und Feiertagen im Umkreis. Nutzer wählen Ort, Datum und Radius; die App berechnet einen Score (0–100 %) aus dem Anteil der Bevölkerung im Umkreis, der gerade Ferien oder Feiertag hat.

**Geografischer Scope:** Deutschland, Österreich, Schweiz, Niederlande, Belgien, Luxemburg.

## Entwicklungsbefehle

```bash
npm run dev            # Entwicklungsserver (http://localhost:5173)
npm run build          # Produktions-Build
npm run preview        # Build lokal testen
npm run check          # TypeScript + Svelte-Typen prüfen (einmalig)
npm run check:watch    # TypeScript + Svelte-Typen prüfen (watch)
```

### Erstmaliges Setup (leeres Repo)

```bash
npx sv@0.12.5 create --template minimal --types ts --install npm .
npm install bits-ui lucide-svelte leaflet
npm install -D @types/leaflet @tailwindcss/vite @tailwindcss/postcss tailwindcss
```

## Architektur

### Zwei Hauptansichten (Tab-Leiste in `+page.svelte`)

| Tab | Komponente | Beschreibung |
|-----|-----------|--------------|
| Karte & Score | `SearchPanel.svelte` + `Map.svelte` | Ort/Attraktion suchen, Radius, Score berechnen |
| Länder-Kalender | `CalendarView.svelte` | Feiertage/Ferien je Land und Region vergleichen |

Datum und gewählter Kartenort (`searchStore.location`) sind global und werden **in beiden Ansichten synchron gehalten**.

### Datenschicht

`src/lib/data/regions.json` — Herzstück: 65+ Regionen (16 DE-Bundesländer, 9 AT, 26 CH-Kantone, 12 NL-Provinzen, BE+LU national) mit Einwohnerzahl, Zentroid-Koordinaten und ISO-3166-2-Codes. NL-Provinzen haben zusätzlich `holidaySubdivisionCode` ("NL-NO"/"NL-MI"/"NL-ZU") für die OpenHolidays API.

`src/lib/utils/geo.ts` — `haversineDistance()`, `filterRegionsByRadius()`, `isWeekend()`.

`src/lib/utils/score.ts` — Score-Algorithmus mit 4 Demographieprofilen:
- **Allgemein**: schoolWeight=0.7, weekendBonus=+20
- **Familien**: schoolWeight=1.0, weekendBonus=+20
- **Berufstätige**: schoolWeight=0.1, weekendBonus=+30
- **Senioren**: schoolWeight=0.15, weekendBonus=+10
- `rawScore = populationOnHoliday / totalPopulation × 100`, dann Wochenend-Bonus, max. 100

`src/lib/stores/search.ts` — Svelte `writable`-Store (`SearchState`):
```typescript
{ location, date, radiusKm, rawRegions, excludedRegions, isLoading, error, searchMode }
```
`result: ScoreResult` ist **nicht** im Store, sondern wird in `+page.svelte` als `$derived` aus `rawRegions.filter(excludedRegions)` berechnet. So reagiert der Score live auf Region-Toggles ohne API-Call.

### API-Routen (SvelteKit Server Routes)

| Route | Zweck | Externe API |
|-------|-------|-------------|
| `GET /api/geocode?q=&mode=` | Ortssuche → Koordinaten + OSM-Typ | Nominatim (OSM) |
| `GET /api/geocode/reverse?lat=&lon=` | Koordinaten → Ortsname | Nominatim (OSM) |
| `GET /api/regions?lat=&lon=&radius=` | Regionen im Radius | — (intern) |
| `POST /api/holidays` | Ferien-/Feiertagsstatus | OpenHolidays API |

**OpenHolidays API:** `https://openholidaysapi.org` — kostenlos, kein API-Key. Pro Land 2 Requests (SchoolHolidays + PublicHolidays), dann serverseitig nach Region filtern.

**Subdivision-Matching (wichtig!):** Die API liefert für einige Länder (v.a. CH) nur Bezirks-Codes (`CH-AG-BA-BL`), nicht den Kantonscode direkt. Der Match prüft daher: `s.code === subdivisionCode || s.code.startsWith(subdivisionCode + '-')`.

**NL-Sonderfall:** Schulferien nach 3 Regionen (NL-NO/NL-MI/NL-ZU), Mapping via `holidaySubdivisionCode`.

**BE/LU:** Keine Subdivisions → immer ohne `subdivisionCode` abfragen.

### Frontend-Komponenten

**`+page.svelte`** — Tab-Leiste (Karte & Score | Länder-Kalender), berechnet `result: ScoreResult` als `$derived`, leitet `onmove`-Callback an Map weiter für Drag & Drop.

**`SearchPanel.svelte`** — Two-Zone-Layout (Header+Controls fix, Ergebnisse scrollbar). Suchmodus-Toggle (Ort/Region ↔ Attraktion/POI). Ergebnisse: ScoreGauge, Demographiebalken, Region-Checkboxen zum Live-Filtern.

**`Map.svelte`** — Leaflet SSR-Problem: immer via `onMount` + dynamischem `import('leaflet')`. Der Zentrumsmarker ist **draggable**, Klick auf Karte setzt neuen Punkt → `onmove(lat, lon)` Callback → Reverse-Geocoding. Re-Zentrierung nur wenn Distanz > 10 km oder Radius geändert.

**`CalendarView.svelte`** — Länder per Drag & Drop sortieren und aus-/einblenden. Datum aus `searchStore` (synchron). Entfernungen vom Kartenort, Bevölkerungszahlen, Filter "ohne Feiertag ausblenden".

**`ScoreGauge.svelte`** — SVG-Halbkreis via `stroke-dashoffset` mit CSS-Transition.

### Design-System

- Primärfarbe: `teal-600` / `teal-700`
- Tailwind v4 (kein `tailwind.config.js`, Theme via `@theme {}` in `app.css`)
- Cards: `rounded-2xl border border-slate-100 shadow-sm`
- Score-Farben: grün (≤20) → hellgrün (≤40) → gelb (≤60) → orange (≤80) → rot (>80)
- Ferien-Badges: blau=Schulferien, lila=Feiertag, orange=beides, grau=keins
- Schrift: Inter (Google Fonts)

## Wichtige Konventionen

- `regions.json` ist die einzige Datenquelle für Bevölkerung/Regionen
- Centroid-Näherung für Radius-Berechnung ist bewusste Vereinfachung (im UI kommuniziert)
- Svelte 5 Runes überall: `$props`, `$state`, `$derived`, `$effect`, `untrack`
- Kein `export let`, kein `$:` in Svelte-Dateien
