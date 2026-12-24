"use strict";

/*
 * Language switch and section drawer.
 *
 * The open section lives in the hash, so Back and Forward open and close the
 * drawer. The language lives in ?lang= and is written with replaceState: it is
 * a preference, not a place, so Back must not undo it. localStorage only
 * remembers the last choice; the URL wins, so a shared link shows both people
 * the same language.
 *
 * render() is the only function that writes drawer state to the page. It is
 * synchronous and repeatable; all timing stays in site.css, so fast clicks
 * cannot leave the drawer half open.
 */

const STORAGE_KEY = "lang";

// Links published before the two languages shared one page
const LEGACY_HASHES = new Map([
  ["intro_en", "en"],
  ["intro_zhtw", "zh-TW"],
]);

const UI = {
  en: { close: "Close", prev: "Previous section", next: "Next section" },
  "zh-TW": { close: "關閉", prev: "上一段", next: "下一段" },
};

const root = document.documentElement;
const home = document.querySelector(".home");
const sections = document.querySelector(".sections");

// Index rows in document order. The external row has no section.
const rows = [...document.querySelectorAll(".index__item")].map((item) => ({
  link: item.querySelector(".index__link"),
  section: document.getElementById(item.dataset.section),
}));
const drawerRows = rows.filter((row) => row.section);

// Set by the inline script in <head>, which some browsers are told to block
let currentLang = root.dataset.lang ?? "en";
let openRow = null;

/* ---------- URL ---------- */

function writeLangToUrl() {
  const url = new URL(location.href);
  url.searchParams.set("lang", currentLang);
  history.replaceState(history.state, "", url);
}

function normalizeUrl() {
  const legacyLang = LEGACY_HASHES.get(location.hash.slice(1));
  if (legacyLang) {
    currentLang = legacyLang;
    history.replaceState(history.state, "", "#about");
  }
  writeLangToUrl();
}

function openSection(row) {
  location.hash = row.section.id;
}

// Not history.back(): after stepping through sections, the previous entry is
// another section, so Back would not close the drawer.
function closeDrawer() {
  if (!openRow) return;
  history.pushState(history.state, "", location.pathname + location.search);
  render();
}

/* ---------- Render ---------- */

function render() {
  root.dataset.lang = currentLang;
  root.lang = currentLang;
  for (const option of document.querySelectorAll("[data-lang-option]")) {
    const selected = option.dataset.langOption === currentLang;
    option.setAttribute("aria-current", String(selected));
  }

  const id = location.hash.slice(1);
  const target = drawerRows.find((row) => row.section.id === id);
  // The closing animation keeps the drawer on screen, so visibility alone does
  // not stop clicks. Set before showDrawer(): inert elements cannot take focus.
  sections.inert = !target;
  if (target) showDrawer(target);
  else hideDrawer();
}

const rowNumber = (row) => String(rows.indexOf(row) + 1).padStart(2, "0");

function showDrawer(row) {
  const { section, link } = row;

  if (openRow !== row) {
    for (const other of drawerRows) {
      other.section.toggleAttribute("data-open", other === row);
      other.section.removeAttribute("aria-modal");
      other.link.removeAttribute("aria-current");
    }
    section.setAttribute("aria-modal", "true");
    link.setAttribute("aria-current", "true");
    section.querySelector(".panel__body").scrollTop = 0;
  }
  openRow = row;

  const labels = UI[currentLang];
  const at = drawerRows.indexOf(row);
  for (const step of section.querySelectorAll(".panel__step")) {
    const isPrev = step.dataset.step === "prev";
    const neighbour = drawerRows[at + (isPrev ? -1 : 1)];
    step.disabled = !neighbour;
    step.setAttribute("aria-label", isPrev ? labels.prev : labels.next);
    step.querySelector(".panel__stepnum").textContent = neighbour
      ? rowNumber(neighbour)
      : "";
  }
  section
    .querySelector(".panel__close")
    .setAttribute("aria-label", labels.close);

  if (!root.classList.contains("drawer-open")) {
    // Measure first: .drawer-open hides the scrollbar
    const scrollbar = window.innerWidth - root.clientWidth;
    root.style.setProperty("--sbw", `${scrollbar}px`);
    root.classList.add("drawer-open");
    home.inert = true;
  }

  // Focus the section, not its heading, so the dialog role is announced
  if (!section.contains(document.activeElement)) {
    section.focus({ preventScroll: true });
  }
}

// data-open stays on the section: removing it would empty the panel while the
// drawer is still sliding out.
function hideDrawer() {
  if (!openRow) return;
  const { section, link } = openRow;
  openRow = null;
  section.removeAttribute("aria-modal");
  link.removeAttribute("aria-current");
  root.classList.remove("drawer-open");
  root.style.removeProperty("--sbw");
  home.inert = false;
  link.focus({ preventScroll: true });
}

/* ---------- Tabs ---------- */

function selectTab(tab) {
  for (const other of tab.parentElement.children) {
    const selected = other === tab;
    other.setAttribute("aria-selected", String(selected));
    other.tabIndex = selected ? 0 : -1;
  }
  const panels = tab.closest(".panel").querySelectorAll('[role="tabpanel"]');
  for (const panel of panels) {
    panel.hidden = panel.id !== tab.getAttribute("aria-controls");
  }
}

