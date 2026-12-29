"""Fichiers communs d'un site : gabarit des pages, moteur JavaScript, style, image de l'en-tête."""

import html
import json
from importlib.resources import files

from .chemins import chemins_locaux
from .pages import seo_head

STATIC = files("moteur_publication") / "static"


def _lire(nom):
    return (STATIC / nom).read_text(encoding="utf-8")


def navigation(cfg, zoom_min, marge):
    """JavaScript commun aux habillages : préférences (zoom, thème, menu latéral), navigation et formules
    écrites en texte."""
    code = "\n\n".join(_lire(f"js/{nom}.js").rstrip() for nom in ("preferences", "sites", "navigation", "maths"))
    for nom, valeur in (("CLE", cfg.cle), ("ZOOM_MIN", zoom_min), ("MARGE", marge), ("AKA", cfg.libelle_aka)):
        code = code.replace(f"@@{nom}@@", str(valeur).replace("\\", "\\\\").replace('"', '\\"'))
    return liens_sites(cfg, code)


def liens_sites(cfg, suite=""):
    """JavaScript des liens entre sites (chemins locaux, menu des sites), suivi de `suite`."""
    code = suite if "@@SITES@@" in suite else _lire("js/sites.js") + suite
    code = code.replace("@@LOCAUX@@", json.dumps(chemins_locaux(cfg.www), ensure_ascii=False).replace("</", "<\\/"))
    return code.replace("@@SITES@@", json.dumps(menu_sites(cfg), ensure_ascii=False).replace("</", "<\\/"))


def menu_sites(cfg):
    """Entrées du menu des sites : le groupe, les autres sites, le lexique commun, puis les applications
    (projets `index: false`)."""
    entrees = [cfg.groupe, *(p for p in cfg.projets if p.get("index", True)),
               *([cfg.lexique_commun] if cfg.lexique_commun else []),
               *(p for p in cfg.projets if not p.get("index", True))]
    return [{"nom": e["nom"], "url": e["url"]} for e in entrees if e["url"] != getattr(cfg, "url", None)]


def recherche():
    """JavaScript de la recherche, commun aux habillages."""
    return _lire("js/recherche.js")


def gabarit(cfg):
    """Gabarit de toutes les pages, avec les métadonnées de l'accueil."""
    seo = seo_head(cfg.groupe, "", cfg.titre, cfg.description, cfg.url).lstrip("\n")
    seo = seo.replace('content="article"', 'content="website"')
    donnees = {"@context": "https://schema.org", "@type": "WebSite", "name": cfg.nom, "url": cfg.url,
               "inLanguage": cfg.groupe["langue"], "description": cfg.description_donnees,
               "isPartOf": {"@type": "WebSite", "name": cfg.groupe["nom"], "url": cfg.groupe["url"]}}
    seo += ('\n<script type="application/ld+json">\n'
            + json.dumps(donnees, ensure_ascii=False).replace("</", "<\\/") + "\n</script>")
    depot = _lire("depot.html").replace("@@GITHUB@@", html.escape(cfg.github)) if cfg.github and not cfg.onglet_github else ""
    scripts = "".join(f'<script src="{html.escape(s)}" defer></script>\n' for s in cfg.scripts)
    g = {cle: html.escape(str(valeur)) for cle, valeur in cfg.groupe.items() if isinstance(valeur, str)}
    valeurs = {"LANGUE": g["langue"], "FAVICON": g["favicon"], "GROUPE_URL": g["url"], "GROUPE_NOM": g["nom"],
               "GROUPE_IMAGE": g["image"], "SEO": seo, "CLE": cfg.cle, "MARQUE": cfg.marque, "DEPOT": depot, "SCRIPTS": scripts}
    out = _lire("gabarit.html")
    for nom, valeur in valeurs.items():
        out = out.replace(f"@@{nom}@@", valeur)
    return out


def copier(cfg):
    """engine.js, style.css (suivi de theme.css si le site en a un) et l'image du groupe dans www/."""
    cfg.www.mkdir(parents=True, exist_ok=True)
    moteur = _lire("engine.js").replace("@@NAVIGATION@@", navigation(cfg, 0.7, 12))
    moteur = moteur.replace("@@RECHERCHE@@", recherche().rstrip())
    for nom, valeur in (("CLE", cfg.cle), ("LEXIQUE_INTRO", cfg.lexique_intro)):
        moteur = moteur.replace(f"@@{nom}@@", valeur.replace("\\", "\\\\").replace('"', '\\"'))
    (cfg.www / "engine.js").write_text(moteur, encoding="utf-8")
    style = _lire("css/coque.css") + "\n" + _lire("css/menu-sites.css") + "\n" + _lire("style.css")
    theme = cfg.racine / "theme.css"
    if theme.is_file():
        style += "\n" + theme.read_text(encoding="utf-8")
    (cfg.www / "style.css").write_text(style, encoding="utf-8")
    image = cfg.groupe["image"]
    (cfg.www / image).write_bytes((cfg.dossier_groupe / image).read_bytes())
