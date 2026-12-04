#!/usr/bin/env node
// Maakt de PNG-beelden voor de catalogusfeed (Meta/WhatsApp accepteert geen SVG).
// Nodig: Google Chrome. Gebruik: node tools/images-catalogue.mjs
// Opnieuw draaien als er een maat of lijn bijkomt. Echte foto's mogen deze bestanden later vervangen.
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { chargerDonnees } from './lib/donnees.mjs';
import { sprite, visuelToile } from './lib/visuel.mjs';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const D = chargerDonnees(RACINE);
const LG = Object.fromEntries(D.lignes.map(l => [l.id, l]));
const out = join(RACINE, 'assets/img/catalogue');
mkdirSync(out, { recursive: true });
const tmp = join(tmpdir(), 'eda-cat'); mkdirSync(tmp, { recursive: true });
const chrome = process.env.CHROME || 'google-chrome';
for (const p of D.toiles.filter(p => !LG[p.ligne].provisoire)) {
  const html = `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@75,800&family=IBM+Plex+Mono:wght@500&family=Inter:wght@400;600;700&display=swap"><style>html,body{margin:0;background:#fff}svg.visuel{width:1080px;height:1080px;display:block}</style>${sprite(RACINE)}${visuelToile(LG[p.ligne], { l: p.l, h: p.h, id: p.format }, '1', 1)}`;
  const f = join(tmp, `${p.ligne}-${p.format}.html`);
  writeFileSync(f, html);
  execFileSync(chrome, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--window-size=1080,1080', '--virtual-time-budget=4000', `--screenshot=${join(out, `${p.ligne}-${p.format}.png`)}`, 'file://' + f], { stdio: 'ignore' });
  console.log('✓', p.ligne, p.format);
}
rmSync(tmp, { recursive: true, force: true });
