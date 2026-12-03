#!/usr/bin/env node
// Bouwt de hele site uit config/ en content/.
//   node tools/build.mjs                 → schrijft de site in de map van de repo (voor GitHub Pages)
//   node tools/build.mjs --preview DIR   → losse preview met relatieve links (index.html), in DIR
import { mkdirSync, writeFileSync, rmSync, cpSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chargerDonnees, palierPour, prixRemise } from './lib/donnees.mjs';
import { sprite, visuelToile, visuelGammes, visuelRouleau } from './lib/visuel.mjs';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const PREVIEW = args.includes('--preview');
const SORTIE = PREVIEW ? args[args.indexOf('--preview') + 1] : RACINE;
if (PREVIEW && !SORTIE) throw new Error('--preview heeft een map nodig');

const D = chargerDonnees(RACINE);
const { site, remises, formatsCfg, formats, formatsDe, lignes, livraison, t, toiles, rouleaux } = D;
const GAMMES = lignes.filter(l => l.type !== 'matiere' && l.surChassis);
const MATIERES = lignes.filter(l => l.type === 'matiere');
const LG = Object.fromEntries(lignes.map(l => [l.id, l]));
const SPRITE = sprite(RACINE);
const annee = new Date().getFullYear();

// ---------- hulpjes ----------
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const remplir = (s, v) => String(s).replace(/\{(\w+)\}/g, (m, k) => (v[k] ?? m));
const dh = n => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace('.', ',')).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f') + '\u00a0DH';
const vars = { ...site, ...site.societe, jours: livraison.retourJours, annee };
const waUrl = txt => `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(txt)}`;
const palierTuile = remises.paliers.find(p => p.min === remises.palierTuile) || remises.paliers.at(-1);

// Links worden altijd absoluut geschreven; in preview-modus zet page() ze om naar relatieve links.
const lien = vers => vers;
const asset = p => p;
function relatif(html, chemin) {
  const prof = chemin === '/404' ? 0 : chemin.split('/').filter(Boolean).length;
  const haut = '../'.repeat(prof);
  return html.replace(/(href|src)="\/(?!\/)([^"#?]*)([^"]*)"/g, (m, attr, pad, reste) => {
    let rel = haut + pad;
    if (rel === '' || rel.endsWith('/')) rel += 'index.html';
    return `${attr}="${rel}${reste}"`;
  });
}

const fiche = (L) => [
  [t.produit.champs.toile, `${L.toile} · Caravaggio${L.article ? ` n° ${L.article}` : ''} (Italie)`],
  [t.produit.champs.composition, L.composition],
  [t.produit.champs.grammage, L.grammage ? `${L.grammageEnviron ? '±' : ''}${L.grammage} g/m²` : '—'],
  [t.produit.champs.apprêt, L['apprêt']],
  [t.produit.champs.grain, L.grain],
];

const points = L => `<span class="pts" aria-label="niveau ${L.niveau} sur 3" style="--c:${L.couleur}">${[1, 2, 3].map(i => `<i class="${i <= L.niveau ? 'on' : ''}"></i>`).join('')}</span>`;
const carav = (classe = '') => `<span class="caravaggio ${classe}">${site.caravaggio?.logo ? `<img src="${asset(site.caravaggio.logo)}" alt="Caravaggio" height="22">` : ''}<span>${esc(t.caravaggio)}</span></span>`;
const pastille = L => `<span class="pastille">${L.niveau ? points(L) : `<i class="carre" style="background:${L.couleur}"></i>`}${esc(L.nom)}</span>`;

// ---------- vaste delen ----------
function entete() {
  const b = site.banniere?.actif && site.banniere.texte ? `<div class="banniere">${esc(site.banniere.texte)}</div>` : '';
  return `${b}<div class="barre">${esc(t.barreHaut)}</div>
<header class="tete"><div class="wrap tete-in">
<a class="logo" href="${lien('/')}"><img src="${asset('/assets/logo/logo-liggend-blauw.svg')}" alt="${esc(site.nom)}" width="230" height="26"></a>
<nav class="menu" id="menu" aria-label="Menu principal">
<a href="${lien('/toiles/')}">${esc(t.menu.toiles)}</a><a href="${lien('/matieres/')}">${esc(t.menu.matieres)}</a><a href="${lien('/rouleaux/')}">${esc(t.menu.rouleaux)}</a><a href="${lien('/ecoles/')}">${esc(t.menu.ecoles)}</a>
<form class="cherche" role="search" data-cherche><label class="vh" for="q">${esc(t.menu.recherche)}</label><input id="q" name="q" type="search" inputmode="search" placeholder="${esc(t.menu.recherche)}" autocomplete="off"></form>
</nav>
<a class="panier-lien" href="${lien('/panier/')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2.4 11h11l2-8H7" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="9" cy="19.5" r="1.6"/><circle cx="17" cy="19.5" r="1.6"/></svg><span class="vh">${esc(t.menu.panier)}</span><span class="compte" data-compte>0</span></a>
<button class="burger" type="button" aria-controls="menu" aria-expanded="false" data-burger><span class="vh">Menu</span><i></i><i></i><i></i></button>
</div></header>`;
}

