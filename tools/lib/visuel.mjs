// Getekende productbeelden (inline SVG) in de stijl van de huisstijl:
// doek recht van voren op wit, etiket linksboven, band in de lijnkleur op de zijkant.
// Worden vervangen door echte foto's zodra die er zijn (zie config/site.json → images).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const BLEU = '#2C336F';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Eén keer per pagina: verlopen, schaduw en de letters van het logo.
export function sprite(racine) {
  const blok = readFileSync(join(racine, 'assets/logo/logo-blok-blauw.svg'), 'utf8');
  const paths = [...blok.matchAll(/<path fill="#FFFFFF" d="([^"]+)"/g)].map(m => `<path d="${m[1]}"/>`).join('');
  return `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>
<linearGradient id="gv-face" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".75" stop-color="#FCFCFB"/><stop offset="1" stop-color="#F4F4F1"/></linearGradient>
<linearGradient id="gv-cote" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E9E9E5"/><stop offset="1" stop-color="#DCDCD6"/></linearGradient>
<linearGradient id="gv-haut" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#F6F6F3"/><stop offset="1" stop-color="#EDEDE9"/></linearGradient>
<linearGradient id="gv-kraft" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#CDA97E"/><stop offset="1" stop-color="#BF9A6C"/></linearGradient>
<linearGradient id="gv-rol" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F4F2EC"/><stop offset=".45" stop-color="#fff"/><stop offset="1" stop-color="#DAD7CF"/></linearGradient>
<filter id="gv-toile" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="1.1 .9" numOctaves="2" seed="7" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 .25  0 0 0 0 .24  0 0 0 0 .21  0 0 0 -.9 .42" result="g"/><feComposite in="g" in2="SourceAlpha" operator="in"/></filter>
<radialGradient id="gv-lumiere" cx=".22" cy=".18" r="1.05"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".7" stop-color="#8C877C" stop-opacity=".05"/><stop offset="1" stop-color="#6E6A60" stop-opacity=".12"/></radialGradient>
<filter id="gv-doux"><feGaussianBlur stdDeviation=".35"/></filter>
<filter id="gv-ombre" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="18"/></filter>
<filter id="gv-ombre2" x="-10%" y="-10%" width="120%" height="140%"><feGaussianBlur in="SourceAlpha" stdDeviation="2"/><feOffset dx="1" dy="2"/><feComponentTransfer><feFuncA type="linear" slope=".14"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<g id="gv-lettres">${paths}</g>
</defs></svg>`;
}

function points(n, x, y, r, c) {
  let s = '';
  for (let i = 0; i < 3; i++) {
    const cx = x + r + i * r * 2.9;
    s += i < n ? `<circle cx="${cx}" cy="${y}" r="${r}" fill="${c}"/>` : `<circle cx="${cx}" cy="${y}" r="${r * .82}" fill="none" stroke="${c}" stroke-width="${r * .35}"/>`;
  }
  return s;
}

// Etiket: blauw blok met logo, rechts lijnnaam, stippen, formaat, onderaan band in lijnkleur.
function etiquette(x, y, u, L, fmt) {
  const w = u * 2.05, bh = u * .17;
  const tx = x + u + u * .09;
  const spec = L.grammage ? `${L.toile} ${L.grammage} g/m²` : L.toile;
  return `<g filter="url(#gv-ombre2)">
<rect x="${x}" y="${y}" width="${w}" height="${u + bh}" fill="#fff"/>
<rect x="${x}" y="${y}" width="${u}" height="${u}" fill="${BLEU}"/>
<svg x="${x + u * .09}" y="${y + u * .5}" width="${u * .82}" height="${u * .38}" viewBox="30 322 342 150" preserveAspectRatio="xMinYMax meet"><use href="#gv-lettres" fill="#fff"/></svg>
<text x="${tx}" y="${y + u * .25}" font-family="Archivo,'Arial Narrow',sans-serif" font-stretch="75%" font-weight="800" font-size="${u * .2}" fill="#16161A">${esc(L.nom)}</text>
${L.niveau ? points(L.niveau, tx, y + u * .36, u * .03, L.couleur) : ''}
<text x="${tx}" y="${y + u * .6}" font-family="Archivo,'Arial Narrow',sans-serif" font-stretch="75%" font-weight="800" font-size="${u * .17}" fill="#16161A">${esc(fmt)}<tspan font-family="Inter,sans-serif" font-weight="600" font-stretch="100%" font-size="${u * .07}" dx="${u * .03}">cm</tspan></text>
<text x="${tx}" y="${y + u * .75}" font-family="'IBM Plex Mono',monospace" font-weight="500" font-size="${u * .066}" fill="#16161A">${esc(spec)}</text>
<text x="${tx}" y="${y + u * .87}" font-family="'IBM Plex Mono',monospace" font-size="${u * .052}" fill="#55534E">${esc(L.etiquette)}</text>
<rect x="${x}" y="${y + u}" width="${w}" height="${bh}" fill="${L.couleur}"/>
<text x="${x + u * .09}" y="${y + u + bh * .66}" font-family="'IBM Plex Mono',monospace" font-weight="500" font-size="${u * .062}" fill="#fff">${esc(L.nom.toUpperCase())}${L.grammage ? ` · ${L.grammage} g/m²` : ''}</text>
<text x="${x + w - u * .07}" y="${y + u + bh * .66}" text-anchor="end" font-family="'IBM Plex Mono',monospace" font-size="${u * .055}" fill="#fff">entrepotdesarts.ma</text>
</g>`;
}

