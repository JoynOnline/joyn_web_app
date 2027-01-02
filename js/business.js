/* ============================================================================
   JOYN — BUSINESSES: company selection, Create New Business ("Set up your business", matched to the Android app), header business switcher.
   Reference: the Android app (Flutter): CompanySelectionScreen ("Select Company" / "Choose a company to continue or create a new one"),
   OnboardingScreen + "Create New Business", BusinessProfile model.  Routes: #/businesses  #/businesses/new  (#/dashboard = #/).

   Division of labour (nothing here duplicates existing logic):
     live.js   owns the session state and the ONE select() (epoch bump, cache reset, reload). This file only renders and calls
               JoynLive.choose(id) / JoynLive.adopt(list,id) / JoynLive.refreshList().
     api.js    is the only HTTP client. Every call below goes through JoynApi.request.
   Server contract used (all documented in the Web Developer Guide / already used by this site):
     GET  /business/my-businesses   (Bearer, NO x-business-id)  -> { success, businesses:[{id,businessName,ownerName?,...,userRole,isOwner,permissions}] }
     POST /business                 (Bearer, NO x-business-id)  body { businessName, ownerName, phone1 }  <- the ONLY verified body fields
   The response of POST /business is NOT documented. The new business is therefore identified by ITS ID: the id in the response if present
   and new, otherwise the one id that appeared in GET /business/my-businesses compared with the list taken just before. Never by name alone.
   ========================================================================== */
