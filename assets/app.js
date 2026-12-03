/* Entrepôt des Arts · winkelwagen, staffelkorting, afrekenen.
   Prijzen, kortingen en bezorgkosten komen uit window.EDA (gemaakt uit config/). */
{
const E = window.EDA, T = E.t, R = E.remises;
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (m, k) => (v[k] ?? m));
const dh = n => { const r = Math.round(n * 100) / 100; return (Number.isInteger(r) ? String(r) : r.toFixed(2).replace('.', ',')).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' DH'; };
const RACINE = document.body.dataset.racine || '/', PREVIEW = document.body.dataset.mode === 'preview';
const url = p => PREVIEW ? RACINE + p.replace(/^\//, '') + (p.endsWith('/') || p === '' ? 'index.html' : '') : p;
const fmt = p => p.type === 'toile' ? `${E.lignes[p.ligne].nom} ${p.l} × ${p.h} cm` : `${p.nom}`;

// ---------- opslag ----------
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  sget(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } },
  sset(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
let panier = store.get('eda-panier', []).filter(i => E.produits[i.sku] && i.qte > 0);
const sauver = () => { store.set('eda-panier', panier); compte(); };
function ajouter(sku, qte, mode) {
  const ex = panier.find(i => i.sku === sku && (i.mode || '') === (mode || ''));
  if (ex) ex.qte += qte; else panier.push(mode ? { sku, qte, mode } : { sku, qte });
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
    const entier = i.mode === 'rouleau', pct = entier ? R.rouleauEntier.pourcentage : 0;
    const base = entier ? p.prixMetre * p.longueur : p.prixMetre;
    const u = Math.round(base * (1 - pct / 100) * 100) / 100;
    return { i, p, u, brut: base * i.qte, total: Math.round(u * i.qte * 100) / 100, pal: entier ? { pourcentage: pct, label: R.rouleauEntier.label } : null };
  });
  const brut = lignes.reduce((a, l) => a + l.brut, 0), sousTotal = Math.round(lignes.reduce((a, l) => a + l.total, 0) * 100) / 100;
  let liv = { frais: null, texte: T.panier.livraisonCalculee };
  if (mode === 'retrait') liv = { frais: 0, texte: E.livraison.retrait.nom };
  else if (ville) {
    const z = zone(ville);
    const grand = z.coteMaxCm && lignes.some(l => l.p.type === 'rouleau' || Math.max(l.p.l, l.p.h) > z.coteMaxCm);
    if (grand) liv = { frais: null, texte: z.messageGrandFormat, contact: true };
    else { const g = z.gratuitDes != null && sousTotal >= z.gratuitDes; liv = { frais: g ? 0 : z.frais, texte: `${z.mode}${g ? ' · offerte' : ''}`, provisoire: z.provisoire }; }
  }
  const indices = Object.entries(parLigne).map(([g, n]) => {
    const nx = prochain(n), pal = palier(n), nom = E.lignes[g].nom;
    if (nx && nx.min - n <= R.indiceProchainPalier) { const k = nx.min - n; return fill(T.panier.encore, { n: k, s: k > 1 ? 's' : '', gamme: nom, palier: nx.nom.toLowerCase(), pct: nx.pourcentage }); }
    if (pal) return fill(T.panier.palierAtteint, { palier: pal.nom, pct: pal.pourcentage, n, gamme: nom });
    return null;
  }).filter(Boolean);
  return { lignes, brut, remise: Math.round((brut - sousTotal) * 100) / 100, sousTotal, liv, total: sousTotal + (liv.frais || 0), indices };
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

// menu
const burger = $('[data-burger]');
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
  let pack = '1';
  const st = stepper(prodEl, maj);
  function maj() {
    const q = st.get();
    const autres = panier.filter(i => { const x = E.produits[i.sku]; return x.type === 'toile' && x.ligne === p.ligne; }).reduce((a, i) => a + i.qte, 0);
    const pal = palier(q + (R.compterParLigne ? autres : 0));
    const u = pal ? unit(p.prix, pal.pourcentage) : p.prix;
    $('[data-prix-unit]', prodEl).textContent = dh(u);
    $('[data-total-ligne]', prodEl).innerHTML = q > 1 || pal ? `${q} × ${dh(u)} = <b>${dh(u * q)}</b>${pal ? ` · ${esc(pal.label)} −${pal.pourcentage}&nbsp;%` : ''}${autres && pal ? ` <small>(avec vos ${autres} toile${autres > 1 ? 's' : ''} ${esc(L.nom)} du panier)</small>` : ''}` : '';
    const n = q;
    $('[data-wa-produit]', prodEl).href = wa(fill(T.whatsapp.produit, { n, s: n > 1 ? 's' : '', gamme: L.nom, format: `${p.l}×${p.h}` }));
    // knop die bij het aantal past oplichten
    $$('.choix', prodEl).forEach(b => b.setAttribute('aria-pressed', +b.dataset.n === q));
    const k = $$('.choix', prodEl).find(b => +b.dataset.n === q)?.dataset.pack || (q >= 30 && $('[data-pack="30"]', prodEl) ? '30' : q >= p.carton ? 'carton' : q >= 3 ? '3' : '1');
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
    maj();
  });
  maj();
}

