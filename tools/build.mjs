#!/usr/bin/env node
// Bouwt de hele site uit config/ en content/, in het Frans (standaard) en het Engels (onder /en/).
//   node tools/build.mjs                 → schrijft de site in de map van de repo (voor GitHub Pages)
//   node tools/build.mjs --preview DIR   → losse preview met relatieve links (index.html), in DIR
//   --lang fr|en                         → alleen die taal (zonder --lang worden alle talen gebouwd)
import { mkdirSync, writeFileSync, cpSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { chargerDonnees, palierPour, prixRemise, LANGUES } from './lib/donnees.mjs';
import { sprite, visuelToile, visuelGammes, visuelRouleau } from './lib/visuel.mjs';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
if (!args.includes('--lang')) {
  for (const l of LANGUES) execFileSync(process.execPath, [fileURLToPath(import.meta.url), ...args, '--lang', l], { stdio: 'inherit' });
  process.exit(0);
}
const LANGUE = args[args.indexOf('--lang') + 1];
if (!LANGUES.includes(LANGUE)) throw new Error(`Onbekende taal: ${LANGUE}`);
const PREFIXE = LANGUE === 'fr' ? '' : `/${LANGUE}`;
const PREVIEW = args.includes('--preview');
const SORTIE = PREVIEW ? args[args.indexOf('--preview') + 1] : RACINE;
if (PREVIEW && !SORTIE) throw new Error('--preview heeft een map nodig');

const D = chargerDonnees(RACINE, LANGUE);
const { site, remises, formatsCfg, formats, formatsDe, lignes, livraison, surMesure, t, toiles, rouleaux } = D;
const GAMMES = lignes.filter(l => l.type !== 'matiere' && l.surChassis);
const MATIERES = lignes.filter(l => l.type === 'matiere');
const LG = Object.fromEntries(lignes.map(l => [l.id, l]));
// Rubriek van een lijn: de reeks onder /toiles/, de matières onder /matieres/.
const rubrique = L => L.type === 'matiere' ? ['/matieres/', t.matieres.titre] : ['/toiles/', t.toiles.titre];
const SPRITE = sprite(RACINE);
const annee = new Date().getFullYear();

// ---------- hulpjes ----------
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const remplir = (s, v) => String(s).replace(/\{(\w+)\}/g, (m, k) => (v[k] ?? m));
const dec = n => n.toFixed(2).replace('.', t.decimal ?? ',');
const dh = n => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace('.', ',')).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f') + '\u00a0DH';
// Bedrijfsgegevens die nog niet bekend zijn ([…] of leeg) worden in de juridische teksten weggelaten
// of vervangen door een nette standaardtekst uit content (legal.ontbreekt), zodat de site live kan.
const rempli = v => !!v && !/\[/.test(String(v));
const connu = v => rempli(v) && !/compl|cours|pending/i.test(String(v));
const soc = site.societe || {};
const LO = t.legal?.ontbreekt || {};
const vars = {
  ...site, ...soc, jours: livraison.retourJours, annee,
  // Geen "en cours" op de site (besluit K, 4 dec): statut, RC/ICE/IF/patente en CNDP verschijnen pas als ze echt ingevuld zijn.
  identite: [rempli(soc.formeJuridique) && rempli(soc.capital) ? remplir(LO.formeCapital, soc) : rempli(soc.formeJuridique) ? soc.formeJuridique : ''].filter(Boolean).map(x => ', ' + x).join(''),
  directeurPublication: rempli(soc.directeurPublication) ? soc.directeurPublication : remplir(LO.directeur, soc),
  identifiants: [['RC', soc.rc], ['ICE', soc.ice], ['IF', soc.if], ['Patente', soc.patente]].filter(([, v]) => connu(v)).map(([k, v]) => `${k}${t.langue === 'fr' ? '\u00a0' : ''}: ${v}`).join(' · ').replace(/.$/, '$&.'),
  cndpPhrase: connu(soc.cndp) ? remplir(LO.cndpPhrase, { cndp: soc.cndp }) : '',
};
const waUrl = txt => `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(txt)}`;
const palierTuile = remises.paliers.find(p => p.min === remises.palierTuile) || remises.paliers.at(-1);

// Links worden altijd absoluut geschreven; in preview-modus zet page() ze om naar relatieve links.
// lien() zet de taal ervoor (/en/…); asset() niet: css, js en beelden zijn voor alle talen gelijk.
const lien = vers => vers.startsWith('/') ? PREFIXE + vers : vers;
const asset = p => p;
// Cache-buster voor css/js/data: hash van de bronnen, zodat browsers na een wijziging nooit een oude versie tonen.
const VERSIE = (() => { const h = createHash('sha1'); for (const f of ['assets/style.css', 'assets/app.js', ...['config', 'content'].flatMap(d => readdirSync(join(RACINE, d)).sort().map(x => `${d}/${x}`))]) h.update(readFileSync(join(RACINE, f))); return h.digest('hex').slice(0, 8); })();
const vers = p => `${p}?v=${VERSIE}`;
const U = t.ui;
const profondeur = chemin => chemin === '/404' ? 0 : chemin.split('/').filter(Boolean).length;
function relatif(html, chemin) {
  const haut = '../'.repeat(profondeur(chemin));
  return html.replace(/(href|src)="\/(?!\/)([^"#?]*)([^"]*)"/g, (m, attr, pad, reste) => {
    let rel = haut + pad;
    if (rel === '' || rel.endsWith('/')) rel += 'index.html';
    return `${attr}="${rel}${reste}"`;
  }).replace(/srcset="([^"]*)"/g, (m, v) => `srcset="${v.replace(/(^|,\s*)\/(?!\/)/g, `$1${haut}`)}"`);
}

// Fiche technique bewust kort (zoals Van Beek / Gerstaecker): doek, gewicht, grondering.
const fiche = (L) => [
  [t.produit.champs.toile, `${L.toile} · Caravaggio${L.article ? ` ${U.numero} ${L.article}` : ''} (${U.italie})`],
  [t.produit.champs.grammage, L.grammage ? `${L.grammageEnviron ? '±' : ''}${L.grammage} g/m²` : '—'],
  [t.produit.champs.apprêt, L['apprêt']],
];

const points = L => `<span class="pts" role="img" aria-label="${esc(remplir(U.niveau, { n: L.niveau }))}" style="--c:${L.couleur}">${[1, 2, 3].map(i => `<i class="${i <= L.niveau ? 'on' : ''}"></i>`).join('')}</span>`;
const carav = (classe = '') => `<span class="caravaggio ${classe}">${site.caravaggio?.logo ? `<img src="${asset(site.caravaggio.logo)}" alt="Caravaggio" height="44" width="44">` : ''}<span>${esc(t.caravaggio)}</span></span>`;
// Echte productfoto's (assets/img/produits/<naam>.jpg) gaan voor; zonder foto blijft de tekening.
const photo = (nom, alt, sinon, lazy = true) => existsSync(join(RACINE, `assets/img/produits/${nom}.jpg`))
  ? `<img class="visuel photo" src="${asset(`/assets/img/produits/${nom}.jpg`)}" alt="${esc(alt)}" width="1000" height="1000"${lazy ? ' loading="lazy"' : ''}>` : sinon();
const visuelRol = (L, lazy) => photo(`rol-${L.id}`, remplir(U.enRouleau, { gamme: L.nom }), () => visuelRouleau(L), lazy);
// Blender-renders zonder maat op het etiket (3 dec): één beeld per lijn voor alle formaten. Zonder render: foto 40x50 alleen bij 40x50, anders de tekening.
const visuelMatiere = (L, k, lazy, f = { l: 40, h: 50, id: '40x50' }) => {
  const alt = remplir(U.toileNom, { nom: `${L.nom} ${f.l} × ${f.h}` }), dessin = () => visuelToile(L, f, k === 'drie' ? '3' : '1', k === 'drie' ? 3 : 1);
  return photo(`doek-${L.id}-${k}`, alt, () => f.id === '40x50' ? photo(`doek-${L.id}-40x50-${k}`, alt, dessin, lazy) : dessin(), lazy);
};
const pastille = L => `<span class="pastille">${L.niveau ? points(L) : `<i class="carre" style="background:${L.couleur}"></i>`}${esc(L.nom)}</span>`;

