/* Moteur du site (repris d'AmeliorIA et memoria-gcp) : construit les onglets, les menus latéraux et les pages à partir de SITE
   (www/data/content.js, produit par build/build.py) et des générateurs déclarés dans GENERATORS
   (www/generators/*.js). Chaque page HTML porte le contenu de sa seule section, que le moteur habille ;
   les autres sections sont d'autres pages. La recherche porte sur tout le site, avec data/search.js,
   chargé à la première recherche. */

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

/* ---------- Recherche ---------- */
// Index construit à partir de data/search.js, chargé à la première recherche. Le texte est normalisé
// par caractère (minuscules, sans accents) en gardant la même longueur que l'original, pour que
// les positions trouvées dans le texte normalisé servent directement à l'extrait et au surlignage.
const normCache = new Map();
function normChar(c){
  const code = c.charCodeAt(0);
  if (code < 128) return (code >= 65 && code <= 90) ? String.fromCharCode(code + 32) : c;
  let r = normCache.get(c);
  if (r === undefined){
    r = c.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    r = r.length ? r[0] : " ";
    normCache.set(c, r);
  }
  return r;
}
function norm(s){
  let out = "";
  for (let i = 0; i < s.length; i++) out += normChar(s[i]);
  return out;
}

const pageLabel = Object.fromEntries(PAGES.map(p => [p.key, p.label]));
const searchIndex = [];
function indexEntry(id, page, title){
  const text = SEARCH[id] || "";
  searchIndex.push({id, page, title, titleN: norm(title), text, textN: norm(text)});
}
let indexState = 0;   // 0 : à charger, 1 : en cours, 2 : prêt
function loadIndex(){
  if (indexState) return;
  indexState = 1;
  const script = document.createElement("script");
  script.src = "data/search.js";
  script.onload = () => {
    SITE.sections.forEach(s => indexEntry(s.id, s.page, s.aka ? s.title + " (" + s.aka + ")" : s.title));
    SITE.lexique.forEach(e => indexEntry(e.id, "lexique", e.t));
    indexState = 2;
    if (searchInput.value.trim()) renderResults();
  };
  script.onerror = () => { indexState = 0; };
  document.head.appendChild(script);
}

function queryTerms(q){
  return norm(q).split(/\s+/).filter(Boolean);
}

function countOccurrences(hay, term, max){
  let n = 0, pos = hay.indexOf(term);
  while (pos >= 0 && n < max){ n++; pos = hay.indexOf(term, pos + term.length); }
  return n;
}

function search(q){
  const terms = queryTerms(q);
  if (!terms.length) return [];
  const phrase = terms.join(" ");
  const results = [];
  searchIndex.forEach(entry => {
    let score = 0;
    for (const t of terms){
      const inTitle = entry.titleN.includes(t);
      const inText = countOccurrences(entry.textN, t, 5);
      if (!inTitle && !inText) return;
      score += (inTitle ? 10 : 0) + inText;
    }
    if (terms.length > 1 && (entry.titleN.includes(phrase) || entry.textN.includes(phrase))) score += 8;
    results.push({entry, score});
  });
  return results.sort((a, b) => b.score - a.score).slice(0, 40);
}

// Intervalles [début, fin) des occurrences des termes dans un texte normalisé, fusionnés
function matchRanges(textN, terms){
  const ranges = [];
  terms.forEach(t => {
    for (let pos = textN.indexOf(t); pos >= 0; pos = textN.indexOf(t, pos + t.length)) ranges.push([pos, pos + t.length]);
  });
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [];
  ranges.forEach(r => {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push(r.slice());
  });
  return merged;
}

function snippetHtml(entry, terms){
  const ranges = matchRanges(entry.textN, terms);
  if (!ranges.length) return escapeHtml(entry.text.slice(0, 140)) + (entry.text.length > 140 ? "…" : "");
  const start = Math.max(0, ranges[0][0] - 50);
  const end = Math.min(entry.text.length, ranges[0][0] + 130);
  let out = start > 0 ? "…" : "", cursor = start;
  ranges.filter(r => r[0] >= start && r[1] <= end).forEach(r => {
    out += escapeHtml(entry.text.slice(cursor, r[0])) + "<b>" + escapeHtml(entry.text.slice(r[0], r[1])) + "</b>";
    cursor = r[1];
  });
  return out + escapeHtml(entry.text.slice(cursor, end)) + (end < entry.text.length ? "…" : "");
}

let marks = [];
function clearMarks(){
  marks.forEach(m => {
    const parent = m.parentNode;
    if (!parent) return;
    parent.replaceChild(document.createTextNode(m.textContent), m);
    parent.normalize();
  });
  marks = [];
}

function highlightIn(root, terms){
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node){
      const p = node.parentElement;
      if (!node.nodeValue.trim() || !p || p.closest("svg, script, style, button")) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach(node => {
    const text = node.nodeValue;
    const ranges = matchRanges(norm(text), terms);
    if (!ranges.length) return;
    const frag = document.createDocumentFragment();
    let cursor = 0;
    ranges.forEach(([a, b]) => {
      if (a > cursor) frag.appendChild(document.createTextNode(text.slice(cursor, a)));
      const mark = el("mark", "search-mark", text.slice(a, b));
      frag.appendChild(mark);
      marks.push(mark);
      cursor = b;
    });
    if (cursor < text.length) frag.appendChild(document.createTextNode(text.slice(cursor)));
    node.parentNode.replaceChild(frag, node);
  });
}

