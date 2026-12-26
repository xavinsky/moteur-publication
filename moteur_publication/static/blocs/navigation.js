/* ---------- Données : SITE (www/data/content.js, généré par build/build.py depuis content/) ---------- */
// Chaque section porte son HTML déjà rendu (sec.html) ; les tableaux par page gardent les noms
// qu'utilisent la navigation et le Lexique.
function sectionsOf(page){ return SITE.sections.filter(s => s.page === page); }
function groupLabelsOf(page){
  const labels = {};
  Object.entries(SITE.pages.find(p => p.key === page).groups).forEach(([k, v]) => { labels[k] = escapeHtml(v); });
  return labels;
}
const MODELISATION_SECTIONS = sectionsOf('modelisation');
const MATHS_SECTIONS = sectionsOf('maths');
const INDUSTRIALISATION_SECTIONS = sectionsOf('industrialisation');
const SYNTAXES_SECTIONS = sectionsOf('syntaxes');
const REFERENCES_SECTIONS = sectionsOf('references');
const LEXIQUE_TERMS = SITE.lexique.map(e => ({t: e.t, d: e.html}));
document.querySelector('.last-updated').textContent = 'Dernière mise à jour : ' + SITE.updated;

@@PREFERENCES@@

/* ---------- Constructeur générique nav-group/nav-subgroup/nav-subgroup(imbriqué)/panel ---------- */
// Composant "catégorie repliable" réutilisé à toute profondeur : `sec.subgroup` (optionnel) crée une
// boîte .nav-subgroup sous le groupe ; `sec.subsubgroup` (optionnel, ne peut exister que si `subgroup`
// est renseigné — ex: groupe dl, subgroup "Modèles de base" → subsubgroup "CNN"/"RNN") crée une SECONDE
// boîte .nav-subgroup imbriquée dans la première, avec exactement le même balisage/comportement (juste
// plus indenté en CSS) — pas de présentation différente selon le niveau. Contrainte identique à
// group/subgroup : les entrées partageant un même subgroup (ou un même subsubgroup) DOIVENT rester
// contiguës dans SITE.sections (le build le vérifie), sinon la boîte se recrée en double.
function buildPanelPage(sections, groupLabels, navRootEl, mainRootEl, renderPanelBody){
  let currentGroup = null, currentSubgroup = null, currentSubsubgroup = null;
  let itemsWrapper = null, subItemsWrapper = null, subsubItemsWrapper = null;
  function makeCollapsibleBox(parentWrapper, labelClassBase, groupCssClass, label){
    const wrapper = document.createElement('div');
    wrapper.className = 'nav-subgroup collapsed';
    const labelEl = document.createElement('div');
    labelEl.className = labelClassBase + ' ' + groupCssClass;
    labelEl.innerHTML = '<span class="label-text">' + label + '</span><span class="chevron">▾</span>';
    labelEl.addEventListener('click', () => wrapper.classList.toggle('collapsed'));
    wrapper.appendChild(labelEl);
    const itemsEl = document.createElement('div');
    itemsEl.className = 'nav-subgroup-items';
    wrapper.appendChild(itemsEl);
    parentWrapper.appendChild(wrapper);
    return itemsEl;
  }
  sections.forEach((sec) => {
    if (sec.group !== currentGroup){
      currentGroup = sec.group;
      currentSubgroup = null;
      currentSubsubgroup = null;
      subItemsWrapper = null;
      subsubItemsWrapper = null;
      const thisGroupWrapper = document.createElement('div');
      thisGroupWrapper.className = 'nav-group collapsed';
      const label = document.createElement('div');
      label.className = 'nav-group-label ' + sec.group;
      label.innerHTML = '<span class="label-text">' + groupLabels[sec.group] + '</span><span class="chevron">▾</span>';
      label.addEventListener('click', () => thisGroupWrapper.classList.toggle('collapsed'));
      thisGroupWrapper.appendChild(label);
      const thisItemsWrapper = document.createElement('div');
      thisItemsWrapper.className = 'nav-group-items';
      thisGroupWrapper.appendChild(thisItemsWrapper);
      navRootEl.appendChild(thisGroupWrapper);
      itemsWrapper = thisItemsWrapper;
    }
    if (sec.subgroup && sec.subgroup !== currentSubgroup){
      currentSubgroup = sec.subgroup;
      currentSubsubgroup = null;
      subsubItemsWrapper = null;
      subItemsWrapper = makeCollapsibleBox(itemsWrapper, 'nav-subgroup-label', sec.group, sec.subgroup);
    } else if (!sec.subgroup){
      currentSubgroup = null;
      currentSubsubgroup = null;
      subItemsWrapper = null;
      subsubItemsWrapper = null;
    }
    if (sec.subsubgroup && sec.subsubgroup !== currentSubsubgroup){
      currentSubsubgroup = sec.subsubgroup;
      subsubItemsWrapper = makeCollapsibleBox(subItemsWrapper, 'nav-subgroup-label', sec.group, sec.subsubgroup);
    } else if (!sec.subsubgroup){
      currentSubsubgroup = null;
      subsubItemsWrapper = null;
    }
    const targetWrapper = subsubItemsWrapper || subItemsWrapper || itemsWrapper;
    const btn = document.createElement('a');
    btn.className = 'nav-item ' + sec.group;
    btn.href = sec.id + '.html';
    btn.dataset.target = sec.id;
    const titleSpan = document.createElement('span');
    titleSpan.textContent = sec.title;
    btn.appendChild(titleSpan);
    targetWrapper.appendChild(btn);
    if (sec.id !== CURRENT) return;

    const panel = document.createElement('section');
    panel.className = 'panel';
    panel.id = 'panel-' + sec.id;

    const header = document.createElement('div');
    header.className = 'panel-header';
    const h1 = document.createElement('h1');
    h1.textContent = sec.title;
    header.appendChild(h1);
    panel.appendChild(header);

    renderPanelBody(panel, sec);
    mainRootEl.appendChild(panel);
  });
}

