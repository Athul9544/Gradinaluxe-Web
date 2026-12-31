(function () {
  'use strict';

  /* Spring timing generated from damping + response, not canned ease curves. */
  function springEasing(damping, response, samples) {
    samples = samples || 44;
    var w = (Math.PI * 2) / response;
    var d = damping;
    var total = response * 1.55;
    var stops = [];
    for (var i = 0; i <= samples; i++) {
      var t = (i / samples) * total;
      var p;
      if (d >= 1) {
        p = 1 - (1 + w * t) * Math.exp(-w * t);
      } else {
        var wd = w * Math.sqrt(1 - d * d);
        p = 1 - Math.exp(-d * w * t) * (Math.cos(wd * t) + (d / Math.sqrt(1 - d * d)) * Math.sin(wd * t));
      }
      stops.push(Math.max(0, Math.min(1.08, p)).toFixed(4));
    }
    stops[stops.length - 1] = '1';
    return 'linear(' + stops.join(',') + ')';
  }

  var SPRING = springEasing(1, 0.36);
  var SPRING_FAST = springEasing(1, 0.3);
  var SPRING_FLICK = springEasing(0.3, 0.8);

  var css = [
    ':root{',
    '  --ft-spring:', SPRING, ';',
    '  --ft-spring-fast:', SPRING_FAST, ';',
    '  --ft-spring-flick:', SPRING_FLICK, ';',
    '  --ft-spring-dur:.36s;',
    '  --ft-press-dur:.1s;',
    '}',
    '@supports not (transition-timing-function: linear(0,1)){',
    '  :root{--ft-spring:cubic-bezier(.2,.8,.2,1);--ft-spring-fast:cubic-bezier(.2,.8,.2,1);--ft-spring-flick:cubic-bezier(.34,1.4,.64,1)}',
    '}',

    /* Only transform and opacity are animated. Colour/border changes are immediate. */
    '*,*::before,*::after{',
    '  transition-property:transform,opacity!important;',
    '  transition-duration:var(--ft-spring-dur)!important;',
    '  transition-timing-function:var(--ft-spring)!important;',
    '  animation-timing-function:var(--ft-spring)!important;',
    '  transition-delay:0s!important;',
    '}',

    /* JS-driven motion (hero drift, marquee, scroll reveals) must not be interpolated by CSS. */
    '.ftLive,.ftLive *{transition:none!important}',
    '.ftSpringing{transition:none!important}',
    '.ftTrack{animation-timing-function:linear!important;will-change:transform}',

    /* Remove fixed-duration keyframe motion; entrance motion is handled below. */
    '.ftHint,[data-in]{animation:none!important}',
    '[data-reveal][style*="animation:ftUp"]{animation:none!important;opacity:1!important}',

    /* Touch-down feedback, not release feedback. */
    'a,button,[role="button"],.ftCardWrap,.ftCard,.ftZoom,.ftRange,[data-add],input[type="checkbox"]{-webkit-tap-highlight-color:transparent}',
    '.ftPressed,',
    'a.ftPressed,button.ftPressed,[role="button"].ftPressed,.ftCardWrap.ftPressed,.ftCard.ftPressed,.ftZoom.ftPressed,.ftRange.ftPressed{',
    '  transform:scale(.97)!important;',
    '  transition-duration:var(--ft-press-dur)!important;',
    '  transition-timing-function:var(--ft-spring-fast)!important;',
    '  will-change:transform;',
    '}',

    /* Editorial typography. */
    'h1,h2,h3,.ctHeadline span,.ftMl{letter-spacing:-.02em!important}',
    'h1{line-height:1.02!important}',
    'h2{line-height:1.08!important}',
    'h3{line-height:1.22!important}',
    '.ctHeadline span{line-height:.88!important}',
    '@media(max-width:640px){h1{line-height:1.06!important}h2{line-height:1.14!important}}',

    /* One glass layer for the navbar; no glass-on-glass inside it. */
    'header::before{',
    '  content:"";position:absolute;inset:0;pointer-events:none;',
    '  background:transparent;',
    '  -webkit-backdrop-filter:none;',
    '  backdrop-filter:none;',
    '  border-bottom:1px solid transparent;',
    '  opacity:1;',
    '}',
    'header>a,header>div{position:relative;z-index:1}',
    'header>.ftDeskNav{z-index:1}',
    '.glass-nav{',
    '  background:rgba(46,57,70,.55)!important;',
    '  border-color:rgba(255,255,255,.25)!important;',
    '  box-shadow:0 6px 24px rgba(24,31,39,.28)!important;',
    '  -webkit-backdrop-filter:blur(14px) saturate(160%)!important;',
    '  backdrop-filter:blur(14px) saturate(160%)!important;',
    '}',
    'header button[data-cart-btn],header .ftBurger{',
    '  -webkit-backdrop-filter:blur(12px)!important;',
    '  backdrop-filter:blur(12px)!important;',
    '}',
    'body[data-ft-sheet-open="1"] header::before{opacity:0}',

    /* One glass layer for overlays. Sheets themselves are solid. */
    '.ftOverlay,#ftCartOverlay,#ftCheckoutBackdrop{',
    '  background:rgba(46,57,70,.42)!important;',
    '  -webkit-backdrop-filter:blur(20px) saturate(180%)!important;',
    '  backdrop-filter:blur(20px) saturate(180%)!important;',
    '  transition-property:opacity!important;',
    '}',

    /* iOS-style sheets. */
    '.ftDrawer{will-change:transform;touch-action:none;border-radius:28px 28px 0 0;overflow:hidden}',
    '.ftDrawer::before,.ftSheetPanel::before{',
    '  content:"";position:absolute;top:8px;left:50%;width:38px;height:5px;',
    '  border-radius:99px;background:#DCE2E9;transform:translateX(-50%);pointer-events:none;',
    '}',
    '.ftDrawer[data-ft-dragging="1"],.ftSheetPanel[data-ft-dragging="1"]{transition:none!important;will-change:transform}',
    '@media(min-width:640px){',
    '  .ftDrawer{border-radius:28px 0 0 28px}',
    '  .ftDrawer::before{top:50%;left:8px;width:5px;height:38px;transform:translateY(-50%)}',
    '}',
    '#ftCartDrawer{will-change:transform;touch-action:pan-y;border-radius:28px 0 0 28px}',
    '#ftCartDrawer::before{',
    '  content:"";position:absolute;top:50%;left:8px;width:5px;height:38px;',
    '  border-radius:99px;background:#DCE2E9;transform:translateY(-50%);pointer-events:none;',
    '}',
    '#ftCartDrawer[data-ft-dragging="1"]{transition:none!important}',
    '#ftCheckoutModal{align-items:flex-end;padding:0}',
    '.ftSheetPanel{width:100%!important;max-height:92vh!important;border-radius:28px 28px 0 0!important;position:relative;touch-action:pan-y;will-change:transform,opacity;opacity:0;transform:translateY(100%)}',
    '#ftCheckoutModal[data-open="1"] .ftSheetPanel{opacity:1;transform:translateY(0)}',
    '@media(min-width:700px){',
    '  #ftCheckoutModal{align-items:center;padding:20px}',
    '  .ftSheetPanel{width:min(720px,100%)!important;border-radius:24px!important;max-height:calc(100vh - 40px)!important}',
    '}',

    /* Reduced motion: slides become gentle cross-fades. */
    '@media(prefers-reduced-motion:reduce){',
    '  *,*::before,*::after{transition-property:opacity!important;transition-duration:.22s!important;animation:none!important}',
    '  .ftTrack{animation:ftMarquee 60s linear infinite!important}',
    '  .ftDrawer,#ftCartDrawer,.ftSheetPanel{transform:none!important;opacity:0;visibility:hidden}',
    '  .ftDrawer[data-open="1"],#ftCartDrawer[data-open="1"],#ftCheckoutModal[data-open="1"] .ftSheetPanel{opacity:1;visibility:visible}',
    '  .ctReveal,.ctStagger>*,[data-reveal]{opacity:1!important;transform:none!important}',
    '}',

    /* Reduced transparency. */
    '@media(prefers-reduced-transparency:reduce){',
    '  header::before,.glass-nav,.ftOverlay,#ftCartOverlay,#ftCheckoutBackdrop{',
    '    -webkit-backdrop-filter:none!important;backdrop-filter:none!important;',
    '  }',
    '  header::before{background:transparent!important}',
    '  .glass-nav{background:rgba(46,57,70,.9)!important}',
    '  .ftOverlay,#ftCartOverlay,#ftCheckoutBackdrop{background:rgba(46,57,70,.72)!important}',
    '}',

    /* Increased contrast. */
    '@media(prefers-contrast:more){',
    '  a,button{color:#2E3946!important}',
    '  .glass-nav{border-color:#FFFFFF!important}.ftCard,.ftDrawer,#ftCartDrawer,.ftSheetPanel,.ctCard{border-color:#2E3946!important}',
    '  :focus-visible{outline:3px solid #2E3946!important;outline-offset:3px!important}',
    '  .ctInfoLabel,.ctServiceLabel,.ctLabel,.ctCheckLabel,.ctNote{color:#2E3946!important}',
    '}'
  ].join('\n');

  var style = document.createElement('style');
  style.id = 'ftAppleMotionStyles';
  style.textContent = css;
  (document.head || document.documentElement).appendChild(style);

  /* Interruptible spring integrator: starts from the current value and velocity. */
  var states = new WeakMap();
  function springTo(keyEl, opts) {
    var key = opts.key || 'ftSpring';
    var map = states.get(keyEl);
    if (!map) { map = {}; states.set(keyEl, map); }
    var st = map[key] || { x: opts.from != null ? opts.from : 0, v: 0, raf: 0, last: 0 };
    if (opts.from != null && !st.running) st.x = opts.from;
    st.target = opts.to;
    st.response = opts.response || 0.36;
    st.damping = opts.damping == null ? 1 : opts.damping;
    st.apply = opts.apply || function () {};
    st.done = opts.done;
    st.delay = opts.delay || 0;
    map[key] = st;
    keyEl.classList.add('ftSpringing');
    if (st.raf) cancelAnimationFrame(st.raf);

    var started = performance.now();
    function frame(now) {
      if (now - started < st.delay) { st.raf = requestAnimationFrame(frame); return; }
      st.running = true;
      if (!st.last) st.last = now;
      var elapsed = Math.min((now - st.last) / 1000, 1 / 30);
      st.last = now;
      var w = (Math.PI * 2) / st.response;
      var z = st.damping;
      while (elapsed > 0) {
        var dt = Math.min(elapsed, 1 / 120);
        var accel = -2 * z * w * st.v - w * w * (st.x - st.target);
        st.v += accel * dt;
        st.x += st.v * dt;
        elapsed -= dt;
      }
      st.apply(st.x);
      if (!st.raf) return; /* stopped from inside apply */
      if (Math.abs(st.x - st.target) < 0.001 && Math.abs(st.v) < 0.006) {
        st.x = st.target; st.v = 0; st.running = false; st.last = 0; st.raf = 0;
        st.apply(st.x);
        var stillRunning = false;
        for (var k in map) { if (k !== key && map[k].running) { stillRunning = true; break; } }
        if (!stillRunning) keyEl.classList.remove('ftSpringing');
        if (st.done) st.done();
        return;
      }
      st.raf = requestAnimationFrame(frame);
    }
    st.raf = requestAnimationFrame(frame);
    return st;
  }
  window.ftSpringTo = springTo;

  function reducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function setSheetOpen(open) {
    document.body.dataset.ftSheetOpen = open ? '1' : '0';
  }

  function syncSheetState() {
    var menuOpen = !!document.querySelector('.ftOverlay[data-open="1"]');
    var cartOverlay = document.getElementById('ftCartOverlay');
    var cartDrawer = document.getElementById('ftCartDrawer');
    var cartOpen = !!cartOverlay && cartOverlay.style.opacity === '1';
    if (cartDrawer) cartDrawer.dataset.open = cartOpen ? '1' : '0';
    var checkoutOpen = !!document.querySelector('#ftCheckoutModal[data-open="1"]');
    setSheetOpen(menuOpen || cartOpen || checkoutOpen);
  }

  function initPressStates() {
    var selector = 'a,button,[role="button"],.ftCardWrap,.ftCard,.ftZoom,.ftRange,[data-add],[data-inc],[data-dec],[data-rem]';
    var pressed = null;

    function release(target) {
      if (!target || !target.classList.contains('ftPressed')) return;
      var wait = Math.max(0, 100 - (Date.now() - Number(target.dataset.ftPressAt || 0)));
      setTimeout(function () { target.classList.remove('ftPressed'); }, wait);
      pressed = null;
    }

    document.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      var el = e.target.closest ? e.target.closest(selector) : null;
      if (!el || el.hasAttribute('disabled') || el.classList.contains('ftPressed')) return;
      el.dataset.ftPressAt = String(Date.now());
      el.classList.add('ftPressed');
      pressed = el;
    }, true);

    ['pointerup', 'pointercancel'].forEach(function (type) {
      document.addEventListener(type, function () { release(pressed); }, true);
    });
    window.addEventListener('blur', function () { release(pressed); });
  }

  function attachSheetDrag(el, opts) {
    if (!el || el.dataset.ftDragBound === '1') return;
    el.dataset.ftDragBound = '1';

    var dragging = false;
    var start = 0;
    var last = 0;
    var lastT = 0;
    var velocity = 0;
    var current = 0;
    var pointerId = null;

    function isOpen() {
      return opts.isOpen();
    }

    /* A spring-back still in flight must not fight a new drag. */
    function stopSpring() {
      var st = (states.get(el) || {}).sheetDrag;
      if (!st || !st.raf) return;
      cancelAnimationFrame(st.raf);
      st.raf = 0; st.running = false; st.last = 0; st.v = 0;
      el.classList.remove('ftSpringing');
    }

    /* Only the grab-handle strip starts a drag. Capturing the pointer anywhere else
       would swallow clicks on buttons/inputs and block scrolling inside the sheet. */
    function inHandleArea(target, x, y) {
      if (target && target.closest && target.closest('a,button,input,select,textarea,label,[role="button"]')) return false;
      var r = el.getBoundingClientRect();
      if (opts.axis === 'y') return el.scrollTop <= 0 && y - r.top <= 64;
      return x - r.left <= 24;
    }

    /* Stop the browser from scrolling while the handle itself is being dragged. */
    el.addEventListener('touchstart', function (e) {
      var t = e.touches[0];
      if (t && isOpen() && !reducedMotion() && inHandleArea(e.target, t.clientX, t.clientY) && e.cancelable) e.preventDefault();
    }, { passive: false });

    el.addEventListener('pointerdown', function (e) {
      if (!isOpen() || reducedMotion()) return;
      if (!inHandleArea(e.target, e.clientX, e.clientY)) return;
      stopSpring();
      dragging = true;
      pointerId = e.pointerId;
      start = opts.axis === 'y' ? e.clientY : e.clientX;
      last = 0; lastT = performance.now(); velocity = 0; current = 0;
      el.dataset.ftDragging = '1';
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
    }, { passive: false });

    el.addEventListener('pointermove', function (e) {
      if (!dragging || e.pointerId !== pointerId) return;
      var raw = (opts.axis === 'y' ? e.clientY : e.clientX) - start;
      /* 1:1 in the dismiss direction, rubber-banded in the opposite direction. */
      current = raw * opts.dismissSign > 0 ? raw : raw * 0.18;
      var now = performance.now();
      var dt = Math.max(1, now - lastT);
      velocity = ((current - last) / dt) * 1000;
      last = current; lastT = now;
      el.style.transform = opts.axis === 'y'
        ? 'translateY(' + current.toFixed(2) + 'px)'
        : 'translateX(' + current.toFixed(2) + 'px)';
      e.preventDefault();
    }, { passive: false });

    function endDrag(e) {
      if (!dragging || (e && e.pointerId !== pointerId)) return;
      dragging = false;
      delete el.dataset.ftDragging;
      try { el.releasePointerCapture(pointerId); } catch (err) {}
      pointerId = null;

      var distance = current * opts.dismissSign;
      var flick = velocity * opts.dismissSign > 550; /* px per second */
      var threshold = (opts.axis === 'y' ? el.offsetHeight : el.offsetWidth) * 0.24;
      if (distance > threshold || flick) {
        el.style.transform = '';
        el.classList.remove('ftSpringing');
        opts.dismiss();
        return;
      }
      var from = current;
      springTo(el, {
        key: 'sheetDrag',
        from: from,
        to: 0,
        response: flick ? 0.8 : 0.36,
        damping: flick ? 0.3 : 1,
        apply: function (x) {
          if (!isOpen()) { stopSpring(); return; } /* closed meanwhile: leave it closed */
          el.style.transform = opts.axis === 'y'
            ? 'translateY(' + x.toFixed(2) + 'px)'
            : 'translateX(' + x.toFixed(2) + 'px)';
        },
        done: function () { if (isOpen()) el.style.transform = ''; }
      });
    }

    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', endDrag);
  }

  function initMenuSheet() {
    var drawer = document.querySelector('.ftDrawer');
    var overlay = document.querySelector('.ftOverlay');
    if (!drawer || !overlay || drawer.closest('x-dc')) return false;

    attachSheetDrag(drawer, {
      axis: window.innerWidth >= 640 ? 'x' : 'y',
      dismissSign: window.innerWidth >= 640 ? 1 : 1,
      isOpen: function () { return overlay.dataset.open === '1'; },
      dismiss: function () { overlay.click(); }
    });

    if (overlay.dataset.ftObserved !== '1') {
      overlay.dataset.ftObserved = '1';
      var observer = new MutationObserver(function () {
        var open = overlay.dataset.open === '1';
        drawer.dataset.open = open ? '1' : '0';
        syncSheetState();
      });
      observer.observe(overlay, { attributes: true, attributeFilter: ['data-open'] });
    }
    return true;
  }

  function initCartSheet() {
    var attempts = 0;
    var timer = setInterval(function () {
      var drawer = document.getElementById('ftCartDrawer');
      var overlay = document.getElementById('ftCartOverlay');
      if (drawer && overlay) {
        clearInterval(timer);
        if (overlay.dataset.ftObserved !== '1') {
          overlay.dataset.ftObserved = '1';
          var observer = new MutationObserver(syncSheetState);
          observer.observe(overlay, { attributes: true, attributeFilter: ['style'] });
        }
        attachSheetDrag(drawer, {
          axis: 'x',
          dismissSign: 1,
          isOpen: function () { return overlay.style.opacity === '1'; },
          dismiss: function () { overlay.click(); }
        });
        syncSheetState();
      }
      if (++attempts > 40) clearInterval(timer);
    }, 50);
  }

  function initCheckoutSheet() {
    var attempts = 0;
    var timer = setInterval(function () {
      var modal = document.getElementById('ftCheckoutModal');
      var panel = modal && modal.querySelector('.ftSheetPanel');
      var backdrop = document.getElementById('ftCheckoutBackdrop');
      if (modal && panel && backdrop) {
        clearInterval(timer);
        if (modal.dataset.ftObserved !== '1') {
          modal.dataset.ftObserved = '1';
          var observer = new MutationObserver(function () {
            var open = modal.style.display === 'flex';
            modal.dataset.open = open ? '1' : '0';
            syncSheetState();
          });
          observer.observe(modal, { attributes: true, attributeFilter: ['style'] });
        }
        attachSheetDrag(panel, {
          axis: window.innerWidth < 700 ? 'y' : 'x',
          dismissSign: 1,
          isOpen: function () { return modal.dataset.open === '1'; },
          dismiss: function () { backdrop.click(); }
        });
        modal.dataset.open = modal.style.display === 'flex' ? '1' : '0';
        syncSheetState();
      }
      if (++attempts > 40) clearInterval(timer);
    }, 50);
  }

  function initReveals() {
    if (reducedMotion()) return;
    var seen = new WeakSet();
    function animateReveal(el, delay) {
      if (!el || seen.has(el)) return;
      seen.add(el);
      var distance = el.classList.contains('ctHeadline') ? 18 : 14;
      el.style.opacity = '0';
      el.style.transform = 'translateY(' + distance + 'px)';
      springTo(el, {
        key: 'reveal',
        from: 0,
        to: 1,
        delay: delay,
        response: 0.36,
        damping: 1,
        apply: function (p) {
          el.style.opacity = String(Math.max(0, Math.min(1, p)));
          el.style.transform = 'translateY(' + ((1 - p) * distance).toFixed(2) + 'px)';
        },
        done: function () { el.style.opacity = ''; el.style.transform = ''; }
      });
    }

    document.querySelectorAll('.ctReveal').forEach(function (el, i) {
      var target = el.closest('.ctStagger') || el;
      var observer = new MutationObserver(function () {
        if (target.dataset.in === '1') animateReveal(el, Math.min(i, 6) * 50);
      });
      observer.observe(target, { attributes: true, attributeFilter: ['data-in'] });
    });
  }

  function boot() {
    initPressStates();
    initMenuSheet();
    initCartSheet();
    initCheckoutSheet();
    initReveals();
    syncSheetState();
    // DC/runtime hydration can replace nodes after boot; rebind opportunistically.
    document.addEventListener('click', function () { setTimeout(syncSheetState, 0); }, true);
    var tries = 0;
    var retry = setInterval(function () {
      initMenuSheet();
      syncSheetState();
      if (++tries > 300) clearInterval(retry);
    }, 100);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
