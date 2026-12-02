# Demo SportProd — planowanie produkcji dla producenta sprzętu sportowego

**Data:** 2026-12-02
**Status:** plan — kartka papierowa ✅ gotowa, demo w aplikacji do zbudowania
**Powiązane:** [ADR: plan wstecz od terminu](../decisions/2026-11-25-production-planning-backward-schedule.md),
`docs/recording/production-planning/plan-nagrania.md` (odcinek z Bałtycką Szwalnią — wzorzec scen)

## Po co

Drugi przypadek tego samego modułu planowania: **inna branża, inna marka**. Odcinek z Bałtycką
Szwalnią (meble i tekstylia ogrodowe) jest nagrany 29.11. Ten odcinek pokazuje, że ten sam plan
obsługuje produkcję mieszaną — szwalnia + pianki + spawalnia + nadruk — i zaczyna się od kartki
papieru, która wisi na tablicy w hali.

Marka **SportProd — Produkcja sprzętu sportowego** jest zmyślona. Klienci, numery zamówień, ilości
są zmyślone. Zero nazw prawdziwych klientów, zero ludzi, zero prawdziwych cen — jak w poprzednich demach.

## Co już jest (✅)

- Papierowy plan tygodniowy, tygodnie 50–51 (07–18.12.2026), w dwóch wersjach i jako xlsx:
  `docs/recording/production-planning/before-paper/sports-weekly-plan-*.png|.xlsx`,
  dane w `sports-weekly-plan-sheet.json`. Kartka „Bałtyckiej Szwalni” bez zmian.
- Generator kartek czyta plik danych z argumentu (`render-sheet.cjs`, `build_xlsx.py`) —
  kolejna marka = nowy JSON.
- Moduł planowania działa bez zmian kodu: gniazda, marszruty, zlecenia, plan z obłożeniem,
  pilne zlecenie, zapotrzebowanie z BOM.

## Oś odcinka: kartka → system

1. **Przed:** tablica z dwiema kartkami (zrzut `sports-weekly-plan-board.png`). Ptaszki długopisem,
   zakreślacz, „spawalnia – dzwonić!”, „BRAK pliku logo – nie szyć”, „faktura do 15.12 – koniec
   budżetu”, resztki „z tyg. 50”. Pytanie: zdążymy z materacami dla szkoły? Nikt nie wie bez obdzwonienia hali.
2. **Po:** te same zamówienia w Open Mercato jako zlecenia produkcyjne. Pole „Dla kogo”
   = klient + numer z kartki (`PR/211/2026`), żeby widz rozpoznał wiersz z papieru na ekranie.
3. **Wow:** zmiana na kartce = przepisywanie tabeli; zmiana w systemie = jedno kliknięcie i widać,
   które gniazdo pęka.

## Dane demo (do zbudowania)

### Gniazda (pojemność w minutach na dzień, pn–pt)

| Kod | Gniazdo | Etap | Uwagi |
|---|---|---|---|
| KRJ | Krojownia (PVC, skaj, siatki) | cutting | |
| PNK | Cięcie pianki | cutting | wąskie gardło materaców |
| SZW | Szwalnia | sewing | pokrowce materacy, worki, skrzynie plyo |
| SPW | Spawalnia | other | bramki, kosze — „dzwonić!” z kartki |
| LAK | Lakiernia proszkowa | other | stelaże i kosze |
| STO | Stolarnia | assembly | ławki, skrzynie gimnastyczne |
| NAD | Nadruk i haft | other | logo klubów |
| PAK | Pakowanie i kontrola | packing | |

Pojemności dobrane tak, by w stanie startowym nic nie było czerwone (szczyt ~85–90%),
a scenariusze niżej dawały wyraźną czerwień — jak w odcinku ze Szwalnią.

### Wyroby (BOM w module `production_bom`) i marszruty

Z kartki: materac gimnastyczny 200×120×10 i 200×100×5, ławka gimnastyczna 3 m, skrzynia
gimnastyczna 5-częściowa, worek bokserski 120/35 i 150/45, mata do ćwiczeń 180×60, skrzynia
plyometryczna 3 w 1, bramka piłkarska ALU 5×2, siatka do bramki, mata tatami 100×100×4,
piłkochwyt 40×4, kosz do koszykówki ścienny. Każdy z BOM-em (pianka T25, PVC, skaj, skóra
syntetyczna, ścinki, profil ALU, siatka PP, sklejka, sosna, farba proszkowa, karton, folia)
i marszrutą, której suma minut = czas robocizny z BOM.

