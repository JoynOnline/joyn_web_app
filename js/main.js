(() => {
  const C = window.JOYN || {}, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches, icons = () => window.lucide && lucide.createIcons();
  $('#yr').textContent = new Date().getFullYear();
  /* preloader: first visit per tab session (and reloads); real load progress, short minimum, hard failsafe (the head script also force-clears it) */
  const root = document.documentElement, pre = $('#pre');
  if (pre) {
    let done = 0; const t0 = performance.now(), prog = v => pre.style.setProperty('--p', v);
    const hide = () => { if (done) return; done = 1; pre.classList.add('out'); root.classList.remove('preloading'); root.setAttribute('aria-busy', 'false'); setTimeout(() => pre.remove(), 1100) };
    if (!root.classList.contains('preloading')) { pre.remove(); done = 1 }
    else {
      root.setAttribute('aria-busy', 'true'); prog(.12); requestAnimationFrame(() => prog(.45));
      document.fonts && document.fonts.ready.then(() => prog(.75)).catch(() => { });
      const fin = () => { prog(1); setTimeout(hide, Math.max(250, 1000 - (performance.now() - t0))) };
      document.readyState === 'complete' ? fin() : addEventListener('load', fin, { once: true }); setTimeout(fin, 1800)
    }
  }
  /* Dec 2026 redesign: the video hero, screenshot slot and menu toggle were removed from this file.
     Hero previews: js/bw.js (DASHBOARD_PREVIEW_* in js/config.js). Header + mobile menu: js/navigation.js. */
  const so = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) $$('.nv-links a[data-s]').forEach(a => a.classList.toggle('on', a.dataset.s === e.target.id)) }), { rootMargin: '-45% 0px -50%' });
  ['top', 'features', 'how', 'contact'].forEach(id => { const el = document.getElementById(id); if (el) so.observe(el) });
  /* reveal */
  const ro = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); ro.unobserve(e.target) } }), { threshold: .1 }); $$('.rv').forEach(e => ro.observe(e));
  /* parallax on floating cards (transform only) */
  if (!reduce) { let t = 0; addEventListener('scroll', () => { if (t) return; t = requestAnimationFrame(() => { t = 0; const y = Math.min(scrollY, 700); $$('.fc').forEach((f, i) => f.style.setProperty('--py', -y * (.05 + i * .03) + 'px')) }) }, { passive: true }) }
  /* ================= Homepage (below the hero) ================= */
  const raf = fn => { let t = 0; return () => { if (t) return; t = requestAnimationFrame(() => { t = 0; fn() }) } };
  /* word-masked heading reveals */
  const sio = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); sio.unobserve(e.target) } }), { threshold: .25 });
  $$('[data-split]').forEach(h => {
    const mu = h.querySelector('.mu'), muW = mu ? mu.textContent.trim().split(/\s+/) : [], txt = h.textContent.replace(/\s+/g, ' ').trim(); let i = 0, seenMu = false;
    h.setAttribute('aria-label', txt); const words = txt.split(' ');
    const start = muW.length ? words.length - muW.length : words.length;
    h.innerHTML = words.map((w, k) => `<span class="w${k >= start ? ' mu' : ''}" aria-hidden="true"><span style="--i:${i++}">${w}</span></span>`).join(' '); sio.observe(h)
  });
  /* spotlight that follows the pointer on surfaces */
  document.addEventListener('pointermove', e => { const c = e.target.closest && e.target.closest('.sf'); if (!c) return; const r = c.getBoundingClientRect(); c.style.setProperty('--mx', e.clientX - r.left + 'px'); c.style.setProperty('--my', e.clientY - r.top + 'px') }, { passive: true });
  /* challenges: chaos to clarity */
  const CH = [['Scattered information', 'Sales notes, stock counts and payment records end up in different places, and finding one detail takes time.', 'JOYN keeps invoices, items, parties and payments in one workspace, so you know where to look.', ['Sales notes', 'Stock count', 'Payment record', 'Customer list'], ['Sales', 'Items', 'Payments', 'Parties']],
  ['Repetitive work', 'The same customer, supplier or product details get typed again for every bill.', 'Keep your parties and product catalogue saved in JOYN and reuse them when you record sales and purchases.', ['Retype customer', 'Retype item', 'Retype supplier', 'Copy details'], ['Saved parties', 'Saved items', 'Saved suppliers', 'Reused in new bills']],
  ['Disconnected processes', 'Sales, purchases and payments are tracked separately, so the full picture is hard to put together.', 'Sales, purchases, Payment IN and Payment OUT sit side by side in the same app.', ['Sales sheet', 'Purchase notes', 'Payment list', 'Stock list'], ['Sales', 'Purchases', 'Payment IN', 'Payment OUT']],
  ['Limited visibility', 'Understanding how the business is doing means gathering numbers by hand.', 'Reports such as sales, purchases, Day Book, Profit & Loss and Cash Flow bring your activity into view.', ['Totals by hand', 'Separate lists', 'Manual sums', 'Late numbers'], ['Sales report', 'Day Book', 'Profit & Loss', 'Cash Flow']]];
  const cl = $('#cl'), cp = $('#cp'); cl.innerHTML = CH.map((c, i) => `<button class="j-tab" role="tab" id="c${i}" aria-selected="${i == 0}" aria-controls="cp" tabindex="${i ? -1 : 0}">${c[0]}</button>`).join('');
  const csel = i => {
    $$('.j-tab').forEach((b, j) => { b.setAttribute('aria-selected', j == i); b.tabIndex = j == i ? 0 : -1 }); cp.setAttribute('aria-labelledby', 'c' + i); const c = CH[i];
    cp.innerHTML = `<div class="j-side j-bad"><span class="j-lab">Without a connected system</span><div class="j-scat">${c[3].map(t => `<span>${t}</span>`).join('')}</div><p class="j-cap">${c[1]}</p></div><div class="j-mid" aria-hidden="true"><span><i data-lucide="arrow-right"></i></span></div><div class="j-side j-good sf"><span class="j-lab">With JOYN</span><div class="j-ord j-swap">${c[4].map(t => `<div class="j-or">${t}</div>`).join('')}</div><p class="j-cap">${c[2]}</p></div>`; icons()
  };
  cl.addEventListener('click', e => { const b = e.target.closest('.j-tab'); if (b) csel($$('.j-tab').indexOf(b)) });
  cl.addEventListener('keydown', e => { const k = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!k) return; e.preventDefault(); const c = $$('.j-tab').findIndex(b => b.getAttribute('aria-selected') == 'true'), n = (c + k + CH.length) % CH.length; csel(n); $$('.j-tab')[n].focus() }); csel(0);
  /* feature rail: native scroll-snap + arrows, progress and mouse drag */
  const rail = $('#rail');
  if (rail) {
    const pr = $('#rprog'), pv = $('#rprev'), nx = $('#rnext'), stepW = () => rail.querySelector('.j-fc').getBoundingClientRect().width + 16;
    const upd = () => { const max = rail.scrollWidth - rail.clientWidth, x = rail.scrollLeft, tw = Math.min(1, Math.max(.12, rail.clientWidth / rail.scrollWidth)), track = pr.parentElement.clientWidth; pr.style.setProperty('--tw', tw * 100 + '%'); pr.style.setProperty('--tx', (max > 0 ? x / max : 0) * track * (1 - tw) + 'px'); pv.disabled = x <= 2; nx.disabled = x >= max - 2 };
    const by = d => rail.scrollBy({ left: d * stepW(), behavior: reduce ? 'auto' : 'smooth' }); pv.addEventListener('click', () => by(-1)); nx.addEventListener('click', () => by(1));
    rail.addEventListener('scroll', raf(upd), { passive: true }); addEventListener('resize', raf(upd));
    rail.addEventListener('keydown', e => { if (e.key === 'ArrowRight') { e.preventDefault(); by(1) } if (e.key === 'ArrowLeft') { e.preventDefault(); by(-1) } });
    let down = false, sx = 0, sl = 0; rail.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return; down = true; sx = e.clientX; sl = rail.scrollLeft; rail.classList.add('drag') });
    addEventListener('pointermove', e => { if (down) rail.scrollLeft = sl - (e.clientX - sx) }); addEventListener('pointerup', () => { if (down) { down = false; rail.classList.remove('drag') } }); upd()
  }
  /* illustrative app window (placeholder content only — skeleton bars, no real data) */
  const SKW = [70, 52, 84, 46, 64, 76, 40, 58], sk = (r, c) => `<i class="sk" style="width:${SKW[(r * 3 + c) % SKW.length]}%"></i>`;
  const TBL = (cols, n, spec) => `<div class="tbl" style="--cols:${cols.length}"><div class="th">${cols.map(c => `<span>${c}</span>`).join('')}</div>${Array.from({ length: n }, (_, r) => `<div class="tr" style="--r:${r}">${spec.map((t, c) => `<span>${t === 'p' ? `<b class="pl ${'abc'[r % 3]}"></b>` : t === 'c' ? '<b class="bc"></b>' : sk(r, c)}</span>`).join('')}</div>`).join('')}</div>`;
  const WH = (t, b) => `<div class="wh"><h4>${t}</h4>${b ? `<span class="bt">${b}</span>` : ''}</div>`, CHIPS = a => `<div class="chipsr">${a.map((c, i) => `<span${i ? '' : ' class="on"'}>${c}</span>`).join('')}</div>`;
  const PTS = [150, 120, 132, 90, 104, 70, 84, 46, 62, 30, 40], line = PTS.map((y, i) => `${i ? 'L' : 'M'}${i * 60} ${y}`).join(' ');
  const CHART = `<svg class="chart" viewBox="0 0 600 180" role="img" aria-label="Illustrative chart"><g class="gl">${[40, 80, 120, 160].map(y => `<line x1="0" x2="600" y1="${y}" y2="${y}"/>`).join('')}</g><path class="ar" d="${line} L600 180 L0 180Z"/><path class="ln" pathLength="1" d="${line}"/></svg>`;
  const SCR = [
    WH('Sales', '+ New invoice') + `<div class="stats">${['Total sales', 'Received', 'Pending'].map(l => `<div class="stt"><small>${l}</small><i class="sk big" style="width:55%"></i></div>`).join('')}</div>` + TBL(['Invoice', 'Party', 'Date', 'Amount', 'Status'], 6, ['s', 's', 's', 's', 'p']),
    WH('Items', '+ Add item') + CHIPS(['All', 'In stock', 'Low stock']) + TBL(['Item', 'Code', 'Stock', 'Price'], 6, ['s', 'c', 's', 's']),
    WH('Payments', '+ Record') + `<div class="two2"><div><h5>Payment IN</h5>${TBL(['Party', 'Date', 'Amount'], 5, ['s', 's', 's'])}</div><div><h5>Payment OUT</h5>${TBL(['Party', 'Date', 'Amount'], 5, ['s', 's', 's'])}</div></div>`,
    WH('Reports', '') + CHIPS(['Sales', 'Purchases', 'Day Book', 'Profit & Loss', 'Cash Flow']) + CHART + TBL(['Date', 'Description', 'Amount'], 3, ['s', 's', 's'])];
  const NAV = ['Sales', 'Purchases', 'Parties', 'Items', 'Payments', 'Reports'], NAVMAP = [0, 3, 4, 5], AREAS = ['Sales & invoices', 'Catalogue & inventory', 'Payments', 'Reports'];
  const win = $('#win');
  if (win) {
    win.innerHTML = `<div class="win-top"><i></i><i></i><i></i><span>JOYN · demo layout</span></div><div class="win-b"><aside class="wside"><img class="inv" src="assets/logo.png" alt="" height="20">${NAV.map((n, i) => NAVMAP.includes(i) ? `<button type="button" class="wi" data-n="${i}">${n}</button>` : `<span class="wi dim" aria-hidden="true">${n}</span>`).join('')}</aside><div class="wmain">${SCR.map((s, i) => `<section class="scr${i ? '' : ' on'}" data-i="${i}">${s}</section>`).join('')}</div></div>`;
    const pt = $('#ptabs'), show = $('#showcase'), box = $('#showc'); let cur = 0, hov = false, vis = false;
    pt.innerHTML = AREAS.map((a, i) => `<button type="button" class="j-pt" role="tab" id="pt${i}" aria-selected="${i == 0}" tabindex="${i ? -1 : 0}">${a}</button>`).join('');
    const setScr = i => { cur = i;[...win.querySelectorAll('.scr')].forEach((s, j) => s.classList.toggle('on', j == i));[...win.querySelectorAll('.wi')].forEach(w => w.classList.toggle('on', +w.dataset.n === NAVMAP[i])); $$('.j-pt').forEach((b, j) => { b.setAttribute('aria-selected', j == i); b.tabIndex = j == i ? 0 : -1 }) };
    const pause = () => show.classList.toggle('pause', hov || !vis); pause(); setScr(0);
    pt.addEventListener('click', e => { const b = e.target.closest('.j-pt'); if (b) setScr($$('.j-pt').indexOf(b)) });
    pt.addEventListener('keydown', e => { const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!k) return; e.preventDefault(); const n = (cur + k + AREAS.length) % AREAS.length; setScr(n); $$('.j-pt')[n].focus() });
    win.querySelectorAll('button.wi').forEach(b => b.addEventListener('click', () => setScr(NAVMAP.indexOf(+b.dataset.n))));
    show.addEventListener('animationend', e => { if (e.animationName === 'jprog' && !reduce) setScr((cur + 1) % AREAS.length) });
    ['mouseenter', 'focusin'].forEach(ev => box.addEventListener(ev, () => { hov = true; pause() }));['mouseleave', 'focusout'].forEach(ev => box.addEventListener(ev, () => { hov = false; pause() }));
    new IntersectionObserver(es => { vis = es[0].isIntersecting; pause() }, { threshold: .4 }).observe(box)
  }
  $$('[data-mini]').forEach(el => {
    const k = el.dataset.mini; const inner = k === 'reports' ? WH('Reports', '') + CHIPS(['Sales', 'Purchases', 'Day Book', 'Profit & Loss', 'Cash Flow']) + CHART + TBL(['Date', 'Description', 'Amount'], 3, ['s', 's', 's']) : WH('Parties', '+ Add party') + `<div class="sbar">Search parties or items</div>` + CHIPS(['All', 'Customers', 'Suppliers']) + TBL(['Name', 'Type', 'Activity'], 5, ['s', 's', 's']);
    el.innerHTML = `<div class="win wsm"><div class="win-top"><i></i><i></i><i></i><span>JOYN · demo layout</span></div><div class="wmain"><section class="scr">${inner}</section></div></div>`
  });
  /* business types: expandable panels (hover on pointer devices, tap/click/keyboard everywhere) */
  const pns = $$('.j-pn'), openPn = i => pns.forEach((p, j) => { p.classList.toggle('on', j == i); p.querySelector('button').setAttribute('aria-expanded', j == i) });
  pns.forEach((p, i) => { p.querySelector('button').addEventListener('click', () => openPn(i)); if (matchMedia('(hover:hover) and (min-width:861px)').matches) p.addEventListener('mouseenter', () => openPn(i)) });
  /* FAQ accordion */
  const fqs = $$('.fq button'); fqs.forEach((b, i) => {
    b.addEventListener('click', () => { const o = b.getAttribute('aria-expanded') === 'true'; b.setAttribute('aria-expanded', !o); b.closest('.fq').classList.toggle('open', !o) });
    b.addEventListener('keydown', e => { const k = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: fqs.length - 1 }[e.key]; if (k === undefined) return; e.preventDefault(); fqs[(k + fqs.length) % fqs.length].focus() })
  });
  /* optional support details: the FAQ line is set here; the footer contact column is rendered by js/footer.js */
  if (C.SUPPORT_EMAIL || C.SUPPORT_PHONE) {
    $('#fq-help').textContent = 'You can reach us at ' + [C.SUPPORT_EMAIL, C.SUPPORT_PHONE].filter(Boolean).join(' or ') + '.'
  }
  /* new .rv nodes were added after the first observer ran */
  $$('.rv').forEach(e => { if (!e.classList.contains('in')) ro.observe(e) });
  addEventListener('load', icons); addEventListener('lucide-ready', icons); setTimeout(icons, 500); icons();
})();
