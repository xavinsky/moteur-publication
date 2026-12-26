"""Moteur de publication de sites de documentation statiques."""

import datetime
import json
import sys

from . import habillages
from .config import Config
from .contenu import check_ids_and_links, content_entries, copy_media, git_dates, load_sections
from .pages import write_pages
from .rendu import BuildError, relative, texte

__all__ = ["publier", "construire", "BuildError"]


def construire(racine):
    """Construit dans <racine>/www le site décrit par <racine>/content."""
    cfg = Config(racine)
    habillage = habillages.creer(cfg)
    site = habillage.pages(cfg.site)
    for extension in cfg.extensions.values():
        if hasattr(extension, "preparer"):
            extension.preparer(cfg)
    entries = content_entries(cfg, site)
    published = {relative(cfg, path): meta["id"] for _, _, path, meta, _ in entries}
    for extension in cfg.extensions.values():
        if hasattr(extension, "aliases"):
            published.update(extension.aliases(cfg, entries))
    renderer = habillage.renderer(published)
    sections = load_sections(habillage, entries, renderer)
    lexique = habillage.lexique(renderer)
    accueil = habillage.accueil(site, renderer)
    check_ids_and_links(cfg, habillage, site, sections, lexique, accueil, renderer)
    for sec in sections:
        sec.pop("anchors", None)
    sources = sorted({sec["source"] for sec in sections} | {cfg.content_rel})
    dates = git_dates(cfg, sources)
    habillage.fichiers()
    url_count, home, ancres = write_pages(cfg, site, habillage, sections, lexique, accueil, dates)
    media = getattr(renderer, "media", None)
    if media is not None:
        copy_media(cfg, media)
    for sec in sections:
        sec.pop("description", None)
    updated = max(dates.values(), default=datetime.date.today().isoformat())
    recherche = {s["id"]: texte(s.pop("html")) for s in sections}
    if habillage.lexique_dans_donnees:
        for sec in sections:
            del sec["source"]
        recherche.update({e["id"]: texte(e["html"]) for e in lexique})
    else:
        recherche.update({e["id"]: texte(e.pop("html")) for e in lexique})
    data = {
        "title": site["title"],
        "updated": datetime.date.fromisoformat(updated).strftime("%d/%m/%Y"),
        "pages": site["pages"],
        "ancres": ancres,
        "projets": cfg.projets,
        "sections": sections,
        "lexique": lexique,
    }
    if not habillage.liens_onglets:
        data["home"] = home
    if accueil:
        data["accueil"] = {"title": accueil["title"]}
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
    print(f"{relative(cfg, output)} : {len(sections)} sections, {len(lexique)} termes")
    print(f"{relative(cfg, cfg.www)}/sitemap.xml : {url_count} URL")


def publier(racine):
    """`construire`, avec un message d'erreur lisible et un code de sortie non nul."""
    try:
        construire(racine)
    except BuildError as err:
        sys.exit(f"Erreur de build :\n{err}")
