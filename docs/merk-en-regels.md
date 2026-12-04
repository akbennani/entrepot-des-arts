# Merk en vaste regels · Entrepôt des Arts

Eén plek met alles wat de agents (en iedereen die aan de site werkt) moeten weten. Bij twijfel gaan deze bronnen voor, in deze volgorde:

1. **Websitebrief** (structuur, assortiment, prijzen, staffel, teksten): https://claude.ai/artifact/Nk9bsgTbbwa5aDTv6mkEGW
2. **Huisstijl "Stoer in inktblauw"** (logo, kleuren, letters, etiketten): https://claude.ai/artifact/1n2zdqrSiDqUiJeh6hp6CS en de Drive-map "01 – Merk en huisstijl" (`overdracht-codeproject.md`)
3. **Merkbrief** (wie, belofte, karakter): https://claude.ai/artifact/CaYKXJdBsHQehugBBA9ACB. Let op: de logo- en kleurkeuze daarin (Outremer) is vervangen door de huisstijl hierboven.

Kun je die links niet openen, werk dan met dit bestand en `config/`.

## Wat het is
Entrepôt des Arts is de vaste leverancier van doeken voor scholen en schilders in Marokko: online besteld, altijd hetzelfde goede doek, en hoe meer je neemt, hoe minder je betaalt. Betaalbaar en op schaal, geen bouwmarkt en geen boetiek.

**Doelgroep, gelijke prioriteit:** scholen, academies en ateliers (grote aantallen, pack classe, factuur met ICE) en pro- en semi-pro schilders (vast doek, opnieuw bestellen zonder naar de winkel). Daarnaast studenten en hobbyschilders. De meeste klanten komen via WhatsApp op hun **telefoon**.

**Karakter:** ruim, eerlijk, vakkundig, nuchter. Wel: stapels, dozen, prijs per stuk én per carton zichtbaar. Niet: bouwmarkt (dak, oranje, zwart-hout), chique galerie of boetiek, knutselwinkel (pastel, speels), schreeuwende discounter (geel-rood, sterretjes), clichés (kwast, palet, ezel).

## Harde regels
- **Frans is de standaard**, met een Engelse versie onder `/en/` (besluit K, 3 dec; teksten in `content/fr.json` en `content/en.json`). Arabisch voorlopig niet. Alle merkregels gelden in beide talen.
- Ondertitel onder het logo in de kop: **Toiles à peindre** / **Painting canvases** (niet in het logobestand zelf). Geen "châssis" als productcategorie: losse spieramen worden niet verkocht.
- Positionering (besluit K, 3 dec): **Le spécialiste de la toile au Maroc** (hero, meta, À propos). Geen superlatieven of "numéro 1": het vertrouwen komt uit bewijs (Italiaanse toile, Noords grenen, met de hand gespannen in Marokko, reeks van school tot lin pur, advies via WhatsApp).
- Lin pur en jute zijn sinds 3 dec bestelbaar met prijs (beperkte maatlijst, andere maten sur mesure). Rollen Maître, Lin pur en Jute: prijs op aanvraag.
- Doel van de site: conversie. Eerst het merk leren kennen, dan bestellen via WhatsApp (hoofddoel) of via de kassa van de site. Alleen bezorging, geen afhalen.
- Getallen in teksten (vanafprijs, bezorgkosten, staffel, retourdagen) staan als {placeholder} in content en komen uit config.
- **Casa Art Supplies komt nergens voor**: niet op de site, niet in juridische teksten, niet op facturen, geen link.
- **Nooit "distributeur" of "distributeur exclusif"** en niets dat suggereert dat Entrepôt des Arts de importeur of distributeur van Caravaggio is. Caravaggio mag wel als kenmerk van het doek: "Toiles Caravaggio, Italie", artikelnummer in de fiche technique, logo in vertrouwensbalk, footer en fiche. **Nooit** op ons eigen etiket.
- **Nooit "prix de gros"**. Wel: prix dégressif, prix lot, prix carton, prix classe, stock, carton.
- **Geen offerteknop of offerteflow.** Scholen bestellen direct, net als iedereen. Prijs op aanvraag alleen voor Maître-rol, Lin pur en Jute, via "Demander le prix" (WhatsApp met ingevuld bericht).
- Bestellen **zonder account**, **paiement à la livraison**, bezorging in heel Marokko, WhatsApp +212 633 481 636.
- Herkomstzin: "Montées à la main au Maroc, avec du bois nordique et des toiles italiennes."
- Prijzen, staffel en bezorgkosten staan in `config/`, nooit hard in de code.

## Assortiment
| Lijn | Doek | Kleur (alleen band en lijnlabel) | Stippen |
|---|---|---|---|
| Essentiel | Caravaggio 531, coton 280 g/m² | terracotta `#A4513A` | 1 |
| Atelier | Caravaggio 501, coton 330 g/m² | oker `#A8792A` | 2 |
| Maître | Caravaggio 516, lin mêlé 40 % lin / 60 % coton, 390 g/m² | salie `#6F7F5E` | 3 |
| Lin pur (matière) | Caravaggio 510, 100 % lin, 390 g/m² | greige `#8C826C` | — |
| Jute (matière) | Caravaggio 508, 100 % jute, ±500 g/m² | bruin `#6B5A48` | — |

Staffel per lijn, maten gemengd: 7 % vanaf 3, 15 % vanaf 10 (prix carton), 20 % vanaf 30 (prix classe). Stukprijs na korting afgerond op hele dirhams. Rekenvoorbeeld Essentiel 40×50: 70 / 65 / 60 / 56 DH. Hele rol: 10 % op de meterprijs.

## Huisstijl
- Logo "Stoer" in **inktblauw `#2C336F`**, altijd als SVG uit `assets/logo/`, nooit opnieuw zetten in een webfont, niet uitrekken, geen kader.
- **Elke schermachtergrond is zuiver wit `#FFFFFF`**, ook productkaarten. Gebroken wit `#F3EFE6` en kraft `#C9A57A` alleen voor drukwerk en de doos.
- Tekst inkt `#16161A`, lijnen `#E2E0DA`, hover `#232958`. Geen extra kleuren; rood alleen voor foutmeldingen. Lijnkleuren nooit als knop- of merkkleur.
- Letters: koppen Archivo 800, breedte 75 %; tekst Inter 400/600/700; formaten en referenties IBM Plex Mono 500; accent Instrument Serif italic, spaarzaam.
- Productbeelden: doek recht van voren op wit, etiket linksboven, band in lijnkleur op de zijkant, zachte schaduw. 1 doek bij één stuk, 3 bij lot, doos met stempel ×n bij carton en pack classe.
- Bovenbalk: "Livraison en 1 à 5 jours partout au Maroc · Paiement à la livraison" (levertijd uit config/livraison.json `delaiCourt`; besluit K, 4 dec).
