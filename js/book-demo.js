
(function () {
  const C= window.JOYN||{}
  // SETTINGS
  const FORM_URL = `${C.API_BASE_URL}/forms/demo `;
  const DELAY_MS = 3000;          // 5000 = 5 seconds
  const SHOW_EVERY_VISIT = true;  // false = stop showing it once the visitor has closed it

  const popup = document.getElementById("joynPopup");
  if (!popup) return;

  const form = document.getElementById("joynForm");
  const mobile = document.getElementById("joynMobile");
  const submit = document.getElementById("joynSubmit");
  const error = document.getElementById("joynError");
  const success = document.getElementById("joynSuccess");
  const submitText = submit.textContent;
  let oldOverflow = "";

  
  function remember(key) {
    try { localStorage.setItem(key, "yes"); } catch (e) {}
  }
  function remembered(key) {
    try { return localStorage.getItem(key) === "yes"; } catch (e) { return false; }
  }

  function openPopup() {
    if (popup.open) return;
    oldOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden"; // stop the page behind scrolling
    popup.showModal();
  }

  document.getElementById("joynClose").addEventListener("click", function () { popup.close(); });

  // Runs for the X and the Esc key
  popup.addEventListener("close", function () {
    document.documentElement.style.overflow = oldOverflow;
    remember("joynPopupClosed");
  });

  // The header button jumps to the form
   const headerButton = document.getElementById("joynHeaderButton");
  if (headerButton) {
    headerButton.addEventListener("click", function () {
      if (!form.hidden) mobile.focus();
    });
  }

  // Keep only the 10 digits, even if +91 or a leading 0 is pasted
  mobile.addEventListener("input", function () {
    let digits = mobile.value.replace(/\D/g, "");
    if (digits.length > 10) digits = digits.replace(/^(0091|91|0)/, "");
    mobile.value = digits.slice(0, 10);
  });

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    error.hidden = true;
    submit.disabled = true;
    submit.textContent = "Sending...";

    try {
      if (!FORM_URL) throw new Error("Set FORM_URL in book-demo.js to receive form details.");
      const response = await fetch(FORM_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(form)))
      });
      if (!response.ok) throw new Error("Form service returned " + response.status);

      remember("joynDemoBooked");
      form.hidden = true;
      success.hidden = false;
      success.focus();
    } catch (problem) {
      console.error("JOYN popup:", problem);
      error.textContent = "Sorry, your request was not sent. Please try again.";
      error.hidden = false;
    } finally {
      submit.disabled = false;
      submit.textContent = submitText;
    }
  });

  // Never shown again in this browser after a demo is booked
  const skip = remembered("joynDemoBooked") || (!SHOW_EVERY_VISIT && remembered("joynPopupClosed"));
  if (!skip) setTimeout(openPopup, DELAY_MS);
})();