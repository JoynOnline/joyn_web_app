(() => {
  "use strict";
  const C = window.JOYN || {},
    $ = (s, r = document) => r.querySelector(s),
    $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) =>
    String(s ?? "").replace(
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
  const CUR = C.CURRENCY || "₹",
    M = (n) =>
      CUR +
      ((n || 0) / 100).toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
  const P = (v) => Math.round((parseFloat(v) || 0) * 100),
    uid = () => Math.random().toString(36).slice(2, 10),
    today = () => new Date().toISOString().slice(0, 10);
  const D = (d) => (d ? new Date(d + "T00:00").toLocaleDateString() : ""),
    ic = (n) => `<i data-lucide="${n}"></i>`,
    sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
  /* DEMO (local sample data) can only ever be enabled on localhost; any deployed host runs LIVE against the production API. */
  const LOCAL = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname),
    DEMO = !!C.DEMO_MODE && LOCAL,
    LIVE = !DEMO;
  if (C.DEMO_MODE && !LOCAL)
    console.error(
      "DEMO_MODE ignored: demo data is only available on localhost.",
    );
  let U = null,
    db = null,
    KEY = "";
  /* ---------- AUTH: uses the real session endpoint (config.js). Never trusts a click. ---------- */
  async function logout() {
    const { message, confirm } = window.JoynStrings.logout;
    const confirmed = await ask(message, confirm);
    if (!confirmed) return;
    try {
      await JoynAuth.logout();
    } catch (e) {}
    db = blank();
    U = null;
    location.assign("login.html");
  }
  /* ---------- PERSISTENCE ADAPTER (replace with REST calls to your backend) ----------
   Default: localStorage in THIS browser only — not a server, not shared across devices. */
  const Store = {
    load: (k) => {
      try {
        return JSON.parse(localStorage.getItem(k));
      } catch (e) {
        return null;
      }
    },
    save: (k, v) => {
      try {
        localStorage.setItem(k, JSON.stringify(v));
        return true;
      } catch (e) {
        toast("Could not save: browser storage is full or blocked.", 1);
        return false;
      }
    },
  };
  const blank = () => ({
    parties: [],
    items: [],
    sales: [],
    purchases: [],
    payments: [],
    moves: [],
    biz: {},
  });
  const save = () =>
    LIVE
      ? true
      : Store.save(
          KEY,
          db,
        ); /* live mode never writes business data to browser storage */
  /* ---------- DOMAIN SERVICE: single source of truth; all derived values computed here ---------- */
  const S = {
    stock: (id) =>
      sum(
        db.moves.filter((m) => m.item === id),
        (m) => m.q,
      ),
    item: (id) => db.items.find((i) => i.id === id),
    party: (id) => db.parties.find((p) => p.id === id),
    line(l, mode) {
      const base = Math.round(l.qty * l.price),
        disc = Math.round((base * (l.disc || 0)) / 100),
        net = base - disc,
        r = (l.tax || 0) / 100;
      let tax, total;
      if (mode === "incl") {
        tax = r ? net - Math.round(net / (1 + r)) : 0;
        total = net;
      } else {
        tax = Math.round(net * r);
        total = net + tax;
      }
      return { base, disc, net, tax, total };
    },
    calc(lines, disc, mode) {
      let sub = 0,
        ld = 0,
        tax = 0,
        gross = 0;
      lines.forEach((l) => {
        const x = S.line(l, mode);
        sub += x.base;
        ld += x.disc;
        tax += x.tax;
        gross += x.total;
      });
      return { sub, ld, tax, total: gross - (disc || 0) };
    },
    taxOf: (i) => S.calc(i.lines, i.invDisc, i.taxMode).tax,
    log(t, text) {
      (db.activity = db.activity || []).push({
        id: uid(),
        t,
        text,
        by: (U && U.name) || "You",
        at: Date.now(),
      });
    },
    paid: (inv) =>
      sum(
        db.payments.filter((p) => p.ref === inv.id),
        (p) => p.amt + (p.disc || 0),
      ) + (inv.paid0 || 0),
    due: (inv) => inv.total - S.paid(inv),
    status(inv) {
      const p = S.paid(inv);
      return p >= inv.total ? "Paid" : p > 0 ? "Partial" : "Unpaid";
    },
    bal(p) {
      const sale = sum(
          db.sales.filter((s) => s.partyId === p.id),
          (s) => s.total,
        ),
        pur = sum(
          db.purchases.filter((s) => s.partyId === p.id),
          (s) => s.total,
        ),
        pin = sum(
          db.payments.filter((x) => x.party === p.id && x.dir === "in"),
          (x) => x.amt + (x.disc || 0),
        ),
        pout = sum(
          db.payments.filter((x) => x.party === p.id && x.dir === "out"),
          (x) => x.amt + (x.disc || 0),
        );
      return (
        ((p.balType || (p.type === "customer" ? "toReceive" : "toPay")) ===
        "toReceive"
          ? p.open
          : -p.open) +
        sale -
        pur -
        pin +
        pout
      );
    } /* + = they owe you, − = you owe them */,
    nextNo: (k) =>
      1 +
      Math.max(0, ...db[k === "sale" ? "sales" : "purchases"].map((i) => i.no)),
    saveInvoice(inv, paid, method) {
      const k = inv.kind,
        col = k === "sale" ? "sales" : "purchases";
      if (!inv.partyId && !inv.oneTime)
        return "Select a party or use a one-time party name.";
      if (!inv.lines.length) return "Add at least one item.";
      if (!Number.isInteger(inv.no) || inv.no < 1)
        return "Enter a valid invoice number.";
      if (db[col].some((x) => x.no === inv.no))
        return `Number #${inv.no} is already used.`;
      if (!inv.date) return "Choose a date.";
      const need = {};
      for (const l of inv.lines) {
        if (!(l.qty > 0)) return `Quantity for ${l.name} must be above 0.`;
        if (l.price < 0) return `Price for ${l.name} cannot be negative.`;
        if (l.disc < 0 || l.disc > 100) return "Discount must be 0–100%.";
        need[l.itemId] = (need[l.itemId] || 0) + l.qty;
      }
      if (k === "sale")
        for (const id in need)
          if (need[id] > S.stock(id))
            return `Not enough stock for ${S.item(id).name} (available ${S.stock(id)}).`;
      const c = S.calc(inv.lines, inv.invDisc, inv.taxMode);
      if (inv.invDisc < 0 || c.total < 0)
        return "Discount cannot exceed the subtotal.";
      if (paid < 0 || paid > c.total)
        return "Amount paid must be between 0 and the total.";
      const rec = { ...inv, id: uid(), total: c.total, created: Date.now() };
      db[col].push(rec);
      inv.lines.forEach((l) =>
        db.moves.push({
          id: uid(),
          item: l.itemId,
          q: k === "sale" ? -l.qty : l.qty,
          reason: k === "sale" ? "Sale" : "Purchase",
          ref: rec.id,
          date: inv.date,
        }),
      );
      if (paid > 0)
        db.payments.push({
          id: uid(),
          dir: k === "sale" ? "in" : "out",
          amt: paid,
          date: inv.date,
          method,
          party: inv.partyId,
          ref: rec.id,
          note: "With invoice",
        });
      S.log(
        k,
        `${k === "sale" ? "Sale" : "Purchase"} #${rec.no} created (${M(c.total)})`,
      );
      return save() ? { rec } : "Could not save.";
    },
    delInvoice(k, id) {
      const col = k === "sale" ? "sales" : "purchases",
        i = db[col].find((x) => x.id === id);
      if (k === "purchase") {
        for (const l of i.lines)
          if (S.stock(l.itemId) - l.qty < 0)
            return `Cannot delete: stock of ${l.name} would go negative.`;
      }
      db[col] = db[col].filter((x) => x.id !== id);
      db.moves = db.moves.filter((m) => m.ref !== id);
      db.payments = db.payments.filter((p) => p.ref !== id);
      save();
    },
  };
  /* ---------- UI helpers ---------- */
  const icons = () => window.lucide && lucide.createIcons();
  function toast(m, err) {
    const t = document.createElement("div");
    t.className = "toast" + (err ? " e" : "");
    t.setAttribute("role", "status");
    t.textContent = m;
    document.body.append(t);
    setTimeout(() => t.remove(), 3200);
  }
  function dlg(html, cls = "") {
    const d = document.createElement("dialog");
    d.className = "dlg " + cls;
    d.innerHTML = html;
    document.body.append(d);
    d.addEventListener("close", () => d.remove());
    d.addEventListener("click", (e) => {
      if (e.target.closest("[data-x]")) d.close();
    });
    icons();
    d.showModal();
    return d;
  }
  function ask(msg, ok = "Delete") {
    return new Promise((r) => {
      const d = dlg(
        `<form method="dialog"><header><h3>Please confirm</h3></header><div class="fb"><p>${esc(msg)}</p></div><footer><button type="button" class="b" data-x>Cancel</button><button class="b red" value="y">${ok}</button></footer></form>`,
      );
      d.addEventListener("click", (e) => {
        if (e.target === d) d.close();
      });
      d.addEventListener("close", () => r(d.returnValue === "y"));
    });
  }
  function fld(f, v) {
    const id = "f_" + f.k,
      val = v ?? f.def ?? "",
      a = `id="${id}" name="${f.k}" ${f.req ? "required" : ""}`;
    let el;
    if (f.t === "select")
      el = `<select ${a}>${f.o.map(([x, l]) => `<option value="${esc(x)}" ${String(x) === String(val) ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
    else if (f.t === "textarea")
      el = `<textarea ${a} rows="2">${esc(val)}</textarea>`;
    else
      el = `<input ${a} type="${f.t || "text"}" value="${esc(val)}" ${f.t === "tel" ? `data-clarity-mask="true"` : ""} ${f.t === "number" ? `step="any" ${f.min != null ? `min="${f.min}"` : ""}` : ""} ${f.ph ? `placeholder="${esc(f.ph)}"` : ""} ${f.dl ? `list="dl_${f.k}"` : ""}>${f.dl ? `<datalist id="dl_${f.k}">${f.dl.map((x) => `<option value="${esc(x)}">`).join("")}</datalist>` : ""}`;
    return `<div><label class="lab ${f.req ? "req" : ""}" for="${id}">${f.l}</label>${el}</div>`;
  }
  function form(title, fields, vals, onSave, btn = "Save") {
    const d = dlg(
      `<form novalidate><header><h3>${title}</h3><button type="button" class="ib sm" data-x aria-label="Close">${ic("x")}</button></header><div class="fb">${fields.map((f) => fld(f, vals[f.k])).join("")}</div><div class="er" role="alert"></div><footer><button type="button" class="b" data-x>Cancel</button><button class="b dk">${btn}</button></footer></form>`,
    );
    const fm = $("form", d);
    fm.addEventListener("submit", (e) => {
      e.preventDefault();
      const v = {};
      let err = "";
      for (const f of fields) {
        const x = fm.elements.namedItem(f.k).value.trim();
        v[f.k] = x;
        if (f.req && !x) {
          err = `${f.l.replace(/ \*$/, "")} is required.`;
          fm.elements.namedItem(f.k).focus();
          break;
        }
        if (f.t === "number" && x !== "" && !isFinite(+x)) {
          err = `${f.l} must be a number.`;
          break;
        }
        if (f.t === "number" && x !== "" && f.min != null && +x < f.min) {
          err = `${f.l} cannot be below ${f.min}.`;
          break;
        }
        if (f.t === "email" && x && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)) {
          err = "Enter a valid email address.";
          break;
        }
        if (f.t === "tel" && x && !/^[+\d][\d\s-]{6,15}$/.test(x)) {
          err = "Enter a valid phone number.";
          break;
        }
      }
      if (!err) err = onSave(v);
      if (err) {
        $(".er", d).textContent = err;
        return;
      }
      d.close();
    });
    $("input,select,textarea", d)?.focus();
    return d;
  }
  function menu(btn, items, cls = "l") {
    const old = $(".menu");
    if (old) {
      old.remove();
      if (old._b === btn) {
        btn.setAttribute("aria-expanded", false);
        return;
      }
    }
    const m = document.createElement("div");
    m.className = "menu " + cls;
    m.setAttribute("role", "menu");
    m._b = btn;
    m.innerHTML = items
      .map(
        ([i, l, a]) =>
          `<button role="menuitem" data-m="${a}">${ic(i)}${l}</button>`,
      )
      .join("");
    btn.parentElement.append(m);
    btn.setAttribute("aria-expanded", true);
    icons();
    const bs = $$("button", m);
    bs[0].focus();
    m.addEventListener("keydown", (e) => {
      const i = bs.indexOf(document.activeElement);
      if (e.key === "ArrowDown") {
        e.preventDefault();
        bs[(i + 1) % bs.length].focus();
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        bs[(i - 1 + bs.length) % bs.length].focus();
      }
      if (e.key === "Escape") {
        m.remove();
        btn.setAttribute("aria-expanded", false);
        btn.focus();
      }
    });
    m.addEventListener("click", (e) => {
      const b = e.target.closest("[data-m]");
      if (b) {
        m.remove();
        btn.setAttribute("aria-expanded", false);
        ACT[b.dataset.m]();
      }
    });
  }
  addEventListener("click", (e) => {
    if (!e.target.closest(".menu") && !e.target.closest("[aria-haspopup]"))
      $(".menu")?.remove();
  });
  const go = (p) => {
      location.hash = p;
    },
    seeIt = (c, t) => `<span class="chip ${c}">${t}</span>`;
  const emptyS = (i, t, s) =>
    `<div class="empty"><div class="ico">${ic(i)}</div><b>${t}</b><div>${s || ""}</div></div>`;
  function table(heads, rows, empty) {
    if (!rows.length) return empty;
    return `<div class="tw"><table class="t"><thead><tr>${heads.map((h, i) => `<th class="${h[0] === ">" ? "r" : ""}">${h.replace(">", "")}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr ${r.go ? `data-go="${r.go}" tabindex="0"` : ""}>${r.c.map((c, i) => `<td data-l="${esc(heads[i].replace(">", ""))}" class="${heads[i][0] === ">" ? "r" : ""}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  const stChip = (s) => seeIt({ Paid: "g", Partial: "o", Unpaid: "r" }[s], s);
  const inRange = (d, f, t) => (!f || d >= f) && (!t || d <= t);
  const monthStart = () => today().slice(0, 8) + "01";
  /* ---------- REPORTS (derived from transactions only) ---------- */
  const REPS = [
    [
      "Transaction",
      "receipt-text",
      "Sales, purchases & financial entries",
      [
        ["sale", "Sale Report", "All sales transactions"],
        ["purchase", "Purchase Report", "All purchase entries"],
        ["daybook", "Day Book", "Daily transaction summary"],
        ["all", "All Transactions", "Complete ledger view"],
        ["billprofit", "Bill Wise Profit", "Profit per invoice"],
        ["pnl", "Profit & Loss", "Income vs expenses"],
        ["cash", "Cash Flow", "Cash movement tracking"],
        ["bs", "Balance Sheet", "Assets & liabilities"],
      ],
    ],
    [
      "Party",
      "users",
      "Customers & suppliers",
      [
        ["pbal", "All Parties Report", "Balances of every party"],
        ["pstmt", "Party Statement", "Ledger of one party"],
        ["ibyparty", "Item Report by Party", "Items bought and sold per party"],
      ],
    ],
    [
      "Item / Stock",
      "package",
      "Catalogue, stock & discounts",
      [
        ["istock", "Stock Summary Report", "Stock and value per item"],
        ["stockdet", "Stock Detail Report", "Stock in, out and closing"],
        ["low", "Low Stock Summary Report", "Items at or below minimum"],
        ["idet", "Item Detail Report", "Sales and profit per item"],
        ["isold", "Item Sales", "Quantity sold per item"],
        ["disc", "Discount Report", "All discounts given"],
        ["batch", "Item Batch Report", "Batch-wise stock"],
        ["serial", "Item Serial Report", "Serial-number stock"],
      ],
    ],
    [
      "GST",
      "percent",
      "Tax summaries",
      [
        ["gst", "GST Report", "Output vs input tax"],
        ["gsttx", "GST Transaction Report", "Tax on every transaction"],
        ["gstrate", "GST Rate Report", "Tax by rate"],
        ["hsn", "Sale Summary by HSN", "HSN-wise sale breakup"],
        ["sac", "SAC Report", "Service (SAC) code sales"],
        ["sched", "Schedule Report", "Scheduled tax statements"],
        ["gstr", "GSTR Returns", "GSTR-1, GSTR-2, GSTR-3B, GSTR-9"],
      ],
    ],
    [
      "Inventory",
      "warehouse",
      "Stock movements",
      [["moves", "Stock Movements", "Every stock in/out"]],
    ],
    [
      "Order",
      "clipboard-list",
      "Sale & purchase orders",
      [
        ["orditem", "Sale/Purchase Order Item Report", "Items across orders"],
        [
          "ordtx",
          "Sale/Purchase Order Transaction Report",
          "Orders with payment status",
        ],
      ],
    ],
    [
      "Payment",
      "wallet",
      "Money in & out",
      [
        ["pay", "Payment Report", "Payments received and paid"],
        ["paysum", "Payment Summary", "Totals by payment mode"],
      ],
    ],
    [
      "Expense",
      "banknote",
      "Expense tracking",
      [
        ["expcat", "Expense Category Report", "Expenses by category"],
        ["expitem", "Expense Item Report", "Expenses by item"],
        ["exptx", "Expense Transaction Report", "All expense entries"],
      ],
    ],
    [
      "Loan",
      "landmark",
      "Loans & bank",
      [
        ["loan", "Loan Statement", "Loan accounts"],
        ["bank", "Bank Statement", "Bank accounts"],
      ],
    ],
  ];
  const NA = {
    sched:
      "Schedule Report could not be reproduced: its original definition is not recoverable from the Android app.",
    bs: "Balance Sheet needs asset, liability and equity records (chart of accounts) that this app does not track yet.",
    batch:
      "Batch tracking is not available in this web version yet (no batch data in the item model).",
    serial: "Serial-number tracking is not available in this web version yet.",
    gstr: "GSTR filings need GST portal integration, which is outside the frontend phase.",
    expcat:
      "Expense entry is not available in this web version yet, so there is nothing to report.",
    expitem:
      "Expense entry is not available in this web version yet, so there is nothing to report.",
    exptx:
      "Expense entry is not available in this web version yet, so there is nothing to report.",
    loan: "Loan accounts are not available in this web version yet.",
    bank: "Bank accounts are not available in this web version yet.",
  };
  const repCount = () => sum(REPS, (g) => g[3].length);
  function runReport(id, f, t) {
    const R = (cols, rows, s = []) => ({ cols, rows, s }),
      sl = db.sales.filter((x) => inRange(x.date, f, t)),
      pu = db.purchases.filter((x) => inRange(x.date, f, t)),
      py = db.payments.filter((x) => inRange(x.date, f, t));
    const cost = (i) => sum(i.lines, (l) => Math.round(l.qty * (l.cost || 0)));
    const inv = (l) =>
        l.map((x) => [
          `#${x.no}`,
          D(x.date),
          esc(x.partyName),
          M(x.total),
          M(S.paid(x)),
          M(S.due(x)),
        ]),
      ih = ["No", "Date", "Party", ">Total", ">Paid", ">Due"];
    if (NA[id]) return { na: NA[id] };
    switch (id) {
      case "sale":
        return R(ih, inv(sl), [
          ["Sales", M(sum(sl, (x) => x.total))],
          ["Received", M(sum(sl, (x) => S.paid(x)))],
          ["Due", M(sum(sl, (x) => S.due(x)))],
        ]);
      case "purchase":
        return R(ih, inv(pu), [
          ["Purchases", M(sum(pu, (x) => x.total))],
          ["Paid", M(sum(pu, (x) => S.paid(x)))],
          ["Due", M(sum(pu, (x) => S.due(x)))],
        ]);
      case "daybook": {
        const ds = [...new Set([...sl, ...pu, ...py].map((x) => x.date))]
          .sort()
          .reverse();
        return R(
          ["Date", ">Sales", ">Purchases", ">Money in", ">Money out"],
          ds.map((d) => [
            D(d),
            M(
              sum(
                sl.filter((x) => x.date === d),
                (x) => x.total,
              ),
            ),
            M(
              sum(
                pu.filter((x) => x.date === d),
                (x) => x.total,
              ),
            ),
            M(
              sum(
                py.filter((x) => x.date === d && x.dir === "in"),
                (x) => x.amt,
              ),
            ),
            M(
              sum(
                py.filter((x) => x.date === d && x.dir === "out"),
                (x) => x.amt,
              ),
            ),
          ]),
        );
      }
      case "all": {
        const a = [
          ...sl.map((x) => ["Sale", x.date, `#${x.no}`, x.partyName, x.total]),
          ...pu.map((x) => [
            "Purchase",
            x.date,
            `#${x.no}`,
            x.partyName,
            x.total,
          ]),
          ...py.map((x) => [
            "Payment " + x.dir.toUpperCase(),
            x.date,
            x.method,
            S.party(x.party)?.name || "—",
            x.amt,
          ]),
        ].sort((a, b) => b[1].localeCompare(a[1]));
        return R(
          ["Type", "Date", "Ref", "Party", ">Amount"],
          a.map((r) => [r[0], D(r[1]), esc(r[2]), esc(r[3]), M(r[4])]),
        );
      }
      case "billprofit": {
        const r = sl.map((x) => [
          `#${x.no}`,
          D(x.date),
          esc(x.partyName),
          M(x.total - S.taxOf(x)),
          M(cost(x)),
          M(x.total - S.taxOf(x) - cost(x)),
        ]);
        return R(
          ["No", "Date", "Customer", ">Sale (ex tax)", ">Cost", ">Profit"],
          r,
          [["Profit", M(sum(sl, (x) => x.total - S.taxOf(x) - cost(x)))]],
        );
      }
      case "pnl": {
        const rev = sum(sl, (x) => x.total - S.taxOf(x)),
          c = sum(sl, cost);
        return R(
          ["Line", ">Amount"],
          [
            ["Sales revenue", M(rev)],
            ["Cost of goods sold", M(c)],
            ["Gross profit", M(rev - c)],
          ],
          [
            [
              "Note",
              "Expenses are not recorded in this app yet, so this is gross profit, not net profit.",
            ],
          ],
        );
      }
      case "cash": {
        const i = sum(
            py.filter((x) => x.dir === "in"),
            (x) => x.amt,
          ),
          o = sum(
            py.filter((x) => x.dir === "out"),
            (x) => x.amt,
          );
        return R(
          ["Date", "Method", "Party", ">In", ">Out"],
          py.map((x) => [
            D(x.date),
            x.method,
            esc(S.party(x.party)?.name || "—"),
            x.dir === "in" ? M(x.amt) : "",
            x.dir === "out" ? M(x.amt) : "",
          ]),
          [
            ["Money in", M(i)],
            ["Money out", M(o)],
            ["Net", M(i - o)],
          ],
        );
      }
      case "pstmt": {
        const p = S.party(RF.party || db.parties[0]?.id);
        if (!p) return R(["Date", "Type", "Ref", ">Amount", ">Balance"], []);
        const ev = [
          [
            "0000",
            "Opening balance",
            "",
            (p.balType || (p.type === "customer" ? "toReceive" : "toPay")) ===
            "toReceive"
              ? p.open
              : -p.open,
          ],
        ];
        db.sales
          .filter((x) => x.partyId === p.id)
          .forEach((x) => ev.push([x.date, "Sale", "#" + x.no, x.total]));
        db.purchases
          .filter((x) => x.partyId === p.id)
          .forEach((x) => ev.push([x.date, "Purchase", "#" + x.no, -x.total]));
        db.payments
          .filter((x) => x.party === p.id)
          .forEach((x) =>
            ev.push([
              x.date,
              "Payment " + x.dir.toUpperCase(),
              x.method,
              x.dir === "in" ? -x.amt : x.amt,
            ]),
          );
        ev.sort((a, b) => a[0].localeCompare(b[0]));
        let bal = 0;
        const rows = [];
        ev.forEach((e) => {
          bal += e[3];
          if (e[0] === "0000" || inRange(e[0], f, t))
            rows.push([
              e[0] === "0000" ? "—" : D(e[0]),
              e[1],
              esc(e[2]),
              M(Math.abs(e[3])) + (e[3] < 0 ? " Cr" : " Dr"),
              M(Math.abs(bal)) + (bal >= 0 ? " to receive" : " to pay"),
            ]);
        });
        return R(["Date", "Type", "Ref", ">Amount", ">Balance"], rows, [
          ["Party", esc(p.name)],
          [
            "Closing balance",
            M(Math.abs(bal)) + (bal >= 0 ? " to receive" : " to pay"),
          ],
        ]);
      }
      case "ibyparty": {
        const m = {};
        [
          ...sl.map((x) => ["Sale", x]),
          ...pu.map((x) => ["Purchase", x]),
        ].forEach(([k, x]) =>
          x.lines.forEach((l) => {
            const key = x.partyName + "|" + l.name + "|" + k,
              r =
                m[key] ||
                (m[key] = { p: x.partyName, i: l.name, k, q: 0, v: 0 });
            r.q += l.qty;
            r.v += S.line(l, x.taxMode).total;
          }),
        );
        return R(
          ["Party", "Item", "Type", ">Qty", ">Value"],
          Object.values(m)
            .sort((a, b) => a.p.localeCompare(b.p))
            .map((r) => [esc(r.p), esc(r.i), r.k, r.q, M(r.v)]),
        );
      }
      case "stockdet": {
        const mv = db.moves.filter((m) => inRange(m.date, f, t));
        return R(
          ["Item", "Unit", ">In", ">Out", ">Closing"],
          db.items.map((i) => [
            esc(i.name),
            i.unit,
            sum(
              mv.filter((m) => m.item === i.id && m.q > 0),
              (m) => m.q,
            ),
            sum(
              mv.filter((m) => m.item === i.id && m.q < 0),
              (m) => -m.q,
            ),
            S.stock(i.id),
          ]),
        );
      }
      case "idet": {
        return R(
          ["Item", ">Qty sold", ">Revenue (ex tax)", ">Cost", ">Profit"],
          db.items
            .map((i) => {
              let q = 0,
                rv = 0,
                c = 0;
              sl.forEach((x) =>
                x.lines
                  .filter((l) => l.itemId === i.id)
                  .forEach((l) => {
                    const y = S.line(l, x.taxMode);
                    q += l.qty;
                    rv += y.total - y.tax;
                    c += Math.round(l.qty * (l.cost || 0));
                  }),
              );
              return [esc(i.name), q, M(rv), M(c), M(rv - c)];
            })
            .filter((r) => r[1] > 0),
        );
      }
      case "disc": {
        const a = sl
          .map((x) => [x, S.calc(x.lines, x.invDisc, x.taxMode)])
          .filter(([x, c]) => c.ld + x.invDisc > 0);
        return R(
          [
            "No",
            "Date",
            "Customer",
            ">Item discounts",
            ">Invoice discount",
            ">Total discount",
          ],
          a.map(([x, c]) => [
            `#${x.no}`,
            D(x.date),
            esc(x.partyName),
            M(c.ld),
            M(x.invDisc),
            M(c.ld + x.invDisc),
          ]),
          [["Total discount", M(sum(a, ([x, c]) => c.ld + x.invDisc))]],
        );
      }
      case "gst":
      case "gstrate": {
        const m = {},
          add = (k, x, key) =>
            x.lines.forEach((l) => {
              const y = S.line(l, x.taxMode),
                r =
                  m[l.tax || 0] ||
                  (m[l.tax || 0] = { st: 0, sx: 0, pt: 0, px: 0 });
              r[key + "t"] += y.total - y.tax;
              r[key + "x"] += y.tax;
            });
        sl.forEach((x) => add("s", x, "s"));
        pu.forEach((x) => add("p", x, "p"));
        const o = sum(Object.values(m), (r) => r.sx),
          i = sum(Object.values(m), (r) => r.px),
          rows = Object.keys(m).sort((a, b) => a - b);
        return id === "gst"
          ? R(
              [
                "Rate",
                ">Sale taxable",
                ">Output tax",
                ">Purchase taxable",
                ">Input tax",
              ],
              rows.map((k) => [
                k + "%",
                M(m[k].st),
                M(m[k].sx),
                M(m[k].pt),
                M(m[k].px),
              ]),
              [
                ["Output tax", M(o)],
                ["Input tax", M(i)],
                [o >= i ? "GST Payable" : "GST Receivable", M(Math.abs(o - i))],
              ],
            )
          : R(
              ["Rate", ">Taxable value", ">Tax"],
              rows.map((k) => [
                k + "%",
                M(m[k].st + m[k].pt),
                M(m[k].sx + m[k].px),
              ]),
            );
      }
      case "gsttx": {
        const a = [
          ...sl.map((x) => ["Sale", x]),
          ...pu.map((x) => ["Purchase", x]),
        ].sort((a, b) => b[1].date.localeCompare(a[1].date));
        return R(
          ["Type", "No", "Date", "Party", ">Taxable", ">Tax", ">Total"],
          a.map(([k, x]) => {
            const tx = S.taxOf(x);
            return [
              k,
              "#" + x.no,
              D(x.date),
              esc(x.partyName),
              M(x.total - tx),
              M(tx),
              M(x.total),
            ];
          }),
        );
      }
      case "hsn": {
        const m = {};
        sl.forEach((x) =>
          x.lines.forEach((l) => {
            const y = S.line(l, x.taxMode),
              k = l.hsn || "—",
              r = m[k] || (m[k] = { q: 0, t: 0, x: 0 });
            r.q += l.qty;
            r.t += y.total - y.tax;
            r.x += y.tax;
          }),
        );
        return R(
          ["HSN / SAC", ">Qty", ">Taxable", ">Tax"],
          Object.keys(m).map((k) => [esc(k), m[k].q, M(m[k].t), M(m[k].x)]),
        );
      }
      case "paysum": {
        const ms = [...new Set(py.map((x) => x.method))];
        return R(
          ["Mode", ">In", ">Out"],
          ms.map((k) => [
            k,
            M(
              sum(
                py.filter((x) => x.method === k && x.dir === "in"),
                (x) => x.amt,
              ),
            ),
            M(
              sum(
                py.filter((x) => x.method === k && x.dir === "out"),
                (x) => x.amt,
              ),
            ),
          ]),
        );
      }
      case "ordtx": {
        const a = [
          ...sl.map((x) => ["Sale", x]),
          ...pu.map((x) => ["Purchase", x]),
        ].sort((p, q) => q[1].date.localeCompare(p[1].date));
        return R(
          ["Type", "No", "Date", "Party", ">Total", ">Paid", ">Due", "Status"],
          a.map(([k, x]) => [
            k,
            "#" + x.no,
            D(x.date),
            esc(x.partyName),
            M(x.total),
            M(S.paid(x)),
            M(S.due(x)),
            S.status(x),
          ]),
          [
            ["Orders", a.length],
            ["Total value", M(sum(a, ([k, x]) => x.total))],
          ],
        );
      }
      case "sac": {
        const m = {};
        sl.forEach((x) =>
          x.lines
            .filter((l) => String(l.hsn || "").startsWith("99"))
            .forEach((l) => {
              const y = S.line(l, x.taxMode),
                r = m[l.hsn] || (m[l.hsn] = { q: 0, t: 0, x: 0 });
              r.q += l.qty;
              r.t += y.total - y.tax;
              r.x += y.tax;
            }),
        );
        return R(
          ["SAC", ">Qty", ">Taxable", ">Tax"],
          Object.keys(m).map((k) => [esc(k), m[k].q, M(m[k].t), M(m[k].x)]),
        );
      }
      case "orditem": {
        const a = [];
        sl.forEach((x) =>
          x.lines.forEach((l) => a.push(["Sale", x.date, l, x])),
        );
        pu.forEach((x) =>
          x.lines.forEach((l) => a.push(["Purchase", x.date, l, x])),
        );
        a.sort((p, q) => q[1].localeCompare(p[1]));
        return R(
          ["Date", "Type", "Item", ">Qty", ">Rate", ">Amount"],
          a.map(([k, d, l, x]) => [
            D(d),
            k,
            esc(l.name),
            l.qty,
            M(l.price),
            M(S.line(l, x.taxMode).total),
          ]),
        );
      }
      case "bs":
        return {
          na: "Balance Sheet needs asset, liability, equity and expense records (chart of accounts) that this app does not track yet. It is not shown to avoid misleading figures.",
        };
      case "pbal":
        return R(
          ["Party", "Type", "Phone", ">Balance"],
          db.parties.map((p) => {
            const b = S.bal(p);
            return [
              esc(p.name),
              p.type,
              esc(p.phone || "—"),
              `${M(Math.abs(b))} ${b > 0 ? "(to receive)" : b < 0 ? "(to pay)" : ""}`,
            ];
          }),
        );
      case "ptop":
        return R(
          ["Customer", ">Invoices", ">Sales"],
          db.parties
            .filter((p) => p.type === "customer")
            .map((p) => [p, sl.filter((x) => x.partyId === p.id)])
            .filter((x) => x[1].length)
            .sort(
              (a, b) => sum(b[1], (x) => x.total) - sum(a[1], (x) => x.total),
            )
            .map(([p, l]) => [
              esc(p.name),
              l.length,
              M(sum(l, (x) => x.total)),
            ]),
        );
      case "istock":
        return R(
          ["Item", "Unit", ">Stock", ">Buy", ">Sell", ">Value"],
          db.items.map((i) => [
            esc(i.name),
            i.unit,
            S.stock(i.id),
            M(i.buy),
            M(i.sell),
            M(Math.round(S.stock(i.id) * i.buy)),
          ]),
          [
            [
              "Stock value (at purchase price)",
              M(sum(db.items, (i) => Math.round(S.stock(i.id) * i.buy))),
            ],
          ],
        );
      case "isold": {
        const m = {};
        sl.forEach((x) =>
          x.lines.forEach((l) => {
            const r = m[l.itemId] || (m[l.itemId] = { n: l.name, q: 0, v: 0 });
            r.q += l.qty;
            r.v += Math.round(l.qty * l.price * (1 - (l.disc || 0) / 100));
          }),
        );
        return R(
          ["Item", ">Qty sold", ">Revenue"],
          Object.values(m)
            .sort((a, b) => b.q - a.q)
            .map((r) => [esc(r.n), r.q, M(r.v)]),
        );
      }
      case "low":
        return R(
          ["Item", ">Stock", ">Minimum"],
          db.items
            .filter((i) => S.stock(i.id) <= i.min)
            .map((i) => [esc(i.name), S.stock(i.id), i.min]),
        );
      case "moves":
        return R(
          ["Date", "Item", "Reason", ">Change"],
          db.moves
            .filter((m) => inRange(m.date, f, t))
            .sort((a, b) => b.date.localeCompare(a.date))
            .map((m) => [
              D(m.date),
              esc(S.item(m.item)?.name || "—"),
              m.reason,
              m.q > 0 ? "+" + m.q : m.q,
            ]),
        );
      case "pay":
        return R(
          ["Date", "Dir", "Method", "Party", ">Amount"],
          py.map((x) => [
            D(x.date),
            x.dir === "in" ? seeIt("g", "IN") : seeIt("r", "OUT"),
            x.method,
            esc(S.party(x.party)?.name || "—"),
            M(x.amt),
          ]),
          [
            [
              "In",
              M(
                sum(
                  py.filter((x) => x.dir === "in"),
                  (x) => x.amt,
                ),
              ),
            ],
            [
              "Out",
              M(
                sum(
                  py.filter((x) => x.dir === "out"),
                  (x) => x.amt,
                ),
              ),
            ],
          ],
        );
    }
  }
  /* ---------- FORMS ---------- */
  const TAXR = [
    ["0", "No tax (0%)"],
    ["0.25", "0.25%"],
    ["3", "3%"],
    ["5", "5%"],
    ["12", "12%"],
    ["18", "18%"],
    ["28", "28%"],
    ["40", "40%"],
  ];
  let PRE = "";
  const PM = [
    ["Cash", "Cash"],
    ["UPI", "UPI"],
    ["Card", "Card"],
    ["Bank", "Bank transfer"],
    ["Cheque", "Cheque"],
  ];
  function formParty(v = {}, after) {
    form(
      v.id ? "Edit party" : "Add new party",
      [
        {
          k: "type",
          l: "Party type",
          t: "select",
          o: [
            ["customer", "Customer"],
            ["supplier", "Supplier"],
          ],
        },
        { k: "name", l: "Party name", req: 1 },
        { k: "phone", l: "Contact number", t: "tel" },
        { k: "email", l: "Email address", t: "email" },
        { k: "addr", l: "Billing address", t: "textarea" },
        { k: "city", l: "City" },
        {
          k: "prio",
          l: "Priority level",
          t: "select",
          o: [
            ["low", "Low"],
            ["medium", "Medium"],
            ["high", "High"],
          ],
        },
        { k: "open", l: "Opening balance", t: "number", min: 0, def: "0" },
        {
          k: "balType",
          l: "Opening balance type",
          t: "select",
          o: [
            ["toReceive", "To receive"],
            ["toPay", "To pay"],
          ],
        },
        { k: "credit", l: "Credit limit", t: "number", min: 0 },
      ],
      {
        prio: "medium",
        ...v,
        balType: v.balType || (v.type === "supplier" ? "toPay" : "toReceive"),
        open: v.id ? String((v.open || 0) / 100) : "0",
        credit: v.credit ? String(v.credit / 100) : "",
      },
      (x) => {
        if (
          db.parties.some(
            (p) =>
              p.id !== v.id &&
              p.name.toLowerCase() === x.name.toLowerCase() &&
              p.type === x.type,
          )
        )
          return "A party with this name already exists.";
        const r = {
          id: v.id || uid(),
          type: x.type,
          name: x.name,
          phone: x.phone,
          email: x.email,
          addr: x.addr,
          city: x.city,
          prio: x.prio,
          balType: x.balType,
          credit: P(x.credit),
          open: P(x.open),
          created: v.created || today(),
        };
        if (v.id) Object.assign(S.party(v.id), r);
        else db.parties.push(r);
        if (!save()) return "Could not save.";
        S.log("party", `Party ${r.name} ${v.id ? "updated" : "added"}`);
        save();
        toast("Party saved");
        after ? after(r) : route();
      },
    );
  }
  function formItem(v = {}) {
    form(
      v.id ? "Edit item" : "Add item",
      [
        { k: "name", l: "Product name", req: 1 },
        { k: "sku", l: "SKU / item code" },
        { k: "barcode", l: "Barcode / QR value" },
        { k: "cat", l: "Category", dl: db.cats || [] },
        { k: "hsn", l: "HSN / SAC code" },
        { k: "loc", l: "Location", dl: db.locs || [] },
        {
          k: "unit",
          l: "Unit (pick or type a new one)",
          req: 1,
          def: "pcs",
          dl: [
            ...new Set([
              "pcs",
              "kg",
              "g",
              "l",
              "ml",
              "box",
              "dozen",
              "m",
              "Bottles",
              "Crate",
              ...db.items.map((i) => i.unit),
            ]),
          ],
        },
        { k: "sell", l: "Sale price", t: "number", min: 0, req: 1 },
        { k: "buy", l: "Purchase price", t: "number", min: 0 },
        { k: "tax", l: "Tax rate (GST %)", t: "select", o: TAXR },
        {
          k: "disc",
          l: "Default discount on sale (%)",
          t: "number",
          min: 0,
          def: "0",
        },
        { k: "min", l: "Low-stock level", t: "number", min: 0, def: "0" },
        ...(v.id
          ? []
          : [
              { k: "stock", l: "Initial stock", t: "number", min: 0, def: "0" },
            ]),
        { k: "desc", l: "Description", t: "textarea" },
      ],
      v.id ? { ...v, sell: v.sell / 100, buy: v.buy / 100 } : {},
      (x) => {
        if (x.sku && db.items.some((i) => i.id !== v.id && i.sku === x.sku))
          return "This SKU is already used.";
        if (+x.disc > 100) return "Default discount cannot exceed 100%.";
        const r = {
          id: v.id || uid(),
          name: x.name,
          sku: x.sku,
          barcode: x.barcode,
          cat: x.cat,
          unit: x.unit,
          sell: P(x.sell),
          buy: P(x.buy),
          tax: +x.tax || 0,
          disc: +x.disc || 0,
          hsn: x.hsn,
          loc: x.loc,
          min: +x.min || 0,
          desc: x.desc,
        };
        if (x.cat && !(db.cats = db.cats || []).includes(x.cat))
          db.cats.push(x.cat);
        if (x.loc && !(db.locs = db.locs || []).includes(x.loc))
          db.locs.push(x.loc);
        if (v.id) Object.assign(S.item(v.id), r);
        else {
          db.items.push(r);
          if (+x.stock > 0)
            db.moves.push({
              id: uid(),
              item: r.id,
              q: +x.stock,
              reason: "Opening stock",
              ref: "",
              date: today(),
            });
        }
        if (!save()) return "Could not save.";
        S.log("item", `Item ${r.name} ${v.id ? "updated" : "added"}`);
        save();
        toast("Item saved");
        route();
      },
    );
  }
  function formAdjust(itemId) {
    if (!db.items.length) {
      toast("Add an item first.", 1);
      return;
    }
    form(
      "Stock adjustment",
      [
        {
          k: "item",
          l: "Product",
          t: "select",
          o: db.items.map((i) => [
            i.id,
            `${i.name} (${S.stock(i.id)} ${i.unit})`,
          ]),
        },
        { k: "q", l: "Quantity change (use − to reduce)", t: "number", req: 1 },
        {
          k: "reason",
          l: "Reason",
          t: "select",
          o: [
            "Stock count correction",
            "Damaged",
            "Expired",
            "Returned",
            "Other",
          ].map((x) => [x, x]),
        },
        { k: "date", l: "Date", t: "date", def: today(), req: 1 },
        { k: "note", l: "Note" },
      ],
      { item: itemId },
      (x) => {
        const q = +x.q;
        if (!q) return "Quantity change cannot be zero.";
        if (S.stock(x.item) + q < 0) return "Stock cannot go below zero.";
        db.moves.push({
          id: uid(),
          item: x.item,
          q,
          reason: x.reason + (x.note ? ": " + x.note : ""),
          ref: "",
          date: x.date,
        });
        if (!save()) return "Could not save.";
        toast("Stock adjusted");
        route();
      },
    );
  }
  function formPay(dir, inv, pid) {
    const k = inv?.kind,
      dueAmt = inv ? S.due(inv) / 100 : "";
    form(
      dir === "in" ? "Payment IN" : "Payment OUT",
      [
        { k: "amt", l: "Amount", t: "number", min: 0.01, req: 1, def: dueAmt },
        {
          k: "disc",
          l:
            dir === "in"
              ? "Payment In discount (given to settle)"
              : "Payment Out discount (received on settling)",
          t: "number",
          min: 0,
          def: "0",
        },
        { k: "date", l: "Date", t: "date", def: today(), req: 1 },
        { k: "method", l: "Payment method", t: "select", o: PM },
        ...(inv
          ? []
          : [
              {
                k: "party",
                l: dir === "in" ? "Received from" : "Paid to",
                t: "select",
                o: [
                  ["", "— None —"],
                  ...db.parties
                    .filter(
                      (p) =>
                        p.type === (dir === "in" ? "customer" : "supplier"),
                    )
                    .map((p) => [p.id, p.name]),
                ],
              },
            ]),
        { k: "note", l: "Notes", t: "textarea" },
      ],
      { party: pid || "" },
      (x) => {
        const a = P(x.amt),
          dc = P(x.disc);
        if (a <= 0) return "Enter an amount above 0.";
        if (inv && a + dc > S.due(inv))
          return `Amount plus discount exceeds the due ${M(S.due(inv))}.`;
        db.payments.push({
          id: uid(),
          receiptNo:
            1 + Math.max(0, ...db.payments.map((y) => y.receiptNo || 0)),
          dir,
          amt: a,
          disc: dc,
          date: x.date,
          method: x.method,
          party: inv ? inv.partyId : x.party,
          ref: inv ? inv.id : "",
          note: x.note,
        });
        if (!save()) return "Could not save.";
        S.log(
          "payment",
          `Payment ${dir === "in" ? "IN" : "OUT"} ${M(a)} recorded`,
        );
        save();
        toast("Payment recorded");
        route();
      },
    );
  }
  /* ---------- LAYOUT ---------- */
  const NAV = [
      ["/", "house", "Home"],
      ["/sales", "shopping-cart", "Sales"],
      ["/reports", "file-text", "Reports"],
      ["/more", "ellipsis", "More"],
    ],
    SIDE = [
      ["/", "house", "Home"],
      // ["/sales", "shopping-cart", "Sales"],
      ["/reports", "file-text", "Reports"],
      // ["/purchases", "shopping-bag", "Purchases"],
      // ["/parties", "users", "Parties"],
      // ["/items", "package", "Items"],
      // ["/inventory", "warehouse", "Inventory"],
      // ["/payments", "wallet", "Payments"],
      // ["/barcodes", "qr-code", "Barcodes & QR"],
      ["/settings/profile", "building-2", "Business Profile"],
      ["/team", "users", "Team"],
      ["/labels", "tag", "Labels"],
      ["/businesses", "store", "Businesses"],
    ];
  const ACT = {
    lookup: () => {
      const v = ($("#bl").value || "").trim().toLowerCase();
      if (!v) {
        toast("Enter a barcode or SKU.", 1);
        return;
      }
      const i = db.items.find(
        (x) =>
          (x.barcode || "").toLowerCase() === v ||
          (x.sku || "").toLowerCase() === v,
      );
      i ? go("/items/" + i.id) : toast("No item has this code.", 1);
    },
    out: () => logout(),
    set: () => go("/settings"),
    biz: () => go("/businesses"),
    team: () => go("/team"),
    col: () => {
      const a = $(".app");
      a.classList.toggle("col");
      localStorage.setItem("joyn:col", a.classList.contains("col") ? "1" : "0");
    },
    pin: () =>
      LIVE && window.JoynPayments && window.JoynPayments.open
        ? window.JoynPayments.open("in")
        : LIVE
          ? go("/payments")
          : formPay("in"),
    pout: () =>
      LIVE && window.JoynPayments && window.JoynPayments.open
        ? window.JoynPayments.open("out")
        : LIVE
          ? go("/payments")
          : formPay("out"),
  };
  const can = (p) => !LIVE || !window.JoynLive || JoynLive.can(p);
  const bizName = () =>
    LIVE && window.JoynLive
      ? JoynLive.bizName()
      : db.biz.businessName || db.biz.name || U.business || "My Business";
  const KN = {
    sales: "Sales",
    purchases: "Purchases",
    parties: "Parties",
    items: "Items",
    inventory: "Inventory",
    payments: "Payments",
    reports: "Reports",
    barcodes: "Barcodes & QR",
    more: "More",
    settings: "Settings",
    profile: "Business Profile",
    backup: "Cloud Backup",
    notifications: "Notifications",
    help: "Help & Legal",
    roles: "Roles",
    new: "New",
    preview: "Preview",
    team: "Team",
    labels: "Labels",
    businesses: "Businesses",
  };
  const crumbs = (path) => {
    const raw = path.split("/").filter(Boolean),
      ve =
        raw.length === 3 && (raw[1] === "view" || raw[1] === "edit")
          ? raw[1]
          : "",
      sg = ve ? [raw[0], raw[2]] : raw;
    if (!sg.length) return "";
    const nm = (x) =>
      ve && x === raw[2]
        ? ve === "edit"
          ? "Edit"
          : "Details"
        : KN[x] ||
          REPS.flatMap((g) => g[3]).find((r) => r[0] === x)?.[1] ||
          "Details";
    return `<nav class="crumb" aria-label="Breadcrumb"><a href="#/">Home</a>${sg.map((x, i) => `<span>/</span>${i === sg.length - 1 ? `<b>${esc(nm(x))}</b>` : `<a href="#/${sg.slice(0, i + 1).join("/")}">${esc(nm(x))}</a>`}`).join("")}</nav>`;
  };
  const MAIN = [
    ["/", "house", "Home"],
    ["/sales", "shopping-cart", "Sales"],
    ["/purchases", "shopping-bag", "Purchases"],
    ["/parties", "users", "Parties"],
    ["/items", "package", "Items"],
    ["/payments", "wallet", "Payments"],
    ["/reports", "file-text", "Reports"],
  ];
  /* everything that is NOT in the main bar lives in the More dropdown and in the dashboard's Quick actions tile */
  const MORED = {
    "/inventory": ["Stock levels and adjustments", "Stock"],
    "/barcodes": ["Scan and generate codes", "Stock"],
    "/labels": ["Design and print item labels", "Stock"],
    "/settings": ["Profile, team, backup and help", "Business"],
    "/team": ["Staff, roles and permissions", "Business"],
    "/businesses": ["Switch or add a business", "Business"],
  };
  const leftover = () =>
    Object.keys(MORED)
      .map((p) => SIDE.find((n) => n[0] === p))
      .filter((n) => n && can(n[0]));
  const initials = (n) =>
    (
      String(n || "U")
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0] || "")
        .join("") || "U"
    ).toUpperCase();
  const bell = (c) =>
    LIVE && window.JoynNotifications ? window.JoynNotifications.bell(c) : "";
  const bizSwitch = (v) =>
    LIVE && window.JoynBusiness
      ? JoynBusiness.switcher(v)
      : v === "tn"
        ? `<button class="ib2" aria-label="Switch business: ${esc(bizName())}" data-go="/businesses">${ic("store")}</button>`
        : `<button class="ib mb" aria-label="Business: ${esc(bizName())}" data-go="/businesses">${ic("store")}</button>`;
  function topnav(path, act) {
    const LO = leftover(),
      moreOn = LO.some((n) => path.startsWith(n[0]));
    const grp = (g) => {
      const it = LO.filter((n) => MORED[n[0]][1] === g);
      return it.length
        ? `<div class="mg"><span class="mgl">${g}</span>${it.map((n) => `<a role="menuitem" href="#${n[0]}" ${act(n[0])}><span class="mi">${ic(n[1])}</span><span class="mt"><b>${n[2]}</b><small>${MORED[n[0]][0]}</small></span></a>`).join("")}</div>`
        : "";
    };
    return `<header class="tn"><a class="tlogo" href="#/" aria-label="Joyn — home"><img src="assets/logo.png" alt="Joyn" width="71" height="30"></a>
 <nav class="tpill" aria-label="Main"><i class="ind" aria-hidden="true"></i>${MAIN.filter(
   (n) => can(n[0]),
 )
   .map((n) => `<a href="#${n[0]}" ${act(n[0])}>${n[2]}</a>`)
   .join(
     "",
   )}${LO.length ? `<div class="mw"><button type="button" class="mbtn" id="mm" aria-haspopup="true" aria-expanded="false" aria-controls="mmp" ${moreOn ? 'aria-current="page"' : ""}>More${ic("chevron-down")}</button><div class="mmp" id="mmp" role="menu" aria-label="More pages" aria-hidden="true">${grp("Stock")}${grp("Business")}</div></div>` : ""}</nav>
 <div class="tr"><button class="ib2" aria-label="Search" data-act="gsearch">${ic("search")}</button>${bizSwitch("tn")}${bell("ib2")}<div style="position:relative"><button class="avt" id="um2" aria-haspopup="menu" aria-expanded="false" aria-label="Account menu for ${esc(U.name || "User")}">${esc(initials(U.name))}</button></div></div></header>`;
  }
  function sidebar(path, act) {
    return `<aside class="side" aria-label="Sidebar"><a class="slogo" href="#/" aria-label="Joyn — home"><img src="assets/logo.png" alt="Joyn" width="71" height="30"></a>${SIDE.filter(
      (n) => can(n[0]),
    )
      .map(
        (n) =>
          `<a href="#${n[0]}" ${act(n[0])} title="${esc(n[2])}">${ic(n[1])}<span>${n[2]}</span></a>`,
      )
      .join(
        "",
      )}<button type="button" class="side-col" data-act="col" aria-label="Collapse sidebar" title="Collapse">${ic("panel-left-close")}<span>Collapse</span></button></aside>`;
  }
  function shell(inner, path, ed) {
    if (
      LIVE &&
      window.JoynLive &&
      (JoynLive.focused ? JoynLive.focused() : JoynLive.onboarding())
    )
      return inner; /* company selection + create-business are focused full-page screens: no nav, no header */
    const act = (p) =>
      (p === "/" ? path === "/" : path.startsWith(p))
        ? 'aria-current="page"'
        : "";
    const col = localStorage.getItem("joyn:col") === "1" ? " col" : "";
    return `${U.preview ? '<div class="pre">Demo mode — local sample data (localhost only). Not connected to Joyn.</div>' : ""}${db.demo ? '<div class="pre" style="background:#7c3aed">Demo data — temporary, kept only in this browser, not connected to any server</div>' : ""}<div class="app${col}">${ed ? "" : sidebar(path, act)}
 <div><div class="wrap ${ed ? "ed" : ""}">${ed ? "" : `<div class="hd hd-shell"><div style="position:relative"><button class="who" id="um" aria-haspopup="menu" aria-expanded="false" aria-label="Account menu for ${esc(U.name || "User")}"><span class="wl">Hello, <span class="uname">${esc(U.name || "User")}</span></span><span class="wa" aria-hidden="true">${esc(initials(U.name))}</span> ${ic("chevron-down")}</button></div><div class="hd-tools">${bizSwitch("hd")}${bell("ib")}<button class="ib" aria-label="Search" data-act="gsearch">${ic("search")}</button><button class="ib" aria-label="Settings" data-go="/settings">${ic("settings")}</button></div></div>`}${ed || path === "/" ? "" : crumbs(path)}<main id="main">${inner}</main></div></div></div>
 ${
   ed
     ? ""
     : `<nav class="bn" aria-label="Primary">${NAV.filter((n) => can(n[0]))
         .map((n) => `<a href="#${n[0]}" ${act(n[0])}>${ic(n[1])}${n[2]}</a>`)
         .join("")}</nav>`
 }`;
  }
  /* ---------- VIEWS ---------- */
  let TAB = "dash";
  function homeTabs(t) {
    const cur = t || TAB;
    return `<div class="seg" role="tablist"><button role="tab" id="td" aria-selected="${cur === "dash"}" data-tab="dash">${ic("layout-dashboard")}Dashboard</button><button role="tab" id="to" aria-selected="${cur === "ov"}" data-tab="ov">${ic("activity")}Overview</button></div>`;
  }
  function homeDash() {
    const dash = [
      {
        icon: "shopping-cart",
        color: "#E7F5EC",
        icColor: "#168C52",
        title: "Sale",
        desc: "Manage all your sales",
        go: "/sales",
        add: "/sales/new",
      },
      {
        icon: "shopping-bag",
        color: "#FCF0E3",
        icColor: "#D97724",
        title: "Purchase",
        desc: "Manage all your purchases",
        go: "/purchases",
        add: "/purchases/new",
      },
      {
        icon: "users",
        color: "#E8F0FE",
        icColor: "#2863C8",
        title: "Party",
        desc: "Manage all your parties",
        go: "/parties",
        add: "/parties/new",
      },
      {
        icon: "shapes",
        color: "#E5F6F7",
        icColor: "#138A9A",
        title: "Items",
        desc: "Manage your item catalogue",
        go: "/items",
        add: "/items/new",
      },
      {
        icon: "arrow-down",
        color: "#159447",
        icColor: "#FFFFFF",
        title: "Payment In",
        desc: "Record payment received",
        act: "pin",
        perm: "/payments",
        add:"/",
        cls: "fc-green",
      },
      {
        icon: "arrow-up",
        color: "#d62d13",
        icColor: "#FFFFFF",
        title: "Payment Out",
        desc: "Record payment paid out",
        act: "pout",
        perm: "/payments",
        add: "/",
        cls: "fc-red",
      },
      {
        icon: "warehouse",
        color: "#153b55",
        icColor: "#FFFFFF",
        title: "Inventory",
        desc: "Manage your inventory",
        go: "/inventory",
        // add: "/items/new",
        cls: "fc-mauve",
      },
      {
        icon: "qr-code",
        color: "#2159D8",
        icColor: "#FFFFFF",
        title: "Barcode",
        desc: "Generate barcodes & QR codes",
        go: "/barcodes",
        cls: "fc-blue",
      },
    ];
    const items = dash.filter((c) => can(c.perm || c.go));
    return `<div class="grid fgrid">${items
      .map((c) => {
        const ico = `<span class="ico" style="background:${c.color}${c.icColor ? `;color:${c.icColor}` : ""}">${ic(c.icon)}</span>`;
        return c.add
          ? `<div class="fc${c.cls ? " " + c.cls : ""}" role="link" tabindex="0" data-go="${c.go}">${ico}<span class="t"><b>${c.title}</b><small>${c.desc}</small></span><button type="button" class="fc-add" data-go="${c.add}" aria-label="Add ${esc(c.title)}">${ic("plus")}Add</button><span class="arr" aria-hidden="true">${ic("arrow-right")}</span></div>`
          : `<button type="button" class="fc${c.cls ? " " + c.cls : ""}" ${c.act ? `data-act="${c.act}"` : `data-go="${c.go}"`}>${ico}<span class="t"><b>${c.title}</b><small>${c.desc}</small></span><span class="arr" aria-hidden="true">${ic("arrow-right")}</span></button>`;
      })
      .join("")}</div>`;
  }
  function home() {
    const tabs = homeTabs(TAB);
    if (TAB === "dash") return tabs + homeDash();
    const ms = monthStart(),
      sl = db.sales.filter((x) => x.date >= ms),
      pu = db.purchases.filter((x) => x.date >= ms),
      py = db.payments.filter((x) => x.date >= ms);
    const get = sum(db.sales, (x) => S.due(x)),
      give = sum(db.purchases, (x) => S.due(x)),
      low = db.items.filter((i) => S.stock(i.id) <= i.min && i.min > 0),
      mv = {};
    sl.forEach((x) =>
      x.lines.forEach((l) => (mv[l.name] = (mv[l.name] || 0) + l.qty)),
    );
    const top = Object.entries(mv)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    const mo = [...Array(6)].map((_, i) => {
        const d = new Date();
        d.setDate(1);
        d.setMonth(d.getMonth() - 5 + i);
        const k = d.toISOString().slice(0, 7);
        return [
          d.toLocaleString(undefined, { month: "short" }),
          sum(
            db.sales.filter((x) => x.date.startsWith(k)),
            (x) => x.total,
          ),
        ];
      }),
      mx = Math.max(1, ...mo.map((m) => m[1])),
      cur = mo[5][1],
      prev = mo[4][1],
      gr = prev ? Math.round(((cur - prev) / prev) * 100) : 0;
    const st = (i, c, l, v) =>
      `<div class="card stat"><div class="ico" style="background:${c};width:44px;height:44px;border-radius:12px">${ic(i)}</div><div class="mut" style="margin-top:8px">${l}</div><b>${v}</b></div>`;
    const dt = (i, c, t, l, body) =>
      `<details class="dt"><summary><span class="ico" style="background:${c};width:38px;height:38px;border-radius:11px">${ic(i)}</span>${t}${seeIt("", l.length)}${ic("chevron-down")}</summary>${l.length ? body : '<p class="mut">Nothing to show yet.</p>'}</details>`;
    return (
      tabs +
      `<div class="hd"><h1 class="pt" style="margin:0">Business Overview</h1><span class="chip">${ic("calendar")}This Month</span></div>
 <div class="grid g2">${st("arrow-down-left", "var(--grn)", "You'll Get", M(get) + '<div class="mut" style="font-size:13px;font-weight:500">Credit Sales</div>')}${st("arrow-up-right", "var(--red)", "You'll Give", M(give) + '<div class="mut" style="font-size:13px;font-weight:500">Purchases due</div>')}</div>
 <div class="sh"><span class="n">1</span>Inventory</div><div class="card"><div class="grid g2">${st("archive", "var(--grn)", "Stock Value", M(sum(db.items, (i) => Math.round(S.stock(i.id) * i.buy))))}${st("boxes", "#6b6b76", "Total Items", db.items.length)}</div>
 ${dt("triangle-alert", "var(--red)", "Low Stock Items", low, low.map((i) => `<div class="tot"><span>${esc(i.name)}</span><b>${S.stock(i.id)} ${i.unit}</b></div>`).join(""))}${dt("trending-up", "var(--grn)", "Most Selling Items", top, top.map((t) => `<div class="tot"><span>${esc(t[0])}</span><b>${t[1]}</b></div>`).join(""))}</div>
 <div class="sh"><span class="n">2</span>Sale Overview</div><div class="card" style="text-align:center"><div style="display:flex;justify-content:space-between"><b style="font-size:20px">Monthly Sales</b><span class="mut">${mo[5][0]}</span></div><div class="mut" style="margin-top:12px">Total Sale</div><b style="font-size:32px;color:var(--grn)">${M(cur)}</b><div>${seeIt("g", (gr >= 0 ? "+" : "") + gr + "% Growth")}</div>
 <div class="bars">${mo.map((m) => `<div><i style="height:${Math.round((m[1] / mx) * 90)}px"></i>${m[0]}</div>`).join("")}</div></div>
 <div class="sh"><span class="n">3</span>Quick Stats</div><div class="grid g2">${st("shopping-cart", "#111", "Purchases", M(sum(pu, (x) => x.total)))}${st(
   "wallet",
   "var(--grn)",
   "Cash In-Hand",
   M(
     sum(
       db.payments.filter((x) => x.method === "Cash" && x.dir === "in"),
       (x) => x.amt,
     ) -
       sum(
         db.payments.filter((x) => x.method === "Cash" && x.dir === "out"),
         (x) => x.amt,
       ),
   ),
 )}</div>
 <div class="sh"><span class="n">4</span>Purchase Orders</div><div class="card"><div class="grid g2"><div class="card stat"><span class="mut">Open purchases (unpaid)</span><b>${db.purchases.filter((x) => S.due(x) > 0).length}</b></div><div class="card stat"><span class="mut">Amount due</span><b>${M(give)}</b></div></div></div>
 <div class="sh"><span class="n">5</span>Recent Transactions</div>${(() => {
   const a = [
     ...db.sales.map((x) => ["Sale", x]),
     ...db.purchases.map((x) => ["Purchase", x]),
   ]
     .sort((a, b) => b[1].created - a[1].created)
     .slice(0, 5);
   return table(
     ["Type", "Party", ">Total"],
     a.map(([t, x]) => ({
       go: `/${t.toLowerCase()}s/${x.id}`,
       c: [`${t} #${x.no}`, esc(x.partyName), M(x.total)],
     })),
     `<div class="card">${emptyS("receipt", "No transactions yet", "Create your first sale or purchase.")}</div>`,
   );
 })()}`
    );
  }
  let LQ = { q: "", st: "", f: "", t: "", n: 20 };
  function list(k) {
    const col = k === "sale" ? "sales" : "purchases",
      base = k === "sale" ? "/sales" : "/purchases",
      Ti = k === "sale" ? "Sales" : "Purchases";
    const body = () => {
      let a = db[col]
        .filter(
          (x) =>
            inRange(x.date, LQ.f, LQ.t) &&
            (!LQ.st || S.status(x) === LQ.st) &&
            `#${x.no} ${x.partyName}`
              .toLowerCase()
              .includes(LQ.q.toLowerCase()),
        )
        .sort((a, b) => b.created - a.created);
      const sh = a.slice(0, LQ.n);
      return (
        table(
          [
            "No",
            "Date",
            k === "sale" ? "Customer" : "Supplier",
            "Items",
            ">Total",
            ">Paid",
            ">Due",
            "Status",
          ],
          sh.map((x) => ({
            go: `${base}/${x.id}`,
            c: [
              `#${x.no}`,
              D(x.date),
              esc(x.partyName),
              x.lines.length,
              M(x.total),
              M(S.paid(x)),
              M(S.due(x)),
              stChip(S.status(x)),
            ],
          })),
          db[col].length
            ? emptyS("search", "No matches", "Try different filters.")
            : `<div class="card">${emptyS("receipt", `No ${Ti.toLowerCase()} yet`, `Use “New ${k === "sale" ? "Sale" : "Purchase"}” to add the first one.`)}</div>`,
        ) +
        (a.length > LQ.n
          ? `<p style="text-align:center"><button class="b" data-more>Load more (${a.length - LQ.n})</button></p>`
          : "")
      );
    };
    LB = body;
    LQ = { ...LQ, n: 20 };
    return `<div class="hd"><h1 class="pt" style="margin:0">${Ti}</h1><button class="b red" data-go="${base}/new">${ic("plus")}New ${k === "sale" ? "Sale" : "Purchase"}</button></div>
 <div class="tools"><input class="q" type="search" data-q placeholder="Search number or party" aria-label="Search" value="${esc(LQ.q)}"><select data-fs aria-label="Payment status"><option value="">All statuses</option><option>Paid</option><option>Partial</option><option>Unpaid</option></select><input type="date" data-ff aria-label="From date"><input type="date" data-ft aria-label="To date"></div><div id="list">${body()}</div>`;
  }
  let LB = () => "";
  function detail(k, id) {
    const col = k === "sale" ? "sales" : "purchases",
      x = db[col].find((i) => i.id === id);
    if (!x)
      return emptyS("search", "Not found", "This record no longer exists.");
    const c = S.calc(x.lines, x.invDisc, x.taxMode),
      pays = db.payments.filter((p) => p.ref === id);
    return `<div class="hd noprint"><button class="ib" data-go="/${col}" aria-label="Back">${ic("arrow-left")}</button><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="b" data-go="/${col}/${id}/preview">${ic("eye")}Preview</button><button class="b" data-act="print">${ic("printer")}Print</button>${S.due(x) > 0 ? `<button class="b grn" data-pay="${id}">Record payment</button>` : ""}<button class="b" data-del="${id}" data-k="${k}" aria-label="Delete">${ic("trash-2")}</button></div></div>
 <div class="card"><h1 class="pt" style="margin:0">${k === "sale" ? "Invoice" : "Purchase"} #${x.no} ${stChip(S.status(x))}</h1><p class="mut">${D(x.date)} · ${x.partyId ? `<a href="#/parties/${x.partyId}" style="text-decoration:underline">${esc(x.partyName)}</a>` : esc(x.partyName)}${x.phone ? " · " + esc(x.phone) : ""}${x.due ? " · Due " + D(x.due) : ""}</p>
 ${table(
   ["Item", ">Qty", ">Price", "Disc %", "Tax %", ">Total"],
   x.lines.map((l) => ({
     c: [
       esc(l.name) +
         (l.hsn ? `<br><small class="mut">HSN ${esc(l.hsn)}</small>` : ""),
       l.qty + " " + l.unit,
       M(l.price),
       l.disc || 0,
       l.tax || 0,
       M(S.line(l, x.taxMode).total),
     ],
   })),
 )}
 <div class="tot"><span>Subtotal</span><b>${M(c.sub)}</b></div><div class="tot"><span>Item discounts</span><b>−${M(c.ld)}</b></div><div class="tot"><span>Tax (${x.taxMode === "incl" ? "included" : "extra"})</span><b>${M(c.tax)}</b></div><div class="tot"><span>Invoice discount</span><b>−${M(x.invDisc)}</b></div><div class="tot g"><span>Total</span><span>${M(x.total)}</span></div><div class="tot"><span>Paid</span><b>${M(S.paid(x))}</b></div><div class="tot"><span>Due</span><b>${M(S.due(x))}</b></div></div>
 ${
   pays.length
     ? `<div class="sh">Payments</div>${table(
         ["Date", "Method", ">Amount"],
         pays.map((p) => ({ c: [D(p.date), p.method, M(p.amt)] })),
       )}`
     : ""
 }`;
  }
  function parties() {
    const body = () => {
      const tp = PT,
        a = db.parties.filter(
          (p) =>
            (tp === "all" || p.type === tp) &&
            (p.name + p.phone).toLowerCase().includes(PQ.toLowerCase()),
        );
      return table(
        ["Party", "Type", "Phone", ">Balance", ""],
        a.map((p) => {
          const b = S.bal(p);
          return {
            c: [
              esc(p.name),
              p.type,
              esc(p.phone || "—"),
              `<b style="color:${b > 0 ? "var(--grn)" : b < 0 ? "var(--red)" : "inherit"}">${M(Math.abs(b))}</b> <small class="mut">${b > 0 ? "to receive" : b < 0 ? "to pay" : ""}</small>`,
              `<span class="arr">${ic("chevron-right")}</span>`,
            ],
            go: `/parties/${p.id}`,
          };
        }),
        `<div class="card">${emptyS("users", "No parties", "Add customers and suppliers to start billing.")}</div>`,
      );
    };
    LB = body;
    return `<div class="hd"><h1 class="pt" style="margin:0">Parties</h1><button class="b red" data-add="party">${ic("plus")}Add Party</button></div><div class="seg" role="tablist">${[
      ["all", "All"],
      ["customer", "Customers"],
      ["supplier", "Suppliers"],
    ]
      .map(
        (t) =>
          `<button role="tab" aria-selected="${PT === t[0]}" data-pt="${t[0]}">${t[1]}</button>`,
      )
      .join(
        "",
      )}</div><div class="tools"><input class="q" type="search" data-q placeholder="Search name or phone" aria-label="Search" value="${esc(PQ)}"></div><div id="list">${body()}</div>`;
  }
  let PT = "all",
    PQ = "",
    IC = "",
    ISORT = "name";
  function items() {
    const body = () =>
      table(
        ["Item", "SKU", "Category", ">Sale", ">Buy", ">Stock", ""],
        db.items
          .filter(
            (i) =>
              (i.name + i.sku + i.barcode + (i.hsn || ""))
                .toLowerCase()
                .includes(PQ.toLowerCase()) &&
              (!IC || i.cat === IC),
          )
          .sort((a, b) =>
            ISORT === "price"
              ? b.sell - a.sell
              : ISORT === "stock"
                ? S.stock(a.id) - S.stock(b.id)
                : a.name.localeCompare(b.name),
          )
          .map((i) => ({
            c: [
              esc(i.name),
              esc(i.sku || "—"),
              esc(i.cat || "—"),
              M(i.sell),
              M(i.buy),
              `${S.stock(i.id)} ${i.unit}`,
              `<span class="arr">${ic("chevron-right")}</span>`,
            ],
            go: `/items/${i.id}`,
          })),
        `<div class="card">${emptyS("package", "No items yet", "Add products to your catalogue.")}</div>`,
      );
    LB = body;
    return `<div class="hd"><h1 class="pt" style="margin:0">Items</h1><button class="b red" data-add="item">${ic("plus")}Add Item</button></div><div class="tools"><input class="q" type="search" data-q placeholder="Search name, SKU, barcode" aria-label="Search" value="${esc(PQ)}"><select data-ic aria-label="Category"><option value="">All categories</option>${[...new Set(db.items.map((i) => i.cat).filter(Boolean))].map((c) => `<option ${c === IC ? "selected" : ""}>${esc(c)}</option>`).join("")}</select><select data-isort aria-label="Sort"><option value="name">Sort: Name</option><option value="price" ${ISORT === "price" ? "selected" : ""}>Price: high to low</option><option value="stock" ${ISORT === "stock" ? "selected" : ""}>Stock: low to high</option></select></div><div id="list">${body()}</div>`;
  }
  function inventory() {
    const body = () =>
      table(
        ["Item", ">Stock", ">Minimum", ">Value", "Status"],
        db.items
          .filter((i) => i.name.toLowerCase().includes(PQ.toLowerCase()))
          .map((i) => {
            const s = S.stock(i.id);
            return {
              c: [
                esc(i.name),
                `${s} ${i.unit}`,
                i.min,
                M(Math.round(s * i.buy)),
                s <= 0
                  ? seeIt("r", "Out of stock")
                  : s <= i.min
                    ? seeIt("o", "Low")
                    : seeIt("g", "OK"),
              ],
            };
          }),
        `<div class="card">${emptyS("warehouse", "No stock records", "Add items first.")}</div>`,
      );
    LB = body;
    return `<div class="hd"><h1 class="pt" style="margin:0">Inventory</h1><button class="b red" data-add="adj">${ic("plus")}Adjust Stock</button></div><div class="grid g2" style="margin-bottom:12px"><div class="card stat">Stock value<b>${M(sum(db.items, (i) => Math.round(S.stock(i.id) * i.buy)))}</b></div><div class="card stat">Low stock<b>${db.items.filter((i) => S.stock(i.id) <= i.min).length}</b></div></div><div class="tools"><input class="q" type="search" data-q placeholder="Search items" aria-label="Search" value="${esc(PQ)}"></div><div id="list">${body()}</div>
 <div class="sh">Stock movement history</div>${table(
   ["Date", "Item", "Reason", ">Change"],
   db.moves
     .slice()
     .reverse()
     .slice(0, 50)
     .map((m) => ({
       c: [
         D(m.date),
         esc(S.item(m.item)?.name || "—"),
         esc(m.reason),
         m.q > 0 ? "+" + m.q : m.q,
       ],
     })),
   `<div class="card">${emptyS("history", "No movements yet")}</div>`,
 )}`;
  }
  function payments() {
    return (
      `<div class="hd"><h1 class="pt" style="margin:0">Payments</h1><div style="display:flex;gap:8px"><button class="b grn" data-act="pin">IN</button><button class="b red" data-act="pout">OUT</button></div></div>` +
      table(
        ["Receipt", "Date", "Dir", "Method", "Party", ">Amount", ">Discount"],
        db.payments
          .slice()
          .sort((a, b) => b.date.localeCompare(a.date))
          .map((p) => ({
            c: [
              p.receiptNo ? "#" + p.receiptNo : "—",
              D(p.date),
              p.dir === "in" ? seeIt("g", "IN") : seeIt("r", "OUT"),
              p.method,
              esc(S.party(p.party)?.name || "—"),
              M(p.amt),
              p.disc ? M(p.disc) : "—",
            ],
          })),
        `<div class="card">${emptyS("wallet", "No payments yet", "Record money received or paid.")}</div>`,
      )
    );
  }
  function reports() {
    const q = RQ.toLowerCase();
    return `<div class="hd"><h1 class="pt" style="margin:0">Reports</h1></div><div class="tools"><input class="q" type="search" data-rq placeholder="Search reports" aria-label="Search reports" value="${esc(RQ)}"></div><div class="hero"><div class="ico">${ic("chart-column")}</div><div><b>Business Reports</b><span style="color:#bdbdc6">${repCount()} reports across ${REPS.length} categories</span></div></div><div id="rl">${repList()}</div>`;
  }
  let RQ = "";
  const repList = () =>
    REPS.map((g) => {
      const r = g[3].filter((x) =>
        (x[1] + x[2]).toLowerCase().includes(RQ.toLowerCase()),
      );
      return r.length
        ? `<section class="card rep"><header><div class="ico">${ic(g[1])}</div><div><h2>${g[0]} ${seeIt("", g[3].length)}</h2><span class="mut">${g[2]}</span></div></header>${r.map((x) => `<button class="rr" data-go="/reports/${x[0]}"><span class="t"><b>${x[1]}</b><span class="d">${x[2]}</span></span>${NA[x[0]] ? seeIt("o", "Setup required") : ""}<span class="arr">${ic("chevron-right")}</span></button>`).join("")}</section>`
        : "";
    }).join("") || emptyS("search", "No reports match");
  let RF = { f: "", t: "" };
  function report(id) {
    const def = REPS.flatMap((g) => g[3]).find((x) => x[0] === id);
    if (!def) return emptyS("search", "Unknown report");
    const r = runReport(id, RF.f, RF.t);
    return `<div class="hd noprint"><button class="ib" data-go="/reports" aria-label="Back">${ic("arrow-left")}</button><div style="display:flex;gap:8px"><button class="b" data-act="print">${ic("printer")}Print</button>${r.rows ? `<button class="b" data-csv="${id}">${ic("download")}CSV</button>` : ""}</div></div><h1 class="pt">${def[1]}</h1><div class="tools">${id === "pstmt" ? `<select data-rp aria-label="Party">${db.parties.map((p) => `<option value="${p.id}" ${p.id === (RF.party || db.parties[0]?.id) ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select>` : ""}<label>From <input type="date" data-rf="f" value="${RF.f}"></label><label>To <input type="date" data-rf="t" value="${RF.t}"></label></div>
 ${
   r.na
     ? `<div class="note">${esc(r.na)}</div>`
     : `${r.s.length ? `<div class="grid g2" style="margin-bottom:12px">${r.s.map((s) => `<div class="card stat">${s[0]}<b style="font-size:${s[1].length > 20 ? "15" : "22"}px">${s[1]}</b></div>`).join("")}</div>` : ""}${table(
         r.cols,
         r.rows.map((c) => ({ c })),
         `<div class="card">${emptyS("file-text", "No data for this report", "There are no matching transactions in the selected period.")}</div>`,
       )}`
 }`;
  }
  function barcodes() {
    return `<h1 class="pt">Barcodes &amp; QR</h1><div class="card" style="margin-bottom:14px"><b>Look up an item by code</b><p class="mut" style="margin:4px 0 8px">Type, paste or scan with a barcode reader, then press Enter.</p><div style="display:flex;gap:8px"><input id="bl" aria-label="Barcode or SKU" placeholder="Barcode or SKU" style="flex:1;padding:11px;border:1px solid var(--line);border-radius:12px"><button class="b dk" data-act="lookup">${ic("search")}Find</button></div></div><div class="card"><label class="lab" for="bi">Product</label><select id="bi" style="width:100%;padding:11px;border:1px solid var(--line);border-radius:12px"><option value="">— Custom value —</option>${db.items.map((i) => `<option value="${i.id}">${esc(i.name)}</option>`).join("")}</select>
 <label class="lab" for="bt">Code type</label><select id="bt" style="width:100%;padding:11px;border:1px solid var(--line);border-radius:12px"><option value="qr">QR code</option><option value="CODE128">Barcode (Code 128)</option><option value="EAN13">Barcode (EAN-13)</option></select>
 <label class="lab" for="bv">Value</label><input id="bv" style="width:100%;padding:11px;border:1px solid var(--line);border-radius:12px" placeholder="Text or number to encode"><div class="er" id="be" style="padding:8px 0" role="alert"></div>
 <button class="b blu" data-act="gen" style="margin:6px 0 14px">Generate</button><div class="codeview" id="cv"><span class="mut">Preview appears here</span></div><div style="display:flex;gap:8px;margin-top:12px"><button class="b" data-act="dlcode">${ic("download")}Download SVG</button><button class="b" data-act="print">${ic("printer")}Print</button></div></div>`;
  }
  function more() {
    return `<h1 class="pt">More</h1><div class="grid">${SIDE.slice(3)
      .map(
        (n) =>
          `<button class="fc" data-go="${n[0]}"><div class="ico" style="background:#111">${ic(n[1])}</div><div class="t"><b>${n[2]}</b></div><span class="arr">${ic("chevron-right")}</span></button>`,
      )
      .join(
        "",
      )}<button class="fc" data-act="out"><div class="ico" style="background:var(--red)">${ic("log-out")}</div><div class="t"><b>Log out</b></div></button></div>`;
  }
  function settings() {
    return `<h1 class="pt">Settings</h1><div class="note">Data is stored only in this browser (localStorage). It is not synced to a server or other devices until you connect a backend in <code>js/app.js → Store</code>.</div>
 <div class="card"><label class="lab" for="sb">Business name</label><input id="sb" value="${esc(bizName())}" style="width:100%;padding:11px;border:1px solid var(--line);border-radius:12px"><p><button class="b dk" data-act="sbiz">Save</button></p>
 <p class="mut">Signed in as ${esc(U.name || "")}${U.preview ? " (preview)" : ""}</p><button class="b" data-act="out">${ic("log-out")}Log out</button> <button class="b" data-act="export">${ic("download")}Export data (JSON)</button> <button class="b" data-act="wipe">${ic("trash-2")}Erase local data</button></div>`;
  }
  /* ---------- INVOICE EDITOR ---------- */
  let ED = null;
  const edTot = () => {
    const c = S.calc(ED.lines, ED.invDisc, ED.taxMode);
    return {
      ...c,
      paid:
        ED.mode === "cash" ? c.total : Math.min(ED.paid, Math.max(c.total, 0)),
    };
  };
  function editor(k) {
    if (!ED || ED.kind !== k)
      ED = {
        kind: k,
        mode: "credit",
        no: S.nextNo(k),
        date: today(),
        due: today(),
        partyId: PRE,
        oneTime: "",
        phone: S.party(PRE)?.phone || "",
        lines: [],
        invDisc: 0,
        paid: 0,
        method: "Cash",
        dirty: false,
        saving: false,
        taxMode: "excl",
        state: "",
        desc: "",
        tc: "",
      };
    PRE = "";
    const s = k === "sale",
      nm = s ? "Sale" : "Purchase",
      pn = s ? "Customer" : "Party";
    return `<div class="eh"><div class="top"><button class="ib" data-act="back" aria-label="Back">${ic("arrow-left")}</button>${s ? `<div class="pill" role="group" aria-label="Payment mode"><button data-mode="credit" aria-pressed="${ED.mode === "credit"}">Credit</button><button data-mode="cash" aria-pressed="${ED.mode === "cash"}">Cash</button></div>` : "<span></span>"}</div>
 <h1>New ${nm}</h1><div class="sub">${s ? "Invoice" : "Order"} #<span data-t="no">${ED.no}</span> • <span data-t="dt"></span></div><div class="ring" id="ring" aria-label="Completion"><span data-t="ring">0%</span></div>
 <div class="sm3"><div>Items<b data-t="n">0</b></div><div>Total<b data-t="tot">₹0</b></div><div>Due<b data-t="due">₹0</b></div></div></div>
 <div class="card" style="margin-bottom:14px"><div class="two"><div><label class="lab" for="en">${s ? "Invoice" : "Order"} No.</label><input id="en" type="number" min="1" step="1" value="${ED.no}" style="width:100%;padding:11px;border:1px solid var(--line);border-radius:12px"></div><div><label class="lab" for="ed">Date</label><input id="ed" type="date" value="${ED.date}" style="width:100%;padding:11px;border:1px solid var(--line);border-radius:12px"></div></div></div>
 <div class="card" style="margin-bottom:14px"><div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:19px">${pn} Details</b><button class="b sm" data-onetime aria-pressed="${!!ED.oneTime || ED.ot}">${ic("zap-off")}One-time</button></div><p class="mut" style="margin:4px 0 0">Tap the field to pick from saved parties</p>
 <label class="lab req" for="ep">${pn}</label><div id="pf"></div><label class="lab" for="eph">Phone Number</label><input id="eph" type="tel" data-clarity-mask="true" value="${esc(ED.phone)}" style="width:100%;padding:11px;border:1px solid var(--line);border-radius:12px">
 ${s && ED.mode === "cash" ? "" : `<label class="lab" for="edu">Due Date</label><input id="edu" type="date" value="${ED.due}" style="width:100%;padding:11px;border:1px solid var(--line);border-radius:12px">`}</div>
 <div class="card" style="padding:0;overflow:hidden;margin-bottom:14px"><div style="background:var(--soft);padding:14px 16px;font-weight:800;display:flex;gap:10px;align-items:center"><span class="ico" style="width:28px;height:28px;border-radius:50%;background:#111">${ic("check")}</span>${s ? "Billed" : "Purchased"} Items<select id="etm" aria-label="Tax mode" style="margin-left:auto;border:1px solid var(--line);border-radius:99px;padding:6px 10px;background:#fff"><option value="excl" ${ED.taxMode === "excl" ? "selected" : ""}>Excl.</option><option value="incl" ${ED.taxMode === "incl" ? "selected" : ""}>Incl.</option></select></div><div style="padding:0 16px 16px"><div id="lines"></div><button class="fbox on" data-additem style="justify-content:center;margin-top:12px;font-weight:800">${ic("circle-plus")}Add Items</button></div></div>
 <div class="card"><div class="tot"><span>Subtotal</span><b data-t="sub"></b></div><div class="tot"><span>Item discounts</span><b data-t="ld"></b></div><div class="tot"><span>Tax</span><b data-t="tx"></b></div><div class="tot"><span>Invoice discount</span><input id="eid" type="number" min="0" step="any" value="${ED.invDisc / 100 || ""}" placeholder="0" style="width:110px;padding:8px;border:1px solid var(--line);border-radius:10px;text-align:right"></div><div class="tot g"><span>Grand total</span><span data-t="gt"></span></div>
 <div class="two"><div><label class="lab" for="epd">${s ? "Amount received" : "Amount paid"}</label><input id="epd" type="number" min="0" step="any" value="${ED.paid / 100 || ""}" ${s && ED.mode === "cash" ? "readonly" : ""} style="width:100%;padding:11px;border:1px solid var(--line);border-radius:12px"></div><div><label class="lab" for="epm">Method</label><select id="epm" style="width:100%;padding:11px;border:1px solid var(--line);border-radius:12px">${PM.map((m) => `<option value="${m[0]}" ${m[0] === ED.method ? "selected" : ""}>${m[1]}</option>`).join("")}</select></div></div><div class="tot"><span>Remaining balance</span><b data-t="rem"></b></div></div>
 <details class="dt" style="margin-top:14px"><summary>Additional details</summary><label class="lab" for="exs">State of supply</label><input id="exs" data-ex="state" value="${esc(ED.state)}" style="width:100%;padding:11px;border:1px solid var(--line);border-radius:12px"><label class="lab" for="exd">Description</label><input id="exd" data-ex="desc" value="${esc(ED.desc)}" style="width:100%;padding:11px;border:1px solid var(--line);border-radius:12px"><label class="lab" for="ext">Terms &amp; conditions</label><textarea id="ext" data-ex="tc" rows="2" style="width:100%;padding:11px;border:1px solid var(--line);border-radius:12px">${esc(ED.tc)}</textarea></details>
 <div class="ab"><button class="b" data-act="savenew">Save &amp; New</button><button class="b dk" data-act="save" id="sv">${ic("check")}Save</button><button class="b mo" data-act="more" aria-haspopup="menu" aria-expanded="false" aria-label="More actions">${ic("ellipsis-vertical")}</button></div>`;
  }
  function edPaint() {
    const c = edTot(),
      s = ED.kind === "sale";
    $("[data-t=dt]").textContent = D(ED.date);
    $("[data-t=no]").textContent = ED.no;
    $("[data-t=n]").textContent = ED.lines.length;
    $("[data-t=tot]").textContent = M(c.total);
    $("[data-t=due]").textContent = M(c.total - c.paid);
    $("[data-t=sub]").textContent = M(c.sub);
    $("[data-t=ld]").textContent = "−" + M(c.ld);
    $("[data-t=tx]").textContent = M(c.tax);
    $("[data-t=gt]").textContent = M(c.total);
    $("[data-t=rem]").textContent = M(c.total - c.paid);
    const p = (ED.partyId || ED.oneTime ? 50 : 0) + (ED.lines.length ? 50 : 0);
    $("#ring").style.setProperty("--p", p);
    $("[data-t=ring]").textContent = p + "%";
    if (s && ED.mode === "cash") $("#epd").value = c.total / 100 || "";
    $("#pf").innerHTML = ED.ot
      ? `<input id="ep" placeholder="One-time ${s ? "customer" : "party"} name" value="${esc(ED.oneTime)}" style="width:100%;padding:11px;border:1px solid var(--line);border-radius:12px">`
      : `<button class="fbox ${ED.partyId ? "on" : ""}" id="ep" data-pickparty>${ic("store")}${esc(S.party(ED.partyId)?.name || "Tap to select " + (s ? "customer" : "party"))}</button>`;
    $("#lines").innerHTML = ED.lines.length
      ? ED.lines
          .map(
            (l, i) =>
              `<div class="lin"><div class="r1"><span>${esc(l.name)}</span><span>${M(S.line(l, ED.taxMode).total)}</span></div><div class="r2"><div><label for="q${i}">Qty (${l.unit})</label><input id="q${i}" type="number" step="any" min="0" data-l="${i}" data-f="qty" value="${l.qty}"></div><div><label for="p${i}">Price</label><input id="p${i}" type="number" step="any" min="0" data-l="${i}" data-f="price" value="${l.price / 100}"></div><div><label for="d${i}">Disc %</label><input id="d${i}" type="number" step="any" min="0" max="100" data-l="${i}" data-f="disc" value="${l.disc || 0}"></div><div><label for="t${i}">Tax %</label><input id="t${i}" type="number" step="any" min="0" data-l="${i}" data-f="tax" value="${l.tax || 0}"></div><button class="ib sm" data-rm="${i}" aria-label="Remove ${esc(l.name)}">${ic("trash-2")}</button></div></div>`,
          )
          .join("")
      : emptyS(
          "archive",
          "No items added yet",
          "Tap below to add your first item",
        );
    icons();
  }
  function edLines() {
    const c = edTot();
    $("[data-t=tot]").textContent = M(c.total);
    $("[data-t=n]").textContent = ED.lines.length;
    $("[data-t=due]").textContent = M(c.total - c.paid);
  }
  function pickParty() {
    const s = ED.kind === "sale",
      list = () =>
        db.parties.filter((p) => p.type === (s ? "customer" : "supplier"));
    const d = dlg(
        `<form method="dialog"><header><h3>Select ${s ? "customer" : "supplier"}</h3><button type="button" class="ib sm" data-x aria-label="Close">${ic("x")}</button></header><div class="fb"><input type="search" id="pq" placeholder="Search" aria-label="Search parties"><button type="button" class="b" style="margin-top:10px" id="pn">${ic("plus")}New party</button></div><div class="pk" id="pl"></div></form>`,
      ),
      pl = () => {
        $("#pl", d).innerHTML =
          list()
            .filter((p) =>
              p.name.toLowerCase().includes($("#pq", d).value.toLowerCase()),
            )
            .map(
              (p) =>
                `<button type="button" data-pp="${p.id}"><b>${esc(p.name)}</b><span class="mut">${esc(p.phone || "")}</span></button>`,
            )
            .join("") ||
          '<p class="mut" style="padding:12px">No parties found.</p>';
      };
    pl();
    $("#pq", d).addEventListener("input", pl);
    $("#pl", d).addEventListener("click", (e) => {
      const b = e.target.closest("[data-pp]");
      if (b) {
        const p = S.party(b.dataset.pp);
        ED.partyId = p.id;
        ED.phone = p.phone || "";
        ED.dirty = true;
        d.close();
        $("#eph").value = ED.phone;
        edPaint();
      }
    });
    $("#pn", d).addEventListener("click", () => {
      d.close();
      formParty({ type: s ? "customer" : "supplier" }, (r) => {
        ED.partyId = r.id;
        ED.phone = r.phone;
        $("#eph").value = r.phone;
        edPaint();
      });
    });
  }
  function pickItem() {
    const s = ED.kind === "sale",
      d = dlg(
        `<form method="dialog"><header><h3>Add item</h3><button type="button" class="ib sm" data-x aria-label="Close">${ic("x")}</button></header><div class="fb"><input type="search" id="iq" placeholder="Search products" aria-label="Search products"></div><div class="pk" id="il"></div></form>`,
      ),
      il = () => {
        $("#il", d).innerHTML =
          db.items
            .filter((i) =>
              (i.name + i.sku + i.barcode)
                .toLowerCase()
                .includes($("#iq", d).value.toLowerCase()),
            )
            .map(
              (i) =>
                `<button type="button" data-ip="${i.id}"><span><b>${esc(i.name)}</b><br><small class="mut">Stock ${S.stock(i.id)} ${i.unit}</small></span><b>${M(s ? i.sell : i.buy)}</b></button>`,
            )
            .join("") ||
          `<p class="mut" style="padding:12px">${db.items.length ? "No match." : "No items yet — add some in Items."}</p>`;
      };
    il();
    $("#iq", d).addEventListener("input", il);
    $("#il", d).addEventListener("click", (e) => {
      const b = e.target.closest("[data-ip]");
      if (!b) return;
      const i = S.item(b.dataset.ip),
        ex = ED.lines.find((l) => l.itemId === i.id);
      if (ex) ex.qty++;
      else
        ED.lines.push({
          itemId: i.id,
          name: i.name,
          unit: i.unit,
          qty: 1,
          price: s ? i.sell : i.buy,
          cost: i.buy,
          disc: s ? i.disc || 0 : 0,
          tax: i.tax || 0,
          hsn: i.hsn || "",
        });
      ED.dirty = true;
      d.close();
      edPaint();
    });
  }
  async function edSave(again) {
    if (ED.saving) return;
    const s = ED.kind === "sale",
      c = edTot(),
      party = S.party(ED.partyId),
      btn = $("#sv");
    ED.saving = true;
    btn.disabled = true;
    const inv = {
      kind: ED.kind,
      no: ED.no,
      date: ED.date,
      due: ED.mode === "cash" && s ? "" : ED.due,
      partyId: ED.ot ? "" : ED.partyId,
      oneTime: ED.ot ? ED.oneTime.trim() : "",
      partyName: ED.ot ? ED.oneTime.trim() : party?.name || "",
      phone: ED.phone,
      mode: ED.mode,
      lines: ED.lines.map((l) => ({ ...l })),
      invDisc: ED.invDisc,
      paid0: 0,
      taxMode: ED.taxMode,
      state: ED.state,
      desc: ED.desc,
      tc: ED.tc,
    };
    const r = S.saveInvoice(inv, c.paid, ED.method);
    ED.saving = false;
    btn.disabled = false;
    if (typeof r === "string") {
      toast(r, 1);
      return;
    }
    toast(`${s ? "Invoice" : "Purchase"} #${r.rec.no} saved`);
    const k = ED.kind;
    ED = null;
    window.onbeforeunload = null;
    go(again ? `/${k}s/new` : `/${k}s/${r.rec.id}`);
    if (again) route();
  }
  /* ---------- ROUTER ---------- */
  const RT = [
    ["/", home],
    ["/sales", () => list("sale")],
    ["/sales/new", () => editor("sale")],
    ["/sales/:id", (id) => detail("sale", id)],
    ["/purchases", () => list("purchase")],
    ["/purchases/new", () => editor("purchase")],
    ["/purchases/:id", (id) => detail("purchase", id)],
    ["/parties", parties],
    ["/items", items],
    ["/inventory", inventory],
    ["/payments", payments],
    ["/reports", reports],
    ["/reports/:id", report],
    ["/barcodes", barcodes],
    ["/more", more],
    ["/settings", settings],
  ];
  function route() {
    if (location.hash === "#/dashboard") {
      history.replaceState(null, "", "#/");
      return route();
    } /* alias: #/dashboard === #/ */
    const path = (location.hash.slice(1) || "/").replace(/\/+$/, "") || "/",
      seg = path.split("/");
    let html = null,
      ed = false;
    if (!path.endsWith("/new") && ED && ED.dirty && 0) {
    }
    if (LIVE) {
      ED = null;
      html = JoynLive.route(path);
    } else
      for (const [p, f] of RT) {
        const ps = p.split("/");
        if (ps.length !== seg.length) continue;
        let ok = 1,
          arg;
        ps.forEach((x, i) => {
          if (x[0] === ":") arg = seg[i];
          else if (x !== seg[i]) ok = 0;
        });
        if (ok) {
          ed = p.endsWith("/new");
          if (!ed) ED = null;
          html = f(arg);
          break;
        }
      }
    if (html == null) {
      html = emptyS("search", "Page not found", '<a href="#/">Go home</a>');
    }
    $("#root").innerHTML = shell(html, path, ed);
    document.title = bizName() + " — Joyn";
    icons();
    (window.JoynApp.after || []).forEach((f) => f(path));
    window.scrollTo(0, 0);
    if (ed) {
      edPaint();
      window.onbeforeunload = () => (ED && ED.dirty ? "" : undefined);
      window.onbeforeunload = ED.dirty
        ? (e) => {
            e.preventDefault();
            e.returnValue = "";
          }
        : null;
    } else window.onbeforeunload = null;
    $("#root").dataset.path = path;
  }
  const A2 = {
    print: () => print(),
    sbiz: () => {
      const v = $("#sb").value.trim();
      if (!v) {
        toast("Enter a business name.", 1);
        return;
      }
      db.biz.name = v;
      save();
      toast("Saved");
      route();
    },
    export: () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([JSON.stringify(db, null, 2)], { type: "application/json" }),
      );
      a.download = "joyn-data.json";
      a.click();
    },
    wipe: async () => {
      if (
        await ask(
          "Erase all local data in this browser? This cannot be undone.",
          "Erase",
        )
      ) {
        db = blank();
        save();
        toast("Local data erased");
        route();
      }
    },
    back: async () => {
      if (
        ED &&
        ED.dirty &&
        !(await ask(
          "Discard this unsaved " +
            (ED.kind === "sale" ? "invoice" : "order") +
            "?",
          "Discard",
        ))
      )
        return;
      ED = null;
      history.back();
    },
    save: () => edSave(false),
    savenew: () => edSave(true),
    more: () =>
      menu(
        $("[data-act=more]"),
        [
          ["eraser", "Clear items", "clr"],
          ["x", "Cancel & close", "cancel"],
        ],
        "r",
      ),
    clr: () => {
      ED.lines = [];
      edPaint();
    },
    cancel: () => A2.back(),
    gen: () => {
      const t = $("#bt").value,
        it = S.item($("#bi").value);
      let v = $("#bv").value.trim() || it?.barcode || it?.sku || "";
      if ($("#bi").value && !$("#bv").value.trim()) $("#bv").value = v;
      const er = $("#be"),
        cv = $("#cv");
      er.textContent = "";
      if (!v) {
        er.textContent =
          "Enter a value or pick a product that has a barcode/SKU.";
        return;
      }
      try {
        if (t === "qr") {
          if (!window.qrcode)
            throw Error("QR library did not load (check your connection).");
          const q = qrcode(0, "M");
          q.addData(v);
          q.make();
          cv.innerHTML = q.createSvgTag({
            cellSize: 6,
            margin: 4,
            scalable: true,
          });
        } else {
          if (!window.JsBarcode)
            throw Error(
              "Barcode library did not load (check your connection).",
            );
          cv.innerHTML = '<svg id="bsvg"></svg>';
          JsBarcode("#bsvg", v, {
            format: t,
            displayValue: true,
            lineColor: "#111",
            margin: 10,
          });
        }
      } catch (e) {
        cv.innerHTML = '<span class="mut">Preview appears here</span>';
        er.textContent =
          t === "EAN13"
            ? "EAN-13 needs 12 or 13 digits."
            : e.message || "Could not generate this code.";
      }
    },
    dlcode: () => {
      const s = $("#cv svg");
      if (!s) {
        toast("Generate a code first.", 1);
        return;
      }
      if (!s.getAttribute("xmlns"))
        s.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([s.outerHTML], { type: "image/svg+xml" }),
      );
      a.download = "code.svg";
      a.click();
    },
  };
  Object.assign(ACT, A2);
  const JA = (window.JoynApp = {
    LIVE,
    tab: () => TAB,
    homeTabs,
    homeDash,
    S,
    Store,
    form,
    dlg,
    ask,
    toast,
    table,
    ic,
    icons,
    M,
    P,
    D,
    esc,
    sum,
    go,
    route,
    save,
    seeIt,
    stChip,
    emptyS,
    inRange,
    today,
    uid,
    PM,
    TAXR,
    REPS,
    NA,
    SIDE,
    RT,
    ACT,
    formParty,
    formItem,
    formAdjust,
    formPay,
    runReport,
    bizName,
    after: [],
    MAIN,
    leftover,
    get db() {
      return db;
    },
    get U() {
      return U;
    },
    get meta() {
      return META;
    },
    preParty: (id) => {
      PRE = id;
    },
    rt: (p, f) => RT.unshift([p, f]),
    switchBiz: (id) => {
      loadBiz(id);
      go("/");
      route();
    },
    addBiz: (name) => {
      const id = "b" + uid();
      META.list.push({ id, name });
      Store.save(MK, META);
      loadBiz(id);
      go("/");
      route();
    },
  });
  let MK = "",
    META = null;
  function loadBiz(id) {
    META.cur = id;
    Store.save(MK, META);
    KEY = "joyn:v1:" + U.id + (id === "b1" ? "" : ":" + id);
    db = { ...blank(), ...(Store.load(KEY) || {}) };
    db.biz = db.biz || {};
    if (DEMO && window.JOYN_MOCK && id === "b1" && !db.seeded) {
      db.seeded = 1;
      db.demo = 1;
      JOYN_MOCK.seed(JA);
      save();
    }
  }
  const csvCell = (v) =>
    '"' +
    String(v)
      .replace(/<[^>]+>/g, "")
      .replace(/&amp;/g, "&")
      .replace(/"/g, '""') +
    '"';
  document.addEventListener("click", async (e) => {
    const t = e.target,
      g = (id) => t.closest(`[${id}]`);
    let el;
    if ((el = g("data-add"))) {
      e.stopPropagation();
      const a = el.dataset.add;
      a === "party"
        ? formParty()
        : a === "item"
          ? formItem()
          : a === "adj"
            ? formAdjust()
            : go(a);
      return;
    }
    if ((el = g("data-act"))) {
      ACT[el.dataset.act]?.();
      return;
    }
    if ((el = g("data-go"))) {
      go(el.dataset.go);
      return;
    }
    if ((el = g("data-tab"))) {
      TAB = el.dataset.tab;
      route();
      return;
    }
    if ((el = g("data-pt"))) {
      PT = el.dataset.pt;
      route();
      return;
    }
    if ((el = g("data-more"))) {
      LQ.n += 20;
      $("#list").innerHTML = LB();
      icons();
      return;
    }
    if (t.closest("#um,#um2")) {
      menu(
        t.closest("#um,#um2"),
        [
          ["building-2", "Business profile", "set"],
          ["store", "Switch business", "biz"],
          ["users", "Team", "team"],
          ["log-out", "Log out", "out"],
        ],
        "c",
      );
      return;
    }
    if ((el = g("data-pe"))) {
      formParty(S.party(el.dataset.pe));
      return;
    }
    if ((el = g("data-pd"))) {
      const p = S.party(el.dataset.pd);
      if (
        db.sales.some((x) => x.partyId === p.id) ||
        db.purchases.some((x) => x.partyId === p.id) ||
        db.payments.some((x) => x.party === p.id)
      ) {
        toast("This party has transactions and cannot be deleted.", 1);
        return;
      }
      if (await ask(`Delete ${p.name}?`)) {
        db.parties = db.parties.filter((x) => x !== p);
        S.log("party", `Party ${p.name} deleted`);
        save();
        toast("Party deleted");
        location.hash.startsWith("#/parties/") ? go("/parties") : route();
      }
      return;
    }
    if ((el = g("data-ie"))) {
      formItem(S.item(el.dataset.ie));
      return;
    }
    if ((el = g("data-id"))) {
      const i = S.item(el.dataset.id);
      if (
        [...db.sales, ...db.purchases].some((x) =>
          x.lines.some((l) => l.itemId === i.id),
        )
      ) {
        toast("This item is used in transactions and cannot be deleted.", 1);
        return;
      }
      if (await ask(`Delete ${i.name}?`)) {
        db.items = db.items.filter((x) => x !== i);
        db.moves = db.moves.filter((m) => m.item !== i.id);
        S.log("item", `Item ${i.name} deleted`);
        save();
        toast("Item deleted");
        location.hash.startsWith("#/items/") ? go("/items") : route();
      }
      return;
    }
    if ((el = g("data-pay"))) {
      const k = location.hash.includes("purchases") ? "purchase" : "sale",
        inv = db[k + "s"].find((x) => x.id === el.dataset.pay);
      formPay(k === "sale" ? "in" : "out", { ...inv, kind: k });
      return;
    }
    if ((el = g("data-del"))) {
      if (
        await ask(
          "Delete this record? Its stock movements and payments are removed too.",
        )
      ) {
        const r = S.delInvoice(el.dataset.k, el.dataset.del);
        if (r) toast(r, 1);
        else {
          toast("Deleted");
          go("/" + el.dataset.k + "s");
        }
      }
      return;
    }
    if ((el = g("data-csv"))) {
      const r = runReport(el.dataset.csv, RF.f, RF.t),
        a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob(
          [
            [r.cols.map(csvCell), ...r.rows.map((x) => x.map(csvCell))]
              .map((x) => x.join(","))
              .join("\n"),
          ],
          { type: "text/csv" },
        ),
      );
      a.download = el.dataset.csv + ".csv";
      a.click();
      return;
    }
    if (g("data-pickparty")) {
      pickParty();
      return;
    }
    if (g("data-additem")) {
      pickItem();
      return;
    }
    if ((el = g("data-rm"))) {
      ED.lines.splice(+el.dataset.rm, 1);
      ED.dirty = true;
      edPaint();
      return;
    }
    if ((el = g("data-mode"))) {
      ED.mode = el.dataset.mode;
      ED.dirty = true;
      route();
      return;
    }
    if (g("data-onetime")) {
      ED.ot = !ED.ot;
      if (ED.ot) ED.partyId = "";
      ED.dirty = true;
      edPaint();
      return;
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.id === "bl") {
      e.preventDefault();
      ACT.lookup();
      return;
    }
    if (
      (e.key === "Enter" || e.key === " ") &&
      e.target.matches("[role=link][data-go],tr[data-go]")
    ) {
      e.preventDefault();
      go(e.target.dataset.go);
    }
  });
  document.addEventListener("input", (e) => {
    const t = e.target;
    if (t.matches("[data-q]")) {
      if (location.hash.match(/sales|purchases/)) LQ.q = t.value;
      else PQ = t.value;
      LQ.n = 20;
      $("#list").innerHTML = LB();
      icons();
      return;
    }
    if (t.matches("[data-fs]")) {
      LQ.st = t.value;
      $("#list").innerHTML = LB();
      return;
    }
    if (t.matches("[data-ff]")) {
      LQ.f = t.value;
      $("#list").innerHTML = LB();
      return;
    }
    if (t.matches("[data-ft]")) {
      LQ.t = t.value;
      $("#list").innerHTML = LB();
      return;
    }
    if (t.matches("[data-rp]")) {
      RF.party = t.value;
      route();
      return;
    }
    if (t.matches("[data-isort]")) {
      ISORT = t.value;
      $("#list").innerHTML = LB();
      icons();
      return;
    }
    if (t.matches("[data-ic]")) {
      IC = t.value;
      $("#list").innerHTML = LB();
      icons();
      return;
    }
    if (t.matches("[data-rq]")) {
      RQ = t.value;
      $("#rl").innerHTML = repList();
      icons();
      return;
    }
    if (t.matches("[data-rf]")) {
      RF[t.dataset.rf] = t.value;
      route();
      return;
    }
    if (!ED || !$("#lines")) return;
    ED.dirty = true;
    if (t.dataset.l != null) {
      const l = ED.lines[+t.dataset.l],
        v = parseFloat(t.value) || 0;
      if (t.dataset.f === "price") l.price = P(t.value);
      else l[t.dataset.f] = v;
      const row = t.closest(".lin");
      $(".r1 span:last-child", row).textContent = M(
        S.line(l, ED.taxMode).total,
      );
      edPaint2();
      return;
    }
    if (t.id === "etm") {
      ED.taxMode = t.value;
      edPaint();
      return;
    }
    if (t.dataset.ex) {
      ED[t.dataset.ex] = t.value;
      return;
    }
    if (t.id === "en") {
      ED.no = parseInt(t.value) || 0;
      $("[data-t=no]").textContent = ED.no;
    }
    if (t.id === "ed") {
      ED.date = t.value;
      $("[data-t=dt]").textContent = D(ED.date);
    }
    if (t.id === "edu") ED.due = t.value;
    if (t.id === "eph") ED.phone = t.value;
    if (t.id === "ep" && ED.ot) ED.oneTime = t.value;
    if (t.id === "eid") {
      ED.invDisc = P(t.value);
      edPaint2();
    }
    if (t.id === "epd") {
      ED.paid = P(t.value);
      edPaint2();
    }
    if (t.id === "epm") ED.method = t.value;
  });
  function edPaint2() {
    const c = edTot();
    ["sub", "ld", "gt", "rem", "tot", "due", "n"].forEach((k) => {});
    $("[data-t=sub]").textContent = M(c.sub);
    $("[data-t=ld]").textContent = "−" + M(c.ld);
    $("[data-t=tx]").textContent = M(c.tax);
    $("[data-t=gt]").textContent = M(c.total);
    $("[data-t=rem]").textContent = M(c.total - c.paid);
    edLines();
    if (ED.mode === "cash" && ED.kind === "sale")
      $("#epd").value = c.total / 100 || "";
  }
  document.addEventListener("change", (e) => {
    if (e.target.id === "epm" && ED) ED.method = e.target.value;
  });
  /* ---------- BOOT ---------- */
  (async () => {
    await new Promise((r) =>
      document.readyState === "loading"
        ? document.addEventListener("DOMContentLoaded", r)
        : r(),
    );
    /* deferred scripts run in order, but this one starts before live.js/business.js have executed: if the session check answered first, JoynLive was undefined (race present in the original). Wait for them (max 10 s; the start-up watchdog in app.html reports a failure). */
    if (!DEMO)
      for (let i = 0; i < 400 && !(window.JoynLive && window.JoynBusiness); i++)
        await new Promise((r) => setTimeout(r, 25));
    let u;
    if (DEMO) {
      await new Promise((res) => {
        const sc = document.createElement("script");
        sc.src = "js/data/mock.js?v=7";
        sc.onload = res;
        sc.onerror = res;
        document.head.append(sc);
      });
      u = {
        id: "demo",
        name: "Demo User",
        business: "Demo Business",
        preview: true,
      };
    } else
      u =
        await JoynAuth.session(); /* LIVE: the server decides whether the session is valid */
    if (!u) {
      location.replace(
        "login.html" + (JoynAuth.session.expired ? "#expired" : ""),
      );
      return;
    }
    if (u.gate) {
      $("#root").innerHTML =
        `<div class="card gate"><h1 class="pt">Can't verify your session</h1><p>${JoynAuth.gateMessage(u.gate)}</p><button class="b dk" onclick="location.reload()">Try again</button> <a class="b" href="login.html">Sign in</a></div>`;
      return;
    }
    if (DEMO) {
      U = u;
      MK = "joyn:v1:meta:" + U.id;
      META = Store.load(MK) || {
        list: [{ id: "b1", name: U.business || "My Business" }],
        cur: "b1",
      };
      loadBiz(META.cur);
    } else {
      U = {
        id: u.user.id,
        name: u.user.fullName || "User",
        phone: u.user.phoneNumber || "",
      };
      db = blank();
      JoynLive.init(u.businesses);
    }
    addEventListener("hashchange", route);
    addEventListener("load", icons);
    route();
    /* tab regains focus: re-ask the server. Only a definite 401 signs out; business access/permission changes are applied. */
    if (!DEMO)
      document.addEventListener("visibilitychange", async () => {
        if (document.visibilityState !== "visible") return;
        const x = await JoynAuth.session();
        if (x === null) location.replace("login.html#expired");
        else if (x && x.businesses) JoynLive.apply(x.businesses);
      });
  })();
})();
