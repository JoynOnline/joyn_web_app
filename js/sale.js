/* ============================================================================
   JOYN — SALE FORM MODULE (live mode only). New Sale / Edit Sale, built to mirror the Android Add-Sale-Order screen and the
   existing Purchase form (hero header, order card, customer card with Cash/Credit toggle, item cards, Quick Add, "Add Item" dialog
   with One Time Item / Tax / Totals & Taxes, Payment Summary, More Details, T&C sheet, settings, scan).
   - All requests go through JoynApi.request. Invoice number, stock and customer balance are applied by the server.
   - Own data-sa / data-sf / data-sl attributes so it can never clash with the Purchase module's global handlers.
   - List / Details / Share / Delete stay in live-modules.js (window.JoynSales is the bridge for cache refresh).
   ========================================================================== */
(() => {
  "use strict";
  const A = window.JoynApp,
    Api = window.JoynApi,
    Live = window.JoynLive;
  if (!A || !A.LIVE || !Api || !Live) return;
  const { esc, ic, emptyS, toast, go, dlg, ask } = A,
    C = window.JOYN || {},
    CUR = C.CURRENCY || "₹",
    $ = (s, r = document) => r.querySelector(s),
    $id = (i) => document.getElementById(i);
  const num = (v) => {
      const n = typeof v === "string" ? parseFloat(v) : v;
      return Number.isFinite(n) ? n : null;
    },
    r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
  const gstOf = (i) => num(i.gstRate ?? i.taxRatePercent ?? i.taxRate) || 0;
  const R = (v) =>
    CUR +
    Number(v || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  const ymd = (v) => String(v || "").slice(0, 10),
    dmy = (s) => {
      const m = String(s || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
      return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
    };
  const today = () => {
    const d = new Date();
    return (
      d.getFullYear() +
      "-" +
      String(d.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(d.getDate()).padStart(2, "0")
    );
  };
  const pick = (o, ks) => {
    for (const k of ks) if (o && o[k] != null) return o[k];
  };
  const onPage = () => /^#\/sales\/(new|edit)/.test(location.hash),
    again = () => {
      if (onPage()) A.route();
    };
  const TAXR = [0, 0.25, 3, 5, 12, 18, 28, 40],
    PAYT = ["Cash", "Cheque", "Card", "Bank Transfer"],
    TERM_PRESETS = [
      "1. Goods once sold will not be taken back or exchanged.",
      "2. Payment due within 15 days of invoice date.",
      "3. Subject to local jurisdiction.",
    ];
  const STATES = [
    "Andaman and Nicobar Islands",
    "Andhra Pradesh",
    "Arunachal Pradesh",
    "Assam",
    "Bihar",
    "Chandigarh",
    "Chhattisgarh",
    "Dadra and Nagar Haveli and Daman and Diu",
    "Delhi",
    "Goa",
    "Gujarat",
    "Haryana",
    "Himachal Pradesh",
    "Jammu and Kashmir",
    "Jharkhand",
    "Karnataka",
    "Kerala",
    "Ladakh",
    "Lakshadweep",
    "Madhya Pradesh",
    "Maharashtra",
    "Manipur",
    "Meghalaya",
    "Mizoram",
    "Nagaland",
    "Odisha",
    "Puducherry",
    "Punjab",
    "Rajasthan",
    "Sikkim",
    "Tamil Nadu",
    "Telangana",
    "Tripura",
    "Uttar Pradesh",
    "Uttarakhand",
    "West Bengal",
  ];
  function apiMsg(e) {
    if (!e || !e.kind) return "Something went wrong. Please try again.";
    if (e.kind === "forbidden") return "You do not have permission to do this.";
    if (e.kind === "network")
      return "Could not reach the server. Check your connection and try again.";
    if (e.kind === "timeout")
      return "The server took too long to respond. Please try again.";
    if (e.kind === "rate_limit")
      return "Too many requests. Please wait and try again.";
    if (e.kind === "server")
      return "Something went wrong on our side. Please try again in a moment.";
    if (e.kind === "no_business") return "Select a business first.";
    if (
      e.status === 405 ||
      e.status === 501 ||
      (e.status === 404 && /route/i.test(e.message || ""))
    )
      return "This server does not support this action yet. Deploy the updated API (sales edit / invoice number).";
    return e.message && e.message.length < 160
      ? e.message
      : "The server rejected this request. Please check the details.";
  }

  /* ---------------- data (per business, cleared on switch) ---------------- */
  const D = {
    orders: null,
    norm: null,
    items: null,
    parties: null,
    next: null,
    err: {},
    busy: {},
  };
  let FORM = null;
  let resumeAddItem = false;
  const reset = () => {
    D.orders = D.norm = D.items = D.parties = D.next = null;
    D.err = {};
    D.busy = {};
    FORM = null;
    resumeAddItem = false;
  };
  Live.onReset(reset);
  const SRC = {
    orders: () => Api.request("/sales/orders"),
    items: () => Api.request("/items"),
    parties: () => Api.request("/parties"),
  };
  const KEY = {
    orders: ["orders", "sales", "invoices"],
    items: ["items"],
    parties: ["parties"],
  };
  const rowsOf = (d, ks) => {
    if (!d) return [];
    for (const k of ks) if (Array.isArray(d[k])) return d[k];
    if (Array.isArray(d.data)) return d.data;
    if (d.data && typeof d.data === "object")
      for (const k of ks) if (Array.isArray(d.data[k])) return d.data[k];
    return [];
  };
  function load(k, force) {
    if (D.busy[k] || (!force && (D[k] || D.err[k]))) return;
    D.busy[k] = true;
    D.err[k] = null;
    const my = Api.epoch();
    SRC[k]()
      .then(
        (d) => {
          if (my !== Api.epoch()) return;
          D[k] = rowsOf(d, KEY[k]);
          if (k === "orders") D.norm = D.orders.map(nOrder);
        },
        (e) => {
          if (e.kind === "stale" || my !== Api.epoch()) return;
          D.err[k] = e;
        },
      )
      .finally(() => {
        if (my === Api.epoch()) {
          D.busy[k] = false;
          again();
        }
      });
  }
  const retry = (k) => {
    D.err[k] = null;
    D[k] = null;
    load(k, true);
    again();
  };
  const isCust = (p) => !/supp|vend/i.test(p.partyType || "");
  const partyById = (id) =>
    (D.parties || []).find((p) => String(p.id) === String(id));

  /* ---------------- model: tolerant of web-written and Android-written item JSON ---------------- */
  const jparse = (s) => {
    try {
      return JSON.parse(s);
    } catch (e) {
      return [];
    }
  };
  function nLine(l) {
    const dt = String(l.discountType || "").toLowerCase(),
      isPct = /^(pct|percent)/.test(dt),
      disc = isPct
        ? (num(l.discountPercent) ?? num(l.discount) ?? 0)
        : (num(l.discountAmount) ?? num(l.discount) ?? 0);
    const incl =
      l.taxInclusive === true ||
      l.taxInclusive === 1 ||
      l.isTaxInclusive === true ||
      l.taxMode === "incl";
    return {
      itemId: l.itemId || l.id || "",
      name: l.itemName || l.name || "Item",
      category: l.category || l.categoryName || "",
      unit: l.unit || "",
      hsn: l.hsnSac || l.hsn || "",
      qty: num(l.quantity ?? l.qty) || 0,
      price: num(l.unitPrice ?? l.price ?? l.sellingPrice ?? l.salePrice) || 0,
      disc,
      discType: isPct ? "pct" : "amt",
      rate: num(l.taxRate ?? l.gstRate ?? l.taxRatePercent) || 0,
      amount: num(l.amount ?? l.total ?? l.totalPrice),
      taxMode: incl ? "incl" : "excl",
      oneTime: !!(l.isOneTime || l.isOneTimeItem || l.oneTime),
    };
  }
  function nOrder(r) {
    const it = Array.isArray(r.items)
      ? r.items
      : typeof r.items === "string"
        ? jparse(r.items)
        : [];
    return {
      id: r.id,
      businessId: r.businessId || "",
      no: num(pick(r, ["invoiceNo", "invoiceNumber", "number"])),
      date: ymd(pick(r, ["date", "createdAt"])),
      partyId: r.partyId || "",
      party: r.customerName || "",
      phone: r.customerPhone || "",
      oneTime: !!r.isOneTimeCustomer,
      lines: it.map(nLine),
      total: num(r.totalAmount) || 0,
      rec: num(r.receivedAmount) || 0,
      payMode: r.paymentMode || "Cash",
      payType: r.paymentType || "Cash",
      state: r.stateOfSupply || "",
      note: r.description || "",
      terms: r.termsAndConditions || "",
    };
  }
  /* Calculation: amount = qty x price; discount in % (or ₹) of that; tax on the discounted value. Excl. = tax added; Incl. = tax carved out of the price. */
  function calcLine(l, mode) {
    mode = l.taxMode || mode;
    const q = num(l.qty) || 0,
      p = num(l.price) || 0,
      rate = num(l.rate) || 0,
      d = num(l.disc) || 0,
      base = r2(q * p),
      disc =
        l.discType === "pct"
          ? r2((base * Math.min(Math.max(d, 0), 100)) / 100)
          : Math.min(Math.max(r2(d), 0), base),
      net = r2(base - disc);
    let taxable, tax, total;
    if (mode === "incl") {
      taxable = r2(net / (1 + rate / 100));
      tax = r2(net - taxable);
      total = net;
    } else {
      taxable = net;
      tax = r2((net * rate) / 100);
      total = r2(net + tax);
    }
    return { base, disc, net, taxable, tax, total };
  }
  function calcAll(lines, mode) {
    const rows = lines.map((l) => calcLine(l, mode)),
      s = (f) => r2(rows.reduce((a, x) => a + x[f], 0));
    return {
      rows,
      sub: s("base"),
      disc: s("disc"),
      taxable: s("taxable"),
      tax: s("tax"),
      total: s("total"),
      qty: lines.reduce((a, l) => a + (num(l.qty) || 0), 0),
    };
  }
  const nextNo = () =>
    D.next != null
      ? D.next
      : D.norm
        ? Math.max(1000, ...D.norm.map((o) => o.no || 0)) + 1
        : null;

  /* ---------------- preferences (Android settings gear; per device) ---------------- */
  const PK = "joyn:sa:prefs",
    PD = {
      showState: true,
      showNotes: true,
      showTerms: true,
      quickAdd: true,
      taxMode: "excl",
      payType: "Cash",
    };
  const prefs = () => {
    try {
      return Object.assign(
        {},
        PD,
        JSON.parse(localStorage.getItem(PK) || "{}"),
      );
    } catch (e) {
      return { ...PD };
    }
  };
  const savePrefs = (p) => {
    try {
      localStorage.setItem(PK, JSON.stringify(p));
    } catch (e) {}
  };

  /* =============================== FORM =============================== */
  const newForm = () => {
    const P = prefs();
    return {
      mode: "new",
      id: "",
      invNo: null,
      invCustom: false,
      date: today(),
      partyId: "",
      oneTime: false,
      name: "",
      phone: "",
      pmode: "Cash",
      taxMode: P.taxMode,
      lines: [],
      recOn: true,
      rec: "",
      recTouched: false,
      totOv: null,
      payType: P.payType,
      state: "",
      note: "",
      terms: "",
      files: [],
      saving: false,
      err: "",
      dirty: false,
      bizId: Api.businessId(),
      loaded: true,
      loadErr: null,
    };
  };
  const curNo = (F) => (F.invNo != null ? F.invNo : nextNo());
  const T = () => {
      const t = calcAll(FORM.lines, FORM.taxMode);
      t.auto = t.total;
      if (FORM.totOv != null && FORM.totOv !== "") {
        const v = num(FORM.totOv);
        if (v != null && v >= 0) t.total = r2(v);
      }
      return t;
    },
    recVal = (t) =>
      FORM.recOn ? (FORM.recTouched ? num(FORM.rec) || 0 : t.total) : 0;
  const pct = () =>
    (FORM.partyId || (FORM.oneTime && FORM.name.trim()) ? 50 : 0) +
    (FORM.lines.length ? 50 : 0);
  function ring(p) {
    const r = 22,
      c = 2 * Math.PI * r;
    return `<svg class="pu-ring" viewBox="0 0 56 56" role="img" aria-label="Form ${p}% complete"><circle cx="28" cy="28" r="${r}" fill="none" stroke="#ffffff33" stroke-width="4"/><circle cx="28" cy="28" r="${r}" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p / 100)}" transform="rotate(-90 28 28)"/><text x="28" y="32" text-anchor="middle" font-size="12" font-weight="800" fill="#fff">${p}%</text></svg>`;
  }
  const stockOf = (l) => {
    const it = (D.items || []).find((z) => String(z.id) === String(l.itemId));
    if (!it || l.oneTime) return null;
    const s = num(it.stockQuantity ?? it.stock);
    return s == null ? null : s + (num(l.old) || 0);
  };
  const SEC = {
    top() {
      const t = T(),
        rec = recVal(t),
        ed = FORM.mode === "edit";
      return `<div class="pu-hrow"><button class="ib" data-sa="back" aria-label="Back">${ic("arrow-left")}</button><div class="pu-hbtn"><button class="ib" data-sa="scan" aria-label="Scan item barcode">${ic("scan-barcode")}</button><button class="ib" data-sa="settings" aria-label="Sale settings">${ic("settings")}</button>${ring(pct())}</div></div>
  <h1>${ed ? "Edit Sale" : "New Sale"}</h1><p class="pu-hsub">Invoice #${esc(curNo(FORM) ?? "…")} • ${esc(dmy(FORM.date))}</p>
  <div class="pu-tiles"><div>${ic("package")}Items<b id="pu-t-items">${FORM.lines.length}</b></div><div class="dk">${ic("receipt")}Total<b id="pu-t-total">${R(t.total)}</b></div><div>${ic("trending-up")}Due<b id="pu-t-due">${R(Math.max(0, r2(t.total - rec)))}</b></div></div>`;
    },
    order() {
      return `<div class="pu-ord"><div class="pu-oc"><span class="pu-oi">${ic("hash")}</span><div><small>Invoice No.</small><button class="pu-ob" data-sa="invno" aria-label="Change invoice number">#${esc(curNo(FORM) ?? "…")} ${ic("chevron-down")}</button></div></div>
  <div class="pu-oc"><span class="pu-oi">${ic("calendar")}</span><div><label for="pf-date"><small>Date</small></label><input id="pf-date" class="pu-di" type="date" data-sf="date" value="${esc(FORM.date)}" required></div></div></div>`;
    },
    party() {
      const p = partyById(FORM.partyId);
      return `<div class="pu-sh"><span class="pu-oi sm">${ic("store")}</span><h2>Customer Details</h2><button class="pu-chipb" data-sa="onetime" aria-pressed="${FORM.oneTime}">${ic("zap")}One-time</button></div>
  <div class="sxtog" role="group" aria-label="Payment mode"><button type="button" class="${FORM.pmode === "Cash" ? "on" : ""}" data-sa="pm:Cash">Cash</button><button type="button" class="${FORM.pmode === "Credit" ? "on" : ""}" data-sa="pm:Credit">Credit</button></div>
  <p class="mut pu-hint">${FORM.oneTime ? "One-time customer: just type the name. It is not added to your parties." : "Tap customer field to pick from saved parties"}</p>
  ${
    FORM.oneTime
      ? `<label class="lab req" for="pf-name">Customer Name</label><input id="pf-name" class="inp" data-sf="name" maxlength="150" value="${esc(FORM.name)}" placeholder="Enter customer name" autocomplete="off">`
      : `<label class="lab req" for="pu-party">Customer</label><button id="pu-party" class="pu-pick" data-sa="party">${p ? JoynAvatars.person(p) : ic("store")}<span class="${p ? "" : "ph"}">${p ? esc(p.name) + (p.contactNumber ? ` · ${esc(p.contactNumber)}` : "") : FORM.partyId ? "Saved customer (not in list)" : "Tap to select customer"}</span>${ic("chevron-down")}</button>${p && num(p.currentBalance) != null ? `<p class="mut pu-hint">Current balance: ${R(Math.abs(num(p.currentBalance)))} ${/pay/i.test(p.balanceType || "") ? "payable" : "receivable"}</p>` : ""}`
  }`;
    },
    items() {
      const t = T(),
        P = prefs(),
        qa = P.quickAdd ? quickItems() : [];
      return `<div class="pu-ih"><span class="pu-oi sm dk">${ic("check")}</span><h2>Sale Items</h2><select class="pu-tm" data-sf="taxMode" aria-label="Prices include or exclude GST"><option value="excl" ${FORM.taxMode === "excl" ? "selected" : ""}>Excl.</option><option value="incl" ${FORM.taxMode === "incl" ? "selected" : ""}>Incl.</option></select></div>
  ${FORM.lines.length ? FORM.lines.map((l, i) => lineHtml(l, i, t.rows[i])).join("") + `<div class="sxsum2" id="pu-isum"><span>Total Qty <b>${t.qty}</b></span><span>Discount <b>${R(t.disc)}</b></span><span>Tax <b>${R(t.tax)}</b></span></div>` : `<div class="pu-noitems"><span>${ic("archive")}</span><b>No items added yet</b><p>Tap below to add your first item</p></div>`}
  ${qa.length ? `<div class="pu-qa"><div class="pu-qh"><b>${ic("zap")}Quick Add</b><span class="mut">${qa.length} saved</span></div><div class="pu-chips">${qa.map((i) => `<button class="pu-q" data-sa="item-add:${esc(i.id)}">${ic("plus")}${esc(i.name)}</button>`).join("")}</div></div>` : ""}
  <button class="pu-add" data-sa="items">${ic("plus")}Add Items</button>`;
    },
    pay() {
      const t = T(),
        rec = recVal(t),
        bal = r2(t.total - rec),
        manual = FORM.totOv != null && FORM.totOv !== "";
      return `<div class="pu-sh"><span class="pu-oi sm">${ic("receipt")}</span><h2>Payment Summary</h2></div>
  <div class="pu-brk" id="pu-brk">${brk(t)}</div>
  <div class="pu-tot2"><div class="pu-tl"><b>Total Amount</b><small class="mut" id="pu-totcap">${manual ? "(Edited — tap ₹ for auto)" : "(Auto from items)"}</small></div><button type="button" class="pu-rup" data-sa="tot-reset" aria-label="Reset total to the amount from items" title="Reset to the amount from items">${CUR}</button><input id="pf-tot" class="pu-tin" type="number" step="any" min="0" inputmode="decimal" data-sf="totOv" aria-label="Total amount" placeholder="0.00" value="${manual ? esc(FORM.totOv) : t.auto > 0 ? t.auto.toFixed(2) : ""}"></div>
  <div class="pu-paid"><label class="pu-chk"><input type="checkbox" data-sf="recOn" ${FORM.recOn ? "checked" : ""}><span>Received</span></label><div class="pu-money"><span>${CUR}</span><input id="pf-rec" type="number" step="any" min="0" inputmode="decimal" data-sf="rec" aria-label="Amount received" ${FORM.recOn ? "" : "disabled"} value="${FORM.recOn ? esc(FORM.recTouched ? FORM.rec : t.total) : ""}" placeholder="0.00"></div></div>
  <div class="pu-bal ${bal > 0.005 ? "due" : "ok"}" id="pu-bal">${ic(bal > 0.005 ? "clock" : "check")}<span>Balance Due</span><b id="pu-balv">${R(Math.max(0, bal))}</b></div>`;
    },
    more() {
      const P = prefs();
      return `<div class="pu-sh"><span class="pu-oi sm">${ic("sliders-horizontal")}</span><h2>More Details</h2></div>
  <button class="pu-row" data-sa="paytype"><span class="pu-ri g">${ic("credit-card")}</span><b>Payment Type</b><span class="v">${esc(FORM.payType)}</span>${ic("chevron-right")}</button>
  ${P.showState ? `<button class="pu-row" data-sa="state"><span class="pu-ri o">${ic("map-pin")}</span><b>State of Supply</b><span class="v ${FORM.state ? "" : "ph"}">${esc(FORM.state || "Select State")}</span>${ic("chevron-right")}</button>` : ""}
  ${
    P.showNotes
      ? `<label class="lab" for="pf-note">Description / Note</label><div class="pu-note"><textarea id="pf-note" class="inp" data-sf="note" rows="4" maxlength="1000" placeholder="Add Note">${esc(FORM.note)}</textarea><button class="pu-img" data-sa="file:img" aria-label="Attach image">${ic("image")}<span class="pu-plus">${ic("plus")}</span></button></div>
  <button class="pu-doc" data-sa="file:doc">${ic("file-text")}Add Document</button><p class="mut pu-hint">${ic("info")} Internet is required to upload · uploads are not available on the server yet</p>
  ${FORM.files.length ? `<ul class="pu-files">${FORM.files.map((f, i) => `<li>${ic(/^image\//.test(f.type) ? "image" : "file-text")}<span>${esc(f.name)}</span><small class="mut">${Math.max(1, Math.round(f.size / 1024))} KB</small><button class="ib sm" data-sa="file-rm:${i}" aria-label="Remove ${esc(f.name)}">${ic("x")}</button></li>`).join("")}</ul>` : ""}
  <input type="file" id="sa-fimg" accept="image/*" hidden><input type="file" id="sa-fdoc" accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt" hidden>`
      : ""
  }
  ${
    P.showTerms
      ? `<button class="pu-th" data-sa="terms-toggle">${ic("gavel")}<b>Terms &amp; Conditions</b>${ic("chevron-down")}</button>
  ${FORM.terms ? `<button class="pu-termsv" data-sa="terms-edit" aria-label="Edit terms and conditions">${esc(FORM.terms)}</button>` : ""}`
      : ""
  }`;
    },
    bar() {
      const ed = FORM.mode === "edit";
      return `<div class="pu-bar noprint">${ed ? "" : `<button class="b" data-sa="save-new" ${FORM.saving ? "disabled" : ""}>Save &amp; New</button>`}<button class="b dk pu-save" data-sa="save" ${FORM.saving ? "disabled" : ""}>${ic("check")}${ed ? "Save changes" : "Save"}</button><button class="ib" data-sa="menu" aria-label="More actions">${ic("ellipsis-vertical")}</button></div>`;
    },
  };
  const brk = (t) =>
    `<div class="tot"><span>Subtotal</span><b>${R(t.sub)}</b></div><div class="tot"><span>Discount</span><b>− ${R(t.disc)}</b></div><div class="tot"><span>Taxable value</span><b>${R(t.taxable)}</b></div><div class="tot"><span>GST</span><b>${R(t.tax)}</b></div>`;
  function lineHtml(l, i, x) {
    const d = num(l.disc) || 0,
      dt =
        d > 0
          ? l.discType === "pct"
            ? ` · Disc ${d}%`
            : ` · Disc ${R(d)}`
          : "",
      st = stockOf(l),
      over = st != null && (num(l.qty) || 0) > st;
    return `<div class="lin pu-lin"><button type="button" class="pu-lmain" data-sa="item-edit:${i}" aria-label="Edit ${esc(l.name)}"><span class="r1"><span><b>${esc(l.name)}</b>${l.oneTime ? '<em class="pu-ot">One-time</em>' : ""}<br><small class="mut">${esc(l.qty)} ${esc(l.unit || "")} × ${R(l.price)}${dt}${+l.rate ? ` · GST ${esc(l.rate)}%` : ""}${st != null ? ` · in stock ${esc(st)}` : ""}${over ? ' · <b style="color:var(--red)">exceeds stock</b>' : ""}</small></span><span id="pu-la${i}">${R(x.total)}</span></span>
 <small class="mut" id="pu-lt${i}">Taxable ${R(x.taxable)} · GST ${R(x.tax)}</small></button><button type="button" class="ib sm pu-rm" data-sa="rm:${i}" aria-label="Remove ${esc(l.name)}">${ic("trash-2")}</button></div>`;
  }
    function quickItems() {
    return [...(D.items || [])].sort((a, b) =>
      (a.name || "").localeCompare(b.name || ""),
    );
  }
  
  const set = (id, v) => {
    const e = $id(id);
    if (e) e.textContent = v;
  };
  function paintNums() {
    if (!FORM) return;
    const t = T(),
      rec = recVal(t),
      bal = r2(t.total - rec);
    t.rows.forEach((x, i) => {
      set("pu-la" + i, R(x.total));
      set("pu-lt" + i, `Taxable ${R(x.taxable)} · GST ${R(x.tax)}`);
    });
    set("pu-t-items", FORM.lines.length);
    set("pu-t-total", R(t.total));
    set("pu-t-due", R(Math.max(0, bal)));
    const man = FORM.totOv != null && FORM.totOv !== "",
      te = $id("pf-tot");
    if (te && !man && document.activeElement !== te)
      te.value = t.auto > 0 ? t.auto.toFixed(2) : "";
    set("pu-totcap", man ? "(Edited — tap ₹ for auto)" : "(Auto from items)");
    set("pu-balv", R(Math.max(0, bal)));
    const re = $id("pf-rec");
    if (re && FORM.recOn && !FORM.recTouched && document.activeElement !== re)
      re.value = t.total;
    const b = $id("pu-bal");
    if (b) {
      b.classList.toggle("due", bal > 0.005);
      b.classList.toggle("ok", !(bal > 0.005));
    }
    const bk = $id("pu-brk");
    if (bk) bk.innerHTML = brk(t);
    const is = $id("pu-isum");
    if (is)
      is.innerHTML = `<span>Total Qty <b>${t.qty}</b></span><span>Discount <b>${R(t.disc)}</b></span><span>Tax <b>${R(t.tax)}</b></span>`;
    const hs = $(".pu-hsub");
    if (hs)
      hs.textContent = `Invoice #${curNo(FORM) ?? "…"} • ${dmy(FORM.date)}`;
  }
  function paint(...ids) {
    ids.forEach((k) => {
      const e = $id("pu-" + k + "-s");
      if (e) e.innerHTML = SEC[k]();
    });
    A.icons();
    paintNums();
  }
  function loadForm(mode, id) {
    const bid = Api.businessId();
    if (FORM && FORM.bizId !== bid) FORM = null;
    if (mode === "new") {
      if (!FORM || FORM.mode !== "new") {
        FORM = newForm();
        D.next = null;
        const my = Api.epoch();
        Api.request("/sales/orders/next-invoice-no").then(
          (r) => {
            if (my !== Api.epoch()) return;
            D.next = num(r && r.nextInvoiceNo);
            if (FORM && FORM.mode === "new" && !FORM.invCustom) {
              paint("top", "order");
            }
          },
          () => {},
        );
      }
      return;
    }
    if (FORM && FORM.mode === "edit" && FORM.id === id) return;
    FORM = { ...newForm(), mode: "edit", id, loaded: false };
    const my = Api.epoch();
    Api.request("/sales/orders/" + encodeURIComponent(id))
      .then((r) => {
        if (my !== Api.epoch() || !FORM || FORM.id !== id) return;
        const o = nOrder(r.order || r.data || r);
        if (!o.id || (o.businessId && o.businessId !== Api.businessId()))
          throw { kind: "http", status: 404, message: "Sale not found." };
        const incl =
          o.lines.length && o.lines.every((l) => l.taxMode === "incl");
        Object.assign(FORM, {
          loaded: true,
          invNo: o.no,
          date: o.date,
          partyId: o.oneTime ? "" : o.partyId,
          oneTime: o.oneTime,
          name: o.oneTime ? o.party : "",
          phone: o.oneTime ? o.phone : "",
          pmode:
            o.payMode === "Credit"
              ? "Credit"
              : o.payMode === "Cash"
                ? "Cash"
                : o.payMode,
          taxMode: incl ? "incl" : "excl",
          lines: o.lines.map((l) => ({ ...l, old: l.oneTime ? 0 : l.qty })),
          totOv: null,
          recOn: o.rec > 0,
          rec: String(o.rec),
          recTouched: true,
          payType: o.payType || FORM.payType,
          state: o.state,
          note: o.note,
          terms: o.terms,
        });
        const t = calcAll(FORM.lines, FORM.taxMode);
        if (Math.abs(o.total - t.total) > 0.005) FORM.totOv = String(o.total);
        again();
      })
      .catch((e) => {
        if (e.kind === "stale" || my !== Api.epoch()) return;
        if (FORM && FORM.id === id) {
          FORM.loadErr = e;
          FORM.loaded = true;
        }
        again();
      });
  }
  function formPage(mode, id) {
    load("items");
    load("parties");
    load("orders");
    loadForm(mode, id);
    const ed = mode === "edit";
    const head = (t) =>
      `<div class="hd"><h1 class="pt" style="margin:0">${t}</h1></div>`;
    if (D.err.items || D.err.parties)
      return (
        head(ed ? "Edit Sale" : "New Sale") +
        `<div class="card">${emptyS("triangle-alert", "Could not load items or customers", esc(apiMsg(D.err.items || D.err.parties)))}<p style="text-align:center"><button class="b dk" data-sa="retry:${D.err.items ? "items" : "parties"}">${ic("refresh-cw")}Try again</button></p></div>`
      );
    if (FORM.loadErr)
      return (
        head("Edit Sale") +
        `<div class="card">${emptyS("search", "Sale not found", esc(apiMsg(FORM.loadErr)))}<p style="text-align:center"><button class="b dk" data-go="/sales">Back to sales</button></p></div>`
      );
    if (!D.items || !D.parties || (!D.orders && !D.err.orders) || !FORM.loaded)
      return (
        head(ed ? "Edit Sale" : "New Sale") +
        '<div class="card sk" role="status" aria-busy="true"><span class="sr">Loading…</span><i></i><i></i><i></i><i></i></div>'
      );
    return `<div class="pu-form slx2"><header class="pu-hero" id="pu-top-s">${SEC.top()}</header>
 <div class="pu-grid"><div class="pu-col"><section class="card pu-order" id="pu-order-s">${SEC.order()}</section><section class="card" id="pu-party-s">${SEC.party()}</section><section class="card pu-items" id="pu-items-s">${SEC.items()}</section></div>
 <div class="pu-col"><section class="card" id="pu-pay-s">${SEC.pay()}</section><section class="card" id="pu-more-s">${SEC.more()}</section><div class="er" id="pu-err" role="alert">${esc(FORM.err)}</div><div id="pu-bar-s">${SEC.bar()}</div></div></div></div>`;
  }

  /* ---- pickers & dialogs (same widgets as the Purchase form) ---- */
  function partyList(q) {
    q = (q || "").toLowerCase();
    const a = (D.parties || [])
      .filter((p) =>
        (p.name + " " + (p.contactNumber || "")).toLowerCase().includes(q),
      )
      .sort(
        (x, y) => isCust(y) - isCust(x) || String(x.name).localeCompare(y.name),
      );
    return a.length
      ? a
          .map(
            (p) =>
              `<button class="pu-opt ${String(p.id) === String(FORM.partyId) ? "on" : ""}" data-sa="party-set:${esc(p.id)}">${JoynAvatars.person(p)}<b>${esc(p.name)}</b><small class="mut">${esc(p.contactNumber || "")} ${isCust(p) ? "" : "· supplier"}</small>${String(p.id) === String(FORM.partyId) ? ic("check") : ""}</button>`,
          )
          .join("")
      : `<p class="mut" style="padding:12px">${(D.parties || []).length ? "No matching parties." : "No parties yet."}</p><p style="padding:0 12px 12px"><button class="b" data-sa="party-add">${ic("plus")}Add a party</button></p>`;
  }
  const picker = (title, body, extra = "") => {
    const d = dlg(
      `<form method="dialog"><header><h3>${esc(title)}</h3><button type="button" class="ib sm" data-x aria-label="Close">${ic("x")}</button></header><div class="fb">${body}</div>${extra}</form>`,
      "pu-dlg",
    );
    $("form", d).addEventListener("submit", (e) => e.preventDefault());
    return d;
  };

  function addItem(id, qty = 1) {
    const it = (D.items || []).find((i) => String(i.id) === String(id));
    if (!it) return false;
    const ex = FORM.lines.find(
      (l) => String(l.itemId) === String(id) && !l.oneTime,
    );
    FORM.dirty = true;
    if (ex) ex.qty = (num(ex.qty) || 0) + qty;
    else FORM.lines.push(lineFromItem(it, qty));
    paint("top", "items", "pay");
    return true;
  }
  function lineFromItem(it, qty = 1) {
    const r = gstOf(it);
    return {
      itemId: it.id,
      name: it.name,
      category: it.category || "",
      unit: it.unit || "",
      hsn: it.hsnCode || it.hsnSac || "",
      qty,
      price: num(it.salePrice) || 0,
      disc: num(it.discountOnSalePrice) || 0,
      discType: /amount|fixed|rupee/i.test(it.discountType || "")
        ? "amt"
        : "pct",
      rate: r,
      taxMode:
        r > 0 && it.salePriceTaxMode === "withTax" ? "incl" : FORM.taxMode,
      oneTime: false,
      old: 0,
    };
  }
  function scanFind(code) {
    const v = String(code || "")
      .trim()
      .toLowerCase();
    if (!v) return null;
    return (
      (D.items || []).find(
        (i) =>
          String(i.barcode || "").toLowerCase() === v ||
          String(i.itemCode || "").toLowerCase() === v,
      ) || false
    );
  }
  function scanAdd(code) {
    const it = scanFind(code);
    if (!it) return it;
    addItem(it.id);
    return it;
  }
  function scanDlg(cb) {
    if (typeof cb !== "function") cb = null;
    const cam =
        "BarcodeDetector" in window &&
        navigator.mediaDevices &&
        navigator.mediaDevices.getUserMedia,
      d = picker(
        "Scan item",
        `<label class="lab" for="pu-sc">Barcode or item code</label><input id="pu-sc" class="inp" autocomplete="off" placeholder="Scan with a barcode reader or type the code, then press Enter"><div class="er" id="pu-sce" role="alert" style="padding:6px 0"></div><p class="mut" id="pu-scok"></p>${cam ? '<video id="pu-vid" playsinline muted style="width:100%;border-radius:12px;display:none"></video>' : ""}`,
        `<footer>${cam ? '<button type="button" class="b" id="pu-cam">' + ic("camera") + "Use camera</button>" : ""}<button type="button" class="b dk" data-x>Done</button></footer>`,
      );
    const inp = $("#pu-sc", d),
      er = $("#pu-sce", d),
      ok = $("#pu-scok", d);
    let stream = null,
      timer = null;
    const stop = () => {
      clearInterval(timer);
      if (stream) stream.getTracks().forEach((t) => t.stop());
      stream = null;
    };
    d.addEventListener("close", stop);
    const take = (v) => {
      er.textContent = "";
      ok.textContent = "";
      const r = cb ? scanFind(v) : scanAdd(v);
      if (r === false) er.textContent = "No item has this barcode or code.";
      else if (r) {
        if (cb) {
          d.close();
          cb(r);
          return;
        }
        ok.textContent = "Added: " + r.name;
      }
      inp.value = "";
      inp.focus();
    };
    inp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        take(inp.value);
      }
    });
    setTimeout(() => inp.focus(), 30);
    if (cam)
      $("#pu-cam", d).addEventListener("click", async () => {
        try {
          const det = new window.BarcodeDetector(),
            v = $("#pu-vid", d);
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: "environment" },
          });
          v.srcObject = stream;
          v.style.display = "block";
          await v.play();
          let last = "",
            lt = 0;
          timer = setInterval(async () => {
            try {
              const c = await det.detect(v);
              if (
                c.length &&
                (c[0].rawValue !== last || Date.now() - lt > 2500)
              ) {
                last = c[0].rawValue;
                lt = Date.now();
                take(last);
              }
            } catch (e) {}
          }, 400);
        } catch (e) {
          er.textContent =
            "Could not use the camera. Allow camera access, or type the code instead.";
        }
      });
  }

  function settingsDlg() {
    const P = prefs(),
      d = dlg(
        `<form novalidate><header><h3>Sale settings</h3><button type="button" class="ib sm" data-x aria-label="Close">${ic("x")}</button></header><div class="fb"><p class="mut" style="font-size:13px">These preferences are saved on this device only.</p>
 ${[
   ["quickAdd", "Show Quick Add"],
   ["showState", "Show State of Supply"],
   ["showNotes", "Show Description / Note and attachments"],
   ["showTerms", "Show Terms & Conditions"],
 ]
   .map(
     ([k, l]) =>
       `<label class="pu-chk" style="margin:10px 0"><input type="checkbox" name="${k}" ${P[k] ? "checked" : ""}><span>${l}</span></label>`,
   )
   .join("")}
 <label class="lab" for="ps-tm">Default prices</label><select id="ps-tm" name="taxMode" class="inp"><option value="excl" ${P.taxMode === "excl" ? "selected" : ""}>Excl. GST</option><option value="incl" ${P.taxMode === "incl" ? "selected" : ""}>Incl. GST</option></select>
 <label class="lab" for="ps-pt">Default payment type</label><select id="ps-pt" name="payType" class="inp">${[...new Set([...PAYT, P.payType])].map((x) => `<option ${P.payType === x ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></div><footer><button type="button" class="b" data-x>Cancel</button><button class="b dk">Save</button></footer></form>`,
        "pu-dlg",
      );
    $("form", d).addEventListener("submit", (e) => {
      e.preventDefault();
      const f = e.target.elements,
        n = {};
      ["quickAdd", "showState", "showNotes", "showTerms"].forEach(
        (k) => (n[k] = f[k].checked),
      );
      n.taxMode = f.taxMode.value;
      n.payType = f.payType.value;
      savePrefs(n);
      d.close();
      if (FORM) paint("items", "more");
      toast("Settings saved");
    });
  }
  function invoiceNoDlg() {
    const d = dlg(
      `<form novalidate><header><h3>Invoice Number</h3><button type="button" class="ib sm" data-x aria-label="Close">${ic("x")}</button></header><div class="fb"><label class="lab" for="on-v">Invoice number</label><input id="on-v" class="inp" type="number" min="1" step="1" inputmode="numeric" value="${esc(curNo(FORM) ?? "")}"><p class="mut" style="font-size:13px">The server checks that the number is not already used.</p><div class="er" id="on-e" role="alert" style="padding:6px 0"></div></div><footer><button type="button" class="b" data-x>Cancel</button><button class="b dk">Update</button></footer></form>`,
      "pu-dlg",
    );
    $("form", d).addEventListener("submit", (e) => {
      e.preventDefault();
      const v = Number($("#on-v", d).value),
        er = $("#on-e", d);
      if (!Number.isInteger(v) || v < 1) {
        er.textContent = "Enter a whole number of 1 or more.";
        return;
      }
      if ((D.norm || []).some((o) => o.no === v && o.id !== FORM.id)) {
        er.textContent = "This invoice number is already used.";
        return;
      }
      FORM.invNo = v;
      FORM.invCustom = true;
      FORM.dirty = true;
      d.close();
      paint("top", "order");
    });
  }
  const textDlg = (title, val, cb) => {
    const d = dlg(
      `<form novalidate><header><h3>${esc(title)}</h3><button type="button" class="ib sm" data-x aria-label="Close">${ic("x")}</button></header><div class="fb"><textarea id="tx-v" class="inp" rows="8" maxlength="2000" style="width:100%">${esc(val)}</textarea></div><footer><button type="button" class="b" data-x>Cancel</button><button class="b dk">Apply</button></footer></form>`,
      "pu-dlg",
    );
    $("form", d).addEventListener("submit", (e) => {
      e.preventDefault();
      cb($("#tx-v", d).value.trim());
      d.close();
    });
    setTimeout(() => $("#tx-v", d).focus(), 30);
  };

  function bankAcct() {
    const b = (Live.current && Live.current()) || {},
      n = String(b.bankName || "").trim(),
      a = String(b.accountNumber || "").replace(/\s/g, "");
    return n ? (n + (a ? " ••" + a.slice(-4) : "")).slice(0, 30) : "";
  }
  function savedTerms() {
    const b = (Live.current && Live.current()) || {},
      t = b.invoiceTerms || b.invoice_terms || "";
    const a = String(t || "")
      .split(/\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
    return a.length ? a : TERM_PRESETS.slice();
  }

  /* ---- Android "Add Item" dialog (add + edit a purchased item) ---- */
  const UNITS = [
    "Pcs",
    "Nos",
    "Kg",
    "g",
    "Ltr",
    "ml",
    "Box",
    "Pack",
    "Dozen",
    "Set",
    "Bag",
    "Meter",
  ];
  function aiDlg(idx) {
    const edit = idx >= 0,
      src = edit ? FORM.lines[idx] : null,
      items = D.items || [];
    if (edit && !src) return;
    const base0 = edit ? calcLine(src, FORM.taxMode).base : 0,
      S = {
        ot: edit ? !!src.oneTime || !src.itemId : false,
        name: edit ? src.name : "",
        itemId: edit ? src.itemId : "",
        qty: edit ? String(src.qty) : "1",
        unit: edit ? src.unit || "" : "",
        price: edit && src.price ? String(src.price) : "",
        tax: edit ? +src.rate > 0 : false,
        rate: edit ? +src.rate || 0 : 0,
        mode: edit ? src.taxMode || FORM.taxMode : FORM.taxMode,
        dt: edit && src.discType === "amt" ? "amt" : "pct",
        pct: edit && num(src.disc) ? String(src.disc) : "",
      };
    const units = [
        ...new Set(
          [
            ...UNITS,
            ...items.map((i) => i.unit).filter(Boolean),
            S.unit,
          ].filter(Boolean),
        ),
      ],
      rates = TAXR.includes(S.rate)
        ? TAXR
        : [...TAXR, S.rate].sort((a, b) => a - b);
    const d = dlg(
      `<form novalidate class="pu-ai"><header class="pu-aih"><span class="pu-oi dk">${ic("package-plus")}</span><div><h3>${edit ? "Edit Item" : "Add Item"}</h3><small class="mut">Fill in the item details</small></div><button type="button" class="ib sm" data-x aria-label="Close">${ic("x")}</button></header>
 <div class="fb pu-aib">

 <div class="pu-aisw-row"><div class="pu-aisw"><span class="pu-oi sm">${ic('zap')}</span><div><b>One Time Item</b><small class="mut" id="ai-ots">Quick one-off entry</small></div><button type="button" class="pu-sw2" id="ai-ot" role="switch" aria-checked="false" aria-label="One time item"><i></i></button></div></div>
 <label class="lab req" for="ai-n">Item Name</label><div class="pu-ainw"><div class="pu-ain"><span class="pu-aiic">${ic('archive')}</span><input id="ai-n" autocomplete="off" maxlength="150" placeholder="Type to search or scan…"></div><button type="button" class="ib" id="ai-scan" aria-label="Scan item barcode">${ic('scan-barcode')}</button></div><div class="pu-sug" id="ai-sug" hidden></div>

 <div id="ai-oo" hidden><label class="lab req" for="ai-op">Price</label><div class="pu-ain"><span class="pu-aiic">${CUR}</span><input id="ai-op" type="number" step="any" min="0" inputmode="decimal" placeholder="0.00"></div></div>
 <div id="ai-full">
 <div class="pu-ai2"><div><label class="lab req" for="ai-q">Quantity</label><div class="pu-ain"><span>#</span><input id="ai-q" type="number" step="1" min="1" inputmode="numeric"></div></div><div><label class="lab" for="ai-u">Unit</label><select id="ai-u" class="inp"><option value="">Select Unit</option>${units.map((u) => `<option ${u === S.unit ? "selected" : ""}>${esc(u)}</option>`).join("")}</select></div></div>
 <div class="pu-ai2 pu-air"><div><label class="lab req" for="ai-p">Rate (Price/Unit)</label><div class="pu-ain"><span>${CUR}</span><input id="ai-p" type="number" step="any" min="0" inputmode="decimal" placeholder="0.00"></div></div><div><label class="lab">Tax</label><div class="pu-taxcard" id="ai-txc"><span id="ai-txl">Without Tax</span><button type="button" class="pu-sw2" id="ai-tx" role="switch" aria-checked="false" aria-label="With tax"><i></i></button></div></div></div>
 <div class="pu-aimode" id="ai-mw" hidden><span class="pu-modechip">${ic("receipt")}<b id="ai-ml">Exclusive</b></span><button type="button" class="pu-sw2" id="ai-mt" role="switch" aria-checked="false" aria-label="Price includes tax"><i></i></button></div>
 <section class="pu-aitot"><h4>${ic("calculator")}Totals &amp; Taxes</h4><div class="tot"><span id="ai-sl">Subtotal (Rate x Qty)</span><b id="ai-sub"></b></div><label class="lab" for="ai-dp">Discount</label><div class="pu-ai2 pu-aid"><div class="pu-ain"><input id="ai-dp" type="number" step="any" min="0" max="100" inputmode="decimal" placeholder="0" aria-label="Discount percent"><button type="button" class="pu-unit pu-dtog" id="ai-dt" title="Tap to switch between % and ₹">%</button></div><div class="pu-ain ro"><span id="ai-dpf">${CUR}</span><input id="ai-da" readonly tabindex="-1" placeholder="0.00" aria-label="Discount amount"></div></div>
 <div id="ai-tr" hidden><label class="lab" for="ai-g">Tax %</label><div class="pu-ai2 pu-aid"><select id="ai-g" class="inp">${rates.map((r) => `<option value="${r}" ${r === S.rate ? "selected" : ""}>${r ? r + "%" : "None"}</option>`).join("")}</select><div class="pu-ain ro"><span>${CUR}</span><input id="ai-tt" readonly tabindex="-1" placeholder="0.00" aria-label="Tax amount"></div></div></div>
 <div class="pu-aigt"><b>Total Amount</b><span class="pu-amt" id="ai-tot"></span></div></section>
 </div>
 <div class="er" id="ai-e" role="alert"></div></div>
 <footer><button class="b dk pu-save pu-aiok" id="ai-ok">${ic(edit ? "check" : "plus")}${edit ? "Update Item" : "Add Item"}</button></footer></form>`,
      "pu-dlg pu-aidlg",
    );
    const g = (i) => $("#" + i, d),
      op = $("#ai-op", d),
      n = g("ai-n"),
      q = g("ai-q"),
      u = g("ai-u"),
      pr = g("ai-p"),
      dp = g("ai-dp"),
      da = g("ai-da"),
      gs = g("ai-g"),
      er = g("ai-e"),
      sug = g("ai-sug");
    const cur = () => ({
      qty: q.value,
      price: pr.value,
      rate: S.tax ? S.rate : 0,
      disc: dp.value,
      discType: S.dt,
      taxMode: S.mode,
    });
    const calc = () => {
      const c = calcLine(cur(), S.mode);
      const pm = S.dt === "pct";
      da.value = pm
        ? c.disc > 0
          ? c.disc.toFixed(2)
          : ""
        : c.base > 0 && c.disc > 0
          ? String(r2((c.disc / c.base) * 100))
          : "";
      g("ai-dpf").textContent = pm ? CUR : "%";
      g("ai-da").setAttribute(
        "aria-label",
        pm ? "Discount amount in rupees" : "Discount as percent",
      );
      const bt = g("ai-dt");
      bt.textContent = pm ? "%" : CUR;
      bt.setAttribute(
        "aria-label",
        pm
          ? "Discount in percent. Tap to enter rupees instead"
          : "Discount in rupees. Tap to enter percent instead",
      );
      dp.max = pm ? "100" : "";
      dp.setAttribute(
        "aria-label",
        pm ? "Discount percent" : "Discount amount in rupees",
      );
      g("ai-tt").value = S.tax && c.tax > 0 ? c.tax.toFixed(2) : "";
      g("ai-sub").textContent = R(c.base);
      g("ai-tr").hidden = !S.tax;
      g("ai-mw").hidden = !S.tax;
      g("ai-ml").textContent = S.mode === "incl" ? "Inclusive" : "Exclusive";
      sw(g("ai-mt"), S.mode === "incl");
      g("ai-tot").textContent = R(c.total);
    };
    const sw = (b, on) => {
      b.classList.toggle("on", on);
      b.setAttribute("aria-checked", on);
    };
    const paintSw = () => {
      sw(g("ai-ot"), S.ot);
      sw(g("ai-tx"), S.tax);
      g("ai-txl").textContent = S.tax ? "With Tax" : "Without Tax";
      sw(g("ai-tx"), S.tax);
      g("ai-txc").classList.toggle("on", S.tax);
      n.placeholder = S.ot ? "Enter item name" : "Type to search or scan…";
      g("ai-full").hidden = S.ot;
      g("ai-oo").hidden = !S.ot;
      g("ai-scan").hidden = S.ot;
      g("ai-ots").textContent = S.ot
        ? "Name + Price only"
        : "Quick one-off entry";
      if (S.ot) sug.hidden = true;
      calc();
    };
    const fillFrom = (it) => {
      S.itemId = it.id;
      n.value = it.name;
      S.name = it.name;
      if (it.unit) {
        if (![...u.options].some((o) => o.value === it.unit))
          u.add(new Option(it.unit, it.unit));
        u.value = it.unit;
      }
      pr.value = num(it.salePrice) ? String(it.salePrice) : pr.value;
      if (
        !/amount|fixed|rupee/i.test(it.discountType || "") &&
        num(it.discountOnSalePrice)
      )
        dp.value = String(it.discountOnSalePrice);
      const r = gstOf(it);
      S.tax = r > 0;
      S.rate = r;
      if (r > 0)
        S.mode = it.salePriceTaxMode === "withTax" ? "incl" : FORM.taxMode;
      if (![...gs.options].some((o) => +o.value === r))
        gs.add(new Option(r ? r + "%" : "None", r));
      gs.value = String(r);
      sug.hidden = true;
      paintSw();
    };
    const showSug = () => {
      if (S.ot) {
        sug.hidden = true;
        return;
      }
      const v = n.value.trim().toLowerCase();
      const a = items
        .filter((i) =>
          (i.name + " " + (i.itemCode || "") + " " + (i.barcode || ""))
            .toLowerCase()
            .includes(v),
        );

            sug.innerHTML =
        `<div class="pu-sug-head"><span>Saved Items</span><button type="button" class="b" data-sa="newitem">${ic("plus")}New Item</button></div>` +
        (a.length
          ? a
              .map(
                (i) =>
                  `<button type="button" class="pu-opt" data-aiid="${esc(i.id)}"><span><b>${esc(i.name)}</b><br><small class="mut">stock ${esc(i.stockQuantity ?? i.stock ?? "?")} ${esc(i.unit || "")} · ${R(i.salePrice)} · GST ${esc(gstOf(i))}%</small></span></button>`,
              )
              .join("")
          : `<p class="mut pu-hint">No matching item in your inventory.${""} Turn on “One Time Item” for a one-off entry.</p>`);
      sug.hidden = false;
      A.icons();
    };
    n.value = S.name;
    q.value = S.qty;
    pr.value = S.price;
    op.value = S.price;
    dp.value = S.pct;
    gs.value = String(S.rate);
    paintSw();
    g("ai-ot").addEventListener("click", () => {
      S.ot = !S.ot;
      if (S.ot) {
        S.itemId = "";
        if (pr.value && !op.value) op.value = pr.value;
      } else if (op.value && !pr.value) pr.value = op.value;
      paintSw();
      setTimeout(() => n.focus(), 0);
    });
    g("ai-dt").addEventListener("click", () => {
      const c = calcLine(cur(), S.mode);
      if (S.dt === "pct") {
        dp.value = c.disc > 0 ? String(c.disc) : "";
        S.dt = "amt";
      } else {
        dp.value =
          c.base > 0 && c.disc > 0 ? String(r2((c.disc / c.base) * 100)) : "";
        S.dt = "pct";
      }
      er.textContent = "";
      calc();
      dp.focus();
    });
    g("ai-tx").addEventListener("click", () => {
      S.tax = !S.tax;
      paintSw();
    });
    g("ai-mt").addEventListener("click", () => {
      S.mode = S.mode === "incl" ? "excl" : "incl";
      calc();
    });
    gs.addEventListener("change", () => {
      S.rate = +gs.value;
      calc();
    });
    n.addEventListener("focus", showSug);
    n.addEventListener("input", () => {
      S.name = n.value;
      if (S.itemId) {
        const it = items.find((i) => i.id === S.itemId);
        if (!it || it.name !== n.value) S.itemId = "";
      }
      showSug();
      er.textContent = "";
    });
    sug.addEventListener("click", (e) => {
      const b = e.target.closest("[data-aiid]");
      if (b) {
        const it = items.find((i) => i.id === b.dataset.aiid);
        if (it) fillFrom(it);
      }
    });
    [q, pr, op].forEach((e) =>
      e.addEventListener("input", () => {
        er.textContent = "";
        calc();
      }),
    );
    dp.addEventListener("input", () => {
      er.textContent = "";
      calc();
    });
    g("ai-scan").addEventListener("click", () =>
      scanDlg((it) => {
        if (S.ot) {
          S.ot = false;
        }
        fillFrom(it);
      }),
    );
    d.addEventListener("close", () => {});
    setTimeout(() => n.focus(), 30);
    $("form", d).addEventListener("submit", (e) => {
      e.preventDefault();
      const name = n.value.trim(),
        qty = S.ot ? (edit ? num(S.qty) || 1 : 1) : num(q.value),
        price = num(S.ot ? op.value : pr.value),
        dv = num(dp.value) || 0,
        c = calcLine(cur(), S.mode),
        fail = (m, el) => {
          er.textContent = m;
          if (el) el.focus();
        };
      if (!name) return fail("Enter the item name.", n);
      let it = null;
      if (!S.ot) {
        it =
          items.find((i) => i.id === S.itemId) ||
          items.find((i) => i.name.trim().toLowerCase() === name.toLowerCase());
        if (!it)
          return fail(
            "Pick an item from your inventory, or turn on “One Time Item” for a one-off entry.",
            n,
          );
      }
      if (S.ot) {
        if (price == null || price < 0) return fail("Enter the price.", op);
      } else {
        if (!(qty > 0) || !Number.isInteger(qty))
          return fail("Quantity must be a whole number above 0.", q);
        if (price == null || price < 0)
          return fail("Enter the rate (price per unit).", pr);
        if (dv < 0 || (S.dt === "pct" && dv > 100))
          return fail("Discount must be between 0 and 100%.", dp);
        if (S.dt === "amt" && dv > r2(qty * price) + 0.005)
          return fail("Discount cannot be more than the item amount.", dp);
      }
      const line = {
        itemId: it ? it.id : "",
        hsn: it ? it.hsnCode || it.hsnSac || "" : "",
        oneTime: S.ot,
        name: it ? it.name : name,
        category: it ? it.category || "" : "",
        unit: S.ot ? "" : u.value,
        qty,
        price,
        disc: S.ot ? 0 : dv,
        discType: S.ot ? "pct" : S.dt,
        rate: S.ot || !S.tax ? 0 : S.rate,
        taxMode: S.ot ? FORM.taxMode : S.mode,
      };
      FORM.dirty = true;
      if (edit) FORM.lines[idx] = { ...FORM.lines[idx], ...line };
      else {
        const ex =
          it && FORM.lines.find((l) => l.itemId === it.id && !l.oneTime);
        if (ex) {
          ex.qty = (num(ex.qty) || 0) + qty;
          toast("Quantity added to the existing item");
        } else FORM.lines.push(line);
      }
      d.close();
      paint("top", "items", "pay");
    });
  }

  /* ---- save ---- */
  function validate() {
    const F = FORM,
      t = T(),
      rec = recVal(t),
      party = partyById(F.partyId),
      ph = F.phone.trim();
    if (!F.date) return ["Choose the invoice date.", "pf-date"];
    if (F.oneTime) {
      if (!F.name.trim()) return ["Enter the customer name.", "pf-name"];
    } else if (!F.partyId || (!party && F.mode === "new"))
      return ["Select a customer, or switch on “One-time”.", "pu-party"];
    if (!F.lines.length) return ["Add at least one item.", null];
    for (let i = 0; i < F.lines.length; i++) {
      const l = F.lines[i],
        q = num(l.qty),
        p = num(l.price),
        d = num(l.disc) || 0;
      if (!(q > 0) || (!l.oneTime && !Number.isInteger(q)))
        return [
          `${l.name}: quantity must be a whole number above 0 (stock is kept in whole units).`,
          null,
        ];
      if (p == null || p < 0)
        return [`${l.name}: price cannot be negative.`, null];
      if (d < 0 || (l.discType === "pct" && d > 100))
        return [`${l.name}: discount is not valid.`, null];
      if (l.discType === "amt" && d > q * p + 0.005)
        return [`${l.name}: discount cannot exceed the line amount.`, null];
    }
    if (F.recOn && (rec < 0 || rec > t.total + 0.005))
      return ["Received amount must be between 0 and the total.", "pf-rec"];
    if (F.oneTime && rec < t.total - 0.005)
      return [
        "A one-time customer must pay in full — a balance can only be tracked for a saved customer.",
        "pf-rec",
      ];
    return null;
  }
  function buildBody(party) {
    const F = FORM,
      t = T(),
      rec = recVal(t),
      ph = F.phone.trim(),
      phn = ph
        ? window.JoynAuth && JoynAuth.normalizePhone
          ? JoynAuth.normalizePhone(ph)
          : ph.replace(/\D/g, "").slice(-10)
        : "";
    const items = t.rows.map((x, i) => {
      const l = F.lines[i],
        mode = l.taxMode || F.taxMode,
        ot = !!l.oneTime,
        id = ot ? undefined : l.itemId || undefined;
      return {
        id,
        itemId: id,
        isOneTime: ot,
        applyTax: +l.rate > 0,
        name: l.name,
        itemName: l.name,
        category: l.category || "",
        unit: l.unit || "",
        qty: +l.qty,
        quantity: +l.qty,
        price: +l.price,
        unitPrice: +l.price,
        discount: x.disc,
        discountAmount: x.disc,
        discountPercent: l.discType === "pct" ? num(l.disc) || 0 : 0,
        discountType: l.discType === "pct" ? "percentage" : "amount",
        taxRate: +l.rate,
        gstRate: +l.rate,
        taxAmount: x.tax,
        taxInclusive: mode === "incl",
        taxMode: mode,
        hsnSac: l.hsn || "",
        amount: x.total,
      };
    });
    const b = {
      date: F.date,
      paymentMode: F.pmode,
      isOneTimeCustomer: F.oneTime,
      partyId: F.oneTime ? "" : party ? party.id : F.partyId,
      customerName: party ? party.name : F.name.trim(),
      customerPhone: party ? party.contactNumber || "" : "",
      items,
      totalAmount: t.total,
      receivedAmount: r2(rec),
      paymentType: F.payType,
      stateOfSupply: F.state,
      description: F.note.trim(),
      termsAndConditions: F.terms.trim(),
    };
    if (F.invCustom && F.invNo != null) b.invoiceNo = F.invNo;
    return b;
  }
  async function afterWrite(id) {
    const S = window.JoynSales;
    D.orders = D.norm = D.items = D.parties = null;
    if (S && S.drop) S.drop(id);
    if (S && S.refresh)
      try {
        await S.refresh();
      } catch (e) {}
    if (window.JoynSync && window.JoynSync.advance)
      try {
        await window.JoynSync.advance();
      } catch (e) {}
  }
  async function save(again_) {
    const F = FORM;
    if (!F || F.saving) return;
    const bad = validate(),
      er = () => $id("pu-err"),
      ed = F.mode === "edit";
    const fail = (m, f) => {
      F.err = m;
      if (er()) er().textContent = m;
      const e = f && $id(f);
      if (e) e.focus();
    };
    if (bad) return fail(bad[0], bad[1]);
    F.err = "";
    if (er()) er().textContent = "";
    if (
      F.files.length &&
      !(await ask(
        `${F.files.length} attachment${F.files.length > 1 ? "s" : ""} cannot be uploaded yet (backend pending). Save the sale without ${F.files.length > 1 ? "them" : "it"}?`,
        "Save anyway",
      ))
    )
      return;
    const party = partyById(F.partyId);
    if (!ed && !F.oneTime && F.partyId && !party)
      return fail(
        "The selected customer is no longer available. Select another customer.",
      );
    F.saving = true;
    paint("bar");
    const body = buildBody(party),
      before = new Set((D.norm || []).map((o) => o.id));
    let saved = null;
    try {
      if (ed)
        saved = (
          await Api.request("/sales/orders/" + encodeURIComponent(F.id), {
            method: "PUT",
            body,
          })
        ).order || { id: F.id };
      else {
        try {
          const r = await Api.request("/sales/orders", {
            method: "POST",
            body,
          });
          saved = r.order || r.data || r;
        } catch (e) {
          if (["network", "timeout", "server"].includes(e.kind)) {
            const d = await SRC.orders().catch(() => null),
              f =
                d &&
                rowsOf(d, KEY.orders).find(
                  (r) =>
                    !before.has(r.id) &&
                    String(r.customerName || "") === body.customerName &&
                    Math.abs((num(r.totalAmount) || 0) - body.totalAmount) <
                      0.005,
                );
            if (f) saved = f;
            else throw e;
          } else throw e;
        }
      }
      const no = saved && pick(saved, ["invoiceNo"]);
      toast(ed ? "Sale updated" : `Sale #${no ?? ""} saved`);
      const wasNew = !ed,
        sid = saved && saved.id;
      await afterWrite(sid || F.id);
      FORM = null;
      if (again_ && wasNew) {
        FORM = newForm();
        FORM.bizId = Api.businessId();
        A.route();
        load("orders");
        load("items");
        load("parties");
      } else go(sid ? "/sales/view/" + sid : "/sales");
    } catch (e) {
      F.saving = false;
      if (FORM === F) {
        paint("bar");
        fail(
          ["timeout", "network"].includes(e.kind)
            ? "Could not confirm the save. Check the sales list before trying again — it may already be saved."
            : apiMsg(e),
        );
      }
    }
  }
  const discard = async () => {
    if (
      FORM &&
      FORM.dirty &&
      !(await ask(
        "Discard this sale? Everything you entered will be lost.",
        "Discard",
      ))
    )
      return;
    const e = FORM && FORM.mode === "edit" ? FORM.id : "";
    FORM = null;
    go(e ? "/sales/view/" + e : "/sales");
  };

  /* ---- actions ---- */
  const closeSheets = () =>
      document.querySelectorAll("dialog.pu-sheetd").forEach((d) => d.close()),
    closeDlgs = () =>
      document.querySelectorAll("dialog.pu-dlg").forEach((d) => d.close());
  const stateList = (q) => {
    q = (q || "").toLowerCase();
    const a = STATES.map((s, i) => [s, i]).filter(([s]) =>
      s.toLowerCase().includes(q),
    );
    return (
      `<button class="pu-opt" data-sa="state-set:-"><span class="mut">Not specified</span></button>` +
      a
        .map(
          ([s, i]) =>
            `<button class="pu-opt ${FORM.state === s ? "on" : ""}" data-sa="state-set:${i}">${esc(s)}${FORM.state === s ? ic("check") : ""}</button>`,
        )
        .join("")
    );
  };
  const ACT = {
    back: () => discard(),
    menu: () => {
      dlg(
        `<div class="pu-sheet"><span class="pu-grab"></span><button class="pu-disc" data-sa="discard">${ic("trash-2")}Discard</button></div>`,
        "pu-dlg pu-sheetd",
      );
    },
    discard: () => {
      closeSheets();
      discard();
    },
    scan: () => scanDlg(),
    settings: settingsDlg,
    invno: invoiceNoDlg,
    retry: (k) => retry(k),
    pm: (m) => {
      FORM.pmode = m;
      FORM.dirty = true;
      if (!FORM.recTouched) FORM.recOn = m === "Cash";
      paint("party", "pay", "top");
    },
    onetime: () => {
      FORM.oneTime = !FORM.oneTime;
      FORM.dirty = true;
      if (FORM.oneTime) {
        FORM.partyId = "";
        FORM.pmode = "Cash";
        if (!FORM.recTouched) FORM.recOn = true;
      }
      paint("party", "top", "pay");
    },
    party: () => {
      const d = picker(
        "Select customers",
        `<input class="inp" data-sqd="party" placeholder="Search customers" aria-label="Search customers" autocomplete="off" disabled><div class="pu-olist" id="pu-plist"><p class="mut" role="status" style="padding:12px">Loading customers…</p></div>`,
      );
      const input = $("input", d),
        my = Api.epoch();
      SRC.parties().then(
        (data) => {
          if (my !== Api.epoch()) return;
          D.parties = rowsOf(data, KEY.parties);
          const list = $("#pu-plist", d);
          if (!d.open || !list) return;
          input.disabled = false;
          list.innerHTML = partyList(input.value);
          A.icons();
          input.focus();
        },
        (e) => {
          if (e.kind === "stale" || my !== Api.epoch()) return;
          const list = $("#pu-plist", d);
          if (!d.open || !list) return;
          input.disabled = false;
          list.innerHTML = partyList(input.value);
          A.icons();
          toast(`Could not refresh customers: ${apiMsg(e)}`, 1);
          input.focus();
        },
      );
    },
    "party-set": (id) => {
      FORM.partyId = id;
      FORM.oneTime = false;
      FORM.dirty = true;
      closeDlgs();
      paint("party", "top");
    },
    "party-add": () => {
      closeDlgs();
      go("/parties");
    },
    items: () => aiDlg(-1),
    "item-edit": (i) => aiDlg(+i),
    "newitem": () => {
  resumeAddItem = true;
  window.JoynItemReturnPath = "/sales/new";
  closeDlgs();
  go("/items/new");
},
    "item-add": (id) => {
      if (addItem(id, 1)) toast("Item added");
    },
    rm: (i) => {
      FORM.lines.splice(+i, 1);
      FORM.dirty = true;
      paint("items", "top", "pay");
    },
    paytype: () => {
      const bk = bankAcct(),
        opts = [
          ["Cash", "indian-rupee", "g"],
          ["Cheque", "receipt", "o"],
          ["Card", "credit-card", "n"],
          ["Bank Transfer", "landmark", "n"],
          ...(bk ? [[bk, "landmark", "n"]] : []),
          ...(FORM.payType && ![...PAYT, bk].includes(FORM.payType)
            ? [[FORM.payType, "wallet", "n"]]
            : []),
        ];
      dlg(
        `<div class="pu-sheet"><span class="pu-grab"></span><div class="pu-sht"><h2>Payment Type</h2><button type="button" class="ib sm" data-x aria-label="Close">${ic("x")}</button></div><div class="pu-shl">${opts.map(([v, i, c]) => `<button class="pu-pt ${FORM.payType === v ? "on" : ""}" data-sa="paytype-set:${esc(v)}"><span class="pu-ri ${c}">${ic(i)}</span><b>${esc(v)}</b>${FORM.payType === v ? ic("check") : ""}</button>`).join("")}</div><div class="pu-shl pu-shl2"><button class="pu-pt" data-sa="bank-add"><span class="pu-ri n sm">${ic("plus")}</span><b>Add Bank A/c</b></button></div></div>`,
        "pu-dlg pu-sheetd",
      );
    },
    "bank-add": () => {
      closeSheets();
      window.open(
        location.href.split("#")[0] + "#/settings/profile",
        "_blank",
        "noopener",
      );
      toast(
        "Bank details are added in Business Profile (opened in a new tab). Refresh this page afterwards to pick the account here.",
      );
    },
    "paytype-set": (v) => {
      FORM.payType = v;
      FORM.dirty = true;
      closeDlgs();
      paint("more");
    },
    state: () => {
      const d = picker(
        "State of Supply",
        `<input class="inp" data-sqd="state" placeholder="Search state" aria-label="Search state" autocomplete="off"><div class="pu-olist" id="pu-slist">${stateList("")}</div>`,
      );
      setTimeout(() => $("input", d).focus(), 30);
    },
    "state-set": (i) => {
      FORM.state = i === "-" ? "" : STATES[+i];
      FORM.dirty = true;
      closeDlgs();
      paint("more");
    },
    "terms-toggle": () =>
      dlg(
        `<div class="pu-sheet"><span class="pu-grab"></span><h2 class="pu-shc">Terms &amp; Conditions</h2><div class="pu-shl"><button class="pu-pt" data-sa="terms-saved">${ic("bookmark")}<b>Select saved T&amp;C</b></button><button class="pu-pt" data-sa="terms-edit">${ic("file-pen-line")}<b>Add terms &amp; Conditions</b></button><button class="pu-pt" data-sa="terms-none">${ic("ban")}<b>None</b></button></div></div>`,
        "pu-dlg pu-sheetd",
      ),
    "terms-none": () => {
      FORM.terms = "";
      FORM.dirty = true;
      closeSheets();
      paint("more");
    },
    "terms-edit": () => {
      closeSheets();
      textDlg("Terms & Conditions", FORM.terms, (v) => {
        FORM.terms = v;
        FORM.dirty = true;
        paint("more");
      });
    },
    "terms-saved": () => {
      closeSheets();
      const a = savedTerms();
      picker(
        "Saved T&C",
        `<div class="pu-olist"><button class="pu-opt" data-sa="terms-set:all"><span><b>Use all saved terms</b><br><small class="mut">${a.length} line${a.length > 1 ? "s" : ""}</small></span></button>${a.map((x, i) => `<button class="pu-opt" data-sa="terms-set:${i}"><span>${esc(x)}</span></button>`).join("")}</div>`,
      );
    },
    "terms-set": (i) => {
      const a = savedTerms();
      FORM.terms = i === "all" ? a.join("\n") : a[+i] || "";
      FORM.dirty = true;
      closeDlgs();
      paint("more");
    },
    file: (k) => {
      const e = $id(k === "img" ? "sa-fimg" : "sa-fdoc");
      if (e) e.click();
    },
    "file-rm": (i) => {
      FORM.files.splice(+i, 1);
      paint("more");
    },
    "tot-reset": () => {
      FORM.totOv = null;
      FORM.dirty = true;
      paint("pay", "top");
    },
    save: () => save(false),
    "save-new": () => save(true),
  };
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-sa]");
    if (!b || b.disabled) return;
    const [n, ...r] = b.dataset.sa.split(":");
    if (ACT[n] && (FORM || n === "retry")) {
      e.preventDefault();
      ACT[n](...r);
    }
  });
  function lineInput(t) {}
  function onField(t) {
    const f = t.dataset.sf;
    if (!FORM || !f) return;
    FORM.dirty = true;
    if (f === "recOn") {
      FORM.recOn = t.checked;
      FORM.recTouched = false;
      FORM.rec = "";
      paint("pay", "top");
      return;
    }
    if (f === "rec") {
      FORM.rec = t.value;
      FORM.recTouched = true;
      paintNums();
      return;
    }
    if (f === "totOv") {
      FORM.totOv = t.value === "" ? null : t.value;
      paintNums();
      return;
    }
    if (f === "taxMode") {
      FORM.taxMode = t.value;
      FORM.lines.forEach((l) => (l.taxMode = t.value));
      paint("items", "pay", "top");
      return;
    }
    FORM[f] = t.value;
    if (f === "name") paint("top");
    if (f === "date") paintNums();
  }
  const onAny = (e) => {
    const t = e.target;
    if (!t || !t.dataset) return;
    if (t.dataset.sf) return onField(t);
    if (t.dataset.sqd) {
      const v = t.value,
        id = { party: "pu-plist", state: "pu-slist" }[t.dataset.sqd],
        l = $id(id);
      if (l) {
        l.innerHTML = t.dataset.sqd === "party" ? partyList(v) : stateList(v);
        A.icons();
      }
    }
  };
  document.addEventListener("input", onAny);
  document.addEventListener("change", (e) => {
    const t = e.target;
    if (t.tagName === "SELECT" || t.type === "checkbox") onAny(e);
    if (t.id === "sa-fimg" || t.id === "sa-fdoc") {
      const f = t.files && t.files[0];
      t.value = "";
      if (!f || !FORM) return;
      if (f.size > 5 * 1024 * 1024) {
        toast("Files must be 5 MB or smaller.", 1);
        return;
      }
      if (FORM.files.length >= 5) {
        toast("You can attach up to 5 files.", 1);
        return;
      }
      FORM.files.push(f);
      FORM.dirty = true;
      paint("more");
    }
  });
    A.after.push((path) => {
    if (path !== "/sales/new" || !resumeAddItem) return;

    resumeAddItem = false;
    window.JoynItemReturnPath = "";

    const epoch = Api.epoch();
    SRC.items()
      .then((data) => {
        if (epoch !== Api.epoch()) return;

        D.items = rowsOf(data, KEY.items);

        if (FORM && location.hash === "#/sales/new") {
          aiDlg(-1);
        }
      })
      .catch((error) => {
        if (error.kind !== "stale") toast(apiMsg(error), 1);
      });
  });
  window.JoynSaleForm = {
    render: (mode, id) => formPage(mode, id),
    calc: { line: calcLine, all: calcAll },
  };
})();
