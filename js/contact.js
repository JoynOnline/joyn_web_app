/* JOYN standalone contact page. Uses the same fields and API contract as the former contact form popup. */
(() => {
  const C = window.JOYN || {},
    f = document.querySelector("#cf");
  if (!f) return;
  const EP = String(C.CONTACT_ENDPOINT || "").trim(),
    status = document.querySelector("#cf-status"),
    btn = document.querySelector("#cf-go"),
    msg = f.elements.message,
    count = document.querySelector("#cf-count");
  const clean = (v) =>
      String(v || "")
        .trim()
        .replace(/[ \t]+/g, " "),
    F = (n) => f.elements[n],
    err = (n) => document.querySelector("#cf-" + n + "-e");
  const rules = {
    name: () => {
      const v = clean(F("name").value);
      return !v
        ? "Enter your name."
        : v.length < 2
          ? "Your name needs at least 2 characters."
          : v.length > 80
            ? "Keep your name under 80 characters."
            : "";
    },
    phone: () =>
      /^[6-9]\d{9}$/.test(F("phone").value.replace(/\D/g, ""))
        ? ""
        : "Enter a valid 10-digit Indian mobile number.",
    email: () => {
      const v = clean(F("email").value),
        need = F("pref").value === "email";
      return !v && need
        ? "Add your email so we can reply by email."
        : !v
          ? ""
          : /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(v)
            ? ""
            : "Enter a valid email address.";
    },
    businessName: () =>
      clean(F("businessName").value).length > 100
        ? "Keep the business name under 100 characters."
        : "",
    topic: () => (F("topic").value ? "" : "Choose a topic."),
    message: () => {
      const v = clean(F("message").value);
      return !v
        ? "Tell us a little about what you need."
        : v.length < 10
          ? "Add a little more detail (at least 10 characters)."
          : v.length > 1000
            ? "Keep your message under 1000 characters."
            : "";
    },
    consent: () =>
      F("consent").checked
        ? ""
        : "Please agree so we can contact you about your enquiry.",
  };
  const check = (n) => {
    const m = rules[n](),
      el = F(n),
      e = err(n);
    if (el) el.setAttribute("aria-invalid", m ? "true" : "false");
    if (e) e.textContent = m;
    return !m;
  };
  ["name", "phone", "email", "businessName", "topic", "message"].forEach(
    (n) => {
      const el = F(n);
      el.addEventListener("blur", () => {
        if (el.value || el.getAttribute("aria-invalid") === "true") check(n);
      });
      el.addEventListener("input", () => {
        if (el.getAttribute("aria-invalid") === "true") check(n);
        if (n === "message") count.textContent = el.value.length + " / 1000";
      });
    },
  );
  f.addEventListener("change", (e) => {
    if (e.target.name === "pref") check("email");
    if (e.target.name === "consent") check("consent");
  });
  F("phone").addEventListener("input", (e) => {
    e.target.value = e.target.value.replace(/\D/g, "").slice(0, 10);
  });
  const show = (type, text) => {
    status.hidden = false;
    status.dataset.t = type;
    status.textContent = text;
  };
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    status.hidden = true;
    const order = [
        "name",
        "phone",
        "email",
        "businessName",
        "topic",
        "message",
        "consent",
      ],
      bad = order.find((n) => !check(n));
    if (bad) {
      F(bad).focus();
      return;
    }
    if (F("website").value) {
      show("ok", "Thank you. We will be in touch.");
      return;
    }
    if (!EP) {
      show(
        "err",
        "Online messages are not switched on yet. Please email us instead.",
      );
      return;
    }
    const d = F("phone").value.replace(/\D/g, ""),
      payload = {
        topic: F("topic").value,
        name: clean(F("name").value),
        phone: "+91" + d,
        email: clean(F("email").value) || null,
        businessName: clean(F("businessName").value) || null,
        businessType: F("businessType").value || null,
        message: clean(F("message").value),
        preferredContact: F("pref").value || "call",
        consent: true,
        source: "website",
        page: location.pathname,
        referrer: document.referrer || null,
        utm: {},
        submittedAt: new Date().toISOString(),
      };
    btn.disabled = true;
    btn.classList.add("loading");
    const ac = new AbortController(),
      timer = setTimeout(() => ac.abort(), 15000);
    try {
      const r = await fetch(EP, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(payload),
        signal: ac.signal,
      });
      let j = null;
      try {
        j = await r.json();
      } catch (_) {}
      if (!r.ok || (j && j.success === false))
        throw new Error(
          r.status === 429
            ? "Too many messages in a short time. Please wait a minute."
            : "The server could not accept your message. Please try again.",
        );
      f.reset();
      count.textContent = "0 / 1000";
      document
        .querySelectorAll("[aria-invalid]")
        .forEach((x) => x.removeAttribute("aria-invalid"));
      show("ok", "Message sent. Thank you for getting in touch.");
      status.scrollIntoView({ block: "nearest", behavior: "smooth" });
    } catch (x) {
      show(
        "err",
        x.name === "AbortError"
          ? "The server took too long to respond. Please try again."
          : x.message || "We could not reach the server. Please try again.",
      );
    } finally {
      clearTimeout(timer);
      btn.disabled = false;
      btn.classList.remove("loading");
    }
  });
})();