/* ---------- groupLabels par page (namespace séparé : "ml" a un libellé différent en Modélisation et en Syntaxes) ---------- */
const MODELISATION_GROUP_LABELS = groupLabelsOf('modelisation');
const MATHS_GROUP_LABELS = groupLabelsOf('maths');
const INDUSTRIALISATION_GROUP_LABELS = groupLabelsOf('industrialisation');
const SYNTAXES_GROUP_LABELS = groupLabelsOf('syntaxes');
const REFERENCES_GROUP_LABELS = groupLabelsOf('references');

function renderPanelHtml(panel, sec){
  panel.insertAdjacentHTML('beforeend', sec.html);
}
buildPanelPage(MODELISATION_SECTIONS, MODELISATION_GROUP_LABELS, document.getElementById('navbody-modelisation'), document.getElementById('mainpage-modelisation'), renderPanelHtml);
buildPanelPage(MATHS_SECTIONS, MATHS_GROUP_LABELS, document.getElementById('navbody-maths'), document.getElementById('mainpage-maths'), renderPanelHtml);
buildPanelPage(INDUSTRIALISATION_SECTIONS, INDUSTRIALISATION_GROUP_LABELS, document.getElementById('navbody-industrialisation'), document.getElementById('mainpage-industrialisation'), renderPanelHtml);
buildPanelPage(SYNTAXES_SECTIONS, SYNTAXES_GROUP_LABELS, document.getElementById('navbody-syntaxes'), document.getElementById('mainpage-syntaxes'), renderPanelHtml);
buildPanelPage(REFERENCES_SECTIONS, REFERENCES_GROUP_LABELS, document.getElementById('navbody-references'), document.getElementById('mainpage-references'), renderPanelHtml);

/* ---------- Accueil : carte rendue au build, menu latéral = autres projets IA (site.yml) ---------- */
if (CURRENT === 'index'){
  document.getElementById('accueil-title').textContent = SITE.accueil.title;
  document.getElementById('accueil-content').innerHTML = SITE.accueil.html;
}
SITE.projets.forEach(p => {
  const a = document.createElement('a');
  a.className = 'nav-item nav-projet';
  a.href = p.url;
  a.target = '_blank';
  a.rel = 'noopener';
  a.innerHTML = '<span class="nav-projet-nom">' + escapeHtml(p.nom) + ' ↗</span><span class="nav-projet-desc">' + escapeHtml(p.desc) + '</span>';
  document.getElementById('nav-projets').appendChild(a);
});

