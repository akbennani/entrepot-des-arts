// Leest config/ en content/ en maakt daar de productlijst van.
// Niets hierin is een prijs of percentage: die staan allemaal in config/.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Franse typografie: vaste (niet-brekende) spatie vóór : ; ! ? % » en na «.
const eenheden = s => s.replace(/(\d) (DH|cm|m|g\/m²)(?![\w])/g, '$1\u00a0$2').replace(/n° /g, 'n°\u00a0');
export const typo = s => eenheden(s.replace(/ ([:;!?%»])/g, '\u00a0$1').replace(/« /g, '«\u00a0'));
const typoEnS = s => eenheden(s);
const typographie = o => typeof o === 'string' ? typo(o) : Array.isArray(o) ? o.map(typographie) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k.startsWith('_') ? v : typographie(v)])) : o;
const typoEn = o => typeof o === 'string' ? typoEnS(o) : Array.isArray(o) ? o.map(typoEn) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k.startsWith('_') ? v : typoEn(v)])) : o;
const lees = (racine, f) => JSON.parse(readFileSync(join(racine, f), 'utf8'));

// Talen: Frans is de standaard. In config/ kan een object een sleutel per taal hebben,
// bijv. "en": { "accroche": "…" }; die velden vervangen dan de Franse voor die taal.
export const LANGUES = ['fr', 'en'];
const localiser = (o, langue) => {
  if (Array.isArray(o)) return o.map(x => localiser(x, langue));
  if (!o || typeof o !== 'object') return o;
  const uit = {};
  for (const [k, v] of Object.entries(o)) if (!LANGUES.includes(k)) uit[k] = localiser(v, langue);
  if (o[langue] && typeof o[langue] === 'object') Object.assign(uit, localiser(o[langue], langue));
  return uit;
};

export function chargerDonnees(racine, langue = 'fr') {
  const cfg = f => localiser(lees(racine, f), langue);
  const site = cfg('config/site.json');
  const remises = cfg('config/remises.json');
  const formatsCfg = cfg('config/formats.json');
  const { lignes } = cfg('config/lignes.json');
  const livraison = cfg('config/livraison.json');
  const surMesure = cfg('config/sur-mesure.json');
  // Getallen in teksten komen uit config: {prixMin}, {frais}, {fraisMin}, {fraisMax}, {gratuitDes}, {nFormats}, {pct1}…{pct3}, {min1}…{min3}, {jours}.
  const ess = lignes.find(l => l.id === 'essentiel') || lignes[0];
  const zoneP = livraison.zones.find(z => Array.isArray(z.villes)) || livraison.zones[0];
  const V = { mmPetit: formatsCfg.profondeurMm, mmGrand: formatsCfg.profondeurGrandMm ?? formatsCfg.profondeurMm, traverseCm: formatsCfg.traverseDesCm, traverseCroixCm: formatsCfg.traverseCroixDesCm ?? 9999, prixMin: Math.min(...formatsCfg.formats.map(f => ess.prix?.[`${f.l}x${f.h}`] ?? Math.round(f.prix * (ess.facteurPrix ?? 1)))), frais: zoneP.frais, fraisMin: Math.min(...livraison.zones.filter(z => z !== zoneP).map(z => z.frais)), fraisMax: Math.max(...livraison.zones.filter(z => z !== zoneP).map(z => z.frais)), gratuitDes: zoneP.gratuitDes, nFormats: formatsCfg.formats.length, jours: livraison.retourJours, delaiCourt: livraison.delaiCourt, delaiPropre: zoneP.delai, delaiAutres: (livraison.zones.find(z => z.villes === 'autres') || livraison.zones.at(-1)).delai };
  remises.paliers.forEach((p, i) => { V[`pct${i + 1}`] = p.pourcentage; V[`min${i + 1}`] = p.min; });
  const vulIn = o => typeof o === 'string' ? o.replace(/\{(prixMin|mmPetit|mmGrand|traverseCm|traverseCroixCm|fraisMin|fraisMax|frais|gratuitDes|nFormats|jours|delaiCourt|delaiPropre|delaiAutres|pct[1-3]|min[1-3])\}/g, (m, k) => V[k] ?? m) : Array.isArray(o) ? o.map(vulIn) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k.startsWith('_') ? v : vulIn(v)])) : o;
  const brut = vulIn(lees(racine, `content/${langue}.json`));
  const t = langue === 'fr' ? typographie(brut) : typoEn(brut);

  const formats = formatsCfg.formats.map(f => ({
    ...f,
    id: `${f.l}x${f.h}`,
    nom: `${f.l} × ${f.h}`,
    forme: f.l === f.h ? 'carre' : 'portrait',
    taille: Math.max(f.l, f.h) <= 50 ? 'petit' : Math.max(f.l, f.h) < 100 ? 'moyen' : 'grand',
  }));

  const toiles = [];
  for (const l of lignes) {
    if (!l.surChassis || l.surDemande) continue;
    const liste = l.formats === 'tous' ? formats : formats.filter(f => l.formats.includes(f.id));
    for (const f of liste) {
      const prix = l.prix?.[f.id] ?? Math.round(f.prix * (l.facteurPrix ?? 1));
      toiles.push({
        type: 'toile',
        sku: `EDA-${l.code}-${f.id}`,
        ligne: l.id,
        format: f.id,
        nom: `${l.nom} ${f.nom} cm`,
        l: f.l, h: f.h, forme: f.forme, taille: f.taille,
        prix,
        carton: f.carton,
        url: `/${l.type === 'matiere' ? 'matieres' : 'toiles'}/${l.id}/${f.id}/`,
      });
    }
  }

  const rouleaux = lignes.filter(l => l.rouleau).map(l => ({
    type: 'rouleau',
    sku: `EDA-${l.code}-ROL`,
    ligne: l.id,
    nom: (t.ui?.rouleauNom ?? 'Rouleau {gamme}').replace('{gamme}', l.nom),
    largeur: l.rouleau.largeurM,
    longueur: l.rouleau.longueurRouleauM,
    prixRouleau: l.rouleau.prixRouleau ?? null,
    surDemande: l.rouleau.prixRouleau == null,
    provisoire: !!(l.rouleau.provisoire || l.provisoire),
    url: `/rouleaux/${l.id}/`,
  }));

  // Lijnen zonder prijs op spieraam (matières): één pagina met maatkeuze en 'Demander le prix'.
  const formatsDe = l => l.formats === 'tous' ? formats : formats.filter(f => l.formats.includes(f.id));

  return { langue, site, remises, formatsCfg, formats, formatsDe, lignes, livraison, surMesure, t, toiles, rouleaux };
}

// Zelfde rekenregel als in assets/app.js (prixUnitaire): korting volgens staffel.
export function palierPour(remises, n) {
  let p = null;
  for (const x of remises.paliers) if (n >= x.min) p = x;
  return p;
}
export function prixRemise(remises, prix, pct) {
  const v = prix * (1 - pct / 100);
  return remises.arrondirPrixUnitaire ? Math.round(v) : Math.round(v * 100) / 100;
}