// ---------- vaste delen ----------
function entete(chemin) {
  // Taalknop: zelfde pagina in de andere taal.
  const autre = LANGUE === 'fr' ? 'en' : 'fr';
  const versAutre = (autre === 'fr' ? '' : `/${autre}`) + (chemin === '/404' ? '/' : chemin);
  const langue = `<a class="langue" href="${versAutre}" hreflang="${autre}" lang="${autre}" title="${esc(U.langueAutre)}">${esc(U.langueAutreCourt)}<span class="vh"> · ${esc(U.langueAutre)}</span></a>`;
  const b = site.banniere?.actif && site.banniere.texte ? `<div class="banniere">${esc(site.banniere.texte)}</div>` : '';
  return `${b}<div class="barre">${t.barreHaut.split(' · ').map(x => `<span class="nw">${esc(x)}</span>`).join('<span class="sep"> · </span>')}</div>
<header class="tete"><div class="wrap tete-in">
<a class="logo" href="${lien('/')}"><img src="${asset('/assets/logo/logo-liggend-blauw.svg')}" alt="${esc(site.nom)}" width="230" height="26"><span class="signature">${esc(t.signature)}</span></a>
<nav class="menu" id="menu" aria-label="${esc(U.menuPrincipal)}">
<a href="${lien('/toiles/')}">${esc(t.menu.toiles)}</a><a href="${lien('/matieres/')}">${esc(t.menu.matieres)}</a><a href="${lien('/rouleaux/')}">${esc(t.menu.rouleaux)}</a><a href="${lien('/sur-mesure/')}">${esc(t.menu.surMesure)}</a><a href="${lien('/ecoles/')}">${esc(t.menu.ecoles)}</a>
<form class="cherche" role="search" data-cherche><label class="vh" for="q">${esc(t.menu.recherche)}</label><input id="q" name="q" type="search" inputmode="search" placeholder="${esc(t.menu.recherche)}" autocomplete="off"></form>
</nav>
<a class="panier-lien" href="${lien('/panier/')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2.4 11h11l2-8H7" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="9" cy="19.5" r="1.6"/><circle cx="17" cy="19.5" r="1.6"/></svg><span class="vh">${esc(t.menu.panier)}</span><span class="compte" data-compte>0</span></a>
${langue}
<button class="burger" type="button" aria-controls="menu" aria-expanded="false" data-burger><span class="vh">${esc(U.menu)}</span><i></i><i></i><i></i></button>
</div></header>`;
}

function pied() {
  const s = site.societe;
  return `<footer class="pied"><div class="wrap pied-in">
<div><img src="${asset('/assets/logo/logo-liggend-wit.svg')}" alt="${esc(site.nom)}" width="260" height="30" class="pied-logo"><p>${esc(t.pied.texte)}</p>
<p class="mono">WhatsApp <a href="https://wa.me/${site.whatsapp}">${esc(site.telephone)}</a><br><a href="mailto:${esc(site.email)}">${esc(site.email)}</a><br>${esc(t.pied.serviceClient)}<br>${site.horaires.split(' · ').map(x => `<span class="nw">${esc(x)}</span>`).join('\u00a0· ')}</p><p class="pied-siege"><b>${esc(t.pied.siege)}</b>${t.langue === 'fr' ? '\u00a0' : ''}: ${esc(site.adresseAffichee)}<br><small>${esc(t.pied.enLigne)}</small></p></div>
<div><h2>${esc(t.menu.toiles)}</h2>${GAMMES.map(l => `<a href="${lien(`/toiles/${l.id}/`)}">${esc(l.nom)}</a>`).join('')}${MATIERES.map(l => `<a href="${lien(`/matieres/${l.id}/`)}">${esc(l.nom)}</a>`).join('')}<a href="${lien('/rouleaux/')}">${esc(t.menu.rouleaux)}</a><a href="${lien('/quelle-toile/')}">${esc(t.quelleToile.titre)}</a></div>
<div><h2>${esc(t.pied.aide)}</h2><a href="${lien('/ecoles/')}">${esc(t.menu.ecoles)}</a><a href="${lien('/livraison/')}">${esc(t.livraisonPage.titre)}</a><a href="${lien('/faq/')}">${esc(U.faqCourt ?? 'FAQ')}</a><a href="${lien('/a-propos/')}">${esc(t.aPropos.titre)}</a><a href="${lien('/contact/')}">${esc(t.contact.titre)}</a></div>
<div><h2>${esc(t.pied.liens)}</h2><a href="${lien('/cgv/')}">${esc(t.pied.cgv)}</a><a href="${lien('/mentions-legales/')}">${esc(t.pied.mentions)}</a><a href="${lien('/confidentialite/')}">${esc(t.pied.confidentialite)}</a></div>
</div><div class="wrap pied-bas"><span>${esc(remplir(t.pied.copyright, vars))}</span>${(ids => ids.length ? `<span>${esc([s.raisonSociale, ...ids].join(' · '))}</span>` : '')([['RC', s.rc], ['ICE', s.ice]].filter(([, v]) => connu(v)).map(([k, v]) => `${k} ${v}`))}</div></footer>
<a class="wa-flottant" aria-label="WhatsApp" href="${waUrl(t.whatsapp.bonjour)}" data-wa target="_blank" rel="noopener"><svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M16 3a13 13 0 0 0-11.2 19.6L3 29l6.6-1.7A13 13 0 1 0 16 3zm0 23.6c-2 0-3.9-.5-5.6-1.5l-.4-.2-3.9 1 1-3.8-.3-.4A10.6 10.6 0 1 1 16 26.6zm5.8-7.9c-.3-.2-1.9-.9-2.2-1-.3-.1-.5-.2-.7.2l-1 1.2c-.2.2-.4.2-.7.1a8.7 8.7 0 0 1-4.3-3.8c-.3-.6.3-.5.9-1.6.1-.2 0-.4 0-.5l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.2.2 2.1 3.2 5.1 4.5 1.9.8 2.6.9 3.6.7.6-.1 1.9-.8 2.1-1.5.3-.7.3-1.3.2-1.5l-.1-.4z"/></svg><span>${esc(t.whatsapp.bouton)}</span></a>
<div class="toast" role="status" aria-live="polite" data-toast></div>
<div class="cookies" hidden data-cookies><p>${esc(t.cookies.texte)} <a href="${lien('/confidentialite/')}">${esc(t.pied.confidentialite)}</a></p><div><button type="button" class="btn" data-cookie="oui">${esc(t.cookies.accepter)}</button><button type="button" class="btn ghost" data-cookie="non">${esc(t.cookies.refuser)}</button></div></div>`;
}

function page(chemin, { titre, description = t.accueil.intro, corps, jsonld = '', classe = '' }) {
  if (chemin === '/404' && PREFIXE) return null; // GitHub Pages kent één 404-pagina
  const complet = chemin === '/404' ? chemin : PREFIXE + chemin;
  const canon = site.domaine + complet;
  const alternates = chemin === '/404' ? '' : LANGUES.map(l => `<link rel="alternate" hreflang="${l}" href="${esc(site.domaine + (l === 'fr' ? '' : '/' + l) + chemin)}">`).join('') + `<link rel="alternate" hreflang="x-default" href="${esc(site.domaine + chemin)}">\n`;
  const html = `<!DOCTYPE html>
<html lang="${t.langue}" dir="${t.direction}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titre)}${chemin === '/' ? '' : ' · ' + esc(site.nom)}</title>
<meta name="description" content="${esc(description)}">
${site.indexation?.autoriser ? '' : '<meta name="robots" content="noindex">\n'}<link rel="canonical" href="${esc(canon)}">
${alternates}<meta property="og:title" content="${esc(titre)}"><meta property="og:description" content="${esc(description)}"><meta property="og:image" content="${esc(site.domaine)}/assets/logo/avatar-social-blauw.png"><meta property="og:url" content="${esc(canon)}"><meta property="og:locale" content="${esc(t.locale)}">
<meta name="theme-color" content="#2C336F">
<link rel="icon" href="${asset('/favicon.ico?v=2')}" sizes="48x48"><link rel="icon" href="${asset('/favicon.svg?v=2')}" type="image/svg+xml"><link rel="apple-touch-icon" href="${asset('/apple-touch-icon.png?v=2')}"><link rel="manifest" href="${asset('/site.webmanifest')}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@75,800&family=IBM+Plex+Mono:wght@500&family=Instrument+Serif:ital@1&family=Inter:wght@400;600;700&display=swap">
<link rel="stylesheet" href="${asset(vers('/assets/style.css'))}">
${jsonld ? `<script type="application/ld+json">${jsonld.replace(/</g, '\\u003c')}</script>` : ''}
</head>
<body class="${classe}" data-racine="${PREVIEW ? '../'.repeat(profondeur(complet)) : '/'}" data-mode="${PREVIEW ? 'preview' : 'prod'}">
<a class="vh focus" href="#contenu">${esc(U.allerContenu)}</a>
${SPRITE}
${entete(chemin)}
<main id="contenu">
${corps}
</main>
${pied()}
<script src="${asset(vers(FICHIER_DONNEES))}"></script>
<script src="${asset(vers('/assets/app.js'))}"></script>
</body>
</html>
`;
  const dest = chemin === '/404' ? join(SORTIE, '404.html') : join(SORTIE, complet, 'index.html');
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, PREVIEW ? relatif(html, complet) : html);
  return canon;
}

