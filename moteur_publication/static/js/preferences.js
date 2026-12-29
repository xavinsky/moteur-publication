/* ---------- Préférences persistées ---------- */
const store = {
  get(key){ try { return localStorage.getItem(key); } catch (e) { return null; } },
  set(key, value){ try { localStorage.setItem(key, value); } catch (e) {} },
};

const ZOOM_KEY = "@@CLE@@-zoom", ZOOM_MIN = @@ZOOM_MIN@@, ZOOM_MAX = 1.6, ZOOM_STEP = 0.1, ZOOM_BASE = 1.2;
let currentZoom = parseFloat(store.get(ZOOM_KEY)) || 1;
function applyZoom(z){
  currentZoom = Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z)) * 100) / 100;
  document.documentElement.style.zoom = currentZoom * ZOOM_BASE;
  store.set(ZOOM_KEY, currentZoom);
  document.getElementById("zoom-level").textContent = Math.round(currentZoom * 100) + "%";
}
document.getElementById("zoom-out").addEventListener("click", () => applyZoom(currentZoom - ZOOM_STEP));
document.getElementById("zoom-in").addEventListener("click", () => applyZoom(currentZoom + ZOOM_STEP));
applyZoom(currentZoom);

const THEME_KEY = "@@CLE@@-theme";
const themeToggleBtn = document.getElementById("theme-toggle");
function currentIsDark(){
  const explicit = document.documentElement.getAttribute("data-theme");
  if (explicit) return explicit === "dark";
  return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
}
function syncThemeToggle(){
  themeToggleBtn.setAttribute("aria-pressed", String(currentIsDark()));
  themeToggleBtn.setAttribute("aria-label", currentIsDark() ? "Passer en mode clair" : "Passer en mode sombre");
}
themeToggleBtn.addEventListener("click", () => {
  const next = currentIsDark() ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  store.set(THEME_KEY, next);
  syncThemeToggle();
});
syncThemeToggle();

/* Icône : document à lignes, barre de défilement à droite (état visible) et pastille œil ou œil barré */
const ICON_SCROLLBAR_BASE = '<rect x="7" y="2" width="12" height="15" rx="2" fill="none" stroke="#7C88A6" stroke-width="1.4"/>'
  + '<line x1="9.5" y1="6" x2="15" y2="6" stroke="#B7C0D6" stroke-width="1.3" stroke-linecap="round"/>'
  + '<line x1="9.5" y1="9" x2="15" y2="9" stroke="#B7C0D6" stroke-width="1.3" stroke-linecap="round"/>'
  + '<line x1="9.5" y1="12" x2="13" y2="12" stroke="#B7C0D6" stroke-width="1.3" stroke-linecap="round"/>';
const ICON_SCROLLBAR_ON = '<svg viewBox="0 0 24 24">' + ICON_SCROLLBAR_BASE
  + '<rect x="16.2" y="4" width="1.8" height="7" rx="0.9" fill="var(--accent)"/>'
  + '<g transform="translate(-0.5,12) scale(0.55)" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
  + '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3" fill="var(--accent)" stroke="none"/></g></svg>';
const ICON_SCROLLBAR_OFF = '<svg viewBox="0 0 24 24">' + ICON_SCROLLBAR_BASE
  + '<g transform="translate(-0.5,12) scale(0.55)" fill="none" stroke="#3F4756" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
  + '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3" fill="#3F4756" stroke="none"/>'
  + '<line x1="1" y1="4" x2="23" y2="20"/></g></svg>';
const SCROLLBAR_KEY = "@@CLE@@-sidebar-scrollbar";
const scrollbarToggleBtn = document.getElementById("scrollbar-toggle");
const sidebarScrollEl = document.getElementById("sidebar-scroll");
function applyScrollbarPref(visible){
  sidebarScrollEl.classList.toggle("scrollbar-visible", visible);
  scrollbarToggleBtn.classList.toggle("active", visible);
  scrollbarToggleBtn.innerHTML = visible ? ICON_SCROLLBAR_ON : ICON_SCROLLBAR_OFF;
  scrollbarToggleBtn.setAttribute("aria-pressed", String(visible));
  store.set(SCROLLBAR_KEY, visible ? "1" : "0");
}
scrollbarToggleBtn.addEventListener("click", () => applyScrollbarPref(!sidebarScrollEl.classList.contains("scrollbar-visible")));
applyScrollbarPref(store.get(SCROLLBAR_KEY) === "1");

/* Menu latéral masquable (classe sur <html>, posée dès le chargement par la page) : bouton en bas du menu pour
   le masquer, icône en haut à gauche pour le réafficher, touche M pour basculer. */
