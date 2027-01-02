/* ============================================================================
   JOYN — LIVE MODE (Phase 1): business selection, permissions, real-data dashboard.
   Only active when the app is NOT in demo mode. Never reads mock data. Never persists business data locally.
   Field names: items/parties/verify/my-businesses are DOCUMENTED in the developer guide. For sales, purchases, items/summary
   and cash flow the guide gives no response schema, so candidate keys are listed explicitly below (UNVERIFIED) and a metric
   that cannot be found is shown as "Unavailable" — never invented. See docs/PHASE1-REPORT.md.
   ========================================================================== */
(() => {
  "use strict";
  const A = window.JoynApp,
    Api = window.JoynApi,
    Auth = window.JoynAuth,
    C = window.JOYN || {},
    { esc, ic, seeIt, emptyS, go, toast, sum } = A,
    CUR = C.CURRENCY || "₹";
  const resetHooks = [];
  const reset = () =>
    resetHooks.forEach((f) => {
      try {
        f();
      } catch (e) {}
    });
  const L = {
    active: !!A.LIVE,
    businesses: [],
    biz: null,
    data: null,
    errors: {},
    loading: false,
    loadedFor: null,
  };
  const $ = (s, r = document) => r.querySelector(s);
  const R = (v) =>
    CUR +
    Number(v || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  const num = (v) => {
    const n = typeof v === "string" ? parseFloat(v) : v;
    return Number.isFinite(n) ? n : null;
  };
  const pick = (o, ks) => {
    if (!o || typeof o !== "object") return undefined;
    for (const k of ks) if (o[k] != null) return o[k];
  };
  const rowsOf = (d, ks) => {
    if (!d) return null;
    for (const k of ks) if (Array.isArray(d[k])) return d[k];
    if (Array.isArray(d.data)) return d.data;
    if (d.data && typeof d.data === "object") {
      for (const k of ks) if (Array.isArray(d.data[k])) return d.data[k];
    }
    const a = Object.values(d).find(Array.isArray);
    return a || [];
  };
  /* ---- permissions (UI convenience only — the backend enforces access) ---- */
  const isOwner = (b) =>
    !!b &&
    (b.isOwner === true || String(b.userRole || "").toLowerCase() === "owner");
  const has = (k) => {
    const b = L.biz;
    if (!b) return false;
    return isOwner(b) || !!(b.permissions && b.permissions[k]);
  };
  const hasAny = (...k) => k.some(has);
  const NEED = {
    sales: ["accessSales"],
    purchases: ["accessPurchase"],
    items: ["accessInventory"],
    inventory: ["accessInventory"],
    barcodes: ["accessInventory"],
    labels: ["accessInventory"],
    reports: ["accessReports"],
    team: ["accessAdmin"],
    parties: ["accessSales", "accessPurchase"],
    payments: ["accessSales", "accessPurchase"],
  };
  function can(path) {
    const seg = (path || "/").split("/")[1] || "";
    if (
      !seg ||
      ["more", "businesses", "settings", "notifications"].includes(seg)
    )
      return true;
    const n = NEED[seg];
    return n ? n.some(has) : true;
  }
  /* ---- business context ---- */
  function setList(list) {
    L.businesses = (Array.isArray(list) ? list : []).filter(
      (b) => b && typeof b.id === "string" && b.id,
    );
  }
  function init(list) {
    setList(list);
    const stored = Api.businessId();
    let b =
      L.businesses.find((x) => x.id === stored) ||
      null; /* Phase 1: only a REMEMBERED (this tab, server-validated) business is restored on refresh; a lone business is no longer auto-opened */
    L.biz = b || null;
    Api.setBusiness(b ? b.id : null);
    L.data = null;
    L.loadedFor = null;
    reset();
    if (b) load();
  }
  function select(id) {
    const b = L.businesses.find((x) => x.id === id);
    if (!b) {
      toast("That business is not available to you.", 1);
      return;
    }
    Api.setBusiness(b.id);
    L.biz = b;
    L.data = null;
    L.errors = {};
    L.loadedFor = null;
    reset();
    load();
    go("/");
    A.route();
  }
  function apply(list) {
    const before = JSON.stringify(
      L.biz && [L.biz.id, L.biz.permissions, L.biz.userRole],
    );
    setList(list);
    if (L.biz) {
      const n = L.businesses.find((x) => x.id === L.biz.id);
      if (!n) {
        L.biz = null;
        Api.setBusiness(null);
        L.data = null;
        L.loadedFor = null;
        reset();
        toast("Your access to that business has changed.", 1);
        go("/businesses");
        A.route();
        return;
      }
      L.biz = n;
    }
    if (
      L.biz &&
      JSON.stringify([L.biz.id, L.biz.permissions, L.biz.userRole]) !== before
    ) {
      load(true);
    }
  }
  /* ---- Phase 1 additions: fresh list, validated choose, adopt a newly created business ---- */
  async function refreshList() {
    const x = await Auth.session();
    if (x === null) {
      location.replace("login.html#expired");
      return null;
    }
    if (x && x.businesses) {
      setList(x.businesses);
      return L.businesses;
    }
    return null;
  } /* null = could not tell (network/server): keep the cached list */
  let choosing = false;
  /* Single entry point for "open this business": re-reads the list (fresh permissions / membership) then calls the ONE select(). */
  async function choose(id) {
    if (choosing) return;
    choosing = true;
    try {
      try {
        await refreshList();
      } catch (e) {}
      if (L.biz && L.biz.id === id && L.businesses.some((x) => x.id === id)) {
        L.focus = false;
        go("/");
        A.route();
        return;
      } /* already active: just return to the dashboard */
      select(id);
    } finally {
      choosing = false;
    }
  }
  /* After a business was created: take the SERVER's list (already fetched by the caller) and activate the new business by ID. */
  function adopt(list, id) {
    setList(list);
    if (!L.businesses.some((x) => x.id === id)) return false;
    select(id);
    return true;
  }
  /* ---- data loading (one pass per business; stale responses are discarded) ---- */
  const EP = Object.assign(
    { sales: ["/sales/orders"], purchases: ["/purchases/orders"] },
    C.ENDPOINTS || {},
  );
  async function firstOk(paths) {
    let last;
    for (const p of paths) {
      try {
        return await Api.request(p);
      } catch (e) {
        last = e;
        if (!(e.status === 404)) throw e;
      }
    }
    throw last;
  }
  async function load(force) {
    if (!L.biz) return;
    if (!force && L.loadedFor === L.biz.id) return;
    const id = L.biz.id,
      my = Api.epoch();
    L.loadedFor = id;
    L.loading = true;
    L.data = {};
    L.errors = {};
    A.route();
    const calls = { profile: () => Api.request("/business/profile") };
    if (hasAny("accessSales", "accessPurchase"))
      calls.parties = () => Api.request("/parties");
    if (has("accessInventory")) {
      calls.summary = () => Api.request("/items/summary");
      calls.items = () => Api.request("/items");
    }
    if (has("accessSales")) {
      calls.sales = () => firstOk(EP.sales);
      calls.payments = () => Api.request("/payments");
    }
    if (has("accessPurchase")) calls.purchases = () => firstOk(EP.purchases);
    if (has("accessReports"))
      calls.cash = () => Api.request("/reports/cashflow");
    const ks = Object.keys(calls),
      res = await Promise.allSettled(ks.map((k) => calls[k]()));
    if (my !== Api.epoch() || !L.biz || L.biz.id !== id)
      return; /* switched business meanwhile: drop everything */
    ks.forEach((k, i) => {
      const r = res[i];
      if (r.status === "fulfilled") L.data[k] = r.value;
      else if (!(r.reason && r.reason.kind === "stale")) L.errors[k] = r.reason;
    });
    const pr = profile();
    if (pr && pr.ownerName && /^User \d{3,4}$/.test(A.U.name || ""))
      A.U.name =
        pr.ownerName; /* server gives a placeholder name for new accounts; prefer the real owner name */
    L.loading = false;
    L.loadedAt = Date.now();
    L.play = true;
    A.route();
  }
  const bizName = () => {
    const p = profile();
    return (
      (p && p.businessName) ||
      (L.biz && L.biz.businessName) ||
      "Select business"
    );
  };
  const profile = () => {
    const d = L.data && L.data.profile;
    return (
      d &&
      (d.business ||
        d.profile ||
        (d.data && !Array.isArray(d.data) ? d.data : null) ||
        d)
    );
  };
  /* ---- views ---- */
  const na = (t) =>
    `<span class="na" title="The server does not provide this figure for this business">Not available</span>`;
  const norm = (rows, m) =>
    rows == null
      ? null
      : rows.map((r) => ({
          date: String(pick(r, m.date) || "").slice(0, 10),
          total: num(pick(r, m.total)),
          paid: num(pick(r, m.paid)),
          party: pick(r, m.party) || "",
          no: pick(r, m.no),
          ts: String(pick(r, ["createdAt", "updatedAt"]) || ""),
          lines: pick(r, ["items", "lineItems", "orderItems"]),
        }));
  const SM = {
    date: ["invoiceDate", "saleDate", "orderDate", "date", "createdAt"],
    total: ["totalAmount", "total", "grandTotal"],
    paid: ["paidAmount", "amountPaid", "receivedAmount"],
    party: ["partyName", "customerName"],
    no: ["invoiceNumber", "invoiceNo", "orderNumber", "number"],
  };
  const PM = {
    date: [
      "purchaseDate",
      "billDate",
      "invoiceDate",
      "orderDate",
      "date",
      "createdAt",
    ],
    total: ["totalAmount", "total", "grandTotal"],
    paid: ["paidAmount", "amountPaid"],
    party: ["partyName", "supplierName"],
    no: ["orderNo", "billNumber", "purchaseNumber", "invoiceNumber", "number"],
  };
  /* ---- Bento dashboard ----------------------------------------------------------------------------------------------------------
   Every figure is computed from the same list endpoints the module screens use (parties, items, sales/orders, purchases/orders, payments),
   so the dashboard and the screens can never disagree. Nothing is invented: a figure that cannot be computed shows "Not available". */
  const ymKey = (d) =>
    d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  const r2 = (v) => Math.round(v * 100) / 100;
  const inr = (v) => {
    const n = Number(v) || 0,
      a = Math.abs(n),
      sg = n < -0.005 ? "−" : "";
    return (
      sg +
      (Math.abs(a - Math.round(a)) < 0.005
        ? CUR +
          Math.round(a).toLocaleString(undefined, { maximumFractionDigits: 0 })
        : R(a))
    );
  };
  const fmt = (v, f) =>
    f === "inr"
      ? inr(v)
      : f === "pct"
        ? Math.round(v) + "%"
        : Math.round(v).toLocaleString();
  const AVC = [
    "#c8202b",
    "#1c1917",
    "#d97706",
    "#2563eb",
    "#16a34a",
    "#7c3aed",
  ];
  const avc = (s) => {
    let h = 0;
    for (const c of String(s || "?")) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return AVC[h % AVC.length];
  };
  const greet = () => {
    const h = new Date().getHours();
    return h < 5
      ? "Working late"
      : h < 12
        ? "Good morning"
        : h < 17
          ? "Good afternoon"
          : "Good evening";
  };
  const smooth = (pts) =>
    pts.reduce(
      (d, p, i) =>
        i
          ? d +
            ` C${((pts[i - 1][0] + p[0]) / 2).toFixed(1)},${pts[i - 1][1].toFixed(1)} ${((pts[i - 1][0] + p[0]) / 2).toFixed(1)},${p[1].toFixed(1)} ${p[0].toFixed(1)},${p[1].toFixed(1)}`
          : `M${p[0].toFixed(1)},${p[1].toFixed(1)}`,
      "",
    );
  const cnt = (k, v, f) => `data-count="${v}" data-fmt="${f}" data-k="${k}"`;
  const payRows = (d) => {
    const rows = d ? rowsOf(d, ["payments"]) : null;
    return rows == null
      ? null
      : rows.map((p) => ({
          date: String(
            pick(p, ["paymentDate", "date", "createdAt"]) || "",
          ).slice(0, 10),
          ts: String(pick(p, ["createdAt", "updatedAt"]) || ""),
          amount: num(pick(p, ["amount", "receivedAmount"])),
          party: pick(p, ["partyName"]) || "",
          out:
            Number(pick(p, ["isPaymentOut"])) === 1 ||
            pick(p, ["isPaymentOut"]) === true,
          mode: pick(p, ["paymentMode", "paymentType"]) || "",
        }));
  };
  function bentoModel() {
    const D = L.data || {},
      now = new Date(),
      M = {};
    const parties = D.parties ? rowsOf(D.parties, ["parties"]) : null;
    if (parties) {
      let g = 0,
        v = 0,
        gn = 0,
        vn = 0;
      parties.forEach((p) => {
        const b = num(p.currentBalance) || 0,
          s = /pay/i.test(p.balanceType || "") ? -b : b;
        if (s > 0.005) {
          g += s;
          gn++;
        } else if (s < -0.005) {
          v -= s;
          vn++;
        }
      });
      M.get = { v: r2(g), n: gn };
      M.give = { v: r2(v), n: vn };
    }
    const items = D.items ? rowsOf(D.items, ["items"]) : null;
    if (items) {
      const st = (i) => num(i.stockQuantity) || 0,
        low = items
          .filter(
            (i) =>
              (num(i.lowStockAlert) || 0) > 0 && st(i) <= num(i.lowStockAlert),
          )
          .sort((a, b) => st(a) - st(b));
      M.inv = {
        n: items.length,
        value: r2(
          sum(items, (i) => Math.max(0, st(i)) * (num(i.purchasePrice) || 0)),
        ),
        low,
        healthy: items.length
          ? Math.round(((items.length - low.length) / items.length) * 100)
          : null,
        st,
      };
    }
    const series = (rows) =>
      rows && rows.every((r) => r.total != null)
        ? [...Array(6)].map((_, i) => {
            const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1),
              k = ymKey(d);
            return {
              l: d.toLocaleString(undefined, { month: "short" }),
              v: r2(
                sum(
                  rows.filter((r) => r.date.startsWith(k)),
                  (r) => r.total,
                ),
              ),
            };
          })
        : null;
    const sales = D.sales
        ? norm(rowsOf(D.sales, ["sales", "invoices", "orders"]), SM)
        : null,
      purch = D.purchases
        ? norm(rowsOf(D.purchases, ["purchases", "bills", "orders"]), PM)
        : null,
      pays = payRows(D.payments);
    M.sales = series(sales);
    M.purch = series(purch);
    if (sales && sales.every((r) => r.total != null && r.paid != null)) {
      const u = sales.filter((r) => r.total - r.paid > 0.005);
      M.unpaid = { n: u.length, due: r2(sum(u, (r) => r.total - r.paid)) };
    }
    const recent = [];
    if (sales)
      sales.forEach((r) =>
        recent.push({
          t: "Sale",
          no: r.no,
          party: r.party,
          date: r.date,
          ts: r.ts || "",
          amt: r.total,
          st:
            r.total == null || r.paid == null
              ? ""
              : r.paid >= r.total - 0.005
                ? "Paid"
                : r.paid > 0.005
                  ? "Partial"
                  : "Unpaid",
          go: "/sales",
        }),
      );
    if (purch)
      purch.forEach((r) =>
        recent.push({
          t: "Purchase",
          no: r.no,
          party: r.party,
          date: r.date,
          ts: r.ts || "",
          amt: r.total,
          st: "Billed",
          go: "/purchases",
        }),
      );
    if (pays)
      pays.forEach((p) =>
        recent.push({
          t: p.out ? "Payment out" : "Payment in",
          no: null,
          party: p.party,
          date: p.date,
          ts: p.ts,
          amt: p.amount,
          st: p.mode,
          go: "/payments",
        }),
      );
    recent.sort((a, b) => (b.date + b.ts).localeCompare(a.date + a.ts));
    M.recent = recent.slice(0, 5);
    M.haveRecent = !!(sales || purch || pays);
    return M;
  }
  const noData = (k, msg) =>
    `<span class="nd">${msg || "Not available"}</span>${L.errors[k] ? `<button class="lnk" data-act="liverefresh">Retry</button>` : ""}`;
  function bento() {
    const D = L.data || {},
      E = L.errors,
      S = has("accessSales"),
      P = has("accessPurchase"),
      I = has("accessInventory"),
      PT = hasAny("accessSales", "accessPurchase");
    const nm = (A.U.name || "").split(/\s+/)[0],
      hello =
        nm && !/^User$/i.test(nm) ? `${greet()}, ${esc(nm)}.` : `${greet()}.`;
    const upd = L.loadedAt
      ? `Updated ${new Date(L.loadedAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`
      : "";
    const head = `<div class="dh"><div><p class="kick">${esc(new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }))} · ${esc(bizName())}</p><h1 class="pt dgreet">${hello}<br><span>Here’s your business today.</span></h1></div><div class="dact">${upd ? `<span class="upd">${upd}</span>` : ""}<button class="rf" data-act="liverefresh" aria-label="Refresh dashboard data" title="Refresh">${ic("refresh-cw")}</button>${can("/sales") ? `<button class="b red pillbtn" data-go="/sales/new">${ic("plus")}New sale</button>` : ""}</div></div>`;
    if (!(S || P || I || PT))
      return (
        head +
        `<div class="card">${emptyS("lock", "No sections available", "Your role has no module access in this business.")}</div>`
      );
    if (L.loading && !Object.keys(D).length)
      return (
        head +
        `<div class="bento full skl" aria-busy="true"><span class="sr">Loading your dashboard…</span>${[...Array(9)].map((_, i) => `<div class="bt sk-t" style="--i:${i}"><i></i><i></i><i></i></div>`).join("")}</div>`
      );
    const m = bentoModel(),
      failed = Object.keys(E),
      month = new Date().toLocaleString(undefined, { month: "long" });
    let i = 0;
    const ix = () => `style="--i:${i++}"`;
    /* hero: sales this month + 6-month trend */
    const hero = () => {
      if (!S) return "";
      const s = m.sales;
      if (!s)
        return `<section class="bt bhero" ${ix()}><small>Total sales</small><div class="bbig">${noData("sales")}</div></section>`;
      const cur = s[5].v,
        prev = s[4].v,
        gr = prev > 0 ? Math.round(((cur - prev) / prev) * 100) : null,
        mx = Math.max(...s.map((x) => x.v)) * 1.12 || 1,
        W = 480,
        H = 130;
      const pts = s.map((x, k) => [
          ((k + 0.5) * W) / 6,
          H - 10 - (x.v / mx) * (H - 26),
        ]),
        line = smooth(pts),
        ar = `${line} L${pts[5][0].toFixed(1)},${H} L${pts[0][0].toFixed(1)},${H} Z`;
      const badge =
        gr != null
          ? `<span class="badge ${gr < 0 ? "dn" : ""}">${ic(gr < 0 ? "trending-down" : "trending-up")}${gr >= 0 ? "+" : ""}${gr}% vs ${s[4].l}</span>`
          : `<span class="badge">${cur > 0 ? "First sales on record" : "No sales yet this month"}</span>`;
      return `<section class="bt bhero" ${ix()} aria-label="Sales this month"><small>Total sales · ${esc(month)}</small><div class="bbig"><span ${cnt("hero", cur, "inr")}>${inr(cur)}</span></div>${badge}
  <div class="chartw"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="hg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".34"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><path d="${ar}" fill="url(#hg)"/><path d="${line}" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>${pts.map((p, k) => `<i class="dot${k === 5 ? " last" : ""}" style="left:${((p[0] / W) * 100).toFixed(2)}%;top:${((p[1] / H) * 100).toFixed(2)}%" title="${s[k].l}: ${inr(s[k].v)}"></i>`).join("")}</div>
  <div class="mlab" aria-hidden="true">${s.map((x) => `<span>${x.l}</span>`).join("")}</div><p class="sr">Sales by month: ${s.map((x) => `${x.l} ${inr(x.v)}`).join(", ")}.</p></section>`;
    };
    const gg = (k, lab, cls, tail, cap) => {
      if (!PT) return "";
      const o = m[k];
      return `<section class="bt ${cls}" ${ix()}><small>${lab}</small>${o ? `<div class="bnum"><span ${cnt(k, o.v, "inr")}>${inr(o.v)}</span></div><div class="mini"><span>${o.n} ${o.n === 1 ? cap[0] : cap[1]}</span><b>${tail}</b></div>` : `<div class="bnum">${noData("parties")}</div>`}</section>`;
    };
    const inv = () => {
      if (!I) return "";
      const v = m.inv;
      if (!v)
        return `<section class="bt stock" ${ix()}><h2>Inventory health</h2><div>${noData("items")}</div></section>`;
      const c = 2 * Math.PI * 44,
        p = v.healthy;
      return `<section class="bt stock" ${ix()}><h2>Inventory health</h2><div class="sr2"><div class="bring"><svg width="110" height="110" viewBox="0 0 110 110" aria-hidden="true"><circle cx="55" cy="55" r="44" fill="none" stroke="#e8e1d6" stroke-width="11"/>${p != null ? `<circle class="ringp" cx="55" cy="55" r="44" fill="none" stroke="${p < 60 ? "#c8202b" : "#1c1917"}" stroke-width="11" stroke-linecap="round" stroke-dasharray="${((c * p) / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 55 55)" style="--c:${c.toFixed(1)}"/>` : ""}</svg><b>${p != null ? `<span ${cnt("ring", p, "pct")}>${p}%</span>` : "–"}</b></div><div><small>Stock value</small><div class="bnum"><span ${cnt("stock", v.value, "inr")}>${inr(v.value)}</span></div></div></div>
  <div class="rows"><div class="mini"><span>Total items</span><b>${v.n}</b></div><div class="mini"><span>Low stock</span><b class="${v.low.length ? "neg" : ""}">${v.low.length}</b></div></div></section>`;
    };
    const attn = () => {
      if (!I) return "";
      const v = m.inv;
      if (!v)
        return `<section class="bt act" ${ix()}><small>Needs attention</small><div>${noData("items")}</div></section>`;
      if (!v.low.length)
        return `<section class="bt act ok" ${ix()}><small>Stock check</small><b class="at">${v.n ? "All stocked up" : "No items yet"}</b><div class="ar"><span class="okic">${ic("check")}</span><a class="btn2" href="#/items">${v.n ? "View items" : "Add items"}</a></div></section>`;
      const w = v.low[0],
        q = v.st(w);
      return `<section class="bt act" ${ix()}><small>Needs attention</small><b class="at">${esc(w.name)} is ${q <= 0 ? "out of stock" : "running low"}</b><div class="ar"><div class="bnum"><span ${cnt("low", q, "int")}>${q}</span><span class="u"> ${esc(w.unit || "pcs")}</span>${v.low.length > 1 ? `<em>+${v.low.length - 1} more</em>` : ""}</div><a class="btn2" href="#/inventory">Review stock</a></div></section>`;
    };
    const pur = () => {
      if (!P) return "";
      const s = m.purch;
      if (!s)
        return `<section class="bt purch" ${ix()}><small>Purchases</small><div class="bnum">${noData("purchases")}</div></section>`;
      const mx = Math.max(...s.map((x) => x.v)) || 1;
      return `<section class="bt purch" ${ix()}><small>Purchases · ${esc(s[5].l)}</small><div class="bnum"><span ${cnt("purch", s[5].v, "inr")}>${inr(s[5].v)}</span></div><div class="bbars" role="img" aria-label="Purchases by month: ${s.map((x) => `${x.l} ${inr(x.v)}`).join(", ")}">${s.map((x, k) => `<i class="${k === 5 ? "hl" : ""}" style="height:${x.v > 0 ? Math.max(8, Math.round((x.v / mx) * 100)) : 6}%;--k:${k}" title="${x.l}: ${inr(x.v)}"></i>`).join("")}</div></section>`;
    };
    const unp = () => {
      if (!S) return "";
      const u = m.unpaid;
      if (!u)
        return `<section class="bt unp" ${ix()}><small>Unpaid invoices</small><div class="bnum">${noData("sales")}</div></section>`;
      return `<section class="bt unp" ${ix()}><small>Unpaid invoices</small><div class="bnum"><span ${cnt("unp", u.n, "int")}>${u.n}</span></div><div class="mini"><span>${u.n ? "to collect" : "all settled"}</span><b>${u.n ? `<span ${cnt("due", u.due, "inr")}>${inr(u.due)}</span>` : ic("check")}</b></div></section>`;
    };
    const txn = () => {
      if (!PT) return "";
      return `<section class="bt tx" ${ix()}><h2>Recent transactions</h2>${
        m.recent.length
          ? `<ul class="txl">${m.recent
              .map((r) => {
                const who = r.party || r.t;
                return `<li><a href="#${r.go}"><span class="lav" style="background:${avc(who)}" aria-hidden="true">${esc(String(who)[0].toUpperCase())}</span><span class="lm"><b>${r.t}${r.no ? " #" + esc(r.no) : ""}</b><small>${esc(r.party || "—")} · ${esc(r.date || "")}</small></span><span class="la"><b>${r.amt == null ? "—" : R(r.amt)}</b>${r.st ? `<small class="s-${String(r.st).toLowerCase()}">${esc(r.st)}</small>` : ""}</span></a></li>`;
              })
              .join("")}</ul>`
          : m.haveRecent
            ? `<div class="empt">${emptyS("receipt", "No transactions yet", "Your latest sales, purchases and payments will appear here.")}</div>`
            : `<div class="bnum">${noData("sales")}</div>`
      }</section>`;
    };
    const qa = () => {
      const LO = A.leftover();
      return LO.length
        ? `<section class="bt qa" ${ix()}><h2>Quick actions</h2><div class="qg">${LO.map((n) => `<a class="bq" href="#${n[0]}"><span>${ic(n[1])}</span>${n[2]}</a>`).join("")}</div></section>`
        : "";
    };
    const tiles = [
      hero(),
      gg("get", "You’ll get", "get", "receivable", ["party", "parties"]),
      gg("give", "You’ll give", "give", "payable", ["supplier", "suppliers"]),
      inv(),
      attn(),
      pur(),
      txn(),
      qa(),
      unp(),
    ];
    const full = S && P && I && PT && tiles.every(Boolean);
    return (
      head +
      (failed.length
        ? `<div class="note">Some information could not be loaded (${failed.map((k) => ({ parties: "parties", summary: "inventory summary", items: "items", sales: "sales", purchases: "purchases", payments: "payments", cash: "cash flow", profile: "profile" })[k] || k).join(", ")}). Affected tiles say “Not available”.</div>`
        : "") +
      `<div class="bento ${full ? "full" : "part"}">${tiles.join("")}</div>` +
      (window.JoynDash ? window.JoynDash.render() : "")
    );
  }
  function dashboard() {
    const t = A.tab ? A.tab() : "dash";
    if (t === "dash" && A.homeTabs && A.homeDash)
      return A.homeTabs("dash") + A.homeDash();
    return (A.homeTabs ? A.homeTabs("ov") : "") + bento();
  }
  function profilePage() {
    const p = profile() || {},
      U = A.U,
      own = isOwner(L.biz),
      role = own ? "Owner" : (L.biz && L.biz.userRole) || "Staff";
    const G = [
      [
        "Business",
        [
          ["businessType", "Business type"],
          ["businessCategory", "Category"],
          ["gstNumber", "GSTIN"],
        ],
      ],
      [
        "Contact",
        [
          ["phone1", "Phone"],
          ["phone2", "Alternate phone"],
          ["email", "Email"],
        ],
      ],
      [
        "Address",
        [
          ["address", "Address"],
          ["city", "City"],
          ["state", "State"],
          ["pincode", "Pincode"],
        ],
      ],
    ];
    const grp = (g) => {
      const rows = g[1].filter((f) => p[f[0]]);
      return rows.length
        ? `<section class="pfg"><h2 class="rgh">${g[0]}</h2><div class="card kvs">${rows.map((f) => `<div class="kv"><span>${f[1]}</span><b>${esc(p[f[0]])}</b></div>`).join("")}</div></section>`
        : "";
    };
    const name =
        p.businessName || (L.biz && L.biz.businessName) || "Your business",
      ini = String(name)
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0])
        .join("")
        .toUpperCase();
    return `<h1 class="pt">Business Profile</h1>${L.loading ? '<div class="note">Loading…</div>' : ""}<div class="card pfh"><span class="pfa" aria-hidden="true">${esc(ini)}</span><div><h2>${esc(name)}</h2><p>${p.ownerName ? "Owner: " + esc(p.ownerName) + " · " : ""}<span class="chip ${own ? "g" : "n"}">${esc(role)}</span></p></div></div>
 <div class="pfgrid">${G.map(grp).join("")}<section class="pfg"><h2 class="rgh">Your account</h2><div class="card kvs"><div class="kv"><span>Signed in as</span><b>${esc(U.name || "")}</b></div>${U.phone ? `<div class="kv"><span>Mobile</span><b>${esc(Auth.mask(Auth.normalizePhone(U.phone)))}</b></div>` : ""}<div class="kv"><span>Your role</span><b>${esc(role)}</b></div></div></section></div>
 <p class="mut pfn">The business details are managed in the Joyn app; they can be viewed here but not edited.</p><div class="tools"><button class="b" data-go="/businesses">${ic("store")}Switch business</button><button class="b" data-act="out">${ic("log-out")}Log out</button></div>`;
  }
  const notConnected = (seg) =>
    `<div class="card">${emptyS("plug", "This section is not available on the web yet", `There is no web screen or documented API for “${esc(seg)}”. Nothing is shown or saved locally. Use the Joyn app for this.`)}<p style="text-align:center"><button class="b dk" data-go="/">Back to dashboard</button></p></div>`;
  const denied = () =>
    `<div class="card">${emptyS("lock", "Access denied", "Your role does not include access to this section. Ask the business owner to update your permissions.")}<p style="text-align:center"><button class="b dk" data-go="/">Back to dashboard</button></p></div>`;
  function route(path) {
    let seg = path.split("/")[1] || "";
    const sub = path.split("/")[2] || "",
      B = window.JoynBusiness,
      to = (h) => history.replaceState(null, "", h);
    if (!B) {
      L.focus = false;
      return notConnected("businesses");
    }
    if (seg === "onboarding") {
      to(L.businesses.length ? "#/businesses" : "#/businesses/new");
      seg = "businesses";
      return route(L.businesses.length ? "/businesses" : "/businesses/new");
    } /* legacy first-time route */
    if (seg === "businesses") {
      L.focus = true;
      if (sub === "new") return B.create();
      if (sub) {
        to("#/businesses");
        return B.select();
      }
      if (!L.businesses.length) {
        to("#/businesses/new");
        return B.create();
      }
      return B.select();
    }
    if (!L.businesses.length) {
      L.focus = true;
      to("#/businesses/new");
      return B.create();
    } /* no business yet -> create one */
    if (!L.biz) {
      L.focus = true;
      to("#/businesses");
      return B.select();
    } /* signed in but nothing chosen -> company selection */
    L.focus = false;
    if (seg === "") {
      if (L.loadedFor !== L.biz.id && !L.loading) load();
      return dashboard();
    }
    /* a write elsewhere invalidated the dashboard: reload derived metrics */ if (
      seg === "notifications" &&
      window.JoynNotifications
    )
      return window.JoynNotifications.render(path);
    if (seg === "settings" && window.JoynSettings)
      return window.JoynSettings.render(path);
    if (seg === "settings") return profilePage();
    if (!can(path)) return denied();
    if (seg === "team" && window.JoynSettings)
      return window.JoynSettings.render(path);
    if (seg === "more") return A.RT.find((r) => r[0] === "/more")[1]();
    const M = window.JoynLiveModules;
    if (M && M.has(seg)) return M.render(seg, path);
    return notConnected(seg);
  }
  /* ---- wiring ---- */
  Api.on("authLost", () => location.replace("login.html#expired"));
  Api.on("forbidden", () => {
    toast("Access denied for this action.", 1);
    Auth.session().then((x) => {
      if (x && x.businesses) apply(x.businesses);
    });
  });
  A.ACT.liverefresh = () => load(true);
  A.ACT.liverefreshlist = async () => {
    const x = await Auth.session();
    if (x && x.businesses) {
      apply(x.businesses);
      A.route();
    } else if (x === null) location.replace("login.html#expired");
  };
  if (L.active)
    A.ACT.gsearch = () =>
      toast("Search will work once the modules are connected to live data.");
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-lsel]");
    if (b && L.active) {
      e.preventDefault();
      choose(b.dataset.lsel);
    }
  });
  /* back/forward cache: a signed-out page restored from history must not show a stale dashboard */
  addEventListener("pageshow", (e) => {
    if (e.persisted && L.active && !Api.hasToken())
      location.replace("login.html");
  });
  window.JoynLive = {
    dataset: () => ({
      data: L.data || {},
      errors: L.errors || {},
      loading: L.loading,
      loadedAt: L.loadedAt || 0,
    }),
    has,
    hasAny,
    isOwner: () => isOwner(L.biz),
    firstOk,
    EP,
    invalidate: () => {
      L.loadedFor = null;
    },
    onReset: (f) => resetHooks.push(f),
    bizId: () => L.biz && L.biz.id,
    onboarding: () => L.active && !L.businesses.length,
    get active() {
      return L.active;
    },
    init,
    apply,
    can,
    route,
    bizName,
    select,
    businessCount: () => L.businesses.length,
    businesses: () => L.businesses.slice(),
    current: () => L.biz,
    roleOf: (b) => {
      if (isOwner(b)) return "Owner";
      const r = String((b && b.userRole) || "Staff").trim();
      return r.charAt(0).toUpperCase() + r.slice(1);
    },
    focused: () => !!L.focus || !L.businesses.length || !L.biz,
    refreshList,
    choose,
    adopt,
    fmt,
    takePlay: () => {
      const p = !!L.play;
      L.play = false;
      return p;
    },
  };
})();
