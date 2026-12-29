/* Ce que la recherche commune attend d'un site, pour la page du lexique */
const SITE = {nom: LEXIQUIA.nom, projets: LEXIQUIA.sites, lexiqueCommun: LEXIQUIA.url, lexiqueIci: true,
              pages: [{key: "lexique", label: LEXIQUIA.nom}]};
const idToPage = {}, CURRENT = "";
const lireAncre = () => decodeURIComponent(location.hash.slice(1));
function el(tag, className, text){
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
