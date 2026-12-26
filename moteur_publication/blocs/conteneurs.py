"""Syntaxe `:::nom` ... `:::` : découpage d'un corps Markdown en morceaux simples et conteneurs imbriqués."""

import re

from ..rendu import BuildError

CONTAINER_OPEN = re.compile(r"^(:{3,})\s*([\w-]+)\s*(.*?)\s*$")
CONTAINER_CLOSE = re.compile(r"^:{3,}\s*$")
FENCE = re.compile(r"^(`{3,}|~{3,})")
ATTRS = re.compile(r"\s*\{((?:\s*(?:#[\w-]+|\.[\w-]+|[\w-]+=[\w-]+))+)\s*\}$")


def parse_attrs(info):
    """`Titre {#id .classe clé=valeur}` → ("Titre", {"id":..., "class":[...], clé: valeur})."""
    attrs = {"class": []}
    m = ATTRS.search(info)
    if not m:
        return info, attrs
    for part in m.group(1).split():
        if part.startswith("#"):
            attrs["id"] = part[1:]
        elif part.startswith("."):
            attrs["class"].append(part[1:])
        else:
            key, value = part.split("=", 1)
            attrs[key] = value
    return info[:m.start()], attrs


def split_containers(text, path):
    """Découpe un corps Markdown en morceaux de Markdown simple et conteneurs :::nom ... :::."""
    root = {"children": []}
    stack = [root]
    chunk, fence = [], None

    def flush():
        if chunk:
            stack[-1]["children"].append({"md": "\n".join(chunk)})
            chunk.clear()

    for line in text.split("\n"):
        if fence:
            chunk.append(line)
            if line.strip().startswith(fence) and not line.strip()[len(fence):].strip():
                fence = None
            continue
        m = FENCE.match(line.strip())
        if m:
            fence = m.group(1)
            chunk.append(line)
            continue
        if CONTAINER_CLOSE.match(line):
            if len(stack) == 1:
                raise BuildError(f"{path}: `{line}` ferme un conteneur qui n'est pas ouvert")
            flush()
            stack.pop()
            continue
        m = CONTAINER_OPEN.match(line)
        if m:
            flush()
            args, attrs = parse_attrs(m.group(3))
            node = {"name": m.group(2), "args": args, "attrs": attrs, "children": []}
            stack[-1]["children"].append(node)
            stack.append(node)
            continue
        chunk.append(line)
    flush()
    if len(stack) > 1:
        raise BuildError(f"{path}: conteneur :::{stack[-1]['name']} non fermé")
    return root["children"]


def node_text(node):
    """Texte Markdown d'un conteneur, sans ses conteneurs enfants."""
    return "\n".join(c["md"] for c in node["children"] if "md" in c).strip()


def list_entries(node):
    """Puces `- ...` d'un conteneur (:::compare, :::cards), et le texte qui précède la première."""
    parts = re.split(r"^- ", node_text(node), flags=re.MULTILINE)
    return parts[0], [p.strip() for p in parts[1:]]
