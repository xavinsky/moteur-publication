/* ---------- Recherche commune aux sites du groupe ----------
   Chaque site publie son index, data/index.js (sections et lexique). Celui du site affiché est chargé
   à la première recherche. Un bouton du champ choisit la portée : ce site (épingle), ou tous (globe) ;
   les index des autres projets (`SITE.projets`) sont alors chargés, les résultats de ce site viennent
   en premier et chaque résultat commence par le nom de son site, avant sa rubrique. Le texte est normalisé caractère par caractère
   (minuscules, sans accents) en gardant la longueur de l'original, pour que les positions trouvées
   dans le texte normalisé servent à l'extrait et au surlignage. */
/* Les index des sites : chacun n'est chargé qu'une fois, même demandé par plusieurs parties de la page */
const chargerIndex = (function(){
  const demandes = new Map(), recus = new Map();   // adresse du script -> promesse, index
  window.moteurIndex = index => recus.set(document.currentScript.getAttribute("src"), index);
  return src => {
    if (!demandes.has(src)) demandes.set(src, new Promise((ok, echec) => {
      const script = document.createElement("script");
      script.src = src;
      script.onload = () => ok(recus.get(src));
      script.onerror = () => { demandes.delete(src); script.remove(); echec(); };
      document.head.appendChild(script);
    }));
    return demandes.get(src);
  };
})();

