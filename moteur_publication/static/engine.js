/* Moteur du site (repris d'AmeliorIA et memoria-gcp) : construit les onglets, les menus latéraux et les pages à partir de SITE
   (www/data/content.js, produit par build/build.py) et des générateurs déclarés dans GENERATORS
   (www/generators/*.js). Chaque page HTML porte le contenu de sa seule section, que le moteur habille ;
   les autres sections sont d'autres pages. La recherche porte sur les sites du groupe (voir data/index.js). */

@@NAVIGATION@@

document.getElementById("last-updated").textContent = "Dernière mise à jour : " + SITE.updated;

/* ---------- Helpers ---------- */
// Bouton « Copier » sur chaque bloc de code d'un conteneur (contenu et sorties de générateurs)
function addCopyButtons(root){
  root.querySelectorAll("pre.block-code").forEach(pre => {
    if (pre.querySelector(".copy-btn")) return;
    const btn = el("button", "copy-btn", "Copier");
    btn.type = "button";
    btn.addEventListener("click", () => {
      const code = pre.querySelector("code") || pre;
      navigator.clipboard.writeText(code.textContent).then(() => {
        btn.textContent = "Copié";
        btn.classList.add("copied");
        setTimeout(() => { btn.textContent = "Copier"; btn.classList.remove("copied"); }, 1400);
      });
    });
    pre.appendChild(btn);
  });
}


/* ---------- Construction des onglets et des pages ---------- */
// Le contenu écrit par le build est repris, puis habillé.
if (CURRENT === "lexique"){
  SITE.lexique.forEach(e => {
    const def = mainRootEl.querySelector("#" + CSS.escape(e.id) + " .lex-def");
    e.html = def ? def.innerHTML : "";
  });
} else {
  const courante = SITE.sections.find(s => s.id === CURRENT) || (CURRENT === "index" ? SITE.accueil : null);
  const contenu = mainRootEl.querySelector(".md");
  if (courante && contenu) courante.html = contenu.innerHTML;
}
mainRootEl.textContent = "";

PAGES.forEach(page => {
  const {nav, main} = ajouterPage(page);
  if (page.type === "accueil") buildAccueilPage(page, nav, main);
  else if (page.type === "lexique") buildLexiquePage(page, nav, main);
  else if (page.type === "generateurs") buildGeneratorsPage(page, nav, main);
  else construireSections(page, nav, main, rendrePanneau);
});

/* Dernier onglet : le dépôt GitHub du projet (réglage `onglet_github`), ouvert dans un nouvel onglet */
if (SITE.github){
  const lien = el("a", "top-tab top-tab-github");
  lien.href = SITE.github;
  lien.target = "_blank";
  lien.rel = "noopener";
  lien.title = "Code du projet sur GitHub";
  lien.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 0-.8.4-1.3.7-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2 0-.3-.5-1.5.2-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C17.3 4.7 18.3 5 18.3 5c.7 1.7.2 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .3"/></svg><span>GitHub</span>';
  topTabsEl.appendChild(lien);
}

// Menu latéral de l'Accueil : les autres projets du groupe (`projets`)
const navAccueil = document.getElementById("navbody-accueil");
if (navAccueil && SITE.projets.length && !SITE.pages.some(p => p.type === "accueil")) construireProjets(navAccueil);

// Regroupe le contenu d'une section en cadres : un cadre par titre de niveau 2 (et un pour ce qui
// précède le premier titre) ; les schémas, déjà encadrés, restent à part.
function groupIntoCards(body){
  let card = null;
  Array.from(body.childNodes).forEach(node => {
    if (node.nodeType === Node.TEXT_NODE && !node.textContent.trim()){ node.remove(); return; }
    if (node.nodeType === Node.ELEMENT_NODE && node.matches("figure.block-diagram, .deprecated-banner")){ card = null; return; }
    if (!card || (node.nodeType === Node.ELEMENT_NODE && node.tagName === "H2")){
      card = el("div", "md-card");
      body.insertBefore(card, node);
    }
    card.appendChild(node);
  });
}

