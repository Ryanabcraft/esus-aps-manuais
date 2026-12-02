(function () {
  'use strict';

  var state = { manifest: null, busy: false };

  var els = {
    manuals: document.getElementById('manuals'),
    empty: document.getElementById('empty'),
    search: document.getElementById('search'),
    indexSub: document.getElementById('indexSub'),
    overlay: document.getElementById('overlay'),
    ovTitle: document.getElementById('ovTitle'),
    ovFile: document.getElementById('ovFile'),
    ovBar: document.getElementById('ovBar'),
    ovCount: document.getElementById('ovCount'),
    toast: document.getElementById('toast'),
    dlAll: document.getElementById('downloadAll'),
    dlAllLabel: document.getElementById('downloadAllLabel'),
    ctaNote: document.getElementById('ctaNote'),
    headDownload: document.getElementById('headDownload'),
    generatedAt: document.getElementById('generatedAt'),
    refresh: document.getElementById('refresh')
  };

  var fmtInt = new Intl.NumberFormat('pt-BR');
  function nf(n) { return fmtInt.format(n); }
  function mb(n) { return String(n).replace('.', ',') + ' MB'; }
  function dateLong(iso) {
    return new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));
  }
  function relative(iso) {
    var s = (Date.now() - new Date(iso).getTime()) / 1000;
    if (s < 90) return 'agora';
    if (s < 3600) return 'há ' + Math.round(s / 60) + ' min';
    if (s < 7200) return 'há 1 hora';
    if (s < 86400) return 'há ' + Math.round(s / 3600) + ' horas';
    if (s < 172800) return 'ontem';
    return 'há ' + Math.round(s / 86400) + ' dias';
  }

  /* ---------- tema ---------- */
  function setTheme(t) {
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem('esus-theme', t); } catch (e) {}
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'dark' ? '#0b0c0e' : '#f5f3ee');
  }
  var toggle = document.getElementById('themeToggle');
  if (toggle) {
    toggle.addEventListener('click', function () {
      setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
    });
  }
  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function (e) {
      var saved = null;
      try { saved = localStorage.getItem('esus-theme'); } catch (err) {}
      if (!saved) setTheme(e.matches ? 'dark' : 'light');
    });
  }

  /* ---------- util ---------- */
  var toastTimer;
  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { els.toast.hidden = true; }, 4200);
  }

  function svg(d) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('width', '14');
    s.setAttribute('height', '14');
    s.setAttribute('aria-hidden', 'true');
    var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d);
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', 'currentColor');
    p.setAttribute('stroke-width', '1.7');
    p.setAttribute('stroke-linecap', 'round');
    p.setAttribute('stroke-linejoin', 'round');
    s.appendChild(p);
    return s;
  }

  /* ---------- render ---------- */
  function docRow(doc) {
    var li = document.createElement('li');
    var a = document.createElement('a');
    a.href = doc.path;
    a.target = '_blank';
    a.rel = 'noopener';

    var num = document.createElement('span');
    num.className = 'doc__num';
    num.textContent = doc.num || '';

    var title = document.createElement('span');
    title.className = 'doc__title';
    title.textContent = doc.title;

    var pages = document.createElement('span');
    pages.className = 'doc__pages';
    pages.textContent = doc.pages ? nf(doc.pages) + ' p.' : '';

    var dl = document.createElement('a');
    dl.className = 'doc__dl';
    dl.href = doc.path;
    dl.setAttribute('download', '');
    dl.setAttribute('aria-label', 'Baixar ' + doc.title);
    dl.appendChild(svg('M12 4v10m0 0 4-4m-4 4-4-4M5 19h14'));

    a.appendChild(num);
    a.appendChild(title);
    a.appendChild(pages);
    li.appendChild(a);
    li.appendChild(dl);
    return li;
  }

  function manualRow(manual, index) {
    var li = document.createElement('li');
    li.className = 'manual';
    li.dataset.id = manual.id;

    var pages = manual.docs.reduce(function (s, d) { return s + d.pages; }, 0);
    var size = manual.docs.reduce(function (s, d) { return s + d.sizeMB; }, 0);

    var row = document.createElement('button');
    row.className = 'manual__row';
    row.type = 'button';
    row.setAttribute('aria-expanded', 'false');

    var num = document.createElement('span');
    num.className = 'manual__num';
    num.textContent = String(index + 1).padStart(2, '0');

    var wrap = document.createElement('span');
    wrap.className = 'manual__titleWrap';
    var name = document.createElement('span');
    name.className = 'manual__name';
    name.textContent = manual.name;
    var meta = document.createElement('span');
    meta.className = 'manual__meta';
    meta.textContent = manual.docs.length + (manual.docs.length === 1 ? ' documento' : ' documentos') +
      ' · ' + nf(pages) + ' páginas · ' + mb(size.toFixed(1));
    wrap.appendChild(name);
    wrap.appendChild(meta);

    var count = document.createElement('span');
    count.className = 'manual__count';
    count.textContent = manual.docs.length + ' PDFs';

    var chev = document.createElement('span');
    chev.className = 'manual__chevron';
    chev.appendChild(svg('M9 6l6 6-6 6'));

    row.appendChild(num);
    row.appendChild(wrap);
    row.appendChild(count);
    row.appendChild(chev);

    var panel = document.createElement('div');
    panel.className = 'manual__panel';
    var inner = document.createElement('div');
    inner.className = 'manual__panelInner';
    var list = document.createElement('ul');
    list.className = 'manual__docs';
    manual.docs.forEach(function (d) { list.appendChild(docRow(d)); });

    var zipRow = document.createElement('div');
    zipRow.className = 'manual__zipRow';
    var zipBtn = document.createElement('button');
    zipBtn.className = 'manual__zip';
    zipBtn.type = 'button';
    zipBtn.textContent = 'Baixar só este manual (.zip)';
    zipBtn.addEventListener('click', function () { downloadManual(manual, zipBtn); });
    zipRow.appendChild(zipBtn);

    inner.appendChild(list);
    inner.appendChild(zipRow);
    panel.appendChild(inner);

    row.addEventListener('click', function () {
      var open = li.classList.toggle('is-open');
      row.setAttribute('aria-expanded', String(open));
    });

    li.appendChild(row);
    li.appendChild(panel);
    return li;
  }

  function extraRow(doc) {
    var li = document.createElement('li');
    li.className = 'manual manual--extra';
    var a = document.createElement('a');
    a.className = 'manual__row';
    a.href = doc.path;
    a.target = '_blank';
    a.rel = 'noopener';

    var num = document.createElement('span');
    num.className = 'manual__num';
    num.textContent = doc.num;

    var wrap = document.createElement('span');
    wrap.className = 'manual__titleWrap';
    var name = document.createElement('span');
    name.className = 'manual__name';
    name.textContent = doc.title;
    var meta = document.createElement('span');
    meta.className = 'manual__meta';
    meta.textContent = 'Documento de abertura · ' + nf(doc.pages) + ' páginas · ' + mb(doc.sizeMB);
    wrap.appendChild(name);
    wrap.appendChild(meta);

    var count = document.createElement('span');
    count.className = 'manual__count';
    count.textContent = 'PDF';

    var chev = document.createElement('span');
    chev.className = 'manual__chevron';
    chev.appendChild(svg('M9 6l6 6-6 6'));

    a.appendChild(num); a.appendChild(wrap); a.appendChild(count); a.appendChild(chev);
    li.appendChild(a);
    return li;
  }

  function render(manifest) {
    els.manuals.innerHTML = '';
    manifest.manuals.forEach(function (m, i) { els.manuals.appendChild(manualRow(m, i)); });
    (manifest.extra || []).forEach(function (d) { els.manuals.appendChild(extraRow(d)); });

    var totalPages = manifest.totals.pages;
    els.indexSub.textContent = manifest.totals.manuals + ' manuais · ' + nf(manifest.totals.docs) + ' documentos · ' +
      nf(totalPages) + ' páginas, do índice ao anexo.';
  }

  /* ---------- busca ---------- */
  function filter(q) {
    var query = (q || '').trim().toLowerCase();
    var rows = els.manuals.querySelectorAll('.manual');
    var any = false;

    rows.forEach(function (li) {
      var manual = state.manifest.manuals.find(function (m) { return m.id === li.dataset.id; });
      var links = li.querySelectorAll('.manual__docs li');
      var row = li.querySelector('.manual__row');

      if (!manual) {
        var hitExtra = li.textContent.toLowerCase().indexOf(query) >= 0;
        li.hidden = query ? !hitExtra : false;
        any = any || !li.hidden;
        return;
      }

      if (!query) {
        li.hidden = false;
        links.forEach(function (l) { l.hidden = false; });
        li.classList.remove('is-open');
        row.setAttribute('aria-expanded', 'false');
        any = true;
        return;
      }

      var hits = 0;
      links.forEach(function (l, i) {
        var hit = manual.docs[i].title.toLowerCase().indexOf(query) >= 0;
        l.hidden = !hit;
        if (hit) hits++;
      });

      var manualHit = manual.name.toLowerCase().indexOf(query) >= 0;
      if (manualHit) {
        links.forEach(function (l) { l.hidden = false; });
      }

      if (hits || manualHit) {
        li.hidden = false;
        li.classList.add('is-open');
        row.setAttribute('aria-expanded', 'true');
        any = true;
      } else {
        li.hidden = true;
      }
    });

    els.empty.hidden = any;
  }

  /* ---------- download ---------- */
  function showOverlay(title) {
    els.ovTitle.textContent = title;
    els.ovFile.textContent = '';
    els.ovCount.textContent = '';
    els.ovBar.style.width = '0%';
    els.overlay.hidden = false;
  }
  function progress(file, done, total) {
    els.ovFile.textContent = file || '';
    var pct = total ? Math.round((done / total) * 100) : 0;
    els.ovBar.style.width = pct + '%';
    els.ovCount.textContent = done + ' de ' + total + ' documentos · ' + pct + '%';
  }
  function hideOverlay() { els.overlay.hidden = true; }

  function trigger(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 4000);
  }

  function downloadManual(manual, btn) {
    if (state.busy) return;
    state.busy = true;
    btn.disabled = true;
    showOverlay('montando ' + manual.name.toLowerCase() + '…');

    var files = {};
    var done = 0;

    manual.docs.reduce(function (chain, doc) {
      return chain.then(function () {
        progress(doc.title, done, manual.docs.length);
        return fetch(doc.path).then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.arrayBuffer();
        }).then(function (buf) {
          files[manual.name + '/' + (doc.num ? doc.num + ' - ' : '') + doc.title + '.pdf'] = new Uint8Array(buf);
          done++;
          progress(doc.title, done, manual.docs.length);
        });
      });
    }, Promise.resolve()).then(function () {
      els.ovTitle.textContent = 'compactando…';
      els.ovBar.style.width = '100%';
      return new Promise(function (resolve) {
        setTimeout(function () {
          fflate.zip(files, { level: 0 }, function (err, data) {
            if (err) { hideOverlay(); toast('Não consegui compactar os arquivos.'); resolve(); return; }
            trigger(new Blob([data], { type: 'application/zip' }), manual.name + '.zip');
            hideOverlay();
            toast('Download iniciado: ' + manual.name + '.zip');
            resolve();
          });
        }, 60);
      });
    }).catch(function (e) {
      hideOverlay();
      toast('Falha ao baixar: ' + e.message);
    }).finally(function () {
      state.busy = false;
      btn.disabled = false;
    });
  }

  /* ---------- verificação ---------- */
  function checkUpdate() {
    var label = els.refresh.textContent;
    els.refresh.disabled = true;
    els.refresh.textContent = 'verificando…';
    fetch('api/atualizar', { headers: { Accept: 'application/json' } })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (!data || !data.run) { toast('Nenhuma atualização registrada ainda.'); return; }
        var run = data.run;
        if (run.status === 'queued' || run.status === 'in_progress') {
          toast('Já existe uma atualização em andamento. Volte em alguns minutos.');
        } else if (run.conclusion === 'success') {
          toast('Tudo em dia — última geração ' + relative(run.updatedAt) + '.');
        } else {
          toast('A última tentativa falhou. Veja os detalhes no GitHub.');
        }
      })
      .catch(function () { toast('Não consegui verificar agora.'); })
      .finally(function () {
        els.refresh.disabled = false;
        els.refresh.textContent = label;
      });
  }

  function forceUpdate() {
    var btn = document.getElementById('forceUpdate');
    var label = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'iniciando…';
    fetch('api/atualizar', { method: 'POST', headers: { Accept: 'application/json' } })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        var d = res.d || {};
        if (d.alreadyRunning) toast('Já tem uma atualização rodando. Em alguns minutos o site muda.');
        else if (d.started) toast('Atualização iniciada. Em ~6 minutos o site já mostra a versão nova.');
        else if (d.error === 'sem_token') toast('A atualização automática ainda não está configurada.');
        else toast('Não consegui iniciar agora. Tente de novo mais tarde.');
      })
      .catch(function () { toast('Não consegui iniciar agora.'); })
      .finally(function () { btn.disabled = false; btn.textContent = label; });
  }

  /* ---------- boot ---------- */
  function boot() {
    fetch('manifest.json', { cache: 'no-cache' })
      .then(function (r) { return r.json(); })
      .then(function (m) {
        state.manifest = m;
        var t = m.totals;

        var colophon = document.getElementById('ctaNote');
        colophon.innerHTML = '';
        [t.manuals + ' manuais', nf(t.docs) + ' documentos', nf(t.pages) + ' páginas',
         mb(t.sizeMB), 'atualizado ' + relative(m.generatedAt)].forEach(function (txt) {
          var s = document.createElement('span');
          s.textContent = txt;
          colophon.appendChild(s);
        });

        if (els.dlAllLabel) els.dlAllLabel.textContent = 'Baixar tudo (.zip)';

        var zipUrl = m.zipUrl || 'https://github.com/Ryanabcraft/esus-aps-manuais/releases/latest/download/manuais-e-SUS-APS.zip';
        els.dlAll.setAttribute('href', zipUrl);
        els.dlAll.setAttribute('download', 'manuais-e-SUS-APS.zip');
        if (els.headDownload) {
          els.headDownload.setAttribute('href', zipUrl);
          els.headDownload.setAttribute('download', 'manuais-e-SUS-APS.zip');
        }

        els.generatedAt.textContent = 'atualizado ' + relative(m.generatedAt);
        els.generatedAt.title = 'Gerado em ' + dateLong(m.generatedAt);

        render(m);
        filter('');

        var timer = null;
        els.search.addEventListener('input', function (e) {
          clearTimeout(timer);
          var v = e.target.value;
          timer = setTimeout(function () { filter(v); }, 110);
        });

        document.addEventListener('keydown', function (e) {
          if (e.key === '/' && document.activeElement !== els.search) {
            e.preventDefault();
            els.search.focus();
          }
          if (e.key === 'Escape') { els.search.blur(); els.search.value = ''; filter(''); }
        });

        els.refresh.addEventListener('click', checkUpdate);
        var force = document.getElementById('forceUpdate');
        if (force) force.addEventListener('click', forceUpdate);
      })
      .catch(function () {
        els.indexSub.textContent = 'Não consegui carregar a lista de manuais.';
        toast('Erro ao carregar os dados.');
      });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
