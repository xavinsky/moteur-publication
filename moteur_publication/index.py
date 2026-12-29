"""Index d'un site, data/index.js : ses sections et son lexique, lus par la recherche de tous les sites du
groupe et par LexiquIA. Les adresses et les liens des définitions sont relatifs à l'URL du site."""

import json
import re

from .rendu import texte


def _liens(body, cfg, home, cibles, onglets):
    """Liens d'une définition rendus absolus, pour être suivis depuis un autre site."""
    def absolu(m):
        href = m[2]
        if re.match(r"[a-z]+:|/", href):
            return m[0]
        if href.startswith("#"):
            ancre = href[1:]
            page = cibles.get(ancre, home)
            href = "" if page == home else f"{page}.html"
            if ancre != page and ancre not in onglets:
                href += f"#{ancre}"
        return f'{m[1]}{cfg.url}{href.removeprefix("./")}"'
    return re.sub(r'(<(?:a|img)\b[^>]*?\s(?:href|src)=")([^"]*)"', absolu, body)


def _chapitre(body, cibles, sections):
    """Section qu'un terme renvoie à lire : la première vers laquelle pointe sa définition."""
    for ancre in re.findall(r'href="#([^"]+)"', body):
        cible = cibles.get(ancre)
        if cible in sections:
            return cible
    return None


def construire_index(cfg, habillage, site, sections, lexique, home, cibles):
    """Entrées `[id, adresse, page, titre, texte]` des sections et `[id, adresse, terme, texte, html, section]`
    du lexique, où `section` est celle qui l'explique. `plan` place chaque section dans le menu, dans son
    ordre : `[id, onglet, groupe, sous-groupe, sous-sous-groupe]`. À appeler avant que le HTML ne soit
    retiré des sections et du lexique."""
    onglets = {p["key"] for p in site["pages"]} - {"lexique"} if habillage.liens_onglets else set()
    adresse = lambda page: "" if page == home else f"{page}.html"
    pages = {p["key"]: p for p in site["pages"]}
    ids = {s["id"] for s in sections}
    # le nom sous lequel le groupe présente le site
    nom = next((p["nom"] for p in cfg.groupe.get("projets", []) if p["url"] == cfg.url), cfg.nom)
    return {
        "site": nom,
        "url": cfg.url,
        "maths": "maths" in (cfg.blocs or []),
        "pages": {p["key"]: p["label"] for p in site["pages"]},
        "sections": [[s["id"], adresse(s["id"]), s["page"],
                      f"{s['title']} ({s['aka']})" if s.get("aka") else s["title"], texte(s["html"])]
                     for s in sections],
        "plan": [[s["id"], pages[s["page"]]["label"], pages[s["page"]]["groups"][s["group"]],
                  s.get("subgroup"), s.get("subsubgroup")] for s in sections],
        "lexique": [[e["id"], f"lexique.html#{e['id']}", e["t"], texte(e["html"]),
                     _liens(e["html"], cfg, home, cibles, onglets), _chapitre(e["html"], cibles, ids)]
                    for e in lexique],
    }


def ecrire_index(chemin, index):
    donnees = json.dumps(index, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    chemin.write_text(f"moteurIndex({donnees});\n", encoding="utf-8")
