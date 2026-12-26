"""Moteur de publication de sites de documentation statiques."""

import datetime
import json
import sys

from . import cartes
from .config import Config
from .contenu import (check_ids_and_links, content_entries, copy_media, git_dates, load_lexique,
                      load_accueil,
                      load_pages, load_sections)
from .pages import write_pages
from .rendu import BuildError, Renderer, relative, texte
from .statique import copier, gabarit

__all__ = ["publier", "construire", "BuildError"]


def construire(racine):
    """Construit dans <racine>/www le site décrit par <racine>/content."""
    cfg = Config(racine)
    if cfg.format == "cartes":
        cartes.construire(cfg)
        return
    site = load_pages(cfg.site)
    for extension in cfg.extensions.values():
        if hasattr(extension, "preparer"):
            extension.preparer(cfg)
    entries = content_entries(cfg, site)
    published = {relative(cfg, path): meta["id"] for _, _, path, meta, _ in entries}
    for extension in cfg.extensions.values():
        if hasattr(extension, "aliases"):
            published.update(extension.aliases(cfg, entries))
    renderer = Renderer(cfg, published)
    sections = load_sections(cfg, entries, renderer)
    lexique = load_lexique(cfg, renderer)
    accueil = load_accueil(cfg, site, renderer)
    check_ids_and_links(cfg, site, sections, lexique, accueil, renderer)
    if accueil:
        del accueil["anchors"]
    for sec in sections:
        del sec["anchors"]
    sources = sorted({sec["source"] for sec in sections} | {cfg.content_rel})
    dates = git_dates(cfg, sources)
    copier(cfg)
    page_count, home, ancres = write_pages(cfg, site, gabarit(cfg), sections, lexique, accueil, dates)
    copy_media(cfg, renderer.media)
    for sec in sections:
        del sec["description"]
    updated = max(dates.values(), default=datetime.date.today().isoformat())
    recherche = {s["id"]: texte(s.pop("html")) for s in sections}
    recherche.update({e["id"]: texte(e.pop("html")) for e in lexique})
    data = {
        "title": site["title"],
        "updated": datetime.date.fromisoformat(updated).strftime("%d/%m/%Y"),
        "pages": site["pages"],
        "home": home,
        "ancres": ancres,
        "projets": site.get("projets", cfg.groupe.get("projets", [])),
        "sections": sections,
        "lexique": lexique,
    }
    if accueil:
        del accueil["html"]
        data["accueil"] = accueil
    if cfg.onglet_github:
        data["github"] = cfg.github
    output = cfg.www / "data" / "content.js"
    output.parent.mkdir(parents=True, exist_ok=True)
    output.with_name("search.js").write_text(
        "const SEARCH = " + json.dumps(recherche, ensure_ascii=False) + ";\n", encoding="utf-8")
    output.write_text(
        "// Généré par moteur-publication depuis content/ : ne pas éditer à la main.\n"
        "const SITE = " + json.dumps(data, ensure_ascii=False, indent=1) + ";\n",
        encoding="utf-8",
    )
    print(f"{relative(cfg, output)} : {len(sections)} sections, {len(lexique)} termes, "
          f"{len(renderer.media)} images")
    print(f"{relative(cfg, cfg.www)}/*.html : {page_count} pages, sitemap.xml : {page_count} URL")


def publier(racine):
    """`construire`, avec un message d'erreur lisible et un code de sortie non nul."""
    try:
        construire(racine)
    except BuildError as err:
        sys.exit(f"Erreur de build :\n{err}")