(function(){
  const MAX_ICI = 40, MAX_AILLEURS = 6;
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
  const searchInput = document.getElementById("search-input");
  const resultsEl = document.getElementById("search-results");

  // Un index par site, rangé à la place du site dans `projets` : l'ordre d'affichage est stable
  const ici = {entrees: [], etat: 0};   // 0 : à charger, 1 : en cours, 2 : prêt
  const autres = (SITE.projets || []).filter(p => p.index !== false)
    .map(p => ({nom: p.nom, url: p.url, entrees: [], etat: 0}));

  const pageLexique = (SITE.pages.find(p => p.key === "lexique") || {}).label;
  function entrees(index, locales){
    const texte = t => index.maths ? plainMathText(el("div", "", t)) : t;
    const entree = ([id, href, page, title, brut]) => {
      const text = texte(brut).replace(/\s+/g, " ").trim();
      // un terme du lexique mène à la page commune, quel que soit le site qui le définit
      const terme = page === "lexique" && SITE.lexiqueCommun ? id : null;
      return {site: index.site, id: locales ? id : null, terme, page: terme ? pageLexique : index.pages[page],
              href: locales ? null : terme ? SITE.lexiqueCommun + "#" + id : index.url + href,
              title, titleN: norm(title), text, textN: norm(text)};
    };
    return index.sections.concat(index.lexique.map(e => [e[0], e[1], "lexique", e[2], e[3]])).map(entree);
  }
  const adresseIndex = site => adresseLocale(site.url + "data/index.js");
  function pret(site, liste){
    site.entrees = liste;
    site.etat = 2;
    if (searchInput.value.trim()) renderResults();
  }
  function charger(site, src){
    if (site.etat) return;
    site.etat = 1;
    chargerIndex(src).then(index => pret(site, entrees(index, site === ici)), () => { site.etat = 0; });
  }
  // La page du lexique commun n'a pas d'index : « ce site » y est le lexique de tous les sites
  function chargerIci(){
    if (!SITE.lexiqueIci) return charger(ici, "data/index.js");
    if (ici.etat) return;
    ici.etat = 1;
    Promise.all(autres.map(site => chargerIndex(adresseIndex(site))
      .then(index => entrees(index, false).filter(e => e.terme), () => [])))
      .then(listes => pret(ici, listes.flat().map(e => ({...e, site: SITE.nom}))));
  }
  const chargerAutres = () => autres.forEach(site => charger(site, adresseIndex(site)));

  // Portée de la recherche : le choix vaut pour les sites, qui partagent leur origine
  const PORTEE_KEY = "recherche-portee";
  let partout = autres.length > 0 && store.get(PORTEE_KEY) !== "site";
  const ICONE_SITE = '<path d="M9 4h6l-1 6 4 3v2H6v-2l4-3z"/><path d="M12 15v6"/>';
  const ICONE_TOUS = '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>';
  const portee = el("button", "search-portee");
  portee.type = "button";
  function majPortee(){
    const nom = partout ? "Recherche sur tous les sites" : "Recherche sur ce site";
    portee.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" '
      + 'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (partout ? ICONE_TOUS : ICONE_SITE) + '</svg>';
    portee.title = nom + (partout ? " (cliquer pour ce site seul)" : " (cliquer pour tous les sites)");
    portee.setAttribute("aria-label", nom);
    portee.setAttribute("aria-pressed", String(partout));
  }
  if (autres.length){
    majPortee();
    searchInput.after(portee);
    searchInput.parentElement.classList.add("avec-portee");
  }

  function queryTerms(q){
    return norm(q).split(/\s+/).filter(Boolean);
  }
  function countOccurrences(hay, term, max){
    let n = 0, pos = hay.indexOf(term);
    while (pos >= 0 && n < max){ n++; pos = hay.indexOf(term, pos + term.length); }
    return n;
  }
  function search(index, q, max){
    const terms = queryTerms(q);
    if (!terms.length) return [];
    const phrase = terms.join(" ");
    const results = [];
    index.forEach(entry => {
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
    return results.sort((a, b) => b.score - a.score).slice(0, max);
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
        if (!node.nodeValue.trim() || !p || p.closest("svg, script, style, button, .katex")) return NodeFilter.FILTER_REJECT;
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

  // Surligne dans un élément les mots d'une saisie, pour les pages qui ont leur propre filtre
  SITE.surligner = (racine, saisie) => highlightIn(racine, queryTerms(saisie));

  let currentResults = [], selected = 0, searchTimer = null;

  function item(r, i, terms){
    const node = el("button", "sr-item" + (i === selected ? " selected" : ""));
    node.type = "button";
    const head = el("div", "sr-head");
    head.append(el("span", "sr-page", r.entry.page), el("span", "sr-title", r.entry.title));
    if (partout) head.prepend(el("span", "sr-site", r.entry.site));
    const snippet = el("div", "sr-snippet");
    snippet.innerHTML = snippetHtml(r.entry, terms);
    node.append(head, snippet);
    node.addEventListener("mousedown", e => e.preventDefault());
    node.addEventListener("click", () => openResult(i));
    return node;
  }
  function renderResults(){
    const q = searchInput.value.trim();
    if (!q){ resultsEl.hidden = true; return; }
    chargerIci();
    if (partout) chargerAutres();
    if (ici.etat !== 2) return;
    const terms = queryTerms(q);
    const choisi = currentResults[selected] && currentResults[selected].entry;
    let groupes = [{ici: true, resultats: search(ici.entrees, q, MAX_ICI)}]
      .concat((partout ? autres : []).map(site => ({resultats: search(site.entrees, q, MAX_AILLEURS)})))
      .filter(g => g.resultats.length);
    // un même terme n'est proposé qu'une fois
    const vus = new Set();
    groupes.forEach(g => {
      g.resultats = g.resultats.filter(r => !r.entry.terme || !vus.has(r.entry.terme) && vus.add(r.entry.terme));
    });
    groupes = groupes.filter(g => g.resultats.length);
    currentResults = groupes.flatMap(g => g.resultats);
    // l'index d'un autre site arrive après coup : le résultat choisi le reste
    selected = Math.max(0, currentResults.findIndex(r => r.entry === choisi));
    resultsEl.innerHTML = "";
    if (!groupes.length || !groupes[0].ici) resultsEl.appendChild(el("div", "sr-empty", "Aucun résultat sur ce site."));
    currentResults.forEach((r, i) => resultsEl.appendChild(item(r, i, terms)));
    resultsEl.hidden = false;
  }
  function selectResult(i){
    const items = resultsEl.querySelectorAll(".sr-item");
    if (!items.length) return;
    selected = (i + items.length) % items.length;
    items.forEach((it, k) => it.classList.toggle("selected", k === selected));
    items[selected].scrollIntoView({block: "nearest"});
  }
  // Résultat de recherche : menu replié sauf le chemin vers la carte ouverte, rendue visible
  function focusNav(id){
    const nav = document.getElementById("navbody-" + idToPage[id]);
    const item = nav && nav.querySelector('.nav-item[data-target="' + id + '"]');
    if (!item) return;
    nav.querySelectorAll(".nav-group, .nav-subgroup").forEach(b => b.classList.toggle("collapsed", !b.contains(item)));
    const sidebar = document.getElementById("sidebar-scroll");
    const view = sidebar.getBoundingClientRect(), r = item.getBoundingClientRect();
    if (r.top >= view.top && r.bottom <= view.bottom) return;
    const zoom = parseFloat(document.documentElement.style.zoom) || 1;
    sidebar.scrollTop += ((r.top + r.height / 2) - (view.top + view.height / 2)) / zoom;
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
    if (r.entry.terme){
      if (SITE.ouvrirTerme){ SITE.ouvrirTerme(r.entry.terme, q); return; }
      try { sessionStorage.setItem("recherche", q); } catch (e) {}
      location.assign(adresseLocale(SITE.lexiqueCommun + "#" + r.entry.terme));
      return;
    }
    if (r.entry.href){
      // les sites partagent leur origine : le surlignage suit d'un site à l'autre
      try { sessionStorage.setItem("recherche", q); } catch (e) {}
      location.assign(adresseLocale(r.entry.href));
      return;
    }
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
  portee.addEventListener("mousedown", e => e.preventDefault());   // le champ garde la saisie
  portee.addEventListener("click", () => {
    partout = !partout;
    store.set(PORTEE_KEY, partout ? "tous" : "site");
    majPortee();
    selected = 0;
    currentResults = [];
    searchInput.focus();
    renderResults();
  });
  searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);
    selected = 0;
    currentResults = [];
    searchTimer = setTimeout(majResultats, 120);
  });
  searchInput.addEventListener("focus", () => { chargerIci(); if (searchInput.value.trim()) renderResults(); });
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
  window.addEventListener("load", () => {
    if (SITE.lexiqueIci) return;   // la page du lexique surligne une fois ses termes chargés
    try {
      const q = sessionStorage.getItem("recherche");
      if (q){
        sessionStorage.removeItem("recherche");
        searchInput.value = q;
        highlightResult(lireAncre() || CURRENT, q);
      }
    } catch (e) {}
  });
})();
