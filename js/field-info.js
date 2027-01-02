/* JOYN — field info (ⓘ) icons.
   Reads js/data/field-info.json and, for the form on the current route, puts an ⓘ
   button beside each label listed there. Clicking it opens a small popup with the
   label's explanation. The popup closes on an outside click, on a second click of
   the same ⓘ, on Escape, or when the route changes.
   Labels are matched by their visible text, so this works with the screens that
   render their own markup (no per-screen edits needed). */
(function () {
  'use strict';

  var DATA_URL = 'js/data/field-info.json?v=1';
  var ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>';
  var CANDIDATES = 'label,span,b,strong,small,h1,h2,h3,h4,h5,legend,p,div,dt,th,td,.lab';
  var SEG_BUTTONS = '.seg button, [role="tablist"] button';

  var pages = null;          // parsed JSON: array of pages
  var loadStarted = false;
  var openBtn = null;        // the ⓘ button whose popup is open
  var pop = null;            // popup element
  var scanTimer = null;

  function norm(s) {
    return String(s || '')
      .replace(/\*/g, '')
      .replace(/[:\s]+$/, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function load() {
    if (loadStarted) return;
    loadStarted = true;
    fetch(DATA_URL, { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) { pages = Array.isArray(d.pages) ? d.pages : []; scheduleScan(); })
      .catch(function () { pages = []; });
  }

  // The page whose route matches the current hash, or null.
  function currentPage() {
    if (!pages) return null;
    var path = (location.hash || '').replace(/^#/, '').split('?')[0] || '/';
    if (path.charAt(0) !== '/') path = '/' + path;
    for (var i = 0; i < pages.length; i++) {
      var p = pages[i];
      try { if (new RegExp(p.route).test(path)) return p; } catch (e) { /* bad regex in data: skip */ }
    }
    return null;
  }

  // Map of normalised label text -> info entry, for one page.
  function labelMap(page) {
    var map = {};
    (page.labels || []).forEach(function (entry) {
      var keys = [entry.label].concat(entry.match || []);
      keys.forEach(function (k) {
        var n = norm(k);
        if (n && !map[n]) map[n] = entry;
      });
    });
    return map;
  }

  // Areas to scan, each with the page whose labels apply there:
  // the current screen (inside #root), and the Add Item dialog when it is open
  // (it is opened from Sales and Purchase and uses the "Add Item" labels).
  function scopes(page) {
    var out = [];
    var root = document.getElementById('root');
    if (page && root) out.push({ root: root, page: page });
    // Sales and Purchase open the Add Item popup as form.pu-ai (the older form is form.sxi).
    var itemPage = pageByName('Add Item');
    if (itemPage) {
      document.querySelectorAll('form.pu-ai, form.sxi').forEach(function (dlg) {
        out.push({ root: dlg, page: itemPage });
      });
    }
    return out;
  }

  function pageByName(name) {
    if (!pages) return null;
    for (var i = 0; i < pages.length; i++) if (pages[i].page === name) return pages[i];
    return null;
  }

  // Remove ⓘ buttons that are no longer in an active scope, and note which labels already have one.
  function pruneAndCollect(active) {
    var used = {};
    document.querySelectorAll('.fi-btn').forEach(function (b) {
      var ok = active.some(function (s) {
        return s.page.page === b.getAttribute('data-page') && s.root.contains(b);
      });
      if (!ok) {
        if (b === openBtn) closePop();
        b.remove();
      } else {
        used[b.getAttribute('data-page') + '|' + b.getAttribute('data-key')] = true;
      }
    });
    return used;
  }

  function scan() {
    var active = scopes(currentPage());
    var used = pruneAndCollect(active);
    active.forEach(function (s) { scanScope(s, used); });
  }

  function scanScope(scope, used) {
    var page = scope.page;
    var map = labelMap(page);
    var root = scope.root;
    var els = root.querySelectorAll(CANDIDATES);
    // Segmented tab buttons (e.g. "QR Code") are labels too; other buttons are not.
    var segs = root.querySelectorAll(SEG_BUTTONS);
    var all = Array.prototype.slice.call(els).concat(Array.prototype.slice.call(segs));

    all.forEach(function (el) {
      if (el.closest('.fi-pop') || el.querySelector('.fi-btn')) return;
      var text = el.textContent;
      if (!text || text.length > 80) return;
      var key = norm(text);
      var entry = map[key];
      if (!entry || used[page.page + '|' + entry.label]) return;
      // Prefer the innermost element that carries the text.
      var childHasIt = Array.prototype.some.call(el.children, function (c) {
        return norm(c.textContent) === key;
      });
      if (childHasIt) return;

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fi-btn';
      btn.setAttribute('data-page', page.page);
      btn.setAttribute('data-key', entry.label);
      btn.setAttribute('aria-label', 'About ' + entry.label);
      btn.setAttribute('aria-expanded', 'false');
      btn.title = 'About ' + entry.label;
      btn.innerHTML = ICON;
      btn._fiEntry = entry;
      el.appendChild(btn);
      used[page.page + '|' + entry.label] = true;
    });
  }

  function scheduleScan() {
    clearTimeout(scanTimer);
    scanTimer = setTimeout(scan, 80);
  }

  function closePop() {
    if (pop) { pop.remove(); pop = null; }
    if (openBtn) { openBtn.setAttribute('aria-expanded', 'false'); openBtn = null; }
  }

  function openPop(btn) {
    closePop();
    var entry = btn._fiEntry;
    if (!entry) return;

    pop = document.createElement('div');
    pop.className = 'fi-pop';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', entry.label);

    var h = document.createElement('b');
    h.textContent = entry.label;
    var p = document.createElement('p');
    p.textContent = entry.info;
    pop.appendChild(h);
    pop.appendChild(p);
    // Popups opened with showModal() (Add Item, Add Sale, etc.) sit in the top layer,
    // so a popup appended to <body> would be hidden under them. Put it inside that dialog.
    var host = btn.closest('dialog[open]') || document.body;
    host.appendChild(pop);

    // Fixed to the viewport: below the icon, or above it when there is no room.
    var r = btn.getBoundingClientRect();
    var w = pop.offsetWidth, ph = pop.offsetHeight;
    var left = Math.max(8, Math.min(r.left - 8, window.innerWidth - w - 8));
    var top = r.bottom + 8;
    if (r.bottom + 8 + ph > window.innerHeight && r.top - 8 - ph > 0) {
      top = r.top - 8 - ph;
    }
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';

    openBtn = btn;
    btn.setAttribute('aria-expanded', 'true');
  }

  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('.fi-btn') : null;
    if (btn) {
      // Stop the click from reaching a surrounding label, which would focus its input.
      e.preventDefault();
      e.stopPropagation();
      if (openBtn === btn) closePop(); else openPop(btn);
      return;
    }
    if (pop && !(e.target.closest && e.target.closest('.fi-pop'))) closePop();
  }, true);

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closePop();
  });

  window.addEventListener('hashchange', function () { closePop(); scheduleScan(); });
  window.addEventListener('resize', closePop);

  // Forms render after the route runs, so watch for new labels.
  var mo = new MutationObserver(function (muts) {
    for (var i = 0; i < muts.length; i++) {
      var m = muts[i];
      if (m.target && m.target.closest && m.target.closest('.fi-pop')) continue;
      scheduleScan();
      return;
    }
  });

  function start() {
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
    load();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