function rendrePanneau(panel, sec){
  const body = el("div", "md");
  body.innerHTML = sec.html;
  groupIntoCards(body);
  panel.appendChild(body);
}

// Page d'accueil : présentation du site (content/accueil.md) ; le menu latéral liste les autres
// projets du groupe (`projets`)
function buildAccueilPage(page, nav, main){
  construireProjets(nav);
  if (!SITE.accueil || CURRENT !== "index") return;
  const header = el("div", "page-header");
  header.appendChild(el("h1", "", SITE.accueil.title));
  main.appendChild(header);
  const body = el("div", "md");
  body.innerHTML = SITE.accueil.html;
  groupIntoCards(body);
  main.appendChild(body);
}

function buildLexiquePage(page, nav, main){
  if (CURRENT !== "lexique") main = el("div");   // construit hors du document : le lexique a sa page
  const header = el("div", "page-header");
  header.appendChild(el("h1", "", page.label));
  main.appendChild(header);
  main.appendChild(el("p", "page-intro", "@@LEXIQUE_INTRO@@, avec un renvoi vers la section qui les détaille."));
  const letters = el("div", "nav-letters");
  nav.appendChild(letters);
  let letterSection = null, currentLetter = null;
  SITE.lexique.forEach(entry => {
    const letter = entry.t.normalize("NFD").charAt(0).toUpperCase();
    if (letter !== currentLetter){
      currentLetter = letter;
      letterSection = el("section", "lex-letter");
      letterSection.id = "lex-" + letter.toLowerCase();
      letterSection.appendChild(el("h2", "lex-letter-heading", letter));
      main.appendChild(letterSection);
      const btn = el("a", "nav-letter", letter);
      btn.href = (CURRENT === "lexique" ? "#" : "lexique.html#") + letterSection.id;
      letters.appendChild(btn);
    }
    const entryEl = el("div", "lex-entry");
    entryEl.id = entry.id;
    entryEl.appendChild(el("div", "lex-term", entry.t));
    const def = el("div", "lex-def");
    def.innerHTML = entry.html;
    entryEl.appendChild(def);
    letterSection.appendChild(entryEl);
  });
}

function buildGeneratorsPage(page, nav, main){
  const group = makeNavBox(nav, "group", page.label);
  group.box.classList.remove("collapsed");
  GENERATORS.forEach(gen => {
    const id = "gen-" + gen.id;
    makeNavItem(group.items, id, gen.title);
    const panel = makePanel(main, id, gen.title);
    if (gen.intro) panel.appendChild(el("p", "page-intro", gen.intro));
    const body = el("div", "md");
    panel.appendChild(body);
    gen.render(body);
    idToPage[id] = page.key;
    if (!firstIdForPage[page.key]) firstIdForPage[page.key] = id;
  });
}

mainRootEl.querySelectorAll(".md table").forEach(table => {
  const wrap = el("div", "table-wrap");
  table.replaceWith(wrap);
  wrap.appendChild(table);
});
addCopyButtons(mainRootEl);

/* Schémas Mermaid : rendus à l'affichage de leur section (un schéma masqué se mesure mal) */
function renderMermaid(root){
  if (!window.mermaid || !root) return;
  const nodes = Array.from(root.querySelectorAll("pre.mermaid:not([data-processed])"));
  if (nodes.length) window.mermaid.run({nodes});
}
window.addEventListener("load", () => {
  if (!window.mermaid) return;
  window.mermaid.initialize({startOnLoad: false, theme: "neutral", securityLevel: "strict",
                             themeVariables: {fontSize: "15px"},
                             flowchart: {htmlLabels: true, useMaxWidth: false, nodeSpacing: 28}});
  renderMermaid(document.querySelector(".panel.active"));
});

demarrer();
renderMermaid(document.querySelector(".panel.active"));

@@RECHERCHE@@
