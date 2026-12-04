/* Entrepôt des Arts · winkelwagen, staffelkorting, afrekenen.
   Prijzen, kortingen en bezorgkosten komen uit window.EDA (gemaakt uit config/). */
{
const E = window.EDA, T = E.t, R = E.remises, UI = T.ui, FR = E.langue === 'fr';
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (m, k) => (v[k] ?? m));
const dh = n => { const r = Math.round(n * 100) / 100; return (Number.isInteger(r) ? String(r) : r.toFixed(2).replace('.', ',')).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' DH'; };
const RACINE = document.body.dataset.racine || '/', PREVIEW = document.body.dataset.mode === 'preview';
// Paden in de gegevens zijn zonder taal (/toiles/…); url() zet de taal ervoor (/en/toiles/…).
const url = p0 => { const p = (E.prefixe || '') + p0; return PREVIEW ? RACINE + p.replace(/^\//, '') + (p.endsWith('/') || p === '' ? 'index.html' : '') : p; };
const pct = n => esc(fill(T.produit.economie, { pct: n })).replace(' %', '&nbsp;%');
const deux = k => `${UI[k]}${FR ? ' ' : ''}: `;
const fmt = p => p.surMesure ? p.nom : p.type === 'toile' ? `${E.lignes[p.ligne].nom} ${p.l} × ${p.h} cm` : `${p.nom}`;

// ---------- opslag ----------
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  sget(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } },
  sset(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
// ---------- sur mesure: prijs (zelfde regel als config/sur-mesure.json) ----------
const SMC = E.surMesure || {};
function prixSurMesure(ligne, l, h) {
  const b = SMC.base, idx = SMC.indices?.[ligne] ?? 1, r = SMC.rabatCm || 0;
  const ess = b.fixe + b.parCm2 * l * h;
  const plus = idx > 1 ? Math.max((idx - 1) * SMC.prixToileCm2 * (l + r) * (h + r), SMC.plusValueMin || 0) : 0;
  const net = ess + plus, opslag = Math.max(net * (SMC.opslagPct || 0) / 100, SMC.opslagMin || 0);
  const a = SMC.arrondi || 1;
  return Math.ceil((net + opslag) / a) * a;
}
const smDansLimites = (l, h) => Math.min(l, h) >= SMC.minCm && Math.min(l, h) <= SMC.maxCoteCourtCm && Math.max(l, h) <= SMC.maxCoteLongCm;
const smSku = (ligne, l, h) => `EDA-SM-${E.lignes[ligne].code}-${l}x${h}`;
// Maatwerk in de winkelwagen wordt een gewoon doek (type toile): staffel, bezorging en bestelbericht werken zo vanzelf.
function produitSurMesure(ligne, l, h) {
  const sku = smSku(ligne, l, h);
  if (!E.produits[sku]) E.produits[sku] = { type: 'toile', surMesure: true, sku, ligne, format: `${l}x${h}`, l, h, prix: prixSurMesure(ligne, l, h), url: '/sur-mesure/', nom: fill(T.surMesure.nomPanier, { gamme: E.lignes[ligne].nom, l, h }) };
  return E.produits[sku];
}
store.get('eda-panier', []).forEach(i => { const m = i.sm; if (m && E.lignes[m.ligne] && SMC.base && smDansLimites(m.l, m.h)) produitSurMesure(m.ligne, m.l, m.h); });
let panier = store.get('eda-panier', []).filter(i => E.produits[i.sku] && i.qte > 0);
const sauver = () => { store.set('eda-panier', panier); compte(); };
function ajouter(sku, qte, mode) {
  const ex = panier.find(i => i.sku === sku && (i.mode || '') === (mode || ''));
  const p = E.produits[sku], sm = p?.surMesure ? { ligne: p.ligne, l: p.l, h: p.h } : null;
  if (ex) ex.qte += qte; else panier.push({ sku, qte, ...(mode ? { mode } : {}), ...(sm ? { sm } : {}) });
  sauver();
  suivi('AddToCart', { content_ids: [sku], value: 0, currency: 'MAD' });
}
function compte() {
  const n = panier.reduce((a, i) => a + (E.produits[i.sku].type === 'toile' ? i.qte : 1), 0);
  $$('[data-compte]').forEach(el => { el.textContent = n; el.hidden = !n; });
}

// ---------- rekenen ----------
const palier = n => { let p = null; for (const x of R.paliers) if (n >= x.min) p = x; return p; };
const unit = (prix, pct) => { const v = prix * (1 - pct / 100); return R.arrondirPrixUnitaire ? Math.round(v) : Math.round(v * 100) / 100; };
const prochain = n => R.paliers.find(x => x.min > n);

function zone(ville) {
  const z = E.livraison.zones;
  return z.find(x => Array.isArray(x.villes) && x.villes.includes(ville)) || z.find(x => x.villes === 'autres');
}

function calcul(items, { ville = '', mode = 'livraison' } = {}) {
  const parLigne = {};
  for (const i of items) { const p = E.produits[i.sku]; if (p.type === 'toile') parLigne[p.ligne] = (parLigne[p.ligne] || 0) + i.qte; }
  const lignes = items.map(i => {
    const p = E.produits[i.sku];
    if (p.type === 'toile') {
      const n = R.compterParLigne ? parLigne[p.ligne] : i.qte, pal = palier(n);
      const u = pal ? unit(p.prix, pal.pourcentage) : p.prix;
      return { i, p, u, brut: p.prix * i.qte, total: Math.round(u * i.qte * 100) / 100, pal };
    }
    const u = p.prixRouleau;
    return { i, p, u, brut: u * i.qte, total: u * i.qte, pal: null };
  });
  const brut = lignes.reduce((a, l) => a + l.brut, 0), sousTotal = Math.round(lignes.reduce((a, l) => a + l.total, 0) * 100) / 100;
  let liv = { frais: null, texte: T.panier.livraisonCalculee };
  if (mode === 'retrait') liv = { frais: 0, texte: E.livraison.retrait.nom };
  else if (ville) {
    const z = zone(ville);
    const P = E.livraison.poids, lourd = P && z.gratuitDes == null && lignes.some(l => l.p.type === 'rouleau' || Math.max(l.p.l, l.p.h) >= P.coteCm);
    const g = z.gratuitDes != null && sousTotal >= z.gratuitDes;
    liv = { frais: g ? 0 : z.frais, texte: `${z.mode}${g ? UI.gratuiteSuffixe : ''}`, delai: z.delai, provisoire: z.provisoire, note: lourd ? P.note : '' };
  }
  const indices = Object.entries(parLigne).map(([g, n]) => {
    const nx = prochain(n), pal = palier(n), nom = E.lignes[g].nom;
    if (nx && nx.min - n <= R.indiceProchainPalier) { const k = nx.min - n; return fill(T.panier.encore, { n: k, s: k > 1 ? UI.s : '', gamme: nom, palier: FR ? nx.nom.toLowerCase() : nx.nom, pct: nx.pourcentage }); }
    if (pal) return fill(T.panier.palierAtteint, { palier: pal.nom, pct: pal.pourcentage, n, gamme: nom });
    return null;
  }).filter(Boolean);
  return { ville: mode === 'retrait' ? '' : ville, lignes, brut, remise: Math.round((brut - sousTotal) * 100) / 100, sousTotal, liv, total: sousTotal + (liv.frais || 0), indices };
}

// ---------- kleine UI ----------
let toastT;
function toast(msg) { const el = $('[data-toast]'); if (!el) return; el.innerHTML = msg; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 3200); }
const wa = txt => `https://wa.me/${E.site.whatsapp}?text=${encodeURIComponent(txt)}`;
function stepper(root, onChange) {
  const q = $('[data-qte]', root);
  const set = v => { q.value = Math.max(1, Math.min(999, parseInt(v, 10) || 1)); onChange(); };
  $('[data-moins]', root)?.addEventListener('click', () => set(+q.value - 1));
  $('[data-plus]', root)?.addEventListener('click', () => set(+q.value + 1));
  q.addEventListener('input', () => onChange());
  q.addEventListener('change', () => set(q.value));
  return { get: () => Math.max(1, parseInt(q.value, 10) || 1), set };
}

// home: zwevende WhatsApp-knop pas na wat scrollen (dekt anders de heroknoppen af op mobiel)
if (document.body.classList.contains('accueil')) { const f = () => document.body.classList.toggle('defile', scrollY > 160); addEventListener('scroll', f, { passive: true }); f(); }

// menu
const burger = $('[data-burger]');
// Past het menu niet op één regel (vertaling, lange labels)? Dan hamburgermenu, ook op desktop.
(() => {
  const tete = $('.tete'), menu = $('#menu'); if (!tete || !menu) return;
  let bezig = false;
  const meet = () => {
    if (bezig) return; bezig = true;
    tete.classList.remove('compact');
    if (getComputedStyle(menu).position !== 'absolute') {
      const links = $$('#menu > a'), zoek = $('.cherche', menu), laatste = links.at(-1);
      const rij = $('.tete-in', tete);
      const teVol = menu.scrollWidth > menu.clientWidth + 1 || rij.scrollWidth > rij.clientWidth + 1 || (laatste && zoek && laatste.getBoundingClientRect().right > zoek.getBoundingClientRect().left - 12)
        || links.some((a, i) => i && a.getBoundingClientRect().left < links[i - 1].getBoundingClientRect().right + 8);
      tete.classList.toggle('compact', !!teVol);
      if (!teVol && document.body.classList.contains('menu-ouvert')) { document.body.classList.remove('menu-ouvert'); burger?.setAttribute('aria-expanded', 'false'); }
    }
    requestAnimationFrame(() => { bezig = false; });
  };
  meet(); addEventListener('resize', meet); document.fonts?.ready.then(meet);
  new MutationObserver(meet).observe(menu, { subtree: true, childList: true, characterData: true });
  new MutationObserver(meet).observe(document.documentElement, { attributes: true, attributeFilter: ['lang', 'class'] });
})();
burger?.addEventListener('click', () => { const o = document.body.classList.toggle('menu-ouvert'); burger.setAttribute('aria-expanded', o); });

// zoeken: naar /toiles/ met het formaat als filter
$$('[data-cherche]').forEach(f => f.addEventListener('submit', e => {
  e.preventDefault();
  const q = $('input', f).value.toLowerCase().replace(/[×*\s]+/g, 'x').replace(/cm/g, '');
  location.href = url('/toiles/') + (q ? '#f-' + encodeURIComponent(q) : '');
  if (location.pathname.includes('/toiles')) setTimeout(filtrer, 0);
}));

// ---------- productpagina ----------
const prodEl = $('[data-produit]');
if (prodEl) {
  const p = E.produits[prodEl.dataset.produit], L = E.lignes[p.ligne];
  let pack = '1', vientDAjouter = false;
  // Na "Ajouter" stuurt de WhatsApp-knop alleen de winkelwagen (niet winkelwagen + nieuwe keuze); zodra de klant weer kiest, telt de keuze weer mee.
  const st = stepper(prodEl, () => { vientDAjouter = false; maj(); });
  function maj() {
    const q = st.get();
    const autres = panier.filter(i => { const x = E.produits[i.sku]; return x.type === 'toile' && x.ligne === p.ligne; }).reduce((a, i) => a + i.qte, 0);
    const pal = palier(q + (R.compterParLigne ? autres : 0));
    const u = pal ? unit(p.prix, pal.pourcentage) : p.prix;
    $('[data-prix-unit]', prodEl).textContent = dh(u);
    $('[data-total-ligne]', prodEl).innerHTML = q > 1 || pal ? `${q} × ${dh(u)} = <b>${dh(u * q)}</b>${pal ? ` · ${esc(pal.label)} ${pct(pal.pourcentage)}` : ''}${autres && pal ? ` <small>${esc(fill(UI.avecVos, { n: autres, s: autres > 1 ? UI.s : '', gamme: L.nom }))}</small>` : ''}` : '';
    const n = q;
    const items = vientDAjouter && panier.length ? panier : panier.some(i => i.sku === p.sku) ? panier.map(i => i.sku === p.sku ? { ...i, qte: i.qte + n } : i) : [...panier, { sku: p.sku, qte: n }];
    const waB = $('[data-wa-produit]', prodEl);
    waB.href = wa(texteCommande(calcul(items, { ville: store.get('eda-ville', '') })));
    waB.textContent = vientDAjouter && panier.length ? T.produit.whatsappPanier : T.produit.whatsapp;
    // knop die bij het aantal past oplichten
    $$('.choix', prodEl).forEach(b => b.setAttribute('aria-pressed', +b.dataset.n === q));
    const k = $$('.choix', prodEl).find(b => +b.dataset.n === q)?.dataset.pack || (q >= 30 && $('[data-pack="30"]', prodEl) ? '30' : p.carton && q >= p.carton ? 'carton' : q >= 3 ? '3' : '1');
    montrer(k);
  }
  function montrer(k) {
    pack = k;
    $$('[data-visuel]', prodEl).forEach(v => v.hidden = v.dataset.visuel !== k);
    $$('[data-vue]', prodEl).forEach(v => v.hidden = true);
    $$('[data-vignette]', prodEl).forEach((b, i) => b.setAttribute('aria-pressed', i === 0));
    const c = $('[data-contenu]', prodEl);
    if (c) { c.hidden = !(k === 'carton' || k === '30'); const nb = $('[data-ncarton]', c); if (nb) nb.textContent = k === '30' ? 30 : p.carton; }
  }
  $$('.choix', prodEl).forEach(b => b.addEventListener('click', () => st.set(b.dataset.n)));
  $$('[data-vignette]', prodEl).forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.vignette;
    $$('[data-vignette]', prodEl).forEach(x => x.setAttribute('aria-pressed', x === b));
    $$('[data-visuel]', prodEl).forEach(v => v.hidden = k !== 'principal' || v.dataset.visuel !== pack);
    $$('[data-vue]', prodEl).forEach(v => v.hidden = v.dataset.vue !== k);
  }));
  $('[data-ajouter]', prodEl).addEventListener('click', () => {
    const q = st.get(); ajouter(p.sku, q);
    toast(`${esc(T.produit.ajoute)} · ${q} × ${esc(fmt(p))} <a href="${url('/panier/')}">${esc(T.panier.titre)} →</a>`);
    st.set(1);
    vientDAjouter = true; maj();
  });
  maj();
}

