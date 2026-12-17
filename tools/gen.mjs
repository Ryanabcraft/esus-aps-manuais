import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PRINT_CSS = fs.readFileSync(path.join(__dirname, 'print.css'), 'utf8');
const BASE = 'https://sisaps.saude.gov.br/sistemas/esusaps';
const START = BASE + '/docs/manual/';
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '..', 'build', 'out'));

const argv = process.argv.slice(2);
const LIMIT = Number((argv.find(a => a.startsWith('--limit=')) || '').split('=')[1] || 0);
const ONLY = (argv.find(a => a.startsWith('--only=')) || '').split('=')[1] || '';

const SECTION_LABELS = {
  PEC: 'Prontuário Eletrônico e-SUS APS',
  CDS: 'Coleta de Dados Simplificada',
  TERRITORIO: 'e-SUS Território',
  GESTAO: 'Gestão e-SUS APS',
  AC: 'e-SUS Atividade Coletiva',
  VACINACAO: 'e-SUS Vacinação',
  DOMICILIAR: 'e-SUS Atenção Domiciliar',
  APOIO: 'Apoio à Implantação',
  LGPD: 'Privacidade, Segurança da Informação e LGPD'
};

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function loadPuppeteer() {
  try {
    const m = await import('puppeteer');
    return { p: m.default, bundled: true };
  } catch (e) {
    const m = await import('puppeteer-core');
    return { p: m.default, bundled: false };
  }
}

function chromePath(puppeteer, bundled) {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  if (process.platform === 'win32') {
    const candidates = [
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
    ];
    for (const c of candidates) if (fs.existsSync(c)) return c;
  }
  if (bundled) return puppeteer.executablePath();
  throw new Error('Chrome não encontrado. Defina CHROME_PATH ou instale o pacote "puppeteer".');
}

function safeName(s) {
  return String(s).replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 120);
}

function titleFromDoc(t) {
  return String(t || '').replace(/\s*\|\s*Ministério da Saúde\s*$/i, '').trim();
}

