// Leest config/ en content/ en maakt daar de productlijst van.
// Niets hierin is een prijs of percentage: die staan allemaal in config/.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Franse typografie: vaste (niet-brekende) spatie vóór : ; ! ? % » en na «.
export const typo = s => s.replace(/ ([:;!?%»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
const typographie = o => typeof o === 'string' ? typo(o) : Array.isArray(o) ? o.map(typographie) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k.startsWith('_') ? v : typographie(v)])) : o;
const lees = (racine, f) => JSON.parse(readFileSync(join(racine, f), 'utf8'));

export function chargerDonnees(racine) {
  const site = lees(racine, 'config/site.json');
  const remises = lees(racine, 'config/remises.json');
  const formatsCfg = lees(racine, 'config/formats.json');
  const { lignes } = lees(racine, 'config/lignes.json');
  const livraison = lees(racine, 'config/livraison.json');
  const t = typographie(lees(racine, 'content/fr.json'));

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
        url: `/toiles/${l.id}/${f.id}/`,
      });
    }
  }

  const rouleaux = lignes.filter(l => l.rouleau).map(l => ({
    type: 'rouleau',
    sku: `EDA-${l.code}-ROL`,
    ligne: l.id,
    nom: `Rouleau ${l.nom}`,
    largeur: l.rouleau.largeurM,
    longueur: l.rouleau.longueurRouleauM,
    prixRouleau: l.rouleau.prixRouleau ?? null,
    surDemande: l.rouleau.prixRouleau == null,
    provisoire: !!(l.rouleau.provisoire || l.provisoire),
    url: `/rouleaux/${l.id}/`,
  }));

  // Lijnen zonder prijs op spieraam (matières): één pagina met maatkeuze en 'Demander le prix'.
  const formatsDe = l => l.formats === 'tous' ? formats : formats.filter(f => l.formats.includes(f.id));

  return { site, remises, formatsCfg, formats, formatsDe, lignes, livraison, t, toiles, rouleaux };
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
