import fs from 'node:fs';
import path from 'node:path';
import * as mupdf from 'mupdf';
import { zipSync } from 'fflate';

const OUT = path.resolve(process.argv[2] || 'build/out');
const DIST = path.resolve(process.argv[3] || 'build');

const index = JSON.parse(fs.readFileSync(path.join(OUT, 'index.json'), 'utf8'));

function pagesOf(file) {
  try { return mupdf.Document.openDocument(fs.readFileSync(file), 'application/pdf').countPages(); }
  catch { return 0; }
}

let totalPages = 0, totalBytes = 0, totalDocs = 0;
const files = {};
const manuals = [];

function add(relPath) {
  const full = path.join(OUT, relPath);
  const buf = fs.readFileSync(full);
  files[relPath.split(path.sep).join('/')] = new Uint8Array(buf);
  totalBytes += buf.length;
  return { pages: pagesOf(full), sizeMB: +(buf.length / 1048576).toFixed(2) };
}

const root = index.root ? Object.assign({}, index.root, add(index.root.file)) : null;
if (root) { totalPages += root.pages; totalDocs++; }

for (const m of index.manuals) {
  const docs = [];
  for (const d of m.docs) {
    const meta = add(d.file);
    docs.push({ num: d.num, title: d.title, file: d.file.split(path.sep).join('/'), pages: meta.pages, sizeMB: meta.sizeMB, url: d.url });
    totalPages += meta.pages;
    totalDocs++;
  }
  manuals.push({ code: m.code, name: m.name, docs });
}

const manifest = {
  generatedAt: new Date().toISOString(),
  source: index.source,
  totals: {
    manuals: manuals.length,
    docs: totalDocs,
    pages: totalPages,
    sizeMB: +(totalBytes / 1048576).toFixed(1)
  },
  root,
  manuals
};

fs.mkdirSync(DIST, { recursive: true });
fs.writeFileSync(path.join(DIST, 'index.json'), JSON.stringify(manifest, null, 1));

const zip = zipSync(files, { level: 0 });
const zipPath = path.join(DIST, 'manuais-e-SUS-APS.zip');
fs.writeFileSync(zipPath, zip);
console.log('pacote: ' + totalDocs + ' PDFs, ' + totalPages + ' páginas, ' + (zip.length / 1048576).toFixed(1) + ' MB');
