/* ============================================================================
   JOYN - PARTIES MODULE (Android parity). Live mode only; real backend data only.
   Screens (decoded from the Android app): Parties list (hero overview, search, sort, filters, quick chips,
   party cards, action bar) - Add / Edit Party (Party Details, Balance Details, Category, Address & GST)
   - Party Details (hero header, stats, recent activity, more menu).
   Uses JoynApi.request only (through js/contract.js). Backend: GET/POST/PUT/DELETE /parties (backend patch phase 13).
   ========================================================================== */
(() => {
  "use strict";
  let K = null,
    A = null,
    Api = null;
  const $ = (s, r = document) => r.querySelector(s),
    $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) =>
    String(s == null ? "" : s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const ic = (n) => A.ic(n);
  /* ---- constants decoded from the Android app ---- */
  const GST_TYPES = [
    "Unregistered/Consumer",
    "Registered - Regular",
    "Registered - Composite",
    "Consumer",
    "Overseas",
    "Special Economic Zone (SEZ)",
    "Deemed Export",
    "Tax Deductor",
    "Tax Collector (E-Commerce)",
    "Input Service Distributor (ISD)",
    "SEZ Developer",
  ];
  const STATES = [
    "Andaman & Nicobar Islands",
    "Andhra Pradesh",
    "Arunachal Pradesh",
    "Assam",
    "Bihar",
    "Chandigarh",
    "Chhattisgarh",
    "Dadra & Nagar Haveli & Daman & Diu",
    "Daman & Diu",
    "Delhi",
    "Goa",
    "Gujarat",
    "Haryana",
    "Himachal Pradesh",
    "Jammu & Kashmir",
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
  const AV = [
    ["🐰", "#ffd6e8", "#f599c2"],
    ["🦉", "#d9c2ff", "#8e6fce"],
    ["🐯", "#ffcb8e", "#f57c3c"],
    ["🧑‍💼", "#f8c6d8", "#e187a6"],
    ["🦸", "#b3e5fc", "#4fa3d1"],
    ["💼", "#a1c4fd", "#6e9bd9"],
    ["🎌", "#ffe29f", "#ffa751"],
    ["👩‍💼", "#cfd9df", "#8b9fa8"],
    ["👨‍💼", "#ffb88c", "#ff7e5f"],
  ];
  const NOAV = 99;
  const CATS0 = ["Retail", "Wholesale", "Distributor", "VIP Customers"];
  const PRI = {
    high: { l: "High Priority", c: "#dc2626" },
    medium: { l: "Medium Priority", c: "#f59e0b" },
    low: { l: "Low Priority", c: "#16a34a" },
  };
  const TYPES = [
    ["customer", "Customer"],
    ["supplier", "Supplier"],
    ["both", "Both"],
  ];
  const SORTS = [
    ["nameAsc", "Name (A → Z)"],
    ["nameDesc", "Name (Z → A)"],
    ["categoryAsc", "Category (A → Z)"],
    ["categoryDesc", "Category (Z → A)"],
    ["balDesc", "Balance (high → low)"],
    ["balAsc", "Balance (low → high)"],
  ];
  const QUICK = [
    ["all", "All"],
    ["customer", "Customers"],
    ["supplier", "Suppliers"],
    ["toReceive", "To Receive"],
    ["toPay", "To Pay"],
  ];
  const FOPTS = [
    ["name", "Party Name"],
    ["category", "Category"],
    ["type", "Customer / Supplier"],
    ["priority", "Priority"],
    ["city", "City"],
    ["phone", "Phone"],
    ["sort", "Sort"],
  ];
  const dUI = () => ({
    q: "",
    quick: "all",
    sort: "nameAsc",
    fo: true,
    f: { name: "", category: "", type: "", priority: "", city: "", phone: "" },
    vis: {
      name: 1,
      category: 1,
      type: 1,
      priority: 1,
      city: 0,
      phone: 0,
      sort: 1,
    },
    shown: 50,
  });
  let UI = dUI(),
    FM = null,
    DT = { f: "all" };
  /* ---- data ---- */
  const raw = () => K.rows("parties");
  const norm = (p) => ({
    id: p.id,
    name: p.name || "",
    cat: p.category || "General",
    phone: p.contactNumber || "",
    email: p.email || "",
    addr: p.address || "",
    city: p.city || "",
    type: String(p._type || "customer").toLowerCase(),
    pri: String(p.priorityLevel || "medium").toLowerCase(),
    av: p.avatarIndex == null ? NOAV : +p.avatarIndex,
    photo: /^(data:image\/|https?:\/\/)/.test(p.photoPath || "")
      ? p.photoPath
      : "",
    code: p.partyCode || (p.partyNumber ? "PRT-" + p.partyNumber : ""),
    open: Math.abs(+p.openingBalance || 0),
    bt: p._bal === "toPay" ? "toPay" : "toReceive",
    credit: p.creditLimit == null ? 0 : +p.creditLimit,
    gstT: p.gstType || "Unregistered/Consumer",
    gstin: p.gstNumber || "",
    state: p.state || "",
    pos: p.placeOfSupply || "",
    asOf: p.asOfDate || "",
    bal: +p._signed || 0,
    created: p.createdAt || "",
  });
  const all = () => raw().map(norm);
  const byId = (id) => all().find((p) => String(p.id) === String(id));
  const nf = (n) =>
    Number(Math.abs(+n || 0)).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  const money = (n) => "₹" + nf(n);
  const compact = (n) => {
    n = Math.abs(+n || 0);
    const f = (v, s) =>
      "₹" + (Math.round(v * 10) / 10).toString().replace(/\.0$/, "") + s;
    return n >= 1e7
      ? f(n / 1e7, "Cr")
      : n >= 1e5
        ? f(n / 1e5, "L")
        : n >= 1e3
          ? f(n / 1e3, "K")
          : "₹" + Math.round(n);
  };
  const initial = (n) => (String(n || "?").trim()[0] || "?").toUpperCase();
  const snack = (m, err) => {
    const t = document.createElement("div");
    t.className = "pt-snack" + (err ? " e" : "");
    t.setAttribute("role", "status");
    t.textContent = m;
    document.body.append(t);
    setTimeout(() => t.remove(), err ? 4200 : 2600);
  };
  const sheet = (html) => {
    const d = A.dlg(`<div class="grab"></div>${html}`, "pt-sheet");
    return d;
  };
  const catStore = () => {
    try {
      return JSON.parse(
        localStorage.getItem("joyn_pt_cats_" + Api.businessId()) || "{}",
      );
    } catch (e) {
      return {};
    }
  };
  const catSave = (o) => {
    try {
      localStorage.setItem(
        "joyn_pt_cats_" + Api.businessId(),
        JSON.stringify(o),
      );
    } catch (e) {}
  };
  const catList = (extra) => {
    const st = catStore(),
      hide = new Set(st.hide || []),
      used = all()
        .map((p) => p.cat)
        .filter((c) => c && c !== "General");
    return [
      ...new Set([
        ...CATS0.filter((c) => !hide.has(c)),
        ...(st.add || []).filter((c) => !hide.has(c)),
        ...used,
        ...(extra || []).filter(Boolean),
      ]),
    ];
  };
  const avHtml = (p, cls = "") => {
    if (p.photo)
      return `<span class="pt-av ${cls}"><img src="${esc(p.photo)}" alt=""></span>`;
    const a = AV[p.av];
    return a
      ? `<span class="pt-av ${cls}" style="background:linear-gradient(135deg,${a[1]},${a[2]})" aria-hidden="true">${a[0]}</span>`
      : `<span class="pt-av ${cls} pt-g" style="--c:#111111" aria-hidden="true">${esc(initial(p.name))}</span>`;
  };
  const priC = (p) => (PRI[p] || PRI.medium).c;
  /* ============================ LIST ============================ */
  const applyF = () => {
    const U = UI,
      q = U.q.trim().toLowerCase(),
      f = U.f,
      fn = f.name.trim().toLowerCase(),
      fc = f.category.toLowerCase(),
      fci = f.city.trim().toLowerCase(),
      fp = f.phone.replace(/\D/g, "");
    let a = all().filter((p) => {
      if (
        q &&
        !`${p.name} ${p.cat} ${p.phone} ${p.code} ${p.email}`
          .toLowerCase()
          .includes(q)
      )
        return false;
      if (
        U.quick === "customer" &&
        !(p.type === "customer" || p.type === "both")
      )
        return false;
      if (
        U.quick === "supplier" &&
        !(p.type === "supplier" || p.type === "both")
      )
        return false;
      if (U.quick === "toReceive" && !(p.bal > 0.005)) return false;
      if (U.quick === "toPay" && !(p.bal < -0.005)) return false;
      if (fn && !`${p.name} ${p.cat}`.toLowerCase().includes(fn)) return false;
      if (fc && p.cat.toLowerCase() !== fc) return false;
      if (
        f.type === "customer" &&
        !(p.type === "customer" || p.type === "both")
      )
        return false;
      if (
        f.type === "supplier" &&
        !(p.type === "supplier" || p.type === "both")
      )
        return false;
      if (f.priority && p.pri !== f.priority) return false;
      if (fci && !p.city.toLowerCase().includes(fci)) return false;
      if (fp && !p.phone.replace(/\D/g, "").includes(fp)) return false;
      return true;
    });
    const cmp = (x, y) =>
        x.name.toLowerCase().localeCompare(y.name.toLowerCase()),
      cc = (x, y) => x.cat.toLowerCase().localeCompare(y.cat.toLowerCase());
    const SO = {
      nameAsc: cmp,
      nameDesc: (x, y) => cmp(y, x),
      categoryAsc: (x, y) => cc(x, y) || cmp(x, y),
      categoryDesc: (x, y) => cc(y, x) || cmp(x, y),
      balDesc: (x, y) => y.bal - x.bal || cmp(x, y),
      balAsc: (x, y) => x.bal - y.bal || cmp(x, y),
    };
    a.sort(SO[U.sort] || cmp);
    return a;
  };
  const nFilters = () =>
    Object.values(UI.f).filter((v) => String(v).trim()).length;
  const btn = (l, c, i, attr) =>
    `<button type="button" class="pt-btn ${c} pt-press" ${attr}>${ic(i)}<span>${l}</span></button>`;
  const tot = (ps) => {
    let g = 0,
      v = 0,
      ng = 0,
      nv = 0;
    ps.forEach((p) => {
      if (p.bal > 0.005) {
        g += p.bal;
        ng++;
      } else if (p.bal < -0.005) {
        v += -p.bal;
        nv++;
      }
    });
    return { g, v, ng, nv, net: g - v };
  };
  const plr = (n) => (n === 1 ? "party" : "parties");
  const stats = (ps) => {
    const t = tot(ps),
      sh = t.g + t.v > 0 ? Math.round((t.g / (t.g + t.v)) * 100) : 50,
      tile = (c, i, l, v, sub, extra = "") =>
        `<div class="ptl-s ${c}"><span class="ptl-si">${ic(i)}</span><div class="ptl-sb"><small>${l}</small><b title="${esc(v)}">${v}</b><i>${sub}</i>${extra}</div></div>`;
    return (
      tile(
        "dk",
        "users",
        "Total parties",
        ps.length,
        `${t.ng + t.nv} with a balance`,
      ) +
      tile(
        "gr",
        "arrow-down-left",
        "You'll get",
        money(t.g),
        `from ${t.ng} ${plr(t.ng)}`,
      ) +
      tile(
        t.v > 0.005 ? "or" : "rd",
        "arrow-up-right",
        "You'll give",
        money(t.v),
        `to ${t.nv} ${plr(t.nv)}`,
      ) +
      tile(
        "nt",
        "scale",
        "Net balance",
        money(t.net),
        Math.abs(t.net) < 0.005
          ? "all settled"
          : t.net > 0
            ? "in your favour"
            : "you owe more",
        t.g + t.v > 0.005
          ? `<span class="ptl-bar" aria-hidden="true"><u style="width:${sh}%"></u></span>`
          : "",
      )
    );
  };
  const subText = (ps) => {
    const t = tot(ps);
    return `${ps.length} ${plr(ps.length)} • You'll get ${compact(t.g)} • You'll give ${compact(t.v)}`;
  };
  const SORTH = {
    name: ["nameAsc", "nameDesc"],
    cat: ["categoryAsc", "categoryDesc"],
    bal: ["balDesc", "balAsc"],
  };
  const thc = (k, l, cls) => {
    const s = SORTH[k],
      on = UI.sort === s[0] || UI.sort === s[1];
    return `<button type="button" class="th ${cls || ""} ${on ? "on" : ""}" data-pt="sb:${k}" title="Sort by ${l.toLowerCase()}">${l}${on ? `<span class="ar">${UI.sort === s[0] ? "↑" : "↓"}</span>` : ""}</button>`;
  };
  const thead = () =>
    `<div class="pt-th"><span></span>${thc("name", "Party")}${thc("cat", "Category")}<span class="th ph">Phone</span><span class="th ty">Type</span><span class="th pr">Priority</span>${thc("bal", "Balance", "am")}<span></span></div>`;
  const card = (p, i) => {
    const amt = Math.abs(p.bal),
      get = p.bal > 0.005,
      give = p.bal < -0.005,
      col = get ? "#16a34a" : give ? "#dc2626" : "#6b7280",
      pr = PRI[p.pri] || PRI.medium,
      ty = TYPES.find((t) => t[0] === p.type)[1];
    return `<button type="button" class="pt-pc pt-press" data-pt="open:${esc(p.id)}" style="animation-delay:${Math.min(i, 8) * 25}ms"><span class="bar" style="background:${pr.c}"></span>
  <span class="cell nm">${avHtml(p)}<span class="t"><span class="l1"><b>${esc(p.name)}</b>${p.code ? `<span class="pt-code">${esc(p.code)}</span>` : ""}</span><span class="l2">${esc(p.cat)} • ${esc(p.phone || ty)}</span></span></span>
  <span class="cell cat"><span class="ptl-cat">${esc(p.cat)}</span></span><span class="cell ph">${p.phone ? esc(p.phone) : "—"}</span><span class="cell ty"><span class="ptl-ty t-${p.type}">${ty}</span></span>
  <span class="cell pr"><span class="ptl-pri" style="--c:${pr.c}">${p.pri === "high" ? '<span class="pt-dot" title="High priority"></span>' : `<span class="pt-dot s" style="background:${pr.c}"></span>`}${pr.l.replace(" Priority", "")}</span></span>
  <span class="cell am"><b style="color:${col}">${amt > 0.005 ? money(amt) : "₹0"}</b><small class="ptl-chip ${get ? "get" : give ? "give" : "set"}">${get ? "You get" : give ? "You give" : "Settled"}</small></span>${ic("chevron-right").replace("<i ", '<i class="cv" ')}</button>`;
  };
  const listHtml = (a) => {
    const raw0 = K.ST.parties;
    if (raw0.err) return K.errBox("parties");
    if (!raw0.rows)
      return `<div class="pt-tbl">${'<div class="pt-sk"></div>'.repeat(5)}</div>`;
    if (!a.length)
      return `<div class="pt-empty"><span class="e">${ic("users")}</span><h3>${all().length ? "No Parties Found" : "No parties yet"}</h3><p>${all().length ? "Try adjusting your search or filters." : "Parties are people you do business with. Use them for invoices and to keep track of your payables & receivables."}</p>${all().length ? "" : `<button type="button" class="pt-btn dark" data-pt="new">${ic("user-plus")}<span>Add your first party</span></button>`}</div>`;
    const vis = a.slice(0, UI.shown),
      t = tot(a);
    return `<div class="pt-tbl">${thead()}${vis.map(card).join("")}<div class="ptl-tf"><span>Total of ${a.length} ${plr(a.length)}</span><span class="g">Get ${money(t.g)}</span><span class="v">Give ${money(t.v)}</span></div></div>${a.length > vis.length ? `<div class="pu-pager noprint"><span class="mut">Showing ${vis.length} of ${a.length}</span><button type="button" class="pt-more b sm" data-pt="showmore">Show more (${a.length - vis.length})</button></div>` : ""}`;
  };
  const qcount = (k) => {
    const a = all();
    return k === "all"
      ? a.length
      : k === "customer"
        ? a.filter((p) => p.type === "customer" || p.type === "both").length
        : k === "supplier"
          ? a.filter((p) => p.type === "supplier" || p.type === "both").length
          : k === "toReceive"
            ? a.filter((p) => p.bal > 0.005).length
            : a.filter((p) => p.bal < -0.005).length;
  };
  const chipsHtml = () =>
    QUICK.map(
      ([k, l]) =>
        `<button type="button" class="pt-qc pt-press ${UI.quick === k ? "on pt-g" : ""}" style="--c:#111111" data-pt="q:${k}" aria-pressed="${UI.quick === k}">${l}<em class="ptl-n">${qcount(k)}</em></button>`,
    ).join("");
  const selIn = (id, opts, val, ph) =>
    `<select data-ptf="${id}" aria-label="${esc(ph)}"><option value="">${esc(ph)}</option>${opts.map(([v, l]) => `<option value="${esc(v)}" ${v === val ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>${ic("chevron-down").replace("<i ", '<i class="caret" ')}`;
  const fcHtml = () => {
    const f = UI.f,
      v = UI.vis,
      cats = catList().map((c) => [c, c]);
    const fld = (l, body) =>
      `<div class="pt-fld"><label>${l}</label>${body}</div>`;
    const tx = (k, ph, ico) =>
      `<div class="pt-box"><span class="pt-ico">${ic(ico)}</span><input data-ptf="${k}" value="${esc(f[k])}" placeholder="${ph}" autocomplete="off"></div>`;
    const sb = (ico, inner) =>
      `<div class="pt-box"><span class="pt-ico">${ic(ico)}</span>${inner}</div>`;
    const n = nFilters();
    return `<div class="pt-fh"><span class="pt-sq">${ic("filter")}</span><h3>Filters</h3>${n || UI.quick !== "all" ? `<button type="button" class="pt-clear" data-pt="clear">Clear${ic("x")}</button>` : ""}<button type="button" class="pt-sq" data-pt="fset" aria-label="Filter settings">${ic("settings")}</button></div>
  <div class="pt-fcg">${v.name ? fld("Party Name", tx("name", "Search by name or category", "search")) : ""}${v.category ? fld("Category", sb("tag", selIn("category", cats, f.category, "All categories"))) : ""}${
    v.type
      ? fld(
          "Customer / Supplier",
          sb(
            "users",
            selIn(
              "type",
              [
                ["customer", "Customer"],
                ["supplier", "Supplier"],
              ],
              f.type,
              "Select type",
            ),
          ),
        )
      : ""
  }${
    v.priority
      ? fld(
          "Priority",
          sb(
            "flag",
            selIn(
              "priority",
              Object.entries(PRI).map(([k, x]) => [k, x.l]),
              f.priority,
              "Select priority",
            ),
          ),
        )
      : ""
  }${v.city ? fld("City", tx("city", "Search by city", "building-2")) : ""}${v.phone ? fld("Phone", tx("phone", "Search by phone number", "phone")) : ""}</div>`;
  };
  function listPage() {
    K.ensure("parties");
    K.setCurk(["parties"]);
    const a = raw().length ? applyF() : [],
      n = all().length;
    return `<div class="pt-app ptl" id="pt"><div class="pt-head ptl-head"><button type="button" class="pt-round ptl-back pt-press" data-pt="go:/" aria-label="Back">${ic("arrow-left")}</button><div><h1>Parties</h1><small id="pt-sub">${raw().length ? esc(subText(a)) : "People you do business with"}</small></div><span class="sp"></span><div class="ptl-hb">${btn("Add Party", "dark ptl-new", "user-plus", 'data-pt="new"')}<button type="button" class="ptl-ib pt-press ${UI.fo ? "on" : ""}" data-pt="fo" aria-expanded="${UI.fo}" aria-label="Show or hide filters" title="Filters" id="pt-fb">${ic("sliders-horizontal")}${nFilters() ? `<span class="bd">${nFilters()}</span>` : ""}</button></div></div>
 <div class="ptl-stats" id="pt-stats">${raw().length ? stats(a) : ""}</div>
 <div class="pt-top"><div class="pt-qa">${btn("Take Payment", "grn", "arrow-down-left", 'data-pt="pay:in"')}${btn("Make Payment", "red", "arrow-up-right", 'data-pt="pay:out"')}${btn("Add Sale", "dark", "receipt", 'data-pt="go:/sales/new"')}${btn("Add Purchase", "dark", "shopping-bag", 'data-pt="go:/purchases/new"')}</div></div>
 <div class="pt-tb"><label class="pt-search"><span class="si">${ic("search")}</span><input type="search" data-ptf="q" placeholder="Search by name, category, phone..." aria-label="Search parties" value="${esc(UI.q)}" autocomplete="off"><button type="button" class="clr" data-pt="qclr" aria-label="Clear search" ${UI.q ? "" : "hidden"}>${ic("x")}</button></label>
  ${UI.vis.sort ? `<div class="pt-sel"><span class="pt-ico">${ic("arrow-up-down")}</span><select data-ptf="sort" aria-label="Sort by">${SORTS.map(([k, l]) => `<option value="${k}" ${UI.sort === k ? "selected" : ""}>${l}</option>`).join("")}</select>${ic("chevron-down").replace("<i ", '<i class="caret" ')}</div>` : ""}
  </div>
 <div class="pt-qf" id="pt-qf">${chipsHtml()}</div>
 <div class="pt-fc ${UI.fo ? "open" : ""}" id="pt-fc">${fcHtml()}</div>
 <div class="pt-cnt" id="pt-cnt">${raw().length ? `${a.length} parties found` : ""}</div>
 <div id="pt-lst">${listHtml(a)}</div><div class="pu-bar noprint pu-addbar ptl-addbar"><button type="button" class="b dk pu-save" data-pt="new">${ic("user-plus")}Add Party</button></div></div>`;
  }
  function paintList() {
    const a = raw().length ? applyF() : [],
      l = $("#pt-lst");
    if (!l) return;
    l.innerHTML = listHtml(a);
    const c = $("#pt-cnt");
    if (c) c.textContent = raw().length ? `${a.length} parties found` : "";
    const stt = $("#pt-stats");
    if (stt) stt.innerHTML = raw().length ? stats(a) : "";
    const sub = $("#pt-sub");
    if (sub && raw().length) sub.textContent = subText(a);
    const q = $("#pt-qf");
    if (q) q.innerHTML = chipsHtml();
    const fb = $("#pt-fb");
    if (fb) {
      const n = nFilters();
      let b = $(".bd", fb);
      if (n) {
        if (!b) {
          b = document.createElement("span");
          b.className = "bd";
          fb.append(b);
        }
        b.textContent = n;
      } else if (b) b.remove();
    }
    const cl = $('[data-pt="qclr"]');
    if (cl) cl.hidden = !UI.q;
    A.icons();
  }
  function paintFc() {
    const f = $("#pt-fc");
    if (f) {
      f.innerHTML = fcHtml();
      A.icons();
    }
  }
  /* ---- sheets ---- */
  function filterSettings() {
    const FI = {
        name: "user",
        category: "tag",
        type: "users",
        priority: "flag",
        city: "building-2",
        phone: "phone",
        sort: "arrow-up-down",
      },
      n = () => Object.values(UI.vis).filter(Boolean).length;
    const rows = () =>
      FOPTS.map(
        ([k, l]) =>
          `<button type="button" class="pu-fsr ${UI.vis[k] ? "on" : ""}" data-fsk="${k}" role="switch" aria-checked="${!!UI.vis[k]}"><span class="pu-oi sm ${UI.vis[k] ? "dk" : ""}">${ic(FI[k] || "filter")}</span><b>${l}</b><span class="pu-sw"><i></i></span></button>`,
      ).join("");
    const d = A.dlg(
      `<div class="pu-sheet pu-fs"><span class="pu-grab"></span><div class="pu-fsh"><span class="pu-oi sm">${ic("sliders-horizontal")}</span><h2>Filter Settings</h2><span class="pu-cnt" id="pt-fcnt">${n()}/${FOPTS.length}</span></div><p class="mut">Toggle filters to show/hide them on the main screen</p><div id="pt-fslist">${rows()}</div><button type="button" class="b dk pu-save pu-done" data-x>${ic("check")}Done</button></div>`,
      "pu-dlg pu-sheetd",
    );
    d.addEventListener("click", (e) => {
      const t = e.target.closest("[data-fsk]");
      if (t) {
        const k = t.dataset.fsk;
        UI.vis[k] = UI.vis[k] ? 0 : 1;
        if (!UI.vis[k] && UI.f[k] !== undefined) UI.f[k] = "";
        $("#pt-fslist", d).innerHTML = rows();
        $("#pt-fcnt", d).textContent = n() + "/" + FOPTS.length;
        A.icons();
        paintFc();
        paintList();
        return;
      }
      if (e.target === d || e.target.closest("[data-x]")) {
        d.close();
        K.rerender();
      }
    });
  }
  /* ============================ FORM ============================ */
  const dForm = (p) =>
    p
      ? {
          id: p.id,
          v: {
            name: p.name,
            phone: p.phone,
            email: p.email,
            type: p.type,
            pri: PRI[p.pri] ? p.pri : "medium",
            cat: p.cat === "General" ? "" : p.cat,
            open: p.open ? String(p.open) : "",
            bt: p.bt,
            credit: p.credit ? String(p.credit) : "",
            asOf: p.asOf || today(),
            gstT: p.gstT,
            gstin: p.gstin,
            pos: p.pos,
            addr: p.addr,
            state: p.state,
            av: p.av,
            photo: p.photo,
          },
          tab: "addr",
          err: "",
          busy: false,
          cats: [],
        }
      : {
          id: null,
          v: {
            name: "",
            phone: "",
            email: "",
            type: "customer",
            pri: "medium",
            cat: "",
            open: "",
            bt: "toReceive",
            credit: "",
            asOf: today(),
            gstT: GST_TYPES[0],
            gstin: "",
            pos: "",
            addr: "",
            state: "",
            av: NOAV,
            photo: "",
          },
          tab: "addr",
          err: "",
          busy: false,
          cats: [],
        };
  function today() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  const fbox = (k, l, ico, o = {}) =>
    `<div class="pt-fld"><label for="pf_${k}">${l}</label><div class="pt-box" data-box="${k}"><span class="pt-ico">${ic(ico)}</span>${o.ta ? `<textarea id="pf_${k}" data-f="${k}" rows="2" placeholder="${o.ph || ""}" maxlength="${o.max || 500}">${esc(FM.v[k])}</textarea>` : `<input id="pf_${k}" data-f="${k}" type="${o.t || "text"}" ${o.m ? `inputmode="${o.m}"` : ""} ${o.step ? `step="${o.step}" min="0"` : ""} value="${esc(FM.v[k])}" placeholder="${o.ph || ""}" maxlength="${o.max || 150}" autocomplete="off">`}</div></div>`;
  const pick = (k, l, ico, val, ph) =>
    `<div class="pt-fld"><label>${l}</label><button type="button" class="pt-box pick" data-pt="pick:${k}"><span class="pt-ico">${ic(ico)}</span><span class="tx ${val ? "" : "ph"}">${esc(val || ph)}</span>${ic("chevron-down").replace("<i ", '<i class="cv" ')}</button></div>`;
  const selF = (k, l, ico, opts, val, col) =>
    `<div class="pt-fld"><label for="pf_${k}">${l}</label><div class="pt-box"><span class="pt-ico" ${col ? `style="background:${col}1f;color:${col}"` : ""} id="ico_${k}">${ic(ico)}</span><select id="pf_${k}" data-f="${k}">${opts.map(([v, t]) => `<option value="${v}" ${v === val ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>${ic("chevron-down").replace("<i ", '<i class="caret" ')}</div></div>`;
  const secH = (n, ico, t) =>
    `<div class="pt-sh"><span class="n pt-g pt-chipsh" style="--c:#111111">${n}</span><span class="ib">${ic(ico)}</span><h2>${t}</h2></div>`;
  function formBody() {
    const v = FM.v,
      cats = catList([...FM.cats, v.cat]);
    const av = AV[v.av];
    const photo = v.photo
      ? `<img src="${esc(v.photo)}" alt="Party photo">`
      : av
        ? `<span style="font-size:34px">${av[0]}</span>`
        : ic("camera").replace("<i ", '<i style="opacity:.5" ');
    const s1 = `${secH(1, "badge-check", "Party Details")}<div class="pt-card"><div class="pt-pd"><div class="pt-ph"><button type="button" class="pt-pb pt-press" data-pt="photo" aria-label="Add or change photo"><span class="in" ${!v.photo && av ? `style="background:linear-gradient(135deg,${av[1]},${av[2]})"` : ""}>${photo}</span><span class="cam pt-g pt-chipsh" style="--c:#111111">${ic("camera")}</span></button></div>
  <div class="pt-pdf">${fbox("name", "Party Name *", "user", { ph: "Enter party name", max: 150 })}<button type="button" class="pt-contacts" data-pt="contacts"><span class="cc">${ic("contact")}</span>Add party through contacts</button></div></div>
  <div class="pt-g2">${fbox("phone", "Contact Number", "phone", { ph: "Enter contact number", t: "tel", m: "tel", max: 15 })}${fbox("email", "Email Address", "mail", { ph: "Enter email address", t: "email", m: "email" })}</div>
  <div class="pt-g2">${selF("type", "Party Type", "users", TYPES, v.type)}${selF(
    "pri",
    "Priority Level",
    "flag",
    Object.entries(PRI).map(([k, x]) => [k, x.l]),
    v.pri,
    priC(v.pri),
  )}</div></div>`;
    const s2 = `${secH(2, "wallet", "Balance Details")}<div class="pt-card"><div class="pt-g2">${fbox("open", "Opening Balance", "indian-rupee", { ph: "0", t: "number", m: "decimal", step: "any", max: 14 })}
  <div class="pt-fld"><label for="pf_asOf">As of Date</label><div class="pt-box"><span class="pt-ico">${ic("calendar")}</span><input id="pf_asOf" data-f="asOf" type="date" value="${esc(v.asOf)}" max="2100-12-31"></div></div></div>
  <div class="pt-seg" role="group" aria-label="Balance type"><button type="button" data-pt="bt:toReceive" class="${v.bt === "toReceive" ? "on" : ""}" style="${v.bt === "toReceive" ? "color:#16a34a" : ""}">${ic("arrow-down-left")}To Receive</button><button type="button" data-pt="bt:toPay" class="${v.bt === "toPay" ? "on" : ""}" style="${v.bt === "toPay" ? "color:#dc2626" : ""}">${ic("arrow-up-right")}To Pay</button></div>
  <button type="button" class="pt-cl ${+v.credit > 0 ? "set" : ""}" data-pt="credit"><span class="pt-ico">${ic(+v.credit > 0 ? "badge-check" : "credit-card")}</span><span class="tx">${+v.credit > 0 ? "Credit Limit: ₹" + (+v.credit).toFixed(2) : "Set Credit Limit"}</span>${ic("chevron-right").replace("<i ", '<i class="cv" ')}</button></div>`;
    const s3 = `${secH(3, "tag", "Category")}<div class="pt-card"><div class="pt-cats" id="pt-cats">${cats.map((c) => `<span class="pt-cat pt-press ${v.cat === c ? "on pt-g" : ""}" style="--c:#111111" role="button" tabindex="0" data-pt="cat:${esc(c)}" data-cat="${esc(c)}">${v.cat === c ? ic("check") : ""}${esc(c)}</span>`).join("")}<button type="button" class="pt-cat add pt-press" data-pt="catnew">${ic("plus")}Add New</button></div><div class="pt-hint">${ic("info")}Right-click or long press a category to delete it</div></div>`;
    const s4 = `${secH(4, "map-pin", "Address & GST")}<div class="pt-card"><div class="pt-tabs" role="tablist"><button type="button" role="tab" aria-selected="${FM.tab === "addr"}" class="${FM.tab === "addr" ? "on pt-g" : ""}" style="--c:#111111" data-pt="tab:addr">Addresses</button><button type="button" role="tab" aria-selected="${FM.tab === "gst"}" class="${FM.tab === "gst" ? "on pt-g" : ""}" style="--c:#111111" data-pt="tab:gst">GST Details</button></div>
  ${FM.tab === "addr" ? `${fbox("addr", "Billing Address", "map-pin", { ph: "Enter billing address", ta: 1, max: 500 })}${pick("state", "State", "map", v.state, "Select State")}` : `<div class="pt-g2">${pick("gstT", "GST Type", "clipboard-check", v.gstT, "Select GST Type")}<div>${fbox("gstin", "GSTIN", "receipt", { ph: "Enter 15-character GSTIN" })}<div id="pf-gst-status" role="status" class="${FM.gst?.error ? "pt-err" : "pt-hint"}">${esc(FM.gst?.message)}</div></div></div>${fbox("pos", "Place of Supply", "map", { ph: "Enter place of supply", max: 60 })}`}</div>`;
    const W = (n, h) => `<div class="pt-sec" style="order:${n}">${h}</div>`;
    return `<div class="pt-fgrid"><div class="pt-col">${W(1, s1)}${W(3, s3)}</div><div class="pt-col">${W(2, s2)}${W(4, s4)}</div></div>
 <div class="pt-info"><span class="ci pt-g" style="--c:#111111;color:#fff">${ic("info")}</span><p>Parties are people you do business with. Use them for invoices and to keep track of your payables & receivables.</p></div>
 <div class="pt-err" id="pt-er" role="alert">${esc(FM.err)}</div>`;
  }
  const ptTile = (c, i, l, v, sub) =>
    `<div class="ptl-s ${c}"><span class="ptl-si">${ic(i)}</span><div class="ptl-sb"><small>${l}</small><b>${v}</b><i>${sub}</i></div></div>`;
  const ftiles = () => {
    if (!FM) return "";
    const v = FM.v,
      ty = (TYPES.find((t) => t[0] === v.type) || [0, "—"])[1],
      ob = Math.abs(+v.open || 0),
      pay = v.bt === "toPay",
      cr = +v.credit || 0,
      pr = (PRI[v.pri] || PRI.medium).l.replace(" Priority", "");
    return (
      ptTile("", "users", "Party type", esc(ty), esc(v.cat || "No category")) +
      ptTile(
        ob > 0.005 ? (pay ? "rd2" : "gr") : "dk",
        "wallet",
        "Opening balance",
        money(ob),
        ob > 0.005 ? (pay ? "To Pay" : "To Receive") : "No opening balance",
      ) +
      ptTile(
        "",
        "flag",
        "Priority",
        esc(pr),
        cr > 0 ? "Credit limit " + money(cr) : "No credit limit",
      )
    );
  };
  const paintFT = () => {
    const t = $("#pt-ftiles");
    if (t) t.innerHTML = ftiles();
    const ic_ = $("#pt-fsub");
    if (ic_ && FM)
      ic_.textContent = (FM.v.name || "").trim()
        ? FM.v.name.trim()
        : FM.id
          ? "Update this party’s details"
          : "Add a customer or supplier";
  };
  function formPage(id) {
    collect();
    K.ensure("parties");
    K.setCurk(["parties"]);
    const s = K.ST.parties;
    if (s.err)
      return `<div class="pt-app">${bar("Edit Party", "/parties")}${K.errBox("parties")}</div>`;
    if (!s.rows && id)
      return `<div class="pt-app">${bar("Edit Party", "/parties")}<div class="pt-list">${'<div class="pt-sk"></div>'.repeat(3)}</div></div>`;
    if (id) {
      const p = byId(id);
      if (!p)
        return `<div class="pt-app">${bar("Edit Party", "/parties")}<div class="pt-empty"><span class="e">${ic("users")}</span><h3>Party not found</h3><p>This party may have been deleted.</p><button type="button" class="pt-g" style="--c:#111111" data-pt="home2">Back to parties</button></div></div>`;
      if (!FM || FM.id !== id) FM = dForm(p);
    } else if (!FM || FM.id) FM = dForm(null);
    const edit = !!FM.id;
    return `<div class="pt-app ptf"><div class="pt-head ptl-head"><button type="button" class="pt-round ptl-back pt-press" data-pt="cancel" aria-label="Back">${ic("arrow-left")}</button><div><h1>${edit ? "Edit Party" : "Add New Party"}</h1><small id="pt-fsub">${edit ? "Update this party’s details" : "Add a customer or supplier"}</small></div></div>
  <div class="ptl-stats ptf-tiles" id="pt-ftiles">${ftiles()}</div>
  <div class="pt-form" id="pf">${formBody()}</div>
  <div class="ptf-bar noprint">${edit ? `<button type="button" class="pt-btn ghost pt-press" data-pt="cancel"><span>Cancel</span></button>` : `<button type="button" class="pt-btn ghost pt-press" data-pt="savenew"><span>Save & New</span></button>`}<button type="button" class="pt-btn red pt-press" data-pt="save" id="pt-sv">${ic(edit ? "pencil" : "check")}<span>${edit ? "Update Party" : "Save Party"}</span></button></div></div>`;
  }
  const bar = (t, back) =>
    `<div class="pt-head"><button type="button" class="pt-round" data-pt="go:${back}" aria-label="Back">${ic("chevron-left")}</button><div><h1>${t}</h1></div></div>`;
  function collect() {
    if (!FM) return;
    $$("#pf [data-f]").forEach((e) => {
      FM.v[e.dataset.f] = e.value;
    });
  }
  function paintForm(keepScroll) {
    collect();
    paintFT();
    const f = $("#pf");
    if (!f) return;
    const y = window.scrollY;
    f.innerHTML = formBody();
    A.icons();
    if (keepScroll !== false) window.scrollTo(0, y);
    const sv = $("#pt-sv");
    if (sv) sv.disabled = FM.busy;
  }



  const normalizeGstin = (value) => value.trim().toUpperCase();

  function showGstStatus(check, message, error = false) {
    check.message = message;
    check.error = error;
    const status = $("#pf-gst-status");
    if (!status) return;
    status.textContent = message;
    status.className = error ? "pt-err" : "pt-hint";
    const input = $("#pf_gstin");
    input.setAttribute("aria-describedby", "pf-gst-status");
    input.setAttribute("aria-invalid", String(error));
  }

  async function lookupPartyGst(form, check) {
    const current = () => FM === form && form.gst === check &&
      normalizeGstin(form.v.gstin) === check.number;
    showGstStatus(check, "Checking GSTIN…");
    let data;
    try {
      data = await Api.request("/reports/gst/lookup/" + encodeURIComponent(check.number));
    } catch (error) {
      if (!current()) return false;
      const invalid = error.status === 400 || error.status === 422 ||
        (error.status === 404 && error.data?.success === false);
      showGstStatus(check, invalid ? "Invalid GSTIN." : "GSTIN lookup failed. Please retry.", true);
      return false;
    }
    if (!current()) return false;
    const name = data?.tradeName?.trim() || data?.legalName?.trim();
    // The backend can return just a derived PAN and state even without a match.
    if (data?.success !== true || data.gstin !== check.number || !name) {
      showGstStatus(check, "GSTIN could not be verified. Check the number or retry.", true);
      return false;
    }

    const parts = [];
    for (const value of [data.address, data.city, data.pincode]) {
      const part = String(value ?? "").trim();
      if (part && !parts.join(", ").toLowerCase().includes(part.toLowerCase())) parts.push(part);
    }
    const address = parts.join(", ");
    form.v.name = name;
    if (address) form.v.addr = address;
    if (data.state?.trim()) form.v.state = data.state.trim();
    // Keep visible fields in sync so collect() cannot restore their previous values.
    const partyName = $("#pf_name");
    if (partyName) partyName.value = name;
    const billing = $("#pf_addr");
    if (billing) billing.value = form.v.addr;
    const state = $('[data-pt="pick:state"] .tx');
    if (state && form.v.state) {
      state.textContent = form.v.state;
      state.classList.remove("ph");
    }
    if (partyName) paintFT();
    showGstStatus(check, "GSTIN matched. Party details filled.");
    return true;
  }

  function checkPartyGst(form, submitting) {
    const number = normalizeGstin(form.v.gstin);
    if (form.gst?.number === number && form.gst.request && !form.gst.error)
      return form.gst.request;
    const check = { number };
    form.gst = check;
    if (!number || number.length !== 15) {
      const invalid = !!number && (submitting || number.length > 15);
      showGstStatus(check, invalid ? "Enter a 15-character GSTIN." : "", invalid);
      return !number;
    }
    check.request = lookupPartyGst(form, check);
    return check.request;
  }
const EMAIL_ERROR = "Enter a valid email address";
const PARTY_EMAIL = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;

function validate() {
  const v = FM.v,
    e = [];
  if (!v.name.trim()) e.push("Party Name is required");
  const email = v.email.trim();
  if (email && !PARTY_EMAIL.test(email)) e.push(EMAIL_ERROR);

  if (v.phone.trim()) {
    let d = v.phone.replace(/\D/g, "");
    if (d.length === 12 && d.startsWith("91")) {
      d = d.slice(2);
    } else if (d.length === 11 && d.startsWith("0")) {
      d = d.slice(1);
    }
    if (!/^[6-9]\d{9}$/.test(d)) {
      e.push("Enter a valid 10-digit mobile number");
    }
  }

  if (
    v.open !== "" &&
    !(Number(v.open) >= 0 && Number.isFinite(Number(v.open)))
  )
    e.push("Opening balance must be 0 or more");
  if (
    v.credit !== "" &&
    !(Number(v.credit) >= 0 && Number.isFinite(Number(v.credit)))
  )
    e.push("Credit limit must be 0 or more");
  return e;
}

  /* ---- read-back verification: after the server answers, compare what we SENT with what the server now RETURNS for that id.
   Nothing is assumed from the shape of the POST response; a field the backend ignores is named in the message. ---- */
  const lc = (s) =>
      String(s == null ? "" : s)
        .trim()
        .toLowerCase(),
    num0 = (s) => String(Math.abs(+s || 0));
  const VERIFY = [
    [
      "gstNumber",
      "GST number",
      (s) =>
        String(s || "")
          .trim()
          .toUpperCase(),
    ],
    ["gstType", "GST type", (s) => String(s || "").trim()],
    ["state", "State", (s) => String(s || "").trim()],
    ["placeOfSupply", "Place of supply", (s) => String(s || "").trim()],
    ["asOfDate", "As-of date", (s) => String(s || "").slice(0, 10)],
    ["priorityLevel", "Priority", lc],
    ["creditLimit", "Credit limit", (s) => String(+s || 0)],
    ["email", "Email", lc],
    ["address", "Address", (s) => String(s || "").trim()],
    ["openingBalance", "Opening balance", num0],
    ["balanceType", "Balance type", lc],
    ["partyType", "Party type", lc],
  ];
  function notStored(id, body) {
    const r = raw().find((x) => String(x.id) === String(id));
    if (!r) return [];
    return VERIFY.filter(
      ([k, , f]) =>
        f(body[k]) !==
        f(k === "partyType" ? r._type : k === "balanceType" ? r._bal : r[k]),
    ).map((x) => x[1]);
  }
  const lockBtns = (on) =>
    $$(".pt-foot .pt-btn").forEach((b) => {
      b.disabled = on;
    });
  async function save(more) {
    if (FM.busy) return;
    collect();
    const form = FM;
    const result = checkPartyGst(form, true);
    const check = form.gst;
    const valid = await result;
    if (FM !== form || form.gst !== check || form.busy || !$("#pf")) return;
    if (!valid) {
      if (form.tab !== "gst") {
        form.tab = "gst";
        paintForm();
      }
      $("#pf_gstin")?.focus();
      return;
    }
    collect();
    if (normalizeGstin(form.v.gstin) !== check.number) return;
    const e = validate(),
      er = $("#pt-er");
    FM.err = e[0] || "";
    if (er) er.textContent = FM.err;
    if (e.length) {
      const f = $('[data-f="name"]');
      if (!FM.v.name.trim() && f) f.focus();
      if (FM.err === EMAIL_ERROR) $("#pf_email")?.focus();
      snack(e[0], 1);
      return;
    }
    const v = FM.v,
      edit = !!FM.id,
      body = {
        __native: 1,
        name: v.name.trim(),
        partyType: v.type,
        contactNumber: v.phone.replace(/[^\d+]/g, ""),
        email: v.email.trim(),
        address: v.addr.trim(),
        state: v.state,
        openingBalance: v.open === "" ? 0 : Number(v.open),
        balanceType: v.bt,
        creditLimit:
          v.credit === "" || Number(v.credit) === 0 ? null : Number(v.credit),
        category: v.cat || "General",
        priorityLevel: v.pri,
        avatarIndex: v.av,
        photoPath: v.photo || "",
        gstType: v.gstT,
        gstNumber: check.number,
        placeOfSupply: v.pos.trim(),
        asOfDate: v.asOf || null,
      };
    FM.busy = true;
    const sv = $("#pt-sv");
    lockBtns(true);
    try {
      const r = edit
        ? await Api.request("/parties/" + encodeURIComponent(FM.id), {
            method: "PUT",
            body,
          })
        : await Api.request("/parties", { method: "POST", body });
      const sp = r && r.party;
      const id = edit ? FM.id : sp && sp.id;
      await K.refreshAfterWrite(["parties"]);
      const miss = notStored(id, body);
      if (miss.length) {
        console.warn(
          "[JOYN] party",
          id,
          "fields not persisted by server:",
          miss.join(", "),
        );
        snack(
          (edit ? "Updated" : "Saved") +
            ", but the server did not keep: " +
            miss.join(", ") +
            ". Backend update required.",
          1,
        );
      } else
        snack(
          edit ? "Party updated successfully!" : "Party saved successfully!",
        );
      if (more && !edit) {
        FM = dForm(null);
        const f = $("#pf");
        if (f) {
          f.innerHTML = formBody();
          A.icons();
        }
        const er2 = $("#pt-er");
        if (er2) er2.textContent = "";
        lockBtns(false);
        window.scrollTo(0, 0);
        const n = $('[data-f="name"]');
        if (n) n.focus();
      } else {
        FM = null;
        A.go(edit ? "/parties/" + id : "/parties");
      }
    } catch (x) {
      FM.busy = false;
      lockBtns(false);
      const m = K.apiMsg(x);
      FM.err = m;
      if (er) er.textContent = m;
      snack(m || "Failed to save party.", 1);
    }
  }
  /* ---- form helpers ---- */
  async function creditDlg() {
    collect();
    const d = document.createElement("dialog");
    d.className = "pt-dlg";
    d.innerHTML = `<h3>Set Credit Limit</h3><input type="number" inputmode="decimal" min="0" step="any" placeholder="Enter credit limit amount" value="${esc(FM.v.credit)}" aria-label="Credit limit"><div class="bt"><button type="button" class="x" data-c>Cancel</button><button type="button" data-ok>Save</button></div>`;
    document.body.append(d);
    d.showModal();
    const i = $("input", d);
    i.focus();
    const done = () => {
      const n = i.value.trim();
      if (n !== "" && !(Number(n) >= 0)) {
        i.style.outline = "2px solid #dc2626";
        return;
      }
      FM.v.credit = n;
      d.close();
      paintForm();
    };
    d.onclick = (e) => {
      if (e.target === d || e.target.closest("[data-c]")) d.close();
      if (e.target.closest("[data-ok]")) done();
    };
    i.onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        done();
      }
    };
    d.addEventListener("close", () => d.remove());
  }
  function catDlg() {
    collect();
    const d = document.createElement("dialog");
    d.className = "pt-dlg";
    d.innerHTML = `<h3>New Category</h3><input type="text" maxlength="50" placeholder="Enter category name" aria-label="Category name"><div class="bt"><button type="button" class="x" data-c>Cancel</button><button type="button" data-ok>Add</button></div>`;
    document.body.append(d);
    d.showModal();
    const i = $("input", d);
    i.focus();
    const done = () => {
      const n = i.value.trim();
      if (!n) {
        d.close();
        return;
      }
      const s = catStore();
      s.add = [...new Set([...(s.add || []), n])];
      s.hide = (s.hide || []).filter((x) => x !== n);
      catSave(s);
      FM.cats.push(n);
      FM.v.cat = n;
      d.close();
      paintForm();
    };
    d.onclick = (e) => {
      if (e.target === d || e.target.closest("[data-c]")) d.close();
      if (e.target.closest("[data-ok]")) done();
    };
    i.onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        done();
      }
    };
    d.addEventListener("close", () => d.remove());
  }
  function catDel(c) {
    const d = document.createElement("dialog");
    d.className = "pt-dlg";
    d.innerHTML = `<h3>Delete Category?</h3><p>Remove "${esc(c)}" from your category list?</p><div class="bt"><button type="button" class="x" data-c>Cancel</button><button type="button" class="d" data-ok>Delete</button></div>`;
    document.body.append(d);
    d.showModal();
    d.onclick = (e) => {
      if (e.target === d || e.target.closest("[data-c]")) d.close();
      if (e.target.closest("[data-ok]")) {
        const s = catStore();
        s.add = (s.add || []).filter((x) => x !== c);
        s.hide = [...new Set([...(s.hide || []), c])];
        catSave(s);
        FM.cats = FM.cats.filter((x) => x !== c);
        if (FM.v.cat === c) FM.v.cat = "";
        const usedBy = all().filter((p) => p.cat === c).length;
        d.close();
        paintForm();
        if (usedBy)
          snack(
            `"${c}" is still used by ${usedBy} saved part${usedBy > 1 ? "ies" : "y"}, so it stays listed.`,
          );
      }
    };
    d.addEventListener("close", () => d.remove());
  }
  function listPick(title, list, cur, onPick, searchable) {
    const d = sheet(
      `<h3>${title}</h3><div class="bd">${searchable ? `<label class="ss">${ic("search")}<input type="search" placeholder="Search" aria-label="Search"></label>` : ""}<div id="pl"></div></div>`,
    );
    const paint = (q) => {
      $("#pl", d).innerHTML =
        list
          .filter((x) => x.toLowerCase().includes((q || "").toLowerCase()))
          .map(
            (x) =>
              `<button type="button" class="pt-opt ${x === cur ? "on" : ""}" data-o="${esc(x)}">${esc(x)}${x === cur ? `<span class="tick">${ic("check")}</span>` : ""}</button>`,
          )
          .join("") ||
        '<p style="text-align:center;color:#6b7280;font-size:13px">No match</p>';
      A.icons();
    };
    paint("");
    const i = $("input", d);
    if (i) i.oninput = () => paint(i.value);
    d.onclick = (e) => {
      if (e.target === d) {
        d.close();
        return;
      }
      const b = e.target.closest("[data-o]");
      if (b) {
        onPick(b.dataset.o);
        d.close();
      }
    };
  }
  function avatarSheet() {
    const d = sheet(
      `<h3>Choose an Avatar</h3><div class="bd"><div class="pt-avg">${AV.map((a, i) => `<button type="button" class="pt-avo" data-i="${i}" aria-label="Avatar ${i + 1}" style="background:linear-gradient(135deg,${a[1]},${a[2]})">${a[0]}</button>`).join("")}</div></div>`,
    );
    $$(".pt-avo", d).forEach((b) => {
      if (!FM.v.photo && +b.dataset.i === FM.v.av) {
        b.classList.add("on");
        b.insertAdjacentHTML(
          "beforeend",
          `<span class="ck">${ic("check")}</span>`,
        );
      }
    });
    A.icons();
    d.onclick = (e) => {
      if (e.target === d) {
        d.close();
        return;
      }
      const b = e.target.closest("[data-i]");
      if (b) {
        FM.v.av = +b.dataset.i;
        FM.v.photo = "";
        d.close();
        paintForm();
      }
    };
  }
  function photoSheet() {
    collect();
    const d = sheet(
      `<h3>Add Photo</h3><div class="bd"><button type="button" class="pt-opt" data-o="cam"><span class="oi">${ic("camera")}</span><span class="tt"><b>Camera</b></span>${ic("chevron-right").replace("<i ", '<i class="cv" ')}</button><button type="button" class="pt-opt" data-o="gal"><span class="oi">${ic("image")}</span><span class="tt"><b>Gallery</b></span>${ic("chevron-right").replace("<i ", '<i class="cv" ')}</button><button type="button" class="pt-opt" data-o="av"><span class="oi">${ic("smile")}</span><span class="tt"><b>Avatar</b></span>${ic("chevron-right").replace("<i ", '<i class="cv" ')}</button>${FM.v.photo ? `<button type="button" class="pt-opt" data-o="rm" style="color:#dc2626"><span class="oi" style="color:#dc2626">${ic("trash-2")}</span><span class="tt"><b>Remove photo</b></span></button>` : ""}<input type="file" accept="image/*" hidden id="pt-file"><input type="file" accept="image/*" capture="environment" hidden id="pt-cam"></div>`,
    );
    const f1 = $("#pt-file", d),
      f2 = $("#pt-cam", d),
      on = async (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        try {
          FM.v.photo = await shrink(f);
          d.close();
          paintForm();
        } catch (x) {
          snack("That image could not be used.", 1);
        }
      };
    f1.onchange = on;
    f2.onchange = on;
    d.onclick = (e) => {
      if (e.target === d) {
        d.close();
        return;
      }
      const b = e.target.closest("[data-o]");
      if (!b) return;
      const o = b.dataset.o;
      if (o === "cam") f2.click();
      else if (o === "gal") f1.click();
      else if (o === "av") {
        d.close();
        avatarSheet();
      } else if (o === "rm") {
        FM.v.photo = "";
        d.close();
        paintForm();
      }
    };
  }
  function shrink(file) {
    return new Promise((res, rej) => {
      if (!/^image\//.test(file.type)) return rej(new Error("type"));
      const r = new FileReader();
      r.onerror = rej;
      r.onload = () => {
        const im = new Image();
        im.onerror = rej;
        im.onload = () => {
          const S = 256,
            k = Math.min(1, S / Math.max(im.width, im.height)),
            c = document.createElement("canvas");
          c.width = Math.max(1, Math.round(im.width * k));
          c.height = Math.max(1, Math.round(im.height * k));
          c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
          res(c.toDataURL("image/jpeg", 0.82));
        };
        im.src = r.result;
      };
      r.readAsDataURL(file);
    });
  }
  async function contacts() {
    collect();
    if (!(navigator.contacts && navigator.contacts.select)) {
      snack("Your browser can’t open contacts. Please type the details.", 1);
      return;
    }
    try {
      const r = await navigator.contacts.select(["name", "tel", "email"], {
        multiple: false,
      });
      if (!r || !r.length) return;
      const c = r[0];
      if (c.name && c.name[0]) FM.v.name = c.name[0];
      if (c.tel && c.tel[0])
        FM.v.phone = String(c.tel[0])
          .replace(/[^\d+]/g, "")
          .replace(/^\+?91(?=\d{10}$)/, "");
      if (c.email && c.email[0]) FM.v.email = c.email[0];
      paintForm();
    } catch (e) {}
  }
  /* ============================ DETAIL ============================ */
  const pk = (r, ks) => {
    for (const k of ks) {
      if (r && r[k] !== undefined && r[k] !== null && r[k] !== "") return r[k];
    }
    return "";
  };
  const acts = (p) => {
    const mk = (k, r) => {
      const total = +pk(r, ["totalAmount", "total", "grandTotal"]) || 0,
        paid = +pk(r, ["paidAmount", "amountPaid", "receivedAmount"]) || 0;
      return {
        k,
        id: r.id,
        no: pk(r, [
          "invoiceNumber",
          "invoiceNo",
          "orderNo",
          "billNumber",
          "purchaseNumber",
          "orderNumber",
          "number",
        ]),
        date: String(
          pk(r, [
            "invoiceDate",
            "saleDate",
            "purchaseDate",
            "billDate",
            "orderDate",
            "date",
            "createdAt",
          ]),
        ).slice(0, 10),
        total,
        paid,
        due: Math.max(0, Math.round((total - paid) * 100) / 100),
      };
    };
    const mine = (r) =>
      String(pk(r, ["partyId", "customerId", "supplierId"])) === String(p.id);
    return [
      ...K.rows("sales")
        .filter(mine)
        .map((r) => mk("sale", r)),
      ...K.rows("purchases")
        .filter(mine)
        .map((r) => mk("purchase", r)),
    ].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  };
  const fmtD = (s) => {
    const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : s;
  };
  let detailLedger = null;
  function ledgerForDetails(p) {
    const epoch = Api.epoch(), parties = K.ST.parties.rows;
    if (detailLedger?.id === p.id && detailLedger.epoch === epoch && detailLedger.parties === parties)
      return detailLedger;
    const entry = { id: p.id, epoch, parties, ledger: null, error: null };
    detailLedger = entry;
    loadLedger(p).then((ledger) => { entry.ledger = ledger; }, (error) => { entry.error = error; })
      .finally(() => {
        if (detailLedger === entry && Api.epoch() === epoch) K.rerender();
      });
    return entry;
  }
  const detailBalance = (p) => detailLedger?.id === p.id && detailLedger.ledger
    ? detailLedger.ledger.close : p.bal;
  function detailPage(id) {
    K.ensure("parties");
    K.ensure("sales");
    K.ensure("purchases");
    K.setCurk(["parties", "sales", "purchases"]);
    const s = K.ST.parties;
    if (s.err)
      return `<div class="pt-app">${bar("Party Details", "/parties")}${K.errBox("parties")}</div>`;
    if (!s.rows)
      return `<div class="pt-app">${bar("Party Details", "/parties")}<div class="pt-list">${'<div class="pt-sk" style="height:200px"></div><div class="pt-sk"></div>'}</div></div>`;
    const p = byId(id);
    if (!p)
      return `<div class="pt-app">${bar("Party Details", "/parties")}<div class="pt-empty"><span class="e">${ic("users")}</span><h3>Party not found</h3><p>This party may have been deleted.</p><button type="button" class="pt-g" style="--c:#111111" data-pt="home2">Back to parties</button></div></div>`;
    const entry = K.Live.has("accessReports") ? ledgerForDetails(p) : null;
    const ledger = entry?.ledger;
    const A_ = acts(p);
    const { total: tot, paid, due } = ledger?.sales || A_.reduce((sales, x) => {
      if (x.k === "sale") {
        sales.total += x.total;
        sales.paid += Math.min(x.paid, x.total);
        sales.due += x.due;
      }
      return sales;
    }, { total: 0, paid: 0, due: 0 });
    const balance = ledger?.close ?? p.bal;
    const balanceLabel = ledger ? null : entry?.error || !entry ? "Balance unavailable" : "Loading balance…";
    const f = DT.f,
      vis = A_.filter(
        (x) =>
          f === "all" ||
          (f === "sales" && x.k === "sale") ||
          (f === "purchases" && x.k === "purchase") ||
          (f === "paid" && x.due <= 0.005) ||
          (f === "due" && x.due > 0.005),
      );
    const rec = balance >= 0,
      bal = Math.abs(balance),
      pri = PRI[p.pri] || PRI.medium;
    const tile = (i, l, v) =>
      `<div class="pt-tile"><div class="h">${ic(i)}${l}</div><b>${money(v)}</b></div>`;
    const chip = (k, l) =>
      `<button type="button" class="pt-qc pt-press ${f === k ? "on pt-g" : ""}" style="--c:#111111" data-pt="df:${k}">${l}</button>`;
    const ac = (x) =>
      `<button type="button" class="pt-ac pt-press" data-pt="act:${x.k}:${esc(x.id)}"><span class="a"><span class="pt-tag">${ic(x.k === "sale" ? "receipt" : "shopping-bag")}${x.k === "sale" ? "SALE" : "PURCHASE"}</span></span><span class="m"><b>${x.no ? "#" + esc(x.no) : "—"}</b><span>${ic("calendar")}${esc(fmtD(x.date))}</span></span><span class="c"><small>TOTAL</small><b>${money(x.total)}</b></span><span class="c"><small>${x.due > 0.005 ? "DUE" : "SETTLED"}</small><b style="color:${x.due > 0.005 ? "#dc2626" : "#16a34a"}">${x.due > 0.005 ? money(x.due) : "₹0.00"}</b></span><span class="pt-st2 ${x.due > 0.005 ? "due" : "paid"}">${x.due > 0.005 ? "DUE" : "PAID"}</span></button>`;
    const row = (i, l, v) =>
      v
        ? `<div class="pt-ir"><span class="pt-ico">${ic(i)}</span><span class="k">${l}</span><span class="v">${esc(v)}</span></div>`
        : "";
    const info = `<div class="pt-card pt-icard"><h3>Contact & Tax details</h3>${row("users", "Party type", TYPES.find((t) => t[0] === p.type)[1])}${row("phone", "Phone", p.phone)}${row("mail", "Email", p.email)}${row("map-pin", "Address", p.addr)}${row("map", "State", p.state)}${row("clipboard-check", "GST type", p.gstT)}${row("receipt", "GSTIN", p.gstin)}${row("map", "Place of supply", p.pos)}${row("credit-card", "Credit limit", p.credit > 0 ? money(p.credit) : "")}${row("wallet", "Opening balance", p.open > 0 ? money(p.open) + (p.bt === "toPay" ? " (To Pay)" : " (To Receive)") : "")}</div>`;
    const stc = bal < 0.005 ? "set" : rec ? "get" : "give",
      stl = stc === "set" ? "Settled" : rec ? "You get" : "You give";
    const dt = (c, i, l, v, sub) => ptTile(c, i, l, v, sub);
    return `<div class="pt-app ptd"><div class="pt-head ptl-head"><button type="button" class="pt-round ptl-back pt-press" data-pt="home" aria-label="Back to parties">${ic("arrow-left")}</button><div><h1>${esc(p.name)} <span class="ptl-chip ${balanceLabel ? "set" : stc}">${balanceLabel || stl}</span></h1><small>Party Details${p.code ? " • " + esc(p.code) : ""}</small></div><span class="sp"></span><div class="pt-acts ptd-acts">${btn("Add Sale", "dark", "receipt", 'data-pt="go:/sales/new"')}${balanceLabel ? "" : rec ? btn("Take Payment", "grn", "arrow-down-left", `data-pt="payp:in:${esc(p.id)}"`) : btn("Make Payment", "red", "arrow-up-right", `data-pt="payp:out:${esc(p.id)}"`)}<button type="button" class="ptl-ib pt-press" data-pt="edit:${esc(p.id)}" aria-label="Edit party" title="Edit">${ic("pencil")}</button><button type="button" class="ptl-ib pt-press" data-pt="more:${esc(p.id)}" aria-label="More options" title="More">${ic("more-horizontal")}</button></div></div>
  <div class="ptl-stats ptd-tiles">${dt("dk", "wallet", balanceLabel || (stc === "set" ? "Balance" : rec ? "Receivable" : "Payable"), balanceLabel ? "—" : money(bal), balanceLabel ? "" : stc === "set" ? "all settled" : A_.length + " transaction" + (A_.length === 1 ? "" : "s"))}${dt("", "receipt", "Total sales", money(tot), "billed to this party")}${dt("gr", "check-circle-2", "Paid", money(paid), "received so far")}${dt(due > 0.005 ? "rd2" : "", "alert-circle", "Due", money(due), due > 0.005 ? "pending on sales" : "no unpaid sales")}</div>
  ${entry?.error ? `<div class="pt-err" role="alert">Couldn’t load the party balance. <button type="button" class="pt-btn" data-pt="retry-balance">Try again</button></div>` : ""}
  <div class="pt-dgrid"><div class="pt-side"><div class="pt-dh"><div class="top">${avHtml(p, "lg")}<div style="min-width:0"><h2>${esc(p.name)}</h2><div class="pri"><span style="width:7px;height:7px;border-radius:50%;background:${pri.c};display:inline-block"></span>${pri.l}</div></div></div>
   <div class="pt-pills">${p.code ? `<span class="pt-pill">${ic("badge-check")}${esc(p.code)}</span>` : ""}<span class="pt-pill">${ic("tag")}${esc(p.cat)}</span>${p.phone ? `<span class="pt-pill">${ic("phone")}${esc(p.phone)}</span>` : ""}</div>
   <div class="pt-bal ${balanceLabel ? "set" : stc}"><div class="k">${balanceLabel || (stc === "set" ? "BALANCE" : rec ? "RECEIVABLE" : "PAYABLE")}</div><div class="v">${balanceLabel ? "—" : money(bal)}</div><div class="m">${ic("receipt")}${A_.length} transaction${A_.length === 1 ? "" : "s"}</div></div>
   <div class="pt-ha"><button type="button" class="pt-press" data-pt="remind:${esc(p.id)}">${ic("bell")}Reminder</button><button type="button" class="pt-press" data-pt="stmt:${esc(p.id)}">${ic("file-text")}Statement</button></div></div>${info}</div>
  <div class="pt-main">
   <div class="pt-sh"><span class="ib">${ic("clock")}</span><h2>Recent Activity</h2></div>
   <div class="pt-fl">${chip("all", "All")}${chip("sales", "Sales")}${chip("purchases", "Purchases")}${chip("paid", "Paid")}${chip("due", "Due")}</div>
   ${K.ST.sales.err || K.ST.purchases.err ? `<div class="pt-err">Some activity could not be loaded. Try again in a moment.</div>` : ""}
   ${!A_.length ? `<div class="pt-empty"><span class="e">${ic("receipt")}</span><h3>No activity yet</h3><p>Use "Add Sale" above to create the first bill for this party.</p></div>` : vis.length ? `<div class="pt-acl">${vis.map(ac).join("")}</div>` : `<div class="pt-empty"><span class="e">${ic("search")}</span><h3>No ${f} yet</h3></div>`}</div></div></div>`;
  }
  function moreSheet(id) {
    const p = byId(id);
    if (!p) return;
    const balance = detailBalance(p);
    const balancePending = detailLedger?.id === p.id && !detailLedger.ledger;
    const o = (i, t, s, a, c) =>
      `<button type="button" class="pt-opt" ${a} ${c ? `style="color:${c}"` : ""}><span class="oi" ${c ? `style="color:${c};background:${c}18"` : ""}>${ic(i)}</span><span class="tt"><b>${t}</b><small>${s}</small></span>${ic("chevron-right").replace("<i ", '<i class="cv" ')}</button>`;
    const d = sheet(
      `<h3>${esc(p.name)}</h3><div class="bd">${o("receipt", "Add Sale", "Create a new invoice", 'data-x="go:/sales/new"')}${balancePending ? "" : balance >= 0 ? o("arrow-down-left", "Take Payment", "Receive against balance", 'data-x="pay"', "#16a34a") : o("arrow-up-right", "Make Payment", "Pay against balance", 'data-x="pay"', "#c8202b")}${o("bell", "Send Reminder", "Nudge via SMS / WhatsApp", 'data-x="remind"', "#f59e0b")}${o("file-text", "Send Statement", "Export ledger as PDF", 'data-x="stmt"')}${o("trash-2", "Delete Party", "Remove this party", 'data-x="del"', "#dc2626")}</div>`,
    );
    d.onclick = (e) => {
      if (e.target === d) {
        d.close();
        return;
      }
      const b = e.target.closest("[data-x]");
      if (!b) return;
      const x = b.dataset.x;
      d.close();
      if (x.startsWith("go:")) A.go(x.slice(3));
      else if (x === "pay") openPay(balance >= 0 ? "in" : "out", id);
      else if (x === "remind") remind(id);
      else if (x === "stmt") stmt(id);
      else if (x === "del") del(id);
    };
  }
  const openPay = (dir, pid) => {
    if (window.JoynPayments) window.JoynPayments.open(dir, pid || "");
    else LMrun("pay-new");
  };
  function LMrun(a) {
    const b = document.createElement("button");
    b.dataset.lm = a;
    b.hidden = true;
    document.body.append(b);
    b.click();
    b.remove();
  }
  function remind(id) {
    const p = byId(id);
    if (!p) return;
    const ph = p.phone.replace(/\D/g, "");
    if (!ph) {
      snack("Add a phone number for this party first.", 1);
      return;
    }
    if (detailLedger?.id === p.id && !detailLedger.ledger) {
      snack("The current party balance is unavailable.", 1);
      return;
    }
    const balance = detailBalance(p);
    if (balance <= 0.005) {
      snack("Nothing is pending for this party.");
      return;
    }
    const msg = `Hi ${p.name}, a gentle reminder: ${money(balance)} is pending with us. Kindly clear it at your earliest convenience. Thank you.`,
      num = ph.length === 10 ? "91" + ph : ph;
    window.open(
      "https://wa.me/" + num + "?text=" + encodeURIComponent(msg),
      "_blank",
      "noopener",
    );
  }
  /* ---- statement: readable ledger (no ids, formatted dates, running balance recomputed in date order) ---- */
  const fmtDate = (s) => {
    const d = new Date(s);
    return isNaN(d)
      ? ""
      : d.toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        });
  };
  const STY = {
    Sale: ["receipt", "#111111"],
    Purchase: ["shopping-bag", "#111111"],
    "Payment In": ["arrow-down-left", "#16a34a"],
    "Payment Out": ["arrow-up-right", "#dc2626"],
    "Opening Balance": ["wallet", "#6b7280"],
    "Sale Receipt": ["arrow-down-left", "#16a34a"],
    "Purchase Payment": ["arrow-up-right", "#dc2626"],
  };
  const ledgerRows = (r) => r?.ledger || r?.transactions || r?.entries;
  const invoiceSources = {
    Sale: { collection: "sales", paid: ["receivedAmount", "paidAmount", "amountPaid"], type: "Sale Receipt" },
    Purchase: { collection: "purchases", paid: ["paidAmount", "amountPaid"], type: "Purchase Payment" },
  };
  async function loadLedger(p) {
    const r = await Api.request("/parties/" + encodeURIComponent(p.id) + "/statement");
    const rows = ledgerRows(r);
    if (!Array.isArray(rows)) throw new Error("The server did not return a party statement.");
    const invoices = Object.fromEntries(Object.entries(invoiceSources).map(([type, { collection }]) =>
      [type, new Map(K.rows(collection).map((order) => [String(order.id), order]))]));
    const missing = rows.filter((row) => invoiceSources[row?.type] && !invoices[row.type].has(String(row.id)));
    // The list APIs return recent invoices only. Resolve older statement entries by ID.
    for (let i = 0; i < missing.length; i += 6) {
      await Promise.all(missing.slice(i, i + 6).map(async ({ type, id }) => {
        if (!id) throw new Error("An invoice in the statement has no ID.");
        const { collection } = invoiceSources[type];
        const response = await Api.request("/" + collection + "/orders/" + encodeURIComponent(id));
        const order = response?.order || response?.data || response;
        if (String(order?.id) !== String(id)) throw new Error("The server did not return a statement invoice.");
        invoices[type].set(String(id), order);
      }));
    }
    return buildLedger(p, rows, invoices);
  }
  function buildLedger(p, rows, invoices) {
    const sales = { total: 0, paid: 0, due: 0 };
    const rowsIn = rows
      .filter((x) => x && x.id !== "opening" && x.type !== "Opening Balance")
      .flatMap((x) => {
        const row = {
          date: x.date,
          type: String(x.type || "Entry"),
          no: String(x.voucherNo || x.number || x.invoiceNo || x.receiptNo || ""),
          debit: +x.debit || 0,
          credit: +x.credit || 0,
        };
        const source = invoiceSources[x.type];
        if (!source) return [row];
        const order = invoices[x.type].get(String(x.id));
        const sale = x.type === "Sale", total = sale ? row.debit : row.credit;
        const paid = Math.min(total, Math.max(0, +pk(order, source.paid) || 0));
        if (sale) {
          sales.total += total;
          sales.paid += paid;
          sales.due += total - paid;
        }
        // The statement contains standalone payments. The invoice receipt is stored on the order.
        return paid > 0 ? [row, {
          ...row, type: source.type, debit: sale ? 0 : paid, credit: sale ? paid : 0,
        }] : [row];
      })
      .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
    const open = (p.bt === "toPay" ? -1 : 1) * p.open;
    let bal = open,
      dr = 0,
      cr = 0;
    const out = [
      {
        date: p.asOf || "",
        type: "Opening Balance",
        no: "",
        debit: open > 0 ? open : 0,
        credit: open < 0 ? -open : 0,
        bal: open,
      },
    ];
    rowsIn.forEach((x) => {
      bal = Math.round((bal + x.debit - x.credit) * 100) / 100;
      dr += x.debit;
      cr += x.credit;
      out.push({ ...x, bal });
    });
    return { rows: out, dr, cr, close: bal, open, sales };
  }
  function stmtHtml(p, L) {
    const bc = (v) => {
      const c = v > 0.005 ? "#16a34a" : v < -0.005 ? "#dc2626" : "#6b7280";
      return `<b style="color:${c}">${nf(v)}</b><small style="color:${c}">${v > 0.005 ? "Get" : v < -0.005 ? "Give" : "Settled"}</small>`;
    };
    const tile = (l, v, c) =>
      `<div class="pt-tile"><div class="h">${l}</div><b ${c ? `style="color:${c}"` : ""}>${v}</b></div>`;
    const cl = L.close,
      get = cl >= 0;
    return `<div class="pt-st" style="grid-template-columns:repeat(4,1fr)">${tile("Opening", (L.open < 0 ? "−" : "") + money(L.open))}${tile("Total Debit", money(L.dr))}${tile("Total Credit", money(L.cr))}${tile(cl > 0.005 ? "You'll Get" : cl < -0.005 ? "You'll Give" : "Settled", money(cl), cl > 0.005 ? "#16a34a" : cl < -0.005 ? "#dc2626" : "")}</div>
 <div class="pt-stw"><table class="pt-stt"><thead><tr><th>Date</th><th>Type</th><th>Voucher</th><th class="r">Debit</th><th class="r">Credit</th><th class="r">Balance</th></tr></thead><tbody>${L.rows
   .map((x) => {
     const t = STY[x.type] || ["file-text", "#111111"];
     return `<tr><td>${esc(fmtDate(x.date) || "—")}</td><td><span class="pt-ty" style="--c:${t[1]}">${ic(t[0])}${esc(x.type)}</span></td><td>${x.no ? esc(x.no) : "—"}</td><td class="r">${x.debit ? nf(x.debit) : "—"}</td><td class="r">${x.credit ? nf(x.credit) : "—"}</td><td class="r bl">${bc(x.bal)}</td></tr>`;
   })
   .join("")}</tbody></table></div>
 ${L.rows.length < 2 ? `<p class="pt-hint" style="justify-content:center;margin:14px 0 0">${ic("info")}No transactions yet for this party.</p>` : ""}`;
  }
  async function stmt(id) {
    const p = byId(id);
    if (!p) return;
    const d = document.createElement("dialog");
    d.className = "pt-dlg pt-stmt";
    d.innerHTML = `<div class="sh"><div><h3>Statement</h3><small>${esc(p.name)}${p.code ? " · " + esc(p.code) : ""}</small></div><span style="flex:1"></span><button type="button" class="pt-btn ghost" data-s="print" hidden>${ic("printer")}<span>Print</span></button><button type="button" class="pt-btn ghost" data-s="csv" hidden>${ic("download")}<span>CSV</span></button><button type="button" class="pt-round" data-s="x" aria-label="Close">${ic("x")}</button></div><div class="sb"><div class="pt-sk" style="height:140px;border-radius:12px"></div></div>`;
    document.body.append(d);
    d.showModal();
    A.icons();
    d.addEventListener("close", () => d.remove());
    let L = null;
    const csv = () => {
      const q = (v) => '"' + String(v).replace(/"/g, '""') + '"',
        lines = [
          ["Date", "Type", "Voucher", "Debit", "Credit", "Balance"]
            .map(q)
            .join(","),
        ];
      L.rows.forEach((x) =>
        lines.push(
          [fmtDate(x.date), x.type, x.no, x.debit || "", x.credit || "", x.bal]
            .map(q)
            .join(","),
        ),
      );
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv" }),
      );
      a.download = (
        "statement-" +
        p.name.replace(/[^\w]+/g, "-") +
        ".csv"
      ).toLowerCase();
      document.body.append(a);
      a.click();
      setTimeout(() => {
        URL.revokeObjectURL(a.href);
        a.remove();
      }, 500);
    };
    const print = () => {
      const w = window.open("", "_blank");
      if (!w) {
        snack("Allow pop-ups to print the statement.", 1);
        return;
      }
      w.document.write(
        `<!doctype html><meta charset="utf-8"><title>Statement - ${esc(p.name)}</title><style>body{font:13px system-ui,sans-serif;padding:24px;color:#111}h1{font-size:20px;margin:0}small{color:#6b7280}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{padding:7px 8px;border-bottom:1px solid #e4e4e8;text-align:left}th{font-size:11px;text-transform:uppercase;color:#6b7280}.r{text-align:right}</style><h1>Statement - ${esc(p.name)}</h1><small>${esc(p.phone || "")} ${esc(p.code || "")}</small><table><thead><tr><th>Date</th><th>Type</th><th>Voucher</th><th class="r">Debit</th><th class="r">Credit</th><th class="r">Balance</th></tr></thead><tbody>${L.rows.map((x) => `<tr><td>${esc(fmtDate(x.date))}</td><td>${esc(x.type)}</td><td>${esc(x.no || "—")}</td><td class="r">${x.debit ? nf(x.debit) : "—"}</td><td class="r">${x.credit ? nf(x.credit) : "—"}</td><td class="r">${nf(x.bal)} ${x.bal > 0.005 ? "Dr" : x.bal < -0.005 ? "Cr" : ""}</td></tr>`).join("")}</tbody></table><p><b>Closing balance: ${money(L.close)} ${L.close > 0.005 ? "(to receive)" : L.close < -0.005 ? "(to pay)" : ""}</b></p>`,
      );
      w.document.close();
      w.focus();
      setTimeout(() => w.print(), 250);
    };
    d.onclick = (e) => {
      const b = e.target.closest("[data-s]");
      if (e.target === d || (b && b.dataset.s === "x")) {
        d.close();
        return;
      }
      if (!b) return;
      if (b.dataset.s === "csv" && L) csv();
      else if (b.dataset.s === "print" && L) print();
      else if (b.dataset.s === "retry") {
        d.close();
        stmt(id);
      }
    };
    try {
      L = detailLedger?.id === p.id && detailLedger.ledger ? detailLedger.ledger : await loadLedger(p);
      $(".sb", d).innerHTML = stmtHtml(p, L);
      $$("[data-s=print],[data-s=csv]", d).forEach((x) => (x.hidden = false));
      A.icons();
    } catch (e) {
      $(".sb", d).innerHTML =
        `<div class="pt-empty" style="border:0"><span class="e">${ic("file-text")}</span><h3>Couldn’t load the statement</h3><p>${esc(K.apiMsg(e))}</p><button type="button" class="pt-btn dark" data-s="retry"><span>Try again</span></button></div>`;
      A.icons();
    }
  }
  async function del(id) {
    const p = byId(id);
    if (!p) return;
    if (!(await A.ask(`Delete "${p.name}"? This cannot be undone.`, "Delete")))
      return;
    try {
      await Api.request("/parties/" + encodeURIComponent(id), {
        method: "DELETE",
      });
      snack("Party deleted successfully!");
      await K.refreshAfterWrite(["parties"]);
      A.go("/parties");
    } catch (e) {
      snack(K.apiMsg(e), 1);
    }
  }
  /* ============================ ROUTER + EVENTS ============================ */
  function route(path) {
    const p = path.split("?")[0].replace(/\/+$/, "").split("/"),
      a = p[2],
      b = p[3];
    if (!a) return listPage();
    if (a === "new") return formPage(null);
    if (b === "edit") return formPage(a);
    return detailPage(a);
  }
  function boot() {
    K = window.JoynLiveModules.core;
    A = window.JoynApp;
    Api = window.JoynApi;
    window.JoynLiveModules.register("parties", route);
    A.after.push((path) => {
      if (detailLedger && path !== "/parties/" + detailLedger.id) detailLedger = null;
    });
    K.Live.onReset(() => {
      UI = dUI();
      FM = null;
      DT = { f: "all" };
      detailLedger = null;
    });
    let lp = null;
    document.addEventListener("pointerdown", (e) => {
      const c = e.target.closest && e.target.closest(".pt-cat[data-cat]");
      if (!c || !FM) return;
      clearTimeout(lp);
      lp = setTimeout(() => {
        lp = null;
        catDel(c.dataset.cat);
        c.dataset.lpd = "1";
      }, 650);
    });
    ["pointerup", "pointerleave", "pointercancel", "scroll"].forEach((t) =>
      document.addEventListener(
        t,
        () => {
          clearTimeout(lp);
        },
        true,
      ),
    );
    document.addEventListener("contextmenu", (e) => {
      const c = e.target.closest && e.target.closest(".pt-cat[data-cat]");
      if (c && FM) {
        e.preventDefault();
        catDel(c.dataset.cat);
      }
    });
    document.addEventListener("keydown", (e) => {
      const c = e.target.closest && e.target.closest(".pt-cat[data-cat]");
      if (!c) return;
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        c.click();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        catDel(c.dataset.cat);
      }
    });
    document.addEventListener("click", (e) => {
      if (!K) return;
      const b = e.target.closest("[data-pt]");
      if (!b || b.disabled) return;
      const [a, ...r] = b.dataset.pt.split(":"),
        v = r.join(":");
      if (a === "pay") {
        e.preventDefault();
        openPay(v);
        return;
      }
      if (a === "payp") {
        e.preventDefault();
        const [dr, ...ids] = v.split(":");
        openPay(dr, ids.join(":"));
        return;
      }
      if (b.dataset.lpd) {
        delete b.dataset.lpd;
        e.preventDefault();
        return;
      }
      const FN = {
        home: () => A.go("/parties"),
        home2: () => A.go("/parties"),
        go: () => A.go(v),
        new: () => {
          FM = null;
          A.go("/parties/new");
        },
        open: () => A.go("/parties/" + v),
        edit: () => {
          FM = null;
          A.go("/parties/" + v + "/edit");
        },
        more: () => moreSheet(v),
        showmore: () => {
          UI.shown += 50;
          paintList();
        },
        remind: () => remind(v),
        stmt: () => stmt(v),
        fo: () => {
          UI.fo = !UI.fo;
          const f = $("#pt-fc");
          if (f) f.classList.toggle("open", UI.fo);
          b.classList.toggle("on", UI.fo);
          b.classList.toggle("pt-g", UI.fo);
          b.setAttribute("aria-expanded", UI.fo);
        },
        q: () => {
          UI.quick = v;
          UI.shown = 50;
          paintList();
        },
        sb: () => {
          const m = SORTH[v];
          if (!m) return;
          UI.sort = UI.sort === m[0] ? m[1] : m[0];
          const sl = $('[data-ptf="sort"]');
          if (sl) sl.value = UI.sort;
          paintList();
        },
        fset: filterSettings,
        clear: () => {
          UI.f = dUI().f;
          UI.quick = "all";
          UI.shown = 50;
          paintFc();
          paintList();
        },
        qclr: () => {
          UI.q = "";
          const i = $('[data-ptf="q"]');
          if (i) {
            i.value = "";
            i.focus();
          }
          paintList();
        },
        "retry-balance": () => {
          detailLedger = null;
          K.rerender();
        },
        df: () => {
          DT.f = v;
          K.rerender();
        },
        act: () => {
          const [k, id] = [v.split(":")[0], v.split(":").slice(1).join(":")];
          A.go(k === "sale" ? "/sales/view/" + id : "/purchases/" + id);
        },
        cancel: () => {
          const back = FM && FM.id ? "/parties/" + FM.id : "/parties";
          FM = null;
          A.go(back);
        },
        save: () => save(false),
        savenew: () => save(true),
        tab: () => {
          collect();
          FM.tab = v;
          paintForm();
        },
        bt: () => {
          collect();
          FM.v.bt = v;
          paintForm();
        },
        cat: () => {
          collect();
          FM.v.cat = FM.v.cat === v ? "" : v;
          paintForm();
        },
        catnew: catDlg,
        credit: creditDlg,
        photo: photoSheet,
        contacts,
        pick: () => {
          collect();
          if (v === "state")
            listPick(
              "Select State",
              STATES,
              FM.v.state,
              (x) => {
                FM.v.state = x;
                paintForm();
              },
              true,
            );
          else if (v === "gstT")
            listPick(
              "GST Type",
              GST_TYPES,
              FM.v.gstT,
              (x) => {
                FM.v.gstT = x;
                paintForm();
              },
              false,
            );
        },
      };
      e.preventDefault();
      (FN[a] || (() => {}))();
    });
    document.addEventListener("input", (e) => {
      const t = e.target;
      if (!K || !t.dataset) return;
      if (t.dataset.ptf === "q") {
        UI.q = t.value;
        UI.shown = 50;
        paintList();
        return;
      }
      if (t.dataset.ptf && UI.f[t.dataset.ptf] !== undefined) {
        UI.f[t.dataset.ptf] = t.value;
        UI.shown = 50;
        paintList();
        const n = nFilters();
        return;
      }
      if (FM && t.dataset.f && t.closest("#pf")) {
        FM.v[t.dataset.f] = t.value;
        if (t.dataset.f === "gstin") checkPartyGst(FM, false);
        paintFT();
        if (t.dataset.f === "pri") {
          const c = priC(t.value),
            i = $("#ico_pri");
          if (i) {
            i.style.background = c + "1f";
            i.style.color = c;
          }
        }
      }
    });
    document.addEventListener("change", (e) => {
      const t = e.target;
      if (!K || !t.dataset) return;
      if (t.dataset.ptf === "sort") {
        UI.sort = t.value;
        paintList();
        return;
      }
      if (t.dataset.ptf && UI.f[t.dataset.ptf] !== undefined) {
        UI.f[t.dataset.ptf] = t.value;
        UI.shown = 50;
        paintFc();
        paintList();
      }
      if (FM && t.dataset.f && t.closest("#pf")) {
        FM.v[t.dataset.f] = t.value;
        paintFT();
        if (t.dataset.f === "pri" || t.dataset.f === "type") {
          /* keep selects in sync; colour handled on input */
        }
      }
    });
    document.addEventListener("keydown", (e) => {
      if (
        e.key === "Enter" &&
        FM &&
        e.target.closest &&
        e.target.closest("#pf") &&
        e.target.tagName === "INPUT" &&
        e.target.type !== "date"
      ) {
        e.preventDefault();
        save(false);
      }
    });
  }
  window.JoynParties = { boot };
})();
