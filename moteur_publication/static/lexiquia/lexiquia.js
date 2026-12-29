/* ---------- Lexique commun aux sites du groupe ----------
   La page lit le lexique de chaque site dans son data/index.js : elle suit les sites sans être
   reconstruite. Un terme défini par plusieurs sites tient dans une seule entrée, avec une définition
   par site (voir `reunions` pour les noms qui diffèrent). Le bandeau mène aux sites. Dessous, une barre qui reste à l'écran porte un bouton par site,
   au clic : allumé, il se grise ; grisé, il reste seul ; puis ce bouton
   ou un autre rallume ceux que ce dernier clic avait grisés.
   La recherche du bandeau est celle des sites ; le champ du menu latéral filtre le lexique affiché.
   La page a deux parties. Pour un site seul, ses termes rangés par section, dans l'ordre de son menu,
   en colonne à droite de la seconde, chacune avec son défilement (l'une sous l'autre sur petit écran).
   Toujours, tous les termes de A à Z ; ce qui vient d'un site grisé y est atténué, sans lien, ou
   caché : un bouton à côté du titre, présent dès qu'un site est grisé, passe de l'un à l'autre. */
(function(){
  const mainRootEl = document.getElementById("main-root");
  // Menu latéral : le filtre du lexique, les sections du site affiché seul, puis les lettres
  const champ = el("input", "lex-champ");
  champ.type = "search";
  champ.placeholder = "Filtrer le lexique…";
  champ.autocomplete = "off";
  champ.setAttribute("aria-label", "Filtrer le lexique");
  const lettresEl = el("div", "nav-letters");
  const chapitresEl = el("div", "nav-chapitres");
  sidebarScrollEl.append(champ, chapitresEl, lettresEl);

  const titre = el("h1", "", LEXIQUIA.nom);
  const entete = el("div", "page-header");
  entete.appendChild(titre);
  const intro = el("p", "page-intro", "");
  // Barre des filtres : les sites, puis le sort de ceux qui sont grisés
  const barre = el("div", "lex-barre");
  const filtres = el("div", "lex-filtres");
  barre.append(filtres);
  const sections = el("div", "lex-sections");
  const liste = el("div", "lex-liste");
  const colonnes = el("div", "lex-colonnes");
  colonnes.append(sections, liste);
  mainRootEl.append(entete, barre, intro, colonnes);

  const sites = LEXIQUIA.sites.map(s => ({...s, termes: [], etat: "attente"}));
  const actifs = new Set(sites.map(s => s.nom));
  let isole = null;   // après un clic qui isole un site : ce qu'il a grisé
  const MASQUE_KEY = "lexiquia-masque";
  let cacher = store.get(MASQUE_KEY) === "cacher";   // sinon atténuer
  let ancreAtteinte = false;

  const norm = s => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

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

  function recevoir(site, index){
    site.plan = index.plan;
    // l'étiquette d'une définition mène à la section qui l'explique, à défaut à l'accueil du site
    const pages = new Map(index.sections.map(([id, href]) => [id, href]));
    site.termes = index.lexique.map(([id, , terme, texte, html, section]) =>
      ({id, terme, texte, html, section, href: index.url + (pages.get(section) || ""), maths: index.maths}));
  }

  // Noms à réunir en une entrée : « Nom (précision) » rejoint « Nom » quand aucune autre précision de ce
  // nom n'existe et qu'aucun site ne définit les deux, qui seraient alors deux notions. `LEXIQUIA.reunir`
  // ajoute les cas que cette règle laisse séparés. Calculé sur tous les sites, allumés ou non.
  function reunions(){
    const noms = new Map();        // nom normalisé -> sites qui le définissent
    const precisions = new Map();  // nom sans parenthèse -> noms précisés
    sites.forEach(site => site.termes.forEach(t => {
      const nom = norm(t.terme), court = norm(t.terme.replace(/\s*\([^()]*\)$/, ""));
      if (!noms.has(nom)) noms.set(nom, {terme: t.terme, sites: new Set()});
      noms.get(nom).sites.add(site.nom);
      if (court !== nom) precisions.set(court, (precisions.get(court) || new Set()).add(nom));
    }));
    const vers = new Map();        // nom -> {cle, terme} de son entrée
    precisions.forEach((precises, court) => {
      const [nom] = precises;
      if (precises.size > 1 || !noms.has(court)) return;
      if ([...noms.get(nom).sites].some(s => noms.get(court).sites.has(s))) return;
      const entree = {cle: court, terme: noms.get(nom).terme};
      vers.set(court, entree).set(nom, entree);
    });
    LEXIQUIA.reunir.forEach(groupe => {
      const entree = {cle: norm(groupe[0]), terme: groupe[0]};
      groupe.forEach(nom => vers.set(norm(nom), entree));
    });
    return vers;
  }

  // Tous les termes, chaque définition marquée selon que son site est allumé
  function entrees(){
    const parTerme = new Map(), vers = reunions();
    sites.forEach(site => site.termes.forEach(t => {
      const actif = actifs.has(site.nom);
      if (cacher && !actif) return;
      const {cle, terme} = vers.get(norm(t.terme)) || {cle: norm(t.terme), terme: t.terme};
      if (!parTerme.has(cle)) parTerme.set(cle, {cle, terme, id: t.id, autres: new Set(), definitions: []});
      const entree = parTerme.get(cle);
      if (t.id !== entree.id) entree.autres.add(t.id);
      entree.definitions.push({site: site.nom, actif, ...t});
    }));
    return [...parTerme.values()].sort((a, b) => a.cle.localeCompare(b.cle, "fr"));
  }

  function entree(e){
    const bloc = el("div", "lex-entry" + (e.definitions.some(d => d.actif) ? "" : " grise"));
    bloc.id = e.id;
    // les liens des sites visent leur propre nom du terme
    e.autres.forEach(id => {
      const ancre = el("span");
      ancre.id = id;
      bloc.appendChild(ancre);
    });
    bloc.appendChild(el("div", "lex-term", e.terme));
    e.definitions.forEach(d => {
      const source = el("a", "lex-source", d.site);
      source.href = d.href;
      const def = definition(d.html, d.maths);
      def.prepend(source);
      if (!d.actif){
        def.classList.add("grise");
        def.querySelectorAll("a").forEach(a => a.removeAttribute("href"));
      }
      bloc.appendChild(def);
    });
    return bloc;
  }

  function afficher(){
    const toutes = entrees();
    const mots = norm(champ.value).split(" ").filter(Boolean);
    const retenues = toutes.filter(e => {
      if (!mots.length) return true;
      const texte = e.cle + " " + norm(e.definitions.map(d => d.texte).join(" "));
      return mots.every(m => texte.includes(m));
    });
    const eclairees = liste => liste.filter(e => e.definitions.some(d => d.actif)).length;

    const attente = sites.filter(s => s.etat === "attente").length;
    const absents = sites.filter(s => s.etat === "erreur").map(s => s.nom);
    intro.textContent = eclairees(retenues) + " termes et sigles sur " + eclairees(toutes)
      + (attente ? ", chargement en cours…" : "")
      + (absents.length ? ". Lexique indisponible : " + absents.join(", ") : "") + ".";

    sections.textContent = "";
    liste.textContent = "";
    lettresEl.textContent = "";
    chapitresEl.textContent = "";
    const seul = actifs.size === 1 ? sites.find(s => actifs.has(s.nom)) : null;
    if (seul && seul.plan) afficherSections(seul, retenues);
    mainRootEl.classList.toggle("deux", sections.childElementCount > 0);

    // à la saisie, les termes dont le nom correspond passent devant
    const nomme = e => mots.every(m => e.cle.includes(m));
    const trouvees = mots.length ? retenues.filter(nomme) : [];
    const autres = trouvees.length ? retenues.filter(e => !nomme(e)) : retenues;
    const partie = el("h2", "lex-partie", "Tous les termes");
    if (actifs.size < sites.length) partie.appendChild(boutonGrises());
    liste.appendChild(partie);
    if (trouvees.length){
      const section = el("section", "lex-letter");
      trouvees.forEach(e => section.appendChild(entree(e)));
      liste.appendChild(section);
    }
    let lettre = null, section = null;
    autres.forEach(e => {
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
    // les mots du filtre ressortent dans les termes affichés ; une lettre seule marquerait toute la page
    if (champ.value.trim().length > 1) [sections, liste].forEach(n => SITE.surligner(n, champ.value));
    atteindreAncre();
  }

  // Sort des sites grisés : texte gris (atténuer) ou œil barré (cacher), d'un clic de l'un à l'autre
  const ICONE_GRIS = '<path d="M4 7h16M4 12h16M4 17h10"/>';
  const ICONE_CACHE = '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/><path d="M4 4l16 16"/>';
  function boutonGrises(){
    const nom = cacher ? "Sites grisés cachés" : "Sites grisés en texte gris";
    const b = el("button", "lex-grises" + (cacher ? " cache" : ""));
    b.type = "button";
    b.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" '
      + 'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (cacher ? ICONE_CACHE : ICONE_GRIS) + '</svg>';
    b.title = nom + (cacher ? " (cliquer pour les afficher en gris)" : " (cliquer pour les cacher)");
    b.setAttribute("aria-label", nom);
    b.setAttribute("aria-pressed", String(cacher));
    b.addEventListener("click", () => {
      cacher = !cacher;
      store.set(MASQUE_KEY, cacher ? "cacher" : "attenuer");
      afficher();
    });
    return b;
  }

  // Première partie : les termes d'un site, par groupe et sous-groupe de son menu ; chacun mène à sa
  // définition, plus bas
  function afficherSections(site, termes){
    const rang = new Map(site.plan.map((p, i) => [p[0], i]));
    const groupes = new Map();
    termes.map(e => {
      const d = e.definitions.find(d => d.site === site.nom);
      return d && {e, d, place: rang.has(d.section) ? rang.get(d.section) : site.plan.length};
    }).filter(Boolean).sort((a, b) => a.place - b.place).forEach(t => {
      const [, onglet, groupe, sous, soussous] = site.plan[t.place] || [null, null, "Autres termes"];
      const titre = onglet && onglet !== groupe ? onglet + " · " + groupe : groupe;
      const rubrique = [sous, soussous].filter(Boolean).join(" · ");
      if (!groupes.has(titre)) groupes.set(titre, new Map());
      const rubriques = groupes.get(titre);
      if (!rubriques.has(rubrique)) rubriques.set(rubrique, []);
      rubriques.get(rubrique).push(t);
    });
    if (!groupes.size) return;
    sections.appendChild(el("h2", "lex-partie", site.nom + " par section"));
    chapitresEl.appendChild(el("div", "nav-titre", "Section :"));
    let n = 0;
    groupes.forEach((rubriques, titre) => {
      const bloc = el("section", "lex-groupe");
      bloc.id = "chapitre-" + (++n);
      bloc.appendChild(el("h3", "lex-groupe-titre", titre));
      rubriques.forEach((liste, rubrique) => {
        if (rubrique) bloc.appendChild(el("h4", "lex-rubrique", rubrique));
        const puces = el("div", "lex-puces");
        liste.forEach(({e, d}) => {
          const puce = el("a", "lex-puce", e.terme);
          puce.href = "#" + e.id;
          puce.title = definition(d.html, d.maths).textContent;
          puces.appendChild(puce);
        });
        bloc.appendChild(puces);
      });
      sections.appendChild(bloc);
      const lien = el("a", "nav-item", titre);
      lien.href = "#" + bloc.id;
      chapitresEl.appendChild(lien);
    });
  }

  // Défile jusqu'à une cible : dans sa colonne, ou dans la page sous la barre des filtres qui en
  // recouvre le haut
  function atteindre(id){
    const cible = id && document.getElementById(id);
    if (!cible) return false;
    if (petitEcran.matches){
      cible.style.scrollMarginTop = barre.offsetHeight + "px";
      cible.scrollIntoView();
    } else if (mainRootEl.classList.contains("deux")){
      // positions à l'écran en pixels zoomés, scrollTop non
      const colonne = cible.closest(".lex-sections, .lex-liste");
      const zoom = parseFloat(document.documentElement.style.zoom) || 1;
      colonne.scrollTop += (cible.getBoundingClientRect().top - colonne.getBoundingClientRect().top) / zoom;
    } else {
      scrollElementIntoMainRoot(cible);
      mainRootEl.scrollTop -= barre.offsetHeight;
    }
    const marque = cible.closest(".lex-entry");
    if (marque){
      marque.classList.remove("flash");
      void marque.offsetWidth;
      marque.classList.add("flash");
    }
    return true;
  }
  function enHaut(){
    [mainRootEl, sections, liste].forEach(n => n.scrollTo(0, 0));
    window.scrollTo(0, 0);
  }
  // Liens internes, y compris un second clic sur le même
  document.addEventListener("click", e => {
    const lien = e.target.closest('a[href^="#"]');
    if (!lien) return;
    e.preventDefault();
    history.pushState(null, "", lien.getAttribute("href"));
    atteindre(lien.getAttribute("href").slice(1));
  });
  // à l'arrivée, une fois tous les lexiques là : ceux qui suivent décaleraient la cible
  function atteindreAncre(){
    if (ancreAtteinte || !sites.every(s => s.etat !== "attente")) return;
    ancreAtteinte = atteindre(lireAncre());
    // arrivée depuis la recherche d'un site
    try {
      const saisie = sessionStorage.getItem("recherche");
      if (!saisie) return;
      sessionStorage.removeItem("recherche");
      surlignerTerme(lireAncre(), saisie);
    } catch (e) {}
  }
  function surlignerTerme(id, saisie){
    const cible = document.getElementById(id);
    if (cible) SITE.surligner(cible.closest(".lex-entry") || cible, saisie);
  }
  // résultat de la recherche du bandeau choisi sur cette page
  SITE.ouvrirTerme = (id, saisie) => {
    history.pushState(null, "", "#" + id);
    atteindre(id);
    surlignerTerme(id, saisie);
  };
  addEventListener("hashchange", () => atteindre(decodeURIComponent(location.hash.slice(1))));

  // Bandeau : les sites
  const onglets = document.getElementById("top-tabs");
  LEXIQUIA.sites.forEach(({nom, url}) => {
    const lien = el("a", "top-tab", nom);
    lien.href = url;
    onglets.appendChild(lien);
  });

  // Barre : « Tous » rallume tout ; un bouton par site
  const bouton = (nom, action) => {
    const b = el("button", "lex-filtre", nom);
    b.type = "button";
    b.addEventListener("click", () => {
      action();
      majFiltres();
      afficher();
      enHaut();
    });
    filtres.appendChild(b);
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
    } else if (actifs.size > 1){
      actifs.delete(nom);
    } else {
      // seul restant à force de griser les autres : la liste ne reste pas vide
      sites.forEach(s => actifs.add(s.nom));
    }
  }
  function majFiltres(){
    tous.classList.toggle("active", actifs.size === sites.length);
    boutons.forEach(({nom, b}) => {
      b.classList.toggle("grise", !actifs.has(nom));
      b.classList.toggle("seul", actifs.size === 1 && actifs.has(nom));
      b.classList.toggle("active", actifs.size === 1 && actifs.has(nom));
      b.setAttribute("aria-pressed", String(actifs.has(nom)));
    });
  }
  majFiltres();

  let minuteur = null;
  champ.addEventListener("input", () => {
    clearTimeout(minuteur);
    minuteur = setTimeout(() => { afficher(); enHaut(); }, 150);
  });
  champ.addEventListener("keydown", e => {
    if (e.key === "Escape"){ champ.value = ""; champ.blur(); afficher(); }
  });

  sites.forEach(site => chargerIndex(adresseLocale(site.url + "data/index.js")).then(
    index => { recevoir(site, index); site.etat = "pret"; afficher(); },
    () => { site.etat = "erreur"; afficher(); }));
  afficher();
})();
