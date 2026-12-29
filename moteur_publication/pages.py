"""Pages HTML statiques, métadonnées de référencement et sitemap."""

import datetime
import html
import json
import re

from .chemins import chemins_locaux
from .rendu import BuildError

SEO_BLOCK_RE = re.compile(r"<!-- seo -->.*?<!-- /seo -->", re.S)
RESERVED_PAGES = {"index", "engine", "style", "sitemap"}


def seo_head(groupe, mark, title, description, url):
    title, description, url = (html.escape(v, quote=False).replace('"', "&quot;")
                               for v in (title, description, url))
    return (
        f"{mark}\n"
        f"<title>{title}</title>\n"
        f'<meta name="description" content="{description}">\n'
        f'<link rel="canonical" href="{url}">\n'
        '<meta property="og:type" content="article">\n'
        f'<meta property="og:site_name" content="{groupe["nom"]}">\n'
        f'<meta property="og:title" content="{title}">\n'
        f'<meta property="og:description" content="{description}">\n'
        f'<meta property="og:url" content="{url}">\n'
        f'<meta property="og:locale" content="{groupe["locale"]}">\n'
        '<meta name="twitter:card" content="summary">'
    )


def liens_statiques(body, page_id, cibles, urls, onglets=()):
    """Remplace les liens `#ancre` vers une autre page par l'URL de cette page."""
    def reecrire(m):
        cible = cibles.get(m[2])
        if cible in (None, page_id):
            return m[0]
        ancre = "" if m[2] == cible or m[2] in onglets else f"#{m[2]}"
        return f'{m[1]}{urls[cible]}{ancre}"'
    return re.sub(r'(<a\b[^>]*?\shref=")#([^"]+)"', reecrire, body)


def _renvoi(cfg, lexique):
    """lexique.html d'un site au lexique commun : renvoi qui garde l'ancre du terme demandé."""
    url, nom = html.escape(lexique["url"]), html.escape(lexique["nom"])
    # ouvert depuis des fichiers : le dossier construit sur ce poste (voir `adresseLocale` dans preferences.js)
    cible = json.dumps(lexique["url"])
    local = chemins_locaux(cfg.www).get(lexique["url"])
    if local:
        voisin = json.dumps(f"{local}index.html")
        cible = f'location.protocol === "file:" ? {voisin} : {cible}'
    return (f'<!DOCTYPE html>\n<html lang="{cfg.groupe["langue"]}">\n<head>\n<meta charset="UTF-8">\n{cfg.mark}\n'
            f'<title>{nom}</title>\n<meta name="robots" content="noindex">\n<link rel="canonical" href="{url}">\n'
            f'<script>location.replace(({cible}) + location.hash);</script>\n'
            f'<noscript><meta http-equiv="refresh" content="0; url={url}"></noscript>\n</head>\n<body><a href="{url}">{nom}</a></body>\n</html>\n')


