"""Formules : `$...$`, `$$...$$` et blocs ```math, laissés en LaTeX pour KaTeX."""

from .outils import esc


def math_inline(state, silent):
    """$...$ et $$...$$ : laissés tels quels (échappés) pour KaTeX, sans interprétation Markdown."""
    src, pos = state.src, state.pos
    if src[pos] != "$":
        return False
    delim = "$$" if src.startswith("$$", pos) else "$"
    end = src.find(delim, pos + len(delim))
    if end < 0 or end == pos + len(delim):
        return False
    if not silent:
        tok = state.push("math_inline", "", 0)
        tok.content = src[pos:end + len(delim)]
    state.pos = end + len(delim)
    return True


def render_math(_self, tokens, idx, _options, _env):
    """Formule en ligne : texte source échappé, rendu ensuite par KaTeX."""
    return esc(tokens[idx].content)


def installer(r):
    r.md.inline.ruler.before("backticks", "math_inline", math_inline)
    r.md.add_render_rule("math_inline", render_math)
    r.fences.update({"math": formule, "latex": formule})


def formule(r, content):
    return r._block("div", "block-formula", esc("$$" + content + "$$"))