function pied() {
  const s = site.societe;
  return `<footer class="pied"><div class="wrap pied-in">
<div><img src="${asset('/assets/logo/logo-liggend-wit.svg')}" alt="${esc(site.nom)}" width="260" height="30" class="pied-logo"><p>${esc(t.pied.texte)}</p>${carav('sur-bleu')}
<p class="mono">WhatsApp <a href="https://wa.me/${site.whatsapp}">${esc(site.telephone)}</a><br><a href="mailto:${esc(site.email)}">${esc(site.email)}</a><br>${esc(site.horaires)}</p></div>
<div><h2>${esc(t.menu.toiles)}</h2>${GAMMES.map(l => `<a href="${lien(`/toiles/${l.id}/`)}">${esc(l.nom)}</a>`).join('')}${MATIERES.map(l => `<a href="${lien(`/matieres/${l.id}/`)}">${esc(l.nom)}</a>`).join('')}<a href="${lien('/rouleaux/')}">${esc(t.menu.rouleaux)}</a><a href="${lien('/quelle-toile/')}">${esc(t.quelleToile.titre)}</a></div>
<div><h2>${esc(t.pied.aide)}</h2><a href="${lien('/ecoles/')}">${esc(t.menu.ecoles)}</a><a href="${lien('/livraison/')}">${esc(t.livraisonPage.titre)}</a><a href="${lien('/faq/')}">FAQ</a><a href="${lien('/a-propos/')}">${esc(t.aPropos.titre)}</a><a href="${lien('/contact/')}">${esc(t.contact.titre)}</a></div>
<div><h2>${esc(t.pied.liens)}</h2><a href="${lien('/cgv/')}">${esc(t.pied.cgv)}</a><a href="${lien('/mentions-legales/')}">${esc(t.pied.mentions)}</a><a href="${lien('/confidentialite/')}">${esc(t.pied.confidentialite)}</a></div>
</div><div class="wrap pied-bas"><span>${esc(remplir(t.pied.copyright, vars))}</span><span>${esc(s.raisonSociale)} · RC ${esc(s.rc)} · ICE ${esc(s.ice)}</span></div></footer>
<a class="wa-flottant" href="${waUrl(t.whatsapp.bonjour)}" data-wa target="_blank" rel="noopener"><svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M16 3a13 13 0 0 0-11.2 19.6L3 29l6.6-1.7A13 13 0 1 0 16 3zm0 23.6c-2 0-3.9-.5-5.6-1.5l-.4-.2-3.9 1 1-3.8-.3-.4A10.6 10.6 0 1 1 16 26.6zm5.8-7.9c-.3-.2-1.9-.9-2.2-1-.3-.1-.5-.2-.7.2l-1 1.2c-.2.2-.4.2-.7.1a8.7 8.7 0 0 1-4.3-3.8c-.3-.6.3-.5.9-1.6.1-.2 0-.4 0-.5l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.2.2 2.1 3.2 5.1 4.5 1.9.8 2.6.9 3.6.7.6-.1 1.9-.8 2.1-1.5.3-.7.3-1.3.2-1.5l-.1-.4z"/></svg><span>${esc(t.whatsapp.bouton)}</span></a>
<div class="toast" role="status" aria-live="polite" data-toast></div>
<div class="cookies" hidden data-cookies><p>${esc(t.cookies.texte)} <a href="${lien('/confidentialite/')}">${esc(t.pied.confidentialite)}</a></p><div><button type="button" class="btn" data-cookie="oui">${esc(t.cookies.accepter)}</button><button type="button" class="btn ghost" data-cookie="non">${esc(t.cookies.refuser)}</button></div></div>`;
}

function page(chemin, { titre, description = t.accueil.intro, corps, jsonld = '', classe = '' }) {
  const canon = site.domaine + chemin;
  const html = `<!DOCTYPE html>
<html lang="${t.langue}" dir="${t.direction}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titre)}${chemin === '/' ? '' : ' · ' + esc(site.nom)}</title>
<meta name="description" content="${esc(description)}">
${site.indexation?.autoriser ? '' : '<meta name="robots" content="noindex">\n'}<link rel="canonical" href="${esc(canon)}">
<meta property="og:title" content="${esc(titre)}"><meta property="og:description" content="${esc(description)}"><meta property="og:image" content="${esc(site.domaine)}/assets/logo/avatar-social-blauw.png"><meta property="og:url" content="${esc(canon)}"><meta property="og:locale" content="fr_MA">
<meta name="theme-color" content="#2C336F">
<link rel="icon" href="${asset('/favicon.ico')}" sizes="48x48"><link rel="icon" href="${asset('/favicon.svg')}" type="image/svg+xml"><link rel="apple-touch-icon" href="${asset('/apple-touch-icon.png')}"><link rel="manifest" href="${asset('/site.webmanifest')}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@75,800&family=IBM+Plex+Mono:wght@500&family=Instrument+Serif:ital@1&family=Inter:wght@400;600;700&display=swap">
<link rel="stylesheet" href="${asset('/assets/style.css')}">
${jsonld ? `<script type="application/ld+json">${jsonld.replace(/</g, '\\u003c')}</script>` : ''}
</head>
<body class="${classe}" data-racine="${PREVIEW ? '../'.repeat(chemin === '/404' ? 0 : chemin.split('/').filter(Boolean).length) : '/'}" data-mode="${PREVIEW ? 'preview' : 'prod'}">
<a class="vh focus" href="#contenu">Aller au contenu</a>
${SPRITE}
${entete()}
<main id="contenu">
${corps}
</main>
${pied()}
<script src="${asset('/assets/donnees.js')}"></script>
<script src="${asset('/assets/app.js')}"></script>
</body>
</html>
`;
  const dest = chemin === '/404' ? join(SORTIE, '404.html') : join(SORTIE, chemin, 'index.html');
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, PREVIEW ? relatif(html, chemin) : html);
  return canon;
}

const fil = items => `<nav class="fil" aria-label="Fil d’Ariane"><a href="${lien('/')}">Accueil</a>${items.map(([n, u]) => u ? `<span>/</span><a href="${lien(u)}">${esc(n)}</a>` : `<span>/</span><span aria-current="page">${esc(n)}</span>`).join('')}</nav>`;

function tuile(p) {
  const L = LG[p.ligne];
  const pt = prixRemise(remises, p.prix, palierTuile.pourcentage);
  return `<a class="tuile" href="${lien(p.url)}" data-gamme="${p.ligne}" data-forme="${p.forme}" data-taille="${p.taille}" data-format="${p.format}">
<div class="tuile-img">${visuelToile(L, { l: p.l, h: p.h, id: p.format }, '1', 1)}</div>
<div class="tuile-txt">${pastille(L)}<h3>${p.l} × ${p.h}<small> cm</small></h3><p class="prix">${dh(p.prix)} <small>${esc(t.toiles.parPiece)}</small></p><p class="dès">${esc(remplir(t.toiles.aPartirDe, { prix: dh(pt) }))}</p></div></a>`;
}

const staffelBloc = () => `<div class="staffel">${remises.paliers.map(p => `<div><b>−${p.pourcentage}&nbsp;%</b><span>${esc(p.label)}</span></div>`).join('')}</div>`;

const provisoireNote = L => L.provisoire ? `<p class="note-provisoire">${esc(t.produit.provisoire)}</p>` : '';

// ---------- pagina's ----------
const sitemap = [];
const ajouter = (chemin, opts) => sitemap.push(page(chemin, opts));

