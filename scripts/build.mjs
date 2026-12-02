import fs from 'node:fs';
import path from 'node:path';
import { unzipSync } from 'fflate';

const SITE = path.resolve('site');
const REPO = process.env.GITHUB_REPO || 'Ryanabcraft/esus-aps-manuais';
const BASE = process.env.RELEASE_BASE || ('https://github.com/' + REPO + '/releases/download/latest');

const SECTIONS = {
  PEC:          { color: '#1351b4', desc: 'Atendimento, agenda, cadastro e relatórios no sistema com prontuário.' },
  CDS:          { color: '#0c7d69', desc: 'Fichas de produção, atendimento, vacinação e visitas domiciliares.' },
  TERRITORIO:   { color: '#8b5cf6', desc: 'Cadastro territorial e visitas da equipe em campo.' },
  GESTAO:       { color: '#b45309', desc: 'Instalação, configuração e relatórios para gestores.' },
  AC:           { color: '#c2410c', desc: 'Registro de grupos, práticas e atividades coletivas.' },
  VACINACAO:    { color: '#be123c', desc: 'Registro de doses, cidadãos e campanhas de vacinação.' },
  DOMICILIAR:   { color: '#0369a1', desc: 'Admissão, acompanhamento e registro de visitas em casa.' },
  APOIO:        { color: '#475569', desc: 'Infraestrutura, certificados, backup e habilitação do sistema.' },
  LGPD:         { color: '#4d7c0f', desc: 'Proteção de dados e segurança da informação.' }
};

function slug(s) {
  return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/(^-|-$)/g, '').toLowerCase();
}

async function grab(name, tries) {
  tries = tries || 4;
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(BASE + '/' + name, { redirect: 'follow' });
      if (!res.ok) throw new Error('HTTP ' + res.status + ' em ' + name);
      return Buffer.from(await res.arrayBuffer());
    } catch (e) {
      lastErr = e;
      await new Promise(r => setTimeout(r, 3000 * (i + 1)));
    }
  }
  throw lastErr;
}

async function main() {
  fs.mkdirSync(SITE, { recursive: true });

  let index;
  let pdfCount = 0;

  try {
    const zipBuf = await grab('manuais-e-SUS-APS.zip');
    const entries = unzipSync(new Uint8Array(zipBuf));
    for (const [name, data] of Object.entries(entries)) {
      if (!name.toLowerCase().endsWith('.pdf')) continue;
      const dest = path.join(SITE, name);
      if (!dest.startsWith(SITE)) continue;
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, Buffer.from(data));
      pdfCount++;
    }
    index = JSON.parse((await grab('index.json')).toString('utf8'));
    try {
      fs.writeFileSync(path.join(SITE, 'cover.png'), await grab('cover.png', 2));
    } catch (e) {
      console.log('sem capa: ' + e.message);
    }
    console.log('PDFs extraídos: ' + pdfCount);
  } catch (e) {
    console.error('Falha ao baixar os PDFs: ' + e.message);
    index = { generatedAt: new Date().toISOString(), source: 'https://sisaps.saude.gov.br/sistemas/esusaps/docs/manual/', totals: { manuals: 0, docs: 0, pages: 0, sizeMB: 0 }, manuals: [] };
  }

  const manuals = (index.manuals || []).map(m => {
    const meta = SECTIONS[m.code] || { color: '#334155', desc: '' };
    return {
      id: slug(m.name),
      name: m.name,
      short: m.name,
      color: meta.color,
      desc: meta.desc,
      docs: (m.docs || []).map(d => ({
        num: d.num,
        title: d.title,
        path: d.file.split('/').map(encodeURIComponent).join('/'),
        pages: d.pages || 0,
        sizeMB: d.sizeMB || 0
      }))
    };
  });

  const all = manuals.flatMap(m => m.docs);
  const extra = index.root
    ? [{ num: '00', title: index.root.title, path: index.root.file.split('/').map(encodeURIComponent).join('/'), pages: index.root.pages || 0, sizeMB: index.root.sizeMB || 0 }]
    : [];
  const everything = all.concat(extra);
  const manifest = {
    generatedAt: index.generatedAt || new Date().toISOString(),
    zipUrl: process.env.ZIP_URL || ('https://github.com/' + REPO + '/releases/latest/download/manuais-e-SUS-APS.zip'),
    official: 'https://sisaps.saude.gov.br/sistemas/esusaps/docs/manual/',
    totals: {
      manuals: manuals.length,
      docs: everything.length,
      pages: everything.reduce((s, d) => s + d.pages, 0),
      sizeMB: +everything.reduce((s, d) => s + d.sizeMB, 0).toFixed(1)
    },
    extra,
    manuals
  };

  fs.writeFileSync(path.join(SITE, 'manifest.json'), JSON.stringify(manifest, null, 1));
  console.log('manifesto: ' + manifest.totals.manuals + ' manuais, ' + manifest.totals.docs + ' docs, ' + manifest.totals.pages + ' páginas');
}

main().catch(e => { console.error(e); process.exit(1); });
