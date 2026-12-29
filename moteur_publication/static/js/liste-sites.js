
/* Liste des sites dans la page (sans le groupe, première entrée du menu) */
document.querySelectorAll("[data-sites]").forEach(liste => {
  liste.replaceChildren(...SITES.slice(1).map(({nom, url}) => {
    const lien = document.createElement("a");
    lien.className = "nav-item";
    lien.href = url;
    lien.textContent = nom;
    return lien;
  }));
});