function tabForKey(tab, key) {
  const tabs = [...tab.parentElement.children];
  const at = tabs.indexOf(tab);
  if (key === "ArrowRight") return tabs[(at + 1) % tabs.length];
  if (key === "ArrowLeft") return tabs.at(at - 1);
  if (key === "Home") return tabs[0];
  if (key === "End") return tabs.at(-1);
  return null;
}

/* ---------- Events ---------- */

function setLang(lang) {
  currentLang = lang;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch (e) {
    // Storage can be blocked; the choice still applies to this page
  }
  writeLangToUrl();
  render();
}

function step(delta) {
  if (!openRow) return;
  const next = drawerRows[drawerRows.indexOf(openRow) + delta];
  if (next) openSection(next);
}

function onKeydown(event) {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const { key } = event;

  // Arrow keys belong to the tab list while focus is inside it
  const tab = event.target.closest('[role="tab"]');
  const nextTab = tab && tabForKey(tab, key);

  if (nextTab) {
    selectTab(nextTab);
    nextTab.focus();
  } else if (key === "Escape" && openRow) {
    closeDrawer();
  } else if (key.toLowerCase() === "l" && !event.repeat) {
    setLang(currentLang === "en" ? "zh-TW" : "en");
  } else if (key === "ArrowLeft" && openRow) {
    step(-1);
  } else if (key === "ArrowRight" && openRow) {
    step(1);
  } else if (/^[1-9]$/.test(key) && rows[key - 1]) {
    const row = rows[key - 1];
    // click() keeps target="_blank" and rel on the external row
    if (row.section) openSection(row);
    else row.link.click();
  } else {
    return;
  }
  event.preventDefault();
}

function onClick(event) {
  const closest = (selector) => event.target.closest(selector);
  const option = closest("[data-lang-option]");
  const tab = closest('[role="tab"]');
  const stepButton = closest(".panel__step");

  if (option) {
    // The href is the fallback without JS
    event.preventDefault();
    setLang(option.dataset.langOption);
  } else if (tab) {
    selectTab(tab);
  } else if (stepButton) {
    step(stepButton.dataset.step === "prev" ? -1 : 1);
  } else if (closest("[data-close]")) {
    closeDrawer();
  }
}

let swipeStart = null;

function onTouchStart(event) {
  // The tab list scrolls sideways on phones; a second finger means a pinch,
  // even when it lands outside the drawer
  const isSwipe =
    event.touches.length === 1 &&
    event.target.closest(".sections") &&
    !event.target.closest(".tabs");
  const { clientX: x, clientY: y } = event.touches[0];
  swipeStart = isSwipe ? { x, y } : null;
}

function onTouchEnd(event) {
  if (!swipeStart) return;
  const { clientX, clientY } = event.changedTouches[0];
  const dx = clientX - swipeStart.x;
  const dy = clientY - swipeStart.y;
  swipeStart = null;
  if (Math.abs(dx) >= 60 && Math.abs(dx) >= Math.abs(dy) * 1.5) {
    step(dx < 0 ? 1 : -1);
  }
}

/* ---------- Boot ---------- */

// Added here, not in the HTML: without JS the sections are ordinary content
function prepareSections() {
  rows.forEach(({ link }, i) => link.setAttribute("aria-keyshortcuts", i + 1));

  for (const row of drawerRows) {
    const { section } = row;
    section.setAttribute("role", "dialog");
    section.tabIndex = -1;
    section.querySelector(".panel__num").textContent = rowNumber(row);
    // Cloned from the heading, so the two cannot drift apart
    const title = section.querySelector(".panel__title").cloneNode(true);
    section.querySelector(".panel__label").append(...title.childNodes);
    // Lets the keyboard scroll the section; tab panels are focusable already
    if (!section.hasAttribute("data-tabs")) {
      section.querySelector(".panel__body").tabIndex = 0;
    }
  }
}

history.scrollRestoration = "manual";

// index.html never has these attributes; content-parity-test.sh checks that
function undoStart() {
  for (const name of ["hidden", "inert", "aria-modal", "aria-keyshortcuts"]) {
    for (const el of document.querySelectorAll(`[${name}]`)) {
      el.removeAttribute(name);
    }
  }
  drawerRows.forEach(({ section }) => section.removeAttribute("role"));
  root.classList.remove("drawer-open");
}

// Without .drawer-ready the sections stay visible below the home page, as they
// are without JS. Everything that can throw runs before the listeners.
try {
  normalizeUrl();
  prepareSections();
  render();
  document.querySelectorAll('[role="tab"]:first-child').forEach(selectTab);
} catch (error) {
  undoStart();
  throw error;
}
document.addEventListener("click", onClick);
document.addEventListener("keydown", onKeydown);
document.addEventListener("touchstart", onTouchStart, { passive: true });
document.addEventListener("touchend", onTouchEnd, { passive: true });
window.addEventListener("hashchange", render);
window.addEventListener("popstate", () => {
  // The restored entry may carry an older ?lang=; keep the current language
  writeLangToUrl();
  render();
});
root.classList.add("drawer-ready");
