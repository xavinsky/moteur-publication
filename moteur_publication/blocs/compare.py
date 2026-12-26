"""`:::compare` : cartes côte à côte."""

import re

from ..rendu import BuildError
from .conteneurs import list_entries


def _compare(r, node, path):
    """:::compare → cartes côte à côte, une par puce `- {rôle} **Libellé** : texte`."""
    before, items = list_entries(node)
    if before.strip():
        raise BuildError(f"{path}: :::compare doit contenir une liste `- **Libellé** : texte`")
    cards = []
    for item in items:
        m = re.match(r"(?:\{([\w-]+)\}\s+)?\*\*(.+?)\*\*\s*:\s*(.*)$", item, re.DOTALL)
        if not m:
            raise BuildError(f"{path}: élément de :::compare mal formé : {item[:60]}")
        role = f" role-{m.group(1)}" if m.group(1) else ""
        label, text = r.inline(m.group(2), path), r.inline(m.group(3), path)
        cards.append(f'<div class="compare-card{role}"><div class="compare-label">{label}</div>'
                     f'<div class="compare-text">{text}</div></div>')
    return r._block("div", "block-compare", "".join(cards))


def installer(r):
    r.containers["compare"] = _compare