(() => {
  'use strict';
  const A = window.JoynApp, Api = window.JoynApi, Auth = window.JoynAuth, Live = window.JoynLive, C = window.JOYN || {};
  if (!A || !Api || !Auth || !Live || !A.LIVE) return;                 /* demo mode keeps the original screens */
  const { esc, ic, toast } = A, $ = (s, r = document) => r.querySelector(s);
  const PH = /^User(\s\d{3,4})?$/;                              /* server placeholder name for brand-new accounts */
  const pick = (o, ks) => { for (const k of ks) if (o && o[k] != null && String(o[k]).trim() !== '') return o[k] };
  const ini = s => (String(s || '?').trim().match(/[\p{L}\p{N}]/u) || ['?'])[0].toUpperCase();
  const uname = () => { const n = (A.U && A.U.name) || ''; return PH.test(n) ? '' : n };const logoOf = b => { 
  const u = pick(b, ['logoUrl', 'logo', 'businessLogo']);
  return typeof u === 'string' && (/^https:\/\/[^\s"'<>]+$/i.test(u) || /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/i.test(u)) ? u : ''; };
  const bname = b => pick(b, ['businessName']) || 'Business';
  const plural = n => `${n} business${n === 1 ? '' : 'es'}`;
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  /* ============================== COMPANY SELECTION ============================== */
  let SQ = '';                                                  /* search text (survives a re-render of the same screen) */
  const hay = b => [pick(b, ['businessName']), pick(b, ['ownerName']), pick(b, ['gstNumber', 'gstin']), pick(b, ['businessType']), pick(b, ['businessCategory']), pick(b, ['phone1']), pick(b, ['city'])].filter(Boolean).join(' ').toLowerCase();
  function card(b, cur) {
    const n = bname(b), lg = logoOf(b), own = pick(b, ['ownerName']), gst = pick(b, ['gstNumber', 'gstin']), m = [pick(b, ['businessType']), pick(b, ['businessCategory'])].filter(Boolean), role = Live.roleOf(b), on = b.id === cur;
    return `<button type="button" class="bz-card${on ? ' cur' : ''}" data-lsel="${esc(b.id)}" aria-label="Open ${esc(n)}"${on ? ' aria-current="true"' : ''}>
 <span class="bz-av"><b>${esc(ini(n))}</b>${lg ? `<img class="bz-img" src="${esc(lg)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}</span>
 <span class="bz-info"><span class="bz-nm">${esc(n)}</span>${m.length ? `<span class="bz-meta">${m.map(esc).join(' · ')}</span>` : ''}
 ${own || gst ? `<span class="bz-facts">${own ? `<span>${ic('user')}${esc(own)}</span>` : ''}${gst ? `<span>${ic('receipt')}GSTIN ${esc(gst)}</span>` : ''}</span>` : ''}
 <span class="bz-tags"><i class="bz-tag${role === 'Owner' ? ' own' : ''}">${esc(role)}</i>${on ? '<i class="bz-tag cur">Current</i>' : ''}</span></span>
 <span class="bz-go" aria-hidden="true">${ic(on ? 'check' : 'chevron-right')}</span></button>`
  }
  const newCard = () => `<button type="button" class="bz-card new" data-go="/businesses/new"><span class="bz-av plus">${ic('plus')}</span><span class="bz-info"><span class="bz-nm">Create New Business</span><span class="bz-meta">Start fresh with a new business</span></span><span class="bz-go" aria-hidden="true">${ic('chevron-right')}</span></button>`;
  function listHtml(q) {
    const all = Live.businesses(), cur = Live.bizId(), t = String(q || '').trim().toLowerCase(), l = t ? all.filter(b => hay(b).includes(t)) : all;
    if (!l.length) return `<div class="bz-empty" role="status">${ic('search')}<b>No business matches “${esc(String(q).trim())}”</b><span>Check the spelling, or create a new business.</span></div>` + newCard();
    return l.map(b => card(b, cur)).join('') + newCard()
  }
  const countText = q => { const n = Live.businessCount(), t = String(q || '').trim().toLowerCase(), k = t ? Live.businesses().filter(b => hay(b).includes(t)).length : n; return t ? `${k} of ${plural(n)}` : plural(n) };
  const phoneMask = () => A.U && A.U.phone ? Auth.mask(Auth.normalizePhone(A.U.phone)) : '';
  const topbar = right => `<header class="bz-top"><a class="bz-logo" href="/" aria-label="Joyn"><img src="assets/logo.png" alt="Joyn" width="71" height="30"></a>${right}</header>`;
  const userChip = () => { const n = uname(), p = phoneMask(); return `<div class="bz-user"><span class="bz-uav" aria-hidden="true">${JoynAvatars.person(A.U || {name:n})}</span><span class="bz-un"><b>${esc(n || 'Signed in')}</b>${p ? `<small>${esc(p)}</small>` : ''}</span><button type="button" class="b sm" data-act="out">${ic('log-out')}<span>Log out</span></button></div>` };
  function select() {
    const nm = uname().split(/\s+/)[0], hasCur = !!Live.bizId();
    return `<div class="bz">${topbar(userChip())}<main class="bz-main" id="main">
 <p class="bz-kick">Welcome${nm ? ', ' + esc(nm) : ''}</p><h1 class="bz-h">Select Your Business</h1><p class="bz-sub">Choose a business to continue, or create a new one.</p>
 <div class="bz-tools"><label class="bz-search">${ic('search')}<span class="sr">Search businesses</span><input id="bz_q" type="search" placeholder="Search businesses" autocomplete="off" value="${esc(SQ)}"></label>
 <button type="button" class="b dk bz-create" data-go="/businesses/new">${ic('plus')}Create New Business</button>
 <button type="button" class="b bz-rf" data-act="bzrefresh" aria-label="Refresh business list" title="Refresh">${ic('refresh-cw')}</button></div>
 <p class="bz-count" id="bz_c" aria-live="polite">${countText(SQ)}</p>
 <div class="bz-grid" id="bz_l">${listHtml(SQ)}</div>
 ${hasCur ? `<p class="bz-back"><a href="#/">${ic('arrow-left')}Back to dashboard</a></p>` : ''}</main>
 <div class="bz-bar"><button type="button" class="b dk" data-go="/businesses/new">${ic('plus')}Create New Business</button></div></div>`
  }

  /* ============================== CREATE NEW BUSINESS (Android "Set up your business") ==============================
     REFERENCE = Android BusinessSetupBottomSheet (decompiled from the APK with Blutter, Dart 3.12):
       title "Set up your business" / subtitle "Tell us about your business"
       fields, in this order:  Name (optional, "Enter your name")  ·  Business Name * ("Enter your business name")  ·  Email (optional, "Enter your email address", email keyboard)
       buttons: "Save & Continue" (only check: business name not empty, else "Business name is required")  ·  "Skip for Now" (no check, nothing saved)
       fields start EMPTY; no phone / type / category / GST / address / description in this flow (those exist only in Android's Business Profile screen).
     WEB-ONLY ADDITIONS, forced by the verified web contract (POST /business = { businessName, ownerName, phone1 }):
       phone1 is the signed-in phone number (Android never asks for it here); a blank Name falls back to the account's real display name, and is asked for only when there is none.
     Email is shown like the app but stays switched off until the backend confirms it (add "email" to BUSINESS_CREATE.sendFields in js/config.js). */
  const CB = C.BUSINESS_CREATE || {}, ONB = C.ONBOARDING || {}, EMAILKEY = ONB.emailField || 'email';
  const SEND = new Set(Array.isArray(CB.sendFields) ? CB.sendFields : ['businessName', 'ownerName', 'phone1']); if (ONB.emailField) SEND.add(ONB.emailField);
  const VERIFIED = ['businessName', 'ownerName', 'phone1'];
  const F = [
    { k: 'ownerName', l: 'Name', ph: 'Enter your name', t: 'text', api: 'ownerName', ac: 'name', i: 'user' },
    { k: 'businessName', l: 'Business Name', ph: 'Enter your business name', t: 'text', req: 1, api: 'businessName', ac: 'organization', i: 'store' },
    { k: 'email', l: 'Email', ph: 'Enter your email address', t: 'email', api: EMAILKEY, ac: 'email', i: 'mail', why: 'Add "email" to BUSINESS_CREATE.sendFields in js/config.js to save it.' }];
  const on = f => VERIFIED.includes(f.api) || SEND.has(f.api);
  const DK = 'joyn:onb:new';                                                       /* in-tab form draft only (cleared on logout: prefix joyn:onb) */
  const acctEmail = () => { try { return String(((Api && Api.storedUser && Api.storedUser()) || {}).email || '') } catch (e) { return '' } };
  /* pre-fill from the signed-in account (Google gives email + name); never overwrites what the user typed */
  function prefill(x) {
    try {
      const u = (Api && Api.storedUser && Api.storedUser()) || {};
      if (!x.email && u.email) x.email = String(u.email);
      if (!x.ownerName && u.fullName && !/^(User \d{4}|Google User)$/.test(u.fullName)) x.ownerName = String(u.fullName)
    } catch (e) { } return x
  }
  const draftGet = () => { try { return JSON.parse(sessionStorage.getItem(DK)) || {} } catch (e) { return {} } }, draftSet = d => { try { sessionStorage.setItem(DK, JSON.stringify(d)) } catch (e) { } }, draftClear = () => { try { sessionStorage.removeItem(DK) } catch (e) { } };
  const authPhone = () => Auth.normalizePhone(A.U && A.U.phone);
  function field(f, d) {
    const id = 'bf_' + f.k, en = on(f), v = d[f.k] != null ? d[f.k] : '',
    chip = en ? '' : `<span class="bz-chip" title="${esc(f.why)}">Not saved yet</span>`;
    return `<div class="bz-f"><label class="lab${f.req ? ' req' : ''}" for="${id}">${esc(f.l)}${chip}</label>
 <div class="bz-in${en ? '' : ' off'}"><span class="bz-ic" aria-hidden="true">${ic(f.i)}</span><input id="${id}" name="${f.k}" type="${f.t}" value="${esc(v)}" placeholder="${esc(f.ph)}" autocomplete="${f.ac}" autocapitalize="none" enterkeyhint="${f === F[F.length - 1] ? 'done' : 'next'}"${en ? '' : ' disabled'} aria-describedby="${id}_e"${f.req ? ' aria-required="true"' : ''}>
 <button type="button" class="bz-x" data-bzx="${f.k}" aria-label="Clear ${esc(f.l)}" tabindex="-1"${v ? '' : ' hidden'}>${ic('x')}</button></div><div class="fe" id="${id}_e"></div></div>`
  }
  function create() {
    const first = !Live.businessCount(), d = prefill(draftGet()), emailOff = !on(F[2]);
    return `<div class="bz bz-cr">${topbar(first ? userChip() : `<a class="b sm" href="#/businesses">${ic('arrow-left')}<span>All businesses</span></a>`)}<main class="bz-main" id="main"><div class="bz-sheet">
 <h1 class="bz-h" id="bz_t">Set up your business</h1><p class="bz-sub">Tell us about your business</p>
 ${emailOff ? `<div class="bz-banner" role="note">${ic('info')}<div><b>Email isn’t saved yet.</b> When a business is created, the Joyn server confirms only the business name, owner name and phone. Email is shown as in the app and is switched on once the backend confirms it.</div></div>` : ''}
 <form id="bzf" novalidate autocomplete="on" aria-labelledby="bz_t">${F.map(f => field(f, d)).join('')}
 <div class="bz-alert" id="bz_err" role="alert" hidden></div>
 <button class="b dk bz-save" id="bz_go" type="submit"><span class="bz-sp" aria-hidden="true"></span><span class="bl">Save &amp; Continue</span></button>
 ${first ? '' : '<button type="button" class="bz-skip" data-act="bzskip">Skip for Now</button>'}</form></div>
 ${first ? `<p class="bz-foot">Already part of a team? <button type="button" class="b sm" data-act="bzcheck">Check again</button></p>` : ''}</main></div>`
  }
  /* ---- validation: Android checks ONLY that the business name is not empty ---- */
  const MAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;
  function validate(v, ctx) {
    const e = {}; ctx = ctx || {};
    if (!v.businessName) e.businessName = 'Business name is required';                                      /* exact Android snackbar text */
    if (!v.ownerName && !ctx.owner) e.ownerName = 'Please enter your name';                                    /* web-only: the verified contract needs an ownerName */
    if (v.email && SEND.has(EMAILKEY) && !MAIL_RE.test(v.email)) e.email = 'Enter a valid email address';       /* web-only safety net; only relevant once email is sent */
    return e
  }
  function read(f) { const o = {}; F.forEach(x => { const el = f.elements.namedItem(x.k); if (el && !el.disabled) o[x.k] = String(el.value == null ? '' : el.value).trim().replace(/[ \t]+/g, ' ') }); return o }
  /* ---- request body: verified fields always; email ONLY if listed in BUSINESS_CREATE.sendFields ---- */
  function payload(v, ctx) {
    const b = {}, put = (k, x) => { if (x !== '' && x != null && (VERIFIED.includes(k) || SEND.has(k))) b[k] = x }; ctx = ctx || {};
    put('businessName', v.businessName); put('ownerName', v.ownerName || ctx.owner || ''); put('phone1', ctx.phone || ''); put(EMAILKEY, v.email); return b
  }
  /* ---- identify the new business BY ID ---- */
  async function fetchList() { const d = await Api.request('/business/my-businesses', { business: false }); return (Array.isArray(d && d.businesses) ? d.businesses : []).filter(b => b && typeof b.id === 'string' && b.id) }
  const idFrom = d => { const c = [d && d.business && d.business.id, d && d.businessId, d && d.data && d.data.business && d.data.business.id, d && d.data && d.data.businessId, d && d.data && d.data.id, d && d.id]; return c.find(x => typeof x === 'string' && x) || '' };
  function resolveNew(list, before, hint, name) {
    const fresh = list.filter(b => !before.has(b.id));           /* only ids that did not exist before the request can be "the new one" */
    if (hint && fresh.some(b => b.id === hint)) return { id: hint };
    if (fresh.length === 1) return { id: fresh[0].id };
    if (fresh.length > 1) { const m = fresh.filter(b => pick(b, ['businessName']) === name); return m.length === 1 ? { id: m[0].id } : { ambiguous: true } }     /* name is only a tie-break among NEW ids */
    return {}
  }
  const NK = k => String(k == null ? '' : k).replace(/\s+/g, '').toLowerCase();
  const LBL = { email: 'Email' };
  function unconfirmed(b, sent) { const miss = []; Object.keys(sent).forEach(k => { if (VERIFIED.includes(k)) return; const lab = LBL[k] || k; if (!b || !(k in b) || NK(b[k]) !== NK(sent[k])) miss.push(lab) }); return miss }
  /* ---- submit ---- */
  const msgFor = e => {
    if (!e) return 'We could not create the business. Please try again.';
    if (e.checkedNone) return 'We couldn’t reach the server reliably. We checked your account and no new business was created, so it is safe to try again.';
    if (e.unknown) return 'We couldn’t confirm whether your business was created. Press Save & Continue again: we check your account first, so it will not be created twice.';
    if (e.kind === 'network') return 'Could not reach the server. Check your connection and try again.'; if (e.kind === 'timeout') return 'The server took too long to respond. Please try again.';
    if (e.kind === 'rate_limit') return e.retryAfter ? `Too many attempts. Try again in ${Math.ceil(e.retryAfter)}s.` : 'Too many attempts. Please wait and try again.';
    if (e.kind === 'server') return 'Something went wrong on our side. Please try again in a moment.'; if (e.kind === 'forbidden') return 'You are not allowed to create a business with this account.';
    if (e.kind === 'contract') return 'The server accepted the request, but no new business appeared on your account. It may not allow more than one business per account. Nothing was created.';
    if (e.kind === 'phone') return 'We couldn’t read your phone number. Please sign in again.';
    if (e.kind === 'http' && e.message && e.message.length <= 160) return e.message; return 'We could not create the business. Please try again.'
  };
  let busy = false, attempt = null;                                                   /* attempt = {before:Set,name,sent,uncertain} of the last request */
  function setBusy(on_) { const b = $('#bz_go'), f = $('#bzf'); if (!b) return; b.disabled = on_; b.classList.toggle('loading', on_); b.querySelector('.bl').textContent = on_ ? 'Saving…' : 'Save & Continue'; if (f) f.setAttribute('aria-busy', on_) }
  function showErr(m) { const a = $('#bz_err'); if (!a) return; a.textContent = m || ''; a.hidden = !m }
  function showFieldErrors(er) { F.forEach(f => { const el = $('#bf_' + f.k), m = $('#bf_' + f.k + '_e'); if (!el || !m) return; el.setAttribute('aria-invalid', !!er[f.k]); m.textContent = er[f.k] || '' }) }
  async function finish(list, id, sent) {
    attempt = null; draftClear(); const b = list.find(x => x.id === id), miss = unconfirmed(b, sent), u = A.U;
    if (u && (!u.name || PH.test(u.name)) && sent.ownerName) { Api.patchUser({ fullName: sent.ownerName }); u.name = sent.ownerName }
    if (!Live.adopt(list, id)) { history.replaceState(null, '', '#/businesses'); A.route(); return }
    toast(miss.length ? `Business created. The server did not confirm: ${miss.join(', ')}.` : 'Business created.')
  }
  async function submit(ev) {
    ev.preventDefault(); if (busy) return; const f = ev.target, v = read(f), ctx = { owner: uname(), phone: authPhone() }, er = validate(v, ctx); showFieldErrors(er); showErr('');
    const bad = F.find(x => er[x.k]); if (bad) { const el = $('#bf_' + bad.k); el && el.focus(); return }
    if (!ctx.phone && !acctEmail()) { showErr(msgFor({ kind: 'phone' })); return }   /* Google accounts have no phone: the server only needs the business name */
    busy = true; setBusy(true);
    try {
      let before;
      if (attempt && attempt.uncertain) {                                              /* a previous request ended with an UNKNOWN outcome: look before sending anything */
        const l = await fetchList(), r = resolveNew(l, attempt.before, '', attempt.name);
        if (r.id) { await finish(l, r.id, attempt.sent); return }
        if (r.ambiguous) { attempt = null; history.replaceState(null, '', '#/businesses'); toast('A new business appeared on your account. Choose it from the list.'); A.route(); return }
        attempt = null; before = new Set(l.map(b => b.id))
      }
      else before = new Set((await fetchList()).map(b => b.id));
      const body = payload(v, ctx); attempt = { before, name: v.businessName, sent: body, uncertain: false }; let resp;
      try { resp = await Api.request('/business', { method: 'POST', body, business: false, timeout: 20000 }) }
      catch (e) {
        if (['network', 'timeout', 'server'].includes(e.kind)) {
          attempt.uncertain = true;                    /* outcome unknown: reconcile, never blindly resend */
          let l; try { l = await fetchList() } catch (_) { e.unknown = true; throw e }
          const r = resolveNew(l, before, '', v.businessName); if (r.id) { await finish(l, r.id, body); return }
          if (r.ambiguous) { attempt = null; history.replaceState(null, '', '#/businesses'); toast('A new business appeared on your account. Choose it from the list.'); A.route(); return }
          attempt.uncertain = false; e.checkedNone = true; throw e
        }
        attempt = null; throw e
      }                                                       /* 4xx/403/429: the server refused; nothing was created */
      const hint = idFrom(resp); let l = await fetchList(), r = resolveNew(l, before, hint, v.businessName);
      if (!r.id && !r.ambiguous) { await sleep(1200); l = await fetchList(); r = resolveNew(l, before, hint, v.businessName) }   /* tolerate a short replication delay */
      if (r.id) { await finish(l, r.id, body); return }
      if (r.ambiguous) { attempt = null; history.replaceState(null, '', '#/businesses'); toast('A new business appeared on your account. Choose it from the list.'); A.route(); return }
      attempt = null; throw new Api.ApiError('contract', 'Business not visible after creation')
    }
    catch (e) { if (e && e.kind === 'unauthorized') return; showErr(msgFor(e)); const a = $('#bz_err'); a && a.scrollIntoView({ block: 'center', behavior: 'smooth' }) }
    finally { busy = false; setBusy(false) }
  }

  /* ============================== HEADER BUSINESS SWITCHER ============================== */
  const switcher = v => `<div class="bsw-w" data-bsw="${v}"><button type="button" class="bsw" data-bsw-btn aria-haspopup="dialog" aria-expanded="false" title="Switch business"><span class="bsw-i">${ic('store')}</span><span class="bsw-n"><small>Business</small><b>${esc(Live.bizName())}</b></span>${ic('chevrons-up-down')}</button></div>`;
  const popRows = q => {
    const all = Live.businesses(), cur = Live.bizId(), t = String(q || '').trim().toLowerCase(), l = t ? all.filter(b => hay(b).includes(t)) : all;
    return l.length ? l.map(b => { const on_ = b.id === cur; return `<button type="button" role="menuitemradio" aria-checked="${on_}" class="bsp-r${on_ ? ' on' : ''}" data-lsel="${esc(b.id)}"><span class="bz-av sm"><b>${esc(ini(bname(b)))}</b>${logoOf(b) ? `<img class="bz-img" src="${esc(logoOf(b))}" alt="" referrerpolicy="no-referrer">` : ''}</span><span class="bsp-t"><b>${esc(bname(b))}</b><small>${esc(Live.roleOf(b))}</small></span>${on_ ? ic('check') : ''}</button>` }).join('') : '<p class="bsp-e">No business matches.</p>'
  };
  function popHtml() { const n = Live.businessCount(); return `<div class="bsp-h"><b>Switch business</b><small id="bsp_c">${plural(n)}</small></div>${n > 6 ? `<label class="bsp-s">${ic('search')}<input type="search" data-bsp-q placeholder="Search businesses" aria-label="Search businesses" autocomplete="off"></label>` : ''}<div class="bsp-l" role="menu" id="bsp_l">${popRows('')}</div><div class="bsp-f"><button type="button" data-go="/businesses/new">${ic('plus')}Create new business</button><button type="button" data-go="/businesses">${ic('layout-grid')}All businesses</button></div>` }
  function closePop(focusBtn) { const p = $('.bsp'); if (!p) return; const w = p.parentElement, b = w && $('[data-bsw-btn]', w); p.remove(); if (b) { b.setAttribute('aria-expanded', 'false'); if (focusBtn) b.focus() } }
  function openPop(w) {
    closePop(); const b = $('[data-bsw-btn]', w), p = document.createElement('div'); p.className = 'bsp'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Switch business'); p.innerHTML = popHtml(); w.appendChild(p); b.setAttribute('aria-expanded', 'true'); A.icons();
    const cur = $('.bsp-r.on', p) || $('.bsp-r', p); cur && cur.focus();
    Live.refreshList().then(l => { if (l && p.isConnected) { const q = $('[data-bsp-q]', p); $('#bsp_l', p).innerHTML = popRows(q ? q.value : ''); const c = $('#bsp_c', p); if (c) c.textContent = plural(Live.businessCount()); A.icons() } }).catch(() => { })
  }   /* permissions/membership are re-read from the server each time it opens */
  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-bsw-btn]');
    if (btn) { const w = btn.closest('.bsw-w'); if ($('.bsp', w)) closePop(true); else openPop(w); return }
    if (!e.target.closest('.bsp')) closePop()
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && $('.bsp')) { closePop(true); return }
    const p = e.target.closest && e.target.closest('.bsp'); if (!p || !(e.key === 'ArrowDown' || e.key === 'ArrowUp')) return;
    const it = [...p.querySelectorAll('.bsp-r,.bsp-f button')], i = it.indexOf(document.activeElement); e.preventDefault(); it[(i + (e.key === 'ArrowDown' ? 1 : -1) + it.length) % it.length].focus()
  });

  /* ============================== WIRING (delegated, no duplicates of live.js / app.js handlers) ============================== */
  document.addEventListener('submit', e => { if (e.target.id === 'bzf') submit(e) });
  let lastFocus = null;
  document.addEventListener('focusin', e => { const t = e.target; if (t && t.form && t.form.id === 'bzf') lastFocus = { n: t.name } });
  const syncX = t => { const x = t.parentElement && t.parentElement.querySelector('.bz-x'); if (x) x.hidden = !t.value };
  document.addEventListener('input', e => {
    const t = e.target, id = t.id;
    if (id === 'bz_q') { SQ = t.value; $('#bz_l').innerHTML = listHtml(SQ); $('#bz_c').textContent = countText(SQ); A.icons(); return }
    if (t.hasAttribute && t.hasAttribute('data-bsp-q')) { $('#bsp_l').innerHTML = popRows(t.value); A.icons(); return }
    const f = t.form; if (!f || f.id !== 'bzf') return;
    syncX(t); t.setAttribute('aria-invalid', 'false'); const m = $('#' + t.id + '_e'); if (m) m.textContent = ''; showErr('');
    const d = {}; F.forEach(x => { const el = f.elements.namedItem(x.k); if (el && !el.disabled) d[x.k] = el.value }); draftSet(d)
  });
  /* Android: the inline clear button, and Enter = next field (Name -> Business Name -> Email -> Save) */
  document.addEventListener('click', e => { const x = e.target.closest && e.target.closest('[data-bzx]'); if (!x) return; const el = $('#bf_' + x.dataset.bzx); if (el) { el.value = ''; el.focus(); el.dispatchEvent(new Event('input', { bubbles: true })) } });
  document.addEventListener('keydown', e => {
    const t = e.target; if (e.key !== 'Enter' || !t.form || t.form.id !== 'bzf' || t.tagName !== 'INPUT') return;
    const els = F.map(x => t.form.elements.namedItem(x.k)).filter(el => el && !el.disabled), i = els.indexOf(t);
    if (i >= 0 && i < els.length - 1) { e.preventDefault(); els[i + 1].focus() }
  });                     /* on the last enabled field Enter submits natively */
  document.addEventListener('error', e => { const t = e.target; if (t && t.classList && t.classList.contains('bz-img')) t.remove() }, true);   /* broken logo -> keep the initial */
  A.ACT.bzskip = () => { draftClear(); location.hash = '#/businesses' };   /* Android "Skip for Now": nothing saved */
  A.ACT.bzrefresh = () => { const r = A.ACT.liverefreshlist && A.ACT.liverefreshlist(); Promise.resolve(r).then(() => toast('List updated.')) };
  A.ACT.bzcheck = async () => { const l = await Live.refreshList(); if (l && l.length) { history.replaceState(null, '', '#/businesses'); A.route() } else if (l) toast('No business is linked to this number yet.', 1); else toast('Could not check right now. Try again.', 1) };
  A.after.push(() => {
    if ($('#bzf') && lastFocus && lastFocus.n) { const el = $('#bzf').elements.namedItem(lastFocus.n); if (el && !el.disabled) { el.focus({ preventScroll: true }) } }   /* keep typing after an unrelated re-render */
    if (!$('#bzf')) lastFocus = null
  });
  window.JoynBusiness = { select, create, switcher, _test: { validate, payload, resolveNew, idFrom, unconfirmed, msgFor, SEND, MAIL_RE } };
})();