/* ---------- Rendu Lexique (liste continue par lettre) ---------- */
function firstLetter(term){
  return term.replace(/[^A-Za-zÀ-ÿ].*$/, '').charAt(0).toUpperCase();
}
const navLettersEl = document.getElementById('nav-letters');
const lexContentEl = CURRENT === 'lexique' ? document.getElementById('lex-content') : document.createElement('div');
let currentLetter = null;
let letterSection = null;
function slugify(s){
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'');
}
function scrollMainRootToId(id){
  scrollElementIntoMainRoot(document.getElementById(id));
}
// Toutes les ancres internes du Lexique (lettres, tags de groupe/sous-groupe, puces de terme) pointent
// vers des ids absents de idToPage — sans ceci, chacune retomberait sur le saut d'ancre natif du
// navigateur (cf. scrollElementIntoMainRoot ci-dessus pour le bug que ça cause).
function wireLexAnchor(a, targetId){
  if (CURRENT !== 'lexique'){ a.href = 'lexique.html#' + targetId; return; }
  a.addEventListener('click', (e) => {
    e.preventDefault();
    // history.pushState plutôt que location.hash= : assigner .hash déclenche le même algorithme natif
    // "scroll to fragment" qu'un vrai clic de lien (ça décale la fenêtre, cf. scrollElementIntoMainRoot
    // ci-dessus) — pushState met à jour l'URL/l'historique sans provoquer ce scroll.
    if (window.location.hash.slice(1) !== targetId) history.pushState(null, '', '#' + targetId);
    scrollMainRootToId(targetId);
    window.scrollTo(0, 0);
  });
}
// Étiquette compacte d'une puce du nuage de tags : un terme "ACRONYME (développement)" ou
// "Nom complet (ACRONYME)" n'affiche que l'acronyme (le développement reste visible dans la liste alphabétique)
// Réduit une définition du Lexique (HTML : <code>, <a>, entités...) à du texte brut, pour l'afficher
// dans l'infobulle CSS (data-tooltip) des puces de la vue "Groupe" — content:attr() n'affiche que du texte.
// Formule TeX en texte lisible (α, Σ, (a)/(b)) : les extraits de recherche et les infobulles ne
// passent pas par KaTeX.
const TEX_SYMBOLS = {alpha:'α', beta:'β', gamma:'γ', delta:'δ', epsilon:'ε', eta:'η', theta:'θ', lambda:'λ', mu:'μ',
  nu:'ν', pi:'π', sigma:'σ', phi:'φ', Sigma:'Σ', Omega:'Ω', Phi:'Φ', sum:'Σ', prod:'Π', int:'∫', partial:'∂',
  nabla:'∇', infty:'∞', cdot:'·', cdots:'⋯', times:'×', pm:'±', approx:'≈', sim:'∼', propto:'∝', ne:'≠', le:'≤',
  ge:'≥', geq:'≥', ll:'≪', to:'→', rightarrow:'→', xrightarrow:'→', leftarrow:'←', Rightarrow:'⇒', in:'∈',
  cap:'∩', cup:'∪', setminus:'∖', mid:'|', parallel:'∥', lVert:'‖', rVert:'‖', top:'ᵀ', lceil:'⌈', rceil:'⌉'};
