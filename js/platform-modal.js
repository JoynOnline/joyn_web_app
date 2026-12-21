/* JOYN — App download popup (opened by the hero "Download JOYN Now" button, #openPlatformModal).
   Markup: #joynDownloadModal in index.html · Styles: css/platform-modal.css */
(() => {
  'use strict';

  /* ---- Store links --------------------------------------------------------------------------
     PLACEHOLDERS — paste the official listing URLs here (or set APP_STORE_URL / PLAY_STORE_URL in js/config.js,
     which takes priority). While a value is empty the matching button stays visibly disabled; no fake link is used. */
  const STORE_URLS = {
    ios: '',      // e.g. 'https://apps.apple.com/in/app/<app-name>/id<APP_ID>'
    android: ''   // e.g. 'https://play.google.com/store/apps/details?id=<PACKAGE_NAME>'
  };

  const modal = document.getElementById('joynDownloadModal');
  const trigger = document.getElementById('openPlatformModal');
  if (!modal || !trigger) return;

  const dialog = modal.querySelector('.joyn-download-dialog');
  const root = document.documentElement;
  const body = document.body;
  const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const cfg = window.JOYN || {};
  const bgSelectors = ['#hd', 'main', 'footer'];   /* made inert while open so Tab/screen readers stay inside the popup */
  let isOpen = false, opener = null, timer = 0;

  /* ---- wire the store buttons: only real http(s) URLs become links ---- */
  const validUrl = (u) => { try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:'; } catch (e) { return false; } };
  const wire = (key, url) => {
    const a = modal.querySelector('[data-joyn-download-store="' + key + '"]');
    if (!a) return;
    if (validUrl(url)) { a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; return; }
    a.removeAttribute('href');
    a.setAttribute('role', 'link');
    a.setAttribute('aria-disabled', 'true');
    a.title = 'Store link coming soon';
    a.addEventListener('click', (e) => e.preventDefault());
  };
  wire('ios', cfg.APP_STORE_URL || STORE_URLS.ios);
  wire('android', cfg.PLAY_STORE_URL || STORE_URLS.android);

  /* ---- helpers ---- */
  const focusables = () => [...dialog.querySelectorAll('a[href],button:not([disabled])')].filter((n) => n.offsetParent !== null);

  const setBackground = (on) => {
    bgSelectors.forEach((sel) => {
      const n = document.querySelector(sel);
      if (!n) return;
      if (on) { if (!n.hasAttribute('inert')) { n.setAttribute('inert', ''); n.setAttribute('data-joyn-download-inert', ''); } }
      else if (n.hasAttribute('data-joyn-download-inert')) { n.removeAttribute('inert'); n.removeAttribute('data-joyn-download-inert'); }
    });
  };

  const lockScroll = (on) => {
    if (on) {
      const sw = window.innerWidth - root.clientWidth;   /* keep layout steady when the scrollbar disappears */
      root.style.overflow = 'hidden';
      body.style.overflow = 'hidden';
      if (sw > 0) body.style.paddingRight = sw + 'px';
    } else {
      root.style.overflow = '';
      body.style.overflow = '';
      body.style.paddingRight = '';
    }
  };

  /* ---- open / close ---- */
  function openModal() {
    if (isOpen) return;
    isOpen = true;
    clearTimeout(timer);
    opener = document.activeElement;
    modal.setAttribute('aria-hidden', 'false');
    trigger.setAttribute('aria-expanded', 'true');
    lockScroll(true);
    setBackground(true);
    void modal.offsetWidth;   /* commit the hidden state so the transition runs */
    requestAnimationFrame(() => { modal.classList.add('is-open'); dialog.focus({ preventScroll: true }); });
    document.addEventListener('keydown', onKey, true);
  }

  function closeModal(instant) {
    if (!isOpen) return;
    isOpen = false;
    document.removeEventListener('keydown', onKey, true);
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    trigger.setAttribute('aria-expanded', 'false');
    lockScroll(false);
    setBackground(false);
    const restore = () => { if (opener && opener.focus && document.contains(opener)) { try { opener.focus({ preventScroll: true }); } catch (e) { } } };
    if (instant || reduce) restore(); else timer = setTimeout(restore, 0);
  }

  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeModal(); return; }
    if (e.key !== 'Tab') return;
    const f = focusables();
    if (!f.length) { e.preventDefault(); dialog.focus(); return; }
    const first = f[0], last = f[f.length - 1], a = document.activeElement;
    if (e.shiftKey && (a === first || a === dialog)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
    else if (!dialog.contains(a)) { e.preventDefault(); first.focus(); }
  }

  /* ---- events (one listener per element) ---- */
  trigger.addEventListener('click', (e) => { e.preventDefault(); openModal(); });

  modal.addEventListener('click', (e) => {
    if (e.target.closest('[data-joyn-download-close]')) { closeModal(); return; }   /* X button + backdrop */
    if (e.target === modal) closeModal();                                           /* empty area around the dialog */
  });

  /* a page restored from the back/forward cache must not come back with the popup stuck open */
  addEventListener('pageshow', (e) => { if (e.persisted) closeModal(true); });
})();
