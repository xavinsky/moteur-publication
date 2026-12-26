"""Pages HTML statiques, métadonnées de référencement et sitemap."""

import datetime
import html
import re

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


def liens_statiques(body, page_id, cibles, urls):
    """Remplace les liens `#ancre` vers une autre page par l'URL de cette page."""
    def reecrire(m):
        cible = cibles.get(m[2])
        if cible in (None, page_id):
            return m[0]
        ancre = "" if m[2] == cible else f"#{m[2]}"
        return f'{m[1]}{urls[cible]}{ancre}"'
    return re.sub(r'(<a\b[^>]*?\shref=")#([^"]+)"', reecrire, body)


def write_pages(cfg, site, template, sections, lexique, accueil, dates):
    """Les pages HTML (une par section, une pour le lexique, et l'accueil) puis sitemap.xml. Chaque
    page (gabarit du moteur) porte ses métadonnées, le contenu de sa seule section et un
    plan du site en HTML statique, lisibles sans JavaScript. Sans page de type `accueil`, l'accueil porte la première section, dont la page
    propre le désigne comme URL canonique. Retourne le nombre de pages hors accueil, l'id de la page
    d'accueil et la page de chaque ancre."""
    for old in cfg.www.glob("*.html"):
        if old.name != "index.html" and cfg.mark in old.read_text(encoding="utf-8"):
            old.unlink()

    today = datetime.date.today().isoformat()
    labels = {p["key"]: p["label"] for p in site["pages"]}
    pages = []
    for sec in sections:
        champs = {"titre": sec["title"], "rubrique": labels[sec["page"]], "nom": cfg.nom}
        motif = cfg.titres_pages.get(sec["page"], cfg.titres_pages.get("*", "{titre}"))
        for extension in cfg.extensions.values():
            if hasattr(extension, "motif_titre"):
                motif = extension.motif_titre(cfg, sec) or motif
        title = f"{motif.format(**champs)} | {cfg.nom}"
        motif = cfg.descriptions_pages.get(sec["page"], cfg.descriptions_pages.get("*", "{titre} : {rubrique}, dans {nom}."))
        description = sec["description"] or motif.format(**champs)
        icon = f'<img class="panel-icon" src="{sec["icon"]}" alt="">' if sec["icon"] else ""
        body = (
            f'<section class="panel active"><div class="panel-header">{icon}<div class="panel-titles">'
            f'<h1>{html.escape(sec["title"])}</h1></div></div><div class="md">{sec["html"]}</div></section>'
        )
        pages.append((sec["id"], title, description, body, dates.get(sec["source"], today)))
    if lexique and "lexique" in labels:
        entries = "".join(
            f'<div class="lex-entry" id="{e["id"]}"><div class="lex-term">{html.escape(e["t"])}</div>'
            f'<div class="lex-def">{e["html"]}</div></div>' for e in lexique)
        body = f'<div class="page-main active"><div class="page-header"><h1>Lexique</h1></div>{entries}</div>'
        pages.append(("lexique", f"{cfg.lexique_titre} | {cfg.nom}",
                      cfg.lexique_description.replace("{n}", str(len(lexique))),
                      body, dates.get(f"{cfg.content_rel}/lexique.md", today)))

    if accueil:
        ident, adresses, cibles = "index", {}, {}
    else:
        premier = site["pages"][0]
        ident = next(s["id"] for groupe in premier["groups"] for s in sections
                     if s["page"] == premier["key"] and s["group"] == groupe)
    adresses = {p[0]: "./" if p[0] == ident else f"{p[0]}.html" for p in pages}
    cibles = {ancre: p[0] for p in pages for ancre in re.findall(r'\bid="([^"]+)"', p[3])}
    cibles.update({p[0]: p[0] for p in pages})
    if accueil:
        adresses["index"] = "./"
        cle = next(p["key"] for p in site["pages"] if p["type"] == "accueil")
        cibles[cle] = "index"
        cibles.update({ancre: "index" for ancre in re.findall(r'\bid="([^"]+)"', accueil["html"])})
    plan = "".join(f'<li><a href="{adresses[p[0]]}">{html.escape(p[1].rsplit(" | ", 1)[0])}</a></li>'
                   for p in pages)
    plan = f'<nav class="plan-statique"><h2>Toutes les pages</h2><ul>{plan}</ul></nav>'
    contenus = {p[0]: liens_statiques(p[3], p[0], cibles, adresses) + plan for p in pages}
    if accueil:
        corps = (f'<section class="panel active"><div class="panel-header"><div class="panel-titles">'
                 f'<h1>{html.escape(accueil["title"])}</h1></div></div><div class="md">{accueil["html"]}</div></section>')
        contenu_accueil = liens_statiques(corps, "index", cibles, adresses) + plan
    else:
        contenu_accueil = contenus[ident]

    titles = [p[1] for p in pages]
    for page_id, title, description, _, _ in pages:
        if page_id in RESERVED_PAGES:
            raise BuildError(f"id `{page_id}` réservé : il donnerait la page www/{page_id}.html")
        if titles.count(title) > 1:
            raise BuildError(f"titre de page en double : {title}")
        out = SEO_BLOCK_RE.sub(lambda _: seo_head(cfg.groupe, cfg.mark, title, description, cfg.url if page_id == ident else f"{cfg.url}{page_id}.html"), template)
        if page_id == "lexique" and not cfg.indexer_lexique:
            out = out.replace(cfg.mark, f'<meta name="robots" content="noindex">\n{cfg.mark}', 1)
        langue = f'<html lang="{cfg.groupe["langue"]}"'
        out = out.replace(f"{langue}>", f'{langue} data-route="{page_id}">', 1)
        out = out.replace('<main id="main-root"></main>', f'<main id="main-root">{contenus[page_id]}</main>', 1)
        (cfg.www / f"{page_id}.html").write_text(out, encoding="utf-8")
    (cfg.www / "index.html").write_text(
        template.replace('<main id="main-root"></main>', f'<main id="main-root">{contenu_accueil}</main>', 1),
        encoding="utf-8")

    urls = [(cfg.url, max(dates.values(), default=today))]
    urls += [(f"{cfg.url}{p[0]}.html", p[4]) for p in pages
             if p[0] != ident and (p[0] != "lexique" or cfg.indexer_lexique)]
    (cfg.www / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "".join(f"  <url><loc>{html.escape(u)}</loc><lastmod>{d}</lastmod></url>\n" for u, d in urls)
        + "</urlset>\n",
        encoding="utf-8",
    )
    return len(pages), ident, cibles
