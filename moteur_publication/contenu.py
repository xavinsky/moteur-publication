"""Lecture du contenu d'un site : sections, lexique, contrôles, dates, images."""

import re
import shutil
import subprocess

from .rendu import BuildError, relative, slugify, split_front_matter, split_title, describe


def load_pages(site):
    for page in site["pages"]:
        page.setdefault("type", "sections")
        page.setdefault("groups", {})
        page.setdefault("modules", {})
    return site


def content_entries(cfg, site):
    """Toutes les entrées, dans l'ordre du menu : (page, groupe, chemin, front matter, corps)."""
    out = []
    for page in site["pages"]:
        if page["type"] != "sections":
            continue
        page_dir = cfg.content / page["key"]
        unknown = {p.name for p in page_dir.glob("*/") if p.is_dir()} - set(page["groups"])
        if unknown:
            raise BuildError(f"{page_dir}: dossiers absents de site.yml : {sorted(unknown)}")
        for group in page["groups"]:
            for path in sorted((page_dir / group).glob("*.md")):
                meta, body = split_front_matter(path.read_text(encoding="utf-8"), path)
                meta.setdefault("id", re.sub(r"^\d+-", "", path.stem))
                if meta.get("source"):
                    source = cfg.depot / meta["source"]
                    if not source.is_file():
                        raise BuildError(f"{path}: source introuvable {meta['source']}")
                    titre, texte = split_title(source.read_text(encoding="utf-8"))
                    meta.setdefault("title", titre)
                    body = texte.rstrip() + ("\n\n" + body.strip() if body.strip() else "") + "\n"
                    path = source
                out.append((page["key"], group, path, meta, body))
            for module in page["modules"].get(group, []):
                out += [(page["key"], group, p, m, b) for p, m, b in cfg.extension("modules").entries(cfg, module)]
    for _, _, path, meta, _ in out:
        if not meta.get("title"):
            raise BuildError(f"{path}: `title` manquant")
    return out


def load_sections(cfg, entries, renderer):
    sections = []
    for page, group, path, meta, body in entries:
        body_html, anchors = renderer.render(body, path, meta["id"])
        sections.append({
            "id": meta["id"],
            "page": page,
            "group": group,
            "subgroup": meta.get("subgroup"),
            "title": meta["title"],
            "nav": meta.get("nav"),
            "icon": None,
            "aka": None,
            "deprecie": False,
            "html": body_html,
            "anchors": anchors,
            "source": relative(cfg, path),
            "description": meta.get("description") or describe(body_html),
        })
    return sections


def load_lexique(cfg, renderer):
    path = cfg.content / "lexique.md"
    if not path.exists():
        return []
    terms = []
    parts = re.split(r"^## +(.+)$", path.read_text(encoding="utf-8"), flags=re.M)
    for term, body in zip(parts[1::2], parts[2::2]):
        term = term.strip()
        body_html, _ = renderer.render(body.strip(), path)
        target = re.search(r'href="#([\w-]+)"', body_html)
        terms.append({
            "t": term,
            "id": "lexterm-" + slugify(term),
            "html": body_html,
            "target": target.group(1) if target else None,
        })
    return sorted(terms, key=lambda e: slugify(e["t"]))


def check_ids_and_links(cfg, site, sections, lexique, renderer):
    known = {page["key"]: "page" for page in site["pages"]}
    for sec in sections:
        for anchor in [sec["id"], *sec["anchors"]]:
            if anchor in known:
                raise BuildError(f"{sec['source']}: id `{anchor}` déjà utilisé")
            known[anchor] = sec["source"]
    for entry in lexique:
        known[entry["id"]] = "lexique"
    broken = [f"{relative(cfg, src)}: lien vers #{target} introuvable"
              for src, target in renderer.links if target not in known]
    if broken:
        raise BuildError("\n".join(broken))


def git_dates(cfg, paths):
    """Date du dernier commit de chaque fichier (chemin dans le dépôt -> AAAA-MM-JJ), d'un seul git log."""
    try:
        out = subprocess.run(["git", "log", "--format=@%cs", "--name-only", "--", *paths],
                             cwd=cfg.depot, capture_output=True, text=True, check=True).stdout
    except (OSError, subprocess.CalledProcessError):
        return {}
    dates, current = {}, None
    for line in out.splitlines():
        if line.startswith("@"):
            current = line[1:]
        elif line.strip():
            dates.setdefault(line.strip(), current)
    return dates


def copy_media(cfg, media):
    dossier = cfg.www / "media"
    if dossier.exists():
        shutil.rmtree(dossier)
    for rel in sorted(media):
        dest = dossier / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(cfg.depot / rel, dest)