const fil = items => `<nav class="fil" aria-label="${esc(U.filAriane)}"><a href="${lien('/')}">${esc(U.accueil)}</a>${items.map(([n, u]) => u ? `<span>/</span><a href="${lien(u)}">${esc(n)}</a>` : `<span>/</span><span aria-current="page">${esc(n)}</span>`).join('')}</nav>`;

function tuile(p) {
  const L = LG[p.ligne];
  const pt = prixRemise(remises, p.prix, palierTuile.pourcentage);
  return `<a class="tuile" href="${lien(p.url)}" data-gamme="${p.ligne}" data-forme="${p.forme}" data-taille="${p.taille}" data-format="${p.format}">
<div class="tuile-img">${visuelMatiere(L, 'enkel', true, { l: p.l, h: p.h, id: p.format })}</div>
<div class="tuile-txt">${pastille(L)}<h3>${p.l} × ${p.h}<small> cm</small></h3><p class="prix">${dh(p.prix)} <small>${esc(t.toiles.parPiece)}</small></p><p class="dès">${esc(remplir(t.toiles.aPartirDe, { prix: dh(pt) }))}</p></div></a>`;
}

// Staffel als 'echelle': prijs per doek die zakt per aantal (voorbeeld 40×50 van de lijn). Stijl via config/site.json staffelStijl of env STAFFEL.
const STAFFEL_STIJL = process.env.STAFFEL || site.staffelStijl || 'blokken';
const echelle = (L = LG.essentiel) => {
  const p = toiles.find(x => x.ligne === L.id && x.format === '40x50') || toiles.find(x => x.ligne === L.id);
  if (!p) return staffelBlokken();
  const E = t.echelle;
  const rij = [[E.normal, p.prix, E.prixNormal], ...remises.paliers.map(pl => [remplir(E.des, { n: pl.min }), prixRemise(remises, p.prix, pl.pourcentage), `−${pl.pourcentage}\u00a0% · ${pl.nom}`])];
  return `<div class="echelle">${rij.map(([q, prix, r], i) => `<div class="pal${i ? '' : ' base'}" style="--i:${i}"><span class="q">${esc(q)}</span><b>${dh(prix)}</b><span class="r">${esc(r)}</span></div>`).join('')}</div><p class="echelle-ex">${esc(remplir(E.exemple, { gamme: L.nom, format: `${p.l} × ${p.h}` }))}</p>`;
};
const staffelBloc = (L) => STAFFEL_STIJL === 'echelle' ? echelle(L) : staffelBlokken();
const staffelBlokken = () => `<div class="staffel">${remises.paliers.map(p => `<div><b>${esc(remplir(t.produit.economie, { pct: p.pourcentage }))}</b><span>${esc(p.label)}</span></div>`).join('')}</div>`;

const provisoireNote = L => L.provisoire ? `<p class="note-provisoire">${esc(t.produit.provisoire)}</p>` : '';

// ---------- pagina's ----------
const sitemap = [];
const ajouter = (chemin, opts) => { page(chemin, opts); sitemap.push(chemin); };
// Sfeerfoto's (echte foto's, geen tekeningen): webp in twee breedtes, alt uit content (t.sfeer).
const SFEER = { atelier: [1600, 900], achterkantGroot: [1086, 1448, 'staand'], hoekVouw: [1600, 1064, 'hoek'] };
const sfeer = (n, sizes, lazy = true) => { const [w, h, cls] = SFEER[n]; return `<img class="sfeer${cls ? ` ${cls}` : ''}" src="${asset(`/assets/img/sfeer/${n.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}-1600.webp`)}" srcset="${asset(`/assets/img/sfeer/${n.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}-800.webp`)} 800w, ${asset(`/assets/img/sfeer/${n.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}-1600.webp`)} ${w}w" sizes="${sizes}" width="${w}" height="${h}" alt="${esc(t.sfeer[n])}"${lazy ? ' loading="lazy"' : ' fetchpriority="high"'}>`; };
// Latdikte per formaat: groot (≥ traverseDesCm aan één zijde) krijgt de dikkere lat en de traverse.
const mmPour = p => Math.max(p.l, p.h) >= formatsCfg.traverseDesCm ? (formatsCfg.profondeurGrandMm ?? formatsCfg.profondeurMm) : formatsCfg.profondeurMm;
// Traverse per formaat: geen, één middenlat (≥ traverseDesCm) of in kruis (≥ traverseCroixDesCm).
const traversePour = p => { const m = Math.max(p.l, p.h); return m >= (formatsCfg.traverseCroixDesCm ?? Infinity) ? 'croix' : m >= formatsCfg.traverseDesCm ? 'centre' : ''; };
const FICHIER_DONNEES = LANGUE === 'fr' ? '/assets/donnees.js' : `/assets/donnees-${LANGUE}.js`;

// Accueil
{
  const populaires = ['30x40', '40x50', '50x70', '60x80'].map(f => toiles.find(p => p.ligne === 'essentiel' && p.format === f)).filter(Boolean);
  ajouter('/', {
    titre: `${site.nom} · ${U.titreAccueil}`,
    classe: 'accueil', description: t.accueil.description,
    corps: `<section class="hero"><div class="wrap hero-in">
<div class="hero-txt"><h1>${esc(t.accueil.titre)}</h1><p class="lead">${esc(t.accueil.intro)}</p>
<div class="actions"><a class="btn" href="${lien('/toiles/')}">${esc(t.accueil.cta)}</a><a class="btn ghost" href="${lien('/ecoles/')}">${esc(t.accueil.ctaEcoles)}</a></div>
<p class="comment-commander">${esc(t.accueil.commentCommander).replace('{whatsapp}', `<a href="${waUrl(t.whatsapp.bonjour)}" target="_blank" rel="noopener">WhatsApp</a>`)}</p></div>
<div class="hero-img">${visuelGammes(GAMMES)}</div></div></section>
<section class="band"><div class="wrap"><h2>${esc(t.accueil.gammesTitre)}</h2><p class="lead">${esc(t.accueil.gammesTexte)}</p>
<div class="gammes">${GAMMES.map(L => { const p = toiles.find(x => x.ligne === L.id && x.format === '40x50'); return `<a class="gamme" href="${lien(`/toiles/${L.id}/`)}"><div class="gamme-img">${visuelMatiere(L, 'enkel')}</div>${pastille(L)}<h3>${esc(L.nom)}</h3><p>${esc(L.accroche)}</p><p class="mono">${esc(L.toile)}${L.grammage ? ` ${L.grammage} g/m²` : ''} · 40 × 50 : ${dh(p.prix)}</p>${L.provisoire ? `<p class="mini-prov">${esc(U.prixProvisoires)}</p>` : ''}</a>`; }).join('')}</div>
<p class="plus"><a href="${lien('/quelle-toile/')}">${esc(t.quelleToile.titre)} →</a></p>
<h3 class="sous-titre">${esc(t.accueil.matieresTitre)}</h3><p>${esc(t.accueil.matieresTexte)}</p>
<p class="liens-matieres">${MATIERES.map(L => `<a class="btn ghost" href="${lien(`/matieres/${L.id}/`)}">${esc(L.nom)}</a>`).join('')}</p></div></section>
<section class="band bleu"><div class="wrap"><h2>${esc(t.accueil.staffelTitre)}</h2><p class="lead">${esc(t.accueil.staffelTexte)}</p>${staffelBloc()}</div></section>
<section class="band gris"><div class="wrap"><h2>${esc(U.populaires)}</h2><div class="grille">${populaires.map(tuile).join('')}</div><p class="plus"><a class="btn" href="${lien('/toiles/')}">${esc(remplir(U.tousFormats, { n: formats.length }))}</a></p></div></section>
<section class="band ecoles-band"><div class="wrap"><div class="ecoles-accueil"><div><h2>${esc(t.accueil.ecolesTitre)}</h2><p class="lead">${esc(t.accueil.ecolesTexte)}</p><a class="btn" href="${lien('/ecoles/')}">${esc(t.menu.ecoles)}</a></div></div></div></section>
<section class="band photo sfeerband"><div class="sfeerband-img">${sfeer('atelier', '100vw')}</div><div class="wrap duo"><div class="sfeer-cadre">${sfeer('hoekVouw', '(max-width:760px) 100vw, 50vw')}</div><div><h2>${esc(t.aPropos.titreAccueil)}</h2><ol class="preuves-court">${t.aPropos.preuvesCourt.map((x, i) => `<li><span class="preuve-n">0${i + 1}</span> ${esc(x)}</li>`).join('')}</ol><a class="btn ghost" href="${lien('/a-propos/')}">${esc(t.aPropos.boutonAccueil)}</a></div></div></section>
<section class="band"><div class="wrap etroit-accueil"><div><h2>${esc(t.accueil.livraisonTitre)}</h2><ul class="coches">${t.accueil.livraisonPoints.map(x => `<li>${esc(x)}</li>`).join('')}</ul><a class="btn ghost" href="${lien('/livraison/')}">${esc(t.livraisonPage.titre)}</a></div></div></section>`,
  });
}

