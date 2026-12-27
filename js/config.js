/* Central configuration — edit these before launch */
window.JOYN={
  /* Hero background video. Temporary Pexels clip (free licence) — replace with your own file/URL, e.g. "assets/hero.mp4".
     Source: https://www.pexels.com/video/starting-up-a-small-business-7279475/  (by Anastasia Shuraeva) */
  HERO_VIDEO_URL:"assets/hero_video.mp4",
  HERO_POSTER_URL:"https://images.pexels.com/videos/7279475/achievement-adult-analytics-appoint-7279475.jpeg?auto=compress&w=1600&h=900&dpr=1",
  APP_SCREENSHOT_URL:"",      // optional app screenshot placed inside the hero dashboard preview, e.g. "assets/screen-dashboard.png"
  DASH_SCREENSHOT_URL:"",     // same as above (kept for compatibility)

  /* PRODUCTION API (JOYN Web Developer Guide). Phone OTP login + business selection + dashboard data. See docs/PHASE1-REPORT.md.
     Never put database or server credentials, keys or secrets in this file — it is public. */
  API_BASE_URL: location.hostname === "uat.joynonline.in"
    ? "https://uat.server.joynonline.in/api/v1"
    : "https://api.joynonline.in/api/v1",
  //   API_BASE_URL:"http://localhost:3002/api/v1",
  TOKEN_STORAGE:"session",         // "session" (tab lifetime, safer) | "local" (survives closing the browser; readable by any script on the page)
  API_TIMEOUT_MS:15000,
  BACKEND_V11:false,               // set true ONLY after backend-v11 is deployed: full item edit, idempotent item/party creates, tenant-scoped writes
  ENDPOINTS:{                      // verified in backend source: lists/creates live under /orders
    sales:["/sales/orders"],
    purchases:["/purchases/orders"]
  },
  /* Purchase module: operations the backend source does NOT provide yet. Keep false until the server route exists, then set true.
     Details and exact contracts: docs/PURCHASE-BACKEND-REQUIREMENTS.md. The screens are complete either way; while false they say plainly that the server cannot do it. */
  PURCHASE_API:{
    update:true,          // PUT    /purchases/orders/:id       (edit; server must reverse + re-apply stock and supplier balance)
    remove:true,          // DELETE /purchases/orders/:id       (delete; server must reverse stock + supplier balance)
    paidOnPurchase:true,  // server stores paidAmount on the purchase. When true the web stops creating a separate Payment OUT for the paid amount
    extraFields:true,     // server stores paymentType, stateOfSupply, description, termsAndConditions, taxMode, partyPhone, paidAmount
    customOrderNo:true,   // server honours a client-supplied orderNo on POST
    attachments:false,     // POST /purchases/orders/:id/attachments (multipart)
    pdf:false,             // GET  /purchases/orders/:id/pdf
    shareLink:false,       // GET  /purchases/orders/:id/whatsapp-share
    serverFilters:false    // GET  /purchases/orders?search=&from=&to=&page=&limit=
  },
  ONBOARDING:{                     // first-time user registration = POST /business (the only documented registration call)
    emailField:""                  // UNVERIFIED: the guide's POST /business body has no email. Set to the real field name (e.g. "email") once the backend confirms it accepts one; "" = email is validated but NOT sent.
  },
  /* Create New Business (POST /business). ONLY these three body fields are verified (Web Developer Guide + the shipped onboarding code).
     The Android app's data model also has businessType, businessCategory, gstNumber, phone2, email, website, address, city, state, pincode, country,
     but nothing in the guide or this site proves POST /business ACCEPTS them. Add a key here ONLY after the backend owner confirms it:
     the form then enables that field, validates it, sends it, and after creation reports whether the server actually stored it. */
  BUSINESS_CREATE:{
    sendFields:["businessName","ownerName","phone1","email"]   // email confirmed: the backend stores business_profile.email (Dec 2026)
  },
  PHONE_COUNTRY_CODE:"+91",
  PHONE_LENGTH:10,
  OTP_LENGTH:4,                    // UI assumption — the guide's example uses 6 digits
  OTP_RESEND_SECONDS:30,           // UI hint only; the server's own limits (429 / Retry-After) always win
  DASHBOARD_URL:"app.html",
  DEMO_MODE:false,                 // local sample data for UI development. Works ONLY on localhost/127.0.0.1 — ignored on any deployed host.
  /* ---- Marketing website (about / contact / faq pages). All optional: leave "" until verified. ---- */
  SUPPORT_EMAIL:"",               // PLACEHOLDER – ADD VERIFIED SUPPORT EMAIL. Shown in the footer, FAQ and Contact page when set, e.g. "support@yourdomain.com"
  SUPPORT_PHONE:"",               // PLACEHOLDER – ADD VERIFIED PRIMARY PHONE. Shown as a tap-to-call link in the footer, e.g. "+91 98765 43210"
  // WhatsApp support chat (floating button on index.html + app.html, same as the mobile app). Number in international format, digits only.
  WHATSAPP_SUPPORT_NUMBER:"918384061755", // from the JOYN Android app (JOYN Support)
  WHATSAPP_CHAT:true,             // false = hide the chat button everywhere
  WHATSAPP_CHAT_HINT:true,        // "Need help? Chat with us on WhatsApp" bubble on the website (once per visit, after 12 s)
  COMPANY_ADDRESS:"",
  SUPPORT_HOURS:"",               // OPTIONAL – e.g. "Mon–Sat, 10 am – 7 pm". Shown in the footer and contact form when set.             // PLACEHOLDER – ADD VERIFIED COMPANY ADDRESS (one line). Footer shows it and links it to Google Maps.
  BUSINESS_HOURS:"",              // OPTIONAL – e.g. "Mon–Sat, 10:00 AM – 6:00 PM IST". Leave "" to hide.
  /* ---- Download popup (homepage hero button). Leave "" until the official listing exists: the button then shows as "Coming soon". ---- */
  APP_STORE_URL:"",               // PLACEHOLDER – ADD OFFICIAL JOYN iOS LISTING (https://apps.apple.com/…)
  PLAY_STORE_URL:"https://play.google.com/store/apps/details?id=com.joynonline.app&referrer=utm_source%3Dyoutube%26utm_medium%3Dchannel_link%26utm_campaign%3Dyoutube_channel",              // PLACEHOLDER – ADD OFFICIAL JOYN ANDROID LISTING (https://play.google.com/store/apps/details?id=…)
  APP_DOWNLOAD_QR_URL:"https://play.google.com/store/apps/details?id=com.joynonline.app&referrer=utm_source%3Dyoutube%26utm_medium%3Dchannel_link%26utm_campaign%3Dyoutube_channel",         // PLACEHOLDER – where the QR code in the "Download the App" popup points (e.g. a smart link that sends Android to Play and iPhone to the App Store).
                                  //   Leave "" and the popup shows a neutral "QR code coming soon" box instead of a code. Must be an https:// URL.

  /* ---- Black & white redesign (Dec 2026): brand assets + hero device previews ----
     Replace the two preview paths with your real dashboard screenshots — nothing else needs to change.
     Recommended sizes: desktop 1440×1000 (laptop screen ~3:2), mobile 640×1330 (phone screen ~1:2). PNG/WebP/JPG. Empty = neutral placeholder. */
  LOGO_URL:"assets/logo.png",     // black JOYN wordmark used in the header, auth pages and popup
  DASHBOARD_PREVIEW_DESKTOP:"assets/dashboard-webapp.jpeg",   // e.g. "assets/dashboard-desktop.webp" – shown inside the laptop mockup (hero + mobile hero)
  DASHBOARD_PREVIEW_MOBILE:"assets/dashboard-mobile.jpeg",    // e.g. "assets/dashboard-mobile.webp"  – shown inside the phone mockup
  SIGNUP_URL:"signup.html",       // "Start Free on Web" / "Continue on web" destination (account creation page)
  LOGIN_URL:"login.html",        // "Sign in" destination (login.html: mobile number + one-time code)
  // Google sign-in ("Continue with Google" on login.html + signup.html). Leave empty until the backend endpoint is live —
  // the button then explains it isn't switched on yet. Setup + backend contract: deploy-tools/GOOGLE-SIGNIN.md
  GOOGLE_CLIENT_ID:"150425841163-nljfldrkrehrjvg2peeisrd0jbqlu3mk.apps.googleusercontent.com", // OAuth 2.0 Web client ID from Google Cloud Console, e.g. "1234-abc.apps.googleusercontent.com"
  GOOGLE_AUTH_PATH:"/auth/google", // backend endpoint (under API_BASE_URL) that exchanges Google's code for a JOYN session
  HELP_URL:"faq.html",            // "Help" link in the navigation (existing FAQ / help page)
  /* Country codes shown in the sign-up/sign-in selector. The backend contract (POST /auth/send-otp) accepts 10-digit Indian
     mobile numbers only, so add another entry ONLY after the API supports it (js/auth.js normalizePhone must change too). */
  /* Footer social icons on the homepage: an icon appears only when its URL is set (https:// only). */
  SOCIAL:{youtube:"",linkedin:"",x:"",facebook:""},   // PLACEHOLDERS – add JOYN's official profile URLs
  COUNTRY_CODES:[{code:"+91",label:"India"}],
  YOUTUBE_URL:"https://youtube.com/@joyn-b7o?si=jXP0U0F-RbScMWPV",                 // homepage Coming Soon popup button (https:// URL)
  INSTAGRAM_URL:"https://www.instagram.com/admin.joyn?dmpr=aG41Mm9lZ3R1ajZ1",               // homepage Coming Soon popup button (https:// URL)
  /* Contact form (homepage "Contact" button) -> your ADMIN PANEL. Set to the https URL your backend exposes for new enquiries,
     e.g. "https://api.joynonline.in/api/v1/contact-requests". Request/response format: deploy-tools/CONTACT-API.md.
     Empty = the form explains it isn't connected yet (and shows SUPPORT_PHONE / SUPPORT_EMAIL if set). It never fakes success. */
  CONTACT_ENDPOINT:"https://api.joynonline.in/api/v1/forms/contact",   // own backend: emails info@ through the mailbox SMTP (Dec 2026)
  CONTACT_EMAIL:"info@joynonline.com",   // contact form messages are emailed here through FormSubmit while CONTACT_ENDPOINT is empty
  CONTACT_FORMSUBMIT_ID:"",            // after activating FormSubmit for info@, paste the random ID it emails you: hides the address from the page source
  // Careers page (careers.html) job applications. CAREERS_ENDPOINT (own backend) wins; otherwise applications are emailed to CAREERS_EMAIL. See deploy-tools/CAREERS-API.md
  CAREERS_ENDPOINT:"https://api.joynonline.in/api/v1/forms/careers",   // own backend: emails careers@ with the CV attached (Dec 2026)
  CAREERS_EMAIL:"careers@joynonline.com", // job applications are emailed here (CV attached) through FormSubmit while CAREERS_ENDPOINT is empty
  CAREERS_FORMSUBMIT_ID:"",      // after activating FormSubmit, paste the random ID it emails you here: hides the address from the page source
  CURRENCY:"₹"
};