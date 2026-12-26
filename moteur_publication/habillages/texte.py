"""Habillage `texte` : une section est un document Markdown, rendu en HTML courant."""

import html
import re

from .. import statique
from ..rendu import BuildError, Renderer, describe, relative, slugify, split_front_matter


class Texte:
    # les liens vers un onglet (#clé) mènent à sa première section
    liens_onglets = False
    # l'accueil figure dans le plan statique
    plan_accueil = False
    # les définitions du lexique restent dans content.js
    lexique_dans_donnees = False

    def __init__(self, cfg):
        self.cfg = cfg

    def pages(self, site):
        for page in site["pages"]:
            page.setdefault("type", "sections")
            page.setdefault("groups", {})
            page.setdefault("modules", {})
        return site

    def renderer(self, published):
        return Renderer(self.cfg, published)

    def section(self, renderer, page, group, path, meta, body):
        cfg = self.cfg
        for extension in cfg.extensions.values():
            if hasattr(extension, "avant"):
                body = extension.avant(cfg, meta, body, meta["id"], path)
        body_html, anchors = renderer.render(body, path, meta["id"], meta.get("type") == "syntax")
        section = {
            "id": meta["id"], "page": page, "group": group, "subgroup": meta.get("subgroup"),
            "title": meta["title"], "nav": meta.get("nav"), "icon": None, "aka": None, "deprecie": False,
            "html": body_html, "anchors": anchors, "source": relative(cfg, path),
            "description": meta.get("description") or describe(body_html),
        }
        for extension in cfg.extensions.values():
            if hasattr(extension, "apres"):
                extension.apres(cfg, renderer, meta, section, path)
        return section

    def ordonner(self, sections):
        """Les sections d'un même sous-groupe sont contiguës dans le menu : regroupement dans l'ordre de
        première apparition, ordre des fichiers conservé, les sections déconseillées en fin de sous-groupe."""
        groupes, sous_groupes = {}, {}
        for sec in sections:
            cle = (sec["page"], sec["group"])
            groupes.setdefault(cle, len(groupes))
            sous_groupes.setdefault((*cle, sec["subgroup"]), len(sous_groupes))
        return sorted(sections, key=lambda s: (groupes[s["page"], s["group"]],
                                               sous_groupes[s["page"], s["group"], s["subgroup"]], s["deprecie"]))

    def lexique(self, renderer):
        """Termes de content/lexique.md, un par titre `## Terme`, triés."""
        path = self.cfg.content / "lexique.md"
        if not path.exists():
            return []
        terms = []
        parts = re.split(r"^## +(.+)$", path.read_text(encoding="utf-8"), flags=re.M)
        for term, body in zip(parts[1::2], parts[2::2]):
            term = term.strip()
            body_html, _ = renderer.render(body.strip(), path)
            target = re.search(r'href="#([\w-]+)"', body_html)
            terms.append({"t": term, "id": "lexterm-" + slugify(term), "html": body_html,
                          "target": target.group(1) if target else None})
        return sorted(terms, key=lambda e: slugify(e["t"]))

    def accueil(self, site, renderer):
        """Page d'accueil (content/accueil.md), si site.yml déclare une page de type `accueil`."""
        pages = [p for p in site["pages"] if p.get("type") == "accueil"]
        if not pages:
            return None
        path = self.cfg.content / "accueil.md"
        if not path.is_file():
            raise BuildError(f"{path}: fichier absent, requis par la page `{pages[0]['key']}` de site.yml")
        meta, body = split_front_matter(path.read_text(encoding="utf-8"), path)
        body_html, anchors = renderer.render(body, path, pages[0]["key"])
        return {"title": meta.get("title", pages[0]["label"]), "html": body_html, "anchors": anchors}

    def controles(self, sections, lexique):
        """Ancres en plus et erreurs propres à l'habillage."""
        return [], []

    def titres(self, site, sections):
        labels = {p["key"]: p["label"] for p in site["pages"]}
        titres = {}
        for sec in sections:
            champs = {"titre": sec["title"], "rubrique": labels[sec["page"]], "nom": self.cfg.nom}
            motif = self.cfg.titres_pages.get(sec["page"], self.cfg.titres_pages.get("*", "{titre}"))
            for extension in self.cfg.extensions.values():
                if hasattr(extension, "motif_titre"):
                    motif = extension.motif_titre(self.cfg, sec) or motif
            titres[sec["id"]] = motif.format(**champs)
        return titres

    def description(self, section):
        return section["description"]

    def panneau(self, section):
        icon = f'<img class="panel-icon" src="{section["icon"]}" alt="">' if section.get("icon") else ""
        return (f'<section class="panel active"><div class="panel-header">{icon}<div class="panel-titles">'
                f'<h1>{html.escape(section["title"])}</h1></div></div><div class="md">{section["html"]}</div></section>')

    def panneau_accueil(self, accueil):
        return self.panneau({"title": accueil["title"], "html": accueil["html"]})

    def panneau_lexique(self, entries):
        return f'<div class="page-main active"><div class="page-header"><h1>Lexique</h1></div>{entries}</div>'

    def fichiers(self):
        statique.copier(self.cfg)

    def gabarit(self):
        return statique.gabarit(self.cfg)

    def inserer(self, page, contenu):
        return page.replace('<main id="main-root"></main>', f'<main id="main-root">{contenu}</main>', 1)