const TEX_SILENT = new Set(['left', 'right', 'big', 'Big', 'displaystyle']);
function texToText(tex){
  const tokens = tex.match(/\\[a-zA-Z]+|\\.|[{}]|[^\\{}]/g) || [];
  let i = 0;
  const group = () => {
    let out = '';
    while (i < tokens.length && tokens[i] !== '}') out += atom();
    i++;
    return out;
  };
  const wrap = s => s.trim().length > 1 && /[\s+\-=\/·×]/.test(s.trim()) ? '(' + s.trim() + ')' : s.trim();
  const arg = () => { while (tokens[i] === ' ') i++; return i < tokens.length ? atom() : ''; };
  function atom(){
    const tok = tokens[i++];
    if (tok === '{') return group();
    if (tok === '&') return ' ';
    if (tok === '_' || tok === '^'){ const a = arg().trim(); return a === 'ᵀ' ? a : tok + wrap(a); }
    if (tok[0] !== '\\') return tok;
    const name = tok.slice(1);
    if (/^[^a-zA-Z]$/.test(name)) return /[,;! \\]/.test(name) ? ' ' : name === '|' ? '‖' : name;
    if (name === 'frac' || name === 'dfrac' || name === 'tfrac'){ const a = arg(), b = arg(); return wrap(a) + '/' + wrap(b); }
    if (name === 'dbinom'){ const a = arg(), b = arg(); return 'C(' + a + ', ' + b + ')'; }
    if (name === 'sqrt') return '√' + wrap(arg());
    if (name === 'hat' || name === 'bar' || name === 'overline'){
      const a = arg().trim(); return a.length === 1 ? a + (name === 'hat' ? '\u0302' : '\u0304') : a;
    }
    if (name === 'textcolor'){ arg(); return arg(); }
    if (name === 'text' || name === 'mathcal' || name === 'mathbb' || name === 'underbrace') return arg();
    if (name === 'begin' || name === 'end'){ arg(); return ' '; }
    if (name === 'quad' || name === 'qquad') return ' ';
    if (TEX_SILENT.has(name)) return '';
    return TEX_SYMBOLS[name] || name;
  }
  let out = '';
  while (i < tokens.length) out += tokens[i] === '}' ? (i++, '') : atom();
  return out.replace(/\s+/g, ' ').trim();
}
// Copie d'un élément dont les formules ($…$, $$…$$) sont écrites en texte ; le code reste tel quel.
function plainMathText(element){
  const copy = element.cloneNode(true);
  const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
  for (let node; (node = walker.nextNode());){
    if (node.parentElement && node.parentElement.closest('code, pre')) continue;
    node.nodeValue = node.nodeValue.replace(/\$\$([\s\S]+?)\$\$|\$([^$]+?)\$/g, (m, bloc, ligne) => texToText(bloc || ligne));
  }
  return copy.textContent;
}
function stripHtmlToText(html){
  const tmp = document.createElement('div');
  tmp.innerHTML = html;
  return plainMathText(tmp).replace(/\s+/g, ' ').trim();
}
function chipLabel(t){
  const m = t.match(/^(.+?)\s*\(([^)]+)\)$/);
  if (!m) return t;
  const [, before, inside] = m;
  const isAcronym = s => s.length >= 2 && s.length <= 8 && /^[A-ZÀ-Ý0-9][A-ZÀ-Ý0-9-]*$/.test(s);
  if (isAcronym(before)) return before;
  if (isAcronym(inside)) return inside;
  return t;
}
LEXIQUE_TERMS.forEach((entry) => {
  const letter = firstLetter(entry.t);
  if (letter !== currentLetter){
    currentLetter = letter;
    const navLink = document.createElement('a');
    navLink.className = 'nav-letter';
    const letterTargetId = 'lex-' + letter.toLowerCase();
    navLink.href = '#' + letterTargetId;
    navLink.textContent = letter;
    wireLexAnchor(navLink, letterTargetId);
    navLettersEl.appendChild(navLink);

    letterSection = document.createElement('section');
    letterSection.className = 'lex-letter';
    letterSection.id = 'lex-' + letter.toLowerCase();
    const heading = document.createElement('h2');
    heading.className = 'lex-letter-heading';
    heading.textContent = letter;
    letterSection.appendChild(heading);
    lexContentEl.appendChild(letterSection);
  }
  const entryEl = document.createElement('div');
  entryEl.className = 'lex-entry';
  entryEl.id = 'lexterm-' + slugify(entry.t);
  const termEl = document.createElement('div');
  termEl.className = 'lex-term';
  termEl.textContent = entry.t;
  const defEl = document.createElement('p');
  defEl.className = 'lex-def';
  defEl.innerHTML = entry.d;
  entryEl.appendChild(termEl);
  entryEl.appendChild(defEl);
  letterSection.appendChild(entryEl);
});