// Eén doek op spieraam: voorkant, zijkant met band, bovenkant, schaduw, etiket.
function toile(x, y, W, H, D, L, fmt, u) {
  const dx = D * .62, dy = -D * .48;
  const F = `${x},${y} ${x + W},${y} ${x + W},${y + H} ${x},${y + H}`;
  const S = `${x + W},${y} ${x + W + dx},${y + dy} ${x + W + dx},${y + H + dy} ${x + W},${y + H}`;
  const T = `${x},${y} ${x + dx},${y + dy} ${x + W + dx},${y + dy} ${x + W},${y}`;
  const bandH = Math.min(H * .42, H - 10);
  return `<g>
<ellipse cx="${x + W * .55}" cy="${y + H + 10}" rx="${W * .55}" ry="${Math.max(14, W * .05)}" fill="#000" opacity=".10" filter="url(#gv-ombre)"/>
<polygon points="${S}" fill="url(#gv-cote)"/>
<polygon points="${T}" fill="url(#gv-haut)"/>
<polygon points="${F}" fill="url(#gv-face)"/>
<polygon points="${F}" fill="#fff" filter="url(#gv-toile)" opacity=".3"/>
<polygon points="${F}" fill="url(#gv-lumiere)"/>
<polygon points="${F}" fill="none" stroke="#D8D5CC" stroke-width="1.2" filter="url(#gv-doux)"/>
<g transform="matrix(${dx / D},${dy / D},0,1,${x + W},${y})">
<rect x="0" y="${H * .04}" width="${D}" height="${bandH}" fill="${L.couleur}"/>
<g transform="translate(${D * .68},${H * .07}) rotate(90)"><text font-family="Archivo,sans-serif" font-stretch="75%" font-weight="800" font-size="${D * .46}" fill="#fff">${esc(L.nom.toUpperCase())}<tspan font-family="'IBM Plex Mono',monospace" font-weight="500" font-stretch="100%" font-size="${D * .34}" dx="${D * .6}">${esc(fmt)} cm</tspan></text></g>
</g>
${etiquette(x + Math.min(W * .055, 34), y + Math.min(W * .055, 34), u, L, fmt)}
</g>`;
}

function dims(l, h, max) {
  const k = max / Math.max(l, h);
  return [Math.round(l * k), Math.round(h * k)];
}

function carton(x, y, W, H, L, fmt, n) {
  const d = 46, dx = d * .9, dy = -d * .7;
  const F = `${x},${y} ${x + W},${y} ${x + W},${y + H} ${x},${y + H}`;
  const S = `${x + W},${y} ${x + W + dx},${y + dy} ${x + W + dx},${y + H + dy} ${x + W},${y + H}`;
  const T = `${x},${y} ${x + dx},${y + dy} ${x + W + dx},${y + dy} ${x + W},${y}`;
  const u = Math.min(H * .5, 150), lx = x + W - u * 2.6 - W * .05, ly = y + H - u - u * .17 - H * .12;
  return `<g>
<ellipse cx="${x + W * .55}" cy="${y + H + 8}" rx="${W * .58}" ry="20" fill="#000" opacity=".12" filter="url(#gv-ombre)"/>
<polygon points="${S}" fill="#AE8A5E"/><polygon points="${T}" fill="#D6B68C"/><polygon points="${F}" fill="url(#gv-kraft)"/>
<rect x="${x + W * .44}" y="${y}" width="${W * .12}" height="${H * .22}" fill="#B89466" opacity=".55"/>
<polygon points="${x + W * .44},${y} ${x + W * .44 + dx},${y + dy} ${x + W * .56 + dx},${y + dy} ${x + W * .56},${y}" fill="#B89466" opacity=".55"/>
<g filter="url(#gv-ombre2)"><rect x="${lx}" y="${ly}" width="${u * 2.6}" height="${u * 1.17}" fill="#F3EFE6"/>
<rect x="${lx}" y="${ly}" width="${u}" height="${u * 1.17}" fill="${BLEU}"/>
<svg x="${lx + u * .09}" y="${ly + u * .65}" width="${u * .82}" height="${u * .38}" viewBox="30 322 342 150" preserveAspectRatio="xMinYMax meet"><use href="#gv-lettres" fill="#fff"/></svg>
<text x="${lx + u * 1.12}" y="${ly + u * .38}" font-family="Archivo,sans-serif" font-stretch="75%" font-weight="800" font-size="${u * .26}" fill="#16161A">${n} × ${esc(fmt)}</text>
<text x="${lx + u * 1.12}" y="${ly + u * .62}" font-family="'IBM Plex Mono',monospace" font-weight="500" font-size="${u * .085}" fill="#16161A">${esc(L.nom)} · ${esc(L.toile)}${L.grammage ? ' ' + L.grammage + ' g/m²' : ''}</text>
<rect x="${lx + u * 1.12}" y="${ly + u * .82}" width="${u * 1.3}" height="${u * .05}" fill="${L.couleur}"/>
<text x="${lx + u * 1.12}" y="${ly + u * 1.02}" font-family="'IBM Plex Mono',monospace" font-size="${u * .085}" fill="#55534E">entrepotdesarts.ma</text></g>
</g>`;
}

