/* LABEL ATLAS — shared motion layer.
   Scroll reveals, masked headings, image wipes, a scroll progress line, a cursor
   follower, and the homepage "scroll to rotate" garment showcase.
   Everything is skipped under prefers-reduced-motion (the showcase then becomes a static, draggable 3D view). */
(function () {
  var SELF = document.currentScript && document.currentScript.src;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var root = document.documentElement;

  // Areas that already run their own scroll choreography are left alone.
  var SKIP = '[data-no-motion],dialog,[hidden],.cinema-passage,.cosmos-journey,.library-journey,#history-experience,#time-machine,.rotate-show,#sky,header,.atlas-rail,.space-navigation';
  var GROUPS = [
    { sel: 'main h1, main section > h2, main .block > h2, .mast h1, [data-split]', cls: 'm-mask' },
    { sel: '.editor-work-image, .item .ph, .ai-video', cls: 'm-img' },
    { sel: '.editor-work-copy, .lead, .intro, .hero-chinese, .steps li, .reco-card, .item, .analysis, .drop, .measure, .body-note, .viewer-wrap, .fit-panel, .save-form, .profile, .toc a, .cat, .card, .tip, .quiz, section.block > .grid > *, .how-step, .reading-list > *, footer', cls: 'm-reveal' }
  ];

  function setup() {
    if (reduce) { showcase(); return; }
    root.classList.add('m-ready');
    // A clip-path that hides an element also makes IntersectionObserver report it as
    // invisible, so pending elements are checked against the viewport on scroll instead.
    var pending = [], checking = false;
    function check() {
      checking = false;
      var h = innerHeight * 0.94;
      pending = pending.filter(function (el) {
        var r = el.getBoundingClientRect();
        if (r.top < h && r.bottom > 0) { el.classList.add('is-in'); return false; }
        return true;
      });
    }
    function queue() { if (!checking) { checking = true; requestAnimationFrame(check); } }
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', queue);
    var first = true;
    function scan(scope) {
      GROUPS.forEach(function (g) {
        var list = (scope || document).querySelectorAll(g.sel);
        var lastParent = null, n = 0;
        Array.prototype.forEach.call(list, function (el) {
          if (el.dataset.mDone || el.closest(SKIP)) return;
          if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') return;
          el.dataset.mDone = '1';
          // Only things still below the fold get the entrance. Content that is already on screen or
          // above it (re-rendered cards, a restored scroll position, a jump to #anchor) never blinks.
          var r = el.getBoundingClientRect();
          if (!first && r.top < innerHeight * 0.98) return;
          if (first && r.top < innerHeight * 0.9) { if (r.bottom < 0) return; }
          // stagger siblings that appear together
          n = el.parentElement === lastParent ? n + 1 : 0; lastParent = el.parentElement;
          el.style.setProperty('--m-delay', Math.min(n, 6) * 0.07 + 's');
          el.classList.add(g.cls);
          pending.push(el);
        });
      });
    }
    scan(); first = false;
    // first frame: let the hidden state paint, then reveal what is already on screen
    requestAnimationFrame(function () { requestAnimationFrame(queue); });
    // jumping to an anchor or far down the page: show everything above the landing point at once
    addEventListener('hashchange', function () { requestAnimationFrame(flushAbove); });
    function flushAbove() { pending = pending.filter(function (el) { if (el.getBoundingClientRect().top < innerHeight) { el.classList.add('is-in'); return false; } return true; }); }
    var lastY = scrollY;
    addEventListener('scroll', function () { if (Math.abs(scrollY - lastY) > innerHeight * 1.5) flushAbove(); lastY = scrollY; }, { passive: true });
    var t;
    new MutationObserver(function () { clearTimeout(t); t = setTimeout(function () { scan(); queue(); }, 120); }).observe(document.body, { childList: true, subtree: true });

    // scroll progress line
    var bar = document.createElement('div'); bar.className = 'm-progress'; bar.setAttribute('aria-hidden', 'true'); document.body.appendChild(bar);
    var ticking = false;
    function prog() { ticking = false; var h = document.documentElement.scrollHeight - innerHeight; bar.style.setProperty('--m-p', h > 0 ? Math.min(1, scrollY / h) : 0); }
    addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(prog); } }, { passive: true });
    prog();

    cursor();
    showcase();
    prefetch();
  }

  // Pages open faster: Chrome prefetches same-site pages the moment a link is hovered or pressed.
  function prefetch() {
    if (!HTMLScriptElement.supports || !HTMLScriptElement.supports('speculationrules')) return;
    if (navigator.connection && navigator.connection.saveData) return;
    var s = document.createElement('script'); s.type = 'speculationrules';
    s.textContent = JSON.stringify({ prefetch: [{ source: 'document', where: { and: [{ href_matches: '/*' }, { not: { href_matches: '*.json' } }] }, eagerness: 'moderate' }] });
    document.head.appendChild(s);
  }

  function cursor() {
    if (!matchMedia('(pointer: fine)').matches) return;
    var c = document.createElement('div'); c.className = 'm-cursor'; c.setAttribute('aria-hidden', 'true'); c.innerHTML = '<span></span>';
    document.body.appendChild(c);
    var x = -100, y = -100, cx = -100, cy = -100, raf = 0;
    function loop() { cx += (x - cx) * 0.2; cy += (y - cy) * 0.2; c.style.transform = 'translate3d(' + cx + 'px,' + cy + 'px,0)'; raf = Math.abs(x - cx) + Math.abs(y - cy) > 0.3 ? requestAnimationFrame(loop) : 0; }
    addEventListener('pointermove', function (e) {
      x = e.clientX; y = e.clientY; c.classList.add('is-on');
      if (!raf) raf = requestAnimationFrame(loop);
    }, { passive: true });
    document.addEventListener('pointerleave', function () { c.classList.remove('is-on'); });
    document.addEventListener('pointerover', function (e) {
      var t = e.target.closest && e.target.closest('[data-cursor], .editor-work-image, .reco-card, .item .ph, .rs-stage, a, button, label.drop');
      var label = '';
      if (t) label = t.getAttribute('data-cursor') || (t.matches('.editor-work-image, .item .ph') ? 'VIEW' : t.matches('.reco-card') ? 'OPEN' : t.matches('.rs-stage') ? 'SCROLL' : t.matches('label.drop') ? 'UPLOAD' : '');
      c.classList.toggle('is-label', !!label);
      c.classList.toggle('is-link', !!t && !label);
      c.firstChild.textContent = label;
    });
  }

  // ---- homepage: scroll to rotate ----
  function showcase() {
    var sec = document.querySelector('.rotate-show');
    if (!sec || !SELF) return;
    var stage = sec.querySelector('.rs-stage');
    var steps = sec.querySelectorAll('.rs-step');
    var marquee = sec.querySelector('.rs-marquee span');
    var dial = sec.querySelector('.rs-dial');
    var viewer = null, started = false;
    // full-bleed inside the homepage's three-column shell
    function bleed() {
      var left = sec.parentElement.getBoundingClientRect().left;
      sec.style.setProperty('--cinema-left', left + 'px');
      sec.style.setProperty('--cinema-width', document.documentElement.clientWidth + 'px');
    }
    bleed(); addEventListener('resize', bleed);
    function progress() {
      var r = sec.getBoundingClientRect();
      var total = r.height - innerHeight;
      return total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 0;
    }
    function update() {
      var p = progress();
      if (viewer && !reduce) viewer.setRotation(p * Math.PI * 2 + 0.35);
      var idx = Math.min(steps.length - 1, Math.floor(p * steps.length * 0.999));
      Array.prototype.forEach.call(steps, function (s, i) { s.classList.toggle('is-on', reduce || i === idx); });
      if (marquee && !reduce) marquee.style.transform = 'translate3d(' + (-p * 45) + '%,0,0)';
      if (dial) dial.textContent = String(Math.round(p * 360)).padStart(3, '0') + '°';
    }
    var queued = false;
    addEventListener('scroll', function () { if (!queued) { queued = true; requestAnimationFrame(function () { queued = false; update(); }); } }, { passive: true });
    update();
    var near = new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting || started) return;
      started = true; near.disconnect();
      var ok = false; try { var cv = document.createElement('canvas'); ok = !!(cv.getContext('webgl2') || cv.getContext('webgl')); } catch (e) {}
      if (!ok) { stage.innerHTML = '<p class="rs-fallback">這台裝置無法顯示 3D。</p>'; return; }
      import(new URL('../fit/fit3d.js', SELF).href).then(function (m) {
        viewer = m.createFitViewer(stage, { controls: reduce, autoRotate: false, fabric: 0xe6c2b9, framing: 'full' });
        viewer.controls.enableZoom = false;
        viewer.setGarment('shirt', m.SIZE_TEMPLATES.shirt.L);
        viewer.setLayers([{ type: 'pants', size: m.SIZE_TEMPLATES.pants.M, color: '#3d434b' }]);
        update();
      }).catch(function (e) { console.warn('rotate showcase', e); });
    }, { rootMargin: '600px 0px' });
    near.observe(sec);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