// ---------- rol ----------
const rolEl = $('[data-rouleau]');
if (rolEl) {
  const p = E.produits[rolEl.dataset.rouleau];
  let mode = 'metre';
  const st = stepper(rolEl, maj);
  function maj() {
    const q = st.get(), c = calcul([{ sku: p.sku, qte: q, mode }]).lignes[0];
    $('[data-prix-unit]', rolEl).textContent = dh(c.u);
    $('[data-unite]', rolEl).textContent = mode === 'metre' ? T.rouleaux.parMetre : '/ rouleau';
    $('[data-label-qte]', rolEl).textContent = mode === 'metre' ? T.rouleaux.metres : T.rouleaux.rouleaux;
    $('[data-total-ligne]', rolEl).innerHTML = `${q} × ${dh(c.u)} = <b>${dh(c.total)}</b>`;
  }
  $$('.choix', rolEl).forEach(b => b.addEventListener('click', () => { mode = b.dataset.mode; $$('.choix', rolEl).forEach(x => x.setAttribute('aria-pressed', x === b)); maj(); }));
  $('[data-ajouter]', rolEl).addEventListener('click', () => { const q = st.get(); ajouter(p.sku, q, mode); toast(`${esc(T.produit.ajoute)} <a href="${url('/panier/')}">${esc(T.panier.titre)} →</a>`); });
  maj();
}

// ---------- prijs op aanvraag (matières, rollen zonder prijs) ----------
$$('[data-demande]').forEach(el => {
  const sel = $('[data-format-demande]', el), lienWa = $('[data-wa-demande]', el);
  const st = stepper(el, maj);
  function maj() {
    const n = st.get();
    lienWa.href = wa(fill(el.dataset.modele, { n, s: n > 1 ? 's' : '', format: sel ? sel.value : '' }));
  }
  sel?.addEventListener('change', maj);
  maj();
});

// ---------- filters op /toiles/ ----------
const filtresEl = $('[data-filtres]');
const actifs = { gamme: new Set(), forme: new Set(), taille: new Set() };
let formatCherche = '';
function filtrer() {
  if (!filtresEl) return;
  const h = decodeURIComponent(location.hash.slice(1));
  if (h.startsWith('f-')) formatCherche = h.slice(2);
  else if (E.lignes[h] && !actifs.gamme.size) actifs.gamme.add(h);
  $$('button[data-f]', filtresEl).forEach(b => b.setAttribute('aria-pressed', actifs[b.dataset.f].has(b.dataset.v)));
  let n = 0;
  $$('[data-grille] .tuile').forEach(el => {
    const ok = ['gamme', 'forme', 'taille'].every(k => !actifs[k].size || actifs[k].has(el.dataset[k]))
      && (!formatCherche || el.dataset.format === formatCherche || el.dataset.format.startsWith(formatCherche) || el.dataset.format.split('x').reverse().join('x') === formatCherche);
    el.hidden = !ok; n += ok;
  });
  $('[data-nres]', filtresEl).textContent = n;
}
if (filtresEl) {
  filtresEl.addEventListener('click', e => {
    const b = e.target.closest('button[data-f]');
    if (b) { const s = actifs[b.dataset.f]; s.has(b.dataset.v) ? s.delete(b.dataset.v) : s.add(b.dataset.v); filtrer(); }
    if (e.target.closest('[data-reset]')) { Object.values(actifs).forEach(s => s.clear()); formatCherche = ''; history.replaceState(null, '', location.pathname); filtrer(); }
  });
  addEventListener('hashchange', filtrer);
  filtrer();
}

// ---------- scholenpakketten ----------
$$('[data-pack-ecole]').forEach(b => b.addEventListener('click', () => {
  JSON.parse(b.dataset.packEcole).forEach(([sku, q]) => ajouter(sku, q));
  toast(`${esc(T.produit.ajoute)} <a href="${url('/panier/')}">${esc(T.panier.titre)} →</a>`);
}));