/* ---------- Rendu Lexique (regroupé par page/groupe/sous-groupe/sous-sous-groupe RÉELS du site — noms seuls, liens vers la liste alphabétique ci-dessus) ---------- */
// Le regroupement du Lexique reprend TEL QUEL le group/subgroup/subsubgroup de la section réelle
// ciblée par chaque terme — aucun renommage/fusion/éclatement propre au Lexique : les groupes
// affichés ici DOIVENT correspondre aux sections/sous-sections réelles du site (sidebar
// Modélisation/Maths/Industrialisation/Syntaxes), pas à un découpage inventé pour équilibrer la
// taille des cadres. Seule subtilité : certaines clés `group` (ml, dl, aieng, rl) sont réutilisées
// avec un sens DIFFÉRENT sur la page Syntaxes que sur Modélisation/Industrialisation (ex: `ml` =
// "Machine Learning" côté Modélisation mais "Scikit-learn" côté Syntaxes, cf.
// `SYNTAXES_GROUP_LABELS` vs `MODELISATION_GROUP_LABELS`) — la clé de groupe Lexique est donc
// composée `page-group` pour ne jamais confondre les deux, avec le libellé réel de CHAQUE page
// (repris directement des `*_GROUP_LABELS` de chaque page, jamais dupliqué à la main ici).
const idToPage = {};
MODELISATION_SECTIONS.forEach(s => idToPage[s.id] = 'modelisation');
MATHS_SECTIONS.forEach(s => idToPage[s.id] = 'maths');
INDUSTRIALISATION_SECTIONS.forEach(s => idToPage[s.id] = 'industrialisation');
SYNTAXES_SECTIONS.forEach(s => idToPage[s.id] = 'syntaxes');
REFERENCES_SECTIONS.forEach(s => idToPage[s.id] = 'references');
function lexGroupKey(page, group){ return page ? (page + '-' + group) : 'other'; }
const LEX_GROUP_LABELS = {other: "Autres / transverses"};
Object.entries({modelisation: MODELISATION_GROUP_LABELS, maths: MATHS_GROUP_LABELS, industrialisation: INDUSTRIALISATION_GROUP_LABELS, syntaxes: SYNTAXES_GROUP_LABELS})
  .forEach(([page, labels]) => { Object.entries(labels).forEach(([group, label]) => { LEX_GROUP_LABELS[lexGroupKey(page, group)] = label; }); });
// Union des 3 onglets de cartes concept (Modélisation/Maths/Industrialisation) — le
// regroupement du Lexique se fait par `group`/`subgroup`/`subsubgroup` réels (cf.
// doc-implementation/lexique-tech.md).
const ALL_CONCEPT_SECTIONS = [...MODELISATION_SECTIONS, ...MATHS_SECTIONS, ...INDUSTRIALISATION_SECTIONS];
// Section (id -> page/group/subgroup/subsubgroup réels) connue à partir des cartes
// Modélisation/Maths/Industrialisation & Syntaxes déjà chargées
const lexIdToSection = {};
ALL_CONCEPT_SECTIONS.forEach(s => lexIdToSection[s.id] = {page: idToPage[s.id], group:s.group, subgroup:s.subgroup || null, subsubgroup:s.subsubgroup || null});
SYNTAXES_SECTIONS.forEach(s => { if(!(s.id in lexIdToSection)) lexIdToSection[s.id] = {page: idToPage[s.id], group:s.group, subgroup:s.subgroup || null, subsubgroup:s.subsubgroup || null}; });
// Ordre des groupes / sous-groupes / sous-sous-groupes = ordre des sections dans SITE
// (mêmes priorités que la sidebar réelle Modélisation/Maths/Industrialisation/Syntaxes).
const lexGroupOrder = [];
const lexSubgroupOrderByGroup = {};
const lexSubsubgroupOrderByGroupSubgroup = {};
[...ALL_CONCEPT_SECTIONS, ...SYNTAXES_SECTIONS].forEach(s => {
  const group = lexGroupKey(idToPage[s.id], s.group);
  const subgroup = s.subgroup || 'Général';
  if (!lexGroupOrder.includes(group)) lexGroupOrder.push(group);
  if (!lexSubgroupOrderByGroup[group]) lexSubgroupOrderByGroup[group] = [];
  if (!lexSubgroupOrderByGroup[group].includes(subgroup)) lexSubgroupOrderByGroup[group].push(subgroup);
  if (s.subsubgroup){
    const subsubKey = group + '|' + subgroup;
    if (!lexSubsubgroupOrderByGroupSubgroup[subsubKey]) lexSubsubgroupOrderByGroupSubgroup[subsubKey] = [];
    if (!lexSubsubgroupOrderByGroupSubgroup[subsubKey].includes(s.subsubgroup)) lexSubsubgroupOrderByGroupSubgroup[subsubKey].push(s.subsubgroup);
  }
});
lexGroupOrder.push('other');