// ---------- rol (per hele rol) ----------
const rolEl = $('[data-rouleau]');
if (rolEl) {
  const p = E.produits[rolEl.dataset.rouleau];
  const st = stepper(rolEl, maj);
  function maj() { const q = st.get(); $('[data-total-ligne]', rolEl).innerHTML = q > 1 ? `${q} × ${dh(p.prixRouleau)} = <b>${dh(p.prixRouleau * q)}</b>` : ''; }
  $('[data-ajouter]', rolEl).addEventListener('click', () => { const q = st.get(); ajouter(p.sku, q); toast(`${esc(T.produit.ajoute)} · ${q} × ${esc(fmt(p))} <a href="${url('/panier/')}">${esc(T.panier.titre)} →</a>`); });
  maj();
}

// ---------- prijs op aanvraag (matières, rollen zonder prijs) ----------
$$('[data-demande]').forEach(el => {
  const sel = $('[data-format-demande]', el), lienWa = $('[data-wa-demande]', el);
  const st = stepper(el, maj);
  function maj() {
    const n = st.get();
    lienWa.href = wa(fill(el.dataset.modele, { n, s: n > 1 ? UI.s : '', format: sel ? sel.value : '' }));
  }
  sel?.addEventListener('change', maj);
  maj();
});

// ---------- zoeken op maat (/toiles/) ----------
const blocs = $$('[data-gamme-bloc]');
function filtrer() {
  if (!blocs.length) return;
  const h = decodeURIComponent(location.hash.slice(1));
  const q = h.startsWith('f-') ? h.slice(2) : '';
  const ok = f => !q || f === q || f.startsWith(q) || f.split('x').reverse().join('x') === q;
  blocs.forEach(b => {
    $$('[data-format]', b).forEach(el => { el.hidden = !ok(el.dataset.format); });
    $$('[data-groupe]', b).forEach(g => { g.hidden = !$$('[data-format]', g).some(el => !el.hidden); });
  });
  const r = $('[data-recherche]');
  if (r) { r.hidden = !q; $('[data-recherche-txt]', r).textContent = q ? FR ? `« ${q.replace('x', ' × ')} »` : `“${q.replace('x', ' × ')}”` : ''; }
}
if (blocs.length) {
  $('[data-reset]')?.addEventListener('click', () => { history.replaceState(null, '', location.pathname); filtrer(); });
  addEventListener('hashchange', filtrer);
  filtrer();
}

