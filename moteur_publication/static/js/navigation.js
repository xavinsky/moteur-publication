/* ---------- Navigation : onglets, menu latéral, panneau de la section, adresses et ancres ---------- */
// Chaque section est une page HTML, atteinte par de vrais liens. L'habillage construit les onglets avec
// ajouterPage et construireSections, rend le corps de la section affichée, puis appelle demarrer.
const PAGES = SITE.pages;
const HOME = SITE.home || "index";
const CURRENT = document.documentElement.dataset.route || HOME;
const topTabsEl = document.getElementById("top-tabs");
const mainRootEl = document.getElementById("main-root");
const idToPage = {};
const firstIdForPage = {};
let currentPage = null;

function urlOf(id){
  if (id !== HOME) return id + ".html";
  return location.protocol === "file:" ? "index.html" : "./";
}

function el(tag, className, text){
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Onglet d'une page, son menu latéral et sa zone principale (repris du gabarit s'il les porte)
function ajouterPage(page){
  const tab = el("a", "top-tab", page.label);
  tab.dataset.page = page.key;
  topTabsEl.appendChild(tab);
  const bloc = (prefixe, classe, parent) => {
    let node = document.getElementById(prefixe + page.key);
    if (!node){
      node = el("div", classe);
      node.id = prefixe + page.key;
      parent.appendChild(node);
    }
    return node;
  };
  return {nav: bloc("navbody-", "page-navbody", sidebarScrollEl), main: bloc("mainpage-", "page-main", mainRootEl)};
}

// Boîte repliable du menu latéral, même composant pour un groupe et un sous-groupe
function makeNavBox(parent, kind, label, count){
  const box = el("div", "nav-" + kind + " collapsed");
  const labelEl = el("div", "nav-" + kind + "-label");
  labelEl.innerHTML = '<span class="label-text"></span>'
    + (count !== undefined ? '<span class="count">' + count + '</span>' : '')
    + '<span class="chevron">▾</span>';
  labelEl.querySelector(".label-text").textContent = label;
  labelEl.addEventListener("click", () => box.classList.toggle("collapsed"));
  const items = el("div", "nav-" + kind + "-items");
  box.append(labelEl, items);
  parent.appendChild(box);
  return {box, items};
}

function makeNavItem(parent, id, title, icon, deprecie){
  const btn = el("a", "nav-item" + (icon ? " with-icon" : "") + (deprecie ? " deprecated" : ""));
  btn.href = urlOf(id);
  if (icon){
    const img = el("img", "nav-icon");
    img.src = icon;
    img.alt = "";
    btn.appendChild(img);
  }
  btn.appendChild(el("span", "", title));
  btn.dataset.target = id;
  parent.appendChild(btn);
}

function makePanel(main, id, title, icon, aka, deprecie){
  const panel = el("section", "panel");
  panel.id = "panel-" + id;
  const header = el("div", "panel-header" + (icon ? " with-icon" : "") + (deprecie ? " deprecated" : ""));
  if (icon){
    const img = el("img", "panel-icon");
    img.src = icon;
    img.alt = "";
    header.appendChild(img);
  }
  const titles = el("div", "panel-titles");
  titles.appendChild(el("h1", "", title));
  if (aka) titles.appendChild(el("div", "panel-aka", "@@AKA@@ : " + aka));
  header.appendChild(titles);
  panel.appendChild(header);
  main.appendChild(panel);
  return panel;
}

// Menu d'un onglet : groupe > sous-groupe > sous-sous-groupe > section. Les sections d'un même
// sous-groupe se suivent dans SITE.sections. La section affichée reçoit son panneau, rempli par `rendre`.
function construireSections(page, nav, main, rendre){
  const sections = SITE.sections.filter(s => s.page === page.key);
  if (!sections.length){
    const empty = el("div", "page-empty");
    empty.innerHTML = '<div class="page-header"><h2></h2></div><p>Contenu à venir. Rubriques prévues :</p><ul></ul>';
    empty.querySelector("h2").textContent = page.label;
    Object.values(page.groups).forEach(label => empty.querySelector("ul").appendChild(el("li", "", label)));
    main.appendChild(empty);
  }
  Object.entries(page.groups).forEach(([groupKey, groupLabel]) => {
    const groupSections = sections.filter(s => s.group === groupKey);
    const group = makeNavBox(nav, "group", groupLabel, groupSections.length || undefined);
    if (!groupSections.length) group.box.classList.add("empty");
    let sub = null, subItems = null, subsub = null, subsubItems = null;
    groupSections.forEach(sec => {
      if ((sec.subgroup || null) !== sub){
        sub = sec.subgroup || null;
        subItems = sub && makeNavBox(group.items, "subgroup", sub).items;
        subsub = subsubItems = null;
      }
      if ((sec.subsubgroup || null) !== subsub){
        subsub = sec.subsubgroup || null;
        subsubItems = subsub && makeNavBox(subItems, "subgroup", subsub).items;
      }
      makeNavItem(subsubItems || subItems || group.items, sec.id, sec.nav || sec.title, sec.icon, sec.deprecie);
      idToPage[sec.id] = page.key;
      if (!firstIdForPage[page.key]) firstIdForPage[page.key] = sec.id;
      if (sec.id === CURRENT) rendre(makePanel(main, sec.id, sec.title, sec.icon, sec.aka, sec.deprecie), sec);
    });
  });
}