### Zlecenia

Wszystkie wiersze z kartki (tyg. 50–51) jako zlecenia, terminy względne od dnia resetu
(dni robocze), żeby demo działało w dniu nagrania. Odhaczone na kartce = `w toku`/`zrobione`.

### Scenariusz nagrania (do potwierdzenia liczbami w teście)

| # | Scena | Co się dzieje |
|---|---|---|
| 1 | Kartka na tablicy | zrzut `sports-weekly-plan-board.png`, bez aplikacji |
| 2 | Te same zamówienia w systemie | lista zleceń, kolumna „Dla kogo” = klient + PR z kartki |
| 3 | Gniazda i marszruta materaca | krojownia → pianka → szwalnia → pakowanie |
| 4 | Plan spokojny | zielono, szczyt ~88% |
| 5 | **Wow 1: szkoła chce wcześniej** | materace PR/211 trzy dni wcześniej (budżet do 15.12) → pianka i szwalnia na czerwono; z powrotem |
| 6 | **Wow 2: wygrany przetarg** | pilne zlecenie: materace na za tydzień → cięcie pianki ponad 100% |
| 7 | Decyzja planisty | maty dla hotelu „z magazynu” / skrzynie dosyłane kurierem przesuwam później → zielono |
| 8 | Materiał | zapotrzebowanie: pianka T25 — to, na co kartka mówi „czekamy na dostawę” |

Liczby scen pilnuje test (wzorzec: `recording-scenario.test.ts`) — zmiana danych, która zabiera czerwień, wywala test.

## Technicznie

- **Osobna instancja, nie nadpisujemy Szwalni.** Ta sama baza Postgres (kontener na 5473),
  druga baza danych `sportprod`; aplikacja na porcie **3019**, w tailnecie na **8455**.
  Odcinek ze Szwalnią zostaje nietknięty i da się go odtworzyć.
- **Marka przez zmienną środowiskową:** `demoBrand.ts` wybiera markę po `DEMO_BRAND`
  (`baltycka` domyślnie, `sportprod`); logo SportProd w `public/demo-brand/sportprod/`.
- **Skrypt danych:** `docs/recording/sportprod/reset-demo.cjs` — idempotentny, przez API jak
  dotychczasowe reset-y: usuwa przykładowe meble z inicjalizacji, zakłada materiały, wyroby z BOM,
  gniazda, marszruty i zlecenia z kartki, na końcu przelicza sceny i kończy się kodem 1,
  gdy liczby się nie zgadzają.
- **Pamięć Maca:** serwer tylko z `NODE_OPTIONS=--max-old-space-size=4096`, nigdy dwa dema naraz,
  zrzuty jednym przebiegiem, potem serwer wyłączony.

## Dostawy

- [x] Papierowy plan tygodniowy SportProd (PNG ×2, xlsx)
- [ ] Marka SportProd w aplikacji (zmienna `DEMO_BRAND`, logo)
- [ ] Baza `sportprod` + inicjalizacja
- [ ] `docs/recording/sportprod/reset-demo.cjs` + test liczb scen
- [ ] Jeden przebieg w przeglądarce, zrzuty scen
- [ ] `docs/recording/sportprod/plan-nagrania.md` (sceny: co klikam, co mówię, zrzut, czego nie pokazywać)
- [ ] `docs/recording/sportprod/odcinek.md` (tytuł, hook, segmenty, CTA „20 minut rozmowy”)
- [ ] Recap: jak uruchomić, URL, login, czego nie ruszać, czy serwer wyłączony

## Pytania do Mateusza

1. **Kiedy nagranie?** Kartka ma sztywne daty 07–18.12; system liczy terminy od dnia resetu.
   Jeśli nagrywasz w tym tygodniu, plan w aplikacji zaczyna się w pon. 07.12 — zgadza się z kartką.
   Później — przegeneruję kartkę na właściwe tygodnie.
2. **Osobna instancja (3019) — OK?** Alternatywa: przełączać jedną aplikację między markami
   (prościej technicznie, ale nadpisuje stan Szwalni).
3. **Logo:** zostaje sam napis „SportProd” w czerwieni, jak na kartce, czy chcesz znak graficzny?
4. Tytuł i hook — do przepuszczenia przez DNA głosu przed prompterem.
