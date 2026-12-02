(function () {
  'use strict';

  var state = { manifest: null, busy: false };

  var grid = document.getElementById('grid');
  var emptyMsg = document.getElementById('empty');
  var searchInput = document.getElementById('search');
  var overlay = document.getElementById('overlay');
  var ovFile = document.getElementById('ovFile');
  var ovBar = document.getElementById('ovBar');
  var ovCount = document.getElementById('ovCount');
  var ovTitle = document.getElementById('ovTitle');
  var toast = document.getElementById('toast');

  function fmtInt(n) { return new Intl.NumberFormat('pt-BR').format(n); }
  function fmtMB(n) { return n.toFixed(1).replace('.', ',') + ' MB'; }
  function fmtDate(iso) {
    var d = new Date(iso);
    return new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
  }
  function slug(s) {
    return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/(^-|-$)/g, '').toLowerCase();
  }

  var toastTimer = null;
  function showToast(msg) {
    toast.textContent = msg;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.hidden = true; }, 4200);
  }

  function showOverlay(title) {
    ovTitle.textContent = title;
    ovFile.textContent = 'Preparando…';
    ovCount.textContent = '';
    ovBar.style.width = '0%';
    overlay.hidden = false;
  }
  function updateOverlay(file, done, total) {
    ovFile.textContent = file || '';
    var pct = total ? Math.round((done / total) * 100) : 0;
    ovBar.style.width = pct + '%';
    ovCount.textContent = done + ' de ' + total + ' documentos (' + pct + '%)';
  }
  function hideOverlay() { overlay.hidden = true; }

  function icon(path) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '14');
    svg.setAttribute('height', '14');
    svg.setAttribute('aria-hidden', 'true');
    var p = document.createElementNS(ns, 'path');
    p.setAttribute('fill', 'currentColor');
    p.setAttribute('d', path);
    svg.appendChild(p);
    return svg;
  }

  function buildCard(manual) {
    var card = document.createElement('article');
    card.className = 'card';
    card.style.setProperty('--c', manual.color);
    card.dataset.manual = manual.id;

    var head = document.createElement('div');
    head.className = 'card-head';
    var dot = document.createElement('span');
    dot.className = 'dot';
    var h3 = document.createElement('h3');
    h3.textContent = manual.name;
    head.appendChild(dot);
    head.appendChild(h3);

    var desc = document.createElement('p');
    desc.textContent = manual.desc || '';

    var pages = manual.docs.reduce(function (s, d) { return s + d.pages; }, 0);
    var size = manual.docs.reduce(function (s, d) { return s + d.sizeMB; }, 0);
    var meta = document.createElement('p');
    meta.className = 'meta';
    meta.textContent = manual.docs.length + (manual.docs.length === 1 ? ' documento · ' : ' documentos · ') +
      fmtInt(pages) + ' páginas · ' + fmtMB(size);

    var actions = document.createElement('div');
    actions.className = 'card-actions';

    var btnZip = document.createElement('button');
    btnZip.type = 'button';
    btnZip.className = 'mini';
    btnZip.textContent = 'Baixar este manual (.zip)';
    btnZip.addEventListener('click', function () { downloadManual(manual, btnZip); });

    var btnList = document.createElement('button');
    btnList.type = 'button';
    btnList.className = 'link-btn';
    btnList.setAttribute('aria-expanded', 'false');
    btnList.appendChild(document.createTextNode('Ver documentos'));
    btnList.appendChild(icon('M7.4 8.6 12 13.2l4.6-4.6L18 10l-6 6-6-6z'));

    var list = document.createElement('ul');
    list.className = 'docs';
    list.hidden = true;
    manual.docs.forEach(function (doc) {
      var li = document.createElement('li');
      var a = document.createElement('a');
      a.href = doc.path;
      a.setAttribute('download', '');
      var num = document.createElement('span');
      num.className = 'num';
      num.textContent = doc.num || '';
      var t = document.createElement('span');
      t.textContent = doc.title;
      var pg = document.createElement('span');
      pg.className = 'pg';
      pg.textContent = doc.pages ? fmtInt(doc.pages) + ' p.' : '';
      a.appendChild(num);
      a.appendChild(t);
      a.appendChild(pg);
      li.appendChild(a);
      list.appendChild(li);
    });

    btnList.addEventListener('click', function () {
      var open = list.hidden;
      list.hidden = !open;
      btnList.setAttribute('aria-expanded', String(open));
    });

    card.appendChild(head);
    if (manual.desc) card.appendChild(desc);
    card.appendChild(meta);
    actions.appendChild(btnZip);
    actions.appendChild(btnList);
    card.appendChild(actions);
    card.appendChild(list);
    return card;
  }

  function render(manifest) {
    grid.innerHTML = '';
    manifest.manuals.forEach(function (m) { grid.appendChild(buildCard(m)); });
  }

  function applyFilter(q) {
    var query = (q || '').trim().toLowerCase();
    var cards = grid.querySelectorAll('.card');
    var any = false;
    cards.forEach(function (card) {
      var manual = state.manifest.manuals.find(function (m) { return m.id === card.dataset.manual; });
      if (!query) {
        card.hidden = false;
        var list = card.querySelector('.docs');
        if (list) list.hidden = true;
        var btn = card.querySelector('.link-btn');
        if (btn) btn.setAttribute('aria-expanded', 'false');
        any = true;
        return;
      }
      var matches = manual.docs.filter(function (d) { return d.title.toLowerCase().indexOf(query) >= 0; });
      var manualMatches = manual.name.toLowerCase().indexOf(query) >= 0;
      if (matches.length) {
        card.hidden = false;
        any = true;
        var ul = card.querySelector('.docs');
        ul.hidden = false;
        Array.prototype.forEach.call(ul.children, function (li, i) {
          li.hidden = !manualMatches && matches.indexOf(manual.docs[i]) === -1;
        });
        var b = card.querySelector('.link-btn');
        if (b) b.setAttribute('aria-expanded', 'true');
      } else {
        card.hidden = true;
      }
    });
    emptyMsg.hidden = any;
  }

  function loadEntries(manualOrAll, onProgress) {
    var docs = [];
    if (manualOrAll === 'all') {
      state.manifest.manuals.forEach(function (m) {
        m.docs.forEach(function (d) { docs.push({ doc: d, manual: m }); });
      });
    } else {
      manualOrAll.docs.forEach(function (d) { docs.push({ doc: d, manual: manualOrAll }); });
    }

    var out = {};
    var done = 0;
    var basePath = manualOrAll === 'all' ? 'e-SUS APS - Manuais/' : '';

    return docs.reduce(function (chain, item) {
      return chain.then(function () {
        onProgress(item.doc.title, done, docs.length);
        var url = item.doc.path.replace(/^public\//, '');
        return fetch(url).then(function (res) {
          if (!res.ok) throw new Error('Falha ao baixar ' + item.doc.title);
          return res.arrayBuffer();
        }).then(function (buf) {
          var name = basePath + item.manual.name + '/' + (item.doc.num ? item.doc.num + ' - ' : '') + item.doc.title + '.pdf';
          out[name] = new Uint8Array(buf);
          done++;
          onProgress(item.doc.title, done, docs.length);
        });
      });
    }, Promise.resolve()).then(function () { return out; });
  }

  function triggerDownload(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(url);
      a.remove();
    }, 4000);
  }

  function zipAndDownload(entries, filename, title) {
    showOverlay(title);
    ovFile.textContent = 'Compactando…';
    ovBar.style.width = '100%';
    return new Promise(function (resolve) {
      setTimeout(function () {
        fflate.zip(entries, { level: 0 }, function (err, data) {
          if (err) { hideOverlay(); showToast('Erro ao compactar os arquivos.'); resolve(false); return; }
          triggerDownload(new Blob([data], { type: 'application/zip' }), filename);
          hideOverlay();
          showToast('Download iniciado: ' + filename);
          resolve(true);
        });
      }, 60);
    });
  }

  function downloadAll(btn) {
    if (state.busy) return;
    state.busy = true;
    if (btn) btn.disabled = true;
    showOverlay('Preparando todos os manuais…');
    loadEntries('all', updateOverlay)
      .then(function (entries) { return zipAndDownload(entries, 'manuais-e-SUS-APS.zip', 'Compactando todos os manuais…'); })
      .catch(function (e) { hideOverlay(); showToast('Não foi possível baixar: ' + e.message); })
      .finally(function () { state.busy = false; if (btn) btn.disabled = false; });
  }

  function downloadManual(manual, btn) {
    if (state.busy) return;
    state.busy = true;
    btn.disabled = true;
    showOverlay('Preparando ' + manual.name + '…');
    loadEntries(manual, updateOverlay)
      .then(function (entries) {
        return zipAndDownload(entries, manual.name + '.zip', 'Compactando ' + manual.name + '…');
      })
      .catch(function (e) { hideOverlay(); showToast('Não foi possível baixar: ' + e.message); })
      .finally(function () { state.busy = false; btn.disabled = false; });
  }

  function relativeTime(iso) {
    var diff = (Date.now() - new Date(iso).getTime()) / 1000;
    if (diff < 120) return 'agora mesmo';
    if (diff < 3600) return 'há ' + Math.round(diff / 60) + ' min';
    if (diff < 86400) return 'há ' + Math.round(diff / 3600) + ' h';
    return 'há ' + Math.round(diff / 86400) + ' dias';
  }

  function checkUpdate(btn) {
    var original = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = 'Verificando…';

    function restore(msg) {
      btn.disabled = false;
      btn.innerHTML = original;
      if (msg) showToast(msg);
    }

    fetch('api/atualizar', { headers: { 'Accept': 'application/json' } })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (!data || !data.run) { restore('Ainda não há nenhuma atualização registrada.'); return; }
        var run = data.run;
        if (run.status === 'queued' || run.status === 'in_progress') {
          restore('O Ministério já está gerando uma versão nova. Volte em alguns minutos.');
          return;
        }
        if (run.conclusion === 'success') {
          var when = relativeTime(run.updatedAt);
          restore('Atualizado ' + when + '. Tudo em dia!');
          return;
        }
        restore('A última tentativa falhou. Abra o GitHub Actions para ver o motivo.');
      })
      .catch(function () { restore('Não consegui verificar agora. Tente mais tarde.'); });
  }

  function boot() {
    fetch('manifest.json')
      .then(function (r) { return r.json(); })
      .then(function (m) {
        state.manifest = m;
        var t = m.totals;
        document.getElementById('statManuals').textContent = fmtInt(t.manuals);
        document.getElementById('statDocs').textContent = fmtInt(t.docs);
        document.getElementById('statPages').textContent = fmtInt(t.pages);
        document.getElementById('statSize').textContent = fmtMB(t.sizeMB);
        var when = fmtDate(m.generatedAt);
        document.getElementById('generatedAt').textContent = 'Arquivos atualizados em ' + when + '.';
        document.getElementById('footerDate').textContent = 'Última atualização: ' + when;
        document.getElementById('ctaNote').textContent =
          t.docs + ' PDFs · ' + fmtInt(t.pages) + ' páginas · ' + fmtMB(t.sizeMB) +
          ' — ' + (t.manuals === 1 ? 'em 1 pasta' : 'separados em ' + t.manuals + ' pastas');

        render(m);
        applyFilter('');

        var btn = document.getElementById('downloadAll');
        btn.addEventListener('click', function () { downloadAll(btn); });
      })
      .catch(function () {
        document.getElementById('ctaNote').textContent = 'Não foi possível carregar a lista de manuais.';
        showToast('Erro ao carregar os dados.');
      });

    var refreshBtn = document.getElementById('refresh');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', function () { checkUpdate(refreshBtn); });
    }

    var timer = null;
    searchInput.addEventListener('input', function (e) {
      clearTimeout(timer);
      var v = e.target.value;
      timer = setTimeout(function () { applyFilter(v); }, 120);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