// Menu de l'accueil : les autres projets du groupe (`projets`)
function construireProjets(nav){
  const projets = makeNavBox(nav, "group", "Autres projets IA");
  projets.box.classList.remove("collapsed");
  (SITE.projets || []).forEach(p => {
    const a = el("a", "nav-item nav-projet");
    a.href = p.url;
    a.target = "_blank";
    a.rel = "noopener";
    a.append(el("span", "nav-projet-nom", p.nom + " ↗"), el("span", "nav-projet-desc", p.desc));
    projets.items.appendChild(a);
  });
}

function showPage(key){
  currentPage = key;
  document.body.dataset.page = key;
  document.querySelectorAll(".top-tab").forEach(t => t.classList.toggle("active", t.dataset.page === key));
  document.querySelectorAll(".page-navbody").forEach(n => n.classList.toggle("active", n.id === "navbody-" + key));
  document.querySelectorAll(".page-main").forEach(m => m.classList.toggle("active", m.id === "mainpage-" + key));
}

function showSection(id){
  const page = idToPage[id];
  if (page !== currentPage) showPage(page);
  const main = document.getElementById("mainpage-" + page);
  main.querySelectorAll(".panel").forEach(p => p.classList.toggle("active", p.id === "panel-" + id));
  document.querySelectorAll("#navbody-" + page + " .nav-item").forEach(b => {
    const active = b.dataset.target === id;
    b.classList.toggle("active", active);
    if (active){
      for (let box = b.closest(".nav-subgroup, .nav-group"); box; box = box.parentElement.closest(".nav-subgroup, .nav-group")){
        box.classList.remove("collapsed");
      }
    }
  });
  mainRootEl.scrollTo(0, 0);
  window.scrollTo(0, 0);
}

// Page qui porte une cible : section, ancre interne, onglet ou lexique
function pageOf(id){
  if (idToPage[id]) return id;
  if (SITE.ancres[id]) return SITE.ancres[id];
  const page = PAGES.find(p => p.key === id);
  if (page) return firstIdForPage[page.key] || (page.type === "lexique" ? "lexique" : HOME);
  return id.startsWith("lex") ? "lexique" : null;
}
function adresse(id){
  const pid = pageOf(id);
  if (pid === "lexique" && SITE.lexiqueCommun)
    return SITE.lexiqueCommun + (id === pid || PAGES.some(p => p.key === id) ? "" : "#" + id);
  const ancre = id === pid || PAGES.some(p => p.key === id) ? "" : "#" + id;
  return urlOf(pid) + ancre;
}
function scrollToAnchor(id){
  const target = id && document.getElementById(id);
  if (!target){ mainRootEl.scrollTo(0, 0); window.scrollTo(0, 0); return; }
  if (petitEcran.matches) target.scrollIntoView();
  else { scrollElementIntoMainRoot(target); window.scrollTo(0, 0); }
  const marque = target.classList.contains("lex-entry") ? target
    : target.classList.contains("ancre-exemple") ? target.closest("tr") : null;
  if (marque){
    marque.classList.remove("flash");
    void marque.offsetWidth;
    marque.classList.add("flash");
  }
}
// Cible d'une autre page : on y va ; sinon on défile jusqu'à elle. pushState plutôt que location.hash = :
// l'affectation déclenche le défilement natif vers l'ancre, qui décale la fenêtre.
function go(id){
  const pid = pageOf(id);
  if (!pid) return;
  if (pid !== CURRENT){ location.assign(adresseLocale(adresse(id))); return; }
  history.pushState(null, "", id === CURRENT ? location.pathname : "#" + id);
  scrollToAnchor(id);
}
const lireAncre = () => decodeURIComponent(location.hash.slice(1));

// Une fois les pages construites : adresses des onglets et des liens, clics, section et ancre affichées
function demarrer(){
  PAGES.forEach(page => {
    const tab = topTabsEl.querySelector('.top-tab[data-page="' + page.key + '"]');
    tab.href = page.type === "lexique" && SITE.lexiqueCommun ? SITE.lexiqueCommun
      : urlOf(firstIdForPage[page.key] || (page.type === "lexique" ? "lexique" : HOME));
  });
  // Liens `#id` : l'adresse de leur page quand elle est ailleurs
  mainRootEl.querySelectorAll('a[href^="#"]').forEach(a => {
    const id = decodeURIComponent(a.getAttribute("href").slice(1));
    const pid = id && pageOf(id);
    if (pid && pid !== CURRENT) a.setAttribute("href", adresse(id));
  });
  if (location.protocol === "file:")
    mainRootEl.querySelectorAll('a[href^="./"]').forEach(a => a.setAttribute("href", a.getAttribute("href").replace("./", "index.html")));
  // Les liens qui gèrent déjà leur clic (lexique, schémas) ont appelé preventDefault avant.
  document.addEventListener("click", e => {
    if (e.defaultPrevented) return;
    const a = e.target.closest('a[href^="#"]');
    const id = a ? decodeURIComponent(a.getAttribute("href").slice(1)) : "";
    if (!id) return;
    e.preventDefault();
    go(id);
  });
  window.addEventListener("hashchange", () => scrollToAnchor(lireAncre()));
  // Une adresse « #section » d'une autre page mène à cette page
  const ancre = lireAncre();
  if (ancre && pageOf(ancre) && pageOf(ancre) !== CURRENT){ location.replace(adresseLocale(adresse(ancre))); return; }
  if (idToPage[CURRENT]) showSection(CURRENT);
  else showPage(PAGES.find(p => p.type === (CURRENT === "lexique" ? "lexique" : "accueil")).key);
  if (ancre) scrollToAnchor(ancre);
}