// Regroupe les termes du Lexique par group -> subgroup -> subsubgroup (optionnel), dans l'ordre défini ci-dessus
const lexByGroup = {};
LEXIQUE_TERMS.forEach(entry => {
  const m = entry.d.match(/href="#([\w-]+)"/);
  const id = m ? m[1] : null;
  const section = id ? lexIdToSection[id] : null;
  const page = section ? section.page : null;
  const rawGroup = section ? section.group : null;
  const subgroup = (section && section.subgroup) || 'Général';
  const subsubgroup = section ? section.subsubgroup : null;
  const group = lexGroupKey(page, rawGroup);
  if (!lexByGroup[group]) lexByGroup[group] = {};
  if (!lexByGroup[group][subgroup]) lexByGroup[group][subgroup] = {_flat: []};
  const bucket = lexByGroup[group][subgroup];
  if (subsubgroup){
    if (!bucket[subsubgroup]) bucket[subsubgroup] = [];
    bucket[subsubgroup].push(entry);
  } else {
    bucket._flat.push(entry);
  }
});

const navLexGroupsEl = document.getElementById('nav-lex-groups');
const lexGroupedEl = CURRENT === 'lexique' ? document.getElementById('lex-grouped') : document.createElement('div');
lexGroupOrder.filter(g => lexByGroup[g]).forEach(group => {
  // Nuage de tags de la sidebar, sur 2 niveaux : le groupe (tag plein), puis ses sous-groupes
  // (petits tags juste en dessous) — toujours visibles, pas d'accordéon à déplier.
  // `group` (clé composée `page-group`, cf. plus haut) est déjà un nom de classe CSS valide —
  // pas besoin d'une table de correspondance séparée ; la classe sert au ciblage JS/DOM (aucune
  // couleur par catégorie).
  const groupCardClass = group;
  const navTagGroup = document.createElement('div');
  navTagGroup.className = 'nav-tag-group';
  const navTag = document.createElement('a');
  navTag.className = 'nav-tag ' + groupCardClass;
  const groupTargetId = 'lexg-' + slugify(group);
  navTag.href = '#' + groupTargetId;
  navTag.innerHTML = LEX_GROUP_LABELS[group] || group;
  wireLexAnchor(navTag, groupTargetId);
  navTagGroup.appendChild(navTag);
  const navSubTagRow = document.createElement('div');
  navSubTagRow.className = 'nav-tag-sub-row';
  navTagGroup.appendChild(navSubTagRow);
  navLexGroupsEl.appendChild(navTagGroup);

  const groupBlock = document.createElement('div');
  groupBlock.className = 'lex-group-card ' + groupCardClass;
  groupBlock.id = 'lexg-' + slugify(group);
  const groupHeading = document.createElement('h2');
  groupHeading.className = 'lex-group-card-title';
  groupHeading.innerHTML = LEX_GROUP_LABELS[group] || group;
  groupBlock.appendChild(groupHeading);
  lexGroupedEl.appendChild(groupBlock);

  const subgroups = Object.keys(lexByGroup[group]);
  const orderedSubgroups = (lexSubgroupOrderByGroup[group] || []).filter(sg => subgroups.includes(sg))
    .concat(subgroups.filter(sg => !(lexSubgroupOrderByGroup[group] || []).includes(sg)));
  orderedSubgroups.forEach(subgroup => {
    const subgroupId = 'lexg-' + slugify(group) + '-' + slugify(subgroup);
    const navSubTag = document.createElement('a');
    navSubTag.className = 'nav-tag-sub ' + groupCardClass;
    navSubTag.href = '#' + subgroupId;
    navSubTag.textContent = subgroup;
    wireLexAnchor(navSubTag, subgroupId);
    navSubTagRow.appendChild(navSubTag);

    const subgroupCard = document.createElement('div');
    subgroupCard.className = 'lex-subgroup-card';
    subgroupCard.id = subgroupId;
    const subgroupTitle = document.createElement('h3');
    subgroupTitle.className = 'lex-subgroup-card-title';
    subgroupTitle.textContent = subgroup;
    subgroupCard.appendChild(subgroupTitle);

    function appendChips(container, entries){
      const chipsWrap = document.createElement('div');
      chipsWrap.className = 'lex-term-chips';
      // Si raccourcir deux termes du même paquet donne la même étiquette (ex: "Soft Margin (SVM)" et
      // "Support Vector Machine (SVM)" -> "SVM" tous les deux), on revient au nom complet pour lever l'ambiguïté
      const labels = entries.map(e => chipLabel(e.t));
      const counts = {};
      labels.forEach(l => { counts[l] = (counts[l] || 0) + 1; });
      entries.forEach((entry, i) => {
        const chip = document.createElement('a');
        chip.className = 'lex-term-chip';
        const targetId = 'lexterm-' + slugify(entry.t);
        chip.href = '#' + targetId;
        chip.textContent = counts[labels[i]] > 1 ? entry.t : labels[i];
        chip.dataset.tooltip = stripHtmlToText(entry.d);
        wireLexAnchor(chip, targetId);
        chipsWrap.appendChild(chip);
      });
      container.appendChild(chipsWrap);
    }

    const bucket = lexByGroup[group][subgroup];
    if (bucket._flat.length) appendChips(subgroupCard, bucket._flat);
    const subsubKey = group + '|' + subgroup;
    const subsubNames = Object.keys(bucket).filter(k => k !== '_flat');
    const orderedSubsub = (lexSubsubgroupOrderByGroupSubgroup[subsubKey] || []).filter(n => subsubNames.includes(n))
      .concat(subsubNames.filter(n => !(lexSubsubgroupOrderByGroupSubgroup[subsubKey] || []).includes(n)));
    orderedSubsub.forEach(subsubgroup => {
      const subsubBlock = document.createElement('div');
      subsubBlock.className = 'lex-subsubgroup';
      const subsubTitle = document.createElement('h4');
      subsubTitle.className = 'lex-subsubgroup-title';
      subsubTitle.textContent = subsubgroup;
      subsubBlock.appendChild(subsubTitle);
      appendChips(subsubBlock, bucket[subsubgroup]);
      subgroupCard.appendChild(subsubBlock);
    });

    groupBlock.appendChild(subgroupCard);
  });
});

