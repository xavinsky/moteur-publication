"""Pages de références (`type: refs`) et grille `:::cards`."""

import re

from ..rendu import BuildError
from .conteneurs import list_entries, split_containers
from .outils import esc


def refs(r, body, path):
    """Corps d'une section Refs : titres, lignes de liens, conteneurs :::cards."""
    r.divider = False
    return r._nodes(split_containers(body, path), path, refs=True)


def _cards(r, node, path):
    """:::cards (Refs) → grille de cartes, une par puce `- [Nom](url) : description`."""
    out = []
    for item in list_entries(node)[1]:
        m = re.match(r"\[(.+?)\]\((\S+?)\)\s*:\s*(.*)$", item, re.DOTALL)
        if not m:
            raise BuildError(f"{path}: élément de :::cards mal formé : {item[:60]}")
        out.append(f'<a class="datasrc-card" href="{esc(m.group(2))}" target="_blank" rel="noopener">'
                   f'<div class="datasrc-card-name">{esc(m.group(1))}</div>'
                   f'<p class="datasrc-card-desc">{esc(m.group(3))}</p></a>')
    return '<div class="datasrc-grid">' + "".join(out) + "</div>"


def section(r, meta, body, rel):
    return '<div class="linklist">' + refs(r, body, rel) + "</div>"


def installer(r):
    r.containers["cards"] = _cards
    r.types["refs"] = section