const GROUPES = ['petit', 'moyen', 'grand'];
// Compact raster van formaten met prijs (snel kiezen op mobiel)
const rasterFormats = (items, actuel) => `<div class="tailles compact">${GROUPES.map(g => { const gi = items.filter(p => p.taille === g); return gi.length ? `<div class="groupe-tailles"><h3>${esc(t.toiles.groupes[g])}</h3><div>${gi.map(p => `<a class="taille" href="${lien(p.url)}"${p.format === actuel ? ' aria-current="page"' : ''}>${p.l} × ${p.h}<b>${dh(p.prix)}</b></a>`).join('')}</div></div>` : ''; }).join('')}</div>`;
// Toiles: per lijn één blok met beeld van drie doeken en maatkiezer per groep
function blocGamme(L) {
  const items = toiles.filter(p => p.ligne === L.id);
  const min = Math.min(...items.map(p => p.prix));
  return `<section class="bloc-gamme" id="${L.id}" data-gamme-bloc>
<a class="bloc-img" href="${lien(`/toiles/${L.id}/`)}" tabindex="-1" aria-hidden="true">${visuelMatiere(L, 'drie')}</a>
<div class="bloc-txt">${pastille(L)}<h2><a href="${lien(`/toiles/${L.id}/`)}">${esc(L.nom)}</a></h2><p>${esc(L.accroche)}</p>
<p class="mono">${esc(L.toile)} ${L.grammage} g/m² · Caravaggio ${esc(U.numero)} ${esc(L.article)}</p>
<p class="prix">${esc(remplir(t.toiles.des, { prix: dh(min) }))}${L.provisoire ? ` <small class="mini-prov">${esc(t.produit.prixProvisoire)}</small>` : ''}</p>
<div class="tailles" data-tailles>${GROUPES.map(g => { const gi = items.filter(p => p.taille === g); return gi.length ? `<div class="groupe-tailles" data-groupe><h3>${esc(t.toiles.groupes[g])}</h3><div>${gi.map(p => `<a class="taille" href="${lien(p.url)}" data-format="${p.format}">${p.l} × ${p.h}<b>${dh(p.prix)}</b></a>`).join('')}</div></div>` : ''; }).join('')}</div>
<p class="plus"><a href="${lien(`/toiles/${L.id}/`)}">${esc(remplir(t.toiles.voirGamme, { gamme: L.nom }))} →</a></p></div></section>`;
}

ajouter('/toiles/', {
  titre: t.toiles.titre, description: t.toiles.intro,
  corps: `<div class="wrap">${fil([[t.toiles.titre]])}<h1>${esc(t.toiles.titre)}</h1><p class="lead">${esc(t.toiles.intro)}</p>
<nav class="sauts" aria-label="${esc(t.toiles.filtres.gamme)}">${GAMMES.map(L => `<a href="#${L.id}">${pastille(L)}</a>`).join('')}</nav>
<p class="recherche-active" data-recherche hidden><span data-recherche-txt></span> · <button type="button" class="lien" data-reset>${esc(t.toiles.filtres.reinitialiser)}</button></p>
${GAMMES.map(blocGamme).join('')}
${blocSurMesure()}
${staffelBloc()}
<p class="plus"><a href="${lien('/matieres/')}">${esc(t.accueil.matieresTitre)} →</a></p></div>`,
});

// Per lijn
for (const L of [...GAMMES, ...MATIERES]) {
  const items = toiles.filter(p => p.ligne === L.id);
  const [rub, rubNom] = rubrique(L);
  ajouter(`${rub}${L.id}/`, {
    titre: remplir(U.toilesDe, { gamme: L.nom }), description: L.accroche,
    corps: `<div class="wrap">${fil([[rubNom, rub], [L.nom]])}
<div class="ligne-tete"><div>${pastille(L)}<h1>${esc(remplir(U.toilesDe, { gamme: L.nom }))}</h1><p class="lead">${esc(L.accroche)}</p>${provisoireNote(L)}
<dl class="mini-fiche">${fiche(L).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></div>${staffelBloc(L)}</div>
<section class="raster-formats"><h2 class="titre-groupe">${esc(t.toiles.tousFormatsTitre)}</h2>${rasterFormats(items)}</section>
${blocSurMesure()}
<p class="plus"><a href="${lien(`/rouleaux/${L.id}/`)}">${esc(remplir(U.enRouleauLien, { gamme: L.nom }))}</a></p></div>`,
  });
}

// Sur mesure: prijs op aanvraag via WhatsApp of e-mail
function blocSurMesure() { return `<aside class="bloc-sur-mesure"><p><b>${esc(t.surMesure.bloc)}</b></p><a class="btn ghost" href="${lien('/sur-mesure/')}">${esc(t.surMesure.lien)}</a></aside>`; }
ajouter('/sur-mesure/', {
  titre: t.surMesure.titre, description: t.surMesure.intro,
  corps: (() => {
    const SM = t.surMesure, ex = n => esc(remplir(SM.exemple, { n }));
    const stepperSM = `<div class="stepper"><button type="button" data-moins aria-label="${esc(U.moins)}">−</button><input id="sm-n" name="n" type="number" inputmode="numeric" min="1" max="999" value="1" data-qte><button type="button" data-plus aria-label="${esc(U.plus)}">+</button></div>`;
    // Calculator alleen als config/sur-mesure.json actif is; anders het oude aanvraagformulier (WhatsApp/e-mail).
    const calc = surMesure.actif !== false;
    const pal = remises.paliers;
    return `<div class="wrap etroit">${fil([[SM.titre]])}<h1>${esc(SM.titre)}</h1><p class="lead">${esc(SM.intro)}</p>
<form class="formulaire sur-mesure${calc ? ' calc' : ''}" data-sur-mesure${calc ? ' data-calc' : ''} data-modele="${esc(SM.message)}" data-email="${esc(site.email)}" data-sujet="${esc(U.app.sujetSurMesure)}" novalidate>
<fieldset class="sm-toiles"><legend>${esc(SM.etapeToile)}</legend>
${lignes.filter(L => L.surChassis).map((L, i) => `<label class="sm-toile"><input type="radio" name="gamme" value="${esc(L.id)}" data-nom="${esc(L.nom)}"${i === 0 ? ' checked' : ''}>${pastille(L)}<small>${esc(L.toile)}${L.grammage ? ` · ${L.grammageEnviron ? '±' : ''}${L.grammage}\u00a0g/m²` : ''}</small></label>`).join('\n')}
</fieldset>
<fieldset class="sm-dim"><legend>${esc(SM.etapeDimension)}</legend>
<div class="deux"><label>${esc(SM.largeur)}<input name="l" type="number" inputmode="numeric" min="${surMesure.minCm}" max="999" placeholder="${ex(120)}" autocomplete="off"></label>
<label>${esc(SM.hauteur)}<input name="h" type="number" inputmode="numeric" min="${surMesure.minCm}" max="999" placeholder="${ex(180)}" autocomplete="off"></label></div>
</fieldset>
<div class="sm-nombre"><label for="sm-n">${esc(SM.etapeNombre)}</label>${stepperSM}</div>
${calc ? `<div class="sm-resultat" aria-live="polite">
<p class="sm-attente" data-sm-attente>${esc(SM.attente)}</p>
<p class="sm-erreur" data-sm-erreur hidden></p>
<div data-sm-prix hidden><p class="prix-grand"><span data-sm-unit></span> <small>${esc(t.produit.parPiece)}</small></p>
<p class="total-ligne" data-sm-total></p>
<p class="sm-indicatif">${esc(SM.indicatif)}</p></div>
<p class="sm-standard" data-sm-standard hidden><span></span> <a href="#"></a></p>
<button type="button" class="btn large" data-sm-ajouter hidden>${esc(t.produit.ajouter)}</button>
</div>` : ''}
<a class="btn large wa-btn" data-sm-wa target="_blank" rel="noopener" href="${waUrl(t.whatsapp.bonjour)}">${esc(calc ? SM.commanderWa : SM.envoyer)}</a>
<details class="sm-remarque"><summary>${esc(SM.remarque)}</summary><textarea name="remarque" rows="2" aria-label="${esc(SM.remarque)}"></textarea></details>
<p class="note">${esc(remplir(SM.remise, { pct1: pal[0]?.pourcentage, min1: pal[0]?.min, pct2: pal[1]?.pourcentage, min2: pal[1]?.min, pct3: pal[2]?.pourcentage, min3: pal[2]?.min }))}</p>
<p class="note"><a data-sm-mail href="mailto:${esc(site.email)}">${esc(SM.email)}${t.langue === 'fr' ? '\u00a0' : ''}: ${esc(site.email)}</a></p>
</form>
<ul class="coches">${SM.points.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`;
  })(),
});

