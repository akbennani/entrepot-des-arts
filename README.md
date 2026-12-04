# Entrepôt des Arts · webshop

Webshop voor **entrepotdesarts.ma**: toiles op spieraam in drie lijnen (Essentiel, Atelier, Maître), twee matières (Lin pur, Jute) met prijs op aanvraag, vijf rollen, staffelkorting en bestellen met betalen bij levering. Statische site op GitHub Pages, zonder database.

## Prijzen, kortingen en lijnen aanpassen

Alles wat met prijzen of assortiment te maken heeft staat in `config/`, niet in de code:

| Bestand | Wat staat erin |
|---|---|
| `config/formats.json` | De 23 maten, prijs per stuk (Essentiel) en aantal per doos |
| `config/lignes.json` | De lijnen: type (gamme of matière), naam, Caravaggio-artikel, doek, gewicht, kleur, prijsfactor of eigen prijzen per maat, `surDemande`, rolprijs (`null` = op aanvraag), `provisoire` |
| `config/remises.json` | Staffel (7 / 15 / 20 %), afronden, korting op een hele rol |
| `config/livraison.json` | Steden, bezorgkosten, gratis vanaf, retour |
| `config/site.json` | Contact, bedrijfsgegevens, bestelformulier, Meta-pixel / Analytics, banner |
| `content/fr.json` | Alle teksten van de site (Frans, standaard) |
| `content/en.json` | Dezelfde teksten in het Engels; de Engelse site staat onder `/en/`. Engelse velden in `config/` staan onder een sleutel `"en"` |

Pas je een van deze bestanden aan in GitHub, dan bouwt GitHub de site vanzelf opnieuw (zie `.github/workflows/bouwen.yml`).

Lokaal bouwen: `node tools/build.mjs` (Node 20 of nieuwer, geen extra pakketten nodig).
Preview met relatieve links: `node tools/build.mjs --preview /tmp/preview`.
Beelden voor de catalogusfeed opnieuw maken (Chrome nodig): `node tools/images-catalogue.mjs`.

## Wat wordt gegenereerd

`index.html`, `toiles/`, `rouleaux/`, `ecoles/`, `panier/`, `commande/`, de overige pagina's, `assets/donnees.js`, `feed/catalogus.csv` (Meta/WhatsApp-catalogus), `sitemap.xml` en `robots.txt`. Deze bestanden niet met de hand aanpassen.

## Bestellingen

Zonder `commandes.formulaireUrl` in `config/site.json` gaat een bestelling als kant-en-klaar WhatsApp-bericht naar +212 633 481 636. Vul je daar het adres van een formulierdienst in (bijv. Formspree), dan komt elke bestelling ook per e-mail binnen.
