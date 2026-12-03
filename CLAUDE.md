# Entrepôt des Arts · werkafspraken

Webshop voor entrepotdesarts.ma: statische site op GitHub Pages, gebouwd uit `config/` en `content/` met `node tools/build.mjs`. Zie `README.md` voor de opbouw en **`docs/merk-en-regels.md` voor het merk en de harde regels** (lees dat altijd eerst).

## Vaste regels
- Prijzen, staffel, bezorgkosten en teksten staan in `config/` en `content/fr.json`, nooit hard in de code.
- Gegenereerde bestanden (`index.html`, `toiles/`, `matieres/`, `rouleaux/`, `assets/donnees.js`, `feed/`, `sitemap.xml`, …) niet met de hand aanpassen: pas de bron aan en bouw opnieuw.
- Na elke wijziging: `node tools/build.mjs` en de gebouwde bestanden mee committen.
- Antwoord K in het Nederlands; de site zelf is in het Frans.

## Agents (in `.claude/agents/`)
| Agent | Wat | Wanneer |
|---|---|---|
| `tester` | Draait de site headless op 375, 768 en 1280 px: staffel- en prijsberekening, winkelwagen, afrekenen, WhatsApp-links, console-errors, kapotte links, tikdoelen, Lighthouse mobiel | **Vóór elke PR** |
| `ux-reviewer` | Mobiel-eerst gebruiksgemak voor scholen en (semi-)pro schilders: hiërarchie, tikdoelen, formulieren, vertrouwen, staffel duidelijk | **Vóór elke PR** |
| `merkbewaker` | Huisstijl en merkregels: inktblauw, wit scherm, lijnkleuren, geen Casa, geen distributeurstekst, geen bouwmarkt- of boetiekgevoel | Bij wijzigingen aan **tekst, stijl, beelden, logo of kleuren** |
| `franse-tekstredacteur` | Correct en natuurlijk Frans voor Marokko, typografie, nuchtere toon, consistente productnamen | Bij **elke tekstwijziging** |

Werkwijze vóór een PR:
1. Bouw de site.
2. Laat `tester` en `ux-reviewer` (en waar nodig `merkbewaker` en `franse-tekstredacteur`) parallel draaien.
3. Los alles op wat als blokkade, fout of **moet** gemeld is; draai daarna alleen de agent opnieuw die het meldde.
4. Zet in de PR-beschrijving per agent één regel met de uitkomst, en wat bewust open blijft (bijv. "Voor K").
