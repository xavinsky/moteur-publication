"""`:::category` : badge et description."""

from .conteneurs import node_text
from .outils import esc, id_attr


def _category(r, node, path):
    """:::category Libellé → badge + description."""
    desc = r.inline(node_text(node), path)
    inner = (f'<span class="category-badge">{esc(node["args"])}</span>'
             f'<p class="category-desc">{desc}</p>')
    return r._block("div", "category-block", inner, id_attr(node["attrs"]))


def installer(r):
    r.containers["category"] = _category
