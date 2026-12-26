"""`::::derivation` : étapes numérotées."""

from ..rendu import BuildError
from .outils import esc, id_attr


def _derivation(r, node, path):
    """::::derivation → étapes numérotées, chacune un conteneur :::step."""
    steps = [c for c in node["children"] if "name" in c]
    if any("md" in c and c["md"].strip() for c in node["children"]):
        raise BuildError(f"{path}: ::::derivation ne doit contenir que des :::step")
    start = int(node["attrs"].get("start", 0))
    out = []
    for i, step in enumerate(steps):
        if step["name"] != "step":
            raise BuildError(f"{path}: :::{step['name']} dans une dérivation (attendu :::step)")
        r._anchor(step["attrs"], path)
        num = step["attrs"].get("num", str(i + start))
        r.divider = False
        out.append(f'<div class="derivation-step"{id_attr(step["attrs"])}><div class="derivation-step-head">'
                   f'<span class="derivation-num">{esc(num)}</span>'
                   f'<span class="derivation-title">{r.inline(step["args"], path)}</span></div>'
                   f'<div class="derivation-step-body">{r._nodes(step["children"], path)}</div></div>')
    return r._block("div", "concept-derivation", "".join(out))


def installer(r):
    r.containers["derivation"] = _derivation