const searchInput = document.getElementById("search-input");
const resultsEl = document.getElementById("search-results");
let currentResults = [], selected = 0, searchTimer = null;

function renderResults(){
  const q = searchInput.value.trim();
  if (!q){ resultsEl.hidden = true; return; }
  if (indexState !== 2){ loadIndex(); return; }
  currentResults = search(q);
  selected = 0;
  const terms = queryTerms(q);
  resultsEl.innerHTML = "";
  if (!currentResults.length){
    resultsEl.appendChild(el("div", "sr-empty", "Aucun résultat."));
  }
  currentResults.forEach((r, i) => {
    const item = el("button", "sr-item" + (i === 0 ? " selected" : ""));
    item.type = "button";
    const head = el("div", "sr-head");
    head.append(el("span", "sr-page", pageLabel[r.entry.page]), el("span", "sr-title", r.entry.title));
    const snippet = el("div", "sr-snippet");
    snippet.innerHTML = snippetHtml(r.entry, terms);
    item.append(head, snippet);
    item.addEventListener("mousedown", e => e.preventDefault());
    item.addEventListener("click", () => openResult(i));
    resultsEl.appendChild(item);
  });
  resultsEl.hidden = false;
}

function selectResult(i){
  const items = resultsEl.querySelectorAll(".sr-item");
  if (!items.length) return;
  selected = (i + items.length) % items.length;
  items.forEach((it, k) => it.classList.toggle("selected", k === selected));
  items[selected].scrollIntoView({block: "nearest"});
}

// Résultat de recherche : menu replié sauf le chemin vers la section ouverte, rendue visible
function focusNav(id){
  const nav = document.getElementById("navbody-" + idToPage[id]);
  const item = nav && nav.querySelector('.nav-item[data-target="' + id + '"]');
  if (!item) return;
  nav.querySelectorAll(".nav-group, .nav-subgroup").forEach(b => b.classList.toggle("collapsed", !b.contains(item)));
  const view = sidebarScrollEl.getBoundingClientRect(), r = item.getBoundingClientRect();
  if (r.top >= view.top && r.bottom <= view.bottom) return;
  const zoom = parseFloat(document.documentElement.style.zoom) || 1;
  sidebarScrollEl.scrollTop += ((r.top + r.height / 2) - (view.top + view.height / 2)) / zoom;
}

function highlightResult(id, q){
  const target = document.getElementById("panel-" + id) || document.getElementById(id);
  if (!target) return;
  highlightIn(target, queryTerms(q));
  if (marks.length){
    marks[0].classList.add("current");
    scrollElementIntoMainRoot(marks[0], {center: true});
  }
}
function openResult(i){
  const r = currentResults[i];
  if (!r) return;
  clearMarks();
  const q = searchInput.value;
  resultsEl.hidden = true;
  searchInput.blur();
  if (pageOf(r.entry.id) !== CURRENT){
    try { sessionStorage.setItem("recherche", q); } catch (e) {}
    go(r.entry.id);
    return;
  }
  go(r.entry.id);
  highlightResult(r.entry.id, q);
}

function majResultats(){
  searchTimer = null;
  renderResults();
}
// Une touche de choix ne doit pas porter sur la liste d'une saisie précédente
function majEnAttente(){
  if (searchTimer === null) return false;
  clearTimeout(searchTimer);
  majResultats();
  return true;
}
searchInput.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(majResultats, 120);
});
searchInput.addEventListener("focus", () => { loadIndex(); if (searchInput.value.trim()) renderResults(); });
searchInput.addEventListener("blur", () => { resultsEl.hidden = true; });
searchInput.addEventListener("keydown", e => {
  if (e.key === "ArrowDown"){ e.preventDefault(); if (!majEnAttente()) selectResult(selected + 1); }
  else if (e.key === "ArrowUp"){ e.preventDefault(); if (!majEnAttente()) selectResult(selected - 1); }
  else if (e.key === "Enter"){
    e.preventDefault();
    if (!majEnAttente() && resultsEl.hidden) renderResults();
    openResult(selected);
  } else if (e.key === "Escape"){
    searchInput.value = "";
    resultsEl.hidden = true;
    clearMarks();
    searchInput.blur();
  }
});
document.addEventListener("keydown", e => {
  if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)){
    e.preventDefault();
    searchInput.focus();
  }
});

// Menu déroulé sur la page courante ; surlignage à l'arrivée depuis un résultat d'une autre page
if (idToPage[CURRENT]) focusNav(CURRENT);
try {
  const q = sessionStorage.getItem("recherche");
  if (q){
    sessionStorage.removeItem("recherche");
    searchInput.value = q;
    highlightResult(lireAncre() || CURRENT, q);
  }
} catch (e) {}