// Productpagina's
for (const p of toiles) {
  const L = LG[p.ligne];
  const f = { l: p.l, h: p.h, id: p.format };
  const packs = [['1', 1], ['3', 3], ...(p.carton ? [['carton', p.carton]] : [])];
  if (Math.max(p.l, p.h) <= (formatsCfg.packClasseJusquA ?? 999)) packs.push(['30', 30]);
  const choix = packs.map(([k, n], i) => {
    const pal = palierPour(remises, n);
    const u = pal ? prixRemise(remises, p.prix, pal.pourcentage) : p.prix;
    const nomChoix = remplir(t.produit.choix[k], { n });
    return `<button type="button" class="choix" data-pack="${k}" data-n="${n}" aria-pressed="${i === 0}"><b>${esc(nomChoix)}</b><span>${dh(u)} ${esc(t.produit.parPiece)}</span>${pal ? `<em>${esc(remplir(t.produit.economie, { pct: pal.pourcentage }))}</em>` : ''}</button>`;
  }).join('');
  const visuels = packs.map(([k, n], i) => `<div class="visuel-pack" data-visuel="${k}"${i ? ' hidden' : ''}>${visuelMatiere(L, k === '1' ? 'enkel' : 'drie', false, f)}</div>`).join('');
  const autres = [...GAMMES, ...MATIERES].filter(x => x.id !== L.id).map(x => toiles.find(q => q.ligne === x.id && q.format === p.format)).filter(Boolean);
  const ref = `${p.sku}`;
  const specs = [
    [t.produit.champs.format, `${p.l} × ${p.h} cm`], ...fiche(L),
    [t.produit.champs.chassis, `${t.produit.chassisTexte}, ${mmPour(p)} mm${traversePour(p) ? ` · ${traversePour(p) === 'croix' ? t.produit.traverseCroix : t.produit.traverseCourt}` : ''}`],
    [t.produit.champs.reference, ref],
  ];
  const jsonld = JSON.stringify({
    '@context': 'https://schema.org', '@type': 'Product', name: remplir(U.toileNom, { nom: p.nom }), sku: p.sku, brand: { '@type': 'Brand', name: site.nom },
    description: remplir(U.jsonldProduit, { accroche: L.accroche, toile: `${L.toile}${L.grammage ? ` ${L.grammage} g/m²` : ''}`, mm: mmPour(p) }),
    offers: { '@type': 'Offer', priceCurrency: 'MAD', price: p.prix, availability: 'https://schema.org/InStock', url: site.domaine + p.url },
  });
  ajouter(p.url, {
    classe: 'page-produit',
    titre: remplir(U.toileNom, { nom: p.nom }), description: remplir(U.metaProduit, { gamme: L.nom, format: `${p.l} × ${p.h}`, prix: dh(p.prix), min: remises.paliers[0].min, toile: `${L.toile}${L.grammage ? ' ' + L.grammage + ' g/m²' : ''}`, mm: mmPour(p) }),
    jsonld,
    corps: `<div class="wrap" data-produit="${p.sku}">${fil([[rubrique(L)[1], rubrique(L)[0]], [L.nom, `${rubrique(L)[0]}${L.id}/`], [`${p.l} × ${p.h}`]])}
<div class="produit">
<div class="galerie"><div class="scene" data-scene>${visuels}
<p class="contenu-carton" data-contenu hidden>${esc(remplir(t.produit.contenuCarton, { n: '<n>', gamme: L.nom, format: `${p.l} × ${p.h}` })).replace('&lt;n&gt;', '<b data-ncarton></b>')}</p></div>
</div>
<div class="achat">
${pastille(L)}<h1>${esc(L.nom)} ${p.l} × ${p.h}<small> cm</small></h1>
<p class="prix-grand"><span data-prix-unit>${dh(p.prix)}</span> <small>${esc(t.produit.parPiece)}</small></p>
${autres.some(q => LG[q.ligne].type !== 'matiere') ? `<p class="aussi wissel"><span>${esc(t.produit.aussiEn)}</span> ${autres.filter(q => LG[q.ligne].type !== 'matiere').map(q => `<a class="puce" href="${lien(q.url)}">${esc(LG[q.ligne].nom)}</a>`).join('')}</p>` : ''}
<p class="total-ligne" data-total-ligne></p>
<div class="choix-groupe" role="group" aria-label="${esc(U.quantite)}">${choix}</div>
<div class="ajout"><label for="qte">${esc(t.produit.quantite)}</label><div class="stepper"><button type="button" data-moins aria-label="${esc(U.moins)}">−</button><input id="qte" type="number" inputmode="numeric" min="1" max="999" value="1" data-qte><button type="button" data-plus aria-label="${esc(U.plus)}">+</button></div>
<button type="button" class="btn large" data-ajouter>${esc(t.produit.ajouter)}</button></div>
<p class="confiance">${esc(t.produit.confiance)}</p>
<p class="delai-ligne">${esc(t.produit.delai)}</p>
${provisoireNote(L)}
<p class="info-remise">${esc(remplir(t.produit.remiseInfo, { gamme: L.nom }))}${L.packClasse ? ` <a href="${lien('/ecoles/')}">${esc(t.produit.ecolesLien)}</a>` : ''}</p>
<a class="btn wa-btn" data-wa-produit target="_blank" rel="noopener" href="${waUrl(remplir(t.whatsapp.produit, { n: 1, s: '', gamme: L.nom, format: `${p.l} × ${p.h} cm` }))}">${esc(t.produit.whatsapp)}</a>
<details class="autres-formats"><summary>${esc(t.produit.autresFormats)} ${esc(L.nom)}</summary>${rasterFormats(toiles.filter(q => q.ligne === L.id), p.format)}</details>
<details open><summary>${esc(t.produit.specs)}</summary><table class="specs">${specs.map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>${carav()}</details>
<details><summary>${esc(t.produit.livraison)}</summary><ul class="coches">${t.accueil.livraisonPoints.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>
<details><summary>${esc(t.produit.faq)}</summary>${t.faq.slice(1, 4).map(x => `<p><b>${esc(x.q)}</b><br>${esc(x.r)}</p>`).join('')}</details>
</div></div></div>`,
  });
}

// Matières (lin pur, jute): prijs op aanvraag via WhatsApp
const demandeBloc = (modele, { formatsListe = null, label }) => `<div class="demande" data-demande data-modele="${esc(modele)}">
${formatsListe ? `<label class="champ">${esc(t.produit.format)}<select data-format-demande>${formatsListe.map(f => `<option value="${f.l} × ${f.h} cm"${f.id === '40x50' ? ' selected' : ''}>${f.l} × ${f.h} cm</option>`).join('')}</select></label>` : ''}
<div class="ajout"><label for="qte">${esc(label)}</label><div class="stepper"><button type="button" data-moins aria-label="${esc(U.moins)}">−</button><input id="qte" type="number" inputmode="numeric" min="1" max="999" value="1" data-qte><button type="button" data-plus aria-label="${esc(U.plus)}">+</button></div>
<a class="btn large wa-btn" data-wa-demande target="_blank" rel="noopener" href="${waUrl(t.whatsapp.bonjour)}">${esc(t.produit.demanderPrix)}</a></div></div>`;

