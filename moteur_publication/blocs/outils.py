"""Aides communes aux blocs."""

import html
import re

from ..rendu import BuildError


def esc(text):
    """Échappe un texte pour du HTML (attributs compris)."""
    return html.escape(text, quote=True)


def bold_code(text):
    """Texte brut → HTML où seul **gras** est interprété (code, cellules de Syntaxes)."""
    return re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", esc(text))


def id_attr(attrs):
    """Attribut HTML ` id="..."` d'après les attributs d'un conteneur, ou chaîne vide."""
    return f' id="{esc(attrs["id"])}"' if attrs.get("id") else ""


def close_index(tokens, i):
    """Index du token qui ferme le bloc ouvert en tokens[i]."""
    level, depth = tokens[i].level, 0
    for j in range(i, len(tokens)):
        if tokens[j].level == level:
            depth += tokens[j].nesting
            if depth == 0:
                return j
    raise BuildError("bloc non fermé")