const SIDEBAR_KEY = "@@CLE@@-sidebar-cachee";
function applySidebarPref(cachee){
  document.documentElement.classList.toggle("sidebar-cachee", cachee);
  store.set(SIDEBAR_KEY, cachee ? "1" : "0");
}
// Petit écran : le menu est fermé par défaut, sans toucher à la préférence enregistrée
const petitEcran = window.matchMedia("(max-width:820px)");
const menuOuvert = () => document.documentElement.classList.contains("menu-ouvert");
document.getElementById("sidebar-toggle").addEventListener("click", () => {
  if (petitEcran.matches) document.documentElement.classList.remove("menu-ouvert");
  else applySidebarPref(true);
});
document.getElementById("sidebar-show").addEventListener("click", () => {
  if (petitEcran.matches) document.documentElement.classList.toggle("menu-ouvert");
  else applySidebarPref(false);
});
document.getElementById("sidebar").addEventListener("click", e => {
  if (!menuOuvert() || !e.target.closest("a, .nav-letter")) return;
  document.documentElement.classList.remove("menu-ouvert");
  window.scrollTo(0, 0);
});
document.addEventListener("keydown", e => {
  const cible = e.target;
  if (e.key.toLowerCase() !== "m" || e.ctrlKey || e.metaKey || e.altKey) return;
  if (cible.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(cible.tagName)) return;
  e.preventDefault();
  applySidebarPref(!document.documentElement.classList.contains("sidebar-cachee"));
});
applySidebarPref(store.get(SIDEBAR_KEY) === "1");

/* Ouvert depuis des fichiers : les adresses des sites construits sur ce poste (chemins-locaux.yml)
   deviennent des chemins de fichiers, relatifs à la page. Sans ce fichier, rien n'est réécrit. */
const LOCAUX = @@LOCAUX@@;
function adresseLocale(url){
  if (location.protocol !== "file:") return url;
  const site = Object.keys(LOCAUX).filter(racine => url.startsWith(racine)).sort((a, b) => b.length - a.length)[0];
  if (!site) return url;
  const [, chemin, suite] = url.slice(site.length).match(/^([^?#]*)(.*)$/);
  return LOCAUX[site] + (chemin === "" || chemin.endsWith("/") ? chemin + "index.html" : chemin) + suite;
}
// les liens sont réécrits au moment où on les suit, quel que soit ce qui les a produits
["pointerdown", "click"].forEach(type => document.addEventListener(type, e => {
  const lien = e.target.closest && e.target.closest("a[href]");
  if (!lien) return;
  const href = lien.getAttribute("href"), locale = adresseLocale(href);
  if (locale !== href) lien.setAttribute("href", locale);
}, true));

/* Menu des sites : au survol du logo ou du nom du site. Sans survol (écran tactile), le premier toucher
   l'ouvre ; le logo garde son lien vers le groupe, qui est aussi la dernière entrée. */
(function(){
  const sites = @@SITES@@;
  const marque = document.querySelector("#topnav .brand");
  const declencheurs = marque.querySelectorAll(".home-link, .marque");
  const menu = document.createElement("nav");
  menu.className = "menu-sites";
  menu.setAttribute("aria-label", "Autres sites");
  menu.hidden = true;
  sites.forEach(({nom, url}) => {
    const lien = document.createElement("a");
    lien.href = url;
    lien.textContent = nom;
    menu.appendChild(lien);
  });
  marque.appendChild(menu);
  const sansSurvol = window.matchMedia("(hover: none)");
  let fermeture = null;
  const ouvrir = () => { clearTimeout(fermeture); menu.hidden = false; };
  const fermer = () => { clearTimeout(fermeture); menu.hidden = true; };
  // le délai laisse le temps d'aller du nom au menu
  const fermerBientot = () => { clearTimeout(fermeture); fermeture = setTimeout(fermer, 250); };
  [...declencheurs, menu].forEach(n => {
    n.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") ouvrir(); });
    n.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") fermerBientot(); });
    n.addEventListener("focusin", ouvrir);
    n.addEventListener("focusout", fermerBientot);
  });
  declencheurs.forEach(n => n.addEventListener("click", e => {
    if (!sansSurvol.matches || !menu.hidden) return;
    e.preventDefault();
    ouvrir();
  }, true));
  document.addEventListener("click", e => { if (!e.defaultPrevented && !menu.contains(e.target)) fermer(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") fermer(); });
})();

function escapeHtml(str){
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Défile #main-root jusqu'à un élément sans Element.scrollIntoView() : avec le zoom CSS de la page,
// scrollIntoView() décale aussi la fenêtre elle-même, ce qui sort durablement le menu du champ.
// getBoundingClientRect() est en coordonnées zoomées, scrollTop non : d'où la division par le zoom.
function scrollElementIntoMainRoot(target, opts){
  const mainRoot = document.getElementById("main-root");
  if (!target) return;
  const zoom = parseFloat(document.documentElement.style.zoom) || 1;
  const r = target.getBoundingClientRect();
  const root = mainRoot.getBoundingClientRect();
  const delta = ((opts && opts.center)
    ? (r.top + r.height / 2) - (root.top + root.height / 2)
    : r.top - root.top - @@MARGE@@) / zoom;
  mainRoot.scrollTo({top: mainRoot.scrollTop + delta, behavior: (opts && opts.smooth) ? "smooth" : "auto"});
}