ajouter('/matieres/', {
  titre: t.matieres.titre, description: t.matieres.intro,
  corps: `<div class="wrap">${fil([[t.matieres.titre]])}<h1>${esc(t.matieres.titre)}</h1><p class="lead">${esc(t.matieres.intro)}</p>
<div class="gammes">${MATIERES.map(L => `<a class="gamme" href="${lien(`/matieres/${L.id}/`)}"><div class="gamme-img">${visuelMatiere(L, 'drie')}</div>${pastille(L)}<h3>${esc(L.nom)}</h3><p>${esc(L.accroche)}</p><p class="mono">${esc(L.composition)} · ${L.grammageEnviron ? '±' : ''}${L.grammage} g/m²</p><p class="prix">${esc(remplir(t.toiles.des, { prix: dh(Math.min(...toiles.filter(p => p.ligne === L.id).map(p => p.prix))) }))}</p></a>`).join('')}</div>
${blocSurMesure()}</div>`,
});
// Rollen
ajouter('/rouleaux/', {
  titre: t.rouleaux.titre, description: t.rouleaux.intro,
  corps: `<div class="wrap">${fil([[t.rouleaux.titre]])}<h1>${esc(t.rouleaux.titre)}</h1><p class="lead">${esc(t.rouleaux.intro)}</p>
<div class="grille">${rouleaux.map(r => { const L = LG[r.ligne]; return `<a class="tuile" href="${lien(r.url)}"><div class="tuile-img">${visuelRol(L)}</div><div class="tuile-txt">${pastille(L)}<h3>${esc(L.nom)}<small> · ${dec(r.largeur)} m</small></h3>${r.surDemande ? `<p class="prix">${esc(t.produit.surDemande)}</p>` : `<p class="prix">${dh(r.prixRouleau)} <small>${esc(remplir(t.rouleaux.parRouleau, { m: r.longueur }))}</small></p>${r.provisoire ? `<p class="mini-prov">${esc(t.produit.prixProvisoire)}</p>` : ''}`}</div></a>`; }).join('')}</div></div>`,
});
for (const r of rouleaux) {
  const L = LG[r.ligne];
  const specsRol = `<table class="specs">${[[t.rouleaux.largeur, `${dec(r.largeur)} m`], [U.longueurRouleau, `${r.longueur} m`], ...fiche(L)].map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>${carav()}`;
  const lienLigne = L.type === 'matiere' ? `/matieres/${L.id}/` : `/toiles/${L.id}/`;
  const aussi = `<p class="aussi"><a href="${lien(lienLigne)}">${esc(remplir(U.surChassisLien, { gamme: L.nom }))}</a></p>`;
  if (r.surDemande) {
    ajouter(r.url, {
    classe: 'page-produit',
      titre: remplir(U.toileEnRouleau, { gamme: L.nom }), description: remplir(U.metaRouleauDemande, { accroche: L.accroche, l: dec(r.largeur) }),
      corps: `<div class="wrap">${fil([[t.rouleaux.titre, '/rouleaux/'], [L.nom]])}
<div class="produit"><div class="galerie"><div class="scene">${visuelRol(L, false)}</div></div>
<div class="achat">${pastille(L)}<h1>${esc(remplir(U.enRouleau, { gamme: L.nom }))}</h1>
<p class="prix-grand"><span>${esc(t.produit.surDemande)}</span></p><p>${esc(t.rouleaux.demandeTexte)}</p>
${demandeBloc(remplir(t.whatsapp.demandeRouleau, { gamme: L.nom }), { label: t.rouleaux.metres })}
${aussi}${specsRol}
</div></div></div>`,
    });
    continue;
  }
  ajouter(r.url, {
    classe: 'page-produit',
    titre: remplir(U.toileEnRouleau, { gamme: L.nom }), description: remplir(U.metaRouleau, { accroche: L.accroche, m: r.longueur, l: dec(r.largeur) }),
    corps: `<div class="wrap" data-rouleau="${r.sku}">${fil([[t.rouleaux.titre, '/rouleaux/'], [L.nom]])}
<div class="produit"><div class="galerie"><div class="scene">${visuelRol(L, false)}</div></div>
<div class="achat">${pastille(L)}<h1>${esc(remplir(U.enRouleau, { gamme: L.nom }))}</h1>
<p class="prix-grand"><span>${dh(r.prixRouleau)}</span> <small>${esc(remplir(t.rouleaux.parRouleau, { m: r.longueur }))}</small></p>
<p>${esc(remplir(t.rouleaux.rouleauTexte, { m: r.longueur, l: dec(r.largeur) }))}</p>
${r.provisoire ? `<p class="note-provisoire">${esc(t.produit.prixProvisoireLong)}</p>` : ''}
<div class="ajout"><label for="qte">${esc(t.rouleaux.rouleaux)}</label><div class="stepper"><button type="button" data-moins aria-label="${esc(U.moins)}">−</button><input id="qte" type="number" inputmode="numeric" min="1" max="99" value="1" data-qte><button type="button" data-plus aria-label="${esc(U.plus)}">+</button></div>
<button type="button" class="btn large" data-ajouter>${esc(t.produit.ajouter)}</button></div>
<p class="total-ligne" data-total-ligne></p>
<p class="confiance">${esc(t.produit.confiance)}</p>
${aussi}${specsRol}
</div></div></div>`,
  });
}

// Écoles
ajouter('/ecoles/', {
  titre: t.ecoles.titre, description: t.ecoles.intro,
  corps: `<div class="wrap">${fil([[t.ecoles.titre]])}<h1>${esc(t.ecoles.titre)}</h1><p class="lead">${esc(t.ecoles.intro)}</p>
<div class="ecoles-staffel">${staffelBloc()}<p class="note">${esc(t.ecoles.remiseNote)}</p></div>
<ul class="atouts">${t.ecoles.atouts.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
<h2>${esc(t.ecoles.packsTitre)}</h2><div class="packs">${t.ecoles.packs.map(pk => {
    const items = pk.lignes.map(([g, fm, q]) => ({ p: toiles.find(x => x.ligne === g && x.format === fm), q })).filter(x => x.p);
    const n = items.reduce((a, x) => a + x.q, 0); const pal = palierPour(remises, n);
    const tot = items.reduce((a, x) => a + x.q * (pal ? prixRemise(remises, x.p.prix, pal.pourcentage) : x.p.prix), 0);
    return `<div class="pack"><h3>${esc(pk.nom)}</h3><p class="mono">${esc(pk.texte)}</p><p class="prix">${dh(Math.round(tot * 100) / 100)}${pal ? ` <em>−${pal.pourcentage}&nbsp;%</em>` : ''}</p><p class="par-toile">${esc(remplir(t.ecoles.parToile, { prix: dh(Math.round(tot / n)) }))}</p><button type="button" class="btn" data-pack-ecole='${esc(JSON.stringify(items.map(x => [x.p.sku, x.q])))}'>${esc(t.ecoles.ajouterPack)}</button></div>`;
  }).join('')}</div>
<aside class="bloc-sur-mesure ecoles-sm"><div><h2>${esc(t.ecoles.surMesure.titre)}</h2><p>${esc(t.ecoles.surMesure.texte)}</p></div>
<div class="actions"><a class="btn wa-btn" target="_blank" rel="noopener" href="${waUrl(t.ecoles.surMesure.message)}">${esc(t.ecoles.surMesure.bouton)}</a><a class="btn ghost" href="${lien('/sur-mesure/')}">${esc(t.ecoles.surMesure.lien)}</a></div></aside>
<details class="ecoles-infos"><summary>${esc(t.ecoles.infosTitre)}</summary><ul class="coches">${t.ecoles.points.map(x => `<li>${x}</li>`).join('')}</ul></details></div>`,
});

// Quelle toile
{
  const ls = GAMMES, C = U.comparer;
  const rij = (k, f) => `<tr><th scope="row">${esc(k)}</th>${ls.map(L => `<td>${f(L)}</td>`).join('')}</tr>`;
  ajouter('/quelle-toile/', {
    titre: t.quelleToile.titre, description: t.quelleToile.intro,
    corps: `<div class="wrap">${fil([[t.quelleToile.titre]])}<h1>${esc(t.quelleToile.titre)}</h1><p class="lead">${esc(t.quelleToile.intro)}</p>
<p class="tableau-hint">${esc(t.quelleToile.glisser)}</p><div class="table-scroll"><table class="compare"><thead><tr><th></th>${ls.map(L => `<th scope="col">${pastille(L)}</th>`).join('')}</tr></thead><tbody>
${rij(C.pourQui, L => esc(L.pourQui))}${rij(C.toile, L => esc(L.toile))}${rij(C.composition, L => esc(L.composition))}${rij(C.grammage, L => L.grammage ? `${L.grammage} g/m²` : '—')}${rij(C['apprêt'], L => esc(L['apprêt']))}${rij(C.grain, L => esc(L.grain))}
${rij(C.chassis, () => esc(C.chassisValeur))}${rij(C.formats, L => `${toiles.filter(p => p.ligne === L.id).length}`)}${rij(C.prix4050, L => { const p = toiles.find(x => x.ligne === L.id && x.format === '40x50'); return p ? dh(p.prix) + (L.provisoire ? ` <small>${esc(C.provisoire)}</small>` : '') : '—'; })}
${rij(C.packClasse, () => `−${remises.paliers.at(-1).pourcentage}&nbsp;%`)}${rij('', L => `<a class="btn petit" href="${lien(`/toiles/${L.id}/`)}">${esc(remplir(C.voir, { gamme: L.nom }))}</a>`)}
</tbody></table></div><ul class="coches grand">${t.quelleToile.conseil.map(x => `<li>${x}</li>`).join('')}</ul></div>`,
  });
}