// Empêche l'infobulle d'une puce proche du bord gauche/droit de déborder de #main-root : ce
// conteneur a overflow-y:auto, donc son overflow-x est automatiquement clippé (règle CSS Overflow
// Level 3), et une infobulle centrée sur une petite puce en tout début de ligne finit tronquée sous
// la sidebar. On décale l'infobulle (variable CSS --tt-shift) juste avant qu'elle s'affiche.
const LEX_TOOLTIP_WIDTH = 240, LEX_TOOLTIP_MARGIN = 10;
lexGroupedEl.addEventListener('mouseover', (e) => {
  const chip = e.target.closest('.lex-term-chip[data-tooltip]');
  if (!chip) return;
  const chipRect = chip.getBoundingClientRect();
  const rootRect = document.getElementById('main-root').getBoundingClientRect();
  const halfWidth = LEX_TOOLTIP_WIDTH / 2;
  const centerX = chipRect.left + chipRect.width / 2;
  let shift = 0;
  if (centerX - halfWidth < rootRect.left + LEX_TOOLTIP_MARGIN){
    shift = (rootRect.left + LEX_TOOLTIP_MARGIN) - (centerX - halfWidth);
  } else if (centerX + halfWidth > rootRect.right - LEX_TOOLTIP_MARGIN){
    shift = (rootRect.right - LEX_TOOLTIP_MARGIN) - (centerX + halfWidth);
  }
  chip.style.setProperty('--tt-shift', shift + 'px');
});

/* ---------- Navigation entre pages (onglets) ---------- */
const PAGES = ['accueil', 'modelisation', 'maths', 'industrialisation', 'syntaxes', 'lexique', 'references'];
const DEFAULT_ID = {modelisation: MODELISATION_SECTIONS[0].id, maths: MATHS_SECTIONS[0].id, industrialisation: INDUSTRIALISATION_SECTIONS[0].id, syntaxes: SYNTAXES_SECTIONS[0].id, references: REFERENCES_SECTIONS[0].id};
const lastSectionForPage = {};
let currentPage = 'accueil';
// idToPage est défini plus haut (avant le rendu Lexique, qui en a besoin pour désambiguïser les
// clés de groupe réutilisées entre pages, cf. commentaire "Rendu Lexique" ci-dessus).

