/* ---------- Recherche globale (moteur et présentation de memoria-gcp) ----------
   Index construit à partir de data/search.js, chargé à la première recherche : les formules y
   figurent sous leur forme source. Le texte est normalisé caractère par caractère
   (minuscules, sans accents) en gardant la même longueur que l'original, pour que les positions
   trouvées dans le texte normalisé servent directement à l'extrait et au surlignage. */
(function(){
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
  function el(tag, className, text){
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  const pageLabel = Object.fromEntries(SITE.pages.map(p => [p.key, p.label]));
  const searchIndex = [];
  function indexEntry(id, page, title){
    const brut = el("div", "", SEARCH[id] || "");
    const text = plainMathText(brut).replace(/\s+/g, " ").trim();
    searchIndex.push({id, page, title, titleN: norm(title), text, textN: norm(text)});
  }
  let indexState = 0;   // 0 : à charger, 1 : en cours, 2 : prêt
  function loadIndex(){
    if (indexState) return;
    indexState = 1;
    const script = document.createElement("script");
    script.src = "data/search.js";
    script.onload = () => {
      SITE.sections.forEach(s => indexEntry(s.id, s.page, s.title));
      SITE.lexique.forEach(e => indexEntry("lexterm-" + slugify(e.t), "lexique", e.t));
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
    if (!currentResults.length) resultsEl.appendChild(el("div", "sr-empty", "Aucun résultat."));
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
  window.addEventListener("load", () => {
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