def write_pages(cfg, site, habillage, sections, lexique, accueil, dates):
    """Les pages HTML (une par section, une pour le lexique, et l'accueil), les redirections puis
    sitemap.xml. Chaque page porte ses métadonnées, le contenu de sa seule section et un plan du site en
    HTML statique, lisibles sans JavaScript. Sans page d'accueil écrite, l'accueil porte la première
    section, dont la page propre le désigne comme URL canonique. Retourne le nombre d'URL du sitemap,
    l'id de la page d'accueil et la page de chaque ancre."""
    template = habillage.gabarit()
    if not SEO_BLOCK_RE.search(template) or '<main id="main-root">' not in template:
        raise BuildError("gabarit : bloc <!-- seo --> ou <main id=\"main-root\"> introuvable")
    for old in cfg.www.glob("*.html"):
        if old.name != "index.html" and cfg.mark in old.read_text(encoding="utf-8"):
            old.unlink()

    today = datetime.date.today().isoformat()
    labels = {p["key"]: p["label"] for p in site["pages"]}
    titres = habillage.titres(site, sections)
    pages = []
    for sec in sections:
        champs = {"titre": titres[sec["id"]], "rubrique": labels[sec["page"]], "nom": cfg.nom}
        motif = cfg.descriptions_pages.get(sec["page"], cfg.descriptions_pages.get("*", "{titre} : {rubrique}, dans {nom}."))
        description = habillage.description(sec) or motif.format(**{**champs, "titre": sec["title"] if not habillage.liens_onglets else titres[sec["id"]]})
        pages.append((sec["id"], titres[sec["id"]], description, habillage.panneau(sec), dates.get(sec["source"], today)))
    if lexique and "lexique" in labels:
        entries = "".join(
            f'<div class="lex-entry" id="{e["id"]}"><div class="lex-term">{html.escape(e["t"])}</div>'
            f'<div class="lex-def">{e["html"]}</div></div>' for e in lexique)
        pages.append(("lexique", cfg.lexique_titre,
                      cfg.lexique_description.replace("{n}", str(len(lexique))),
                      habillage.panneau_lexique(entries), dates.get(f"{cfg.content_rel}/lexique.md", today)))

    if accueil:
        ident = "index"
    else:
        premier = site["pages"][0]
        ident = next(s["id"] for groupe in premier["groups"] for s in sections
                     if s["page"] == premier["key"] and s["group"] == groupe)
    adresses = {p[0]: "./" if p[0] == ident else f"{p[0]}.html" for p in pages}
    if cfg.lexique_commun and "lexique" in adresses:
        adresses["lexique"] = cfg.lexique_commun["url"]
    cibles = {ancre: p[0] for p in pages for ancre in re.findall(r'\bid="([^"]+)"', p[3])}
    cibles.update({p[0]: p[0] for p in pages})
    if accueil:
        adresses["index"] = "./"
        cle = next((p["key"] for p in site["pages"] if p.get("type") == "accueil"), "accueil")
        cibles[cle] = "index"
        cibles.update({ancre: "index" for ancre in re.findall(r'\bid="([^"]+)"', accueil["html"])})
    onglets = set()
    if habillage.liens_onglets:
        onglets = {p["key"] for p in site["pages"]} - {"lexique"}
        for sec in sections:
            cibles.setdefault(sec["page"], sec["id"])
    plan = '<li><a href="./">Accueil</a></li>' if habillage.plan_accueil else ""
    plan += "".join(f'<li><a href="{adresses[p[0]]}">{html.escape(p[1])}</a></li>' for p in pages)
    plan = f'<nav class="plan-statique"><h2>Toutes les pages</h2><ul>{plan}</ul></nav>'

    def statique(body, page_id):
        return liens_statiques(body, page_id, cibles, adresses, onglets) + plan

    titles = [p[1] for p in pages]
    for page_id, title, description, body, _ in pages:
        if page_id == "lexique" and cfg.lexique_commun:
            (cfg.www / "lexique.html").write_text(_renvoi(cfg, cfg.lexique_commun), encoding="utf-8")
            continue
        if page_id in RESERVED_PAGES:
            raise BuildError(f"id `{page_id}` réservé : il donnerait la page www/{page_id}.html")
        if titles.count(title) > 1:
            raise BuildError(f"titre de page en double : {title}")
        head = seo_head(cfg.groupe, cfg.mark, f"{title} | {cfg.nom}", description,
                        cfg.url if page_id == ident else f"{cfg.url}{page_id}.html")
        out = SEO_BLOCK_RE.sub(lambda _: head, template)
        if page_id == "lexique" and not cfg.indexer_lexique:
            out = out.replace(cfg.mark, f'<meta name="robots" content="noindex">\n{cfg.mark}', 1)
        langue = f'<html lang="{cfg.groupe["langue"]}"'
        out = out.replace(f"{langue}>", f'{langue} data-route="{page_id}">', 1)
        (cfg.www / f"{page_id}.html").write_text(habillage.inserer(out, statique(body, page_id)), encoding="utf-8")
    if accueil:
        home = statique(habillage.panneau_accueil(accueil), "index")
    else:
        home = statique(next(p[3] for p in pages if p[0] == ident), ident)
    (cfg.www / "index.html").write_text(habillage.inserer(template, home), encoding="utf-8")

    for nom, cible in cfg.redirections.items():
        (cfg.www / nom).write_text(
            f'<!DOCTYPE html>\n<!-- {cfg.mark} -->\n<html lang="{cfg.groupe["langue"]}">\n<meta charset="UTF-8">\n'
            f'<title>{html.escape(cible["titre"])}</title>\n<link rel="canonical" href="{cible["url"]}">\n'
            f'<meta http-equiv="refresh" content="0; url={cible["url"]}">\n<a href="{cible["url"]}">{html.escape(cible["libelle"])}</a>\n',
            encoding="utf-8")

    urls = [(cfg.url, max(dates.values(), default=today))]
    urls += [(f"{cfg.url}{p[0]}.html", p[4]) for p in pages
             if p[0] != ident and (p[0] != "lexique" or cfg.indexer_lexique and not cfg.lexique_commun)]
    (cfg.www / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "".join(f"  <url><loc>{html.escape(u)}</loc><lastmod>{d}</lastmod></url>\n" for u, d in urls)
        + "</urlset>\n",
        encoding="utf-8",
    )
    return len(urls), ident, cibles
