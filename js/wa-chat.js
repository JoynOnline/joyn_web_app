/* ============================================================================
   JOYN — WhatsApp support chat (web version of the app's WhatsAppFloatingButton / WhatsApp chat popup)
   Same behaviour as the Android app:
     - floating WhatsApp button -> chat popup "JOYN Support · Online | Replies on WhatsApp"
     - the visitor types a message (or picks a topic) -> WhatsApp opens to the JOYN support number
       with "Hi JOYN Support, I need help with: <message>" already filled in
     - empty message -> "Hi JOYN Support, I need assistance with the JOYN app."
   The conversation then continues in WhatsApp, with the same team/bot that answers the app's chats.
   Settings (js/config.js): WHATSAPP_SUPPORT_NUMBER, WHATSAPP_CHAT (on/off), WHATSAPP_CHAT_HINT.
   Add to any page with ONE line:  <script src="js/wa-chat.js?v=..." defer></script>  (after js/config.js).
   It loads css/wa-chat.css itself. Pushes dataLayer {event:'whatsapp_chat', chat_source, chat_topic}.
   ========================================================================== */
(() => {
  "use strict";
  if (window.__joynWaChat) return;
  window.__joynWaChat = 1;
  const C = window.JOYN || {};
  if (C.WHATSAPP_CHAT === false) return;
  const NUM = String(C.WHATSAPP_SUPPORT_NUMBER || "918384061755").replace(
    /\D/g,
    "",
  ); /* same number as the mobile app */
  if (!/^\d{10,15}$/.test(NUM)) return;
  const IN_APP =
    /(^|\/)app\.html$/.test(location.pathname) ||
    !!document.querySelector(".bn,.side");
  const PREFIX = "Hi JOYN Support, I need help with: ";
  const DEFAULT_MSG = "Hi JOYN Support, I need assistance with the JOYN app.";
  const TOPICS = IN_APP
    ? [
        "Billing & invoices",
        "Stock & inventory",
        "Payments & UPI",
        "Team & staff access",
        "Printer / barcode setup",
      ]
    : [
        "Getting started",
        "Pricing & plans",
        "Billing & GST invoices",
        "Stock & inventory",
        "Mobile app download",
      ];
  const me = (document.currentScript && document.currentScript.src) || "";
  const base = me ? me.replace(/js\/wa-chat\.js.*$/, "") : "";

  /* stylesheet */
  if (!document.querySelector("link[data-wac]")) {
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = base + "css/wa-chat.css?v=20261207";
    l.dataset.wac = "";
    document.head.appendChild(l);
  }

  const svg = (d, vb) =>
    `<svg viewBox="${vb || "0 0 24 24"}" aria-hidden="true">${d}</svg>`;
  const WA_ICON = svg(
    '<path fill="currentColor" d="M16.04 3C9.4 3 4.02 8.37 4.02 15c0 2.12.55 4.18 1.6 6L4 28l7.2-1.6a12 12 0 0 0 4.84 1.03h.01C22.68 27.43 28 22.06 28 15.43 28 8.8 22.68 3 16.04 3Zm0 22.4h-.01a9.96 9.96 0 0 1-5.07-1.39l-.36-.21-4.27.95.97-4.16-.24-.38a9.9 9.9 0 0 1-1.53-5.28c0-5.5 4.49-9.98 10.02-9.98 5.52 0 9.97 4.6 9.97 10.1 0 5.5-4.47 10.35-9.48 10.35Zm5.47-7.48c-.3-.15-1.77-.87-2.04-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.14-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.7.63.71.23 1.36.2 1.87.12.57-.08 1.77-.72 2.02-1.42.25-.7.25-1.3.17-1.42-.07-.13-.27-.2-.57-.35Z"/>',
    "0 0 32 32",
  );
  const X_ICON = svg(
    '<path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  );
  const SEND_ICON = svg(
    '<path fill="currentColor" d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12.6 2-12.6 2z"/>',
  );
  const LOCK_ICON = svg(
    '<path fill="currentColor" d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5Zm-3 8V7a3 3 0 1 1 6 0v3H9Z"/>',
  );
  const esc = (s) =>
    String(s).replace(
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
  const now = () =>
    new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const logo = C.WHATSAPP_CHAT_AVATAR || base + "assets/fav.png";

  const root = document.createElement("div");
  root.className = "wac";
  root.setAttribute("data-nosnippet", "");
  root.innerHTML = `
 <div class="wac-hint" id="wac-hint" role="status" hidden><span>Need help? Chat with us on WhatsApp</span><button type="button" aria-label="Dismiss">${X_ICON}</button></div>
 <section class="wac-pop" id="wac-pop" role="dialog" aria-modal="false" aria-labelledby="wac-t" aria-hidden="true">
  <header class="wac-hd">
   <span class="wac-av"><img src="${esc(logo)}" alt="" width="30" height="30"></span>
   <span class="wac-ttl"><b id="wac-t">JOYN Support</b><span>Online | Replies on WhatsApp</span></span>
   <button type="button" class="wac-close" aria-label="Close chat">${X_ICON}</button>
  </header>
  <div class="wac-body" id="wac-body" aria-live="polite"><span class="wac-day">Today</span></div>
  <form class="wac-ft" novalidate>
   <label for="wac-in" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">Your message</label>
   <textarea id="wac-in" rows="1" maxlength="700" placeholder="Type a message..." enterkeyhint="send"></textarea>
   <button type="submit" class="wac-send" aria-label="Send on WhatsApp">${SEND_ICON}</button>
  </form>
  <p class="wac-note">${LOCK_ICON} Your chat continues on WhatsApp</p>
 </section>
 <button type="button" class="wac-fab" aria-label="Chat with JOYN Support on WhatsApp" aria-expanded="false" aria-controls="wac-pop">
  <span class="wac-logo">${WA_ICON}</span><span class="wac-x">${X_ICON}</span><span class="wac-dot" aria-hidden="true"></span>
 </button>`;
  const mount = () => {
    document.body.appendChild(root);
    init();
  };
  document.body
    ? mount()
    : document.addEventListener("DOMContentLoaded", mount);

  function init() {
    const $ = (s) => root.querySelector(s),
      fab = $(".wac-fab"),
      pop = $("#wac-pop"),
      body = $("#wac-body"),
      form = $(".wac-ft"),
      inp = $("#wac-in"),
      hint = $("#wac-hint");
    let greeted = false,
      lastFocus = null;
    const ss = (k, v) => {
      try {
        return v === undefined
          ? sessionStorage.getItem(k)
          : sessionStorage.setItem(k, v);
      } catch (e) {
        return null;
      }
    };
    if (ss("joyn-wac-seen")) root.classList.add("seen");

    const scroll = () => {
      body.scrollTop = body.scrollHeight;
    };
    const bubble = (html, who) => {
      const d = document.createElement("div");
      d.className = "wac-msg " + (who === "me" ? "wac-me" : "wac-bot");
      d.innerHTML = html + `<time>${now()}</time>`;
      body.appendChild(d);
      scroll();
      return d;
    };
    const typing = (ms) =>
      new Promise((r) => {
        const t = document.createElement("div");
        t.className = "wac-typing";
        t.setAttribute("aria-label", "JOYN Support is typing");
        t.innerHTML = "<i></i><i></i><i></i>";
        body.appendChild(t);
        scroll();
        setTimeout(
          () => {
            t.remove();
            r();
          },
          matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : ms,
        );
      });
    function chips() {
      const w = document.createElement("div");
      w.className = "wac-chips";
      TOPICS.forEach((t) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "wac-chip";
        b.textContent = t;
        b.onclick = () => send(t, t);
        w.appendChild(b);
      });
      const s = document.createElement("button");
      s.type = "button";
      s.className = "wac-chip wac-chip--wa";
      s.textContent = "Talk to Support Team";
      s.onclick = () => send("", "Talk to Support Team");
      w.appendChild(s);
      body.appendChild(w);
      scroll();
    }
    async function greet() {
      if (greeted) return;
      greeted = true;
      await typing(650);
      bubble("Hi there 👋 Welcome to <b>JOYN</b>.");
      await typing(700);
      bubble(
        IN_APP
          ? "How can we help you with the app today? Pick a topic or type your question — we'll reply on WhatsApp."
          : "How can we help you today? Pick a topic or type your question — our team replies on WhatsApp.",
      );
      chips();
    }

    function waUrl(text) {
      return "https://wa.me/" + NUM + "?text=" + encodeURIComponent(text);
    }
    function send(text, topic) {
      text = String(text || "").trim();
      const msg = text ? PREFIX + text : DEFAULT_MSG;
      bubble(esc(text || "Talk to Support Team"), "me");
      try {
        window.dataLayer = window.dataLayer || [];

        window.dataLayer.push({
          event: "whatsapp_click",
          topic: topic || "custom_message",
          chat_source: IN_APP ? "web_app" : "website",
          page_path: location.pathname,
        });
      } catch (e) {}
      const url = waUrl(msg);
      window.open(url, "_blank", "noopener");
      setTimeout(
        () =>
          bubble(
            `Opening WhatsApp… Your message is ready to send there.<br>Didn't open? <a href="${esc(url)}" target="_blank" rel="noopener">Open WhatsApp</a>`,
          ),
        350,
      );
      inp.value = "";
      grow();
    }

    function open() {
      if (root.classList.contains("open")) return;
      lastFocus = document.activeElement;
      root.classList.add("open", "seen");
      ss("joyn-wac-seen", "1");
      hideHint(true);
      fab.setAttribute("aria-expanded", "true");
      pop.setAttribute("aria-hidden", "false");
      pop.removeAttribute("inert");
      greet();
      setTimeout(() => {
        if (matchMedia("(hover:hover)").matches)
          inp.focus({ preventScroll: true });
      }, 300);
    }
    function close() {
      if (!root.classList.contains("open")) return;
      root.classList.remove("open");
      fab.setAttribute("aria-expanded", "false");
      pop.setAttribute("aria-hidden", "true");
      pop.setAttribute("inert", "");
      if (lastFocus && root.contains(lastFocus)) fab.focus();
    }
    pop.setAttribute("inert", "");
    fab.addEventListener("click", () =>
      root.classList.contains("open") ? close() : open(),
    );
    $(".wac-close").addEventListener("click", () => {
      close();
      fab.focus();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && root.classList.contains("open")) {
        close();
        fab.focus();
      }
    });
    document.addEventListener("pointerdown", (e) => {
      if (root.classList.contains("open") && !root.contains(e.target)) close();
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      send(inp.value, "");
    });
    inp.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        send(inp.value, "");
      }
    });
    const grow = () => {
      inp.style.height = "44px";
      inp.style.height = Math.min(inp.scrollHeight, 110) + "px";
    };
    inp.addEventListener("input", grow);
    /* other site buttons can open the chat: <a href="#" data-whatsapp-open>Chat on WhatsApp</a> */
    document.addEventListener("click", (e) => {
      const t = e.target.closest && e.target.closest("[data-whatsapp-open]");
      if (t) {
        e.preventDefault();
        open();
      }
    });

    /* gentle hint on the website (not inside the app): once per session, after 12 s, never on top of an open chat */
    function hideHint(forever) {
      hint.classList.remove("show");
      setTimeout(() => (hint.hidden = true), 300);
      if (forever) ss("joyn-wac-hint", "1");
    }
    hint.querySelector("button").addEventListener("click", (e) => {
      e.stopPropagation();
      hideHint(true);
    });
    hint.addEventListener("click", open);
    if (!IN_APP && C.WHATSAPP_CHAT_HINT !== false && !ss("joyn-wac-hint"))
      setTimeout(() => {
        if (root.classList.contains("open") || ss("joyn-wac-hint")) return;
        hint.hidden = false;
        requestAnimationFrame(() => hint.classList.add("show"));
        setTimeout(() => hideHint(false), 9000);
      }, 12000);

    /* stay above bottom bars (the app's bottom menu, sticky Save bars, cookie bars…): measure what sits under the button */
    let lastOff = -1;
    function lift() {
      const x = innerWidth - 40,
        y = innerHeight - 30;
      let off = 0;
      const els = document.elementsFromPoint
        ? document.elementsFromPoint(x, y)
        : [];
      for (const el of els) {
        if (
          root.contains(el) ||
          el === document.body ||
          el === document.documentElement
        )
          continue;
        let n = el;
        while (n && n !== document.body) {
          const cs = getComputedStyle(n);
          if (cs.position === "fixed" || cs.position === "sticky") {
            const r = n.getBoundingClientRect();
            if (
              r.height < innerHeight * 0.4 &&
              r.bottom >= innerHeight - 48 &&
              r.top > innerHeight * 0.5
            )
              off = Math.max(off, innerHeight - r.top - 8);
            break;
          }
          n = n.parentElement;
        }
      }
      off = Math.round(off);
      if (off !== lastOff) {
        lastOff = off;
        root.style.setProperty("--off", off ? off + "px" : "0px");
      }
    }
    lift();
    addEventListener("resize", lift, { passive: true });
    setInterval(() => {
      if (!document.hidden) lift();
    }, 1200);
    window.JoynChat = { open, close };
  }
})();
