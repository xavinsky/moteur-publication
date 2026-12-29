/* ---------- Lexique commun aux sites du groupe ----------
   La page lit le lexique de chaque site dans son data/index.js : elle suit les sites sans être
   reconstruite. Un terme défini par plusieurs sites tient dans une seule entrée, avec une définition
   par site. Un bouton par site, au clic : allumé, il se grise ; grisé, il reste seul ; puis ce bouton
   ou un autre rallume ceux que ce dernier clic avait grisés. Les termes d'un site seul se classent par
   chapitre, dans l'ordre de son menu, sous la section qui les explique. */
(function(){
  const mainRootEl = document.getElementById("main-root");
  // Menu latéral : les lettres, ou les chapitres du site affiché seul
  const lettresEl = el("div", "nav-letters");
  const chapitresEl = el("div", "nav-chapitres");
  sidebarScrollEl.append(lettresEl, chapitresEl);

  const titre = el("h1", "", LEXIQUIA.nom);
  const entete = el("div", "page-header");
  entete.appendChild(titre);
  const intro = el("p", "page-intro", "");
  const tri = el("div", "lex-tri");
  const liste = el("div");
  mainRootEl.append(entete, intro, tri, liste);

  const champ = document.getElementById("search-input");
  const sites = LEXIQUIA.sites.map(s => ({...s, termes: [], etat: "attente"}));
  const actifs = new Set(sites.map(s => s.nom));
  let isole = null;   // après un clic qui isole un site : ce qu'il a grisé
  let parChapitre = true;   // classement d'un site seul
  let ancreAtteinte = false;

  const norm = s => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

  function el(tag, className, text){
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // Définition d'un site, formules écrites en texte
  function definition(html, maths){
    const def = el("div", "lex-def");
    def.innerHTML = html;
    if (!maths) return def;
    const walker = document.createTreeWalker(def, NodeFilter.SHOW_TEXT);
    for (let node; (node = walker.nextNode());){
      if (node.parentElement && node.parentElement.closest("code, pre")) continue;
      node.nodeValue = node.nodeValue.replace(/\$\$([\s\S]+?)\$\$|\$([^$]+?)\$/g, (m, bloc, ligne) => texToText(bloc || ligne));
    }
    return def;
  }

  const attendus = new Map();   // adresse du script -> site
  window.moteurIndex = index => {
    const site = attendus.get(document.currentScript.getAttribute("src"));
    if (!site) return;
    site.plan = index.plan;
    site.termes = index.lexique.map(([id, href, terme, texte, html, section]) =>
      ({id, terme, texte, html, section, href: index.url + href, maths: index.maths}));
  };

  function entrees(){
    const parTerme = new Map();
    sites.filter(s => actifs.has(s.nom)).forEach(site => site.termes.forEach(t => {
      const cle = norm(t.terme);
      if (!parTerme.has(cle)) parTerme.set(cle, {cle, terme: t.terme, id: t.id, definitions: []});
      parTerme.get(cle).definitions.push({site: site.nom, ...t});
    }));
    return [...parTerme.values()].sort((a, b) => a.cle.localeCompare(b.cle, "fr"));
  }

  function afficher(){
    const toutes = entrees();
    const mots = norm(champ.value).split(" ").filter(Boolean);
    const retenues = toutes.filter(e => {
      if (!mots.length) return true;
      const texte = e.cle + " " + norm(e.definitions.map(d => d.texte).join(" "));
      return mots.every(m => texte.includes(m));
    });
    // à la saisie, les termes dont le nom correspond passent devant
    const nomme = e => mots.every(m => e.cle.includes(m));
    const seul = actifs.size === 1 ? sites.find(s => actifs.has(s.nom)) : null;
    const chapitres = seul && parChapitre && seul.plan;
    const trouvees = mots.length && !chapitres ? retenues.filter(nomme) : [];
    const autres = trouvees.length ? retenues.filter(e => !nomme(e)) : retenues;

    const attente = sites.filter(s => s.etat === "attente").length;
    const absents = sites.filter(s => s.etat === "erreur").map(s => s.nom);
    intro.textContent = retenues.length + " termes et sigles sur " + toutes.length
      + (attente ? ", chargement en cours…" : "")
      + (absents.length ? ". Lexique indisponible : " + absents.join(", ") : "") + ".";

    liste.textContent = "";
    lettresEl.textContent = "";
    chapitresEl.textContent = "";
    tri.textContent = "";
    if (seul) [["Par chapitre", true], ["De A à Z", false]].forEach(([nom, valeur]) => {
      const bouton = el("button", "lex-choix" + (parChapitre === valeur ? " actif" : ""), nom);
      bouton.type = "button";
      bouton.addEventListener("click", () => { parChapitre = valeur; afficher(); mainRootEl.scrollTo(0, 0); });
      tri.appendChild(bouton);
    });
    const entree = e => {
      const bloc = el("div", "lex-entry");
      bloc.id = e.id;
      bloc.appendChild(el("div", "lex-term", e.terme));
      e.definitions.forEach(d => {
        const source = el("a", "lex-source", d.site);
        source.href = d.href;
        const def = definition(d.html, d.maths);
        def.prepend(source);
        bloc.appendChild(def);
      });
      return bloc;
    };
    if (trouvees.length){
      const section = el("section", "lex-letter");
      trouvees.forEach(e => section.appendChild(entree(e)));
      liste.appendChild(section);
    }
    if (chapitres) afficherChapitres(seul, autres, entree);
    let lettre = null, section = null;
    (chapitres ? [] : autres).forEach(e => {
      const initiale = /^[a-z]/.test(e.cle) ? e.cle[0].toUpperCase() : "#";
      if (initiale !== lettre){
        lettre = initiale;
        section = el("section", "lex-letter");
        section.id = "lex-" + (lettre === "#" ? "autres" : lettre.toLowerCase());
        section.appendChild(el("h2", "lex-letter-heading", lettre));
        liste.appendChild(section);
        const lien = el("a", "nav-letter", lettre);
        lien.href = "#" + section.id;
        lettresEl.appendChild(lien);
      }
      section.appendChild(entree(e));
    });
    atteindreAncre();
  }

  // Un bloc par groupe du menu du site, divisé comme lui en sous-groupes
  function afficherChapitres(site, termes, entree){
    const rang = new Map(site.plan.map((p, i) => [p[0], i]));
    const place = e => rang.has(e.definitions[0].section) ? rang.get(e.definitions[0].section) : site.plan.length;
    const groupes = new Map();
    termes.slice().sort((a, b) => place(a) - place(b)).forEach(e => {
      const [, onglet, groupe, sous, soussous] = site.plan[place(e)] || [null, null, "Autres termes"];
      const titre = onglet && onglet !== groupe ? onglet + " · " + groupe : groupe;
      const rubrique = [sous, soussous].filter(Boolean).join(" · ");
      if (!groupes.has(titre)) groupes.set(titre, new Map());
      const rubriques = groupes.get(titre);
      if (!rubriques.has(rubrique)) rubriques.set(rubrique, []);
      rubriques.get(rubrique).push(e);
    });
    let n = 0;
    groupes.forEach((rubriques, titre) => {
      const section = el("section", "lex-letter");
      section.id = "chapitre-" + (++n);
      section.appendChild(el("h2", "lex-letter-heading", titre));
      rubriques.forEach((entrees, rubrique) => {
        if (rubrique) section.appendChild(el("h3", "lex-rubrique", rubrique));
        entrees.forEach(e => section.appendChild(entree(e)));
      });
      liste.appendChild(section);
      const lien = el("a", "nav-item", titre);
      lien.href = "#" + section.id;
      chapitresEl.appendChild(lien);
    });
  }

  function atteindre(id){
    const cible = id && document.getElementById(id);
    if (!cible) return false;
    if (petitEcran.matches) cible.scrollIntoView();
    else scrollElementIntoMainRoot(cible);
    if (cible.classList.contains("lex-entry")){
      cible.classList.remove("flash");
      void cible.offsetWidth;
      cible.classList.add("flash");
    }
    return true;
  }
  // à l'arrivée, une fois tous les lexiques là : ceux qui suivent décaleraient la cible
  function atteindreAncre(){
    if (!ancreAtteinte && sites.every(s => s.etat !== "attente")) ancreAtteinte = atteindre(decodeURIComponent(location.hash.slice(1)));
  }
  addEventListener("hashchange", () => atteindre(decodeURIComponent(location.hash.slice(1))));

  // Bandeau : « Tous » rallume tout ; un bouton par site
  const onglets = document.getElementById("top-tabs");
  const bouton = (nom, action) => {
    const b = el("button", "top-tab", nom);
    b.type = "button";
    b.addEventListener("click", () => {
      action();
      majOnglets();
      afficher();
      mainRootEl.scrollTo(0, 0);
    });
    onglets.appendChild(b);
    return b;
  };
  const tous = bouton("Tous", () => {
    sites.forEach(s => actifs.add(s.nom));
    isole = null;
  });
  const boutons = sites.map(({nom}) => ({nom, b: bouton(nom, () => cliquer(nom))}));

  function cliquer(nom){
    if (isole){
      isole.concat(nom).forEach(n => actifs.add(n));
      isole = null;
    } else if (!actifs.has(nom)){
      isole = [...actifs];
      actifs.clear();
      actifs.add(nom);
      parChapitre = true;
    } else if (actifs.size > 1){
      actifs.delete(nom);
    } else {
      // seul restant à force de griser les autres : la liste ne reste pas vide
      sites.forEach(s => actifs.add(s.nom));
    }
  }
  function majOnglets(){
    tous.classList.toggle("active", actifs.size === sites.length);
    boutons.forEach(({nom, b}) => {
      b.classList.toggle("grise", !actifs.has(nom));
      b.classList.toggle("active", actifs.size === 1 && actifs.has(nom));
      b.setAttribute("aria-pressed", String(actifs.has(nom)));
    });
  }
  majOnglets();

  let minuteur = null;
  champ.addEventListener("input", () => {
    clearTimeout(minuteur);
    minuteur = setTimeout(() => { afficher(); mainRootEl.scrollTo(0, 0); }, 150);
  });
  champ.addEventListener("keydown", e => {
    if (e.key === "Escape"){ champ.value = ""; champ.blur(); afficher(); }
  });
  document.addEventListener("keydown", e => {
    if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)){
      e.preventDefault();
      champ.focus();
    }
  });

  sites.forEach(site => {
    const src = site.url + "data/index.js";
    attendus.set(src, site);
    const script = document.createElement("script");
    script.src = src;
    script.onload = () => { site.etat = "pret"; afficher(); };
    script.onerror = () => { site.etat = "erreur"; afficher(); };
    document.head.appendChild(script);
  });
  afficher();
})();