function tampon(cx, cy, r, texte) {
  return `<g transform="rotate(-8 ${cx} ${cy})"><circle cx="${cx}" cy="${cy}" r="${r}" fill="#fff" stroke="${BLEU}" stroke-width="${r * .09}"/><circle cx="${cx}" cy="${cy}" r="${r * .8}" fill="none" stroke="${BLEU}" stroke-width="${r * .025}"/>
<text x="${cx}" y="${cy + r * .2}" text-anchor="middle" font-family="Archivo,sans-serif" font-stretch="75%" font-weight="800" font-size="${r * .62}" fill="${BLEU}">${esc(texte)}</text></g>`;
}

// pack: '1' | '3' | 'carton' | '30'
export function visuelToile(L, f, pack, n) {
  const fmt = `${f.l} × ${f.h}`;
  let corps = '';
  if (pack === '1') {
    const [W, H] = dims(f.l, f.h, 640);
    corps = toile(500 - W / 2 - 14, 520 - H / 2, W, H, 26, L, fmt, 150);
  } else if (pack === '3') {
    const [W, H] = dims(f.l, f.h, 520);
    for (let i = 2; i >= 0; i--) corps += toile(170 + i * 125, 300 - H / 2 + 150 - i * 95 + 90, W, H, 22, L, fmt, 108);
  } else if (pack === 'carton') {
    corps = carton(250, 380, 560, 340, L, f.id.replace('x', '×'), n);
    const [W, H] = dims(f.l, f.h, 300);
    corps += toile(90, 860 - H, W, H, 16, L, fmt, 70);
    corps += tampon(810, 250, 95, `×${n}`);
  } else {
    corps = carton(330, 190, 460, 210, L, f.id.replace('x', '×'), Math.round(n / 3)) + carton(330, 420, 460, 210, L, f.id.replace('x', '×'), Math.round(n / 3)) + carton(330, 650, 460, 210, L, f.id.replace('x', '×'), Math.round(n / 3));
    const [W, H] = dims(f.l, f.h, 300);
    corps += toile(110, 900 - H, W, H, 16, L, fmt, 64);
    corps += tampon(860, 170, 95, `×${n}`);
  }
  return `<svg class="visuel" viewBox="0 0 1000 1000" role="img" aria-label="${esc(L.nom)} ${esc(fmt)} cm${pack === '1' ? '' : ', ×' + n}">${corps}</svg>`;
}

// Drie doeken van de drie lijnen (homepage, vergelijking).
export function visuelGammes(lignes) {
  const ls = lignes.filter(l => l.surChassis).slice(0, 3).reverse();
  let s = '';
  ls.forEach((L, i) => { const k = ls.length - 1 - i; s += toile(120 + k * 150, 120 + (ls.length - 1 - k) * 0 + 160 - k * 120 + 120, 420, 525, 22, L, '40 × 50', 110); });
  return `<svg class="visuel" viewBox="0 0 1000 1000" role="img" aria-label="${ls.map(l => esc(l.nom)).join(', ')}">${s}</svg>`;
}

// Rol doek.
export function visuelRouleau(L) {
  const x = 170, y = 400, W = 620, R = 95;
  return `<svg class="visuel" viewBox="0 0 1000 1000" role="img" aria-label="Rouleau ${esc(L.nom)}">
<ellipse cx="${x + W / 2}" cy="${y + R * 2 + 30}" rx="${W * .55}" ry="26" fill="#000" opacity=".12" filter="url(#gv-ombre)"/>
<path d="M${x} ${y} H${x + W} A${R * .45} ${R} 0 0 1 ${x + W} ${y + R * 2} H${x} Z" fill="url(#gv-rol)"/>
<ellipse cx="${x}" cy="${y + R}" rx="${R * .45}" ry="${R}" fill="#EEEBE3" stroke="#D9D5CB" stroke-width="2"/>
<ellipse cx="${x}" cy="${y + R}" rx="${R * .3}" ry="${R * .66}" fill="none" stroke="#DCD8CE" stroke-width="2"/>
<ellipse cx="${x}" cy="${y + R}" rx="${R * .14}" ry="${R * .3}" fill="#C9A57A"/>
<rect x="${x + W * .58}" y="${y}" width="44" height="${R * 2}" fill="${L.couleur}"/>
${etiquette(x + 90, y + 32, 70, L, '210 cm').replace('cm</tspan>', '</tspan>')}
</svg>`;
}