// ---------- sur mesure: calculator ----------
$$('[data-sur-mesure]').forEach(f => {
  const SM = T.surMesure, calc = f.hasAttribute('data-calc') && SMC.base;
  const st = $('[data-qte]', f) ? stepper(f, () => maj()) : { get: () => Math.max(1, parseInt(f.n.value, 10) || 1) };
  const ligne = () => (f.querySelector('input[name=gamme]:checked') || f.querySelector('input[name=gamme]'));
  const entier = v => { const n = parseInt(v, 10); return Number.isFinite(n) && n > 0 ? n : 0; };
  const voir = (sel, on) => { const el = $(sel, f); if (el) el.hidden = !on; return el; };
  let courant = null;
  function maj() {
    const n = st.get(), L = ligne(), id = L.value, nom = L.dataset.nom || E.lignes[id]?.nom || L.value;
    const l = entier(f.l.value), h = entier(f.h.value);
    const base = { n, s: n > 1 ? UI.s : '', l: l || '?', h: h || '?', gamme: nom };
    let txt = fill(f.dataset.modele, base);
    courant = null;
    if (calc) {
      const ok = l && h && smDansLimites(l, h), petit = l && h && Math.min(l, h) < SMC.minCm;
      voir('[data-sm-attente]', !(l && h));
      const er = voir('[data-sm-erreur]', l && h && !ok);
      if (er && l && h && !ok) er.textContent = petit ? fill(SM.tropPetit, { min: SMC.minCm }) : fill(SM.tropGrand, { court: SMC.maxCoteCourtCm, long: SMC.maxCoteLongCm });
      voir('[data-sm-prix]', ok); voir('[data-sm-ajouter]', ok);
      const std = voir('[data-sm-standard]', false);
      if (ok) {
        const p = produitSurMesure(id, l, h);
        // staffel telt ook de doeken van dezelfde lijn die al in de winkelwagen zitten (zoals op de productpagina)
        const autres = panier.filter(i => { const x = E.produits[i.sku]; return x.type === 'toile' && x.ligne === id && x.sku !== p.sku; }).reduce((a, i) => a + i.qte, 0);
        const pal = palier(n + (R.compterParLigne ? autres : 0)), u = pal ? unit(p.prix, pal.pourcentage) : p.prix;
        $('[data-sm-unit]', f).textContent = dh(u);
        $('[data-sm-total]', f).innerHTML = n > 1 || pal ? `${n} × ${dh(u)} = <b>${dh(u * n)}</b>${pal ? ` · ${esc(pal.label)} ${pct(pal.pourcentage)}` : ''}${autres && pal ? ` <small>${esc(fill(UI.avecVos, { n: autres, s: autres > 1 ? UI.s : '', gamme: E.lignes[id].nom }))}</small>` : ''}` : '';
        txt = fill(SM.messageCommande, { ...base, prix: dh(u), total: dh(u * n) });
        courant = p;
        // bestaat deze maat al als vast formaat? Dan tonen we die (goedkoper en direct leverbaar).
        const s = [`EDA-${E.lignes[id].code}-${l}x${h}`, `EDA-${E.lignes[id].code}-${h}x${l}`].map(k => E.produits[k]).find(Boolean);
        if (s && std) { std.hidden = false; $('span', std).textContent = fill(SM.standard, { gamme: nom, prix: dh(s.prix) }); const a = $('a', std); a.href = url(s.url); a.textContent = SM.standardLien; }
      }
      $('[data-sm-wa]', f).textContent = ok ? SM.commanderWa : l && h ? SM.demander : SM.commanderWa;
    }
    if (f.remarque.value.trim()) txt += '\n' + f.remarque.value.trim();
    $('[data-sm-wa]', f).href = wa(txt);
    $('[data-sm-mail]', f).href = `mailto:${f.dataset.email}?subject=${encodeURIComponent(f.dataset.sujet || UI.sujetSurMesure)}&body=${encodeURIComponent(txt)}`;
  }
  $('[data-sm-ajouter]', f)?.addEventListener('click', () => {
    if (!courant) return;
    const q = st.get(); ajouter(courant.sku, q);
    toast(`${esc(T.produit.ajoute)} · ${q} × ${esc(fmt(courant))} <a href="${url('/panier/')}">${esc(T.panier.titre)} →</a>`);
    maj();
  });
  f.addEventListener('submit', e => e.preventDefault());
  f.addEventListener('input', maj); f.addEventListener('change', maj); maj();
});

