# Death Paw Death West

Westernowa gra survival w pikselowym stylu retro. Grasz psem, który sam strzela do
wrogów; zbierasz kryształy XP, wybierasz ulepszenia i próbujesz przetrwać
15 minut na mapie, na końcu której czeka boss.

Gra jest w całości po stronie klienta (HTML + Canvas 2D, zero zależności
runtime). Nie ma procesu budowania — pliki serwuje się tak, jak leżą w repo.

## Uruchomienie lokalne

```bash
python3 -m http.server 8080
# albo: npm run serve
# wejdź na http://localhost:8080
```

> Nie otwieraj `index.html` przez `file://` — przeglądarki blokują wtedy
> `AudioContext` i `fetch`, więc dźwięk i część zasobów nie zadziała.

Wymagania: nowoczesna przeglądarka z Canvas 2D i Pointer Events (Chrome/Firefox/Safari,
Android WebView). Gra jest projektowana przede wszystkim pod telefon (pionowo).

## Struktura

| Ścieżka | Co to jest |
| --- | --- |
| `index.html` | Szkielet strony: ostrzeżenie epilepsji, ekran ładowania (`#boot`), canvas, HUD, nakładka menu (`#ov`/`#panel`). Kolejność skryptów ma znaczenie: `opt.js` → `audio/clips-sfxp.js` → `script.js`. |
| `script.js` | Cała gra (~1 MB, jeden IIFE, ~120 sekcji `// =====`). Zawiera też słownik PL→EN (`window.I18N`). |
| `opt.js` | Warstwa pomiarowa i optymalizacje Canvas: licznik wywołań, cache poświaty (`DPDW_GLOW`), cache filtrów (`DPDW_TINT`), atlas sprite'ów (`DPDW_ATLAS`), leniwe audio (`DPDW_LAZY_AUDIO`), HUD `?perf=1`. |
| `style.css` | Style menu, HUD, ostrzeżenia i ekranów. |
| `images/`, `audio/` | Zasoby gry. `audio/clips-*.js` to dane dźwiękowe w base64 (część ładowana leniwie). |
| `tests/` | Testy czystej logiki (Node, bez przeglądarki). |
| `.github/workflows/android-apk.yml` | CI: składnia + lint + testy, potem debugowe APK przez Capacitor. |

## Jak to działa (skrót)

- **Pętla:** `update(dt)` (logika) i `draw(t)` (rysowanie) w `script.js`, wywoływane
  z `requestAnimationFrame` w `loop`. `dt` jest ograniczone do 50 ms.
- **Zapis:** `localStorage` pod kluczem `tdj_shadow_west_v2` (+ kopia `_kopia`).
  Odczyt przechodzi przez `sanitizeSave()` — zły typ w polu jest naprawiany, nie
  wywala menu. Zapis jest debounced (`persist()`), a `flushSave()` działa przy
  `pagehide`/`beforeunload`/ukryciu karty. Kopia zapisu (base64) jest w Ustawieniach.
- **Język:** `navigator.language` decyduje o PL/EN; słownik `window.I18N` tłumaczy
  tekst DOM i napisy na canvasie. Przełącznik jest w menu/ustawieniach.
- **Dostępność:** przy `prefers-reduced-motion: reduce` wstrząsy i błyski są
  domyślnie wyłączone (można włączyć w Ustawieniach). Ostrzeżenie epilepsji jest
  dialogiem z fokusem na przycisku i obsługą Enter/Spacja.
- **Błędy:** globalne `error`/`unhandledrejection` logują błąd i pokazują krótki
  komunikat (`#errbar`), gra toczy się dalej.

## Praca nad kodem

```bash
npm run check   # node --check na skryptach
npm run lint    # ESLint (konfiguracja .eslintrc.ci.json)
npm test        # testy (node:test)
```

`script.js` to jeden duży plik z wieloma nakładkami na funkcje (`update`, `draw`,
`start`, `menu`, …). Jeśli dokładasz nową sekcję:

1. Trzymaj ją jako osobny IIFE z komentarzem `// ===== NAZWA =====`.
2. Nie zakładaj kolejności wywołań między sekcjami — używaj `window.DPDW_*` lub
   istniejących hooków.
3. Sprawdź `npm test`, `npm run lint` i ręcznie ścieżkę: menu → rajd → śmierć/zwycięstwo.

### Uwagi o historii

Kod zawiera komentarze odwołujące się do `tools/` i `src/NN` (generatory grafik,
słownika i pomiarów). Tych katalogów nie ma w tym repozytorium — opisują historię
powstawania projektu i nie są potrzebne do uruchomienia gry. Słownik `window.I18N`
w `script.js` jest kompletny i można go edytować ręcznie.

## Licencja

Brak pliku `LICENSE` w repozytorium — wszystkie prawa zastrzeżone przez autora.
Jeśli chcesz udostępnić kod na wolnej licencji, dodaj `LICENSE` (np. MIT) i wpisz
ją tutaj.
