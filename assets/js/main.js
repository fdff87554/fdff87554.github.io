"use strict";

/*
 * Language switch and current-section marker.
 *
 * The language lives in ?lang= and is written with replaceState: it is a
 * preference, not a place, so Back must not undo it. localStorage only remembers
 * the last choice; the URL wins, so a shared link shows both people the same
 * language.
 */

const STORAGE_KEY = "lang";

// Links published before the two languages shared one page
const LEGACY_HASHES = new Map([
  ["intro_en", "en"],
  ["intro_zhtw", "zh-TW"],
]);

const LABELS = {
  en: { language: "Language", sections: "Sections" },
  "zh-TW": { language: "語言", sections: "段落" },
};

const root = document.documentElement;
const bar = document.querySelector(".bar");
const nav = document.querySelector(".nav");

// The inline script in <head> decides. Where a policy blocks it, a shared link
// still has to open in its own language
const urlLang = new URLSearchParams(location.search).get("lang");
let currentLang =
  root.dataset.lang ?? (/^zh-(TW|tw)$/.test(urlLang) ? "zh-TW" : "en");

/* ---------- Bar ---------- */

// Enlarged text wraps the bar. Sections open below its real height, and a bar that
// would fill much of a short window scrolls away instead
function pinBar() {
  const height = bar.offsetHeight;
  const pinned = height <= innerHeight / 3;
  root.classList.toggle("bar-pinned", pinned);
  root.style.setProperty("--height-bar", `${pinned ? height : 0}px`);
}

/* ---------- Language ---------- */

function writeLangToUrl() {
  const url = new URL(location.href);
  url.searchParams.set("lang", currentLang);
  history.replaceState(history.state, "", url);
}

function renderLang() {
  root.dataset.lang = currentLang;
  root.lang = currentLang;
  for (const el of document.querySelectorAll("[data-label]")) {
    el.setAttribute("aria-label", LABELS[currentLang][el.dataset.label]);
  }
  pinBar();
}

// The languages differ in length, so hold the row being read where it is
function keepPlace(change) {
  const line = nav.getBoundingClientRect().bottom;
  const row = [...document.querySelectorAll(".row")].find((el) => {
    const { top, bottom } = el.getBoundingClientRect();
    return bottom > line && top < innerHeight;
  });
  const before = row?.getBoundingClientRect().top;
  change();
  if (row) {
    const moved = row.getBoundingClientRect().top - before;
    scrollBy({ top: moved, behavior: "instant" });
  }
}

function setLang(lang) {
  currentLang = lang;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch (e) {
    // Storage can be blocked; the choice still applies to this page
  }
  writeLangToUrl();
  keepPlace(renderLang);
}

/* ---------- Current section ---------- */

function markCurrentSection() {
  const links = [...nav.querySelectorAll(".nav__link")];
  const top = (link) =>
    document.getElementById(link.hash.slice(1)).getBoundingClientRect().top;
  // Where a link brings its section; on a short window that is past the upper third
  const anchor = parseFloat(getComputedStyle(root).scrollPaddingTop);
  const line = Math.max(innerHeight / 3, anchor);
  let current;
  if (scrollY > 0 && scrollY + innerHeight >= root.scrollHeight - 1) {
    // On a tall screen the page ends before the last sections reach the top, so
    // the one that was asked for counts while its start can be seen
    const asked = links.find((link) => link.hash === location.hash);
    current = asked && top(asked) >= 0 ? asked : links.at(-1);
  } else {
    current = links.findLast((link) => top(link) <= line);
  }
  for (const link of links) {
    if (link === current) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  }
}

/* ---------- Boot ---------- */

const legacyLang = LEGACY_HASHES.get(location.hash.slice(1));
if (legacyLang) {
  currentLang = legacyLang;
  history.replaceState(history.state, "", "#about");
  document.getElementById("about").scrollIntoView({ behavior: "instant" });
}
root.classList.add("js");
writeLangToUrl();
renderLang();
markCurrentSection();

document.addEventListener("click", (event) => {
  const option = event.target.closest("[data-lang-option]");
  if (!option) return;
  // The href is the fallback without JS
  event.preventDefault();
  setLang(option.dataset.langOption);
  // The link just used gives way to the other one; keep the keyboard on it
  document
    .querySelector(
      `[data-lang-option]:not([data-lang-option="${currentLang}"])`,
    )
    .focus({ preventScroll: true });
});
new ResizeObserver(pinBar).observe(bar);
addEventListener("scroll", markCurrentSection, { passive: true });
addEventListener("resize", () => {
  pinBar();
  markCurrentSection();
});
// Two sections can share the last scroll position, and then no scroll event follows
addEventListener("hashchange", markCurrentSection);
// The restored entry may carry an older ?lang=; keep the current language
addEventListener("popstate", writeLangToUrl);

// A broken-image icon says less than no picture. Errors do not bubble, so capture
const dropAvatar = (img) => img.matches?.(".avatar") && img.remove();
document.addEventListener("error", (event) => dropAvatar(event.target), true);
const avatar = document.querySelector(".avatar");
if (avatar?.complete && !avatar.naturalWidth) dropAvatar(avatar);