// ---------- scholenpakketten ----------
$$('[data-pack-ecole]').forEach(b => b.addEventListener('click', () => {
  JSON.parse(b.dataset.packEcole).forEach(([sku, q]) => ajouter(sku, q));
  toast(`${esc(T.produit.ajoute)} <a href="${url('/panier/')}">${esc(T.panier.titre)} →</a> <a target="_blank" rel="noopener" href="${wa(texteCommande(calcul(panier, { ville: store.get('eda-ville', '') })))}">${esc(T.produit.ouWhatsapp)}</a>`);
}));

// ---------- winkelwagen ----------
function texteCommande(c, numero, client) {
  // Opgemaakt voor WhatsApp: *vet* voor product en totaal, één blok per product, lege regel ertussen.
  const d2 = k => `${k}${FR ? ' ' : ''}: `;
  const l = [numero ? `*${fill(T.whatsapp.commande, { numero })}*` : T.whatsapp.panier, ''];
  for (const x of c.lignes) {
    const par = x.p.type === 'toile' ? UI.parToile : UI.parRouleau;
    l.push(`*${x.i.qte} × ${fmt(x.p)}*`);
    l.push(`${dh(x.u)} ${par}${x.pal ? ` (${FR ? x.pal.nom.toLowerCase() : x.pal.nom} ${fill(T.produit.economie, { pct: x.pal.pourcentage })})` : ''} = ${dh(x.total)}`);
    l.push(`_${UI.ref} ${x.p.sku}_`, '');
  }
  if (c.remise) { l.push(`${d2(T.panier.sousTotal)}${dh(c.brut)}`); l.push(`${d2(T.panier.remises)}−${dh(c.remise)}`); }
  if (!client) {
    // Zonder kassa (winkelwagen, productpagina): stad als die gekozen is, en lege regels die de klant in WhatsApp invult.
    if (c.ville) {
      l.push(`${d2(T.panier.livraison)}${c.liv.frais === 0 ? `${UI.gratuite} (${c.liv.texte.replace(UI.gratuiteSuffixe, '')})` : `${dh(c.liv.frais)} (${c.liv.texte})`}`);
      if (c.liv.note) l.push(`_${c.liv.note}_`);
      l.push(`*${d2(T.panier.total)}${dh(c.total)}*`, '');
    } else l.push(`*${d2(T.panier.total)}${dh(c.sousTotal)}*${UI.plusLivraison}`, '');
    l.push(`*${UI.client}*`, deux('nom'), `${deux('ville')}${c.ville || ''}`, deux('adresse'));
  } else {
    l.push(`${d2(T.panier.livraison)}${c.liv.frais == null ? c.liv.texte : c.liv.frais === 0 ? `${UI.gratuite} (${c.liv.texte.replace(UI.gratuiteSuffixe, '')})` : `${dh(c.liv.frais)} (${c.liv.texte})`}`);
    if (c.liv.note) l.push(`_${c.liv.note}_`);
    l.push(`*${d2(T.panier.total)}${dh(c.total)}*${c.liv.frais == null ? UI.plusLivraison : ''}`, '');
    l.push(`*${UI.client}*`, `${deux('nom')}${client.nom}`, `${deux('telephone')}${client.telephone}`, `${deux('ville')}${client.ville}`, client.mode === 'retrait' ? `${deux('retrait')}${E.livraison.retrait.nom}` : `${deux('adresse')}${client.adresse}`);
    if (client.etablissement) l.push(`${deux('etablissement')}${client.nomEtablissement}${client.ice ? ` · ICE ${client.ice}` : ''}`);
    if (client.remarque) l.push(`${deux('remarque')}${client.remarque}`);
    l.push(`${deux('paiement')}${client.paiement === 'virement' ? T.commande.paiementVirement : T.commande.paiementMessage}`);
  }
  const txt = l.join('\n').replace(/ +$/gm, ' ').trim();
  return FR ? txt.replace(/ ([:;!?%])/g, ' $1') : txt;
}
function lignesHTML(c, editable) {
  return c.lignes.map((x, k) => `<div class="ligne-panier"><div><a href="${url(x.p.url)}"><b>${esc(fmt(x.p))}</b></a><span class="mono">${esc(x.p.sku)}</span>
${x.pal ? `<span class="remise">${pct(x.pal.pourcentage)} ${esc(FR ? x.pal.nom.toLowerCase() : x.pal.nom)}</span>` : ''}</div>
<div class="lp-qte">${editable ? `<div class="stepper petit"><button type="button" data-k="${k}" data-d="-1" aria-label="${esc(UI.moins)}">−</button><input type="number" min="0" value="${x.i.qte}" data-kq="${k}" aria-label="${esc(UI.quantite)}"><button type="button" data-k="${k}" data-d="1" aria-label="${esc(UI.plus)}">+</button></div>` : `${x.i.qte} ×`}</div>
<div class="lp-prix">${x.pal ? `<s>${dh(x.p.type === 'toile' ? x.p.prix : x.brut / x.i.qte)}</s> ` : ''}${dh(x.u)}<b>${dh(x.total)}</b></div>
${editable ? `<button type="button" class="lien retirer" data-suppr="${k}">${esc(T.panier.supprimer)}</button>` : ''}</div>`).join('');
}
function totauxHTML(c) {
  return `<dl class="totaux"><div><dt>${esc(T.panier.sousTotal)}</dt><dd>${dh(c.brut)}</dd></div>${c.remise ? `<div class="remise"><dt>${esc(T.panier.remises)}</dt><dd>−${dh(c.remise)}</dd></div>` : ''}
<div><dt>${esc(T.panier.livraison)}</dt><dd>${c.liv.frais == null ? `<small>${esc(c.liv.texte)}</small>` : c.liv.frais === 0 ? esc(UI.gratuite) : dh(c.liv.frais)}${c.liv.provisoire ? ` <small>${esc(UI.aConfirmer)}</small>` : ''}${c.liv.delai ? `<small class="delai">${esc(c.liv.delai)}</small>` : ''}</dd></div>${c.liv.note ? `<p class="note">${esc(c.liv.note)}</p>` : ''}
<div class="total"><dt>${esc(c.liv.frais == null ? T.panier.totalHors : T.panier.total)}</dt><dd>${dh(c.total)}</dd></div></dl>`;
}
const panierEl = $('[data-panier]');
function rendrePanier() {
  if (!panierEl) return;
  if (!panier.length) { panierEl.innerHTML = `<div class="vide"><p>${esc(T.panier.vide)}</p><a class="btn" href="${url('/toiles/')}">${esc(T.panier.continuer)}</a></div>`; return; }
  const ville = store.get('eda-ville', '');
  const c = calcul(panier, { ville: E.livraison.villes.includes(ville) ? ville : '' });
  const n = panier.reduce((a, i) => a + i.qte, 0);
  const boutons = `<a class="btn large wa-plein" target="_blank" rel="noopener" href="${wa(texteCommande(c))}">${esc(T.panier.whatsapp)}</a><a class="btn large ghost" href="${url('/commande/')}">${esc(T.panier.commander)}</a>`;
  const r = (() => { const z = E.livraison.zones.find(x => x.gratuitDes != null); return z && (!c.ville || z.villes.includes(c.ville)) ? z.gratuitDes - c.sousTotal : 0; })();
  panierEl.innerHTML = `<div class="panier-resume"><p><b>${esc(fill(c.liv.frais == null ? T.panier.resumeHors : T.panier.resume, { n, s: n > 1 ? UI.s : '', total: dh(c.total) }))}</b></p><a class="btn wa-plein" target="_blank" rel="noopener" href="${wa(texteCommande(c))}">${esc(T.panier.whatsapp)}</a></div>
<div class="panier-grille"><div>${c.indices.map(x => `<p class="indice">${esc(x)}</p>`).join('')}${lignesHTML(c, true)}<p><a href="${url('/toiles/')}">← ${esc(T.panier.continuer)}</a></p></div>
<aside class="recap"><label class="ville-panier">${esc(T.panier.ville)}<select data-ville-panier><option value="">—</option>${E.livraison.villes.map(v => `<option${v === c.ville ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></label>${totauxHTML(c)}<p class="note">${esc(T.panier.livraisonInfo)}${c.ville ? '' : `<br>${esc(T.produit.delai)}`}${r > 0 ? `<br><b>${esc(fill(T.panier.encoreGratuit, { montant: dh(r) }))}</b>` : ''}</p>${boutons}<p class="note">${esc(T.panier.memePrix)}</p></aside></div>`;
}
panierEl?.addEventListener('click', e => {
  const b = e.target.closest('[data-k]'), s = e.target.closest('[data-suppr]');
  if (b) { const i = panier[+b.dataset.k]; i.qte = Math.max(0, i.qte + +b.dataset.d); }
  else if (s) panier.splice(+s.dataset.suppr, 1);
  else return;
  panier = panier.filter(i => i.qte > 0); sauver(); rendrePanier();
});
panierEl?.addEventListener('change', e => {
  if (e.target.matches('[data-ville-panier]')) { store.set('eda-ville', e.target.value); rendrePanier(); return; }
  const q = e.target.closest('[data-kq]'); if (!q) return;
  panier[+q.dataset.kq].qte = Math.max(0, parseInt(q.value, 10) || 0);
  panier = panier.filter(i => i.qte > 0); sauver(); rendrePanier();
});
rendrePanier();

// ---------- afrekenen ----------
const caisse = $('[data-caisse]');
if (caisse) {
  const recap = $('[data-recap]', caisse), f = caisse.elements;
  const avecForm = !!E.site.commandes.formulaireUrl;
  if (!panier.length) { caisse.innerHTML = `<div class="vide"><p>${esc(T.panier.vide)}</p><a class="btn" href="${url('/toiles/')}">${esc(T.panier.continuer)}</a></div>`; }
  else {
    suivi('InitiateCheckout', {});
    const opts = () => ({ ville: f.ville.value, mode: f.mode?.value || 'livraison' });
    if (f.ville && !f.ville.value) { const v = store.get('eda-ville', ''); if (E.livraison.villes.includes(v)) f.ville.value = v; }
    const majRecap = () => {
      const c = calcul(panier, opts());
      recap.innerHTML = `<h2>${esc(T.panier.titre)}</h2>${lignesHTML(c, false)}${totauxHTML(c)}<p class="cgv-ligne">${E.cgv}</p><button class="btn large wa-plein" type="submit" data-confirmer>${esc(T.commande.confirmerWhatsapp)}</button><p class="confiance">${esc(T.produit.confiance)}</p>${c.ville ? '' : `<p class="note">${esc(T.produit.delai)}</p>`}<p class="erreur" data-erreur hidden></p>`;
      $('[data-adresse]', caisse).hidden = opts().mode === 'retrait';
    };
    caisse.addEventListener('change', e => {
      if (e.target.matches('[data-etab]')) $('[data-etab-champs]', caisse).hidden = !e.target.checked;
      if (['ville', 'mode'].includes(e.target.name)) { if (e.target.name === 'ville') store.set('eda-ville', e.target.value); majRecap(); }
    });
    majRecap();
    const tel = v => { const x = v.replace(/[\s.\-()]/g, ''); return /^(\+212|00212|212|0)[5-7]\d{8}$/.test(x) || /^(\+|00)(?!212)[1-9]\d{6,14}$/.test(x); };
    caisse.addEventListener('submit', async e => {
      e.preventDefault();
      $$('.champ-erreur', caisse).forEach(x => x.remove());
      const err = (el, msg) => { const p = document.createElement('small'); p.className = 'champ-erreur'; p.textContent = msg; el.closest('label').append(p); return el; };
      const o = opts(), bad = [];
      if (!f.nom.value.trim()) bad.push(err(f.nom, T.commande.requis));
      if (!f.telephone.value.trim()) bad.push(err(f.telephone, T.commande.requis)); else if (!tel(f.telephone.value)) bad.push(err(f.telephone, T.commande.telInvalide));
      if (!f.ville.value) bad.push(err(f.ville, T.commande.requis));
      if (o.mode !== 'retrait' && !f.adresse.value.trim()) bad.push(err(f.adresse, T.commande.requis));
      if (f.etablissement.checked) { if (!f.nomEtablissement.value.trim()) bad.push(err(f.nomEtablissement, T.commande.requis)); const ice = f.ice.value.replace(/\s/g, ''); if (ice && !/^\d{15}$/.test(ice)) bad.push(err(f.ice, T.commande.iceInvalide)); }
      if (bad.length) { bad[0].focus(); return; }
      const c = calcul(panier, o);
      const d = new Date(), numero = `${E.site.commandes.prefixeNumero}-${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      const client = { nom: f.nom.value.trim(), telephone: f.telephone.value.trim(), ville: f.ville.value, mode: o.mode, adresse: f.adresse.value.trim(), remarque: f.remarque.value.trim(), etablissement: f.etablissement.checked, nomEtablissement: f.nomEtablissement.value.trim(), ice: f.ice.value.trim(), paiement: f.paiement?.value || 'livraison' };
      const texte = texteCommande(c, numero, client);
      // WhatsApp meteen openen (nog binnen de tik, anders blokkeert de browser het venster), daarna de bestelling per e-mail.
      const fen = window.open(wa(texte), '_blank', 'noopener');
      const btn = $('[data-confirmer]', caisse);
      let via = 'whatsapp';
      if (avecForm) {
        btn.disabled = true; btn.textContent = T.commande.envoi;
        try {
          const ctl = new AbortController(); setTimeout(() => ctl.abort(), 8000);
          const r = await fetch(E.site.commandes.formulaireUrl, { method: 'POST', keepalive: true, signal: ctl.signal, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ _subject: `Commande ${numero} · ${dh(c.total)}`, _template: 'box', numero, statut: E.site.commandes.statuts?.[0], total: c.total, ...client, commande: texte }) });
          const j = await r.json().catch(() => ({}));
          if (r.ok && String(j.success) !== 'false') via = 'formulaire';
        } catch {}
      }
      suivi('Purchase', { value: c.total, currency: 'MAD' });
      store.sset('eda-commande', { numero, texte, via, ouvert: !!fen, total: c.total });
      panier = []; sauver();
      location.href = url('/merci/');
    });
  }
}