// Livraison
const LV = U.livraison;
ajouter('/livraison/', {
  titre: t.livraisonPage.titre, description: t.livraisonPage.intro,
  corps: `<div class="wrap etroit">${fil([[t.livraisonPage.titre]])}<h1>${esc(t.livraisonPage.titre)}</h1><p class="lead">${esc(t.livraisonPage.intro)}</p>
<table class="specs large"><thead><tr><th>${esc(LV.ou)}</th><th>${esc(LV.comment)}</th><th>${esc(LV.delai)}</th><th>${esc(LV.frais)}</th></tr></thead><tbody>
${livraison.zones.map(z => `<tr><td>${Array.isArray(z.villes) ? esc(z.villes.length > 2 ? z.villes.slice(0, -1).join(LV.virgule) + LV.et + z.villes.at(-1) : z.villes.join(LV.et)) : esc(LV.resteMaroc)}</td><td>${esc(z.mode)}</td><td>${esc(z.delai)}</td><td>${dh(z.frais)}${z.gratuitDes != null ? esc(remplir(LV.gratuitDes, { prix: dh(z.gratuitDes) })) : ''}${z.provisoire ? ` <small>${esc(LV.aConfirmer)}</small>` : ''}</td></tr>`).join('')}
${livraison.retrait.actif ? `<tr><td>${esc(livraison.retrait.nom)}</td><td>${esc(LV.retraitComment)}</td><td>${esc(LV.retraitDelai)}</td><td>${esc(LV.gratuit)}</td></tr>` : ''}</tbody></table>
${livraison.poids?.note ? `<p class="note">${esc(livraison.poids.note)}</p>` : ''}
<h2>${esc(t.livraisonPage.paiementTitre)}</h2><p>${esc(t.livraisonPage.paiementTexte)}</p>
<h2>${esc(t.livraisonPage.retourTitre)}</h2><p>${esc(remplir(t.livraisonPage.retourTexte, vars))}</p></div>`,
});

// À propos (beeldplan v2, K 4 dec): vier blokken met elk één echte foto in 4:3, afwisselend links/rechts. Blok zonder foto = alleen tekst over de volle breedte; nooit een render of tekening. 02 = achterkant-groot (goedgekeurd 4 dec, staand 3:4, niet bijsnijden).
ajouter('/a-propos/', {
  titre: t.aPropos.titre, description: t.aPropos.lead,
  corps: `<div class="wrap">${fil([[t.aPropos.titre]])}
<div class="apropos-tete seul"><div><h1>${esc(t.aPropos.h1)}</h1><p class="lead">${esc(t.aPropos.lead)}</p></div></div>
<div class="preuves">${[...t.aPropos.sections, t.aPropos.livraison].map(([h, p], i) => `<section class="preuve"><div class="preuve-img">${[
    sfeer('atelier', '(max-width:760px) 100vw, 40vw'),
    sfeer('achterkantGroot', '(max-width:760px) 100vw, 40vw'),
    sfeer('hoekVouw', '(max-width:760px) 100vw, 40vw'),
    '',
  ][i] ?? ''}</div><div><span class="preuve-n">0${i + 1}</span><h2>${esc(h)}</h2>${i === 0 ? carav('badge') : ''}<p>${esc(p)}</p></div></section>`).join('')}</div>
<p class="origine-ligne">${esc(t.origine)}</p>
<p class="rassurance">${esc(remplir(t.aPropos.rassurance, vars))}</p>
<p class="actions"><a class="btn" href="${lien('/toiles/')}">${esc(t.accueil.cta)}</a><a class="btn ghost" target="_blank" rel="noopener" href="${waUrl(t.aPropos.message)}">${esc(t.aPropos.conseil)}</a></p>
<p><a href="${lien('/ecoles/')}">${esc(t.aPropos.ecolesLien)}</a></p></div>`,
});

ajouter('/contact/', {
  titre: t.contact.titre, description: t.contact.intro,
  corps: `<div class="wrap etroit">${fil([[t.contact.titre]])}<h1>${esc(t.contact.titre)}</h1><p class="lead">${esc(t.contact.intro)}</p>
<div class="duo"><div><p><a class="btn wa-btn" target="_blank" rel="noopener" href="${waUrl(t.whatsapp.bonjour)}">WhatsApp ${esc(site.telephone)}</a></p>
<p class="mono">${esc(U.email)}${t.langue === 'fr' ? '\u00a0' : ''}: <a href="mailto:${esc(site.email)}">${esc(site.email)}</a><br>${esc(U.telephone)}${t.langue === 'fr' ? '\u00a0' : ''}: ${esc(site.telephone)}<br>${esc(t.pied.serviceClient)}<br>${site.horaires.split(' · ').map(x => `<span class="nw">${esc(x)}</span>`).join('\u00a0· ')}</p><p class="mono">${esc(t.contact.adresse)}${t.langue === 'fr' ? '\u00a0' : ''}: ${esc(site.adresseAffichee)}</p><p class="site-only">${esc(t.contact.siteOnly)}</p></div>
<form class="formulaire" data-contact><h2>${esc(t.contact.formTitre)}</h2><label>${esc(t.contact.nom)}<input name="nom" required autocomplete="name"></label><label>${esc(t.contact.message)}<textarea name="message" rows="5" required></textarea></label><button class="btn" type="submit">${esc(t.contact.envoyer)}</button></form></div></div>`,
});

ajouter('/faq/', {
  titre: U.faqTitre, description: t.faq[0].r,
  jsonld: JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: t.faq.map(x => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.r } })) }),
  corps: `<div class="wrap etroit">${fil([[U.faqCourt ?? 'FAQ']])}<h1>${esc(U.faqTitre)}</h1>${t.faq.map(x => `<details class="faq"><summary>${esc(x.q)}</summary><p>${esc(x.r)}</p></details>`).join('')}</div>`,
});

// Juridische tekst: regels worden alinea's, regels met '- ' een lijst, **vet**.
const texteLegal = txt => {
  const b = x => esc(x).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  return txt.split('\n').filter(r => r.trim()).reduce((a, r) => { if (r.startsWith('- ')) { if (a.at(-1)?.startsWith('<ul>')) a[a.length - 1] = a.at(-1).replace('</ul>', `<li>${b(r.slice(2))}</li></ul>`); else a.push(`<ul><li>${b(r.slice(2))}</li></ul>`); } else a.push(`<p>${b(r)}</p>`); return a; }, []).join('');
};
for (const [chemin, cle, titre] of [['/cgv/', 'cgv', t.pied.cgv], ['/mentions-legales/', 'mentions', t.pied.mentions], ['/confidentialite/', 'confidentialite', t.pied.confidentialite]]) {
  ajouter(chemin, {
    titre, description: titre,
    corps: `<div class="wrap etroit legal">${fil([[titre]])}<h1>${esc(titre)}</h1>${t.legal.avertissement ? `<p class="note-provisoire">${esc(t.legal.avertissement)}</p>` : ''}${t.legal[cle].map(([h, p]) => `<h2>${esc(h)}</h2>${texteLegal(remplir(p, vars))}`).join('')}</div>`,
  });
}