// ---------- winkelwagen ----------
function texteCommande(c, numero, client) {
  const l = [numero ? fill(T.whatsapp.commande, { numero }) : T.whatsapp.panier];
  for (const x of c.lignes) {
    const q = x.p.type === 'rouleau' ? `${x.i.qte} ${x.i.mode === 'rouleau' ? 'rouleau(x)' : 'm'}` : `${x.i.qte} ×`;
    l.push(`- ${q} ${fmt(x.p)} (${x.p.sku}) à ${dh(x.u)} = ${dh(x.total)}${x.pal ? ` [${x.pal.label} −${x.pal.pourcentage} %]` : ''}`);
  }
  l.push(`${T.panier.sousTotal} : ${dh(c.sousTotal)}${c.remise ? ` (${T.panier.remises} −${dh(c.remise)})` : ''}`);
  if (client) {
    l.push(`${T.panier.livraison} : ${c.liv.frais == null ? c.liv.texte : dh(c.liv.frais) + ' · ' + c.liv.texte}`);
    l.push(`${T.panier.total} : ${dh(c.total)}${c.liv.frais == null ? ' + livraison' : ''}`, '');
    l.push(`Nom : ${client.nom}`, `Téléphone : ${client.telephone}`, `Ville : ${client.ville}`, client.mode === 'retrait' ? `Retrait : ${E.livraison.retrait.nom}` : `Adresse : ${client.adresse}`);
    if (client.etablissement) l.push(`Établissement : ${client.nomEtablissement} · ICE ${client.ice}`);
    if (client.remarque) l.push(`Remarque : ${client.remarque}`);
    l.push(`Paiement : ${client.paiement === 'virement' ? T.commande.paiementVirement : T.commande.paiementLivraison}`);
  }
  return l.join('\n');
}
function lignesHTML(c, editable) {
  return c.lignes.map((x, k) => `<div class="ligne-panier"><div><a href="${url(x.p.url)}"><b>${esc(fmt(x.p))}</b></a><span class="mono">${esc(x.p.sku)}${x.p.type === 'rouleau' ? ' · ' + (x.i.mode === 'rouleau' ? esc(T.rouleaux.rouleaux.toLowerCase()) : 'm') : ''}</span>
${x.pal ? `<span class="remise">−${x.pal.pourcentage}&nbsp;% ${esc(x.pal.label.split(' (')[0].toLowerCase())}</span>` : ''}</div>
<div class="lp-qte">${editable ? `<div class="stepper petit"><button type="button" data-k="${k}" data-d="-1" aria-label="Moins">−</button><input type="number" min="0" value="${x.i.qte}" data-kq="${k}" aria-label="Quantité"><button type="button" data-k="${k}" data-d="1" aria-label="Plus">+</button></div>` : `${x.i.qte} ×`}</div>
<div class="lp-prix">${x.pal ? `<s>${dh(x.p.type === 'toile' ? x.p.prix : x.brut / x.i.qte)}</s> ` : ''}${dh(x.u)}<b>${dh(x.total)}</b></div>
${editable ? `<button type="button" class="lien retirer" data-suppr="${k}">${esc(T.panier.supprimer)}</button>` : ''}</div>`).join('');
}
function totauxHTML(c) {
  return `<dl class="totaux"><div><dt>${esc(T.panier.sousTotal)}</dt><dd>${dh(c.brut)}</dd></div>${c.remise ? `<div class="remise"><dt>${esc(T.panier.remises)}</dt><dd>−${dh(c.remise)}</dd></div>` : ''}
<div><dt>${esc(T.panier.livraison)}</dt><dd>${c.liv.frais == null ? `<small>${esc(c.liv.texte)}</small>` : c.liv.frais === 0 ? 'Gratuite' : dh(c.liv.frais)}${c.liv.provisoire ? ' <small>(à confirmer)</small>' : ''}</dd></div>
<div class="total"><dt>${esc(T.panier.total)}</dt><dd>${dh(c.total)}</dd></div></dl>`;
}
const panierEl = $('[data-panier]');
function rendrePanier() {
  if (!panierEl) return;
  if (!panier.length) { panierEl.innerHTML = `<div class="vide"><p>${esc(T.panier.vide)}</p><a class="btn" href="${url('/toiles/')}">${esc(T.panier.continuer)}</a></div>`; return; }
  const c = calcul(panier);
  panierEl.innerHTML = `<div class="panier-grille"><div>${c.indices.map(x => `<p class="indice">${esc(x)}</p>`).join('')}${lignesHTML(c, true)}<p><a href="${url('/toiles/')}">← ${esc(T.panier.continuer)}</a></p></div>
<aside class="recap">${totauxHTML(c)}<a class="btn large" href="${url('/commande/')}">${esc(T.panier.commander)}</a><a class="btn wa-btn" target="_blank" rel="noopener" href="${wa(texteCommande(c))}">${esc(T.panier.whatsapp)}</a></aside></div>`;
}
panierEl?.addEventListener('click', e => {
  const b = e.target.closest('[data-k]'), s = e.target.closest('[data-suppr]');
  if (b) { const i = panier[+b.dataset.k]; i.qte = Math.max(0, i.qte + +b.dataset.d); }
  else if (s) panier.splice(+s.dataset.suppr, 1);
  else return;
  panier = panier.filter(i => i.qte > 0); sauver(); rendrePanier();
});
panierEl?.addEventListener('change', e => {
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
    const opts = () => ({ ville: f.ville.value, mode: f.mode.value || 'livraison' });
    const majRecap = () => {
      const c = calcul(panier, opts());
      recap.innerHTML = `<h2>${esc(T.panier.titre)}</h2>${lignesHTML(c, false)}${totauxHTML(c)}<button class="btn large" type="submit" data-confirmer>${esc(avecForm ? T.commande.confirmer : T.commande.confirmerWhatsapp)}</button><p class="erreur" data-erreur hidden></p>`;
      $('[data-adresse]', caisse).hidden = opts().mode === 'retrait';
    };
    caisse.addEventListener('change', e => {
      if (e.target.matches('[data-etab]')) $('[data-etab-champs]', caisse).hidden = !e.target.checked;
      if (['ville', 'mode'].includes(e.target.name)) majRecap();
    });
    majRecap();
    const tel = v => /^(\+212|00212|0)\s*[5-7](\s*\d){8}$/.test(v.replace(/[.\-]/g, ' ').trim());
    caisse.addEventListener('submit', async e => {
      e.preventDefault();
      $$('.champ-erreur', caisse).forEach(x => x.remove());
      const err = (el, msg) => { const p = document.createElement('small'); p.className = 'champ-erreur'; p.textContent = msg; el.closest('label').append(p); return el; };
      const o = opts(), bad = [];
      if (!f.nom.value.trim()) bad.push(err(f.nom, T.commande.requis));
      if (!tel(f.telephone.value)) bad.push(err(f.telephone, T.commande.telInvalide));
      if (!f.ville.value) bad.push(err(f.ville, T.commande.requis));
      if (o.mode !== 'retrait' && !f.adresse.value.trim()) bad.push(err(f.adresse, T.commande.requis));
      if (f.etablissement.checked) { if (!f.nomEtablissement.value.trim()) bad.push(err(f.nomEtablissement, T.commande.requis)); if (!f.ice.value.trim()) bad.push(err(f.ice, T.commande.requis)); }
      if (!f.cgv.checked) bad.push(err(f.cgv, T.commande.cgvRequis));
      if (bad.length) { bad[0].focus(); return; }
      const c = calcul(panier, o);
      const d = new Date(), numero = `${E.site.commandes.prefixeNumero}-${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      const client = { nom: f.nom.value.trim(), telephone: f.telephone.value.trim(), ville: f.ville.value, mode: o.mode, adresse: f.adresse.value.trim(), remarque: f.remarque.value.trim(), etablissement: f.etablissement.checked, nomEtablissement: f.nomEtablissement.value.trim(), ice: f.ice.value.trim(), paiement: f.paiement?.value || 'livraison' };
      const texte = texteCommande(c, numero, client);
      const btn = $('[data-confirmer]', caisse);
      let via = 'whatsapp';
      if (avecForm) {
        btn.disabled = true; btn.textContent = T.commande.envoi;
        try {
          const r = await fetch(E.site.commandes.formulaireUrl, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ _subject: `Commande ${numero} · ${dh(c.total)}`, numero, statut: E.site.commandes.statuts?.[0], total: c.total, ...client, commande: texte }) });
          if (!r.ok) throw new Error(r.status);
          via = 'formulaire';
        } catch {
          btn.disabled = false; btn.textContent = T.commande.confirmer;
          const er = $('[data-erreur]', caisse); er.hidden = false; er.innerHTML = `${esc(T.commande.erreur)} <a target="_blank" rel="noopener" href="${wa(texte)}">WhatsApp</a>`;
          return;
        }
      }
      suivi('Purchase', { value: c.total, currency: 'MAD' });
      store.sset('eda-commande', { numero, texte, via, total: c.total });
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
    const viaWa = c.via === 'whatsapp';
    merciEl.innerHTML = `<h1>${esc(T.merci.titre)}</h1><p class="lead">${fill(viaWa ? T.merci.texteWhatsapp : T.merci.texte, { numero: esc(c.numero) })}</p>
<p><a class="btn large wa-btn" target="_blank" rel="noopener" href="${wa(viaWa ? c.texte : fill(T.whatsapp.commande, { numero: c.numero }))}">${esc(viaWa ? T.commande.confirmerWhatsapp : T.merci.suivre)}</a></p>
<pre class="recap-texte">${esc(c.texte)}</pre><p><a href="${url('/')}">${esc(T.merci.retour)}</a></p>`;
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
