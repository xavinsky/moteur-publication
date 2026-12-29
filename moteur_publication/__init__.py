"""Moteur de publication de sites de documentation statiques."""

import datetime
import json
import sys

from . import habillages
from .config import Config
from .contenu import check_ids_and_links, content_entries, copy_media, git_dates, load_sections
from .index import construire_index, ecrire_index
from .pages import write_pages
from .rendu import BuildError, relative, texte

__all__ = ["publier", "construire", "BuildError"]


def construire(racine):
    """Construit dans <racine>/www le site décrit par <racine>/content."""
    cfg = Config(racine)
    habillage = habillages.creer(cfg)
    site = habillage.pages(cfg.site)
    if cfg.lexique_commun:
        for page in site["pages"]:
            if page["key"] == "lexique":
                page["label"] = cfg.lexique_titre = cfg.lexique_commun["nom"]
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
    index = construire_index(cfg, habillage, site, sections, lexique, home, ancres)
    for sec in sections:
        del sec["html"]
        if habillage.lexique_dans_donnees:
            del sec["source"]
    if not habillage.lexique_dans_donnees:
        for entree in lexique:
            del entree["html"]
    if cfg.lexique_commun:
        lexique = []
    data = {
        "title": site["title"],
        "updated": datetime.date.fromisoformat(updated).strftime("%d/%m/%Y"),
        "pages": site["pages"],
        "ancres": ancres,
        "projets": cfg.projets,
        "sections": sections,
        "lexique": lexique,
    }
    if cfg.lexique_commun:
        data["lexiqueCommun"] = cfg.lexique_commun["url"]
    if not habillage.liens_onglets:
        data["home"] = home
    if accueil:
        data["accueil"] = {"title": accueil["title"]}
    if cfg.onglet_github:
        data["github"] = cfg.github
    output = cfg.www / "data" / "content.js"
    output.parent.mkdir(parents=True, exist_ok=True)
    ecrire_index(output.with_name("index.js"), index)
    output.write_text(
        "// Généré par moteur-publication depuis content/ : ne pas éditer à la main.\n"
        "const SITE = " + json.dumps(data, ensure_ascii=False, indent=1) + ";\n",
        encoding="utf-8",
    )
    print(f"{relative(cfg, output)} : {len(sections)} sections, {len(index['lexique'])} termes")
    print(f"{relative(cfg, cfg.www)}/sitemap.xml : {url_count} URL")


def publier(racine):
    """`construire`, avec un message d'erreur lisible et un code de sortie non nul."""
    try:
        construire(racine)
    except BuildError as err:
        sys.exit(f"Erreur de build :\n{err}")
