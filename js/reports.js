/* ============================================================================
   JOYN — REPORTS MODULE (live mode). Mirrors the Android "Business Reports" screen: same sections, same report names.
   Every figure comes from a real backend endpoint through JoynApi.request (auth + x-business-id added there). Nothing is mocked.
   - Reports the backend already computes (Day Book, P&L, Balance Sheet, Cash Flow, Bill-Wise Profit, All Parties, GST summary)
     are rendered by the existing viewer in live-modules.js (JoynLiveModules.legacy).
   - Reports built from list endpoints (/sales/orders, /purchases/orders, /payments, /items, /parties, /expenses) are totalled here
     from the rows the backend returns; the backend caps sales, purchases and payments lists at 200 rows and a banner says so.
   - Reports with no backend endpoint show a "Backend pending" panel naming the endpoint required (see PENDING below).
   ========================================================================== */
(() => {
  "use strict";
  const A = window.JoynApp,
    Api = window.JoynApi,
    Live = window.JoynLive,
    LM = window.JoynLiveModules;
  if (!A || !A.LIVE || !Api || !Live || !LM) return;
  const { esc, ic, seeIt, emptyS, toast } = A,
    CUR = (window.JOYN && window.JOYN.CURRENCY) || "₹";
  const num = (v) => {
    const n = typeof v === "string" ? parseFloat(v) : v;
    return Number.isFinite(n) ? n : 0;
  };
  const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
  const M = (v) =>
    CUR +
    Number(v || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  const Q = (v) =>
    Number(v || 0).toLocaleString(undefined, { maximumFractionDigits: 3 });
  const pick = (o, ks) => {
    if (!o) return undefined;
    for (const k of ks) if (o[k] != null && o[k] !== "") return o[k];
  };
  const iso = (d) =>
    d.getFullYear() +
    "-" +
    String(d.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(d.getDate()).padStart(2, "0");
  const fd = (s) => {
    const d = new Date(s);
    return isNaN(d)
      ? esc(String(s || "—"))
      : d.toLocaleDateString(undefined, {
          day: "numeric",
          month: "short",
          year: "numeric",
        });
  };
  const day = (s) => String(s || "").slice(0, 10);
  const rowsOf = (d, k) => (Array.isArray(d && d[k]) ? d[k] : []);
  const LIMIT = 200,
    rr = () => {
      const y = window.scrollY;
      A.route();
      window.scrollTo(0, y);
    };

  /* ---------------- catalogue: same sections and names as the Android app ---------------- */
  /* [id, title, description, icon]. Ids of the 7 reports already served by the backend keep their original URLs. */
  const CAT = [
    [
      "Transaction",
      "receipt-text",
      "Sales, purchases & financial statements",
      [
        ["sale", "Sale Report", "All sales transactions", "receipt"],
        ["purchase", "Purchase Report", "All purchase entries", "shopping-bag"],
        ["daybook", "Day Book", "Daily transaction summary", "book-open"],
        ["all", "All Transactions", "Complete ledger view", "list"],
        [
          "bill-wise-profit",
          "Bill Wise Profit",
          "Profit per invoice",
          "receipt",
        ],
        ["profit-loss", "Profit & Loss", "Income vs expenses", "trending-up"],
        ["cashflow", "Cash Flow", "Cash movement tracking", "arrow-left-right"],
        ["balance-sheet", "Balance Sheet", "Assets & liabilities", "scale"],
      ],
    ],
    [
      "Party Reports",
      "users",
      "Customers & suppliers",
      [
        ["parties", "All Parties Report", "Complete party list", "users"],
        ["pstmt", "Party Statement", "Full party ledger", "file-text"],
        [
          "ibyparty",
          "Party Report By Item",
          "Item movement per party",
          "package",
        ],
        ["pwpl", "Party Wise Profit & Loss", "Profit per party", "trending-up"],
        [
          "spparty",
          "Sale/Purchase by Party",
          "Sales and purchases per party",
          "users",
        ],
      ],
    ],
    [
      "Item / Stock Reports",
      "package",
      "Catalogue, stock & discounts",
      [
        ["istock", "Stock Summary Report", "Current stock levels", "package"],
        [
          "stockdet",
          "Stock Detail Report",
          "Detailed stock history",
          "clipboard-list",
        ],
        [
          "low",
          "Low Stock Summary Report",
          "Items at or below minimum",
          "triangle-alert",
        ],
        ["idet", "Item Detail Report", "Sales per item", "file-text"],
        ["iwpl", "Item Wise Profit & Loss", "Profit per item", "trending-up"],
        ["iwd", "Item Wise Discount", "Discount by item", "percent"],
        ["disc", "Discount Report", "All discounts given", "percent"],
        [
          "spcat",
          "Sale/Purchase By Item Category",
          "Category-wise sales and purchases",
          "layers",
        ],
        ["batch", "Item Batch Report", "Batch-wise stock", "layers"],
        ["serial", "Item Serial Report", "Serial-number stock", "hash"],
      ],
    ],
    [
      "GST Reports",
      "percent",
      "Tax summaries & returns",
      [
        ["gst", "GST Report", "Output vs input tax", "percent"],
        ["gsttx", "GST Transaction Report", "All GST transactions", "receipt"],
        ["gstrate", "GST Rate Report", "Tax by rate", "percent"],
        ["gstr1", "GSTR-1", "Outward supplies summary", "file-text"],
        ["gstr2", "GSTR-2", "Inward supplies & ITC", "file-text"],
        ["gstr3b", "GSTR-3B", "Monthly summary return", "file-text"],
        ["gstr9", "GSTR-9", "Annual return", "file-text"],
        ["hsn", "Sale Summary by HSN", "HSN Sales Summary", "hash"],
        ["sac", "SAC Report", "Service (SAC) code sales", "hash"],
        ["sched", "Schedule Report", "Scheduled tax statements", "calendar"],
      ],
    ],
    [
      "Expense Reports",
      "banknote",
      "Expense tracking",
      [
        [
          "expcat",
          "Expense Category Report",
          "Expenses by category",
          "banknote",
        ],
        ["expitem", "Expense Item Report", "Expenses by item", "banknote"],
        [
          "exptx",
          "Expense Transaction Report",
          "All expense entries",
          "wallet",
        ],
      ],
    ],
    [
      "Loan Reports",
      "landmark",
      "Loans, bank & payments",
      [
        ["loan", "Loan Statement", "Full loan ledger", "landmark"],
        ["bank", "Bank Statement", "Account transactions", "landmark"],
        ["paysum", "Payment Summary", "Totals by payment mode", "wallet"],
      ],
    ],
    [
      "Sale / Purchase Orders",
      "clipboard-list",
      "Sale & purchase orders",
      [
        [
          "orditem",
          "Sale/Purchase Order Item Report",
          "Items across orders",
          "package",
        ],
        [
          "ordtx",
          "Sale/Purchase Order Transaction Report",
          "All order transactions",
          "receipt",
        ],
      ],
    ],
  ];
  const ALL = CAT.flatMap((g) =>
    g[3].map((r) => ({
      id: r[0],
      title: r[1],
      desc: r[2],
      icon: r[3],
      group: g[0],
    })),
  );
  const BY = Object.fromEntries(ALL.map((r) => [r.id, r]));
  const LEGACY = new Set([
    "daybook",
    "profit-loss",
    "balance-sheet",
    "cashflow",
    "bill-wise-profit",
    "parties",
    "gst",
    "expenses",
  ]);

  /* reports with no backend endpoint: nothing is fabricated, the screen names what the backend must provide */
  const PENDING = {
    iwpl: {
      why: "The backend has no per-item cost rule. Bill Wise Profit is available because the server calculates it per invoice.",
      ep: "GET /api/v1/reports/item-wise-profit?startDate&endDate&itemId",
      res: "{ success, items:[{ itemId, name, qtySold, saleAmount, costAmount, profit }] }",
    },
    stockdet: {
      why: "The backend keeps only the current stock figure per item. There is no stock-in / stock-out ledger to build opening, in, out and closing from.",
      ep: "GET /api/v1/reports/stock-detail?startDate&endDate&itemId",
      res: "{ success, items:[{ itemId, name, unit, opening, stockIn, stockOut, closing }] }",
    },
    batch: {
      why: "Items have no batch data in the backend (no batch number, expiry or batch-wise stock).",
      ep: "GET /api/v1/reports/item-batches?itemId",
      res: "{ success, batches:[{ itemId, itemName, batchNo, mfgDate, expiryDate, quantity }] }",
    },
    serial: {
      why: "Items have no serial-number data in the backend.",
      ep: "GET /api/v1/reports/item-serials?itemId",
      res: "{ success, serials:[{ itemId, itemName, serialNo, status, saleRef }] }",
    },
    sched: {
      why: "The Schedule Report is not produced by any backend endpoint and its definition is not exposed by the API.",
      ep: "GET /api/v1/reports/gst/schedule?startDate&endDate",
      res: "{ success, rows:[…] } (shape to be defined with the Android team)",
    },
    loan: {
      why: "The backend has no loan accounts.",
      ep: "GET /api/v1/loans and GET /api/v1/loans/:id/statement",
      res: "{ success, loans:[{ id, name, principal, outstanding }] } / { success, ledger:[…] }",
    },
    bank: {
      why: "The backend has no bank accounts or bank ledger.",
      ep: "GET /api/v1/bank-accounts and GET /api/v1/bank-accounts/:id/statement",
      res: "{ success, accounts:[…] } / { success, ledger:[{ date, type, debit, credit, balance }] }",
    },
  };
  const GSTR9_ = {
    why: "GSTR-9 (annual return) is not produced by any backend endpoint.",
    ep: "GET /api/v1/reports/gst/gstr-9?financialYear",
    res: "{ success, … } (shape to be defined)",
  };
  PENDING.gstr9 = GSTR9_;

  /* ---------------- state ---------------- */
  const CACHE = new Map(),
    F = {};
  let GSTR_TAB = "gstr-1";
  Live.onReset(() => {
    CACHE.clear();
    for (const k in F) delete F[k];
  });
  const presets = () => {
    const t = new Date(),
      y = t.getFullYear(),
      m = t.getMonth(),
      wd = (t.getDay() + 6) % 7,
      fyY = m >= 3 ? y : y - 1;
    return {
      today: ["Today", iso(t), iso(t)],
      yesterday: [
        "Yesterday",
        iso(new Date(y, m, t.getDate() - 1)),
        iso(new Date(y, m, t.getDate() - 1)),
      ],
      week: [
        "This Week",
        iso(new Date(y, m, t.getDate() - wd)),
        iso(new Date(y, m, t.getDate() - wd + 6)),
      ],
      month: ["This Month", iso(new Date(y, m, 1)), iso(new Date(y, m + 1, 0))],
      last: ["Last Month", iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))],
      fy: [
        "This Financial Year",
        iso(new Date(fyY, 3, 1)),
        iso(new Date(fyY + 1, 2, 31)),
      ],
      all: ["All Time", "", ""],
    };
  };
  const GST_IDS = new Set([
    "gsttx",
    "gstrate",
    "hsn",
    "sac",
    "gstr1",
    "gstr2",
    "gstr3b",
    "gstr9",
  ]);
  const fresh = (id) => {
    const k = id === "pstmt" ? "all" : "month",
      p = presets()[k];
    return {
      pre: k,
      f: p[1],
      t: p[2],
      day: iso(new Date()),
      zero: "show",
      oc: "consider",
      bs: "liab",
      seg: "in",
      sq: false,
      txt: "",
      party: "",
      item: "",
      status: "",
      mode: "",
      type: "",
      cat: "",
      q: "",
      sort: "",
      tab: "",
    };
  };
  const st = (id) => F[id] || (F[id] = fresh(id));
  const NO_DATE = new Set(["parties", "istock", "low", "loan", "bank"]);

  /* ---------------- data layer (Api.request de-duplicates identical in-flight GETs; results are cached per business) ---------------- */
  function get(path) {
    const key = Api.businessId() + "|" + path,
      c = CACHE.get(key);
    if (c && c.res) return c;
    if (c && c.loading) return c;
    if (c) return c;
    console.log(c);

    const e = { loading: true, res: null, err: null },
      my = Api.epoch();
    CACHE.set(key, e);
    Api.request(path)
      .then(
        (d) => {
          if (my !== Api.epoch()) return;
          e.res = d;
        },
        (x) => {
          if ((x && x.kind === "stale") || my !== Api.epoch()) return;
          e.err = x;
        },
      )
      .finally(() => {
        if (my !== Api.epoch()) return;
        e.loading = false;
        rr();
      });
    return e;
  }
  const qs = (o) => {
    const a = Object.entries(o)
      .filter(([, v]) => v !== "" && v != null)
      .map(([k, v]) => k + "=" + encodeURIComponent(v));
    return a.length ? "?" + a.join("&") : "";
  };
  /* sources: each returns {loading,err,rows(), raw} */
  const SRC = {
    sales: (s) =>
      get(
        "/sales/orders" +
          qs({ startDate: s.f, endDate: s.t, partyId: s.party }),
      ),
    purchases: () => get("/purchases/orders"),
    payments: (s) => get("/payments" + qs({ partyId: s.party })),
    items: () => get("/items"),
    parties: () => get("/parties"),
    expenses: (s) =>
      get(
        "/expenses" +
          qs({ startDate: s.f, endDate: s.t, category: s.cat, limit: 1000 }),
      ),
  };
  const KEY = {
    sales: "orders",
    purchases: "orders",
    payments: "payments",
    items: "items",
    parties: "parties",
    expenses: "expenses",
  };
  const inR = (d, s) => {
    d = day(d);
    return (!s.f || d >= s.f) && (!s.t || d <= s.t);
  };
  /* normalised rows (field names exactly as the backend sends them) */
  const nSale = (o) => ({
    id: o.id,
    no: o.invoiceNo,
    date: day(o.date),
    party: o.customerName || "",
    partyId: o.partyId || "",
    total: num(o.totalAmount),
    paid: num(o.receivedAmount),
    mode: o.paymentMode || "",
    state: o.stateOfSupply || "",
    lines: Array.isArray(o.items) ? o.items : [],
  });
  const nPur = (o) => ({
    id: o.id,
    no: o.orderNo,
    date: day(o.date),
    party: o.partyName || "",
    partyId: o.partyId || "",
    total: num(o.totalAmount),
    lines: Array.isArray(o.items) ? o.items : [],
  });
  const nPay = (p) => ({
    id: p.id,
    no: p.receiptNo,
    date: day(p.date),
    party: p.partyName || "",
    partyId: p.partyId || "",
    amt: num(p.receivedAmount != null ? p.receivedAmount : p.amount),
    mode: p.paymentType || p.paymentMode || "Cash",
    out: !!Number(p.isPaymentOut),
  });
  const L = {
    name: (l) => pick(l, ["name", "itemName"]) || "—",
    qty: (l) => num(pick(l, ["quantity", "qty"])),
    rate: (l) =>
      num(
        pick(l, [
          "rate",
          "sellingPrice",
          "price",
          "purchasePrice",
          "unitPrice",
        ]),
      ),
    disc: (l) => num(l.discount),
    amt: (l) =>
      l.amount != null && l.amount !== ""
        ? num(l.amount)
        : num(pick(l, ["quantity", "qty"])) *
            num(
              pick(l, [
                "rate",
                "sellingPrice",
                "price",
                "purchasePrice",
                "unitPrice",
              ]),
            ) -
          num(l.discount),
    itemId: (l) => String(pick(l, ["id", "itemId"]) || ""),
    gst: (l) => num(pick(l, ["taxRatePercent", "tax_rate_percent", "gstRate"])),
    unit: (l) => pick(l, ["unit"]) || "",
  };
  const exd = (x) => day(pick(x, ["expenseDate", "date", "createdAt"]));
  const due = (x) => r2(x.total - x.paid);
  const statusOf = (x) =>
    due(x) <= 0.005 ? "Paid" : x.paid > 0 ? "Partial" : "Unpaid";
  const chip = (s) =>
    seeIt({ Paid: "g", Partial: "o", Unpaid: "r" }[s] || "n", s);

  /* ---------------- result model: {cols,rows:[{c,go?,lm?}],sum:[[label,value]],csv:{head,rows},notes:[html],loading,err} ---------------- */
  const wait = (...es) => {
    const e = es.find((x) => x.err);
    if (e) return { err: e.err };
    if (es.some((x) => x.loading || !x.res)) return { loading: true };
    return null;
  };
  const banner = (rows) =>
    rows.length >= LIMIT
      ? `The server returns at most ${LIMIT} records for this list, so older records may be missing. Narrow the date range or check the source screen.`
      : "";
  const link = {
    sale: (id) =>
      `<button class="b sm" data-lm="rep-sale:${esc(id)}">View</button>`,
    pur: (id) =>
      `<button class="b sm" data-lm="rep-pur:${esc(id)}">View</button>`,
    party: (id, n) =>
      id
        ? `<button class="b sm" data-lm="party-stmt:${esc(id)}">${esc(n || "Statement")}</button>`
        : esc(n || "—"),
  };
  const srt = (a, s, f) => {
    const k = s.sort || "";
    if (!k) return a;
    const [c, d] = k.split(":"),
      g = f[c];
    if (!g) return a;
    return [...a].sort((x, y) => {
      const p = g(x),
        q = g(y),
        r = typeof p === "number" ? p - q : String(p).localeCompare(String(q));
      return d === "d" ? -r : r;
    });
  };
  const srch = (a, s, f) => {
    const q = s.q.trim().toLowerCase();
    return q ? a.filter((x) => f(x).toLowerCase().includes(q)) : a;
  };

  const BUILD = {
    sale(s) {
      const e = SRC.sales(s),
        w = wait(e);
      if (w) return w;
      const raw = rowsOf(e.res, "orders");
      let a = raw.map(nSale);
      if (s.status) a = a.filter((x) => statusOf(x) === s.status);
      a = srch(a, s, (x) => `${x.no} ${x.party}`);
      a = srt(a, s, {
        date: (x) => x.date,
        total: (x) => x.total,
        due: due,
        party: (x) => x.party,
      });
      const T = sum(a, (x) => x.total),
        P = sum(a, (x) => x.paid);
      return {
        notes: [banner(raw)],
        sum: [
          ["Transactions", a.length, 1],
          ["Total Sale", T],
          [
            "Balance Due",
            r2(
              sum(
                a.filter((x) => due(x) > 0.005),
                due,
              ),
            ),
          ],
        ],
        cards: a.map((x) => ({
          partyId: x.partyId,
          n: x.party || "Cash Sale",
          d: x.date,
          tag: "SALE #" + x.no,
          amt: x.total,
          badge: statusOf(x),
          foot: [
            ["file-text", "Items", x.lines.length],
            ["banknote", "Payment", x.mode || "Cash"],
          ],
          act: "rep-sale:" + x.id,
        })),
        cols: [
          "Invoice",
          "Date",
          "Customer",
          ">Total",
          ">Received",
          ">Due",
          "Status",
          "",
        ],
        rows: a.map((x) => ({
          c: [
            esc(x.no ?? "—"),
            fd(x.date),
            esc(x.party || "—"),
            M(x.total),
            M(x.paid),
            M(due(x)),
            chip(statusOf(x)),
            link.sale(x.id),
          ],
        })),
        csv: {
          head: [
            "Invoice",
            "Date",
            "Customer",
            "Total",
            "Received",
            "Due",
            "Status",
          ],
          rows: a.map((x) => [
            x.no,
            x.date,
            x.party,
            x.total,
            x.paid,
            due(x),
            statusOf(x),
          ]),
          foot: ["", "", "Total", T, P, r2(T - P), ""],
        },
      };
    },
    purchase(s) {
      const e = SRC.purchases(),
        w = wait(e);
      if (w) return w;
      const raw = rowsOf(e.res, "orders");
      let a = raw
        .map(nPur)
        .filter((x) => inR(x.date, s) && (!s.party || x.partyId === s.party));
      a = srch(a, s, (x) => `${x.no} ${x.party}`);
      a = srt(a, s, {
        date: (x) => x.date,
        total: (x) => x.total,
        party: (x) => x.party,
      });
      const T = sum(a, (x) => x.total);
      return {
        notes: [
          banner(raw),
          "Purchase bills do not record a payment in the backend, so paid and due amounts are not available.",
        ],
        sum: [
          ["Transactions", a.length, 1],
          ["Total Purchase", T],
        ],
        cards: a.map((x) => ({
          partyId: x.partyId,
          n: x.party || "—",
          d: x.date,
          tag: "PURCHASE #" + x.no,
          amt: x.total,
          foot: [["file-text", "Items", x.lines.length]],
          act: "rep-pur:" + x.id,
        })),
        cols: ["Bill", "Date", "Supplier", ">Total", ""],
        rows: a.map((x) => ({
          c: [
            esc(x.no ?? "—"),
            fd(x.date),
            esc(x.party || "—"),
            M(x.total),
            link.pur(x.id),
          ],
        })),
        csv: {
          head: ["Bill", "Date", "Supplier", "Total"],
          rows: a.map((x) => [x.no, x.date, x.party, x.total]),
          foot: ["", "", "Total", T],
        },
      };
    },
    all(s) {
      const a1 = SRC.sales(s),
        a2 = SRC.purchases(),
        a3 = SRC.payments(s),
        a4 = SRC.expenses(s),
        w = wait(a1, a2, a3, a4);
      if (w) return w;
      let a = [
        ...rowsOf(a1.res, "orders")
          .map(nSale)
          .map((x) => ({
            k: "Sale",
            date: x.date,
            ref: x.no,
            party: x.party,
            amt: x.total,
            dir: 1,
            id: x.id,
            partyId: x.partyId,
            st: statusOf(x),
            due: due(x),
          })),
        ...rowsOf(a2.res, "orders")
          .map(nPur)
          .filter((x) => inR(x.date, s) && (!s.party || x.partyId === s.party))
          .map((x) => ({
            k: "Purchase",
            date: x.date,
            ref: x.no,
            party: x.party,
            amt: x.total,
            dir: -1,
            id: x.id,
            partyId: x.partyId,
          })),
        ...rowsOf(a3.res, "payments")
          .map(nPay)
          .filter((x) => inR(x.date, s))
          .map((x) => ({
            k: x.out ? "Payment Out" : "Payment In",
            date: x.date,
            ref: x.no,
            party: x.party,
            amt: x.amt,
            dir: x.out ? -1 : 1,
            partyId: x.partyId,
          })),
        ...(s.party
          ? []
          : rowsOf(a4.res, "expenses").map((e) => ({
              k: "Expense",
              date: exd(e),
              ref: e.category || "",
              party: e.notes || "",
              amt: num(e.amount),
              dir: -1,
            }))),
      ];
      if (s.type) a = a.filter((x) => x.k === s.type);
      a = srch(a, s, (x) => `${x.k} ${x.ref} ${x.party}`);
      a.sort((p, q) => q.date.localeCompare(p.date));
      const tot = (k) =>
        r2(
          sum(
            a.filter((x) => x.k === k),
            (x) => x.amt,
          ),
        );
      return {
        notes: [
          banner(rowsOf(a1.res, "orders")) ||
            banner(rowsOf(a2.res, "orders")) ||
            banner(rowsOf(a3.res, "payments")),
        ],
        v2: {
          n: a.length,
          total: r2(sum(a, (x) => x.amt)),
          due: r2(
            sum(
              a.filter((x) => x.k === "Sale"),
              (x) => x.due || 0,
            ),
          ),
        },
        sum: [
          ["Entries", a.length, 1],
          ["Sales", tot("Sale")],
          ["Purchases", tot("Purchase")],
          ["Payments in", tot("Payment In")],
          ["Payments out", tot("Payment Out")],
          ["Expenses", tot("Expense")],
        ],
        cards: a.map((x) => ({
          partyId: x.partyId,
          n: x.party || x.k,
          d: x.date,
          k: x.k,
          tagv2: x.k + (x.ref ? " #" + x.ref : ""),
          tag: x.k.toUpperCase() + (x.ref ? " #" + x.ref : ""),
          amt: x.amt,
          badge: x.st || "",
          act:
            x.k === "Sale"
              ? "rep-sale:" + x.id
              : x.k === "Purchase"
                ? "rep-pur:" + x.id
                : "",
        })),
        cols: ["Type", "Date", "Reference", "Party / notes", ">Amount", ""],
        rows: a.map((x) => ({
          c: [
            esc(x.k),
            fd(x.date),
            esc(x.ref ?? "—"),
            esc(x.party || "—"),
            `<span class="${x.dir < 0 ? "neg" : ""}">${M(x.amt)}</span>`,
            x.k === "Sale"
              ? link.sale(x.id)
              : x.k === "Purchase"
                ? link.pur(x.id)
                : "",
          ],
        })),
        csv: {
          head: ["Type", "Date", "Reference", "Party / notes", "Amount"],
          rows: a.map((x) => [x.k, x.date, x.ref, x.party, x.amt]),
        },
      };
    },
    pstmt(s) {
      const ps = SRC.parties(),
        w0 = wait(ps);
      if (w0) return w0;
      const list = rowsOf(ps.res, "parties");
      if (!list.length)
        return {
          empty: [
            "users",
            "No parties yet",
            "Add a customer or supplier to see a statement.",
          ],
          sum: [],
        };
      const p0 = list.find((p) => p.id === s.party);
      if (!p0) {
        const q = s.q.trim().toLowerCase(),
          a = list.filter(
            (p) =>
              !q ||
              `${p.name} ${p.contactNumber || ""}`.toLowerCase().includes(q),
          );
        return {
          picker: a,
          total: list.length,
          sum: [],
          csv: {
            head: ["Party", "Type", "Phone"],
            rows: a.map((p) => [p.name, p.partyType, p.contactNumber]),
          },
        };
      }
      const e = get("/reports/party-statement/" + encodeURIComponent(p0.id)),
        w = wait(e);
      if (w) return w;
      const d = e.res.data || e.res;
      if (!Array.isArray(d.ledger))
        return { err: { message: "Unexpected response from the server." } };
      const all = d.ledger,
        led = all.filter((x) => x.type === "Opening Balance" || inR(x.date, s)),
        hid = all.length - led.length,
        pn = (d.party && d.party.name) || p0.name;
      return {
        stmt: {
          party: p0,
          name: pn,
          type: p0.partyType || "",
          phone: p0.contactNumber || "",
          led,
        },
        notes: [
          hid > 0
            ? `${hid} entr${hid === 1 ? "y is" : "ies are"} outside the selected period and hidden. Balances are running balances calculated by the server from the first entry.`
            : "Balances are running balances calculated by the server from the first entry.",
        ],
        sum: [
          ["Opening Balance", num(d.party && d.party.openingBalance)],
          ["Total Sale", num(d.totalSale)],
          ["Total Payment", num(d.totalPayment), 0, "pos"],
          [
            "Closing Balance",
            num(d.closingBalance),
            0,
            num(d.closingBalance) < 0 ? "neg" : "amb",
          ],
        ],
        csv: {
          head: [
            "Party",
            "Date",
            "Type",
            "Voucher",
            "Debit",
            "Credit",
            "Balance",
          ],
          rows: led.map((x) => [
            pn,
            day(x.date),
            x.type,
            x.voucherNo,
            x.debit,
            x.credit,
            x.balance,
          ]),
        },
      };
    },
    ibyparty(s) {
      const a1 = SRC.sales(s),
        a2 = SRC.purchases(),
        w = wait(a1, a2);
      if (w) return w;
      const m = {},
        add = (k, x) =>
          x.lines.forEach((l) => {
            const key = k + "|" + (x.partyId || x.party) + "|" + L.name(l),
              r =
                m[key] ||
                (m[key] = { k, p: x.party, i: L.name(l), q: 0, v: 0 });
            r.q += L.qty(l);
            r.v += L.amt(l);
          });
      rowsOf(a1.res, "orders")
        .map(nSale)
        .forEach((x) => add("Sale", x));
      rowsOf(a2.res, "orders")
        .map(nPur)
        .filter((x) => inR(x.date, s) && (!s.party || x.partyId === s.party))
        .forEach((x) => add("Purchase", x));
      let a = Object.values(m);
      a = srch(a, s, (x) => `${x.p} ${x.i}`).sort(
        (p, q) => p.p.localeCompare(q.p) || p.i.localeCompare(q.i),
      );
      return {
        notes: [banner(rowsOf(a1.res, "orders"))],
        sum: [
          ["Rows", a.length, 1],
          [
            "Sale value",
            r2(
              sum(
                a.filter((x) => x.k === "Sale"),
                (x) => x.v,
              ),
            ),
          ],
          [
            "Purchase value",
            r2(
              sum(
                a.filter((x) => x.k === "Purchase"),
                (x) => x.v,
              ),
            ),
          ],
        ],
        cols: ["Party", "Item", "Type", ">Qty", ">Amount"],
        rows: a.map((x) => ({
          c: [esc(x.p || "—"), esc(x.i), x.k, Q(x.q), M(x.v)],
        })),
        csv: {
          head: ["Party", "Item", "Type", "Qty", "Amount"],
          rows: a.map((x) => [x.p, x.i, x.k, x.q, x.v]),
        },
      };
    },
    istock(s) {
      const e = SRC.items(),
        w = wait(e);
      if (w) return w;
      let a = rowsOf(e.res, "items");
      if (s.item) a = a.filter((x) => x.id === s.item);
      if (s.cat) a = a.filter((x) => (x.category || "General") === s.cat);
      a = srch(a, s, (x) => x.name);
      a = srt(a, s, {
        name: (x) => x.name,
        stock: (x) => num(x.stock),
        value: (x) => Math.max(0, num(x.stock)) * num(x.purchasePrice),
      });
      const val = (x) => r2(Math.max(0, num(x.stock)) * num(x.purchasePrice));
      return {
        notes: [
          "Stock value = stock × purchase price for items in stock, the same rule the Items screen uses.",
        ],
        sum: [
          ["Items", a.length, 1],
          ["Stock value", r2(sum(a, val))],
          ["Out of stock", a.filter((x) => num(x.stock) <= 0).length, 1],
        ],
        cols: [
          "Item",
          "Category",
          "Unit",
          ">Stock",
          ">Purchase",
          ">Sale",
          ">Value",
        ],
        rows: a.map((x) => ({
          c: [
            esc(x.name),
            esc(x.category || "—"),
            esc(x.unit || ""),
            Q(num(x.stock)),
            M(x.purchasePrice),
            M(x.sellingPrice),
            M(val(x)),
          ],
        })),
        csv: {
          head: [
            "Item",
            "Category",
            "Unit",
            "Stock",
            "Purchase price",
            "Sale price",
            "Value",
          ],
          rows: a.map((x) => [
            x.name,
            x.category,
            x.unit,
            num(x.stock),
            num(x.purchasePrice),
            num(x.sellingPrice),
            val(x),
          ]),
          foot: ["", "", "", "", "", "Total", r2(sum(a, val))],
        },
      };
    },
    low(s) {
      const e = SRC.items(),
        w = wait(e);
      if (w) return w;
      let a = rowsOf(e.res, "items").filter(
        (x) => num(x.stock) <= num(x.minStockAlert),
      );
      a = srch(a, s, (x) => x.name).sort((p, q) => num(p.stock) - num(q.stock));
      return {
        notes: [
          "An item is low when its stock is at or below its minimum stock alert (the rule used by the Items screen).",
        ],
        sum: [
          ["Low-stock items", a.length, 1],
          ["Out of stock", a.filter((x) => num(x.stock) <= 0).length, 1],
        ],
        cols: ["Item", "Category", ">Stock", ">Minimum", ">Short by"],
        rows: a.map((x) => ({
          c: [
            esc(x.name),
            esc(x.category || "—"),
            Q(num(x.stock)),
            Q(num(x.minStockAlert)),
            Q(Math.max(0, num(x.minStockAlert) - num(x.stock))),
          ],
        })),
        csv: {
          head: ["Item", "Category", "Stock", "Minimum", "Short by"],
          rows: a.map((x) => [
            x.name,
            x.category,
            num(x.stock),
            num(x.minStockAlert),
            Math.max(0, num(x.minStockAlert) - num(x.stock)),
          ]),
        },
      };
    },
    idet(s) {
      return itemSales(s, true);
    },
    gstr1(s) {
      return gstrBuild(s, "gstr-1");
    },
    gstr2(s) {
      return gstrBuild(s, "gstr-2");
    },
    gstr3b(s) {
      return gstrBuild(s, "gstr-3b");
    },
    spparty(s) {
      const a1 = SRC.sales(s),
        a2 = SRC.purchases(),
        w = wait(a1, a2);
      if (w) return w;
      const m = {},
        add = (k, x) => {
          const key = x.partyId || x.party || "—",
            r =
              m[key] || (m[key] = { p: x.party || "—", sale: 0, pur: 0, n: 0 });
          r[k] += x.total;
          r.n++;
        };
      rowsOf(a1.res, "orders")
        .map(nSale)
        .forEach((x) => add("sale", x));
      rowsOf(a2.res, "orders")
        .map(nPur)
        .filter((x) => inR(x.date, s) && (!s.party || x.partyId === s.party))
        .forEach((x) => add("pur", x));
      let a = Object.values(m);
      a = srch(a, s, (x) => x.p).sort(
        (p, q) => q.sale + q.pur - (p.sale + p.pur),
      );
      return {
        notes: [banner(rowsOf(a1.res, "orders"))],
        sum: [
          ["Parties", a.length, 1],
          ["Total sale", r2(sum(a, (x) => x.sale))],
          ["Total purchase", r2(sum(a, (x) => x.pur))],
        ],
        cols: ["Party", ">Transactions", ">Sale", ">Purchase"],
        rows: a.map((x) => ({
          c: [esc(x.p), x.n, M(r2(x.sale)), M(r2(x.pur))],
        })),
        csv: {
          head: ["Party", "Transactions", "Sale", "Purchase"],
          rows: a.map((x) => [x.p, x.n, r2(x.sale), r2(x.pur)]),
        },
      };
    },
    pwpl(s) {
      const e = get(
          "/reports/bill-wise-profit" + qs({ startDate: s.f, endDate: s.t }),
        ),
        w = wait(e);
      if (w) return w;
      const m = {};
      rowsOf(e.res, "bills").forEach((b) => {
        const r =
          m[b.partyName] ||
          (m[b.partyName] = {
            p: b.partyName,
            n: 0,
            sale: 0,
            cost: 0,
            profit: 0,
          });
        r.n++;
        r.sale += num(b.saleAmount);
        r.cost += num(b.costAmount);
        r.profit += num(b.profit);
      });
      let a = Object.values(m);
      a = srch(a, s, (x) => x.p).sort((p, q) => q.profit - p.profit);
      const S = r2(sum(a, (x) => x.sale)),
        Pf = r2(sum(a, (x) => x.profit));
      return {
        notes: [
          "Grouped from the server-calculated Bill Wise Profit (cost and profit come from the backend rule).",
        ],
        sum: [
          ["Parties", a.length, 1],
          ["Sale", S],
          ["Cost", r2(sum(a, (x) => x.cost))],
          ["Profit", Pf],
        ],
        cols: ["Party", ">Invoices", ">Sale", ">Cost", ">Profit", ">Margin"],
        rows: a.map((x) => ({
          c: [
            esc(x.p),
            x.n,
            M(r2(x.sale)),
            M(r2(x.cost)),
            M(r2(x.profit)),
            x.sale ? ((x.profit / x.sale) * 100).toFixed(1) + "%" : "—",
          ],
        })),
        csv: {
          head: ["Party", "Invoices", "Sale", "Cost", "Profit"],
          rows: a.map((x) => [x.p, x.n, r2(x.sale), r2(x.cost), r2(x.profit)]),
          foot: ["", "Total", S, "", Pf],
        },
      };
    },
    spcat(s) {
      const a1 = SRC.sales(s),
        a2 = SRC.purchases(),
        a3 = SRC.items(),
        w = wait(a1, a2, a3);
      if (w) return w;
      const cat = {};
      rowsOf(a3.res, "items").forEach(
        (i) => (cat[i.id] = i.category || "General"),
      );
      const m = {},
        add = (k, x) =>
          x.lines.forEach((l) => {
            const c = cat[L.itemId(l)] || "Uncategorised",
              r = m[c] || (m[c] = { c, sq: 0, sv: 0, pq: 0, pv: 0 });
            r[k + "q"] += L.qty(l);
            r[k + "v"] += L.amt(l);
          });
      rowsOf(a1.res, "orders")
        .map(nSale)
        .forEach((x) => add("s", x));
      rowsOf(a2.res, "orders")
        .map(nPur)
        .filter((x) => inR(x.date, s))
        .forEach((x) => add("p", x));
      let a = Object.values(m);
      a = srch(a, s, (x) => x.c).sort((p, q) => q.sv + q.pv - (p.sv + p.pv));
      return {
        notes: [
          banner(rowsOf(a1.res, "orders")),
          "Category comes from the item master; lines whose item has no match appear as Uncategorised.",
        ],
        sum: [
          ["Categories", a.length, 1],
          ["Sale", r2(sum(a, (x) => x.sv))],
          ["Purchase", r2(sum(a, (x) => x.pv))],
        ],
        cols: [
          "Category",
          ">Sale qty",
          ">Sale amount",
          ">Purchase qty",
          ">Purchase amount",
        ],
        rows: a.map((x) => ({
          c: [esc(x.c), Q(x.sq), M(r2(x.sv)), Q(x.pq), M(r2(x.pv))],
        })),
        csv: {
          head: [
            "Category",
            "Sale qty",
            "Sale amount",
            "Purchase qty",
            "Purchase amount",
          ],
          rows: a.map((x) => [x.c, x.sq, r2(x.sv), x.pq, r2(x.pv)]),
        },
      };
    },
    iwd(s) {
      const e = SRC.sales(s),
        w = wait(e);
      if (w) return w;
      const raw = rowsOf(e.res, "orders"),
        m = {};
      raw.map(nSale).forEach((x) =>
        x.lines.forEach((l) => {
          if (L.disc(l) <= 0 || (s.item && L.itemId(l) !== s.item)) return;
          const k = L.name(l),
            r = m[k] || (m[k] = { n: k, q: 0, d: 0, v: 0 });
          r.q += L.qty(l);
          r.d += L.disc(l);
          r.v += L.amt(l);
        }),
      );
      let a = Object.values(m);
      a = srch(a, s, (x) => x.n).sort((p, q) => q.d - p.d);
      return {
        notes: [banner(raw)],
        sum: [
          ["Items with discount", a.length, 1],
          ["Total discount", r2(sum(a, (x) => x.d))],
        ],
        cols: ["Item", ">Qty", ">Sales amount", ">Discount"],
        rows: a.map((x) => ({ c: [esc(x.n), Q(x.q), M(r2(x.v)), M(r2(x.d))] })),
        csv: {
          head: ["Item", "Qty", "Sales amount", "Discount"],
          rows: a.map((x) => [x.n, x.q, r2(x.v), r2(x.d)]),
          foot: ["", "", "Total", r2(sum(a, (x) => x.d))],
        },
      };
    },
    disc(s) {
      const e = SRC.sales(s),
        w = wait(e);
      if (w) return w;
      const raw = rowsOf(e.res, "orders"),
        a = [];
      raw.map(nSale).forEach((x) =>
        x.lines.forEach((l) => {
          if (L.disc(l) > 0 && (!s.item || L.itemId(l) === s.item))
            a.push({
              no: x.no,
              date: x.date,
              party: x.party,
              item: L.name(l),
              qty: L.qty(l),
              rate: L.rate(l),
              d: L.disc(l),
              id: x.id,
            });
        }),
      );
      const b = srch(a, s, (x) => `${x.no} ${x.party} ${x.item}`).sort((p, q) =>
        q.date.localeCompare(p.date),
      );
      return {
        notes: [
          banner(raw),
          "Discount is the amount recorded on each invoice line (the server subtracts it from quantity × rate).",
        ],
        sum: [
          ["Discounted lines", b.length, 1],
          ["Total discount", r2(sum(b, (x) => x.d))],
        ],
        cols: [
          "Invoice",
          "Date",
          "Customer",
          "Item",
          ">Qty",
          ">Rate",
          ">Discount",
          "",
        ],
        rows: b.map((x) => ({
          c: [
            esc(x.no ?? "—"),
            fd(x.date),
            esc(x.party || "—"),
            esc(x.item),
            Q(x.qty),
            M(x.rate),
            M(x.d),
            link.sale(x.id),
          ],
        })),
        csv: {
          head: [
            "Invoice",
            "Date",
            "Customer",
            "Item",
            "Qty",
            "Rate",
            "Discount",
          ],
          rows: b.map((x) => [
            x.no,
            x.date,
            x.party,
            x.item,
            x.qty,
            x.rate,
            x.d,
          ]),
          foot: ["", "", "", "", "", "Total", r2(sum(b, (x) => x.d))],
        },
      };
    },
    gstrate(s) {
      const e = get(
          "/reports/gst/gstr-1" + qs({ startDate: s.f, endDate: s.t }),
        ),
        w = wait(e);
      if (w) return w;
      const a = rowsOf(e.res, "rateWiseBreakup");
      return {
        notes: [
          "Rate-wise breakup of outward supplies from GSTR-1, calculated by the server.",
        ],
        sum: [
          [
            "Taxable value",
            num(e.res.summary && e.res.summary.totalTaxableValue),
          ],
          ["Total tax", num(e.res.summary && e.res.summary.totalTaxLiability)],
        ],
        cols: [
          "Rate",
          ">Taxable value",
          ">CGST",
          ">SGST",
          ">IGST",
          ">Total tax",
        ],
        rows: a.map((x) => ({
          c: [
            x.rate + "%",
            M(x.taxableValue),
            M(x.cgst),
            M(x.sgst),
            M(x.igst),
            M(x.totalTax),
          ],
        })),
        csv: {
          head: ["Rate %", "Taxable", "CGST", "SGST", "IGST", "Total tax"],
          rows: a.map((x) => [
            x.rate,
            x.taxableValue,
            x.cgst,
            x.sgst,
            x.igst,
            x.totalTax,
          ]),
        },
      };
    },
    gsttx(s) {
      const p = qs({ startDate: s.f, endDate: s.t }),
        e1 = get("/reports/gst/gstr-1" + p),
        e2 = get("/reports/gst/gstr-2" + p),
        w = wait(e1, e2);
      if (w) return w;
      const g = e1.res;
      let a = [
        ...rowsOf(g.b2bSummary, "invoices").map((x) => ({
          k: "Sale (B2B)",
          no: x.invoiceNo,
          date: day(x.date),
          party: x.customerName,
          tx: x.taxableValue,
          cg: x.cgst,
          sg: x.sgst,
          ig: x.igst,
          tot: x.totalAmount,
        })),
        ...rowsOf(g.b2cLargeSummary, "invoices").map((x) => ({
          k: "Sale (B2C large)",
          no: x.invoiceNo,
          date: day(x.date),
          party: x.customerName,
          tx: x.taxableValue,
          cg: 0,
          sg: 0,
          ig: x.igst,
          tot: x.totalAmount,
        })),
        ...rowsOf(e2.res, "inwardSupplies").map((x) => ({
          k: "Purchase",
          no: x.orderNo,
          date: day(x.date),
          party: x.supplierName,
          tx: x.taxableValue,
          cg: x.itcCgst,
          sg: x.itcSgst,
          ig: x.itcIgst,
          tot: x.totalAmount,
        })),
      ];
      a = srch(a, s, (x) => `${x.no} ${x.party}`).sort((p, q) =>
        q.date.localeCompare(p.date),
      );
      const b2cs = g.b2cSmallSummary || {};
      return {
        notes: [
          `The server lists B2B and B2C-large sales and all purchases one by one. ${num(b2cs.count)} B2C-small sale(s) worth ${M(b2cs.taxableValue)} taxable are reported by the server only as one combined line and are not itemised here.`,
        ],
        sum: [
          ["Transactions", a.length, 1],
          ["Taxable value", r2(sum(a, (x) => x.tx))],
          ["Tax", r2(sum(a, (x) => num(x.cg) + num(x.sg) + num(x.ig)))],
        ],
        cols: [
          "Type",
          "No",
          "Date",
          "Party",
          ">Taxable",
          ">CGST",
          ">SGST",
          ">IGST",
          ">Total",
        ],
        rows: a.map((x) => ({
          c: [
            esc(x.k),
            esc(x.no ?? "—"),
            fd(x.date),
            esc(x.party || "—"),
            M(x.tx),
            M(x.cg),
            M(x.sg),
            M(x.ig),
            M(x.tot),
          ],
        })),
        csv: {
          head: [
            "Type",
            "No",
            "Date",
            "Party",
            "Taxable",
            "CGST",
            "SGST",
            "IGST",
            "Total",
          ],
          rows: a.map((x) => [
            x.k,
            x.no,
            x.date,
            x.party,
            x.tx,
            x.cg,
            x.sg,
            x.ig,
            x.tot,
          ]),
        },
      };
    },
    hsn(s) {
      return hsnRep(s, false);
    },
    sac(s) {
      return hsnRep(s, true);
    },
    ordtx(s) {
      const a1 = SRC.sales(s),
        a2 = SRC.purchases(),
        w = wait(a1, a2);
      if (w) return w;
      let a = [
        ...rowsOf(a1.res, "orders")
          .map(nSale)
          .map((x) => ({ k: "Sale", ...x })),
        ...rowsOf(a2.res, "orders")
          .map(nPur)
          .filter((x) => inR(x.date, s) && (!s.party || x.partyId === s.party))
          .map((x) => ({ k: "Purchase", ...x })),
      ];
      if (s.type) a = a.filter((x) => x.k === s.type);
      if (s.status)
        a = a.filter((x) => x.k === "Sale" && statusOf(x) === s.status);
      a = srch(a, s, (x) => `${x.no} ${x.party}`).sort((p, q) =>
        q.date.localeCompare(p.date),
      );
      const sl = a.filter((x) => x.k === "Sale");
      return {
        notes: [
          banner(rowsOf(a1.res, "orders")),
          "The backend has one order type per side: every sale is a sale order and every purchase a purchase order. Payment status exists for sales only.",
        ],
        sum: [
          ["Orders", a.length, 1],
          ["Sale orders", r2(sum(sl, (x) => x.total))],
          [
            "Purchase orders",
            r2(
              sum(
                a.filter((x) => x.k === "Purchase"),
                (x) => x.total,
              ),
            ),
          ],
          [
            "Sales outstanding",
            r2(
              sum(
                sl.filter((x) => due(x) > 0.005),
                due,
              ),
            ),
          ],
        ],
        cards: a.map((x) => ({
          partyId: x.partyId,
          n: x.party || "—",
          d: x.date,
          tag: (x.k === "Sale" ? "SALE" : "PURCHASE") + " ORDER #" + x.no,
          amt: x.total,
          badge: x.k === "Sale" ? statusOf(x) : "",
          foot: [["file-text", "Items", x.lines.length]],
          act: x.k === "Sale" ? "rep-sale:" + x.id : "rep-pur:" + x.id,
        })),
        cols: [
          "Type",
          "No",
          "Date",
          "Party",
          ">Total",
          ">Paid",
          ">Due",
          "Status",
          "",
        ],
        rows: a.map((x) => ({
          c: [
            x.k,
            esc(x.no ?? "—"),
            fd(x.date),
            esc(x.party || "—"),
            M(x.total),
            x.k === "Sale" ? M(x.paid) : "—",
            x.k === "Sale" ? M(due(x)) : "—",
            x.k === "Sale" ? chip(statusOf(x)) : "—",
            x.k === "Sale" ? link.sale(x.id) : link.pur(x.id),
          ],
        })),
        csv: {
          head: [
            "Type",
            "No",
            "Date",
            "Party",
            "Total",
            "Paid",
            "Due",
            "Status",
          ],
          rows: a.map((x) => [
            x.k,
            x.no,
            x.date,
            x.party,
            x.total,
            x.k === "Sale" ? x.paid : "",
            x.k === "Sale" ? due(x) : "",
            x.k === "Sale" ? statusOf(x) : "",
          ]),
        },
      };
    },
    orditem(s) {
      const a1 = SRC.sales(s),
        a2 = SRC.purchases(),
        w = wait(a1, a2);
      if (w) return w;
      let a = [];
      rowsOf(a1.res, "orders")
        .map(nSale)
        .forEach((x) =>
          x.lines.forEach((l) =>
            a.push({ k: "Sale", date: x.date, no: x.no, party: x.party, l }),
          ),
        );
      rowsOf(a2.res, "orders")
        .map(nPur)
        .filter((x) => inR(x.date, s) && (!s.party || x.partyId === s.party))
        .forEach((x) =>
          x.lines.forEach((l) =>
            a.push({
              k: "Purchase",
              date: x.date,
              no: x.no,
              party: x.party,
              l,
            }),
          ),
        );
      if (s.type) a = a.filter((x) => x.k === s.type);
      if (s.item) a = a.filter((x) => L.itemId(x.l) === s.item);
      a = srch(a, s, (x) => `${x.no} ${x.party} ${L.name(x.l)}`).sort((p, q) =>
        q.date.localeCompare(p.date),
      );
      return {
        notes: [banner(rowsOf(a1.res, "orders"))],
        sum: [
          ["Lines", a.length, 1],
          ["Quantity", Q(sum(a, (x) => L.qty(x.l))), 3],
          ["Amount", r2(sum(a, (x) => L.amt(x.l)))],
        ],
        cols: [
          "Type",
          "Order",
          "Date",
          "Party",
          "Item",
          ">Qty",
          ">Rate",
          ">Amount",
        ],
        rows: a.map((x) => ({
          c: [
            x.k,
            esc(x.no ?? "—"),
            fd(x.date),
            esc(x.party || "—"),
            esc(L.name(x.l)),
            Q(L.qty(x.l)),
            M(L.rate(x.l)),
            M(L.amt(x.l)),
          ],
        })),
        csv: {
          head: [
            "Type",
            "Order",
            "Date",
            "Party",
            "Item",
            "Qty",
            "Rate",
            "Amount",
          ],
          rows: a.map((x) => [
            x.k,
            x.no,
            x.date,
            x.party,
            L.name(x.l),
            L.qty(x.l),
            L.rate(x.l),
            L.amt(x.l),
          ]),
        },
      };
    },
    paysum(s) {
      const e = SRC.payments(s),
        w = wait(e);
      if (w) return w;
      const raw = rowsOf(e.res, "payments"),
        a = raw.map(nPay).filter((x) => inR(x.date, s)),
        m = {};
      a.forEach((x) => {
        const r = m[x.mode] || (m[x.mode] = { mode: x.mode, i: 0, o: 0, n: 0 });
        x.out ? (r.o += x.amt) : (r.i += x.amt);
        r.n++;
      });
      const g = Object.values(m).sort((p, q) => q.i + q.o - (p.i + p.o));
      return {
        notes: [banner(raw)],
        sum: [
          ["Received", r2(sum(g, (x) => x.i))],
          ["Paid out", r2(sum(g, (x) => x.o))],
          ["Net", r2(sum(g, (x) => x.i - x.o))],
        ],
        cols: ["Mode", ">Payments", ">Received", ">Paid out", ">Net"],
        rows: g.map((x) => ({
          c: [esc(x.mode), x.n, M(r2(x.i)), M(r2(x.o)), M(r2(x.i - x.o))],
        })),
        csv: {
          head: ["Mode", "Payments", "Received", "Paid out", "Net"],
          rows: g.map((x) => [x.mode, x.n, r2(x.i), r2(x.o), r2(x.i - x.o)]),
        },
      };
    },
    exptx(s) {
      const e = SRC.expenses(s),
        w = wait(e);
      if (w) return w;
      let a = rowsOf(e.res, "expenses");
      a = srch(a, s, (x) => `${x.category} ${x.type} ${x.notes}`);
      a = [...a].sort((p, q) => exd(q).localeCompare(exd(p)));
      return {
        notes: [],
        sum: [
          ["Entries", a.length, 1],
          ["Total expenses", r2(sum(a, (x) => num(x.amount)))],
        ],
        cols: ["Date", "Category", "Type", "Mode", "Notes", ">Amount"],
        rows: a.map((x) => ({
          c: [
            fd(exd(x)),
            esc(x.category || "—"),
            esc(x.type || "—"),
            esc(x.paymentMode || "—"),
            esc(x.notes || ""),
            M(num(x.amount)),
          ],
        })),
        csv: {
          head: ["Date", "Category", "Type", "Mode", "Notes", "Amount"],
          rows: a.map((x) => [
            exd(x),
            x.category,
            x.type,
            x.paymentMode,
            x.notes,
            num(x.amount),
          ]),
          foot: ["", "", "", "", "Total", r2(sum(a, (x) => num(x.amount)))],
        },
      };
    },
    expcat(s) {
      return expGroup(s, "category", "Category");
    },
    expitem(s) {
      return expGroup(s, "type", "Item (expense type)");
    },
  };
  function sum(a, f) {
    return a.reduce((t, x) => t + (Number(f(x)) || 0), 0);
  }
  function itemSales(s, detail) {
    const e = SRC.sales(s),
      w = wait(e);
    if (w) return w;
    const raw = rowsOf(e.res, "orders"),
      m = {};
    raw.map(nSale).forEach((x) =>
      x.lines.forEach((l) => {
        const id = L.itemId(l) || L.name(l);
        if (s.item && L.itemId(l) !== s.item) return;
        const r =
          m[id] ||
          (m[id] = {
            n: L.name(l),
            u: L.unit(l),
            q: 0,
            v: 0,
            d: 0,
            inv: new Set(),
          });
        r.q += L.qty(l);
        r.v += L.amt(l);
        r.d += L.disc(l);
        r.inv.add(x.id);
      }),
    );
    let a = Object.values(m);
    a = srch(a, s, (x) => x.n);
    a = srt(a, s, { name: (x) => x.n, qty: (x) => x.q, amt: (x) => x.v });
    if (!s.sort) a.sort((p, q) => q.q - p.q);
    const cols = detail
      ? ["Item", "Unit", ">Invoices", ">Qty sold", ">Discount", ">Sales amount"]
      : ["Item", "Unit", ">Qty sold", ">Sales amount"];
    const row = (x) =>
      detail
        ? [esc(x.n), esc(x.u), x.inv.size, Q(x.q), M(r2(x.d)), M(r2(x.v))]
        : [esc(x.n), esc(x.u), Q(x.q), M(r2(x.v))];
    return {
      notes: [
        banner(raw),
        "Sales amount = quantity × rate − discount for each invoice line (the same line rule the server uses for GST). Item-level profit has no server rule; use Bill Wise Profit for server-calculated profit.",
      ],
      sum: [
        ["Items sold", a.length, 1],
        ["Quantity", Q(sum(a, (x) => x.q)), 3],
        ["Sales amount", r2(sum(a, (x) => x.v))],
      ],
      cols,
      rows: a.map((x) => ({ c: row(x) })),
      csv: {
        head: cols.map((c) => c.replace(">", "")),
        rows: a.map((x) =>
          detail
            ? [x.n, x.u, x.inv.size, x.q, r2(x.d), r2(x.v)]
            : [x.n, x.u, x.q, r2(x.v)],
        ),
      },
    };
  }
  function hsnRep(s, sac) {
    const e = get(
        "/reports/gst/hsn-summary" + qs({ startDate: s.f, endDate: s.t }),
      ),
      w = wait(e);
    if (w) return w;
    let a = rowsOf(e.res, "hsnSummary");
    if (sac) a = a.filter((x) => String(x.hsnCode).startsWith("99"));
    a = srch(a, s, (x) => `${x.hsnCode} ${x.description}`);
    return {
      wa: "hsn",
      raw: e.res,
      notes: [
        sac
          ? "SAC codes are the HSN/SAC entries starting with 99 (service codes). Items without a code appear as N/A in the HSN report."
          : "Calculated by the server from sales in the selected period.",
      ],
      sum: [
        [sac ? "SAC codes" : "HSN codes", a.length, 1],
        ["Taxable value", r2(sum(a, (x) => x.taxableValue))],
        ["Total value", r2(sum(a, (x) => x.totalValue))],
      ],
      cols: [
        sac ? "SAC" : "HSN / SAC",
        "Description",
        "Unit",
        ">Qty",
        ">Rate",
        ">Taxable",
        ">CGST",
        ">SGST",
        ">IGST",
        ">Total",
      ],
      rows: a.map((x) => ({
        c: [
          esc(x.hsnCode),
          esc(x.description || ""),
          esc(x.unit || ""),
          Q(x.totalQuantity),
          x.taxRatePercent + "%",
          M(x.taxableValue),
          M(x.cgst),
          M(x.sgst),
          M(x.igst),
          M(x.totalValue),
        ],
      })),
      csv: {
        head: [
          "HSN/SAC",
          "Description",
          "Unit",
          "Qty",
          "Rate %",
          "Taxable",
          "CGST",
          "SGST",
          "IGST",
          "Total",
        ],
        rows: a.map((x) => [
          x.hsnCode,
          x.description,
          x.unit,
          x.totalQuantity,
          x.taxRatePercent,
          x.taxableValue,
          x.cgst,
          x.sgst,
          x.igst,
          x.totalValue,
        ]),
      },
    };
  }
  function expGroup(s, key, label) {
    const e = SRC.expenses(s),
      w = wait(e);
    if (w) return w;
    const m = {};
    rowsOf(e.res, "expenses").forEach((x) => {
      const k = x[key] || "—",
        r = m[k] || (m[k] = { k, n: 0, v: 0 });
      r.n++;
      r.v += num(x.amount);
    });
    let a = Object.values(m);
    a = srch(a, s, (x) => x.k).sort((p, q) => q.v - p.v);
    const T = r2(sum(a, (x) => x.v));
    return {
      notes: [],
      sum: [
        ["Groups", a.length, 1],
        ["Total expenses", T],
      ],
      cols: [label, ">Entries", ">Amount", ">Share"],
      rows: a.map((x) => ({
        c: [
          esc(x.k),
          x.n,
          M(r2(x.v)),
          T ? ((x.v / T) * 100).toFixed(1) + "%" : "—",
        ],
      })),
      csv: {
        head: [label, "Entries", "Amount"],
        rows: a.map((x) => [x.k, x.n, r2(x.v)]),
        foot: ["", "Total", T],
      },
    };
  }

  /* ---------------- reports the backend already calculates (same endpoints as before, shown in the app layout) ---------------- */
  const dd = (e) => e.res && (e.res.data || e.res),
    bad = () => ({ err: { message: "Unexpected response from the server." } });
  BUILD.daybook = (s) => {
    const e = get("/reports/daybook" + qs({ date: s.day })),
      w = wait(e);
    if (w) return w;
    const d = dd(e),
      m = d.summary;
    if (!m || !Array.isArray(d.transactions)) return bad();
    return {
      sum: [
        ["Sales", num(m.totalSales)],
        ["Purchases", num(m.totalPurchases)],
        ["Expenses", num(m.totalExpenses)],
        ["Net Cash", num(m.netCashFlow)],
      ],
      day: d.transactions,
      csv: {
        head: ["Type", "Title", "Details", "Amount", "Time"],
        rows: d.transactions.map((t) => [
          t.type,
          t.title,
          t.subtitle,
          t.amount,
          t.timestamp,
        ]),
      },
    };
  };
  BUILD["profit-loss"] = (s) => {
    const e = get(
        "/reports/profit-loss" + qs({ startDate: s.f, endDate: s.t }),
      ),
      w = wait(e);
    if (w) return w;
    const d = dd(e);
    if (!Array.isArray(d.rows)) return bad();
    return {
      sum: [
        ["Gross Profit", num(d.grossProfit)],
        ["Net Profit", num(d.netProfit)],
      ],
      pl: d.rows,
      csv: {
        head: ["Line", "Amount", "Effect"],
        rows: d.rows
          .filter((r) => r.type !== "sectionHeader")
          .map((r) => [r.label, r.amount, r.isPositive ? "+" : "-"]),
      },
    };
  };
  BUILD.parties = (s) => {
    const e = get("/reports/parties"),
      w = wait(e);
    if (w) return w;
    const d = dd(e);
    if (!Array.isArray(d.parties)) return bad();
    return {
      sum: [
        ["Parties", num(d.totalParties), 1],
        ["Receivables", num(d.totalReceivables), 0, "pos"],
        ["Payables", num(d.totalPayables), 0, "amb"],
        ["Net Balance", num(d.netBalance)],
      ],
      cols: ["Party", "Type", "Phone", ">Balance"],
      rows: d.parties.map((p) => ({
        c: [
          esc(p.name),
          esc(p.partyType || "—"),
          esc(p.phone || "—"),
          `<span class="${num(p.balance) < 0 ? "neg" : ""}">${M(num(p.balance))}</span>`,
        ],
      })),
      csv: {
        head: ["Party", "Type", "Phone", "Balance"],
        rows: d.parties.map((p) => [p.name, p.partyType, p.phone, p.balance]),
      },
    };
  };
  BUILD.gst = (s) => {
    const e = get(
        "/reports/gst/summary" + qs({ startDate: s.f, endDate: s.t }),
      ),
      w = wait(e);
    if (w) return w;
    const d = dd(e),
      g = d.gstSummary || d;
    if (g.totalTaxableSales == null) return bad();
    const known = [
        "b2bSales",
        "b2cSales",
        "totalTaxableSales",
        "totalTaxCollected",
        "cgst",
        "sgst",
        "igst",
      ],
      camel = (k) =>
        String(k)
          .replace(/([A-Z])/g, " $1")
          .replace(/^./, (c) => c.toUpperCase()),
      extra = Object.entries(g).filter(
        ([k, v]) => typeof v === "number" && !known.includes(k),
      );
    const sec = [
      {
        title: "Output Tax",
        rows: [
          { l: "CGST", a: num(g.cgst) },
          { l: "SGST", a: num(g.sgst) },
          { l: "IGST", a: num(g.igst) },
          {
            l: "Total tax collected",
            a: num(g.totalTaxCollected),
            cls: "rp-tot",
          },
        ],
      },
    ];
    if (extra.length)
      sec.push({
        title: "Other Figures",
        rows: extra.map(([k, v]) => ({ l: camel(k), a: num(v) })),
      });
    return {
      sum: [
        ["Taxable Sales", num(g.totalTaxableSales)],
        ["Tax Collected", num(g.totalTaxCollected)],
        ["B2B Sales", num(g.b2bSales)],
        ["B2C Sales", num(g.b2cSales)],
      ],
      sections: sec,
      csv: {
        head: ["Section", "Line", "Amount"],
        rows: sec.flatMap((x) => x.rows.map((r) => [x.title, r.l, r.a])),
      },
    };
  };

  BUILD["bill-wise-profit"] = (s) => {
    const e = get(
        "/reports/bill-wise-profit" + qs({ startDate: s.f, endDate: s.t }),
      ),
      w = wait(e);
    if (w) return w;
    const d = dd(e);
    if (!Array.isArray(d.bills)) return bad();
    const P = num(d.totalProfit),
      sg = (v) => (v < 0 ? "−" : "+") + M(Math.abs(v)),
      bills = srch(
        d.bills.map((b) => ({
          inv: b.invoiceNo,
          partyId: b.partyId,
          p: b.partyName || "—",
          d: day(b.date),
          sale: num(b.saleAmount),
          cost: num(b.costAmount),
          pr: num(b.profit),
          mg: num(b.marginPercentage),
        })),
        s,
        (x) => `${x.inv} ${x.p}`,
      );
    return {
      sum: [
        ["Total Sale", num(d.totalRevenue), 0, "", "receipt-text"],
        ["Profit / Loss", sg(P), 3, P < 0 ? "neg" : "pos", "trending-up"],
      ],
      bills,
      sg,
      notes: [
        "Cost and profit are calculated by the server (estimated cost where no purchase price is recorded).",
      ],
      csv: {
        head: [
          "Invoice",
          "Party",
          "Date",
          "Sale",
          "Cost",
          "Profit",
          "Margin %",
        ],
        rows: bills.map((b) => [b.inv, b.p, b.d, b.sale, b.cost, b.pr, b.mg]),
      },
    };
  };
  BUILD["balance-sheet"] = (s) => {
    const asOn = s.t && s.t < iso(new Date()) ? s.t : iso(new Date()),
      e = get("/reports/balance-sheet" + qs({ asOnDate: asOn })),
      w = wait(e);
    if (w) return w;
    const d = dd(e);
    if (!Array.isArray(d.assetCards) || !Array.isArray(d.liabilityCards))
      return bad();
    const side = (t, ic_, total, cards) => ({
      title: t,
      icon: ic_,
      total: num(total),
      cards,
      caption: cards
        .flatMap((c) =>
          (c.rows || [])
            .filter((r) => r.style !== "subtotal")
            .map((r) => r.label),
        )
        .join(" + "),
    });
    const bs = {
      liab: side(
        "Total Liabilities",
        "landmark",
        d.totalLiabilitiesAndEquity != null
          ? d.totalLiabilitiesAndEquity
          : d.totalAssets,
        d.liabilityCards,
      ),
      assets: side("Total Assets", "trending-up", d.totalAssets, d.assetCards),
    };
    const flat = (x) =>
      x.cards.flatMap((c) =>
        (c.rows || []).flatMap((r) => [
          [x.title.replace("Total ", ""), r.label, num(r.amount)],
          ...(r.children || []).map((ch) => [
            x.title.replace("Total ", ""),
            "  " + ch.label,
            num(ch.amount),
          ]),
        ]),
      );
    return {
      bs,
      asOn,
      notes: [
        "Balance sheet is calculated by the server as on " + dmy(asOn) + ".",
      ],
      csv: {
        head: ["Section", "Line", "Amount"],
        rows: [...flat(bs.liab), ...flat(bs.assets)],
      },
    };
  };
  BUILD.cashflow = (s) => {
    const e = get("/reports/cashflow" + qs({ startDate: s.f, endDate: s.t })),
      a1 = SRC.sales(s),
      a2 = SRC.purchases(),
      a3 = SRC.payments(s),
      a4 = SRC.expenses(s),
      w = wait(e, a1, a2, a3, a4);
    if (w) return w;
    const d = dd(e);
    if (!d || d.moneyIn == null || d.moneyOut == null) return bad();
    const inn = [
      ...rowsOf(a1.res, "orders")
        .map(nSale)
        .map((x) => ({
          n: x.party || "Sale",
          d: x.date,
          t: "Sale",
          a: x.total,
        })),
      ...rowsOf(a3.res, "payments")
        .map(nPay)
        .filter((x) => !x.out && inR(x.date, s))
        .map((x) => ({
          n: x.party || "Payment In",
          d: x.date,
          t: "Payment In",
          a: x.amt,
        })),
    ];
    const out = [
      ...rowsOf(a2.res, "orders")
        .map(nPur)
        .filter((x) => inR(x.date, s))
        .map((x) => ({
          n: x.party || "Purchase",
          d: x.date,
          t: "Purchase",
          a: x.total,
        })),
      ...rowsOf(a3.res, "payments")
        .map(nPay)
        .filter((x) => x.out && inR(x.date, s))
        .map((x) => ({
          n: x.party || "Payment Out",
          d: x.date,
          t: "Payment Out",
          a: x.amt,
        })),
      ...rowsOf(a4.res, "expenses").map((x) => ({
        n: x.category || "Expense",
        d: exd(x),
        t: "Expense",
        a: num(x.amount),
      })),
    ];
    const fl = (a) =>
      srch(
        s.zero === "hide" ? a.filter((x) => x.a !== 0) : a,
        s,
        (x) => `${x.n} ${x.t}`,
      ).sort((p, q) => q.d.localeCompare(p.d));
    const open =
        s.oc === "ignore" ? 0 : num(d.summary && d.summary.openingCash),
      mi = num(d.moneyIn),
      mo = num(d.moneyOut),
      close = r2(open + mi - mo);
    return {
      cf: {
        open,
        mi,
        mo,
        close,
        list: fl(s.seg === "out" ? out : inn),
        out: s.seg === "out",
      },
      notes: [
        banner(rowsOf(a1.res, "orders")) ||
          banner(rowsOf(a2.res, "orders")) ||
          banner(rowsOf(a3.res, "payments")),
        "Money in = sales + payments received; money out = purchases + payments made + expenses (the server rule). Totals come from the server.",
      ],
      csv: {
        head: ["Direction", "Name", "Date", "Type", "Amount"],
        rows: [
          ...fl(inn).map((x) => ["In", x.n, x.d, x.t, x.a]),
          ...fl(out).map((x) => ["Out", x.n, x.d, x.t, x.a]),
        ],
      },
    };
  };

  /* ---------------- GSTR returns (GSTR-1, GSTR-2, GSTR-3B from the backend; GSTR-9 pending) ---------------- */
  function gstrBuild(s, t) {
    const p = qs({ startDate: s.f, endDate: s.t });
    const e = get("/reports/gst/" + t + p),
      w = wait(e);
    if (w) return w;
    const d = e.res;
    if (t === "gstr-1") {
      const g = d.summary || {};
      return {
        wa: t,
        raw: d,
        notes: [],
        sum: [
          ["Invoices", g.totalInvoices, 1],
          ["Taxable value", g.totalTaxableValue],
          ["CGST", g.totalCgst],
          ["SGST", g.totalSgst],
          ["IGST", g.totalIgst],
          ["Tax liability", g.totalTaxLiability],
          ["Invoice value", g.totalInvoiceValue],
        ],
        cols: [
          "Section",
          "Invoice",
          "Date",
          "Customer",
          "GSTIN",
          ">Taxable",
          ">CGST",
          ">SGST",
          ">IGST",
          ">Total",
        ],
        rows: [
          ...rowsOf(d.b2bSummary, "invoices").map((x) => [
            "B2B",
            x.invoiceNo,
            x.date,
            x.customerName,
            x.customerGstin,
            x.taxableValue,
            x.cgst,
            x.sgst,
            x.igst,
            x.totalAmount,
          ]),
          ...rowsOf(d.b2cLargeSummary, "invoices").map((x) => [
            "B2C large",
            x.invoiceNo,
            x.date,
            x.customerName,
            "",
            x.taxableValue,
            0,
            0,
            x.igst,
            x.totalAmount,
          ]),
        ]
          .map((x) => ({
            c: [
              x[0],
              esc(x[1] ?? "—"),
              fd(x[2]),
              esc(x[3] || "—"),
              esc(x[4] || "—"),
              M(x[5]),
              M(x[6]),
              M(x[7]),
              M(x[8]),
              M(x[9]),
            ],
          }))
          .concat(
            d.b2cSmallSummary && d.b2cSmallSummary.count
              ? [
                  {
                    c: [
                      "B2C small",
                      "—",
                      "—",
                      `${d.b2cSmallSummary.count} invoice(s) combined`,
                      "—",
                      M(d.b2cSmallSummary.taxableValue),
                      M(d.b2cSmallSummary.cgst),
                      M(d.b2cSmallSummary.sgst),
                      M(d.b2cSmallSummary.igst),
                      M(d.b2cSmallSummary.totalAmount),
                    ],
                  },
                ]
              : [],
          ),
        csv: {
          head: [
            "Section",
            "Invoice",
            "Date",
            "Customer",
            "GSTIN",
            "Taxable",
            "CGST",
            "SGST",
            "IGST",
            "Total",
          ],
          rows: [
            ...rowsOf(d.b2bSummary, "invoices").map((x) => [
              "B2B",
              x.invoiceNo,
              x.date,
              x.customerName,
              x.customerGstin,
              x.taxableValue,
              x.cgst,
              x.sgst,
              x.igst,
              x.totalAmount,
            ]),
            ...rowsOf(d.b2cLargeSummary, "invoices").map((x) => [
              "B2C large",
              x.invoiceNo,
              x.date,
              x.customerName,
              "",
              x.taxableValue,
              0,
              0,
              x.igst,
              x.totalAmount,
            ]),
          ],
        },
      };
    }
    if (t === "gstr-2") {
      const g = d.summary || {},
        a = rowsOf(d, "inwardSupplies");
      return {
        wa: t,
        raw: d,
        notes: [],
        sum: [
          ["Purchase bills", g.totalPurchaseOrders, 1],
          ["Purchase amount", g.totalPurchaseAmount],
          ["Taxable purchase", g.totalTaxablePurchase],
          ["Eligible ITC", g.totalEligibleItc],
        ],
        cols: [
          "Bill",
          "Date",
          "Supplier",
          "GSTIN",
          ">Taxable",
          ">ITC CGST",
          ">ITC SGST",
          ">ITC IGST",
          ">Total",
        ],
        rows: a.map((x) => ({
          c: [
            esc(x.orderNo ?? "—"),
            fd(x.date),
            esc(x.supplierName || "—"),
            esc(x.supplierGstin || "—"),
            M(x.taxableValue),
            M(x.itcCgst),
            M(x.itcSgst),
            M(x.itcIgst),
            M(x.totalAmount),
          ],
        })),
        csv: {
          head: [
            "Bill",
            "Date",
            "Supplier",
            "GSTIN",
            "Taxable",
            "ITC CGST",
            "ITC SGST",
            "ITC IGST",
            "Total",
          ],
          rows: a.map((x) => [
            x.orderNo,
            day(x.date),
            x.supplierName,
            x.supplierGstin,
            x.taxableValue,
            x.itcCgst,
            x.itcSgst,
            x.itcIgst,
            x.totalAmount,
          ]),
        },
      };
    }
    const o = d.outwardSupplies || {},
      i = d.eligibleItc || {},
      n = d.netTaxLiability || {},
      L3 = [
        ["Taxable turnover", o.taxableTurnover, 0],
        ["Output CGST", o.cgst, 0],
        ["Output SGST", o.sgst, 0],
        ["Output IGST", o.igst, 0],
        ["Total output tax", o.totalTaxLiability, 1],
        ["Taxable purchases", i.taxablePurchases, 0],
        ["ITC CGST", i.itcCgst, 0],
        ["ITC SGST", i.itcSgst, 0],
        ["ITC IGST", i.itcIgst, 0],
        ["Total eligible ITC", i.totalEligibleItc, 1],
        ["CGST payable", n.cgstPayable, 0],
        ["SGST payable", n.sgstPayable, 0],
        ["IGST payable", n.igstPayable, 0],
        ["Net tax payable", n.totalNetPayable, 1],
        ["Excess ITC carried forward", n.excessItcCarriedForward, 1],
      ];
    return {
      wa: t,
      raw: d,
      notes: [
        n.status === "TAX_PAYABLE"
          ? "Status: tax payable."
          : "Status: ITC credit available.",
      ],
      sum: [
        ["Output tax", o.totalTaxLiability],
        ["Eligible ITC", i.totalEligibleItc],
        ["Net payable", n.totalNetPayable],
      ],
      cols: ["Line", ">Amount"],
      rows: L3.map((x) => ({
        c: [
          x[2] ? `<b>${x[0]}</b>` : x[0],
          x[2] ? `<b>${M(x[1])}</b>` : M(x[1]),
        ],
      })),
      csv: { head: ["Line", "Amount"], rows: L3.map((x) => [x[0], x[1]]) },
    };
  }

  const F_TYPE = {
    all: ["Sale", "Purchase", "Payment In", "Payment Out", "Expense"],
    ordtx: ["Sale", "Purchase"],
    orditem: ["Sale", "Purchase"],
  };
  /* ---------------- page ---------------- */
  const pendingBox = (p, title) =>
    `<div class="card rpend">${emptyS("clock", `${esc(title)}: Backend pending`, esc(p.why))}<div class="note"><b>Required endpoint</b><br><code>${esc(p.ep)}</code><br><b>Expected response</b><br><code>${esc(p.res)}</code><br>The screen is ready; it will show real data once this endpoint exists. No sample figures are shown.</div></div>`;
  const kpi = (a) =>
    `<div class="kpis">${a.map((x) => `<div class="kp"><small>${esc(x[0])}</small><b>${x[2] === 1 ? Number(x[1] || 0).toLocaleString() : x[2] === 2 || x[2] === 3 ? esc(String(x[1] ?? "—")) : M(x[1])}</b></div>`).join("")}</div>`;
  let LAST = null;
  const ACC = [
    "#c8202b",
    "#1d4ed8",
    "#15803d",
    "#c2570c",
    "#6d28d9",
    "#0e7490",
    "#b45309",
    "#be185d",
  ];
  function indexPage() {
    const q = (F.__q || "").toLowerCase(),
      n = ALL.length;
    const g = CAT.map((c, ci) => {
      const col = ACC[ci % ACC.length],
        r = c[3].filter(
          (x) => !q || (x[1] + x[2] + c[0]).toLowerCase().includes(q),
        );
      return r.length
        ? `<section class="rgrp rpx-grp" style="--c:${col}"><div class="rpx-gh"><span class="rpx-gi">${ic(c[1])}</span><div><h2>${esc(c[0])}</h2><small>${esc(c[2])}</small></div><span class="rpx-gn">${r.length} report${r.length === 1 ? "" : "s"}</span></div><div class="rpx-grid">${r.map((x) => `<button type="button" class="rpx-tile" data-go="/reports/${x[0]}"><span class="rpx-ti">${ic(x[3])}</span><span class="rpx-tt"><b>${esc(x[1])}</b><small>${esc(x[2])}</small>${PENDING[x[0]] ? `<em class="rpx-pend">Backend pending</em>` : ""}</span><span class="rpx-ta">${ic("arrow-right")}</span></button>`).join("")}</div></section>`
        : "";
    }).join("");
    return `<div class="rpx"><header class="rpx-head"><div class="rpx-hi"><span>${ic("bar-chart-3")}</span></div><div class="rpx-ht"><h1>Business Reports</h1><p>${n} reports across ${CAT.length} sections, built from your Joyn account for the selected business.</p></div></header><div class="rpx-search"><span>${ic("search")}</span><input type="search" data-rpq placeholder="Search reports, e.g. sale, stock, GST" aria-label="Search reports" value="${esc(F.__q || "")}"></div>${g || `<div class="rpx-none">${emptyS("search", "No reports found", "Try a different keyword.")}</div>`}</div>`;
  }
  /* ---------------- app-style screens (layout copied from the Android app screenshots) ---------------- */
  const TABS = {
    pstmt: ["party"],
    sale: ["txt", "party", "status"],
    purchase: ["txt", "party"],
    cashflow: ["zero", "oc"],
    all: ["type", "party"],
    ordtx: ["type", "status", "party"],
    orditem: ["type", "item", "party"],
    ibyparty: ["party"],
    spparty: ["party"],
    istock: ["cat", "item"],
    idet: ["item"],
    iwd: ["item"],
    disc: ["item"],
    expcat: ["catx"],
    expitem: ["catx"],
    exptx: ["catx"],
  };
  const CHIPS = { sale: ["txt", "party"], purchase: ["txt", "party"] };
  const DEF = { zero: "show", oc: "consider" };
  const TLAB = {
    txt: ["By Txns Type", "arrow-left-right"],
    zero: ["By Value", "copy"],
    oc: ["By Open / Close", "landmark"],
    status: ["By Status", "circle-check"],
    type: ["By Txns Type", "arrow-left-right"],
    party: ["By Party", "user"],
    item: ["By Item", "package"],
    cat: ["By Category", "layers"],
    catx: ["By Category", "layers"],
  };
  const DAYC = new Set(["daybook"]),
    SHORT = new Set([
      "profit-loss",
      "balance-sheet",
      "cashflow",
      "bill-wise-profit",
    ]);
  const sdm = (x) =>
    x
      ? new Date(x + "T00:00:00").toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
        })
      : "";
  const dmy = (s) =>
    s ? s.slice(8, 10) + "/" + s.slice(5, 7) + "/" + s.slice(0, 4) : "";
  const fdU = (s) => {
    const d = new Date(s);
    return isNaN(d)
      ? ""
      : d
          .toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "short",
            year: "2-digit",
          })
          .replace(/,/g, "")
          .toUpperCase();
  };
  const tabOpts = (k, s) => {
    if (k === "txt")
      return SH.id === "purchase"
        ? [
            ["", "Purchase & Dr. Note"],
            ["purchase", "Purchase"],
          ]
        : [
            ["", "Sale & Cr. Note"],
            ["sale", "Sale"],
          ];
    if (k === "zero")
      return [
        ["show", "Show 0 value transactions"],
        ["hide", "Hide 0 value transactions"],
      ];
    if (k === "oc")
      return [
        ["consider", "Consider opening / closing"],
        ["ignore", "Ignore opening / closing"],
      ];
    const pl = rowsOf(get("/parties").res, "parties"),
      il = rowsOf(get("/items").res, "items");
    if (k === "status")
      return [
        ["", "All Status"],
        ["Paid", "Paid"],
        ["Partial", "Partial"],
        ["Unpaid", "Unpaid"],
      ];
    if (k === "type")
      return [["", "All Types"], ...(F_TYPE[SH.id] || []).map((x) => [x, x])];
    if (k === "party")
      return [
        ...(SH.id === "pstmt" ? [] : [["", "All Party"]]),
        ...pl.map((p) => [p.id, p.name]),
      ];
    if (k === "item")
      return [["", "All Items"], ...il.map((i) => [i.id, i.name])];
    if (k === "cat")
      return [
        ["", "All Categories"],
        ...[...new Set(il.map((i) => i.category || "General"))]
          .sort()
          .map((c) => [c, c]),
      ];
    const ex = rowsOf(get("/expenses" + qs({ limit: 1000 })).res, "expenses");
    return [
      ["", "All Categories"],
      ...[...new Set(ex.map((e) => e.category).filter(Boolean))]
        .sort()
        .map((c) => [c, c]),
    ];
  };
  const FIELD = {
    txt: "txt",
    zero: "zero",
    oc: "oc",
    status: "status",
    type: "type",
    party: "party",
    item: "item",
    cat: "cat",
    catx: "cat",
  };
  const chipText = (k, s, id) => {
    if (k === "party" && id === "pstmt" && !s.party) return "Select Party";
    if (k === "txt")
      return s.txt
        ? id === "purchase"
          ? "Purchase"
          : "Sale"
        : id === "purchase"
          ? "Purchase & Dr. Note"
          : "Sale & Cr. Note";
    if (k === "zero")
      return "0 Value · " + (s.zero === "hide" ? "Hide" : "Show");
    if (k === "oc")
      return "Open/Close · " + (s.oc === "ignore" ? "Ignore" : "Consider");
    const v = s[FIELD[k]];
    if (!v)
      return {
        status: "All Status",
        type: "All Types",
        party: "All Party",
        item: "All Items",
        cat: "All Categories",
        catx: "All Categories",
      }[k];
    if (k === "party") {
      const p = rowsOf(get("/parties").res, "parties").find((x) => x.id === v);
      return p ? p.name : "Party";
    }
    if (k === "item") {
      const p = rowsOf(get("/items").res, "items").find((x) => x.id === v);
      return p ? p.name : "Item";
    }
    return v;
  };
  const TILE_IC = (l) => {
    l = l.toLowerCase();
    return /transaction|invoice|bills|entries|lines|orders|rows|groups|categories/.test(
      l,
    )
      ? "receipt-text"
      : /profit/.test(l)
        ? /net/.test(l)
          ? "piggy-bank"
          : "trending-up"
        : /due|outstanding|balance|payable|receivable/.test(l)
          ? "wallet"
          : /purchase/.test(l)
            ? "receipt-text"
            : /expense/.test(l)
              ? "banknote"
              : /sale|revenue/.test(l)
                ? "shopping-cart"
                : /tax|gst|itc|cgst|sgst|igst/.test(l)
                  ? "percent"
                  : /stock|qty|quantity|items/.test(l)
                    ? "package"
                    : /part(y|ies)|supplier|customer/.test(l)
                      ? "users"
                      : /cash/.test(l)
                        ? "wallet"
                        : "indian-rupee";
  };
  const TILE_TN = (l, v) => {
    l = l.toLowerCase();
    if (/net|profit|cash|equity|closing/.test(l) && typeof v === "number")
      return v < 0 ? "neg" : "pos";
    if (/due|outstanding|expense|payable|short|out$/.test(l)) return "amb";
    return "";
  };
  function darkCard(sum) {
    if (!sum || !sum.length) return "";
    const n = sum.length,
      per = n <= 4 ? n : Math.ceil(n / Math.ceil(n / 4)),
      rows = [];
    for (let i = 0; i < n; i += per) rows.push(sum.slice(i, i + per));
    const val = (x) =>
      x[2] === 1
        ? Number(x[1] || 0).toLocaleString()
        : x[2] === 2 || x[2] === 3
          ? esc(String(x[1] ?? "—"))
          : M(x[1]);
    return `<div class="rp-dark">${rows.map((r) => `<div class="rp-dr">${r.map((x) => `<div class="rp-t"><span class="rp-ti">${ic(x[4] || TILE_IC(x[0]))}</span><small>${esc(x[0])}</small><b class="${x[3] || TILE_TN(x[0], x[1])}">${val(x)}</b></div>`).join("")}</div>`).join("")}</div>`;
  }
  function dateCard(id, s) {
    if (id === "pstmt" && !s.party) return "";
    if (DAYC.has(id)) {
      const d = s.day,
        t = iso(new Date()),
        dd = new Date(d + "T00:00:00");
      return `<label class="rp-day noprint"><span class="rp-dic">${ic("calendar")}</span><span class="rp-dtx"><small>${id === "balance-sheet" ? "As on date" : "Selected Date"}${d === t ? " <em>Today</em>" : ""}</small><b>${dd.getDate()} ${dd.toLocaleDateString("en-GB", { month: "short" })}, ${dd.getFullYear()}</b><small>${dd.toLocaleDateString("en-GB", { weekday: "long" })}</small></span><span class="rp-chev">${ic("chevron-down")}</span><input type="date" data-rpf="day" value="${esc(d)}" aria-label="Select date"></label>`;
    }
    if (NO_DATE.has(id)) return "";
    const P = presets();
    return (
      `<div class="rp-dc noprint"><label class="rp-pre">${ic("calendar")}<select data-rpf="pre" aria-label="Period">${Object.entries(
        P,
      )
        .map(
          ([k, v]) =>
            `<option value="${k}" ${s.pre === k ? "selected" : ""}>${v[0]}</option>`,
        )
        .join(
          "",
        )}<option value="custom" ${s.pre === "custom" ? "selected" : ""}>Custom Range</option></select>${ic("chevron-down")}</label>` +
      (s.pre === "custom"
        ? `<div class="rp-range">${ic("calendar")}<input type="date" data-rpf="f" value="${esc(s.f)}" aria-label="From"><i>–</i><input type="date" data-rpf="t" value="${esc(s.t)}" aria-label="To"></div>`
        : `<div class="rp-range">${ic("calendar")}<span>${s.f || s.t ? (SHORT.has(id) ? `${sdm(s.f)} - ${sdm(s.t)}` : `${dmy(s.f)} - ${dmy(s.t)}`) : "All dates"}</span></div>`) +
      `</div>`
    );
  }
  function chipRow(id, s) {
    const t = TABS[id];
    if (!t || id === "all" || (id === "pstmt" && !s.party)) return "";
    const c = CHIPS[id] || t;
    return `<div class="rp-chips noprint">${c.map((k) => `<button class="rp-chip ${s[FIELD[k]] && s[FIELD[k]] !== DEF[k] ? "on" : ""}" data-lm="rep-sx:${k}">${ic(TLAB[k][1])}<span>${esc(chipText(k, s, id))}</span></button>`).join("")}<button class="rp-chip dk" data-lm="rep-sx:${t[0]}">${ic("sliders-horizontal")}<span>Filters</span></button></div>`;
  }
  const pendingBox2 = (p, title) =>
    `<div class="rp-card rp-empty">${emptyS("clock", `${esc(title)}: Backend pending`, esc(p.why))}<div class="rp-code"><b>Required endpoint</b><code>${esc(p.ep)}</code><b>Expected response</b><code>${esc(p.res)}</code><small>The screen is ready; it shows real data once this endpoint exists. No sample figures are shown.</small></div></div>`;
  const emptyCard = (i, t, d) =>
    `<div class="rp-empty"><span class="rp-eic">${ic(i)}</span><h3>${esc(t)}</h3><p>${esc(d || "")}</p></div>`;
  const BADGE = { Paid: "rp-g", Partial: "rp-o", Unpaid: "rp-r" };
  function reportAvatar(name, id) {
    if (!name || name === "—" || name === "Cash Sale") return ic("user");
    const cached = CACHE.get(Api.businessId() + "|/parties");
    const matches = p => String(p.id) === String(id);
    const party = id && (LM.core.rows("parties").find(matches) ||
      rowsOf(cached?.res, "parties").find(matches));
    return JoynAvatars.person(party || { name });
  }
  const cardsHtml = (a) =>
    `<div class="rp-cards">${a
      .map((c) => {
        const inner = `<div class="rp-ch"><span class="rp-av">${reportAvatar(c.n, c.partyId)}</span><span class="rp-cm"><b>${esc(c.n || "—")}</b><small>${c.d ? esc(fdU(c.d)) : ""}${c.tag ? ` <i>•</i> <u>${esc(c.tag)}</u>` : ""}</small></span><span class="rp-cr"><b>${M(c.amt)}</b>${c.badge ? `<em class="rp-bd ${BADGE[c.badge] || "rp-n"}">${esc(c.badge)}</em>` : ""}</span></div>${c.foot ? `<div class="rp-cf">${c.foot.map((f) => `<span>${ic(f[0])}${esc(f[1])}: <b>${esc(String(f[2]))}</b></span>`).join("")}${c.act ? `<span class="rp-go">${ic("arrow-right")}</span>` : ""}</div>` : ""}`;
        return c.act
          ? `<button class="rp-card rp-cd" data-lm="${esc(c.act)}">${inner}</button>`
          : `<div class="rp-card rp-cd">${inner}</div>`;
      })
      .join("")}</div>`;
  const sectionsHtml = (a) =>
    `<div class="rp-colhd"><span>Particulars</span><span>Amount</span></div><div class="rp-card rp-list">${a.map((sec) => `${sec.title ? `<div class="rp-sec"><i></i>${esc(sec.title)}</div>` : ""}${sec.rows.map((r) => `<div class="rp-row ${r.cls || ""}"><span>${esc(r.l)}</span><b>${M(r.a)}</b></div>`).join("")}`).join("")}</div>`;
  const plHtml = (rows) =>
    `<div class="rp-colhd"><span>Particulars</span><span>Amount</span></div><div class="rp-card rp-list">${rows.map((r) => (r.type === "sectionHeader" ? `<div class="rp-sec"><i></i>${esc(r.label)}</div>` : r.type === "highlight" ? `<div class="rp-row rp-hl ${r.isPositive ? "rp-up" : "rp-dn"}"><span>${ic("star")}${esc(r.label)}</span><b>${M(r.amount)}</b></div>` : `<div class="rp-row rp-dot ${r.isPositive ? "rp-up" : "rp-dn"}"><span>${esc(r.label)}</span><b>${M(r.amount)}</b></div>`)).join("")}</div>`;
  const TLI = {
    Sale: "shopping-cart",
    Purchase: "receipt-text",
    PaymentIn: "arrow-down-left",
    PaymentOut: "arrow-up-right",
    Expense: "banknote",
  };
  const dayHtml = (t) =>
    t.length
      ? `<div class="rp-cards">${t.map((x) => `<div class="rp-card rp-cd"><div class="rp-ch"><span class="rp-av">${ic(TLI[x.type] || "circle")}</span><span class="rp-cm"><b>${esc(x.title || x.type)}</b><small>${esc(x.subtitle || "")}</small></span><span class="rp-cr"><b>${M(x.amount)}</b><small>${x.timestamp ? esc(new Date(x.timestamp).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })) : ""}</small></span></div></div>`).join("")}</div>`
      : `<div class="rp-empty big"><span class="rp-eic">${ic("receipt-text")}</span><h3>No entries yet</h3><p>There’s no data available for this day. Sales, purchases and expenses recorded on this date will show up here.</p><button class="rp-dk" data-go="/sales/new">${ic("plus")}Add Record</button></div>`;
  const errMsg = (e) =>
    e.kind === "forbidden"
      ? "You do not have permission to open reports."
      : e.kind === "network"
        ? "Could not reach the server. Check your connection."
        : e.kind === "timeout"
          ? "The server took too long to respond."
          : e.message && e.message.length < 140
            ? e.message
            : "Could not load this report. Please try again.";

  const EXP = new Set();
  const pickerHtml = (a, total, s) =>
    `<div class="rp-sq">${ic("search")}<input type="search" data-rpf="q" value="${esc(s.q)}" placeholder="Search party by name or phone" aria-label="Search party"></div><p class="rp-hint">Select a party to view the statement (${total} part${total === 1 ? "y" : "ies"})</p>` +
    (a.length
      ? `<div class="rp-cards">${a.map((p) => `<button class="rp-card rp-cd" data-lm="rep-party:${esc(p.id)}"><div class="rp-ch"><span class="rp-av ${String(p.partyType || "").toLowerCase() === "supplier" ? "rp-k-r" : "rp-k-g"}">${JoynAvatars.person(p)}</span><span class="rp-cm"><b>${esc(p.name)}</b><small>${esc(p.partyType || "")}${p.contactNumber ? " <i>•</i> " + esc(p.contactNumber) : ""}</small></span><span class="rp-go">${ic("chevron-right")}</span></div></button>`).join("")}</div>`
      : `<div class="rp-card rp-empty">${emptyS("search", "No party found", "Try another name or number.")}</div>`);
  const stmtHtml = (t) =>
    `<div class="rp-card rp-pcard"><span class="rp-av ${String(t.type).toLowerCase() === "supplier" ? "rp-k-r" : "rp-k-g"}">${JoynAvatars.person(t.party)}</span><span class="rp-cm"><b>${esc(t.name)}</b><small>${esc(t.type)}${t.phone ? " <i>•</i> " + esc(t.phone) : ""}</small></span></div><div class="rp-colhd rp-shd"><span>Entry</span><span>Debit / Credit</span><span>Balance</span></div>` +
    (t.led.length
      ? `<div class="rp-card rp-cflist">${t.led.map((x) => `<div class="rp-cfrow rp-sr"><span><b>${esc(x.type || "—")}${x.voucherNo != null && x.voucherNo !== "" ? " #" + esc(x.voucherNo) : ""}</b><small>${esc(fdl(x.date))}</small></span><b class="${num(x.credit) > 0 ? "pos" : ""}">${num(x.credit) > 0 ? "−" + M(num(x.credit)) : num(x.debit) > 0 ? M(num(x.debit)) : "—"}</b><b class="bal">${M(num(x.balance))}</b></div>`).join("")}</div>`
      : emptyCard(
          "file-text",
          "No entries",
          "This party has no transactions in the selected period.",
        ));
  const fdm = (s) => {
    const d = new Date(s);
    return isNaN(d)
      ? ""
      : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) +
          ", " +
          String(d.getFullYear()).slice(2);
  };
  const fdl = (s) => {
    const d = new Date(s);
    return isNaN(d)
      ? ""
      : d
          .toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })
          .replace(/(\w{3}) (\d{4})/, "$1, $2");
  };
  const KIND = {
    Sale: "g",
    "Payment In": "b",
    "Payment Out": "o",
    Purchase: "r",
    Expense: "a",
  };
  function v2Bar(id, s) {
    const P = presets(),
      pl = rowsOf(get("/parties").res, "parties");
    return (
      `<div class="rp-fb noprint"><label class="rp-fbox"><select data-rpf="pre" aria-label="Period">${Object.entries(
        P,
      )
        .map(
          ([k, v]) =>
            `<option value="${k}" ${s.pre === k ? "selected" : ""}>${k === "month" ? "This month" : v[0]}</option>`,
        )
        .join(
          "",
        )}<option value="custom" ${s.pre === "custom" ? "selected" : ""}>Custom Range</option></select>${ic("chevron-down")}</label>` +
      (s.pre === "custom"
        ? `<div class="rp-fbox rp-fr">${ic("calendar")}<input type="date" data-rpf="f" value="${esc(s.f)}" aria-label="From"><i>→</i><input type="date" data-rpf="t" value="${esc(s.t)}" aria-label="To"></div>`
        : `<div class="rp-fbox rp-fr">${ic("calendar")}<span>${s.f || s.t ? `${dmy(s.f)} <i>→</i> ${dmy(s.t)}` : "All dates"}</span></div>`) +
      `<label class="rp-fbox"><select data-rpf="type" aria-label="Transaction type"><option value="">All Transactions</option>${F_TYPE.all.map((x) => `<option value="${x}" ${s.type === x ? "selected" : ""}>${x}</option>`).join("")}</select>${ic("chevron-down")}</label>` +
      `<label class="rp-fbox"><em>Party</em><select data-rpf="party" aria-label="Party"><option value="">All parties</option>${pl.map((p) => `<option value="${esc(p.id)}" ${s.party === p.id ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select>${ic("chevron-down")}</label></div>`
    );
  }
  const v2Sum = (v) =>
    `<div class="rp-navy"><div><small>${v.n} transaction${v.n === 1 ? "" : "s"}</small><b>${M(v.total).replace(/\.00$/, "")}</b></div><div class="r"><small>Balance due</small><b>${M(v.due).replace(/\.00$/, "")}</b></div></div>`;
  const v2Cards = (a) =>
    `<div class="rp-cards">${a
      .map((c) => {
        const k = KIND[c.k] || "g",
          inner = `<div class="rp-ch"><span class="rp-av rp-k-${k}">${reportAvatar(c.n, c.partyId)}</span><span class="rp-cm"><b>${esc(c.n || "—")}</b><small>${c.d ? esc(fdl(c.d).replace(", ", " ")) : ""} <em class="rp-tg rp-k-${k}">${esc(c.tagv2 || c.k)}</em></small></span><span class="rp-cr"><b>${M(c.amt)}</b>${c.badge ? `<em class="rp-bd ${BADGE[c.badge] || "rp-n"}">${esc(c.badge)}</em>` : ""}</span></div>`;
        return c.act
          ? `<button class="rp-card rp-cd rp-v2c" data-lm="${esc(c.act)}">${inner}</button>`
          : `<div class="rp-card rp-cd rp-v2c">${inner}</div>`;
      })
      .join("")}</div>`;
  const billsHtml = (a, sg) =>
    a.length
      ? `<div class="rp-colhd rp-bhd"><span>Party Name</span><span>Sale Amount</span><span>Profit/Loss</span></div><div class="rp-cards">${a.map((b, i) => `<button class="rp-card rp-cd rp-bill" data-lm="rep-bill:${i}"><span class="rp-av rp-k-g">${reportAvatar(b.p, b.partyId)}</span><span class="rp-cm"><b>${esc(b.p)}</b><small>${esc(fdm(b.d))} <i>•</i> #${esc(b.inv ?? "—")}</small></span><span class="rp-bamt">${M(b.sale)}</span><em class="rp-pp ${b.pr < 0 ? "rp-dn" : "rp-up"}">${sg(b.pr)}</em><span class="rp-go">${ic("chevron-right")}</span></button>`).join("")}</div>`
      : emptyCard(
          "file-text",
          "No data for this report",
          "Nothing matches the selected period. Try another period.",
        );
  function bsParts(bs, s) {
    const key = s.bs === "assets" ? "assets" : "liab",
      side = bs[key];
    const pre = `<div class="rp-seg noprint"><button class="${key === "liab" ? "on" : ""}" data-lm="rep-seg:liab">Liabilities</button><button class="${key === "assets" ? "on" : ""}" data-lm="rep-seg:assets">Assets</button></div>`;
    const dark = `<div class="rp-darkw"><div class="rp-dwt"><span class="rp-ti">${ic(side.icon)}</span><span>${esc(side.title)}</span><b>${M(side.total)}</b></div><p>${esc(side.caption)}</p></div>`;
    const cards = side.cards
      .map((c, ci) => {
        const rows = c.rows || [];
        if (rows.length === 1)
          return `<div class="rp-card rp-bandcard"><span>${esc(rows[0].label)}</span><b>${M(num(rows[0].amount))}</b></div>`;
        return `<div class="rp-card rp-bcard">${rows
          .map((r, ri) => {
            if (r.style === "subtotal")
              return `<div class="rp-band"><span>${esc(r.label)}</span><b>${M(num(r.amount))}</b></div>`;
            const kids = r.children || [],
              k = `${key}:${ci}:${ri}`,
              open = EXP.has(k);
            return `<div class="rp-brow"><span>${kids.length ? `<button class="rp-bx" data-lm="rep-exp:${k}" aria-expanded="${open}" aria-label="${open ? "Collapse" : "Expand"} ${esc(r.label)}">${ic(open ? "chevron-up" : "chevron-down")}</button>` : ""}${esc(r.label)}</span><b>${M(num(r.amount))}</b></div>${open ? kids.map((ch) => `<div class="rp-brow rp-kid2"><span>${esc(ch.label)}</span><b>${M(num(ch.amount))}</b></div>`).join("") : ""}`;
          })
          .join("")}</div>`;
      })
      .join("");
    return {
      pre,
      dark,
      body: `<div class="rp-colhd"><span>Particulars</span><span>Amount</span></div>${cards}`,
    };
  }
  function cfParts(c, s) {
    const sg = (v) => (v < 0 ? "−" : "") + M(Math.abs(v));
    const dark = `<div class="rp-darkw cf"><div class="rp-dwt"><span class="rp-ti">${ic("wallet")}</span><span><small>Closing Cash</small><b class="${c.close < 0 ? "neg" : "pos"}">${sg(c.close)}</b></span></div><div class="rp-cfr"><div><small>Opening</small><b>${M(c.open)}</b></div><i>+</i><div><small>Money In</small><b class="pos">${M(c.mi)}</b></div><i>−</i><div><small>Money Out</small><b class="neg">${M(c.mo)}</b></div></div></div>`;
    const mid = `<div class="rp-seg noprint"><button class="${c.out ? "" : "on"}" data-lm="rep-seg:in">Money In</button><button class="${c.out ? "on" : ""}" data-lm="rep-seg:out">Money Out</button></div>`;
    const q = s.sq
      ? `<div class="rp-sq noprint">${ic("search")}<input type="search" data-rpf="q" value="${esc(s.q)}" placeholder="Search name or type" aria-label="Search transactions"></div>`
      : "";
    const L2 = c.list,
      body =
        q +
        `<div class="rp-colhd rp-chd"><span>Name &amp; Date</span><span>Type</span><span>${c.out ? "Money Out" : "Money In"}</span></div>` +
        (L2.length
          ? `<div class="rp-card rp-cflist">${L2.map((x) => `<div class="rp-cfrow"><span><b>${esc(x.n)}</b><small>${esc(fdl(x.d))}</small></span><span class="t">${esc(x.t)}</span><b class="${c.out ? "neg" : "pos"}">${M(x.a)}</b></div>`).join("")}</div>`
          : `<div class="rp-empty big"><span class="rp-eic">${ic(c.out ? "arrow-up-right" : "arrow-down-left")}</span><h3>Nothing here</h3><p>Transactions in this category will show up here.</p></div>`) +
        `<div class="rp-cfbar"><span>Total ${c.out ? "Money Out" : "Money In"}</span><b class="${c.out ? "neg" : "pos"}">${c.out ? "−" : "+"}${M(c.out ? c.mo : c.mi)}</b></div>`;
    return { dark, pre: "", mid, body };
  }
  function reportPage(id) {
    const def = BY[id];
    if (!def)
      return `<div class="rp"><div class="rp-card rp-empty">${emptyS("search", "Unknown report", "This report does not exist.")}<p style="text-align:center"><button class="rp-dk" data-go="/reports">All reports</button></p></div></div>`;
    const s = st(id);
    let res = null,
      body = "",
      sum = "";
    if (PENDING[id]) body = pendingBox2(PENDING[id], def.title);
    else {
      res = BUILD[id](s);
      LAST = { id, res };
      if (res.err)
        body = `<div class="rp-card rp-empty">${emptyS("triangle-alert", "Report failed", esc(errMsg(res.err)))}<p style="text-align:center"><button class="rp-dk" data-lm="rep-retry">${ic("refresh-cw")}Try again</button></p></div>`;
      else if (res.loading)
        body =
          '<div class="rp-card sk" role="status" aria-busy="true"><span class="sr">Loading…</span><i></i><i></i><i></i><i></i></div>';
      else {
        let extra = null;
        if (res.bs) extra = bsParts(res.bs, s);
        else if (res.cf) extra = cfParts(res.cf, s);
        if (extra) {
          sum = (extra.pre || "") + extra.dark + (extra.mid || "");
        } else sum = res.v2 ? v2Sum(res.v2) : darkCard(res.sum);
        const nt = (res.notes || [])
          .filter(Boolean)
          .map((n) => `<div class="rp-note">${esc(n)}</div>`)
          .join("");
        body =
          (extra || res.bills || res.stmt ? "" : nt) +
          (extra
            ? extra.body + nt
            : res.picker
              ? pickerHtml(res.picker, res.total, s)
              : res.stmt
                ? stmtHtml(res.stmt) + nt
                : res.bills
                  ? billsHtml(res.bills, res.sg) + nt
                  : res.empty
                    ? emptyCard(...res.empty)
                    : res.pl
                      ? plHtml(res.pl)
                      : res.day
                        ? dayHtml(res.day)
                        : res.sections
                          ? sectionsHtml(res.sections)
                          : res.cards
                            ? res.cards.length
                              ? id === "all"
                                ? v2Cards(res.cards)
                                : cardsHtml(res.cards)
                              : emptyCard(
                                  "file-text",
                                  "No data for this report",
                                  "Nothing matches the selected filters. Try another period or reset the filters.",
                                )
                            : res.rows && res.rows.length
                              ? `<div class="rp-card rp-tbl">${A.table(res.cols, res.rows, "")}</div>`
                              : emptyCard(
                                  "file-text",
                                  "No data for this report",
                                  "Nothing matches the selected filters. Try another period or reset the filters.",
                                ));
      }
    }
    const ready = !!res && !res.loading && !res.err && !res.empty,
      dis = ready ? "" : " disabled";
    const per =
      PENDING[id] || NO_DATE.has(id) || (id === "pstmt" && !s.party)
        ? ""
        : DAYC.has(id)
          ? dmy(s.day)
          : s.f || s.t
            ? `${dmy(s.f)} – ${dmy(s.t)}`
            : "All dates";
    return `<div class="rp rpx-page${id === "all" ? " rp-v2" : ""}"><div class="rp-top"><button class="rp-back noprint" data-go="/reports" aria-label="Back to reports">${ic("arrow-left")}</button><div class="rp-tt"><h1>${esc(def.title)}</h1>${per ? `<p>${ic("calendar")}${esc(per)}</p>` : `<p>${esc(def.desc || "Business report")}</p>`}</div><div class="rp-acts noprint">${ready && res.cf ? `<button class="rp-sbtn" data-lm="rep-sq" aria-label="Search">${ic("search")}</button>` : ""}${ready && res.wa ? `<button class="rp-ab sh" data-lm="rep-wa" aria-label="Share on WhatsApp">${ic("share-2")}<span>Share</span></button>` : ""}<button class="rp-ab pdf" data-act="print"${dis} aria-label="Print or save as PDF">${ic("file-text")}<span>Pdf</span></button><button class="rp-ab xls" data-lm="rep-csv"${dis} aria-label="Download for Excel">${ic("table-2")}<span>xls</span></button></div></div>${PENDING[id] ? "" : id === "all" ? v2Bar(id, s) : dateCard(id, s) + chipRow(id, s)}${sum}<div aria-live="polite">${body}</div></div>`;
  }
  const IDX = {
    render: (p) => {
      const id = p.split("/")[2];
      return id ? reportPage(id) : indexPage();
    },
  };

  /* ---------------- Filters sheet (By Txns Type / By Party ...) ---------------- */
  let SH = null;
  const $b = () => document.getElementById("rp-sheet");
  function closeSheet() {
    const e = $b();
    if (e) e.remove();
    document.body.classList.remove("rp-lock");
    SH = null;
  }
  function sheetEl(html) {
    let e = $b();
    if (!e) {
      e = document.createElement("div");
      e.id = "rp-sheet";
      document.body.appendChild(e);
      document.body.classList.add("rp-lock");
    }
    e.innerHTML = html;
    return e;
  }
  function drawFilters() {
    if (!SH) return;
    const s = st(SH.id),
      tabs = TABS[SH.id] || [];
    const op = tabOpts(SH.tab, s),
      f = FIELD[SH.tab],
      cur = SH.draft[f] != null ? SH.draft[f] : s[f] || DEF[f] || "";
    const setOn = (k) => {
      const ff = FIELD[k],
        v = SH.draft[ff] != null ? SH.draft[ff] : s[ff];
      return v && v !== DEF[k];
    };
    sheetEl(
      `<div class="rp-ov" data-lm="rep-sclose"></div><div class="rp-sh rpx-fs" role="dialog" aria-modal="true" aria-label="Filters"><i class="rp-grab"></i><header><span class="rpx-hic">${ic("sliders-horizontal")}</span><div class="rpx-hti"><h3>Filters</h3><small>Refine this report</small></div><button class="rp-x" data-lm="rep-sclose" aria-label="Close">${ic("x")}</button></header><div class="rp-shb"><nav>${tabs.map((k) => `<button class="${k === SH.tab ? "on" : ""}" data-lm="rep-stab:${k}">${ic(TLAB[k][1])}<span>${TLAB[k][0]}</span>${setOn(k) ? '<i class="rpx-dot" aria-label="Filter applied"></i>' : ""}</button>`).join("")}</nav><div class="rp-opts" role="radiogroup" aria-label="${esc(TLAB[SH.tab][0])}">${op.map((o) => `<button role="radio" aria-checked="${String(o[0]) === String(cur || "")}" class="${String(o[0]) === String(cur || "") ? "on" : ""}" data-lm="rep-sopt:${esc(o[0])}"><span>${esc(o[1])}</span><i></i></button>`).join("")}</div></div><footer><button class="rp-gh" data-lm="rep-sreset">${ic("rotate-ccw")}Reset</button><button class="rp-dk" data-lm="rep-sapply">${ic("check")}Apply filters</button></footer></div>`,
    );
    if (window.lucide)
      try {
        lucide.createIcons();
      } catch (e) {}
  }
  function billSheet(i) {
    const b = LAST && LAST.res && LAST.res.bills && LAST.res.bills[i];
    if (!b) return;
    const sg = LAST.res.sg,
      loss = b.pr < 0;
    sheetEl(`<div class="rp-ov" data-lm="rep-sclose"></div><div class="rp-sh sm rpx-bs" role="dialog" aria-modal="true" aria-label="Bill details"><i class="rp-grab"></i><header class="rpx-sh"><span class="rpx-hic">${ic("receipt-text")}</span><div class="rpx-hti"><h3>Bill Details</h3><small>#${esc(b.inv ?? "—")} • ${esc(fdl(b.d))}</small></div><button class="rp-x" data-lm="rep-sclose" aria-label="Close">${ic("x")}</button></header>
 <div class="sdx-hero ${loss ? "loss" : "gain"}"><div class="sdx-amt"><small>Profit / Loss on this bill</small><b>${sg(b.pr)}</b></div><div class="sdx-hm"><div><small>Sale amount</small><b>${M(b.sale)}</b></div><div><small>Bill number</small><b>#${esc(b.inv ?? "—")}</b></div></div></div>
 <div class="sdx-card sdx-cust"><span class="sdx-av">${reportAvatar(b.p, b.partyId)}</span><div class="sdx-cm"><small>Party</small><b>${esc(b.p)}</b><span class="sdx-ph">${ic("calendar")}${esc(fdl(b.d))}</span></div></div>
 <footer><button class="rp-dk" data-lm="rep-sclose">Close</button></footer></div>`);
    if (window.lucide)
      try {
        lucide.createIcons();
      } catch (e) {}
  }
  const partyList = async () => {
    try {
      return rowsOf(await Api.request("/parties"), "parties");
    } catch (e) {
      return [];
    }
  };
  const sdHead = (title, sub, share) =>
    `<div class="rp-ov" data-lm="rep-sclose"></div><div class="rp-sh sd rpx-sd" role="dialog" aria-modal="true" aria-label="${esc(title)}"><i class="rp-grab"></i><header class="rpx-sh"><button class="rp-x" data-lm="rep-sclose" aria-label="Back">${ic("arrow-left")}</button><div class="rpx-hti"><h3>${esc(title)}</h3><small>${esc(sub)}</small></div>${share || '<span class="rpx-sp"></span>'}</header><div class="rp-sdb"><div class="sdx-sk" role="status" aria-busy="true"><i></i><i></i><i></i></div></div></div>`;
  const sdItems = (x, sale) =>
    x.lines.length
      ? x.lines
          .map((l, i) => {
            const gs = L.gst(l),
              ta = pick(l, ["taxAmount", "gstAmount"]);
            return `<div class="sdx-it"><div class="sdx-i1"><i>${i + 1}</i><b>${esc(L.name(l))}</b><strong>${M(L.amt(l))}</strong></div><div class="sdx-i2"><span>${Q(L.qty(l))} ${esc(L.unit(l) || "")} × ${L.rate(l)}</span><span>${M(L.qty(l) * L.rate(l) - L.disc(l))}</span></div>${gs || ta != null ? `<div class="sdx-i3"><span>Tax ${gs}%</span>${ta != null ? `<span>${M(num(ta))}</span>` : ""}</div>` : ""}</div>`;
          })
          .join("")
      : '<p class="mut sdx-none">No line items.</p>';
  const sdSum = (x) => {
    let sb = 0,
      ds = 0,
      tx = 0;
    x.lines.forEach((l) => {
      sb += L.qty(l) * L.rate(l);
      ds += L.disc(l);
      tx += num(pick(l, ["taxAmount", "gstAmount"]) || 0);
    });
    return { sb, ds, tx };
  };
  async function purchaseSheet(id) {
    sheetEl(sdHead("Purchase Details", "Loading…"));
    const box = () => document.querySelector("#rp-sheet .rp-sdb");
    if (window.lucide)
      try {
        lucide.createIcons();
      } catch (e) {}
    try {
      const r = await Api.request(
          "/purchases/orders/" + encodeURIComponent(id),
        ),
        o0 = r.order || r.purchase || r.data || r;
      let li = o0.items;
      if (typeof li === "string") {
        try {
          li = JSON.parse(li);
        } catch (e) {
          li = [];
        }
      }
      const x = nPur(Object.assign({}, o0, { items: li })),
        due_ = day(o0.dueDate),
        pl = (await partyList()).find((p) => p.id === x.partyId),
        ph = pick(pl, ["contactNumber", "phone", "phoneNumber"]) || "",
        b = box();
      if (!b) return;
      const sm = sdSum(x),
        sub = document.querySelector("#rp-sheet .rpx-hti small");
      if (sub) sub.textContent = `Bill #${x.no ?? "—"} • ${dmy(x.date)}`;
      b.innerHTML = `<div class="sdx-hero"><div class="sdx-h1"><div><small>BILL NO.</small><b>${esc(x.no ?? "—")}</b></div><div class="r"><small>DATE</small><b>${esc(dmy(x.date))}</b></div></div><div class="sdx-amt"><small>Total Amount</small><b>${M(x.total)}</b></div>${due_ && due_ !== x.date ? `<div class="sdx-hm one"><div><small>Due date</small><b>${esc(dmy(due_))}</b></div></div>` : ""}</div>
  <div class="sdx-card sdx-cust"><span class="sdx-av k">${JoynAvatars.person(pl || {name:x.party})}</span><div class="sdx-cm"><small>Supplier</small><b>${esc(x.party || "—")}</b>${ph ? `<a class="sdx-ph" href="tel:${esc(ph)}">${ic("phone")}${esc(ph)}</a>` : ""}</div></div>
  <div class="sdx-sh"><span>${ic("circle-check")}Billed Items</span><small>${x.lines.length} item${x.lines.length === 1 ? "" : "s"}</small></div>${sdItems(x)}
  <div class="sdx-sum">${sm.sb ? `<div><span>Subtotal</span><b>${M(sm.sb)}</b></div>` : ""}${sm.ds ? `<div><span>Discount</span><b>− ${M(sm.ds)}</b></div>` : ""}${sm.tx ? `<div><span>Tax</span><b>${M(sm.tx)}</b></div>` : ""}<div class="t"><span>Total Amount</span><b>${M(x.total)}</b></div></div>
  <footer class="sd-ft"><button class="rp-gh" data-lm="rep-sclose">Close</button><button class="rp-dk" data-lm="rep-pfull:${esc(id)}">${ic("external-link")}View Bill</button></footer>`;
      if (window.lucide)
        try {
          lucide.createIcons();
        } catch (e) {}
    } catch (e) {
      const b = box();
      if (b)
        b.innerHTML = `<div class="er sdx-er">${esc(e && e.kind === "forbidden" ? "You do not have permission to view this." : "Could not load this purchase. Please try again.")}</div>`;
    }
  }
  async function saleSheet(id) {
    sheetEl(
      sdHead(
        "Sale Details",
        "Loading…",
        `<button class="rp-x" data-lm="rep-sshare:${esc(id)}" aria-label="Share">${ic("share-2")}</button>`,
      ),
    );
    const box = () => document.querySelector("#rp-sheet .rp-sdb");
    if (window.lucide)
      try {
        lucide.createIcons();
      } catch (e) {}
    try {
      const r = await Api.request("/sales/orders/" + encodeURIComponent(id)),
        o0 = r.order || r.sale || r.data || r;
      let li = o0.items;
      if (typeof li === "string") {
        try {
          li = JSON.parse(li);
        } catch (e) {
          li = [];
        }
      }
      const x = nSale(Object.assign({}, o0, { items: li })),
        pl = (await partyList()).find((p) => p.id === x.partyId),
        ph =
          pick(pl, ["phone", "contactNumber", "phoneNumber"]) ||
          pick(o0, ["customerPhone", "phone"]) ||
          "",
        bal = pick(pl, ["currentBalance", "balance"]),
        note = pick(o0, ["notes", "description", "note"]) || "",
        b = box();
      if (!b) return;
      const dv = due(x),
        stt = dv <= 0.005 ? "Paid" : num(x.paid) > 0 ? "Partial" : "Unpaid",
        sc = { Paid: "g", Partial: "o", Unpaid: "r" }[stt],
        sm = sdSum(x),
        sub = document.querySelector("#rp-sheet .rpx-hti small");
      if (sub) sub.textContent = `Invoice #${x.no ?? "—"} • ${dmy(x.date)}`;
      b.innerHTML = `<div class="sdx-hero"><div class="sdx-h1"><div><small>INVOICE NO.</small><b>${esc(x.no ?? "—")}</b></div><div class="r"><small>DATE</small><b>${esc(dmy(x.date))}</b></div><span class="sdx-st ${sc}">${stt}</span></div><div class="sdx-amt"><small>Total Amount</small><b>${M(x.total)}</b></div><div class="sdx-hm"><div><small>Received</small><b>${M(x.paid)}</b></div><div><small>Balance Due</small><b class="${dv > 0.005 ? "due" : ""}">${M(dv)}</b></div></div></div>
  <div class="sdx-card sdx-cust"><span class="sdx-av">${JoynAvatars.person(pl || {name:x.party})}</span><div class="sdx-cm"><small>Customer</small><b>${esc(x.party || "—")}</b>${ph ? `<a class="sdx-ph" href="tel:${esc(ph)}">${ic("phone")}${esc(ph)}</a>` : ""}</div>${bal != null ? `<span class="sdx-bal ${num(bal) >= 0 ? "g" : "r"}"><small>Party balance</small><b>${M(num(bal))}</b></span>` : ""}</div>
  <div class="sdx-sh"><span>${ic("circle-check")}Billed Items</span><small>Rate excl. tax</small></div>${sdItems(x, 1)}
  <div class="sdx-sum">${sm.sb ? `<div><span>Subtotal</span><b>${M(sm.sb)}</b></div>` : ""}${sm.ds ? `<div><span>Discount</span><b>− ${M(sm.ds)}</b></div>` : ""}${sm.tx ? `<div><span>Tax</span><b>${M(sm.tx)}</b></div>` : ""}<div class="t"><span>Total Amount</span><b>${M(x.total)}</b></div><div><span>Received</span><b class="g">${M(x.paid)}</b></div><div class="d ${dv > 0.005 ? "on" : ""}"><span>Balance Due</span><b>${M(dv)}</b></div></div>
  <div class="sdx-pt"><span>Payment type</span><b>${ic("indian-rupee")}${esc(x.mode || "Cash")}</b></div>
  <div class="sdx-note ${note ? "" : "mut"}"><small>Description</small><p>${esc(note || "No description added")}</p></div>
  <footer class="sd-ft"><button class="rp-gh dng" data-lm="rep-sdel:${esc(id)}">${ic("trash-2")}Delete</button><button class="rp-dk" data-lm="rep-sedit:${esc(id)}">${ic("pencil")}Edit</button></footer>`;
      if (window.lucide)
        try {
          lucide.createIcons();
        } catch (e) {}
    } catch (e) {
      const b = box();
      if (b)
        b.innerHTML = `<div class="er sdx-er">${esc(e && e.kind === "forbidden" ? "You do not have permission to view this." : "Could not load this sale. Please try again.")}</div>`;
    }
  }

  /* ---------------- actions ---------------- */
  function csvOut() {
    if (!LAST || !LAST.res || !LAST.res.csv) {
      toast("Nothing to export yet.", 1);
      return;
    }
    const c = LAST.res.csv,
      q = (v) => {
        let t = String(v ?? "");
        if (/^[=+\-@]/.test(t) && isNaN(Number(t))) t = "'" + t;
        return /[",\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
      },
      s = st(LAST.id);
    const meta = [
      ["Report", BY[LAST.id].title],
      [
        "Period",
        DAYC.has(LAST.id)
          ? s.day
          : s.f || s.t
            ? `${s.f || "start"} to ${s.t || "today"}`
            : "All dates",
      ],
      ["Generated", new Date().toISOString().slice(0, 10)],
      [],
    ];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(
        [
          "\ufeff" +
            [...meta, c.head, ...c.rows, ...(c.foot ? [c.foot] : [])]
              .map((r) => r.map(q).join(","))
              .join("\r\n"),
        ],
        { type: "text/csv;charset=utf-8" },
      ),
    );
    a.download = `joyn-${LAST.id}-${iso(new Date())}.csv`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 500);
  }
  function waText() {
    const r = LAST && LAST.res;
    if (!r || !r.raw) return "";
    const t = r.wa,
      d = r.raw,
      s = st(LAST.id),
      per = `${s.f || "start"} to ${s.t || "today"}`,
      L2 = [];
    if (t === "gstr-1") {
      const g = d.summary || {};
      L2.push(
        "*GSTR-1 OUTWARD SUPPLIES SUMMARY*",
        `Period: ${per}`,
        `Invoices: ${g.totalInvoices}`,
        `Taxable value: ${M(g.totalTaxableValue)}`,
        `CGST: ${M(g.totalCgst)}`,
        `SGST: ${M(g.totalSgst)}`,
        `IGST: ${M(g.totalIgst)}`,
        `Total tax: ${M(g.totalTaxLiability)}`,
        `Invoice value: ${M(g.totalInvoiceValue)}`,
      );
    } else if (t === "gstr-2") {
      const g = d.summary || {};
      L2.push(
        "*GSTR-2 INWARD SUPPLIES (ITC) SUMMARY*",
        `Period: ${per}`,
        `Purchase bills: ${g.totalPurchaseOrders}`,
        `Taxable purchase: ${M(g.totalTaxablePurchase)}`,
        `ITC CGST: ${M(g.eligibleItcCgst)}`,
        `ITC SGST: ${M(g.eligibleItcSgst)}`,
        `ITC IGST: ${M(g.eligibleItcIgst)}`,
        `Total ITC: ${M(g.totalEligibleItc)}`,
      );
    } else if (t === "gstr-3b") {
      const o = d.outwardSupplies || {},
        i = d.eligibleItc || {},
        n = d.netTaxLiability || {};
      L2.push(
        "*GSTR-3B MONTHLY RETURN SUMMARY*",
        `Period: ${per}`,
        `Taxable turnover: ${M(o.taxableTurnover)}`,
        `Output tax: ${M(o.totalTaxLiability)}`,
        `Eligible ITC: ${M(i.totalEligibleItc)}`,
        `Net tax payable: ${M(n.totalNetPayable)}`,
      );
    } else {
      L2.push("*HSN-WISE SALES SUMMARY*", `Period: ${per}`);
      rowsOf(d, "hsnSummary")
        .slice(0, 40)
        .forEach((x) =>
          L2.push(
            `${x.hsnCode} · Qty ${Q(x.totalQuantity)} · Taxable ${M(x.taxableValue)} · Tax ${x.taxRatePercent}%`,
          ),
        );
    }
    return L2.join("\n");
  }
  async function saleShare(id) {
    try {
      const r = await Api.request(
          "/sales/orders/" + encodeURIComponent(id) + "/whatsapp-share",
        ),
        x = r.data || r,
        all = JSON.stringify(x),
        wa =
          pick(x, ["whatsappUrl", "whatsappLink", "link"]) ||
          (all.match(/https?:\/\/(?:wa\.me|api\.whatsapp\.com)[^"\\\s]*/) ||
            [])[0] ||
          "";
      if (!wa) throw new Error("none");
      window.open(wa, "_blank", "noopener");
    } catch (e) {
      toast("Could not prepare the invoice for sharing.", 1);
    }
  }
  async function saleDelete(id) {
    if (
      !(await A.ask(
        "Delete this sale? The server will restore the item stock and reverse the customer balance. This cannot be undone.",
        "Delete",
      ))
    )
      return;
    try {
      await Api.request("/sales/orders/" + encodeURIComponent(id), {
        method: "DELETE",
      });
      toast("Sale deleted");
      closeSheet();
      CACHE.clear();
      rr();
    } catch (e) {
      toast(
        e && e.kind === "forbidden"
          ? "You do not have permission to delete sales."
          : "Could not delete this sale.",
        1,
      );
    }
  }
  const curId = () => {
    const m =
      location.pathname.match(/\/reports\/([^/?#]+)/) ||
      location.hash.match(/\/reports\/([^/?#]+)/);
    return m && BY[m[1]] ? m[1] : LAST && LAST.id;
  };
  const ACTS = {
    "rep-pur": purchaseSheet,
    "rep-pfull": (id) => {
      closeSheet();
      location.hash = "#/purchases/" + encodeURIComponent(id);
    },
    "rep-bill": (i) => billSheet(+i),
    "rep-party": (id) => {
      const s = st("pstmt");
      s.party = id;
      s.q = "";
      rr();
    },
    "rep-seg": (v) => {
      const id = curId(),
        s = st(id);
      if (id === "balance-sheet") s.bs = v;
      else s.seg = v;
      rr();
    },
    "rep-exp": (k) => {
      EXP.has(k) ? EXP.delete(k) : EXP.add(k);
      rr();
    },
    "rep-sq": () => {
      const s = st("cashflow");
      s.sq = !s.sq;
      if (!s.sq) s.q = "";
      rr();
      const n = document.querySelector(".rp-sq input");
      if (n) n.focus();
    },
    "rep-sale": saleSheet,
    "rep-csv": csvOut,
    "rep-retry": () => {
      for (const k of [...CACHE.keys()]) if (CACHE.get(k).err) CACHE.delete(k);
      rr();
    },
    "rep-wa": () => {
      const t = waText();
      if (!t) {
        toast("Nothing to share yet.", 1);
        return;
      }
      window.open(
        "https://wa.me/?text=" + encodeURIComponent(t),
        "_blank",
        "noopener",
      );
    },
    "rep-sx": (k) => {
      const id = curId();
      if (!id || !TABS[id]) return;
      const t = TABS[id].includes(k) ? k : TABS[id][0];
      SH = { id, tab: t, draft: {} };
      drawFilters();
    },
    "rep-stab": (k) => {
      if (SH) {
        SH.tab = k;
        drawFilters();
      }
    },
    "rep-sopt": (v) => {
      if (SH) {
        SH.draft[FIELD[SH.tab]] = v;
        drawFilters();
      }
    },
    "rep-sreset": () => {
      if (SH) {
        (TABS[SH.id] || []).forEach((k) => (SH.draft[FIELD[k]] = DEF[k] || ""));
        drawFilters();
      }
    },
    "rep-sapply": () => {
      if (SH) {
        const s = st(SH.id);
        Object.assign(s, SH.draft);
        closeSheet();
        rr();
      }
    },
    "rep-sclose": closeSheet,
    "rep-sshare": saleShare,
    "rep-sdel": saleDelete,
    "rep-sedit": (id) => {
      closeSheet();
      location.hash = "#/sales/edit/" + encodeURIComponent(id);
    },
  };
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-lm]");
    if (b && !b.disabled) {
      const [n, ...r] = b.dataset.lm.split(":");
      if (ACTS[n]) {
        e.preventDefault();
        ACTS[n](r.join(":"));
      }
    }
    const dd = e.target.closest(".rp-day input");
    if (dd && dd.showPicker)
      try {
        dd.showPicker();
      } catch (x) {}
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && $b()) closeSheet();
  });
  window.addEventListener("hashchange", () => {
    if ($b()) closeSheet();
  });
  document.addEventListener("change", (e) => {
    const t = e.target,
      k = t.dataset && t.dataset.rpf;
    if (!k) return;
    const id = curId();
    if (!id) return;
    const s = st(id),
      v = t.value;
    if (k === "pre") {
      if (v === "custom") s.pre = "custom";
      else {
        const p = presets()[v];
        s.pre = v;
        s.f = p[1];
        s.t = p[2];
      }
    } else if (k === "f" || k === "t") {
      s[k] = v;
      s.pre = "custom";
    } else if (k !== "q") s[k] = v;
    rr();
  });
  document.addEventListener("input", (e) => {
    const t = e.target;
    if (t.dataset && t.dataset.rpf === "q") {
      const id = curId();
      if (!id) return;
      st(id).q = t.value;
      const p = t.selectionStart;
      rr();
      const n = document.querySelector('[data-rpf="q"]');
      if (n) {
        n.focus();
        try {
          n.setSelectionRange(p, p);
        } catch (x) {}
      }
      return;
    }
    if (t.dataset && t.dataset.rpq !== undefined) {
      F.__q = t.value;
      const p = t.selectionStart;
      rr();
      const n = document.querySelector("[data-rpq]");
      if (n) {
        n.focus();
        try {
          n.setSelectionRange(p, p);
        } catch (x) {}
      }
    }
  });
  window.JoynReports = {
    render: IDX.render,
    catalogue: () => ALL.map((r) => ({ ...r })),
    pending: () => Object.keys(PENDING),
  };
})();
