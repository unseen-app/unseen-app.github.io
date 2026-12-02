const consentKey = "unseen.analytics-consent.v1";
const banner = document.querySelector("#privacy-banner");
const accept = document.querySelector("#privacy-accept");
const decline = document.querySelector("#privacy-decline");
const settings = document.querySelector("#privacy-settings");

function readChoice() {
  try { return localStorage.getItem(consentKey); }
  catch { return null; }
}

function saveChoice(value) {
  try { localStorage.setItem(consentKey, value); }
  catch { /* Apply the choice for this page view even if storage is unavailable. */ }
}

function loadAnalytics() {
  if (document.querySelector("script[data-unseen-analytics]")) return;
  const script = document.createElement("script");
  script.defer = true;
  script.src = "https://cloud.umami.is/script.js";
  script.dataset.unseenAnalytics = "true";
  script.dataset.websiteId = "444cec39-32c9-467d-bd17-d0946e998798";
  script.dataset.domains = "unseen-app.github.io";
  script.dataset.excludeHash = "true";
  script.dataset.excludeSearch = "true";
  document.head.append(script);
}

function showBanner(moveFocus = false) {
  banner.hidden = false;
  settings.setAttribute("aria-expanded", "true");
  if (moveFocus) decline.focus();
}

function choose(value) {
  const previous = choice;
  choice = value;
  saveChoice(value);
  const restoreFocus = banner.contains(document.activeElement);
  banner.hidden = true;
  settings.setAttribute("aria-expanded", "false");
  if (restoreFocus) settings.focus({ preventScroll: true });
  if (previous === "yes" && value === "no") {
    location.reload();
    return;
  }
  if (value === "yes") loadAnalytics();
}

// Keep the active choice even when localStorage is blocked by the browser.
let choice = readChoice();
if (choice === "yes") loadAnalytics();
else if (choice !== "no") showBanner();

accept.addEventListener("click", () => choose("yes"));
decline.addEventListener("click", () => choose("no"));
settings.addEventListener("click", () => showBanner(true));
