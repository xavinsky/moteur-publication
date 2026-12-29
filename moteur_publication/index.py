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


def construire_index(cfg, habillage, site, sections, lexique, home, cibles):
    """Entrées `[id, adresse, page, titre, texte]` des sections et `[id, adresse, terme, texte, html]` du
    lexique. À appeler avant que le HTML ne soit retiré des sections et du lexique."""
    onglets = {p["key"] for p in site["pages"]} - {"lexique"} if habillage.liens_onglets else set()
    adresse = lambda page: "" if page == home else f"{page}.html"
    return {
        "site": cfg.nom,
        "url": cfg.url,
        "maths": "maths" in (cfg.blocs or []),
        "pages": {p["key"]: p["label"] for p in site["pages"]},
        "sections": [[s["id"], adresse(s["id"]), s["page"],
                      f"{s['title']} ({s['aka']})" if s.get("aka") else s["title"], texte(s["html"])]
                     for s in sections],
        "lexique": [[e["id"], f"lexique.html#{e['id']}", e["t"], texte(e["html"]),
                     _liens(e["html"], cfg, home, cibles, onglets)] for e in lexique],
    }


def ecrire_index(chemin, index):
    donnees = json.dumps(index, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    chemin.write_text(f"moteurIndex({donnees});\n", encoding="utf-8")
