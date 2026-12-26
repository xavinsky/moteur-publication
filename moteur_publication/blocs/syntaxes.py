"""Tableaux de syntaxes (`type: syntax`) : un titre `##` par ligne, puis une ligne `Colonne: valeur` par colonne."""

import html
import re

from ..rendu import BuildError
from .conteneurs import FENCE
from .outils import bold_code, esc

DEFAULT_COLUMNS = {"Objectif": "col-objectif", "Syntaxe": "col-syntaxe", "Résultat": "col-resultat"}
# Colonnes affichées en police code : les crochets y sont du code, pas des liens
SYNTAX_CODE_COLUMNS = {"col-syntaxe", "col-formule"}
MD_LINK = re.compile(r"\[([^\]]+)\]\((#[\w-]+|https?://[^)\s]+)\)")


def syntax(r, meta, body, path):
    """Section Syntaxes → tableau, une ligne par titre `## ...`."""
    columns = meta.get("columns") or DEFAULT_COLUMNS
    keys = sorted([*list(columns)[1:], "Incorrect"], key=len, reverse=True)
    key_re = re.compile(r"^(" + "|".join(re.escape(k) for k in keys) + r"):(.*)$")
    rows = re.split(r"^## +(.+)$", body, flags=re.MULTILINE)
    if rows[0].strip():
        raise BuildError(f"{path}: texte avant la première ligne `## ...`")
    body_html = "".join(_syntax_row(r, first, syntax_fields(row, key_re, path, first), columns, path)
                        for first, row in zip(rows[1::2], rows[2::2]))
    thead = "<tr>" + "".join(f"<th>{esc(h)}</th>" for h in columns) + "</tr>"
    return f'<table class="syntax-table"><thead>{thead}</thead><tbody>{body_html}</tbody></table>'


def _syntax_row(r, first, cells, columns, path):
    """Une ligne du tableau Syntaxes ; `Incorrect` s'affiche barré au-dessus de la 2e colonne."""
    headers = list(columns)
    missing = [h for h in headers[1:] if h not in cells]
    if missing:
        raise BuildError(f"{path}: ligne « {first} » sans {missing}")
    values = [first.strip()] + [cells[h] for h in headers[1:]]
    tds = []
    for idx, (label, cls) in enumerate(columns.items()):
        inner = ""
        if idx == 1 and "Incorrect" in cells:
            inner += f'<code class="broken-code">{bold_code(cells["Incorrect"])}</code>'
        inner += _syntax_cell(r, values[idx], cls, path)
        tds.append(f'<td class="{cls}" data-label="{esc(label)}">{inner}</td>')
    return "<tr>" + "".join(tds) + "</tr>"


def _syntax_cell(r, value, cls, path):
    """Contenu d'une cellule Syntaxes selon sa classe de colonne."""
    if isinstance(value, list):
        return "".join(syntax_segment(kind, text) for kind, text in value)
    if cls == "col-syntaxe":
        return f"<code>{bold_code(value)}</code>"
    if cls == "col-params":
        return "".join(f'<div class="param-line">{esc(line)}</div>' for line in value.split("\n"))
    if cls in SYNTAX_CODE_COLUMNS:
        return bold_code(value)
    return _syntax_links(r, bold_code(value), path)


def _syntax_links(r, text, path):
    """Liens [texte](#id) et [texte](https://...) des colonnes de texte de Syntaxes."""
    def link(m):
        label, href = m.group(1), html.unescape(m.group(2))
        if href.startswith("#"):
            r.links.append((path, href[1:]))
            return f'<a href="{esc(href)}">{label}</a>'
        return f'<a href="{esc(href)}" target="_blank" rel="noopener">{label} ↗</a>'
    return MD_LINK.sub(link, text)


def syntax_segment(kind, text):
    """Segment d'une cellule composée : ```table, label: ou bloc de code."""
    if kind == "table":
        return f'<div class="mini-table">{esc(text)}</div>'
    if kind == "label":
        return f'<div class="mini-label">{esc(text)}</div>'
    return f"<code>{bold_code(text)}</code>"


def read_fence(lines, i, where):
    """Bloc ``` qui commence en lines[i] → (info, contenu, index de la ligne suivante)."""
    marker = FENCE.match(lines[i]).group(1)
    j = i + 1
    while j < len(lines) and lines[j].strip() != marker:
        j += 1
    if j == len(lines):
        raise BuildError(f"{where} : bloc ``` non fermé")
    return lines[i][len(marker):].strip() or "text", "\n".join(lines[i + 1:j]), j + 1


def syntax_fields(text, key_re, path, first):
    """Lignes `Colonne: valeur` d'une ligne Syntaxes → {colonne: texte, ou liste de segments}."""
    where = f"{path}: « {first} »"
    cells, key = {}, None
    lines = text.split("\n")
    i = 0
    while i < len(lines):
        line = lines[i]
        m = key_re.match(line)
        if m:
            key = m.group(1)
            if key in cells:
                raise BuildError(f"{where} : colonne {key} en double")
            cells[key] = m.group(2).strip() or []
            i += 1
        elif not line.strip():
            i += 1
        elif key is None or not isinstance(cells[key], list):
            raise BuildError(f"{where} : ligne hors colonne : {line[:60]}")
        elif FENCE.match(line):
            info, content, i = read_fence(lines, i, where)
            cells[key].append((info, content))
        elif line.startswith("label:"):
            cells[key].append(("label", line[6:].strip()))
            i += 1
        else:
            raise BuildError(f"{where} : ligne inattendue : {line[:60]}")
    return {k: collapse_segments(v) for k, v in cells.items()}


def collapse_segments(value):
    """Un seul bloc ``` sans info → texte simple ; aucun segment → texte vide."""
    if not isinstance(value, list):
        return value
    if len(value) == 1 and value[0][0] == "text":
        return value[0][1]
    return value or ""


def installer(r):
    r.types["syntax"] = syntax