// Accueil
{
  const populaires = ['30x40', '40x50', '50x70', '60x80'].map(f => toiles.find(p => p.ligne === 'essentiel' && p.format === f)).filter(Boolean);
  ajouter('/', {
    titre: `${site.nom} · Toiles sur châssis, livrées partout au Maroc`,
    classe: 'accueil',
    corps: `<section class="hero"><div class="wrap hero-in">
<div class="hero-txt"><h1>${esc(t.accueil.titre)}</h1><p class="lead">${esc(t.accueil.intro)}</p>
<div class="actions"><a class="btn" href="${lien('/toiles/')}">${esc(t.accueil.cta)}</a><a class="btn ghost" href="${lien('/ecoles/')}">${esc(t.accueil.ctaEcoles)}</a></div></div>
<div class="hero-img">${visuelGammes(GAMMES)}</div></div></section>
<div class="origine"><div class="wrap">${esc(t.origine)} ${carav()}</div></div>
<section class="band bleu"><div class="wrap"><h2>${esc(t.accueil.staffelTitre)}</h2><p class="lead">${esc(t.accueil.staffelTexte)}</p>${staffelBloc()}</div></section>
<section class="band"><div class="wrap"><h2>${esc(t.accueil.gammesTitre)}</h2><p class="lead">${esc(t.accueil.gammesTexte)}</p>
<div class="gammes">${GAMMES.map(L => { const p = toiles.find(x => x.ligne === L.id && x.format === '40x50'); return `<a class="gamme" href="${lien(`/toiles/${L.id}/`)}"><div class="gamme-img">${visuelToile(L, { l: 40, h: 50, id: '40x50' }, '1', 1)}</div>${pastille(L)}<h3>${esc(L.nom)}</h3><p>${esc(L.accroche)}</p><p class="mono">${esc(L.toile)}${L.grammage ? ` ${L.grammage} g/m²` : ''} · 40 × 50 : ${dh(p.prix)}</p>${L.provisoire ? `<p class="mini-prov">Prix provisoires</p>` : ''}</a>`; }).join('')}</div>
<p class="plus"><a href="${lien('/quelle-toile/')}">${esc(t.quelleToile.titre)} →</a></p>
<h3 class="sous-titre">${esc(t.accueil.matieresTitre)}</h3><p>${esc(t.accueil.matieresTexte)}</p>
<p class="liens-matieres">${MATIERES.map(L => `<a class="btn ghost" href="${lien(`/matieres/${L.id}/`)}">${esc(L.nom)}</a>`).join('')}</p></div></section>
<section class="band gris"><div class="wrap"><h2>Les formats les plus demandés</h2><div class="grille">${populaires.map(tuile).join('')}</div><p class="plus"><a class="btn" href="${lien('/toiles/')}">Les 23 formats</a></p></div></section>
<section class="band"><div class="wrap duo"><div><h2>${esc(t.accueil.ecolesTitre)}</h2><p class="lead">${esc(t.accueil.ecolesTexte)}</p><a class="btn" href="${lien('/ecoles/')}">${esc(t.menu.ecoles)}</a></div>
<div><h2>${esc(t.accueil.livraisonTitre)}</h2><ul class="coches">${t.accueil.livraisonPoints.map(x => `<li>${esc(x)}</li>`).join('')}</ul><a class="btn ghost" href="${lien('/livraison/')}">${esc(t.livraisonPage.titre)}</a></div></div></section>
<section class="band photo"><div class="wrap duo"><img src="${asset('/assets/img/atelier.jpg')}" alt="Châssis en pin dans l’atelier" loading="lazy" width="1400" height="921"><div><h2>${esc(t.aPropos.titre)}</h2><p>${esc(t.aPropos.texte[0])}</p><a class="btn ghost" href="${lien('/a-propos/')}">${esc(t.aPropos.titre)}</a></div></div></section>`,
  });
}

// Toiles: alles
const filtres = () => `<div class="filtres" data-filtres>
<div class="groupe"><span>${esc(t.toiles.filtres.gamme)}</span>${GAMMES.map(l => `<button type="button" data-f="gamme" data-v="${l.id}" aria-pressed="false">${esc(l.nom)}</button>`).join('')}</div>
<div class="groupe"><span>${esc(t.toiles.filtres.forme)}</span><button type="button" data-f="forme" data-v="portrait" aria-pressed="false">${esc(t.toiles.filtres.portrait)}</button><button type="button" data-f="forme" data-v="carre" aria-pressed="false">${esc(t.toiles.filtres.carre)}</button></div>
<div class="groupe"><span>${esc(t.toiles.filtres.taille)}</span><button type="button" data-f="taille" data-v="petit" aria-pressed="false">${esc(t.toiles.filtres.petit)}</button><button type="button" data-f="taille" data-v="moyen" aria-pressed="false">${esc(t.toiles.filtres.moyen)}</button><button type="button" data-f="taille" data-v="grand" aria-pressed="false">${esc(t.toiles.filtres.grand)}</button></div>
<div class="groupe"><span>${esc(t.toiles.filtres.profondeur)}</span><button type="button" aria-pressed="true" disabled>${formatsCfg.profondeurMm} mm</button></div>
<p class="compte-res"><span data-nres></span> ${esc(t.toiles.filtres.resultats)} · <button type="button" class="lien" data-reset>${esc(t.toiles.filtres.reinitialiser)}</button></p></div>`;

ajouter('/toiles/', {
  titre: t.toiles.titre, description: t.toiles.intro,
  corps: `<div class="wrap">${fil([[t.toiles.titre]])}<h1>${esc(t.toiles.titre)}</h1><p class="lead">${esc(t.toiles.intro)}</p>${filtres()}
<div class="grille" data-grille>${toiles.map(tuile).join('')}</div></div>`,
});

// Per lijn
for (const L of GAMMES) {
  const items = toiles.filter(p => p.ligne === L.id);
  ajouter(`/toiles/${L.id}/`, {
    titre: `Toiles ${L.nom}`, description: L.accroche,
    corps: `<div class="wrap">${fil([[t.toiles.titre, '/toiles/'], [L.nom]])}
<div class="ligne-tete"><div>${pastille(L)}<h1>Toiles ${esc(L.nom)}</h1><p class="lead">${esc(L.accroche)}</p>${provisoireNote(L)}
<dl class="mini-fiche">${fiche(L).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></div>${staffelBloc()}</div>
<div class="grille">${items.map(tuile).join('')}</div>
<p class="plus"><a href="${lien(`/rouleaux/${L.id}/`)}">${esc(L.nom)} en rouleau →</a></p></div>`,
  });
}