// ---------- bevestiging ----------
const merciEl = $('[data-merci]');
if (merciEl) {
  const c = store.sget('eda-commande');
  if (!c) merciEl.innerHTML = `<h1>${esc(T.merci.titre)}</h1><p><a class="btn" href="${url('/')}">${esc(T.merci.retour)}</a></p>`;
  else {
    const recu = c.via === 'formulaire';
    merciEl.innerHTML = `<h1>${esc(recu ? T.merci.titre : T.merci.titreWhatsapp)}</h1><p class="lead">${fill(recu ? T.merci.texte : T.merci.texteWhatsapp, { numero: esc(c.numero) })}</p>
<p><a class="btn large wa-plein" target="_blank" rel="noopener" href="${wa(c.texte)}">${esc(T.merci.envoyer)}</a></p>
<details class="message-wa"><summary>${esc(T.merci.voirMessage)}</summary><pre class="recap-texte">${esc(c.texte)}</pre></details><p><a href="${url('/')}">${esc(T.merci.retour)}</a></p>`;
  }
}

// ---------- contact → WhatsApp ----------
$('[data-contact]')?.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target.elements;
  window.open(wa(`${T.whatsapp.bonjour}, ${f.message.value}\n— ${f.nom.value}`), '_blank', 'noopener');
});

