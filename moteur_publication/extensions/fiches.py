"""Extension `fiches` : une section peut porter une icône, un autre nom (`aka`), des captures, une liste
de documentations, un schéma dessiné depuis son front matter et un bandeau « déconseillé ».

Front matter : icon (chemin sous www/icons/, sans .svg), aka, docs (libellé -> URL), schema (format en
tête de schema_yaml.py), deprecie (phrase du bandeau), captures (image, page, legende ; les images sont
dans www/captures/<id de la section>/)."""

import html
import urllib.parse

from ..rendu import BuildError
from . import schema_yaml


def _captures(cfg, body, captures, sec_id, path):
    figures = []
    for cap in captures:
        host = urllib.parse.urlparse(cap["page"]).hostname or ""
        nom, licence = cfg.credits_captures.get(host, (f"documentation {host}", None))
        licence = f", licence {licence}" if licence else ""
        local = cfg.www / "captures" / sec_id / cap["image"].rsplit("/", 1)[-1]
        if not local.is_file():
            raise BuildError(f"{path}: capture absente {local.relative_to(cfg.racine)}")
        src = local.relative_to(cfg.www).as_posix()
        figures.append(
            f'<figure class="capture"><a href="{src}" target="_blank" rel="noopener">'
            f'<img src="{src}" alt="{html.escape(cap["legende"])}" loading="lazy"></a>'
            f'<figcaption>{html.escape(cap["legende"])}. Source : <a href="{html.escape(cap["page"])}" '
            f'target="_blank" rel="noopener">{nom}</a>{licence}.</figcaption></figure>'
        )
    section = "## Dans la console\n\n" + "\n\n".join(figures) + "\n\n"
    marker = "## Alternatives en logiciel libre"
    if marker in body:
        return body.replace(marker, section + marker, 1)
    return body + "\n\n" + section


def avant(cfg, meta, body, sec_id, path):
    """Complète le Markdown d'une section avant son rendu."""
    if meta.get("captures"):
        body = _captures(cfg, body, meta["captures"], sec_id, path)
    if meta.get("docs"):
        body += "\n\n## Documentation\n\n" + "".join(f"- [{label}]({url})\n" for label, url in meta["docs"].items())
    return body


def apres(cfg, renderer, meta, section, path):
    """Complète la section rendue : schéma, bandeau, icône."""
    icons = cfg.www / "icons"
    if meta.get("schema"):
        for node in meta["schema"].get("nodes", {}).values():
            if node.get("icon") and not (icons / f"{node['icon']}.svg").is_file():
                raise BuildError(f"{path}: icône de schéma introuvable www/icons/{node['icon']}.svg")
        try:
            section["html"] = schema_yaml.render(meta["schema"], section["id"], path) + section["html"]
        except ValueError as err:
            raise BuildError(str(err)) from None
    if meta.get("deprecie"):
        section["html"] = (
            '<div class="deprecated-banner"><span class="deprecated-tag">Déconseillé</span>'
            + renderer.md.renderInline(meta["deprecie"]) + "</div>\n" + section["html"]
        )
    icon = meta.get("icon")
    if icon:
        if not (icons / f"{icon}.svg").is_file():
            raise BuildError(f"{path}: icône introuvable www/icons/{icon}.svg")
        section["icon"] = f"icons/{icon}.svg"
    section["aka"] = meta.get("aka")
    section["deprecie"] = bool(meta.get("deprecie"))