// Productpagina's
for (const p of toiles) {
  const L = LG[p.ligne];
  const f = { l: p.l, h: p.h, id: p.format };
  const packs = [['1', 1], ['3', 3], ['carton', p.carton]];
  if (L.packClasse) packs.push(['30', 30]);
  const choix = packs.map(([k, n], i) => {
    const pal = palierPour(remises, n);
    const u = pal ? prixRemise(remises, p.prix, pal.pourcentage) : p.prix;
    const nomChoix = remplir(t.produit.choix[k], { n });
    return `<button type="button" class="choix" data-pack="${k}" data-n="${n}" aria-pressed="${i === 0}"><b>${esc(nomChoix)}</b><span>${dh(u)} ${esc(t.produit.parPiece)}</span>${pal ? `<em>${esc(remplir(t.produit.economie, { pct: pal.pourcentage }))}</em>` : ''}</button>`;
  }).join('');
  const visuels = packs.map(([k, n], i) => `<div class="visuel-pack" data-visuel="${k}"${i ? ' hidden' : ''}>${visuelToile(L, f, k, n)}</div>`).join('');
  const autres = GAMMES.filter(x => x.id !== L.id && toiles.some(q => q.ligne === x.id && q.format === p.format));
  const grand = Math.max(p.l, p.h) >= formatsCfg.traverseDesCm;
  const ref = `${p.sku}`;
  const specs = [
    [t.produit.champs.gamme, L.nom], [t.produit.champs.format, `${p.l} × ${p.h} cm`], ...fiche(L),
    [t.produit.champs.chassis, t.produit.chassisTexte], [t.produit.champs.profondeur, `${formatsCfg.profondeurMm} mm`],
    [t.produit.champs.traverse, grand ? t.produit.traverseOui : t.produit.traverseNon],
    [t.produit.champs.carton, `${p.carton} toiles`], [t.produit.champs.origine, t.produit.origineFiche], [t.produit.champs.reference, ref],
  ];
  const jsonld = JSON.stringify({
    '@context': 'https://schema.org', '@type': 'Product', name: `Toile ${p.nom}`, sku: p.sku, brand: { '@type': 'Brand', name: site.nom },
    description: `${L.accroche} ${L.toile} ${L.grammage ?? ''} g/m², châssis pin ${formatsCfg.profondeurMm} mm.`,
    offers: { '@type': 'Offer', priceCurrency: 'MAD', price: p.prix, availability: 'https://schema.org/InStock', url: site.domaine + p.url },
  });
  const cotes = `<svg viewBox="0 0 400 400" class="cotes" role="img" aria-label="${p.l} × ${p.h} cm">${(() => { const [W, H] = [p.l, p.h].map(v => v * 260 / Math.max(p.l, p.h)); const x = 200 - W / 2 + 20, y = 200 - H / 2 - 10; return `<rect x="${x}" y="${y}" width="${W}" height="${H}" fill="#fff" stroke="#16161A" stroke-width="2"/>${grand ? `<line x1="${x + W / 2}" y1="${y}" x2="${x + W / 2}" y2="${y + H}" stroke="#C9C6BE" stroke-dasharray="6 6"/>` : ''}<line x1="${x}" y1="${y + H + 24}" x2="${x + W}" y2="${y + H + 24}" stroke="#2C336F" stroke-width="2"/><text x="${x + W / 2}" y="${y + H + 50}" text-anchor="middle" font-family="'IBM Plex Mono',monospace" font-size="20" fill="#16161A">${p.l} cm</text><line x1="${x - 24}" y1="${y}" x2="${x - 24}" y2="${y + H}" stroke="#2C336F" stroke-width="2"/><text transform="translate(${x - 36} ${y + H / 2}) rotate(-90)" text-anchor="middle" font-family="'IBM Plex Mono',monospace" font-size="20" fill="#16161A">${p.h} cm</text>`; })()}</svg>`;
  const trame = `<svg viewBox="0 0 400 400" class="trame" role="img" aria-label="${esc(t.produit.galerie.trame)}"><defs><pattern id="tr-${L.id}" width="${L.grammage > 300 ? 9 : 7}" height="${L.grammage > 300 ? 9 : 7}" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="${L.toile === 'Lin' ? '#F1EDE4' : '#FAFAF8'}"/><path d="M0 1.5h10M0 5h10" stroke="${L.toile === 'Lin' ? '#D8CFBD' : '#E4E2DC'}" stroke-width="1.3"/><path d="M2 0v10M5.5 0v10" stroke="${L.toile === 'Lin' ? '#E2DACA' : '#ECEAE5'}" stroke-width="1"/></pattern></defs><rect width="400" height="400" fill="url(#tr-${L.id})"/></svg>`;
  const chant = `<svg viewBox="0 0 400 400" class="chant" role="img" aria-label="${esc(t.produit.galerie.cote)}"><rect x="60" y="60" width="200" height="300" fill="url(#gv-face)" stroke="#E2E0DA"/><polygon points="260,60 300,30 300,330 260,360" fill="url(#gv-cote)"/><rect x="262" y="70" width="36" height="120" fill="${L.couleur}" transform="skewY(-37) translate(0 196)" opacity=".9"/><line x1="320" y1="30" x2="320" y2="60" stroke="#2C336F" stroke-width="2"/><text x="328" y="52" font-family="'IBM Plex Mono',monospace" font-size="18" fill="#16161A">${formatsCfg.profondeurMm} mm</text></svg>`;
  const galerie = [
    ['principal', t.produit.galerie.trame, ''],
    ['trame', t.produit.galerie.trame, trame],
    ['chant', t.produit.galerie.cote, chant],
    ['cotes', t.produit.galerie.cotes, cotes],
    ...(grand ? [['dos', t.produit.galerie.dos, `<img src="${asset('/assets/img/grand-format-dos.jpg')}" alt="${esc(t.produit.galerie.dos)}" loading="lazy" width="1000" height="1000">`]] : []),
  ];
  ajouter(p.url, {
    titre: `Toile ${p.nom}`, description: `Toile ${L.nom} ${p.l} × ${p.h} cm : ${dh(p.prix)} la toile, moins cher dès 3. ${L.toile}${L.grammage ? ' ' + L.grammage + ' g/m²' : ''}, châssis pin ${formatsCfg.profondeurMm} mm. Livraison partout au Maroc, paiement à la livraison.`,
    jsonld,
    corps: `<div class="wrap" data-produit="${p.sku}">${fil([[t.toiles.titre, '/toiles/'], [L.nom, `/toiles/${L.id}/`], [`${p.l} × ${p.h}`]])}
<div class="produit">
<div class="galerie"><div class="scene" data-scene>${visuels}${galerie.slice(1).map(([k, , h]) => `<div class="visuel-pack" data-vue="${k}" hidden>${h}</div>`).join('')}
<p class="contenu-carton" data-contenu hidden>${esc(remplir(t.produit.contenuCarton, { n: '<n>', gamme: L.nom, format: `${p.l}×${p.h}` })).replace('&lt;n&gt;', '<b data-ncarton></b>')}</p></div>
<div class="vignettes">${galerie.map(([k, n], i) => `<button type="button" data-vignette="${k}" aria-pressed="${i === 0}" aria-label="${esc(i ? n : 'Photo principale')}">${i ? galerie[i][2].replace(/id="tr-/g, 'id="trv-').replace(/url\(#tr-/g, 'url(#trv-') : visuelToile(L, f, '1', 1)}</button>`).join('')}</div></div>
<div class="achat">
${pastille(L)}<h1>${esc(L.nom)} ${p.l} × ${p.h}<small> cm</small></h1>
<p class="prix-grand"><span data-prix-unit>${dh(p.prix)}</span> <small>${esc(t.produit.parPiece)}</small></p>
<p class="total-ligne" data-total-ligne></p>
${provisoireNote(L)}
<div class="choix-groupe" role="group" aria-label="Quantité">${choix}</div>
<div class="ajout"><label for="qte">${esc(t.produit.quantite)}</label><div class="stepper"><button type="button" data-moins aria-label="Moins">−</button><input id="qte" type="number" inputmode="numeric" min="1" max="999" value="1" data-qte><button type="button" data-plus aria-label="Plus">+</button></div>
<button type="button" class="btn large" data-ajouter>${esc(t.produit.ajouter)}</button></div>
<p class="info-remise">${esc(remplir(t.produit.remiseInfo, { gamme: L.nom }))}</p>
<a class="btn wa-btn" data-wa-produit target="_blank" rel="noopener" href="${waUrl(remplir(t.whatsapp.produit, { n: 1, s: '', gamme: L.nom, format: `${p.l}×${p.h}` }))}">${esc(t.produit.whatsapp)}</a>
${autres.length ? `<p class="aussi">${esc(t.produit.aussiEn)} ${autres.map(x => `<a href="${lien(`/toiles/${x.id}/${p.format}/`)}">${esc(x.nom)}</a>`).join(' · ')}</p>` : ''}
<details open><summary>${esc(t.produit.specs)}</summary><table class="specs">${specs.map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>${carav()}</details>
<details><summary>${esc(t.produit.livraison)}</summary><ul class="coches">${t.accueil.livraisonPoints.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>
<details><summary>${esc(t.produit.faq)}</summary>${t.faq.slice(1, 4).map(x => `<p><b>${esc(x.q)}</b><br>${esc(x.r)}</p>`).join('')}</details>
</div></div></div>`,
  });
}

// Matières (lin pur, jute): prijs op aanvraag via WhatsApp
const demandeBloc = (modele, { formatsListe = null, label }) => `<div class="demande" data-demande data-modele="${esc(modele)}">
${formatsListe ? `<label class="champ">${esc(t.produit.format)}<select data-format-demande>${formatsListe.map(f => `<option value="${f.l}×${f.h}"${f.id === '40x50' ? ' selected' : ''}>${f.l} × ${f.h} cm</option>`).join('')}</select></label>` : ''}
<div class="ajout"><label for="qte">${esc(label)}</label><div class="stepper"><button type="button" data-moins aria-label="Moins">−</button><input id="qte" type="number" inputmode="numeric" min="1" max="999" value="1" data-qte><button type="button" data-plus aria-label="Plus">+</button></div>
<a class="btn large wa-btn" data-wa-demande target="_blank" rel="noopener" href="${waUrl(t.whatsapp.bonjour)}">${esc(t.produit.demanderPrix)}</a></div></div>`;

ajouter('/matieres/', {
  titre: t.matieres.titre, description: t.matieres.intro,
  corps: `<div class="wrap">${fil([[t.matieres.titre]])}<h1>${esc(t.matieres.titre)}</h1><p class="lead">${esc(t.matieres.intro)}</p>
<div class="gammes">${MATIERES.map(L => `<a class="gamme" href="${lien(`/matieres/${L.id}/`)}"><div class="gamme-img">${visuelToile(L, { l: 40, h: 50, id: '40x50' }, '1', 1)}</div>${pastille(L)}<h3>${esc(L.nom)}</h3><p>${esc(L.accroche)}</p><p class="mono">${esc(L.composition)} · ${L.grammageEnviron ? '±' : ''}${L.grammage} g/m²</p><p class="mini-prov">${esc(t.produit.surDemande)}</p></a>`).join('')}</div></div>`,
});
for (const L of MATIERES) {
  const r = rouleaux.find(x => x.ligne === L.id);
  ajouter(`/matieres/${L.id}/`, {
    titre: `Toile ${L.nom}`, description: L.accroche,
    corps: `<div class="wrap">${fil([[t.matieres.titre, '/matieres/'], [L.nom]])}
<div class="produit"><div class="galerie"><div class="scene">${visuelToile(L, { l: 40, h: 50, id: '40x50' }, '1', 1)}</div></div>
<div class="achat">${pastille(L)}<h1>Toile ${esc(L.nom)}</h1><p class="lead">${esc(L.accroche)}</p>
<p class="prix-grand"><span>${esc(t.produit.surDemande)}</span></p>
<p>${esc(t.produit.demandeTexte)}</p>
${demandeBloc(remplir(t.whatsapp.demandeToile, { gamme: L.nom }), { formatsListe: formatsDe(L), label: t.produit.nombre })}
${r ? `<p class="aussi"><a href="${lien(r.url)}">${esc(L.nom)} en rouleau (2,10 m) →</a></p>` : ''}
<details open><summary>${esc(t.produit.specs)}</summary><table class="specs">${[...fiche(L), [t.produit.champs.chassis, t.produit.chassisTexte], [t.produit.champs.profondeur, `${formatsCfg.profondeurMm} mm`], [t.produit.champs.origine, t.produit.origineFiche]].map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>${carav()}</details>
</div></div></div>`,
  });
}

// Rollen
ajouter('/rouleaux/', {
  titre: t.rouleaux.titre, description: t.rouleaux.intro,
  corps: `<div class="wrap">${fil([[t.rouleaux.titre]])}<h1>${esc(t.rouleaux.titre)}</h1><p class="lead">${esc(t.rouleaux.intro)}</p>
<div class="grille">${rouleaux.map(r => { const L = LG[r.ligne]; return `<a class="tuile" href="${lien(r.url)}"><div class="tuile-img">${visuelRouleau(L)}</div><div class="tuile-txt">${pastille(L)}<h3>${esc(L.nom)}<small> · ${r.largeur.toFixed(2).replace('.', ',')} m</small></h3>${r.surDemande ? `<p class="prix">${esc(t.produit.surDemande)}</p>` : `<p class="prix">${dh(r.prixMetre)} <small>${esc(t.rouleaux.parMetre)}</small></p>${r.provisoire ? '<p class="mini-prov">Prix provisoire</p>' : ''}`}</div></a>`; }).join('')}</div></div>`,
});
for (const r of rouleaux) {
  const L = LG[r.ligne];
  const specsRol = `<table class="specs">${[[t.rouleaux.largeur, `${r.largeur.toFixed(2).replace('.', ',')} m`], ['Longueur du rouleau', `${r.longueur} m`], ...fiche(L)].map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>${carav()}`;
  const lienLigne = L.type === 'matiere' ? `/matieres/${L.id}/` : `/toiles/${L.id}/`;
  const aussi = `<p class="aussi"><a href="${lien(lienLigne)}">${esc(L.nom)} sur châssis →</a></p>`;
  if (r.surDemande) {
    ajouter(r.url, {
      titre: `Toile ${L.nom} en rouleau`, description: `${L.accroche} Largeur ${r.largeur.toFixed(2).replace('.', ',')} m. Prix sur demande.`,
      corps: `<div class="wrap">${fil([[t.rouleaux.titre, '/rouleaux/'], [L.nom]])}
<div class="produit"><div class="galerie"><div class="scene">${visuelRouleau(L)}</div></div>
<div class="achat">${pastille(L)}<h1>${esc(L.nom)} en rouleau</h1>
<p class="prix-grand"><span>${esc(t.produit.surDemande)}</span></p><p>${esc(t.rouleaux.demandeTexte)}</p>
${demandeBloc(remplir(t.whatsapp.demandeRouleau, { gamme: L.nom }), { label: t.rouleaux.metres })}
${aussi}${specsRol}
</div></div></div>`,
    });
    continue;
  }
  const pRoul = Math.round(r.prixMetre * r.longueur * (1 - remises.rouleauEntier.pourcentage / 100));
  ajouter(r.url, {
    titre: `Toile ${L.nom} en rouleau`, description: `${L.accroche} Largeur ${r.largeur.toFixed(2).replace('.', ',')} m, au mètre ou au rouleau de ${r.longueur} m.`,
    corps: `<div class="wrap" data-rouleau="${r.sku}">${fil([[t.rouleaux.titre, '/rouleaux/'], [L.nom]])}
<div class="produit"><div class="galerie"><div class="scene">${visuelRouleau(L)}</div></div>
<div class="achat">${pastille(L)}<h1>${esc(L.nom)} en rouleau</h1>
<p class="prix-grand"><span data-prix-unit>${dh(r.prixMetre)}</span> <small data-unite>${esc(t.rouleaux.parMetre)}</small></p>
${r.provisoire ? `<p class="note-provisoire">${esc(t.produit.provisoire)}</p>` : ''}
<div class="choix-groupe" role="group"><button type="button" class="choix" data-mode="metre" aria-pressed="true"><b>${esc(t.rouleaux.auMetre)}</b><span>${dh(r.prixMetre)} / m</span></button><button type="button" class="choix" data-mode="rouleau" aria-pressed="false"><b>${esc(remplir(t.rouleaux.rouleauEntier, { m: r.longueur }))}</b><span>${dh(pRoul)}</span><em>−${remises.rouleauEntier.pourcentage}&nbsp;%</em></button></div>
<div class="ajout"><label for="qte" data-label-qte>${esc(t.rouleaux.metres)}</label><div class="stepper"><button type="button" data-moins aria-label="Moins">−</button><input id="qte" type="number" inputmode="numeric" min="1" max="999" value="1" data-qte><button type="button" data-plus aria-label="Plus">+</button></div>
<button type="button" class="btn large" data-ajouter>${esc(t.produit.ajouter)}</button></div>
<p class="total-ligne" data-total-ligne></p>
${aussi}${specsRol}
</div></div></div>`,
  });
}

// Écoles
ajouter('/ecoles/', {
  titre: t.ecoles.titre, description: t.ecoles.intro,
  corps: `<div class="wrap">${fil([[t.ecoles.titre]])}<h1>${esc(t.ecoles.titre)}</h1><p class="lead">${esc(t.ecoles.intro)}</p>
<div class="duo"><ul class="coches grand">${t.ecoles.points.map(x => `<li>${x}</li>`).join('')}</ul><div>${staffelBloc()}<p class="note">La remise compte toutes les toiles d’une même gamme dans le panier, tous formats confondus.</p></div></div>
<h2>${esc(t.ecoles.packsTitre)}</h2><div class="packs">${t.ecoles.packs.map(pk => {
    const items = pk.lignes.map(([g, fm, q]) => ({ p: toiles.find(x => x.ligne === g && x.format === fm), q })).filter(x => x.p);
    const n = items.reduce((a, x) => a + x.q, 0); const pal = palierPour(remises, n);
    const tot = items.reduce((a, x) => a + x.q * (pal ? prixRemise(remises, x.p.prix, pal.pourcentage) : x.p.prix), 0);
    return `<div class="pack"><div class="pack-img">${visuelToile(LG[items[0].p.ligne], { l: items[0].p.l, h: items[0].p.h, id: items[0].p.format }, '30', 30)}</div><h3>${esc(pk.nom)}</h3><p class="mono">${esc(pk.texte)}</p><p class="prix">${dh(Math.round(tot * 100) / 100)}${pal ? ` <em>−${pal.pourcentage}&nbsp;%</em>` : ''}</p><button type="button" class="btn" data-pack-ecole='${esc(JSON.stringify(items.map(x => [x.p.sku, x.q])))}'>${esc(t.ecoles.ajouterPack)}</button></div>`;
  }).join('')}</div>
<p class="plus"><a class="btn wa-btn" target="_blank" rel="noopener" href="${waUrl(t.whatsapp.bonjour + ', je commande pour un établissement : ')}">${esc(t.produit.whatsapp)}</a></p></div>`,
});

// Quelle toile
{
  const ls = GAMMES;
  const rij = (k, f) => `<tr><th scope="row">${esc(k)}</th>${ls.map(L => `<td>${f(L)}</td>`).join('')}</tr>`;
  ajouter('/quelle-toile/', {
    titre: t.quelleToile.titre, description: t.quelleToile.intro,
    corps: `<div class="wrap">${fil([[t.quelleToile.titre]])}<h1>${esc(t.quelleToile.titre)}</h1><p class="lead">${esc(t.quelleToile.intro)}</p>
<div class="table-scroll"><table class="compare"><thead><tr><th></th>${ls.map(L => `<th scope="col">${pastille(L)}</th>`).join('')}</tr></thead><tbody>
${rij('Pour qui', L => esc(L.pourQui))}${rij('Toile', L => esc(L.toile))}${rij('Composition', L => esc(L.composition))}${rij('Grammage', L => L.grammage ? `${L.grammage} g/m²` : '—')}${rij('Apprêt', L => esc(L['apprêt']))}${rij('Grain', L => esc(L.grain))}
${rij('Châssis', () => `Pin nordique ${formatsCfg.profondeurMm} mm`)}${rij('Formats', L => `${toiles.filter(p => p.ligne === L.id).length}`)}${rij('Prix 40 × 50', L => { const p = toiles.find(x => x.ligne === L.id && x.format === '40x50'); return p ? dh(p.prix) + (L.provisoire ? ' <small>(provisoire)</small>' : '') : '—'; })}
${rij('Pack classe 30', L => L.packClasse ? 'Oui' : '—')}${rij('', L => `<a class="btn petit" href="${lien(`/toiles/${L.id}/`)}">Voir ${esc(L.nom)}</a>`)}
</tbody></table></div><ul class="coches grand">${t.quelleToile.conseil.map(x => `<li>${x}</li>`).join('')}</ul></div>`,
  });
}

// Livraison
ajouter('/livraison/', {
  titre: t.livraisonPage.titre, description: t.livraisonPage.intro,
  corps: `<div class="wrap etroit">${fil([[t.livraisonPage.titre]])}<h1>${esc(t.livraisonPage.titre)}</h1><p class="lead">${esc(t.livraisonPage.intro)}</p>
<table class="specs large"><thead><tr><th>Où</th><th>Comment</th><th>Délai</th><th>Frais</th></tr></thead><tbody>
${livraison.zones.map(z => `<tr><td>${Array.isArray(z.villes) ? esc(z.villes.join(' et ')) : 'Reste du Maroc'}</td><td>${esc(z.mode)}</td><td>${esc(z.delai)}</td><td>${dh(z.frais)}${z.gratuitDes != null ? `, gratuit dès ${dh(z.gratuitDes)}` : ''}${z.provisoire ? ' <small>(à confirmer)</small>' : ''}</td></tr>`).join('')}
${livraison.retrait.actif ? `<tr><td>${esc(livraison.retrait.nom)}</td><td>Vous passez nous voir</td><td>Sur rendez-vous</td><td>Gratuit</td></tr>` : ''}</tbody></table>
${livraison.zones.filter(z => z.messageGrandFormat).map(z => `<p class="note">${esc(z.messageGrandFormat)}</p>`).join('')}
<h2>${esc(t.livraisonPage.paiementTitre)}</h2><p>${esc(t.livraisonPage.paiementTexte)}</p>
<h2>${esc(t.livraisonPage.retourTitre)}</h2><p>${esc(remplir(t.livraisonPage.retourTexte, vars))}</p></div>`,
});

ajouter('/a-propos/', {
  titre: t.aPropos.titre, description: t.aPropos.texte[0],
  corps: `<div class="wrap">${fil([[t.aPropos.titre]])}<div class="duo"><div><h1>${esc(t.aPropos.titre)}</h1>${t.aPropos.texte.map(x => `<p class="lead">${esc(x)}</p>`).join('')}<p class="origine-ligne">${esc(t.origine)}</p></div>
<div class="photos"><img src="${asset('/assets/img/atelier.jpg')}" alt="Châssis en pin dans l’atelier" width="1400" height="921"><img src="${asset('/assets/img/chassis.jpg')}" alt="Châssis prêts à être entoilés" loading="lazy" width="1000" height="861"></div></div></div>`,
});

ajouter('/contact/', {
  titre: t.contact.titre, description: t.contact.intro,
  corps: `<div class="wrap etroit">${fil([[t.contact.titre]])}<h1>${esc(t.contact.titre)}</h1><p class="lead">${esc(t.contact.intro)}</p>
<div class="duo"><div><p><a class="btn wa-btn" target="_blank" rel="noopener" href="${waUrl(t.whatsapp.bonjour)}">WhatsApp ${esc(site.telephone)}</a></p>
<p class="mono">E-mail : <a href="mailto:${esc(site.email)}">${esc(site.email)}</a><br>Téléphone : ${esc(site.telephone)}<br>${esc(site.horaires)}</p></div>
<form class="formulaire" data-contact><h2>${esc(t.contact.formTitre)}</h2><label>${esc(t.contact.nom)}<input name="nom" required autocomplete="name"></label><label>${esc(t.contact.message)}<textarea name="message" rows="5" required></textarea></label><button class="btn" type="submit">${esc(t.contact.envoyer)}</button></form></div></div>`,
});

ajouter('/faq/', {
  titre: 'Questions fréquentes', description: t.faq[0].r,
  jsonld: JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: t.faq.map(x => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.r } })) }),
  corps: `<div class="wrap etroit">${fil([['FAQ']])}<h1>Questions fréquentes</h1>${t.faq.map(x => `<details class="faq"><summary>${esc(x.q)}</summary><p>${esc(x.r)}</p></details>`).join('')}</div>`,
});

for (const [chemin, cle, titre] of [['/cgv/', 'cgv', t.pied.cgv], ['/mentions-legales/', 'mentions', t.pied.mentions], ['/confidentialite/', 'confidentialite', t.pied.confidentialite]]) {
  ajouter(chemin, {
    titre, description: titre,
    corps: `<div class="wrap etroit legal">${fil([[titre]])}<h1>${esc(titre)}</h1><p class="note-provisoire">${esc(t.legal.avertissement)}</p>${t.legal[cle].map(([h, p]) => `<h2>${esc(h)}</h2><p>${esc(remplir(p, vars))}</p>`).join('')}</div>`,
  });
}

// Winkelwagen, afrekenen, bevestiging (inhoud komt uit app.js)
page('/panier/', { titre: t.panier.titre, corps: `<div class="wrap">${fil([[t.panier.titre]])}<h1>${esc(t.panier.titre)}</h1><div data-panier></div></div>` });
page('/commande/', {
  titre: t.commande.titre, classe: 'commande',
  corps: `<div class="wrap">${fil([[t.panier.titre, '/panier/'], [t.commande.titre]])}<h1>${esc(t.commande.titre)}</h1><p class="lead">${esc(t.commande.intro)}</p>
<form class="caisse" data-caisse novalidate><div class="formulaire">
<label>${esc(t.commande.nom)} *<input name="nom" required autocomplete="name"></label>
<label>${esc(t.commande.telephone)} *<input name="telephone" type="tel" required autocomplete="tel" inputmode="tel" placeholder="06 12 34 56 78"><small>${esc(t.commande.telephoneAide)}</small></label>
<label>${esc(t.commande.ville)} *<select name="ville" required autocomplete="address-level2"><option value="">—</option>${livraison.villes.map(v => `<option>${esc(v)}</option>`).join('')}</select></label>
<fieldset class="modes"><legend>${esc(t.commande.mode)}</legend><label class="radio"><input type="radio" name="mode" value="livraison" checked> <span data-mode-livraison>Livraison à l’adresse</span></label>${livraison.retrait.actif ? `<label class="radio"><input type="radio" name="mode" value="retrait"> ${esc(livraison.retrait.nom)} · gratuit</label>` : ''}</fieldset>
<label data-adresse>${esc(t.commande.adresse)} *<textarea name="adresse" rows="2" required autocomplete="street-address"></textarea></label>
<label>${esc(t.commande.remarque)}<textarea name="remarque" rows="2"></textarea></label>
<label class="check"><input type="checkbox" name="etablissement" data-etab> ${esc(t.commande.etablissement)}</label>
<div class="etab" data-etab-champs hidden><label>${esc(t.commande.nomEtablissement)} *<input name="nomEtablissement"></label><label>${esc(t.commande.ice)} *<input name="ice" inputmode="numeric"></label><p class="note">${esc(t.commande.factureInfo)}</p>
${site.paiement.virementEcoles ? `<fieldset><legend>${esc(t.commande.paiement)}</legend><label class="radio"><input type="radio" name="paiement" value="livraison" checked> ${esc(t.commande.paiementLivraison)}</label><label class="radio"><input type="radio" name="paiement" value="virement"> ${esc(t.commande.paiementVirement)}</label></fieldset>` : ''}</div>
<label class="check"><input type="checkbox" name="cgv" required> <span>${remplir(t.commande.cgv, { cgv: lien('/cgv/') })}</span></label>
</div><aside class="recap" data-recap></aside></form></div>`,
});
page('/merci/', { titre: t.merci.titre, corps: `<div class="wrap etroit" data-merci></div>` });
page('/404', { titre: 'Page introuvable', corps: `<div class="wrap etroit"><h1>Page introuvable</h1><p class="lead">Cette page n’existe pas ou plus.</p><p><a class="btn" href="${lien('/toiles/')}">${esc(t.accueil.cta)}</a></p></div>` });

// ---------- gegevens voor app.js ----------
const donnees = {
  site: { nom: site.nom, whatsapp: site.whatsapp, telephone: site.telephone, email: site.email, commandes: site.commandes, paiement: site.paiement, mesure: site.mesure },
  remises, livraison,
  lignes: Object.fromEntries(lignes.map(l => [l.id, { nom: l.nom, couleur: l.couleur, provisoire: !!l.provisoire }])),
  produits: Object.fromEntries([...toiles, ...rouleaux].map(p => [p.sku, p])),
  t: { panier: t.panier, commande: t.commande, merci: t.merci, whatsapp: t.whatsapp, produit: { ajoute: t.produit.ajoute, parPiece: t.produit.parPiece }, rouleaux: t.rouleaux, menu: t.menu },
};
mkdirSync(join(SORTIE, 'assets'), { recursive: true });
writeFileSync(join(SORTIE, 'assets/donnees.js'), `/* Gegenereerd door tools/build.mjs uit config/ en content/. Niet met de hand aanpassen. */\nwindow.EDA=${JSON.stringify(donnees)};\n`);

// ---------- catalogusfeed (Meta / WhatsApp / Facebook) ----------
{
  const csv = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const kop = ['id', 'title', 'description', 'availability', 'condition', 'price', 'link', 'image_link', 'brand', 'size', 'material', 'item_group_id', 'product_type'];
  const rijen = toiles.filter(p => !LG[p.ligne].provisoire).map(p => {
    const L = LG[p.ligne];
    const pc = prixRemise(remises, p.prix, palierTuile.pourcentage);
    return [p.sku, `Toile ${L.nom} ${p.l} × ${p.h} cm`,
      `Toile ${L.toile.toLowerCase()} ${L.grammage ? L.grammage + ' g/m², ' : ''}${L['apprêt'].toLowerCase()}, tendue à la main sur châssis en pin nordique ${formatsCfg.profondeurMm} mm dans notre atelier au Maroc. Format ${p.l} × ${p.h} cm. ${palierTuile.label} : ${dh(pc).replace('\u00a0', ' ')} la toile. Livraison partout au Maroc, paiement à la livraison.`,
      'in stock', 'new', `${p.prix.toFixed(2)} MAD`, site.domaine + p.url, `${site.domaine}/assets/img/catalogue/${p.ligne}-${p.format}.png`, site.nom, `${p.l} × ${p.h} cm`, L.toile, `EDA-${L.code}`, `Toiles > ${L.nom}`].map(csv).join(',');
  });
  mkdirSync(join(SORTIE, 'feed'), { recursive: true });
  writeFileSync(join(SORTIE, 'feed/catalogus.csv'), [kop.join(','), ...rijen].join('\n') + '\n');
}

if (!PREVIEW) {
  writeFileSync(join(SORTIE, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap.map(u => `  <url><loc>${esc(u)}</loc></url>`).join('\n')}\n</urlset>\n`);
  writeFileSync(join(SORTIE, 'robots.txt'), site.indexation?.autoriser ? `User-agent: *\nAllow: /\nSitemap: ${site.domaine}/sitemap.xml\n` : `User-agent: *\nDisallow: /\n`);
} else {
  for (const f of ['assets/style.css', 'assets/app.js', 'assets/logo', 'assets/img', 'favicon.svg', 'favicon.ico', 'apple-touch-icon.png', 'site.webmanifest']) {
    if (existsSync(join(RACINE, f))) cpSync(join(RACINE, f), join(SORTIE, f), { recursive: true });
  }
}
console.log(`Klaar: ${sitemap.length} pagina's, ${toiles.length} doeken, ${rouleaux.length} rollen → ${SORTIE}`);