// Winkelwagen, afrekenen, bevestiging (inhoud komt uit app.js)
page('/panier/', { titre: t.panier.titre, classe: 'panier', corps: `<div class="wrap">${fil([[t.panier.titre]])}<h1>${esc(t.panier.titre)}</h1><div data-panier></div></div>` });
page('/commande/', {
  titre: t.commande.titre, classe: 'commande',
  corps: `<div class="wrap">${fil([[t.panier.titre, '/panier/'], [t.commande.titre]])}<h1>${esc(t.commande.titre)}</h1><p class="lead">${esc(t.commande.intro)}</p>
<form class="caisse" data-caisse novalidate><div class="formulaire">
<label>${esc(t.commande.nom)} *<input name="nom" required autocomplete="name"></label>
<label>${esc(t.commande.telephone)} *<input name="telephone" type="tel" required autocomplete="tel" inputmode="tel" placeholder="06 12 34 56 78"><small>${esc(t.commande.telephoneAide)}</small></label>
<label>${esc(t.commande.ville)} *<select name="ville" required autocomplete="address-level2"><option value="">—</option>${livraison.villes.map(v => `<option>${esc(v)}</option>`).join('')}</select></label>
${livraison.retrait.actif ? `<fieldset class="modes"><legend>${esc(t.commande.mode)}</legend><label class="radio"><input type="radio" name="mode" value="livraison" checked> <span data-mode-livraison>${esc(U.livraisonAdresse)}</span></label>${livraison.retrait.actif ? `<label class="radio"><input type="radio" name="mode" value="retrait"> ${esc(livraison.retrait.nom)} · ${esc(U.gratuitCourt)}</label>` : ''}</fieldset>` : ''}
<label data-adresse>${esc(t.commande.adresse)} *<textarea name="adresse" rows="2" required autocomplete="street-address"></textarea></label>
<label>${esc(t.commande.remarque)}<textarea name="remarque" rows="2"></textarea></label>
<label class="check"><input type="checkbox" name="etablissement" data-etab> ${esc(t.commande.etablissement)}</label>
<div class="etab" data-etab-champs hidden><label>${esc(t.commande.nomEtablissement)} *<input name="nomEtablissement"></label><label>${esc(t.commande.ice)}<input name="ice" inputmode="numeric" autocomplete="off"><small>${esc(t.commande.iceAide)}</small></label><p class="note">${esc(t.commande.factureInfo)}</p>
${site.paiement.virementEcoles ? `<fieldset><legend>${esc(t.commande.paiement)}</legend><label class="radio"><input type="radio" name="paiement" value="livraison" checked> ${esc(t.commande.paiementLivraison)}</label><label class="radio"><input type="radio" name="paiement" value="virement"> ${esc(t.commande.paiementVirement)}</label></fieldset>` : ''}</div>
</div><aside class="recap" data-recap></aside></form></div>`,
});
page('/merci/', { titre: t.merci.titre, classe: 'merci', corps: `<div class="wrap etroit" data-merci></div>` });
page('/404', { titre: t.page404.titre, corps: `<div class="wrap etroit"><h1>${esc(t.page404.titre)}</h1><p class="lead">${esc(t.page404.texte)}</p><p><a class="btn" href="${lien('/toiles/')}">${esc(t.accueil.cta)}</a></p></div>` });

// ---------- gegevens voor app.js ----------
const donnees = {
  cgv: remplir(t.commande.cgv, { cgv: lien('/cgv/') }), site: { nom: site.nom, whatsapp: site.whatsapp, telephone: site.telephone, email: site.email, commandes: site.commandes, paiement: site.paiement, mesure: site.mesure },
  remises, livraison,
  lignes: Object.fromEntries(lignes.map(l => [l.id, { nom: l.nom, code: l.code, couleur: l.couleur, provisoire: !!l.provisoire }])),
  surMesure,
  produits: Object.fromEntries([...toiles, ...rouleaux].map(p => [p.sku, p])),
  langue: LANGUE, prefixe: PREFIXE,
  t: { panier: t.panier, commande: t.commande, merci: t.merci, whatsapp: t.whatsapp, produit: { ajoute: t.produit.ajoute, delai: t.produit.delai, whatsapp: t.produit.whatsapp, whatsappPanier: t.produit.whatsappPanier, parPiece: t.produit.parPiece, confiance: t.produit.confiance, economie: t.produit.economie, ouWhatsapp: t.produit.ouWhatsapp }, rouleaux: t.rouleaux, menu: t.menu, surMesure: t.surMesure, ui: U.app },
};
mkdirSync(join(SORTIE, 'assets'), { recursive: true });
writeFileSync(join(SORTIE, FICHIER_DONNEES.slice(1)), `/* Gegenereerd door tools/build.mjs uit config/ en content/. Niet met de hand aanpassen. */\nwindow.EDA=${JSON.stringify(donnees)};\n`);

// ---------- catalogusfeed (Meta / WhatsApp / Facebook) ----------
if (LANGUE === 'fr') {
  const csv = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const kop = ['id', 'title', 'description', 'availability', 'condition', 'price', 'link', 'image_link', 'additional_image_link', 'brand', 'size', 'material', 'product_type', 'custom_label_0', 'custom_label_1'];
  // Geen item_group_id: daarmee maakt Commerce Manager varianten en blijft de WhatsApp-catalogus leeg.
  const sel = formatsCfg.feedFormats?.length ? new Set(formatsCfg.feedFormats) : null;
  const img = n => existsSync(join(RACINE, `feed/img/${n}.jpg`)) ? `${site.domaine}/feed/img/${n}.jpg` : '';
  const lignesFeed = formatsCfg.feedLignes?.length ? new Set(formatsCfg.feedLignes) : null;
  const sp = n => dh(n).replace(/[\u00a0\u202f]/g, ' ');
  const fin = 'Livraison partout au Maroc, paiement à la livraison.';
  const rijen = toiles.filter(p => !LG[p.ligne].provisoire && (!lignesFeed || lignesFeed.has(p.ligne)) && (!sel || sel.has(p.format))).map(p => {
    const L = LG[p.ligne];
    const paliers = remises.paliers.map((x, i) => `${sp(prixRemise(remises, p.prix, x.pourcentage))}${i ? '' : ` ${U.parToile ?? 'la toile'}`} dès ${x.min}`).join(', ');
    return [p.sku, `Toile ${L.nom} ${p.l} × ${p.h} cm`,
      `${L.feedDescription ?? L.accroche} Montée à la main au Maroc sur châssis en pin nordique de ${mmPour(p)}\u00a0mm${traversePour(p) === 'croix' ? ', avec traverses en croix' : traversePour(p) ? ', avec traverse' : ''}. Prix dégressif sur les toiles ${L.nom}, formats mélangés\u00a0: ${paliers}. ${fin}`,
      'in stock', 'new', `${p.prix.toFixed(2)} MAD`, site.domaine + p.url, img(`${p.ligne}-${p.format}-1`) || `${site.domaine}/assets/img/catalogue/${p.ligne}-${p.format}.png`, img(`${p.ligne}-${p.format}-3`), site.nom, `${p.l} × ${p.h} cm`, L.toile, `Toiles > ${L.nom}`, formatsCfg.feedLabelTaille?.[p.taille] ?? '', L.nom].map(csv).join(',');
  });
  for (const r of rouleaux.filter(r => r.prixRouleau != null && !r.provisoire && (!lignesFeed || lignesFeed.has(r.ligne)))) {
    const L = LG[r.ligne], taille = `${dec(r.largeur)} × ${r.longueur} m`;
    rijen.push([r.sku, `Rouleau toile ${L.nom} ${taille}`,
      `Rouleau entier de ${r.longueur} m, largeur ${dec(r.largeur)} m (${Math.round(r.largeur * r.longueur)} m²). ${L.feedDescription ?? L.accroche} Pour tendre vous-même vos grands formats. ${fin}`,
      'in stock', 'new', `${r.prixRouleau.toFixed(2)} MAD`, site.domaine + r.url, img(`rouleau-${L.id}`), '', site.nom, taille, L.toile, 'Rouleaux', 'Rouleaux', 'Rouleaux'].map(csv).join(','));
  }
  mkdirSync(join(SORTIE, 'feed'), { recursive: true });
  writeFileSync(join(SORTIE, 'feed/catalogus.csv'), [kop.join(','), ...rijen].join('\n') + '\n');
}

if (!PREVIEW) {
  // Sitemap met beide talen (de pagina's zijn in elke taal dezelfde).
  if (LANGUE === 'fr') writeFileSync(join(SORTIE, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap.flatMap(c => LANGUES.map(l => site.domaine + (l === 'fr' ? '' : '/' + l) + c)).map(u => `  <url><loc>${esc(u)}</loc></url>`).join('\n')}\n</urlset>\n`);
  writeFileSync(join(SORTIE, 'robots.txt'), site.indexation?.autoriser ? `User-agent: *\nAllow: /\nSitemap: ${site.domaine}/sitemap.xml\n` : `User-agent: *\nDisallow: /\n`);
} else {
  for (const f of ['assets/style.css', 'assets/app.js', 'assets/logo', 'assets/img', 'favicon.svg', 'favicon.ico', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'site.webmanifest']) {
    if (existsSync(join(RACINE, f))) cpSync(join(RACINE, f), join(SORTIE, f), { recursive: true });
  }
}
console.log(`Klaar (${LANGUE}): ${sitemap.length} pagina's, ${toiles.length} doeken, ${rouleaux.length} rollen → ${SORTIE}`);