function sectionCode(url) {
  const m = url.match(/\/docs\/manual\/([^/?#]+)/);
  return m ? m[1] : '';
}

async function goto(page, url, tries) {
  tries = tries || 5;
  for (let i = 0; i < tries; i++) {
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForSelector('.theme-doc-markdown', { timeout: 20000 });
      await sleep(350);
      return true;
    } catch (e) {
      console.error('goto tentativa ' + (i + 1) + '/' + tries + ' falhou: ' + e.message);
      if (i === tries - 1) throw e;
      await sleep(5000 * (i + 1));
    }
  }
}

async function pageInfo(page) {
  return page.evaluate(() => {
    const md = document.querySelector('.theme-doc-markdown');
    const text = md ? (md.innerText || '').trim() : '';
    const err = /deu erro|Cannot read propert|página não encontrada|page not found/i.test(text.slice(0, 600));
    const next = document.querySelector('a.pagination-nav__link--next');
    return {
      title: document.title,
      textLen: text.length,
      hasContent: !!md && text.length > 60,
      isError: err,
      next: next ? next.href : null
    };
  });
}

function headerTemplate(left) {
  const esc = String(left).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return '<div style="font-size:7pt;color:#8a8a8a;width:100%;padding:0 13mm;font-family:sans-serif;display:flex;justify-content:space-between;"><span>' + esc + '</span><span>e-SUS APS</span></div>';
}

const FOOTER = '<div style="font-size:7.5pt;color:#666;width:100%;padding:0 13mm;font-family:sans-serif;text-align:center;"><span class="pageNumber"></span> / <span class="totalPages"></span></div>';

async function waitImages(page) {
  // força o carregamento (lazy) e espera todas as imagens do conteúdo
  await page.evaluate(() => {
    const imgs = Array.from(document.querySelectorAll('.theme-doc-markdown img'));
    imgs.forEach(img => {
      img.loading = 'eager';
      img.decoding = 'sync';
      if (img.dataset.src && !img.getAttribute('src')) img.src = img.dataset.src;
      const s = img.getAttribute('src') || '';
      if (s.startsWith('/')) img.src = 'https://sisaps.saude.gov.br' + s;
      if (img.getAttribute('srcset') && img.src && img.src.startsWith('https')) img.removeAttribute('srcset');
    });
    // rola a página inteira para disparar o lazy loading
    const h = document.body.scrollHeight;
    for (let y = 0; y < h; y += 700) window.scrollTo(0, y);
    window.scrollTo(0, 0);
  }).catch(() => {});

  for (let i = 0; i < 40; i++) {
    const pending = await page.evaluate(() => Array.from(document.querySelectorAll('.theme-doc-markdown img'))
      .filter(i => !i.complete || i.naturalWidth === 0).length).catch(() => 0);
    if (!pending) break;
    await sleep(250);
  }
  await sleep(200);
}

async function prepare(page, srcUrl) {
  await page.addStyleTag({ content: PRINT_CSS });
  await waitImages(page);
  await page.evaluate((u) => {
    // colapsa sequências de <br> que criam buracos na página
    const brs = Array.from(document.querySelectorAll('.theme-doc-markdown br'));
    let run = 0;
    brs.forEach(br => {
      const prev = br.previousSibling;
      const isBreak = prev && prev.nodeName === 'BR';
      if (isBreak) { run++; if (run >= 1) br.remove(); } else { run = 0; }
    });
    const art = document.querySelector('.theme-doc-markdown');
    if (art && !document.getElementById('pdf-source-note')) {
      const f = document.createElement('div');
      f.id = 'pdf-source-note';
      f.style.cssText = 'margin-top:14px;padding-top:6px;border-top:1px solid #d6d6d6;font-size:8pt;color:#666;font-family:sans-serif';
      f.textContent = 'Fonte: ' + u;
      art.appendChild(f);
    }
  }, srcUrl).catch(() => {});
  await page.evaluate(() => document.fonts ? document.fonts.ready : true).catch(() => {});
  await sleep(250);
}

async function renderPdf(page, file, header) {
  await page.pdf({
    path: file,
    format: 'A4',
    printBackground: true,
    displayHeaderFooter: true,
    headerTemplate: headerTemplate(header),
    footerTemplate: FOOTER,
    margin: { top: '14mm', bottom: '15mm', left: '13mm', right: '13mm' }
  });
}

async function countPages(browser, file) {
  const p = await browser.newPage();
  try {
    await p.goto('file:///' + file.replace(/\\/g, '/'), { waitUntil: 'load', timeout: 30000 });
    const n = await p.evaluate(() => {
      const el = document.querySelector('embed, iframe');
      return 0;
    }).catch(() => 0);
    return n;
  } finally { await p.close(); }
}

async function main() {
  const { p: puppeteer, bundled } = await loadPuppeteer();
  const exe = chromePath(puppeteer, bundled);
  fs.mkdirSync(OUT, { recursive: true });

  const browser = await puppeteer.launch({
    executablePath: exe,
    headless: true,
    ignoreHTTPSErrors: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--disable-gpu',
           '--lang=pt-BR', '--user-agent=Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36']
  });
  const page = await browser.newPage();
  await page.setExtraHTTPHeaders({ 'Accept-Language': 'pt-BR,pt;q=0.9' });
  await page.setViewport({ width: 1280, height: 1000 });

  console.log('crawling ' + START);
  await goto(page, START);

  // mapa de seções a partir da sidebar
  const labels = await page.evaluate(() => {
    const out = {};
    document.querySelectorAll('a.menu__link--sublist').forEach(a => {
      const m = (a.getAttribute('href') || '').match(/\/docs\/manual\/([^/?#]+)/);
      if (m && !out[m[1]]) out[m[1]] = (a.textContent || '').trim();
    });
    return out;
  }).catch(() => ({}));

  // títulos dos documentos como aparecem no menu lateral do site
  const titleMap = await page.evaluate(() => {
    const out = {};
    document.querySelectorAll('a.menu__link').forEach(a => {
      const href = (a.getAttribute('href') || '').split('#')[0].replace(/\/$/, '');
      const t = (a.textContent || '').trim();
      if (href.includes('/docs/manual/') && t) out[href] = t;
    });
    return out;
  }).catch(() => ({}));

  const queue = [];
  let url = START;
  const seen = new Set();
  while (url && !seen.has(url)) {
    seen.add(url);
    if (!queue.length || queue[queue.length - 1].url !== url) {
      await goto(page, url);
    }
    const info = await pageInfo(page);
    const key = url.split('#')[0].replace(/\/$/, '');
    const docTitle = titleFromDoc(info.title);
    const generic = !docTitle || /^e-SUS APS$/i.test(docTitle) || /^Documenta(ç|c)(ã|a)o/i.test(docTitle);
    const title = (!generic ? docTitle : (titleMap[key] || docTitle || url));
    queue.push({ url, title, next: info.next });
    if (queue.length > 400) break;
    url = info.next;
  }
  console.log('encontrados ' + queue.length + ' documentos');

  const manuals = [];
  const byCode = new Map();
  const rootDoc = queue[0] && queue[0].url === START ? queue.shift() : null;

  let n = 0;
  for (const item of queue) {
    const code = sectionCode(item.url) || 'GERAL';
    if (!byCode.has(code)) {
      const label = labels[code] || SECTION_LABELS[code] || code;
      const m = { code, name: label, docs: [] };
      byCode.set(code, m);
      manuals.push(m);
    }
    byCode.get(code).docs.push(item);
  }

  // renomeia seções com nome feio (ex.: AC) usando o título do doc índice
  for (const m of manuals) {
    if (/^[A-Z_]{2,}$/.test(m.name) && m.docs.length && m.docs[0].title) {
      m.name = SECTION_LABELS[m.code] || m.docs[0].title;
    }
  }

  const usedNames = new Set();
  const usedTitles = new Set();
  const results = [];

  async function emit(item, manualName, idx) {
    const sec = manualName;
    let title = item.title;
    const titleKey = sec + '|' + String(title).toLowerCase();
    if (usedTitles.has(titleKey)) {
      const slug = decodeURIComponent(item.url.split('#')[0].split('?')[0].replace(/\/$/, '').split('/').pop() || '');
      if (slug) title = slug;
    }
    usedTitles.add(sec + '|' + String(title).toLowerCase());

    const base = String(idx).padStart(2, '0') + ' - ' + safeName(title);
    let file = base + '.pdf';
    let k = 1;
    while (usedNames.has(sec + '/' + file)) { file = base + ' (' + (++k) + ').pdf'; }
    usedNames.add(sec + '/' + file);

    const dir = sec ? path.join(OUT, sec) : OUT;
    fs.mkdirSync(dir, { recursive: true });
    const dest = path.join(dir, file);

    let ok = false;
    let lastErr = '';
    for (let attempt = 1; attempt <= 3 && !ok; attempt++) {
      try {
        const u = item.url + (item.url.includes('?') ? '&' : '?') + 'r=' + Date.now();
        await goto(page, u);
        const info = await pageInfo(page);
        if (info.isError || !info.hasContent) throw new Error('página inválida (erro=' + info.isError + ', texto=' + info.textLen + ')');
        await prepare(page, item.url);
        await renderPdf(page, dest, sec || 'Manual e-SUS APS');
        const size = fs.statSync(dest).size;
        if (size < 3000) throw new Error('PDF vazio (' + size + ' bytes)');
        ok = true;
      } catch (e) {
        lastErr = e.message || String(e);
        await sleep(1200 * attempt);
      }
    }
    if (!ok) {
      console.error('FAIL ' + item.url + ' -> ' + lastErr);
      return null;
    }
    const sizeMB = +(fs.statSync(dest).size / 1048576).toFixed(2);
    console.log('ok ' + (sec ? sec + '/' : '') + file + ' ' + sizeMB + 'MB');
    return { title: item.title, file: (sec ? sec + '/' : '') + file, sizeMB, url: item.url };
  }

  if (rootDoc) {
    const r = await emit(Object.assign({}, rootDoc, { title: 'Manual e-SUS APS (Ficha Catalográfica)' }), '', 0);
    if (r) results.push({ type: 'root', doc: r });
  }

  for (const m of manuals) {
    if (ONLY && m.code.toUpperCase() !== ONLY.toUpperCase()) continue;
    let idx = 0;
    for (const d of m.docs) {
      const r = await emit(d, m.name, idx);
      if (r) { m.docs = m.docs; }
      if (r) results.push({ type: 'doc', manual: m.name, code: m.code, doc: Object.assign({ num: String(idx).padStart(2, '0') }, r) });
      idx++;
      n++;
      if (LIMIT && n >= LIMIT) break;
    }
    if (LIMIT && n >= LIMIT) break;
  }

  const usedManuals = manuals.filter(m => results.some(r => r.manual === m.name));
  const index = {
    generatedAt: new Date().toISOString(),
    source: START,
    root: results.find(r => r.type === 'root')?.doc || null,
    manuals: usedManuals.map(m => ({
      code: m.code,
      name: m.name,
      docs: results.filter(r => r.manual === m.name).map(r => r.doc).sort((a, b) => a.num.localeCompare(b.num))
    }))
  };
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index, null, 1));

  await browser.close();
  const total = results.length;
  console.log('DONE ' + total + ' documentos');
}

main().catch(e => { console.error('FATAL', e); process.exit(1); });
