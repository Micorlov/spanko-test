(function () {
  const $ = id => document.getElementById(id);
  const canvas = $('unity-canvas');
  const errors = [];
  let page = 'טעינה', canGoBack = false, backAsked = false, guarded = false;

  // The part of the page that is really visible. Browsers on iPhone do not
  // always say when their bars change, so it is also checked on a timer.
  let height = 0;
  function measure() {
    if (/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) return; // The keyboard is open.
    const view = window.visualViewport;
    const seen = Math.floor(Math.min(innerHeight, document.documentElement.clientHeight, view ? view.height * view.scale : Infinity));
    if (seen < 200 || seen === height) return;
    height = seen;
    document.documentElement.style.setProperty('--height', seen + 'px');
    scrollTo(0, 0);
  }
  measure();
  addEventListener('resize', measure);
  addEventListener('orientationchange', measure);
  if (window.visualViewport) visualViewport.addEventListener('resize', measure);
  setInterval(measure, 500);

  function remember(text) {
    text = String(text).slice(0, 300);
    if (!errors.includes(text)) errors.push(text);
    if (errors.length > 5) errors.shift();
  }
  addEventListener('error', e => e.message && remember(e.message));
  addEventListener('unhandledrejection', e => remember(e.reason && e.reason.message || e.reason));

  // The app calls these from SpankoWeb.jslib.
  window.spanko = {
    page(name, back) { page = name; canGoBack = back; },
    takeBack() { const asked = backAsked; backAsked = false; return asked; }
  };

  // The browser's back button goes one screen back in the app. Browsers ignore
  // history entries that were added before the first touch.
  function guard() { if (!guarded) { guarded = true; history.pushState({ app: 1 }, ''); } }
  canvas.addEventListener('pointerup', guard);
  addEventListener('popstate', () => {
    guarded = false;
    if ($('report').open) { $('report').close(); guard(); }
    else if (canGoBack) { backAsked = true; guard(); }
    else history.back();
  });
  canvas.addEventListener('pointerdown', () => canvas.focus({ preventScroll: true }));
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  // Unity takes every key on the page. This listener is registered first, so
  // the report form keeps its own typing.
  for (const type of ['keydown', 'keypress', 'keyup'])
    addEventListener(type, e => { if ($('report').open) e.stopImmediatePropagation(); }, true);

  new MutationObserver(() => {
    const done = document.querySelector('body>div>input[spellcheck]+button');
    if (done && done.textContent === 'OK') done.textContent = 'סיום';
  }).observe(document.body, { childList: true });

  function failed(reason) {
    remember(reason);
    $('loading').hidden = false;
    $('bar').hidden = true;
    $('loading-text').textContent = 'האפליקציה לא נטענה. בדקו את החיבור לאינטרנט ונסו שוב.';
    $('reload').hidden = false;
  }
  $('reload').onclick = () => location.reload();

  const build = window.spankoBuild;
  const script = document.createElement('script');
  script.src = build.loader;
  script.onerror = () => failed('loader not found');
  script.onload = () => {
    build.config.devicePixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    build.config.showBanner = (text, type) => { if (type === 'error') failed(text); else remember(text); };
    createUnityInstance(canvas, build.config, p => {
      $('bar').firstElementChild.style.transform = 'scaleX(' + p + ')';
      $('bar').setAttribute('aria-valuenow', Math.round(p * 100));
    }).then(() => { $('loading').hidden = true; }, failed);
  };
  document.body.appendChild(script);

  // Reports
  const dialog = $('report'), what = $('what'), state = $('report-state');
  function say(text, kind) { state.textContent = text; state.className = kind || ''; }
  what.addEventListener('input', () => say(''));
  let reported = '';
  // Empty when the tester has not written anything yet.
  function report() {
    const text = what.value.trim();
    if (!text) { say('כתבו מה קרה', 'bad'); what.focus(); return ''; }
    return ['דיווח על ספנקו', '', text, '', 'מסך: ' + reported,
      'טלפון: ' + navigator.userAgent, 'גודל: ' + innerWidth + 'x' + height + ' מתוך ' + innerHeight + ' @' + devicePixelRatio,
      'גרסה: ' + build.config.dataUrl.slice(6, 14), ...errors.map(e => 'שגיאה: ' + e)].join('\n');
  }
  $('report-open').onclick = () => { reported = page; say(''); dialog.showModal(); };
  $('report-close').onclick = () => dialog.close();
  $('report-form').onsubmit = e => {
    e.preventDefault();
    const text = report();
    if (text) open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
  };
  $('report-copy').onclick = async () => {
    const text = report();
    if (!text) return;
    try { await navigator.clipboard.writeText(text); say('הדיווח הועתק', 'good'); }
    catch { say('ההעתקה לא הצליחה. נסו דרך WhatsApp.', 'bad'); }
  };
})();
