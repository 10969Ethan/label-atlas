/* LABEL ATLAS — site-wide collection (收藏).
   Brands keep living in the original localStorage key 'label-atlas' (an array of names),
   so the homepage's existing favourites keep working. Everything else — designers,
   fashion-history entries, care guides — is stored in 'la-collection-v1'.
   Exposes window.LACollect: { has, toggle, list, count, button, open, close, subscribe }. */
(function () {
  var SELF = document.currentScript && document.currentScript.src;
  var ROOT = SELF ? new URL('../../', SELF).href : location.origin + '/';
  var BRAND_KEY = 'label-atlas', KEY = 'la-collection-v1';
  var TYPES = { brand: '品牌', designer: '設計師', history: '服裝史', care: '洗滌保養', look: '靈感' };
  var subs = [];
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var abs = function (u) { try { return new URL(u || '', ROOT).href; } catch (e) { return ROOT; } };

  function readBrands() {
    // on the homepage the page's own list wins: on chatgpt.site it may come from the signed-in account
    try { var live = window.eval('typeof saved!=="undefined"&&Array.isArray(saved)&&saved'); if (Array.isArray(live)) return live.filter(function (x) { return typeof x === 'string'; }); } catch (e) {}
    try { var a = JSON.parse(localStorage.getItem(BRAND_KEY) || '[]'); return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string'; }) : []; } catch (e) { return []; } }
  function readOther() { try { var s = JSON.parse(localStorage.getItem(KEY) || '{}'); return Array.isArray(s.items) ? s : { items: [], brandMeta: {} }; } catch (e) { return { items: [], brandMeta: {} }; } }
  function writeBrands(a) {
    try { localStorage.setItem(BRAND_KEY, JSON.stringify(a.slice(0, 100))); } catch (e) {}
    // keep the homepage's in-memory list in step (its script declares `saved` at top level)
    try { if (Array.isArray(window.eval('typeof saved!=="undefined"&&saved'))) { window.eval('saved=' + JSON.stringify(a.slice(0, 100)) + ';typeof persist==="function"&&persist()'); } } catch (e) {}
  }
  function writeOther(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch (e) { return false; } }

  function list() {
    var o = readOther(), meta = o.brandMeta || {};
    var brands = readBrands().map(function (n, i) {
      var m = meta[n] || {};
      return { id: 'brand:' + n, type: 'brand', title: n, sub: m.sub || '品牌研究書', url: '?q=' + encodeURIComponent(n), image: m.image || '', savedAt: m.savedAt || i };
    });
    return o.items.concat(brands).sort(function (a, b) { return (b.savedAt || 0) - (a.savedAt || 0); });
  }
  function has(id) {
    if (id.indexOf('brand:') === 0) return readBrands().indexOf(id.slice(6)) >= 0;
    return readOther().items.some(function (x) { return x.id === id; });
  }
  function toggle(item, force) {
    var on = force === undefined ? !has(item.id) : !!force;
    var o = readOther();
    if (item.type === 'brand') {
      var name = item.id.slice(6), a = readBrands().filter(function (x) { return x !== name; });
      o.brandMeta = o.brandMeta || {};
      if (on) { a.push(name); o.brandMeta[name] = { sub: item.sub || '', image: item.image || '', savedAt: Date.now() }; }
      else delete o.brandMeta[name];
      writeBrands(a); writeOther(o);
    } else {
      o.items = o.items.filter(function (x) { return x.id !== item.id; });
      if (on) o.items.unshift({ id: item.id, type: item.type, title: item.title, sub: item.sub || '', url: item.url || '', image: item.image || '', savedAt: Date.now() });
      if (!writeOther(o)) { toast('瀏覽器儲存空間已滿'); return has(item.id); }
    }
    emit();
    return on;
  }
  function count() { return list().length; }
  function subscribe(fn) { subs.push(fn); }
  function emit() {
    subs.forEach(function (f) { try { f(); } catch (e) {} });
    syncButtons(); renderFab(); if (drawer && !drawer.hidden) renderDrawer();
  }
  addEventListener('storage', function (e) { if (e.key === KEY || e.key === BRAND_KEY) emit(); });

  // ---- buttons ---------------------------------------------------------------
  var ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5h11a1 1 0 0 1 1 1v16l-6.5-4.2-6.5 4.2v-16a1 1 0 0 1 1-1Z"/></svg>';
  function button(item, opts) {
    opts = opts || {};
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'la-save' + (opts.compact ? ' is-compact' : '') + (opts.className ? ' ' + opts.className : '');
    b.dataset.collect = JSON.stringify(item);
    b.innerHTML = ICON + '<span></span>';
    paint(b);
    b.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      var on = toggle(item);
      if (on) { pop(b); fly(b); toast('已加入收藏：' + item.title); } else toast('已從收藏移除');
    });
    return b;
  }
  function paint(b) {
    var it = JSON.parse(b.dataset.collect), on = has(it.id);
    b.setAttribute('aria-pressed', on);
    b.setAttribute('aria-label', (on ? '取消收藏 ' : '收藏 ') + it.title);
    b.title = on ? '已收藏，點一下取消' : '加入收藏';
    b.lastChild.textContent = b.classList.contains('is-compact') ? '' : on ? '已收藏' : '收藏';
  }
  function syncButtons() { Array.prototype.forEach.call(document.querySelectorAll('.la-save[data-collect]'), paint); }
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function pop(b) { if (reduce) return; b.classList.remove('is-pop'); void b.offsetWidth; b.classList.add('is-pop'); }
  function fly(b) {
    if (reduce || !fab) return;
    var a = b.getBoundingClientRect(), z = fab.getBoundingClientRect();
    var d = document.createElement('i'); d.className = 'la-fly';
    d.style.left = a.left + a.width / 2 + 'px'; d.style.top = a.top + a.height / 2 + 'px';
    document.body.appendChild(d);
    var dx = z.left + z.width / 2 - (a.left + a.width / 2), dy = z.top + z.height / 2 - (a.top + a.height / 2);
    d.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: 'translate(calc(-50% + ' + dx * 0.5 + 'px), calc(-50% + ' + (dy * 0.5 - 80) + 'px)) scale(1.3)', opacity: 1, offset: 0.5 }, { transform: 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px)) scale(.4)', opacity: 0.2 }], { duration: 700, easing: 'cubic-bezier(.5,0,.3,1)' }).onfinish = function () { d.remove(); fab.classList.remove('is-bump'); void fab.offsetWidth; fab.classList.add('is-bump'); };
  }

  // ---- floating button + drawer -----------------------------------------------
  var fab, drawer, filter = 'all', brandInfo = null, lastFocus = null;
  function renderFab() {
    if (!fab) return;
    var n = count();
    fab.querySelector('b').textContent = n;
    fab.setAttribute('aria-label', '我的收藏，' + n + ' 件');
    var c = document.getElementById('count'); if (c && c.textContent !== String(n)) c.textContent = n;
  }
  function loadBrandInfo() {
    if (brandInfo) return Promise.resolve(brandInfo);
    return fetch(abs('data/brands.json')).then(function (r) { return r.json(); }).then(function (a) { brandInfo = {}; a.forEach(function (b) { brandInfo[b.name] = b; }); return brandInfo; }).catch(function () { brandInfo = {}; return brandInfo; });
  }
  var REGION = { japanese: '日本', korean: '韓國', asian: '亞洲', european: '歐洲', american: '美洲' };
  function renderDrawer() {
    var all = list();
    var counts = { all: all.length }; all.forEach(function (x) { counts[x.type] = (counts[x.type] || 0) + 1; });
    var items = filter === 'all' ? all : all.filter(function (x) { return x.type === filter; });
    drawer.querySelector('.la-d-count').textContent = all.length + ' 件';
    drawer.querySelector('.la-d-tabs').innerHTML = ['all'].concat(Object.keys(TYPES)).filter(function (k) { return k === 'all' || counts[k]; }).map(function (k) {
      return '<button type="button" data-f="' + k + '" aria-pressed="' + (filter === k) + '">' + (k === 'all' ? '全部' : TYPES[k]) + ' <small>' + (counts[k] || 0) + '</small></button>';
    }).join('');
    var body = drawer.querySelector('.la-d-list');
    body.onerror = null;
    if (!items.length) {
      body.innerHTML = '<div class="la-d-empty">' + ICON + '<p>還沒有收藏。</p><p>看到喜歡的品牌、設計師或服裝史，按 <b>收藏</b> 就會出現在這裡。</p></div>';
      return;
    }
    body.innerHTML = items.map(function (x, i) {
      var bi = x.type === 'brand' && brandInfo && brandInfo[x.title];
      var img = x.image ? '<img src="' + esc(abs(x.image)) + '" alt="" loading="lazy" onerror="this.outerHTML=\'<span class=ph>' + esc((x.title || '?').trim().charAt(0)).replace(/'/g, '') + '</span>\'">' : bi && bi.logo ? '<img class="logo" src="' + esc(abs(bi.logo)) + '" alt="" loading="lazy">' : '<span class="ph">' + esc((x.title || '?').trim().charAt(0)) + '</span>';
      var sub = bi ? bi.regions.map(function (r) { return REGION[r]; }).join('・') + '｜品牌研究書' : x.sub;
      return '<li style="--i:' + i + '"><a href="' + esc(abs(x.url)) + '" data-open="' + esc(x.id) + '">' + img + '<span class="t"><small>' + TYPES[x.type] + '</small><b>' + esc(x.title) + '</b><em>' + esc(sub) + '</em></span></a><button type="button" class="la-d-rm" data-rm="' + esc(x.id) + '" aria-label="移除 ' + esc(x.title) + '">×</button></li>';
    }).join('');
  }
  function build() {
    fab = document.createElement('button');
    fab.type = 'button'; fab.className = 'la-fab';
    fab.innerHTML = ICON + '<span>收藏</span><b>0</b>';
    fab.addEventListener('click', open);
    document.body.appendChild(fab);
    // phones: the round button would sit on top of text while reading, so it slides away while
    // scrolling down and comes back on any scroll up or near the end of the page
    if (window.matchMedia && matchMedia('(max-width: 860px)').matches) {
      var lastY = window.scrollY, ticking = false;
      window.addEventListener('scroll', function () {
        if (ticking) return; ticking = true;
        requestAnimationFrame(function () {
          ticking = false;
          var y = window.scrollY, dy = y - lastY;
          if (Math.abs(dy) < 6) return;
          var nearEnd = y + innerHeight > document.documentElement.scrollHeight - 160;
          fab.classList.toggle('is-tucked', dy > 0 && y > 120 && !nearEnd);
          lastY = y;
        });
      }, { passive: true });
    }
    // phones: a header menu that scrolls sideways starts with the current page in view
    var nav = document.querySelector('header nav');
    var here = nav && nav.querySelector('[aria-current="page"]');
    if (nav && here && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = Math.max(0, here.offsetLeft - (nav.clientWidth - here.offsetWidth) / 2);

    drawer = document.createElement('aside');
    drawer.className = 'la-drawer'; drawer.hidden = true;
    drawer.setAttribute('role', 'dialog'); drawer.setAttribute('aria-modal', 'true'); drawer.setAttribute('aria-label', '我的收藏');
    drawer.innerHTML = '<div class="la-d-shade" data-close></div><div class="la-d-panel"><div class="la-d-head"><div><p class="la-d-mini">YOUR COLLECTION</p><p class="la-d-title" role="heading" aria-level="2">我的收藏 <span class="la-d-count"></span></p></div><button type="button" class="la-d-x" data-close aria-label="關閉收藏">×</button></div><div class="la-d-tabs" role="group" aria-label="篩選收藏"></div><ul class="la-d-list"></ul><div class="la-d-foot"><p>收藏存在這台裝置的瀏覽器裡。</p><button type="button" class="la-d-export">匯出</button><label class="la-d-import">匯入<input type="file" accept="application/json" hidden></label></div></div>';
    document.body.appendChild(drawer);
    drawer.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) return close();
      var f = e.target.closest('[data-f]'); if (f) { filter = f.dataset.f; renderDrawer(); return; }
      var rm = e.target.closest('[data-rm]');
      if (rm) { var it = list().filter(function (x) { return x.id === rm.dataset.rm; })[0]; if (it) { toggle(it, false); toast('已移除：' + it.title); } return; }
      var a = e.target.closest('[data-open]');
      // on the homepage, open brands in place instead of reloading
      if (a && a.dataset.open.indexOf('brand:') === 0 && typeof window.eval('typeof search') === 'string' && window.eval('typeof search') === 'function' && new URL(a.href).pathname === location.pathname) {
        e.preventDefault(); close(); window.eval('search')(a.dataset.open.slice(6));
      } else if (a && new URL(a.href).pathname === location.pathname && new URL(a.href).hash) close();
    });
    drawer.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') close();
      if (e.key === 'Tab') { // keep focus inside the panel
        var f = drawer.querySelectorAll('button, a, input'); var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    drawer.querySelector('.la-d-export').addEventListener('click', function () {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify({ brands: readBrands(), collection: readOther() }, null, 2)], { type: 'application/json' }));
      a.download = 'label-atlas-collection.json'; a.click();
    });
    drawer.querySelector('.la-d-import input').addEventListener('change', function (e) {
      var f = e.target.files[0]; if (!f) return;
      f.text().then(function (t) {
        var d = JSON.parse(t), b = readBrands(), o = readOther(), n = 0;
        (d.brands || []).forEach(function (x) { if (typeof x === 'string' && b.indexOf(x) < 0) { b.push(x); n++; } });
        ((d.collection && d.collection.items) || []).forEach(function (x) { if (x && x.id && TYPES[x.type] && !o.items.some(function (y) { return y.id === x.id; })) { o.items.push(x); n++; } });
        writeBrands(b); writeOther(o); emit(); toast('已匯入 ' + n + ' 件收藏');
      }).catch(function () { toast('檔案格式不正確'); });
      e.target.value = '';
    });
    renderFab();
  }
  function open() {
    lastFocus = document.activeElement;
    drawer.hidden = false; document.documentElement.classList.add('la-drawer-open');
    renderDrawer(); loadBrandInfo().then(function () { if (!drawer.hidden) renderDrawer(); });
    requestAnimationFrame(function () { drawer.classList.add('is-open'); drawer.querySelector('.la-d-x').focus(); });
  }
  function close() {
    drawer.classList.remove('is-open'); document.documentElement.classList.remove('la-drawer-open');
    setTimeout(function () { drawer.hidden = true; }, reduce ? 0 : 420);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  var toastEl;
  function toast(msg) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'la-toast'; toastEl.setAttribute('role', 'status'); document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(function () { toastEl.classList.remove('show'); }, 2200);
  }

  // ---- per-page hooks -----------------------------------------------------------
  function hookHomepage() {
    // the header's 「我的收藏」 opens the site-wide drawer
    var saved = document.getElementById('saved');
    if (saved) saved.addEventListener('click', function (e) { e.preventDefault(); e.stopImmediatePropagation(); open(); }, true);
    var hist = document.getElementById('fashion-history');
    if (!hist) return;
    function rowImage(title) {
      var h = Array.prototype.filter.call(hist.querySelectorAll('article.history-row h3'), function (x) { return x.textContent.trim() === title; })[0];
      var img = h && h.closest('article').querySelector('img.row-photo');
      return img ? img.getAttribute('src') : '';
    }
    function scan() {
      // the timeline stage (the view people see first)
      Array.prototype.forEach.call(hist.querySelectorAll('.history-story'), function (st) {
        var h = st.querySelector('h3'); if (!h) return;
        var title = h.textContent.trim(), id = 'history:' + title, old = st.querySelector('.la-save');
        if (old && JSON.parse(old.dataset.collect).id === id) return;
        if (old) old.remove();
        var y = st.querySelector('.story-year');
        var b = button({ id: id, type: 'history', title: title, sub: (y ? y.textContent.trim() : '') + '｜服裝史', url: '#fashion-history', image: rowImage(title) }, { className: 'is-story' });
        var chips = st.querySelector('.story-chips');
        (chips || h).insertAdjacentElement('afterend', b);
      });
      Array.prototype.forEach.call(hist.querySelectorAll('article.history-row'), function (row) {
        if (row.querySelector('.la-save')) return;
        var h = row.querySelector('h3'), y = row.querySelector('.row-year'), img = row.querySelector('img.row-photo'), meta = row.querySelector('.row-meta');
        if (!h || !meta) return;
        meta.appendChild(button({ id: 'history:' + h.textContent.trim(), type: 'history', title: h.textContent.trim(), sub: (y ? y.textContent.trim() : '') + '｜服裝史', url: '#fashion-history', image: img ? img.src : '' }, { compact: true }));
      });
    }
    scan();
    var t; new MutationObserver(function () { clearTimeout(t); t = setTimeout(scan, 150); }).observe(hist, { childList: true, subtree: true });
  }
  function hookDesigners() {
    var books = null;
    fetch(abs('designers.json')).then(function (r) { return r.json(); }).then(function (a) { books = a; scan(); }).catch(function () {});
    function item(d) {
      return { id: 'designer:' + d.id, type: 'designer', title: d.name + (d.zh && d.zh !== d.name ? '　' + d.zh : ''), sub: (d.brand || '') + '｜設計師人物誌', url: 'designers/#designer/' + d.id, image: d.portrait && !d.portraitUnavailable ? 'assets/designers/' + d.id + '/portrait.jpg' : '' };
    }
    function current() { var id = location.hash.replace(/^#designer\//, ''); return books && books.filter(function (b) { return b.id === id; })[0]; }
    function scan() {
      if (!books) return;
      var hero = document.querySelector('#pages .hero > div');
      var d = current();
      if (hero && d && !hero.querySelector('.la-save')) hero.appendChild(button(item(d)));
      // the floating guide follows whichever book is focused
      var guide = document.getElementById('read');
      if (guide) {
        var name = (document.getElementById('focus-name') || {}).textContent || '';
        var g = books.filter(function (b) { return name.indexOf(b.name) >= 0 && name.indexOf(b.zh) >= 0; })[0];
        var old = guide.parentNode.querySelector('.la-save');
        if (g && (!old || JSON.parse(old.dataset.collect).id !== 'designer:' + g.id)) { if (old) old.remove(); guide.insertAdjacentElement('afterend', button(item(g), { className: 'is-guide' })); }
        else if (!g && old) old.remove();
      }
    }
    var t; new MutationObserver(function () { clearTimeout(t); t = setTimeout(scan, 80); }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  function hookCare() {
    Array.prototype.forEach.call(document.querySelectorAll('section.block[id] > h2'), function (h) {
      var s = h.parentElement;
      var b = button({ id: 'care:' + s.id, type: 'care', title: h.textContent.trim(), sub: '洗滌保養指南', url: 'care/#' + s.id }, { compact: true, className: 'is-heading' });
      h.appendChild(b);
    });
  }

  function init() {
    build();
    var path = location.pathname;
    if (/\/designers\/?(index\.html)?$/.test(path)) hookDesigners();
    else if (/\/care\/?(index\.html)?$/.test(path)) hookCare();
    else if (!/\/closet\//.test(path)) hookHomepage();
  }
  window.LACollect = { has: has, toggle: toggle, list: list, count: count, button: button, open: open, close: close, subscribe: subscribe, toast: toast };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