// ---------- meten (alleen met toestemming en als er ID's zijn) ----------
const M = E.site.mesure || {};
const aMesure = !!(M.metaPixelId || M.googleAnalyticsId);
function charger() {
  if (M.metaPixelId && !window.fbq) {
    const f = window.fbq = function () { f.callMethod ? f.callMethod.apply(f, arguments) : f.queue.push(arguments); };
    f.push = f; f.loaded = true; f.version = '2.0'; f.queue = [];
    const s = document.createElement('script'); s.async = true; s.src = 'https://connect.facebook.net/en_US/fbevents.js'; document.head.append(s);
    fbq('init', M.metaPixelId); fbq('track', 'PageView');
  }
  if (M.googleAnalyticsId && !window.gtag) {
    window.dataLayer = window.dataLayer || []; window.gtag = function () { dataLayer.push(arguments); };
    const s = document.createElement('script'); s.async = true; s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(M.googleAnalyticsId)}`; document.head.append(s);
    gtag('js', new Date()); gtag('config', M.googleAnalyticsId, { anonymize_ip: true });
  }
}
function suivi(ev, data) {
  if (store.get('eda-cookies') !== 'oui') return;
  try { window.fbq?.('track', ev, data); window.gtag?.('event', ev.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase(), data); } catch {}
}
if (aMesure) {
  const choix = store.get('eda-cookies');
  if (choix === 'oui') charger();
  else if (!choix) {
    const b = $('[data-cookies]'); b.hidden = false;
    b.addEventListener('click', e => { const v = e.target.dataset.cookie; if (!v) return; store.set('eda-cookies', v); b.hidden = true; if (v === 'oui') charger(); });
  }
}

compte();
}
