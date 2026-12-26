/* ============================================================================
   JOYN: ITEMS MODULE. Replica of the Android app's Items screens (list, details, add/edit item,
   sort + filter sheets, category / location pickers). Live mode only; real backend data only.
   Talks to the backend only through JoynApi.request (contract.js). Nothing here is mocked.
   Backend-pending pieces are marked PENDING and described in docs/ITEMS-BACKEND-REQUIREMENTS.md.
   ========================================================================== */
(() => {
  "use strict";
  const C = window.JOYN || {},
    V11 = () => !!C.BACKEND_V11;
  let K = null,
    A = null,
    Api = null;
  const $ = (s, r = document) => r.querySelector(s),
    $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const GSTS = ["0", "0.25", "3", "5", "12", "18", "28", "40"];
  const TAXL = [
    "None",
    "Exempted",
    ...GSTS.map((x) => "GST@" + x + "%"),
    ...GSTS.map((x) => "IGST@" + x + "%"),
  ];
  const taxPct = (l) => {
    const m = /@([\d.]+)%/.exec(l || "");
    return m ? parseFloat(m[1]) : 0;
  };
  const UNITS = [
    "Pcs",
    "Kg",
    "Gm",
    "Ltr",
    "Ml",
    "Box",
    "Dozen",
    "Pack",
    "Meter",
    "Set",
    "Bag",
    "Bottle",
    "Carton",
    "Pair",
    "Sq.ft",
  ];
  const SORTS = [
    ["name", "Name (A-Z)", "arrow-down-a-z"],
    ["nameDesc", "Name (Z-A)", "arrow-up-z-a"],
    ["stockLow", "Stock (Low to High)", "archive"],
    ["stockHigh", "Stock (High to Low)", "archive"],
    ["priceLow", "Price (Low to High)", "indian-rupee"],
    ["priceHigh", "Price (High to Low)", "indian-rupee"],
    ["newest", "Recently Added", "clock"],
  ];
  const FSK = [
    ["category", "Category", "shapes", ["cat"]],
    ["stock", "Stock Status", "archive", ["stock"]],
    ["hsn", "HSN / SAC", "qr-code", ["hsn"]],
    ["location", "Location", "map-pin", ["loc"]],
    ["sku", "SKU", "archive", ["sku"]],
    ["unit", "Unit", "ruler", ["unit"]],
    ["price", "Price Range", "indian-rupee", ["min", "max"]],
  ];
  const dIT = () => ({
    q: "",
    cat: "",
    stock: "",
    hsn: "",
    loc: "",
    sku: "",
    unit: "",
    min: "",
    max: "",
    sort: "name",
    shown: 60,
  });
  let IT = dIT(),
    FM = null,
    ONE = {};
  let FS = (() => {
    try {
      return (
        JSON.parse(localStorage.getItem("joyn.items.filters") || "{}") || {}
      );
    } catch (e) {
      return {};
    }
  })();
  const saveFS = () => {
    try {
      localStorage.setItem("joyn.items.filters", JSON.stringify(FS));
    } catch (e) {}
  };
  const CAT = {
    categories: { rows: null, ok: null, busy: false },
    locations: { rows: null, ok: null, busy: false },
  };
  const resetCat = () => {
    CAT.categories = { rows: null, ok: null, busy: false };
    CAT.locations = { rows: null, ok: null, busy: false };
  };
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
  const n0 = (v) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : 0;
  };
  const ic = (n) => A.ic(n),
    ico = (n) => `<span class="ita-ico">${ic(n)}</span>`;
  /* ---- number formats used by the app: ₹15000 / ₹-3000 / ₹3.6L ---- */
  const tr = (n) => String(Math.round(n * 100) / 100),
    m1 = (n) => "₹" + tr(n),
    m2 = (n) => "₹" + (Math.round(n * 100) / 100).toFixed(2);
  const compact = (n) =>
    n >= 1e7
      ? "₹" + Math.round(n / 1e6) / 10 + "Cr"
      : n >= 1e5
        ? "₹" + Math.round(n / 1e4) / 10 + "L"
        : "₹" + tr(n);
  const stockOf = (i) =>
      parseInt(i.stock != null ? i.stock : i.stockQuantity, 10) || 0,
    minOf = (i) =>
      i.minStockAlert == null ? 5 : parseInt(i.minStockAlert, 10) || 0;
  const isOut = (i) => stockOf(i) <= 0,
    isLow = (i) => !isOut(i) && minOf(i) > 0 && stockOf(i) <= minOf(i);
  const rateOf = (i) => n0(i.taxRatePercent),
    catOf = (i) => i.category || "General",
    unitOf = (i) => String(i.unit || "Pcs").toUpperCase();
  const codeOf = (i) =>
    i.itemNo || i.itemCode || (i.itemNumber ? "ITM-" + i.itemNumber : "");
  const stClass = (i) => (isOut(i) ? "r" : isLow(i) ? "o" : "g");
  const margin = (i) => n0(i.sellingPrice) - n0(i.purchasePrice),
    marginPct = (i) =>
      n0(i.purchasePrice) > 0 ? (margin(i) / n0(i.purchasePrice)) * 100 : 0;
  /* tax / discount maths (same as the app): With Tax = price already includes GST */
  function calc(price, mode, rate, disc, dtype) {
    price = n0(price);
    rate = n0(rate);
    const d =
        dtype === "amount"
          ? Math.min(n0(disc), price)
          : (price * Math.min(n0(disc), 100)) / 100,
      after = Math.max(0, price - d);
    const base = mode === "withTax" ? after / (1 + rate / 100) : after,
      tax = mode === "withTax" ? after - base : (after * rate) / 100;
    return {
      discount: K.r2(d),
      after: K.r2(after),
      base: K.r2(base),
      tax: K.r2(tax),
      total: K.r2(base + tax),
    };
  }
  function unitPrice(it, kind) {
    if (kind === "purchase")
      return calc(
        it.purchasePrice,
        it.purchasePriceTaxMode,
        rateOf(it),
        0,
        "percentage",
      ).base;
    return calc(
      it.sellingPrice != null ? it.sellingPrice : it.salePrice,
      it.salePriceTaxMode,
      rateOf(it),
      it.discountOnSalePrice,
      it.discountType,
    ).base;
  }
  /* ---- data ---- */
  const items = () => K.rows("items");
  const uniq = (f) => [
    ...new Set(
      items()
        .map(f)
        .map((x) => String(x || "").trim())
        .filter(Boolean),
    ),
  ];
  const names = (k) => (CAT[k].rows || []).map((r) => r.name);
  const merge = (a, b) => {
    const m = new Map();
    [...a, ...b].forEach((x) => {
      x = String(x || "").trim();
      if (x && !m.has(x.toLowerCase())) m.set(x.toLowerCase(), x);
    });
    return [...m.values()].sort((x, y) => x.localeCompare(y));
  };
  const cats = () => merge(names("categories"), uniq(catOf)),
    locs = () =>
      merge(
        names("locations"),
        uniq((i) => i.location),
      ),
    units = () =>
      merge(
        UNITS,
        uniq((i) => i.unit),
      );
  const byId = (id) =>
    items().find((i) => String(i.id) === String(id)) || ONE[id];
  async function loadOne(id) {
    if (byId(id) || ONE["!" + id]) return;
    try {
      const d = await Api.request("/items/" + encodeURIComponent(id));
      if (d && d.item) ONE[id] = window.JoynContract.normalize.item(d.item);
      else ONE["!" + id] = 1;
    } catch (e) {
      if (e.kind === "stale") return;
      ONE["!" + id] = 1;
    }
    K.rerender();
  }
  const sync = () => K.refreshAfterWrite(["items", "summary"]);
  /* ---- shared pieces ---- */
  const thumbLetter = (i) =>
    esc((i.name || "?").trim()[0] || "?").toUpperCase();
  function codeInto(el, val, type) {
    if (!el) return;
    try {
      if (type === "qr") {
        if (!window.qrcode) throw 0;
        const q = qrcode(0, "M");
        q.addData(val);
        q.make();
        el.innerHTML = q.createSvgTag({
          cellSize: 4,
          margin: 2,
          scalable: true,
        });
        return;
      }
      if (!window.JsBarcode) throw 0;
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      el.innerHTML = "";
      el.append(svg);
      JsBarcode(svg, val, {
        format: /^\d{13}$/.test(val) ? "EAN13" : "CODE128",
        displayValue: true,
        fontSize: 12,
        height: 50,
        margin: 4,
      });
    } catch (e) {
      el.innerHTML = `<span class="mut">${esc(val)}</span>`;
    }
  }
  const sel = (opts, val, attr) =>
    `<select class="inp" ${attr}>${opts
      .map((o) => {
        const [v, l] = Array.isArray(o) ? o : [o, o];
        return `<option value="${esc(v)}" ${String(v) === String(val) ? "selected" : ""}>${esc(l)}</option>`;
      })
      .join("")}</select>`;
  function sheet(html) {
    const d = A.dlg(html);
    d.classList.add("ita-sheet");
    return d;
  }
  function confirmBox(title, msg, okLabel) {
    return new Promise((res) => {
      let ok = false;
      const d = A.dlg(
        `<form method="dialog" novalidate><div class="ita-cf"><span class="ita-cfi">${ic("trash-2")}</span><h3>${esc(title)}</h3><p>${esc(msg)}</p></div><footer class="ita-cff"><button type="button" class="ita-b ghost" data-x>Cancel</button><button type="button" class="ita-b red" id="cf-ok">${esc(okLabel || "Delete")}</button></footer></form>`,
      );
      d.classList.add("ita-dlg");
      $("#cf-ok", d).onclick = () => {
        ok = true;
        d.close();
        res(true);
      };
      d.addEventListener("close", () => {
        if (!ok) res(false);
      });
    });
  }
  function askName(title, ph, max) {
    return new Promise((res) => {
      let ok = false;
      const d = A.dlg(
        `<form method="dialog" novalidate><div class="ita-cf"><h3>${esc(title)}</h3><input class="inp" id="an-i" maxlength="${max}" placeholder="${esc(ph)}" autocomplete="off"><div class="er" id="an-e" role="alert"></div></div><footer class="ita-cff"><button type="button" class="ita-b ghost" data-x>Cancel</button><button type="button" class="ita-b dark" id="an-ok">Add</button></footer></form>`,
      );
      d.classList.add("ita-dlg");
      const go = () => {
        const v = $("#an-i", d).value.trim();
        if (!v) {
          $("#an-e", d).textContent = "Enter a name first.";
          return;
        }
        ok = true;
        d.close();
        res(v);
      };
      $("#an-ok", d).onclick = go;
      $("#an-i", d).addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          go();
        }
      });
      d.addEventListener("close", () => {
        if (!ok) res(null);
      });
      setTimeout(() => $("#an-i", d).focus(), 30);
    });
  }
  /* ---- standalone category / location lists (the app keeps them as their own lists) ---- */
  async function loadMeta(k, force) {
    const m = CAT[k];
    if (m.busy || (!force && m.rows !== null)) return;
    m.busy = true;
    try {
      const d = await Api.request("/" + k);
      m.rows = ((d && d[k]) || []).map((r) => ({
        id: r.id,
        name: String(r.name || ""),
      }));
      m.ok = true;
    } catch (e) {
      if (e && e.kind === "stale") {
        m.busy = false;
        return;
      }
      if (e && (e.status === 404 || e.status === 405 || e.status === 501)) {
        m.rows = [];
        m.ok = false;
      } else {
        m.rows = null;
        m.ok = null;
      }
    }
    m.busy = false;
    onMeta();
  }
  let NOTED = false;
  async function createMeta(k, name) {
    const kind = k === "category" ? "categories" : "locations",
      m = CAT[kind];
    if (m.rows === null) await loadMeta(kind, true);
    if (m.ok) {
      try {
        const d = await Api.request("/" + kind, {
          method: "POST",
          body: { name },
        });
        await loadMeta(kind, true);
        return (d && d.item && d.item.name) || name;
      } catch (e) {
        A.toast(K.apiMsg(e), 1);
        return null;
      }
    }
    if (!NOTED) {
      NOTED = true;
      A.toast(
        `Added for this item. A separate ${k} list needs the backend update (see docs).`,
      );
    }
    return name;
  }
  function onMeta() {
    if (FM) {
      paintPick("category");
      paintPick("location");
    }
    repaintVF();
  }
  /* =========================== LIST =========================== */
  function filtered() {
    let a = items().slice();
    const U = IT,
      q = U.q.trim().toLowerCase(),
      has = (v, t) =>
        String(v || "")
          .toLowerCase()
          .includes(String(t).trim().toLowerCase());
    if (q)
      a = a.filter((i) =>
        `${i.name} ${catOf(i)} ${i.barcode || ""} ${i.sku || ""} ${i.hsnSac || ""} ${codeOf(i)}`
          .toLowerCase()
          .includes(q),
      );
    if (U.cat) a = a.filter((i) => catOf(i) === U.cat);
    if (U.unit) a = a.filter((i) => (i.unit || "") === U.unit);
    if (U.loc) a = a.filter((i) => (i.location || "") === U.loc);
    if (U.hsn.trim()) a = a.filter((i) => has(i.hsnSac, U.hsn));
    if (U.sku.trim()) a = a.filter((i) => has(i.sku, U.sku));
    if (U.stock === "in") a = a.filter((i) => !isOut(i) && !isLow(i));
    if (U.stock === "low") a = a.filter(isLow);
    if (U.stock === "out") a = a.filter(isOut);
    if (U.min !== "") a = a.filter((i) => n0(i.sellingPrice) >= n0(U.min));
    if (U.max !== "") a = a.filter((i) => n0(i.sellingPrice) <= n0(U.max));
    const cmp =
      {
        name: (x, y) => String(x.name).localeCompare(String(y.name)),
        nameDesc: (x, y) => String(y.name).localeCompare(String(x.name)),
        priceHigh: (x, y) => n0(y.sellingPrice) - n0(x.sellingPrice),
        priceLow: (x, y) => n0(x.sellingPrice) - n0(y.sellingPrice),
        stockHigh: (x, y) => stockOf(y) - stockOf(x),
        stockLow: (x, y) => stockOf(x) - stockOf(y),
        newest: (x, y) =>
          String(y.createdAt || "").localeCompare(String(x.createdAt || "")),
      }[U.sort] || 0;
    return a.sort(cmp);
  }
  const filtersOn = () => {
    const d = dIT();
    return Object.keys(d).some(
      (k) => !["sort", "shown"].includes(k) && IT[k] !== d[k],
    );
  };
  const stockValue = (a) =>
    a.reduce((s, i) => s + Math.max(0, stockOf(i)) * n0(i.purchasePrice), 0);
  const stT = { g: "In stock", o: "Low stock", r: "Out of stock" };
  function card(i) {
    const m = margin(i),
      c = stClass(i);
    return `<div class="ita-card ita-row ${c}" data-go="/items/${esc(i.id)}" tabindex="0" role="link" aria-label="${esc(i.name)}, ${stT[c]}"><span class="ita-st ${c}">${stT[c]}</span>
 <div class="ita-nm"><span class="ita-av">${thumbLetter(i)}</span><div class="ita-cm"><div class="ita-cn"><b>${esc(i.name)}</b>${codeOf(i) ? `<span class="ita-tag">${esc(codeOf(i))}</span>` : ""}</div><span class="ita-pillc">${esc(catOf(i))}</span></div></div>
 <div class="ita-nums"><div class="ita-c ita-cs ${c}"><small>STOCK</small><b>${stockOf(i)} <em>${esc(unitOf(i))}</em></b></div><div class="ita-c"><small>PURCHASE</small><b>${m1(n0(i.purchasePrice))}</b></div><div class="ita-c"><small>SELLING</small><b>${m1(n0(i.sellingPrice))}</b></div><div class="ita-c"><small>MARGIN</small><b class="${m < 0 ? "neg" : "pos"}">${m1(m)}</b></div></div>
 <button type="button" class="ita-sh" data-it="share:${esc(i.id)}" aria-label="Share ${esc(i.name)}">${ic("share-2")}</button></div>`;
  }
  function listBody() {
    const s = K.ST.items;
    if (s.err) return K.errBox("items");
    if (!s.rows) return K.loadingBox;
    const all = s.rows,
      a = filtered(),
      vis = a.slice(0, IT.shown);
    return (
      (vis.length
        ? `<div class="ita-cards ita-tbl"><div class="ita-th" aria-hidden="true"><span>Status</span><span>Item</span><span>Stock</span><span>Purchase</span><span>Selling</span><span>Margin</span><span></span></div>${vis.map(card).join("")}</div>`
        : `<div class="ita-empty"><span>${ic("archive")}</span><b>${all.length ? "No Items Found" : "No items yet"}</b><p>${all.length ? "Try searching with a different keyword" : "Tap Add Item to create your first item"}</p></div>`) +
      (a.length > vis.length
        ? `<p class="ita-more"><button type="button" class="ita-b ghost" data-it="more">Show more (${a.length - vis.length})</button></p>`
        : "")
    );
  }
  const countHtml = () => {
    const s = K.ST.items;
    if (!s || !s.rows) return "";
    const a = filtered();
    return `<span>${a.length} items</span><b>Stock Value: ${m1(stockValue(a))}</b>`;
  };
  const subText = () => {
    const s = K.ST.items;
    if (!s || !s.rows) return "Loading…";
    const a = filtered();
    return `${a.length} item${a.length === 1 ? "" : "s"} • Stock value ${compact(stockValue(a))}`;
  };
  const heroHtml = () => {
    const s = K.ST.items;
    if (!s || !s.rows) return "";
    const a = filtered(),
      low = a.filter(isLow).length,
      out = a.filter(isOut).length,
      inn = a.length - low - out,
      tile = (c, i, l, v, sub) =>
        `<div class="ita-s ${c}"><span class="ita-si">${ic(i)}</span><div class="ita-sb2"><small>${l}</small><b>${v}</b><i>${sub}</i></div></div>`;
    return (
      tile("dk", "package", "Total items", a.length, `${inn} in stock`) +
      tile(
        "gr",
        "indian-rupee",
        "Stock value",
        m1(stockValue(a)),
        "at purchase price",
      ) +
      tile(
        low ? "or" : "",
        "triangle-alert",
        "Low stock",
        low,
        low ? "need restocking" : "all well stocked",
      ) +
      tile(
        out ? "rd" : "",
        "package-x",
        "Out of stock",
        out,
        out ? "unavailable to sell" : "nothing out of stock",
      )
    );
  };
  const vsel = (k, label, first, opts) =>
    `<div class="ita-vfc"><label>${label}</label>${sel([["", first], ...opts.map((x) => [x, x])], IT[k], `data-itf="${k}" aria-label="${label}"`)}</div>`;
  const vtxt = (k, label, ph) =>
    `<div class="ita-vfc"><label>${label}</label><input class="inp" data-itf="${k}" placeholder="${ph}" value="${esc(IT[k])}" aria-label="${label}"></div>`;
  function vfHtml() {
    const on = (k) => FS[k],
      out = [];
    if (on("category"))
      out.push(vsel("cat", "Category", "All Categories", cats()));
    if (on("stock"))
      out.push(
        `<div class="ita-vfc"><label>Stock Status</label>${sel(
          [
            ["", "All"],
            ["in", "In Stock"],
            ["low", "Low Stock"],
            ["out", "Out of Stock"],
          ],
          IT.stock,
          'data-itf="stock" aria-label="Stock Status"',
        )}</div>`,
      );
    if (on("hsn")) out.push(vtxt("hsn", "HSN / SAC", "Enter HSN or SAC code"));
    if (on("location"))
      out.push(vsel("loc", "Location", "All Locations", locs()));
    if (on("sku")) out.push(vtxt("sku", "SKU", "Enter SKU"));
    if (on("unit")) out.push(vsel("unit", "Unit", "All Units", units()));
    if (on("price"))
      out.push(
        `<div class="ita-vfc"><label>Price Range</label><div class="ita-pr2"><input class="inp" type="number" min="0" placeholder="Min" data-itf="min" value="${esc(IT.min)}" aria-label="Minimum price"><input class="inp" type="number" min="0" placeholder="Max" data-itf="max" value="${esc(IT.max)}" aria-label="Maximum price"></div></div>`,
      );
    const nF = [
      "cat",
      "stock",
      "hsn",
      "loc",
      "sku",
      "unit",
      "min",
      "max",
    ].filter((k) => String(IT[k]).trim() !== "").length;
    return out.length
      ? `<div class="ita-fh"><span class="ita-fi">${ic("filter")}</span><b>Filters</b>${nF ? `<button type="button" class="ita-clr" data-it="clear">Clear filters${ic("x")}</button>` : ""}</div><div class="ita-vfg">${out.join("")}</div>`
      : "";
  }
  function listPage() {
    K.ensure("items");
    K.setCurk(["items"]);
    loadMeta("categories");
    loadMeta("locations");
    return K.page(
      "",
      "",
      `<div class="ita ita-list"><div class="ita-top ita-top2"><button type="button" class="ita-rb" data-it="homeback" aria-label="Back">${ic("arrow-left")}</button><div class="ita-tt2"><h1>Items</h1><p id="ita-sub">${esc(subText())}</p></div><div class="ita-hb"><button type="button" class="ita-rb dark ita-newtop" data-it="new" aria-label="Add item">${ic("plus")}<span class="ita-l">Add Item</span></button><button type="button" class="ita-sq" data-it="sort" aria-label="Sort items" title="Sort">${ic("arrow-up-down")}</button><button type="button" class="ita-sq" data-it="fsettings" aria-label="Filter settings" title="Filters">${ic("sliders-horizontal")}</button></div></div>
 <div class="ita-stats" id="ita-hero">${heroHtml()}</div>
 <div class="ita-sr"><label class="ita-search"><span class="ita-sti">${ic("search")}</span><input type="search" data-itf="q" placeholder="Search by name, category, barcode..." aria-label="Search items" value="${esc(IT.q)}"></label></div>
 <div class="ita-vf" id="ita-vf">${vfHtml()}</div>
 <div class="ita-cnt" id="ita-cnt">${countHtml()}</div><div id="llist">${listBody()}</div></div>
 <div class="ita-bar nb"><button type="button" class="ita-save" data-it="new">${ico("plus")}<span>Add Item</span></button></div>`,
    );
  }
  function paintList() {
    const l = $("#llist");
    if (l) {
      l.innerHTML = listBody();
      A.icons();
    }
    const c = $("#ita-cnt");
    if (c) c.innerHTML = countHtml();
    const h = $("#ita-hero");
    if (h) h.innerHTML = heroHtml();
    const sb = $("#ita-sub");
    if (sb) sb.textContent = subText();
    const v = $("#ita-vf");
    if (v && !v.contains(document.activeElement)) {
      v.innerHTML = vfHtml();
      A.icons();
    }
  }
  const repaintVF = () => {
    const v = $("#ita-vf");
    if (v && !v.contains(document.activeElement)) {
      v.innerHTML = vfHtml();
      A.icons();
    }
  };
  /* ---- bottom sheets ---- */
  function sortSheet() {
    const d = A.dlg(
      `<div class="pu-sheet"><span class="pu-grab"></span><p class="pu-mt"><b>Sort By</b></p>${SORTS.map(([v, l, i]) => `<button type="button" class="pu-opt ${IT.sort === v ? "on" : ""}" data-so="${v}">${ic(i)}${l}${IT.sort === v ? ic("check") : ""}</button>`).join("")}</div>`,
      "pu-dlg pu-sheetd",
    );
    d.addEventListener("click", (e) => {
      const b = e.target.closest("[data-so]");
      if (!b) return;
      IT.sort = b.dataset.so;
      IT.shown = 60;
      d.close();
      paintList();
    });
  }
  function filterSheet() {
    const n = () => FSK.filter((f) => FS[f[0]]).length,
      rows = () =>
        FSK.map(
          ([k, l, i]) =>
            `<button type="button" class="pu-fsr ${FS[k] ? "on" : ""}" data-fsk="${k}" role="switch" aria-checked="${!!FS[k]}"><span class="pu-oi sm ${FS[k] ? "dk" : ""}">${ic(i)}</span><b>${l}</b><span class="pu-sw"><i></i></span></button>`,
        ).join("");
    const d = A.dlg(
      `<div class="pu-sheet pu-fs"><span class="pu-grab"></span><div class="pu-fsh"><span class="pu-oi sm">${ic("sliders-horizontal")}</span><h2>Filter Settings</h2><span class="pu-cnt" id="fs-n">${n()}/${FSK.length}</span></div><p class="mut">Toggle filters to show/hide them on the main screen</p><div id="fs-l">${rows()}</div><button type="button" class="b dk pu-save pu-done" data-x>${ic("check")}Done</button></div>`,
      "pu-dlg pu-sheetd",
    );
    d.addEventListener("click", (e) => {
      const t = e.target.closest("[data-fsk]");
      if (!t) return;
      const k = t.dataset.fsk;
      FS[k] = !FS[k];
      if (!FS[k])
        FSK.find((f) => f[0] === k)[3].forEach((f) => {
          IT[f] = "";
        });
      saveFS();
      $("#fs-l", d).innerHTML = rows();
      $("#fs-n", d).textContent = n() + "/" + FSK.length;
      A.icons();
      IT.shown = 60;
      repaintVF();
      paintList();
    });
  }
  async function shareItem(id) {
    const i = byId(id);
    if (!i) return;
    const t = `${i.name}${codeOf(i) ? " (" + codeOf(i) + ")" : ""}\nSelling price: ${m1(n0(i.sellingPrice))}\nStock: ${stockOf(i)} ${i.unit || ""}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: i.name, text: t });
        return;
      }
      await navigator.clipboard.writeText(t);
      A.toast("Item details copied");
    } catch (e) {
      if (e && e.name !== "AbortError")
        A.toast("Sharing is not available in this browser.", 1);
    }
  }
  /* =========================== DETAILS =========================== */
  function detailPage(id) {
    K.ensure("items");
    const s = K.ST.items;
    if (s.err) return K.page("Item", "", K.errBox("items"));
    if (!s.rows) return K.page("Item", "", K.loadingBox);
    const i = byId(id);
    if (!i) {
      loadOne(id);
      return K.page(
        "Item",
        "",
        ONE["!" + id]
          ? `<div class="ita ita-list"><div class="ita-empty"><span>${ic("archive")}</span><b>Item not found</b><p><a href="#/items">Back to items</a></p></div></div>`
          : K.loadingBox,
      );
    }
    K.setCurk(["items"]);
    const st = stockOf(i),
      u = unitOf(i),
      m = margin(i),
      neg = m < 0,
      lab = isOut(i) ? "OUT OF STOCK" : isLow(i) ? "LOW STOCK" : "IN STOCK",
      cl = stClass(i);
    const row = (l, v, c) =>
        `<div class="ita-kv"><span>${l}</span><b ${c ? `class="${c}"` : ""}>${v}</b></div>`,
      set = (v) => (v && String(v).trim() ? esc(v) : "Not Set");
    const qty = i.qty != null ? parseInt(i.qty, 10) || 0 : st;
    const sec = (cls, icon, title, rows) =>
      `<section class="ita-ic ${cls}"><h3><i class="bar"></i><span class="ita-ico lg">${ic(icon)}</span><b>${title}</b></h3><div class="ita-hr"></div>${rows}</section>`;
    const stT2 = isOut(i)
        ? "Out of stock"
        : isLow(i)
          ? "Low stock"
          : "In stock",
      pp = marginPct(i),
      tile = (c, ico_, l, v, sub) =>
        `<div class="ita-s ${c}"><span class="ita-si">${ic(ico_)}</span><div class="ita-sb2"><small>${l}</small><b>${v}</b><i>${sub}</i></div></div>`;
    return K.page(
      "",
      "",
      `<div class="ita ita-detail"><div class="ita-top ita-top2"><button type="button" class="ita-rb" data-it="back" aria-label="Back to items">${ic("arrow-left")}</button><div class="ita-tt2"><h1>${esc(i.name)} <span class="ita-st ${cl}">${stT2}</span></h1><p>Item Details${codeOf(i) ? " • " + esc(codeOf(i)) : ""}</p></div><div class="ita-hb"><button type="button" class="ita-sq" data-it="edit" aria-label="Edit item" title="Edit">${ic("pencil")}</button><button type="button" class="ita-sq ita-delb" data-it="del" aria-label="Delete item" title="Delete">${ic("trash-2")}</button></div></div>
 <div class="ita-stats">${tile(cl === "g" ? "gr" : cl === "o" ? "or" : "rd", "package", "Stock", `${st} ${esc(u)}`, stT2)}${tile("", "shopping-bag", "Purchase price", m1(n0(i.purchasePrice)), "per " + esc(u))}${tile("", "indian-rupee", "Selling price", m1(n0(i.sellingPrice)), "per " + esc(u))}${tile(neg ? "rd" : "gr", neg ? "trending-down" : "trending-up", "Profit margin", m1(m), pp.toFixed(1) + "% on purchase")}</div>
 <div class="ita-dgrid"><div class="ita-dcol"><div class="ita-hero det"><div class="ita-dh"><span class="ita-av big">${thumbLetter(i)}</span><div class="ita-dn"><h2>${esc(i.name)}</h2><div class="ita-chips">${codeOf(i) ? `<span>${ic("fingerprint")}${esc(codeOf(i))}</span>` : ""}<span>${ic("tag")}${esc(catOf(i))}</span><span>${ic("ruler")}${esc(u)}</span></div></div></div>
  <div class="ita-stp ${cl}"><span class="ita-sti2">${ic(isOut(i) ? "x" : "check")}</span><div><small>${lab}</small><b>${st} ${esc(u)} available</b></div></div></div>
  ${sec("v", "info", "Item Details", row("Item ID &amp; Number", set(codeOf(i))) + row("SKU", set(i.sku)) + row("HSN/SAC", set(i.hsnSac)) + row("Unit", esc(u)) + row("Barcode Mode", i.barcodeMode === "different" ? "Different for each" : "Same for all"))}</div>
 <div class="ita-dcol">${sec("g", "archive", "Stock Information", row("Quantity", `${qty} ${esc(u)}`) + row("Stock", `${st} ${esc(u)}`) + row("Location", set(i.location)))}
  ${sec("k", "indian-rupee", "Pricing", row("Purchase Price", m2(n0(i.purchasePrice))) + row("Selling Price", m2(n0(i.sellingPrice))) + row("Profit Margin", `${m2(m)} (${marginPct(i).toFixed(1)}%)`, neg ? "neg" : "pos"))}
  <div class="ita-bar two nb"><button type="button" class="ita-b outred" data-it="del">${ic("trash-2")}Delete</button><button type="button" class="ita-save" data-it="edit">${ico("pencil")}<span>Edit Item</span></button></div></div></div></div>`,
    );
  }
  async function del(id) {
    const i = byId(id);
    if (!i) return;
    if (
      !(await confirmBox(
        "Delete Item?",
        `Delete "${i.name}"? This cannot be undone.`,
        "Delete",
      ))
    )
      return;
    try {
      await Api.request("/items/" + encodeURIComponent(id), {
        method: "DELETE",
      });
      A.toast("Item deleted successfully!");
      delete ONE[id];
      FM = null;
      await sync();
      A.go("/items");
    } catch (e) {
      A.toast(K.apiMsg(e), 1);
    }
  }
  /* =========================== ADD / EDIT ITEM =========================== */
  const blank = () => ({
    name: "",
    sku: "",
    stock: "",
    unit: "",
    secOn: false,
    secUnit: "",
    secConv: "",
    category: "",
    hsnSac: "",
    location: "",
    sellingPrice: "",
    saleTaxOn: false,
    saleTaxType: "inclusive",
    purchasePrice: "",
    purTaxOn: false,
    purTaxType: "inclusive",
    taxRateLabel: "None",
    codeType: "barcode",
    barcodeMode: "same",
    barcode: "",
    photoPath: "",
  });
  const taxSide = (mode, type) =>
    type === "exclusive"
      ? { on: true, type: "exclusive" }
      : mode === "withTax"
        ? { on: true, type: type === "exclusive" ? "exclusive" : "inclusive" }
        : { on: false, type: "inclusive" };
  const fromItem = (i) => {
    const sa = taxSide(i.salePriceTaxMode, i.salePriceTaxType),
      pu = taxSide(i.purchasePriceTaxMode, i.purchasePriceTaxType);
    return {
      ...blank(),
      name: i.name || "",
      sku: i.sku || "",
      stock: String(stockOf(i)),
      unit: i.unit || "Pcs",
      category: i.category || "",
      hsnSac: i.hsnSac || "",
      location: i.location || "",
      sellingPrice: i.sellingPrice ? String(n0(i.sellingPrice)) : "",
      saleTaxOn: sa.on,
      saleTaxType: sa.type,
      purchasePrice: i.purchasePrice ? String(n0(i.purchasePrice)) : "",
      purTaxOn: pu.on,
      purTaxType: pu.type,
      taxRateLabel: i.taxRateLabel || "None",
      barcodeMode: i.barcodeMode || "same",
      barcode: i.barcode || "",
      photoPath: i.photoPath || "",
    };
  };
  const mkFM = (id, v, it) => ({
    id: id || null,
    v,
    pt: "selling",
    keep: it
      ? {
          discountOnSalePrice: n0(it.discountOnSalePrice),
          discountType: it.discountType || "percentage",
          minStockAlert: minOf(it),
        }
      : null,
    codes: v.barcodeMode === "different" && v.barcode ? [v.barcode] : [],
    extra: { category: [], location: [], unit: [] },
    err: "",
    busy: false,
  });
  function openForm(id, pre) {
    FM = mkFM(id, { ...blank(), ...(pre || {}) });
  }
  const lock = (k) =>
    FM &&
    FM.id &&
    !V11() &&
    !["name", "sellingPrice", "purchasePrice", "stock"].includes(k);
  const dis = (k) => (lock(k) ? "disabled" : "");
  const list = (k) =>
    merge(
      k === "category" ? cats() : k === "location" ? locs() : units(),
      FM.extra[k],
    );
  /* ---- building blocks ---- */
  function inp(k, label, icon, o = {}) {
    const t = o.t || "text";
    return `<div class="ita-fld"><label for="f_${k}">${label}</label><div class="ita-in">${ico(icon)}<input id="f_${k}" data-f="${k}" type="${t}" ${t === "number" ? `min="0" step="${o.step || "any"}" inputmode="${o.step === "1" ? "numeric" : "decimal"}"` : ""} maxlength="${o.max || 100}" placeholder="${esc(o.ph || "")}" value="${esc(FM.v[k])}" ${dis(k)} autocomplete="off"></div></div>`;
  }
  function unitSel() {
    const v = FM.v.unit,
      opts = list("unit"),
      inList = !v || opts.includes(v);
    return `<div class="ita-fld"><label for="f_unit">Unit</label><div class="ita-in ita-sel">${ico("ruler")}<select id="f_unit" data-f="unit" ${dis("unit")}><option value="">Select Unit</option>${opts.map((o) => `<option ${o === v ? "selected" : ""}>${esc(o)}</option>`).join("")}${v && !inList ? `<option selected>${esc(v)}</option>` : ""}<option value="__new__">+ Custom unit…</option></select>${ic("chevron-down")}</div></div>`;
  }
  const pickHtml = (k) => {
    const v = FM.v[k],
      lab = k === "category" ? "Item Category" : "Location",
      ph = k === "category" ? "Select Category" : "Select Location";
    return `<div class="ita-fld"><label>${lab}</label><div class="ita-addrow"><button type="button" class="ita-in ita-pick ${v ? "" : "ph"}" data-it="pick:${k}" aria-label="${ph}" ${dis(k)}>${ico(k === "category" ? "shapes" : "map-pin")}<span>${esc(v || ph)}</span>${ic("chevron-down")}</button><button type="button" class="ita-add" data-it="add:${k}" ${dis(k)}><span>${ic("plus")}</span>Add</button></div></div>`;
  };
  const paintPick = (k) => {
    const e = $("#ita-pk-" + k);
    if (e) {
      e.innerHTML = pickHtml(k);
      A.icons();
    }
  };
  const TG = {
    saleTaxOn: [
      true,
      false,
      "With Tax",
      "Tax will be applied to this price",
      "Without Tax",
      "No tax will be applied",
    ],
    purTaxOn: [
      true,
      false,
      "With Tax",
      "Tax will be applied to this price",
      "Without Tax",
      "No tax will be applied",
    ],
    barcodeMode: [
      "different",
      "same",
      "Different Barcode for each Qty",
      "A unique code will be generated per unit",
      "Same Barcode for all Qty",
      "One code will be used for the whole quantity",
    ],
    secOn: [
      true,
      false,
      "Secondary Unit",
      "Track item in a second unit too",
      "Secondary Unit",
      "Only primary unit will be used",
    ],
  };
  function tg(k, cls) {
    const [onV, offV, tOn, sOn, tOff, sOff] = TG[k],
      on = FM.v[k] === onV;
    return `<label class="ita-tg ${cls || ""} ${on ? "on" : ""}" data-tgc="${k}">${cls === "sec" ? `<span class="ita-ti">${ic("layers")}</span>` : ""}<span class="ita-tt"><b>${on ? tOn : tOff}</b><small>${on ? sOn : sOff}</small></span><input type="checkbox" role="switch" data-tg="${k}" ${on ? "checked" : ""} ${dis(k)}><i class="ita-trk"></i></label>`;
  }
  function updTg(el) {
    const k = el.dataset.tg,
      [onV, offV, tOn, sOn, tOff, sOff] = TG[k],
      c = el.checked;
    FM.v[k] = c ? onV : offV;
    const l = el.closest(".ita-tg");
    l.classList.toggle("on", c);
    l.querySelector("b").textContent = c ? tOn : tOff;
    l.querySelector("small").textContent = c ? sOn : sOff;
  }
  function seg(k, opts) {
    return `<div class="ita-seg" role="group">${opts.map(([v, l, i]) => `<button type="button" class="${FM.v[k] === v ? "on" : ""}" data-seg="${k}:${v}" ${dis(k === "codeType" ? "barcode" : k)}>${i ? ic(i) : ""}${l}</button>`).join("")}</div>`;
  }
  const secH = (n, icon, title) =>
    `<h3 class="ita-sh2"><span class="ita-n">${n}</span><span class="ita-ico lg">${ic(icon)}</span><b>${title}</b></h3><div class="ita-hr2"></div>`;
  /* ---- live preview ---- */
  const FILLED = [
    "name",
    "sku",
    "stock",
    "unit",
    "category",
    "hsnSac",
    "barcode",
  ];
  function pct() {
    const v = FM.v;
    const f =
      FILLED.filter((k) => String(v[k] || "").trim() !== "").length +
      (v.sellingPrice !== "" ? 1 : 0) +
      (v.purchasePrice !== "" ? 1 : 0) +
      (V11() && v.photoPath ? 1 : 0);
    return Math.round((f * 100) / (FILLED.length + 2 + (V11() ? 1 : 0)));
  }
  function previewHtml() {
    const v = FM.v,
      p = pct(),
      has = /^(https?:|data:image\/)/.test(v.photoPath || ""),
      q = parseInt(v.stock, 10) || 0,
      pp = n0(v.purchasePrice),
      sp = n0(v.sellingPrice),
      mg = sp - pp,
      un = v.unit && v.unit !== "__new__" ? v.unit : "";
    return `<div class="ita-pvt"><span class="ita-pvi">${has ? `<img src="${esc(v.photoPath)}" alt="">` : ic("archive")}</span><div class="ita-pvn"><small>LIVE PREVIEW</small><h2>${esc(v.name.trim() || "Untitled Item")}</h2></div><span class="ita-pvp ${p >= 100 ? "ok" : ""}">${p}%</span></div><div class="ita-pg"><i style="width:${p}%"></i></div><small class="ita-pvh">${p >= 100 ? "All set — ready to save" : "Fill all fields to complete this item"}</small>
 <div class="ita-pms"><div><small>Stock</small><b>${q}${un ? " " + esc(un) : ""}</b></div><div><small>Purchase</small><b>${m1(pp)}</b></div><div><small>Selling</small><b>${m1(sp)}</b></div><div class="${mg < 0 ? "neg" : "pos"}"><small>Margin</small><b>${m1(mg)}</b></div></div>`;
  }
  const paintPv = () => {
    const e = $("#ita-pv");
    if (e) {
      e.innerHTML = previewHtml();
      A.icons();
    }
  };
  /* ---- pricing (Buying | Selling) ---- */
  function taxPanel(side) {
    const k = side === "selling" ? "saleTaxType" : "purTaxType",
      cur = FM.v[k],
      d = dis(k);
    const opt = (v, l, sub) =>
      `<button type="button" class="ita-tp ${cur === v ? "on" : ""}" data-seg="${k}:${v}" ${d}><b>${l}</b><small>${sub}</small></button>`;
    const chip = (l) =>
      `<button type="button" class="ita-tc ${FM.v.taxRateLabel === l ? "on" : ""}" data-taxl="${esc(l)}" ${dis("taxRateLabel")}>${esc(l.replace(/^(I?GST)@/, "").replace(/%$/, "%"))}</button>`;
    return `<div class="ita-taxbox"><div class="ita-lbl">Tax type</div><div class="ita-tps" role="group" aria-label="Tax type">${opt("inclusive", "Inclusive of Tax", "Tax is already in the price")}${opt("exclusive", "Exclusive of Tax", "Tax will be added on top")}</div>
 <div class="ita-lbl">Tax Rate</div><div class="ita-tgp"><span>GST</span><div>${GSTS.map((x) => chip("GST@" + x + "%")).join("")}</div></div><div class="ita-tgp"><span>IGST</span><div>${GSTS.map((x) => chip("IGST@" + x + "%")).join("")}</div></div><div class="ita-tgp"><span>Other</span><div>${chip("Exempted")}${chip("None")}</div></div></div>`;
  }
  function priceHtml() {
    const sell = FM.pt === "selling",
      k = sell ? "sellingPrice" : "purchasePrice",
      tk = sell ? "saleTaxOn" : "purTaxOn",
      on = !!FM.v[tk];
    return `<div class="ita-seg2" role="tablist"><button type="button" role="tab" aria-selected="${!sell}" class="${sell ? "" : "on"}" data-ptab="buying">${ic("arrow-down")}Buying</button><button type="button" role="tab" aria-selected="${sell}" class="${sell ? "on" : ""}" data-ptab="selling">${ic("arrow-up")}Selling</button></div>
 <div class="ita-fld"><div class="ita-in">${ico("indian-rupee")}<input id="f_${k}" data-f="${k}" type="number" min="0" step="any" inputmode="decimal" placeholder="${sell ? "Selling" : "Buying"} Price (Per Unit)" aria-label="${sell ? "Selling" : "Buying"} Price (Per Unit)" value="${esc(FM.v[k])}" ${dis(k)} autocomplete="off"></div></div>
 ${tg(tk)}${on ? taxPanel(FM.pt) : ""}`;
  }
  const paintPrice = () => {
    const e = $("#ita-price");
    if (e) {
      e.innerHTML = priceHtml();
      A.icons();
    }
  };
  /* ---- barcode ---- */
  const ean = () => {
    let d = "890" + String(Math.floor(Math.random() * 1e9)).padStart(9, "0"),
      s = 0;
    for (let i = 0; i < 12; i++) s += +d[i] * (i % 2 ? 3 : 1);
    return d + ((10 - (s % 10)) % 10);
  };
  const taken = (c) =>
    items().some((i) => String(i.id) !== String(FM.id) && i.barcode === c);
  const newCode = () => {
    let c;
    do c = ean();
    while (taken(c) || FM.codes.includes(c));
    return c;
  };
  function syncCodes() {
    if (FM.v.barcodeMode !== "different") return;
    const q = Math.max(0, Math.min(100, parseInt(FM.v.stock, 10) || 0));
    FM.codes = FM.codes.slice(0, q);
    while (FM.codes.length < q) FM.codes.push(newCode());
    FM.v.barcode = FM.codes[0] || "";
  }
  function bcHtml() {
    const v = FM.v,
      d = v.barcodeMode === "different",
      q = parseInt(v.stock, 10) || 0,
      qr = v.codeType === "qr";
    return (
      `${seg("codeType", [
        ["barcode", "Barcode", "barcode"],
        ["qr", "QR Code", "qr-code"],
      ])}${tg("barcodeMode")}<div class="ita-hr2 thin"></div>` +
      (d
        ? q > 0
          ? `<div class="ita-lbl">Barcode for each unit${q > 100 ? ` <small>(first 100 of ${q})</small>` : ""}</div><div class="ita-codes">${FM.codes.map((c, i) => `<div class="ita-in ita-cd">${ico("qr-code")}<input readonly value="${esc(c)}" aria-label="Code ${i + 1}"><button type="button" class="ita-rg" data-it="regen:${i}" aria-label="Regenerate code ${i + 1}" ${dis("barcode")}>${ic("refresh-cw")}</button></div>`).join("")}</div><small class="ita-hint">The server stores only the first code until the backend update.</small>`
          : `<p class="ita-hint">Enter a Qty above to generate a code for each unit</p>`
        : `<div class="ita-fld"><label for="f_barcode">${qr ? "QR Code" : "Barcode"}</label><div class="ita-bcrow"><div class="ita-in">${ico(qr ? "qr-code" : "barcode")}<input id="f_barcode" data-f="barcode" maxlength="100" placeholder="${qr ? "QR Code" : "Barcode"}" value="${esc(v.barcode)}" ${dis("barcode")} autocomplete="off"></div><button type="button" class="ita-sqb dk" data-it="scanfill" aria-label="Scan code" ${dis("barcode")}>${ic("scan-line")}</button><button type="button" class="ita-sqb" data-it="gen" aria-label="Generate code" ${dis("barcode")}>${ic("refresh-cw")}</button></div></div><div class="ita-bcp" id="ita-bcp"></div>`)
    );
  }
  function paintBc() {
    const e = $("#ita-bcs");
    if (!e) return;
    e.innerHTML = bcHtml();
    A.icons();
    paintBcp();
  }
  function paintBcp() {
    const e = $("#ita-bcp");
    if (!e) return;
    const c = FM.v.barcode;
    e.hidden = !c;
    if (c) codeInto(e, c, FM.v.codeType === "qr" ? "qr" : "bar");
  }
  async function genBarcode() {
    try {
      const d = await Api.request("/barcode/generate");
      if (!d || !d.barcode) throw 0;
      collect();
      FM.v.barcode = d.barcode;
      paintBc();
      paintPv();
    } catch (e) {
      A.toast(e && e.kind ? K.apiMsg(e) : "Could not generate a code.", 1);
    }
  }
  /* ---- photo ---- */
  function photoHtml() {
    const v = FM.v.photoPath,
      has = /^(https?:|data:image\/)/.test(v || "");
    return `<div class="ita-ph"><button type="button" class="ita-frame ${has ? "has" : ""}" data-it="photo-pick" aria-label="Add item photo"><i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="c4"></i>${has ? `<img src="${esc(v)}" alt="">` : `<span class="ita-cam">${ic("camera")}</span><b>Add Item Photo</b><small>Camera or Gallery</small>`}</button>${has ? `<button type="button" class="ita-b ghost sm" data-it="photo-rm">Remove photo</button>` : ""}<p class="ita-hint c">Standard size — square photo (1:1), crop after selecting</p>${!V11() && has ? '<p class="ita-hint warn c">Photo upload is pending the backend update: it is not saved yet.</p>' : ""}<input type="file" accept="image/*" id="ita-gal" hidden><input type="file" accept="image/*" capture="environment" id="ita-cam" hidden></div>`;
  }
  const paintPh = () => {
    const e = $("#ita-phw");
    if (e) {
      e.innerHTML = photoHtml();
      A.icons();
    }
  };
  function pickPhotoSheet() {
    const d = sheet(
      `<div class="ita-grab"></div><div class="ita-shh"><span class="ita-oi">${ic("image")}</span><h2>Add Item Photo</h2></div><div class="ita-pick2"><button type="button" class="ita-save" data-pk="cam">${ico("camera")}<span>Camera</span></button><button type="button" class="ita-b ghost big" data-pk="gal">${ic("image")}Gallery</button></div>`,
    );
    d.addEventListener("click", (e) => {
      const b = e.target.closest("[data-pk]");
      if (!b) return;
      d.close();
      (
        $(b.dataset.pk === "cam" ? "#ita-cam" : "#ita-gal") || { click() {} }
      ).click();
    });
  }
  function cropDialog(file) {
    return new Promise((res) => {
      const url = URL.createObjectURL(file),
        im = new Image();
      im.onerror = () => {
        URL.revokeObjectURL(url);
        A.toast("That file is not a valid image.", 1);
        res(null);
      };
      im.onload = () => {
        const V = 260,
          s = Math.max(V / im.width, V / im.height);
        let z = 1,
          ox = (V - im.width * s) / 2,
          oy = (V - im.height * s) / 2,
          done = false;
        const d = A.dlg(
          `<form method="dialog" novalidate><div class="ita-cf"><h3>Crop &amp; Adjust Item Photo</h3><canvas id="cr-c" width="${V}" height="${V}" class="ita-crop"></canvas><p class="ita-hint c">Drag to move, slide to zoom</p><input type="range" id="cr-z" min="1" max="3" step="0.01" value="1" aria-label="Zoom" style="width:100%"></div><footer class="ita-cff"><button type="button" class="ita-b ghost" data-x>Cancel</button><button type="button" class="ita-b dark" id="cr-ok">Use Photo</button></footer></form>`,
        );
        d.classList.add("ita-dlg");
        const c = $("#cr-c", d),
          x = c.getContext("2d");
        const clamp = () => {
          const w = im.width * s * z,
            h = im.height * s * z;
          ox = Math.min(0, Math.max(V - w, ox));
          oy = Math.min(0, Math.max(V - h, oy));
        };
        const draw = () => {
          clamp();
          x.clearRect(0, 0, V, V);
          x.drawImage(im, ox, oy, im.width * s * z, im.height * s * z);
        };
        draw();
        let dr = null;
        c.onpointerdown = (e) => {
          dr = { x: e.clientX, y: e.clientY, ox, oy };
          c.setPointerCapture(e.pointerId);
        };
        c.onpointermove = (e) => {
          if (!dr) return;
          ox = dr.ox + e.clientX - dr.x;
          oy = dr.oy + e.clientY - dr.y;
          draw();
        };
        c.onpointerup = () => {
          dr = null;
        };
        $("#cr-z", d).oninput = (e) => {
          const nz = +e.target.value,
            cx = (V / 2 - ox) / (s * z),
            cy = (V / 2 - oy) / (s * z);
          z = nz;
          ox = V / 2 - cx * s * z;
          oy = V / 2 - cy * s * z;
          draw();
        };
        $("#cr-ok", d).onclick = () => {
          done = true;
          const o = document.createElement("canvas");
          o.width = o.height = 400;
          o.getContext("2d").drawImage(c, 0, 0, V, V, 0, 0, 400, 400);
          URL.revokeObjectURL(url);
          d.close();
          res(o.toDataURL("image/jpeg", 0.85));
        };
        d.addEventListener("close", () => {
          if (!done) {
            URL.revokeObjectURL(url);
            res(null);
          }
        });
      };
      im.src = url;
    });
  }
  async function takePhoto(file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) {
      A.toast("Please choose an image file.", 1);
      return;
    }
    const out = await cropDialog(file);
    if (out && FM) {
      collect();
      FM.v.photoPath = out;
      paintPh();
      paintPv();
    }
  }
  /* ---- category / location pickers (Select Category / Select Location sheets) ---- */
  function pickSheet(k) {
    const kind = k === "category" ? "categories" : "locations",
      T = k === "category" ? "Select Category" : "Select Location",
      noun = k === "category" ? "Category" : "Location",
      ph = k === "category" ? "No categories yet" : "No locations yet";
    const d = sheet("");
    const paint = () => {
      const L = list(k),
        cur = FM.v[k];
      d.innerHTML = `<div class="ita-grab"></div><div class="ita-shh"><span class="ita-oi">${ic(k === "category" ? "shapes" : "map-pin")}</span><h2>${T}</h2><button type="button" class="ita-close" data-x aria-label="Close ${T}">${ic("x")}</button></div>${L.length ? `<div class="ita-pl">${L.map((n) => `<div class="ita-pr ${n === cur ? "on" : ""}"><button type="button" class="ita-pn" data-pv="${esc(n)}">${ic(k === "category" ? "shapes" : "map-pin")}<span>${esc(n)}</span>${n === cur ? `<i class="ita-ck">${ic("check")}</i>` : ""}</button><button type="button" class="ita-pd" data-pdel="${esc(n)}" aria-label="Delete ${esc(n)}">${ic("trash-2")}</button></div>`).join("")}</div>` : `<p class="ita-pe">${ph}</p>`}`;
      A.icons();
    };
    paint();
    d.addEventListener("click", async (e) => {
      const v = e.target.closest("[data-pv]"),
        x = e.target.closest("[data-pdel]");
      if (v) {
        collect();
        FM.v[k] = v.dataset.pv;
        paintPick(k);
        paintPv();
        d.close();
        return;
      }
      if (x) {
        const n = x.dataset.pdel;
        if (
          !(await confirmBox(
            "Delete " + noun + "?",
            `Remove "${n}" from your ${noun.toLowerCase()} list?`,
            "Delete",
          ))
        )
          return;
        const ent = (CAT[kind].rows || []).find(
          (r) => r.name.toLowerCase() === n.toLowerCase(),
        );
        if (ent && CAT[kind].ok) {
          try {
            await Api.request("/" + kind + "/" + encodeURIComponent(ent.id), {
              method: "DELETE",
            });
            await loadMeta(kind, true);
            A.toast(noun + " deleted");
          } catch (err) {
            A.toast(K.apiMsg(err), 1);
            return;
          }
        } else if (
          FM.extra[k].some((z) => z.toLowerCase() === n.toLowerCase())
        ) {
          FM.extra[k] = FM.extra[k].filter(
            (z) => z.toLowerCase() !== n.toLowerCase(),
          );
        } else {
          A.toast(
            `This ${noun.toLowerCase()} comes from existing items. A separate ${noun.toLowerCase()} list needs the backend update.`,
            1,
          );
          return;
        }
        if (FM.v[k].toLowerCase() === n.toLowerCase()) {
          FM.v[k] = "";
          paintPick(k);
          paintPv();
        }
        paint();
      }
    });
  }
  async function addOpt(k) {
    const t = {
      category: ["New Category", "Enter category name", 100],
      location: ["New Location", "Enter Warehouse location name", 100],
      unit: ["Custom Unit", "Enter unit name (e.g. Crate)", 20],
    }[k];
    let n = await askName(...t);
    if (!n || !FM) return null;
    if (k !== "unit") {
      n = await createMeta(k, n);
      if (!n || !FM) return null;
    }
    collect();
    if (!list(k).some((x) => x.toLowerCase() === n.toLowerCase()))
      FM.extra[k].push(n);
    const hit = list(k).find((x) => x.toLowerCase() === n.toLowerCase());
    FM.v[k] = hit;
    if (k === "unit") {
      const sl = $("#f_unit");
      if (sl) {
        const w = document.createElement("div");
        w.innerHTML = unitSel();
        sl.closest(".ita-fld").replaceWith(w.firstChild);
        A.icons();
        $("#f_unit").value = hit;
      }
      paintConv();
    } else paintPick(k);
    paintPv();
    return hit;
  }
  /* ---- secondary unit ---- */
  function convHtml() {
    const v = FM.v,
      p = v.unit && v.unit !== "__new__" ? v.unit : "Select Unit";
    return `<div class="ita-g2"><div class="ita-fld"><label for="f_secUnit">Unit</label><div class="ita-in ita-sel">${ico("ruler")}<select id="f_secUnit" data-f="secUnit" ${dis("secOn")}><option value="">Select Unit</option>${list(
      "unit",
    )
      .filter((u) => u !== v.unit)
      .map(
        (u) =>
          `<option ${u === v.secUnit ? "selected" : ""}>${esc(u)}</option>`,
      )
      .join(
        "",
      )}</select>${ic("chevron-down")}</div></div><div class="ita-fld"><label for="f_secConv">Conversion</label><div class="ita-in">${ico("arrow-left-right")}<span class="ita-pre">1 ${esc(p)} =</span><input id="f_secConv" data-f="secConv" type="number" min="0" step="any" inputmode="decimal" placeholder="0" value="${esc(v.secConv)}" ${dis("secOn")}><span class="ita-suf">${esc(v.secUnit || "")}</span></div></div></div><small class="ita-hint">Secondary unit is kept on this screen only: the backend has no field for it yet.</small>`;
  }
  function paintConv() {
    const e = $("#ita-secb");
    if (!e) return;
    collect();
    e.innerHTML = convHtml();
    A.icons();
    e.hidden = !FM.v.secOn;
  }
  /* ---- page ---- */
  function formPage(id) {
    const edit = !!id;
    K.ensure("items");
    loadMeta("categories");
    loadMeta("locations");
    const src = K.ST.items,
      T = edit ? "Edit Item" : "Add New Item";
    if (src.err) return K.page(T, "", K.errBox("items"));
    if (!src.rows) return K.page(T, "", K.loadingBox);
    if (edit) {
      if (!byId(id)) {
        loadOne(id);
        return K.page(
          "Edit Item",
          "",
          ONE["!" + id]
            ? `<div class="ita ita-list"><div class="ita-empty"><span>${ic("archive")}</span><b>Item not found</b><p><a href="#/items">Back to items</a></p></div></div>`
            : K.loadingBox,
        );
      }
      if (!FM || FM.id !== id) FM = mkFM(id, fromItem(byId(id)), byId(id));
    } else if (!FM || FM.id) {
      FM = mkFM(null, blank());
    }
    const L = FM.id && !V11();
    const s1 = `${inp("name", "Item Name *", "archive", { max: 200, ph: "Enter item name" })}${inp("sku", "SKU", "hash", { max: 100, ph: "Enter SKU" })}<div class="ita-g2">${inp("stock", "Qty", "hash", { t: "number", step: "1", ph: "0", max: 9 })}${unitSel()}</div>
  <div class="ita-sc ${FM.v.secOn ? "on" : ""}" id="ita-scard">${tg("secOn", "sec")}<div id="ita-secb" ${FM.v.secOn ? "" : "hidden"}>${convHtml()}</div></div>
  <div id="ita-pk-category">${pickHtml("category")}</div>${inp("hsnSac", "HSN / SAC Code", "receipt-text", { max: 20, ph: "Enter HSN or SAC code" })}<div id="ita-pk-location">${pickHtml("location")}</div>`;
    return K.page(
      "",
      "",
      `<form id="itf" class="ita ita-form" novalidate onsubmit="return false"><div class="ita-top ita-top2"><button type="button" class="ita-rb" data-it="cancel" aria-label="Back">${ic("arrow-left")}</button><div class="ita-tt2"><h1>${T}</h1><p>${edit ? esc((byId(id) || {}).name || "Update this item’s details") : "Add a product to your inventory"}</p></div><div class="ita-hb"><button type="button" class="ita-rb dark ita-newtop" data-it="save" ${FM.busy ? "disabled" : ""}>${ic("check")}<span class="ita-l">${edit ? "Update Item" : "Save Item"}</span></button></div></div>
 ${L ? `<div class="ita-note" role="note"><b>Backend update pending:</b> this server currently saves only name, prices and quantity when an item is edited. The other fields are shown but locked until the backend is upgraded.</div>` : ""}
 <div class="er" id="it-er" role="alert">${esc(FM.err)}</div><div class="ita-pv" id="ita-pv">${previewHtml()}</div>
 <div class="ita-fgrid"><div class="ita-fcol"><section>${secH(1, "archive", "Item Details")}<div class="ita-fc">${s1}</div></section>
 <section>${secH(2, "tag", "Pricing")}<div class="ita-fc" id="ita-price">${priceHtml()}</div></section>
 </div><div class="ita-fcol"><section>${secH(3, "qr-code", "Barcode")}<div class="ita-fc" id="ita-bcs">${bcHtml()}</div></section>
 <section>${secH(4, "image", "Photo")}<div class="ita-fc" id="ita-phw">${photoHtml()}</div></section></div></div></form>
 <div class="ita-bar"><button type="button" class="ita-save" data-it="save" ${FM.busy ? "disabled" : ""}>${ico("save")}<span>${edit ? "Update Item" : "Save Item"}</span></button></div>`,
    );
  }
  function afterForm() {
    if (!FM) return;
    paintBcp();
    A.icons();
  }
  function collect() {
    if (!FM) return;
    $$("#itf [data-f]").forEach((e) => {
      if (e.type === "file") return;
      FM.v[e.dataset.f] = e.value;
    });
  }
  function validate() {
    const v = FM.v,
      e = [];
    const num = (k, l, int) => {
      if (v[k] === "" || v[k] == null) return;
      const n = Number(v[k]);
      if (!Number.isFinite(n) || n < 0)
        e.push(l + " must be a number, 0 or more.");
      else if (int && !Number.isInteger(n))
        e.push(l + " must be a whole number.");
    };
    if (!v.name.trim()) e.push("Enter item name");
    if (v.name.length > 200) e.push("Item name is too long (200 max).");
    if ((v.saleTaxOn || v.purTaxOn) && v.taxRateLabel === "None")
      e.push("Select a tax rate (or switch the tax toggle off).");
    num("sellingPrice", "Selling price");
    num("purchasePrice", "Buying price");
    num("stock", "Qty", 1);
    if (v.hsnSac && !/^[0-9A-Za-z]{2,20}$/.test(v.hsnSac))
      e.push("Enter a valid HSN or SAC code.");
    if (v.secOn && (!v.secUnit || !(n0(v.secConv) > 0)))
      e.push(
        "Choose the secondary unit and enter a conversion greater than 0, or switch Secondary Unit off.",
      );
    return e;
  }
  const bodyOf = () => {
    const v = FM.v,
      k = FM.keep || {},
      anyTax = v.saleTaxOn || v.purTaxOn,
      lab = anyTax ? v.taxRateLabel : "None";
    return {
      __native: 1,
      name: v.name.trim(),
      sku: v.sku.trim(),
      barcode: (v.barcode || "").trim(),
      barcodeMode: v.barcodeMode,
      unit: v.unit || "Pcs",
      category: v.category || "General",
      hsnSac: v.hsnSac.trim(),
      location: v.location || "",
      sellingPrice: n0(v.sellingPrice),
      purchasePrice: n0(v.purchasePrice),
      salePriceTaxMode:
        v.saleTaxOn && v.saleTaxType === "inclusive" ? "withTax" : "withoutTax",
      purchasePriceTaxMode:
        v.purTaxOn && v.purTaxType === "inclusive" ? "withTax" : "withoutTax",
      salePriceTaxType: v.saleTaxOn ? v.saleTaxType : "",
      purchasePriceTaxType: v.purTaxOn ? v.purTaxType : "",
      taxRateLabel: lab,
      taxRatePercent: taxPct(lab),
      stock: Math.trunc(n0(v.stock)),
      ...(FM.id
        ? {
            discountOnSalePrice: k.discountOnSalePrice || 0,
            discountType: k.discountType || "percentage",
            minStockAlert: k.minStockAlert == null ? 5 : k.minStockAlert,
          }
        : {}),
      ...(V11() && v.photoPath ? { photoPath: v.photoPath } : {}),
    };
  };
  async function save() {
    collect();
    const e = validate(),
      er = $("#it-er");
    FM.err = e[0] || "";
    if (er) er.textContent = FM.err;
    if (e.length) {
      if (er) er.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    if (FM.busy) return;
    FM.busy = true;
    $$("[data-it=save]").forEach((b) => (b.disabled = true));
    const body = bodyOf(),
      edit = !!FM.id,
      photoLost = !V11() && !!FM.v.photoPath;
    try {
      if (edit) {
        await Api.request("/items/" + encodeURIComponent(FM.id), {
          method: "PUT",
          body,
        });
        delete ONE[FM.id];
        A.toast("Item updated successfully");
        await sync();
      } else {
        await K.writeCreate(
          "items",
          async () => {
            await Api.request("/items", { method: "POST", body });
          },
          "Item added successfully!",
          ["summary"],
        );
      }
      if (photoLost)
        setTimeout(
          () =>
            A.toast(
              "Photo was not saved: photo upload needs the backend update.",
              1,
            ),
          600,
        );
      const back = edit ? "/items/" + FM.id : "/items";
      FM = null;
      A.go(back);
    } catch (x) {
      FM.busy = false;
      FM.err = K.apiMsg(x);
      $$("[data-it=save]").forEach((b) => (b.disabled = false));
      const er2 = $("#it-er");
      if (er2) er2.textContent = FM.err;
    }
  }
  /* =========================== SCAN (fills the Barcode field) =========================== */
  let SCAN = null;
  function stopCam() {
    if (SCAN) {
      SCAN.stop = true;
      try {
        SCAN.stream && SCAN.stream.getTracks().forEach((t) => t.stop());
      } catch (e) {}
      SCAN = null;
    }
  }
  function scanDialog(onCode) {
    const d = A.dlg(
      `<form method="dialog" novalidate><div class="ita-cf"><h3>Scan Code</h3><video id="sc-v" class="ita-vid" playsinline muted hidden></video><p class="ita-hint" id="sc-m">Enter barcode/QR code, or use the camera if your browser supports it.</p><div class="ita-bcrow"><input class="inp" id="sc-i" maxlength="100" placeholder="Enter barcode/QR code" autocomplete="off"><button type="button" class="ita-b dark" id="sc-go">Done</button></div><button type="button" class="ita-b ghost" id="sc-cam" ${"BarcodeDetector" in window && navigator.mediaDevices ? "" : 'disabled title="Camera scanning is not supported in this browser"'}>${ic("camera")}Use camera</button><div class="er" id="sc-e" role="alert"></div></div><footer class="ita-cff"><button type="button" class="ita-b ghost" data-x>Cancel</button></footer></form>`,
    );
    d.classList.add("ita-dlg");
    const fin = (c) => {
      c = (c || "").trim();
      if (!c) {
        $("#sc-e", d).textContent = "Enter a code first.";
        return;
      }
      stopCam();
      d.close();
      onCode(c);
    };
    d.addEventListener("close", stopCam);
    $("#sc-go", d).onclick = () => fin($("#sc-i", d).value);
    $("#sc-i", d).addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        fin(e.target.value);
      }
    });
    setTimeout(() => $("#sc-i", d).focus(), 30);
    $("#sc-cam", d).onclick = async () => {
      try {
        const v = $("#sc-v", d),
          det = new BarcodeDetector();
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        SCAN = { stream, stop: false };
        v.hidden = false;
        v.srcObject = stream;
        await v.play();
        $("#sc-m", d).textContent = "Point the camera at the code…";
        const loop = async () => {
          if (!SCAN || SCAN.stop) return;
          try {
            const r = await det.detect(v);
            if (r && r[0] && r[0].rawValue) {
              fin(r[0].rawValue);
              return;
            }
          } catch (e) {}
          setTimeout(loop, 250);
        };
        loop();
      } catch (e) {
        $("#sc-e", d).textContent =
          "Camera error: " +
          (e && e.name === "NotAllowedError"
            ? "permission denied."
            : "could not start the camera.");
      }
    };
  }
  /* =========================== ROUTER + EVENTS =========================== */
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
    window.JoynLiveModules.register("items", route);
    K.Live.onReset(() => {
      IT = dIT();
      FM = null;
      ONE = {};
      resetCat();
      stopCam();
    });
    A.after &&
      A.after.push((path) => {
        if (path === "/items/new" || /^\/items\/[^/]+\/edit$/.test(path))
          afterForm();
      });
    const inForm = (t) => !!(FM && t && t.closest && t.closest("#itf"));
    /* share button sits inside a clickable card: stop the card's navigation first (capture phase) */
    document.addEventListener(
      "click",
      (e) => {
        const b = e.target.closest && e.target.closest('[data-it^="share:"]');
        if (!b || !K) return;
        e.stopPropagation();
        e.preventDefault();
        shareItem(b.dataset.it.slice(6));
      },
      true,
    );
    document.addEventListener("click", (e) => {
      if (!K) return;
      const sg = e.target.closest("[data-seg]");
      if (sg && inForm(sg)) {
        e.preventDefault();
        if (sg.disabled) return;
        collect();
        const [k, val] = sg.dataset.seg.split(":");
        FM.v[k] = val;
        $$("button", sg.parentElement).forEach((x) =>
          x.classList.toggle("on", x === sg),
        );
        if (k === "codeType") paintBc();
        else if (/TaxType$/.test(k)) paintPrice();
        return;
      }
      const tx = e.target.closest("[data-taxl]");
      if (tx && inForm(tx)) {
        e.preventDefault();
        if (tx.disabled) return;
        collect();
        FM.v.taxRateLabel = tx.dataset.taxl;
        paintPrice();
        return;
      }
      const pt = e.target.closest("[data-ptab]");
      if (pt && inForm(pt)) {
        e.preventDefault();
        collect();
        FM.pt = pt.dataset.ptab === "buying" ? "buying" : "selling";
        paintPrice();
        return;
      }
      const b = e.target.closest("[data-it]");
      if (!b) return;
      const [a, ...r] = b.dataset.it.split(":"),
        v = r.join(":"),
        id = location.hash.split("/")[2];
      e.preventDefault();
      if (b.disabled) return;
      (
        ({
          homeback: () => A.go("/"),
          clear: () => {
            const d = dIT();
            ["cat", "stock", "hsn", "loc", "sku", "unit", "min", "max"].forEach(
              (k) => {
                IT[k] = d[k];
              },
            );
            IT.shown = 60;
            const v = $("#ita-vf");
            if (v) {
              v.innerHTML = vfHtml();
              A.icons();
            }
            paintList();
          },
          sort: sortSheet,
          fsettings: filterSheet,
          new: () => {
            FM = null;
            openForm();
            A.go("/items/new");
          },
          more: () => {
            IT.shown += 60;
            paintList();
          },
          cancel: () => {
            const back = FM && FM.id ? "/items/" + FM.id : "/items";
            FM = null;
            A.go(back);
          },
          save,
          gen: genBarcode,
          add: () => addOpt(v),
          pick: () => pickSheet(v),
          regen: () => {
            collect();
            FM.codes[+v] = newCode();
            FM.v.barcode = FM.codes[0] || "";
            paintBc();
            paintPv();
          },
          "photo-pick": pickPhotoSheet,
          "photo-rm": () => {
            collect();
            FM.v.photoPath = "";
            paintPh();
            paintPv();
          },
          scanfill: () =>
            scanDialog((c) => {
              collect();
              FM.v.barcode = c;
              paintBc();
              paintPv();
            }),
          back: () => A.go("/items"),
          edit: () => {
            FM = null;
            A.go("/items/" + id + "/edit");
          },
          del: () => del(id),
        })[a] || (() => {})
      )();
    });
    document.addEventListener("input", (e) => {
      const t = e.target;
      if (!K) return;
      if (
        t.dataset &&
        t.dataset.itf &&
        ["q", "min", "max", "hsn", "sku"].includes(t.dataset.itf)
      ) {
        IT[t.dataset.itf] = t.value;
        IT.shown = 60;
        paintList();
        return;
      }
      if (inForm(t) && t.dataset.f && t.tagName !== "SELECT") {
        const k = t.dataset.f;
        FM.v[k] = t.value;
        if (k === "stock" && FM.v.barcodeMode === "different") {
          syncCodes();
          paintBc();
        }
        if (k === "barcode") paintBcp();
        paintPv();
      }
    });
    document.addEventListener("change", (e) => {
      const t = e.target;
      if (!K || !t.isConnected) return;
      if (t.dataset && t.dataset.itf) {
        IT[t.dataset.itf] = t.value;
        IT.shown = 60;
        paintList();
        return;
      }
      if (t.id === "ita-gal" || t.id === "ita-cam") {
        const f = t.files && t.files[0];
        t.value = "";
        takePhoto(f);
        return;
      }
      if (!inForm(t)) return;
      if (t.dataset.tg) {
        const k = t.dataset.tg;
        collect();
        updTg(t);
        if (k === "secOn") {
          const sb = $("#ita-secb"),
            sc = $("#ita-scard");
          if (sb) sb.hidden = !FM.v.secOn;
          if (sc) sc.classList.toggle("on", !!FM.v.secOn);
          if (FM.v.secOn) paintConv();
        } else if (k === "barcodeMode") {
          syncCodes();
          paintBc();
          paintPv();
        } else {
          if (!FM.v.saleTaxOn && !FM.v.purTaxOn)
            FM.v.taxRateLabel = FM.v.taxRateLabel;
          paintPrice();
        }
        return;
      }
      if (t.dataset.f && t.tagName === "SELECT") {
        const k = t.dataset.f;
        collect();
        if (k === "unit" && t.value === "__new__") {
          FM.v.unit = "";
          t.value = "";
          addOpt("unit");
          return;
        }
        if (k === "unit" || k === "secUnit") paintConv();
        paintPv();
      }
    });
  }
  window.JoynItems = { boot, unitPrice, calc, _state: () => ({ IT, FM }) };
})();
