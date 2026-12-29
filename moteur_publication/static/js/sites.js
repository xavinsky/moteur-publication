/* Ouvert depuis des fichiers : les adresses des sites construits sur ce poste (chemins-locaux.yml)
   deviennent des chemins de fichiers, relatifs à la page. Sans ce fichier, rien n'est réécrit. */
const LOCAUX = @@LOCAUX@@;
function adresseLocale(url){
  if (location.protocol !== "file:") return url;
  const site = Object.keys(LOCAUX).filter(racine => url.startsWith(racine)).sort((a, b) => b.length - a.length)[0];
  if (!site) return url;
  // une entrée qui nomme un fichier (la page d'accueil du groupe) ne vaut que pour son adresse exacte
  if (LOCAUX[site].endsWith(".html")) return url === site ? LOCAUX[site] : url;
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
const SITES = @@SITES@@;
(function(){
  const marque = document.querySelector("#topnav .brand");
  const declencheurs = marque.querySelectorAll(".home-link, .marque");
  const menu = document.createElement("nav");
  menu.className = "menu-sites";
  menu.setAttribute("aria-label", "Autres sites");
  menu.hidden = true;
  SITES.forEach(({nom, url}) => {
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