function showPage(page){
  if (!PAGES.includes(page)) return;
  currentPage = page;
  document.body.dataset.page = page;
  document.querySelectorAll('.top-tab').forEach(el => el.classList.toggle('active', el.dataset.page === page));
  document.querySelectorAll('.page-navbody').forEach(el => el.classList.toggle('active', el.id === 'navbody-' + page));
  document.querySelectorAll('.page-main').forEach(el => el.classList.toggle('active', el.id === 'mainpage-' + page));
}

function showSection(id){
  const page = idToPage[id];
  if (page){
    lastSectionForPage[page] = id;
    if (page !== currentPage) showPage(page);
  }
  document.querySelectorAll('.nav-item').forEach(el => {
    el.classList.toggle('active', el.dataset.target === id);
  });
  document.querySelectorAll('.panel').forEach(el => {
    el.classList.toggle('active', el.id === 'panel-' + id);
  });
  const activeBtn = document.querySelector('.nav-item[data-target="' + id + '"]');
  if (activeBtn){
    // Tous les niveaux : groupe, sous-groupe et sous-sous-groupe
    for (let box = activeBtn.closest('.nav-subgroup, .nav-group'); box; box = box.parentElement.closest('.nav-subgroup, .nav-group')){
      box.classList.remove('collapsed');
    }
  }
  document.getElementById('main-root').scrollTo(0, 0);
  window.scrollTo(0, 0);
}

document.querySelectorAll('.top-tab').forEach(tab => {
  const page = tab.dataset.page;
  tab.href = urlOf(DEFAULT_ID[page] || (page === 'accueil' ? 'index' : page));
});

// Page qui porte une cible : section, onglet, lexique, accueil ou ancre interne
function pageOf(id){
  if (idToPage[id]) return id;
  if (SITE.ancres[id]) return SITE.ancres[id];
  if (DEFAULT_ID[id]) return DEFAULT_ID[id];
  if (id === 'accueil') return 'index';
  return id.startsWith('lex') ? 'lexique' : null;
}
function adresse(id){
  const pid = pageOf(id);
  return urlOf(pid) + (id === pid || PAGES.includes(id) ? '' : '#' + id);
}
function scrollToAnchor(id){
  const target = id && document.getElementById(id);
  if (!target){ document.getElementById('main-root').scrollTo(0, 0); window.scrollTo(0, 0); return; }
  if (petitEcran.matches) target.scrollIntoView();
  else { scrollElementIntoMainRoot(target); window.scrollTo(0, 0); }
}
// Cible d'une autre page : on y va ; sinon on défile jusqu'à elle
function go(id){
  const pid = pageOf(id);
  if (!pid) return;
  if (pid !== CURRENT){ location.assign(adresse(id)); return; }
  history.pushState(null, '', id === CURRENT ? location.pathname : '#' + id);
  scrollToAnchor(id);
}
const lireAncre = () => decodeURIComponent(location.hash.slice(1));
window.addEventListener('hashchange', () => scrollToAnchor(lireAncre()));

// Liens `#id` (Lexique, schémas) : l'adresse de leur page quand elle est ailleurs
document.querySelectorAll('#main-root a[href^="#"]').forEach(a => {
  const id = decodeURIComponent(a.getAttribute('href').slice(1));
  const pid = id && pageOf(id);
  if (pid && pid !== CURRENT) a.setAttribute('href', adresse(id));
});
if (location.protocol === 'file:')
  document.querySelectorAll('#main-root a[href^="./"]').forEach(a => a.setAttribute('href', a.getAttribute('href').replace('./', 'index.html')));
// Les liens qui gèrent déjà leur clic (Lexique, schémas) ont appelé preventDefault avant.
document.addEventListener('click', e => {
  if (e.defaultPrevented) return;
  const a = e.target.closest('a[href^="#"]');
  const id = a ? decodeURIComponent(a.getAttribute('href').slice(1)) : '';
  if (!id) return;
  e.preventDefault();
  go(id);
});

// Une adresse « #section » d'une autre page mène à cette page
const ancreInitiale = lireAncre();
if (ancreInitiale && pageOf(ancreInitiale) && pageOf(ancreInitiale) !== CURRENT) location.replace(adresse(ancreInitiale));
else {
  if (idToPage[CURRENT]) showSection(CURRENT);
  else showPage(CURRENT === 'index' ? 'accueil' : CURRENT);
  if (ancreInitiale) scrollToAnchor(ancreInitiale);
}
