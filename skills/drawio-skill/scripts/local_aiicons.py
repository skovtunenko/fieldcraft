#!/usr/bin/env python3
"""Offline AI / LLM brand logos as draw.io styles (local change).

draw.io has no AI/LLM brand logos. This script resolves a brand name to a
draw.io `image` style with the logo embedded as a data URI. The SVG files are
stored in `data/local-ai-icons/` and listed with their sha256 in
`data/local-ai-icons.json`. Nothing is fetched: the diagram carries the logo.

  python3 local_aiicons.py "claude"            # print the style
  python3 local_aiicons.py "azure openai" --json
  python3 local_aiicons.py --list

Maintainers add or refresh a logo from a downloaded SVG:

  python3 local_aiicons.py --import path/openai.svg --slug openai \
      --name OpenAI --alias chatgpt --alias gpt

The import accepts only plain vector SVG (paths, shapes, gradients) and rejects
scripts, event handlers, foreign objects and any external reference.
"""
import argparse
import base64
import hashlib
import json
import os
import re
import sys
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:  # loaded by file path (tests): keep the sibling import working
    sys.path.insert(0, HERE)
import safe_xml

DATA = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
ICON_DIR = os.path.join(DATA, "local-ai-icons")
INDEX = os.path.join(DATA, "local-ai-icons.json")

SVG_NS = "http://www.w3.org/2000/svg"
ALLOWED_TAGS = {
    "svg", "title", "desc", "defs", "g", "path", "rect", "circle", "ellipse",
    "line", "polyline", "polygon", "linearGradient", "radialGradient", "stop",
    "clipPath", "mask",
}
ALLOWED_ATTRS = {
    "viewBox", "width", "height", "id", "d", "fill", "fill-rule", "fill-opacity",
    "clip-rule", "clip-path", "mask", "stroke", "stroke-width", "stroke-linecap",
    "stroke-linejoin", "stroke-opacity", "opacity", "transform", "x", "y", "x1",
    "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "fx", "fy", "points",
    "offset", "stop-color", "stop-opacity", "gradientUnits", "gradientTransform",
    "maskUnits", "clipPathUnits",
}
LOCAL_URL = re.compile(r"url\(\s*#[\w.:-]+\s*\)")
DEFAULT_SIZE = 48


class IconError(Exception):
    pass


def _local(name):
    return name.rsplit("}", 1)[-1]


def check_svg(data):
    """Parse SVG bytes; raise IconError unless every element and attribute is allowed."""
    text = data.decode("utf-8")
    if re.search(r"<!(DOCTYPE|ENTITY)", text, re.I):
        raise IconError("DOCTYPE/ENTITY not allowed")
    try:
        root = safe_xml.fromstring(text)
    except ET.ParseError as e:
        raise IconError(f"not XML: {e}") from e
    if root.tag != f"{{{SVG_NS}}}svg":
        raise IconError(f"root is {root.tag}, expected svg")
    for el in root.iter():
        if not el.tag.startswith(f"{{{SVG_NS}}}") or _local(el.tag) not in ALLOWED_TAGS:
            raise IconError(f"element not allowed: {el.tag}")
        for attr, value in el.attrib.items():
            name = _local(attr)
            if name not in ALLOWED_ATTRS and not (el is root and name == "style"):
                raise IconError(f"attribute not allowed: {name} on {_local(el.tag)}")
            if "url(" in LOCAL_URL.sub("", value) or "://" in value:
                raise IconError(f"external reference in {name}: {value[:60]}")
    return root


def clean_svg(data):
    """Return normalized SVG bytes: checked, fixed size, explicit colour, no style."""
    root = check_svg(data)
    root.attrib.pop("style", None)
    vb = root.get("viewBox", "").split()
    if len(vb) != 4:
        raise IconError("svg needs a viewBox")
    root.set("width", vb[2])
    root.set("height", vb[3])
    for el in root.iter():
        for attr, value in el.attrib.items():
            if "currentColor" in value:  # no CSS context inside an image
                el.set(attr, value.replace("currentColor", "#000000"))
    ET.register_namespace("", SVG_NS)
    out = ET.tostring(root, encoding="unicode").encode("utf-8")
    check_svg(out)
    return out


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def load_index(index=INDEX):
    with open(index, encoding="utf-8") as fh:
        return json.load(fh)


def read_icon(entry, icon_dir=ICON_DIR):
    """SVG bytes of an index entry; raise IconError if the file was changed."""
    path = os.path.join(icon_dir, entry["file"])
    with open(path, "rb") as fh:
        data = fh.read()
    if sha256(data) != entry["sha256"]:
        raise IconError(f"{entry['file']}: sha256 does not match data/local-ai-icons.json")
    check_svg(data)
    return data


def squish(s):
    return re.sub(r"[^a-z0-9]", "", s.lower())


def find(icons, query):
    """The one icon whose slug, name or alias matches; raise IconError otherwise."""
    q = squish(query)
    if not q:
        raise IconError("empty query")

    def keys(i):
        return [squish(i["slug"]), squish(i["name"])] + [squish(a) for a in i.get("aliases", [])]

    exact = [i for i in icons if q in keys(i)]
    hits = exact or [i for i in icons if any(q in k for k in keys(i))]
    if len(hits) == 1:
        return hits[0]
    names = ", ".join(sorted(i["name"] for i in (hits or icons)))
    if hits:
        raise IconError(f"'{query}' is ambiguous: {names}")
    raise IconError(f"no logo for '{query}'. Available: {names}. Use a labelled generic shape.")


def style_for(data, size=DEFAULT_SIZE):
    # draw.io reads base64 after "data:image/svg+xml," (";base64" would end the style key).
    uri = "data:image/svg+xml," + base64.b64encode(data).decode("ascii")
    return (
        "shape=image;verticalLabelPosition=bottom;verticalAlign=top;"
        f"labelBackgroundColor=default;aspect=fixed;imageAspect=0;image={uri};"
    )


def import_svg(src, slug, name, aliases, index=INDEX, icon_dir=ICON_DIR):
    if not re.fullmatch(r"[a-z0-9-]+", slug):
        raise IconError("slug: lowercase letters, digits and '-' only")
    with open(src, "rb") as fh:
        data = clean_svg(fh.read())
    fname = slug + ".svg"
    with open(os.path.join(icon_dir, fname), "wb") as fh:
        fh.write(data)
    idx = load_index(index)
    entry = {"slug": slug, "name": name, "aliases": aliases, "file": fname, "sha256": sha256(data)}
    idx["icons"] = sorted([i for i in idx["icons"] if i["slug"] != slug] + [entry], key=lambda i: i["slug"])
    with open(index, "w", encoding="utf-8") as fh:
        json.dump(idx, fh, indent=2, ensure_ascii=False)
        fh.write("\n")
    return entry


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("query", nargs="?")
    ap.add_argument("--list", action="store_true")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--size", type=int, default=DEFAULT_SIZE)
    ap.add_argument("--import", dest="src", metavar="SVG")
    ap.add_argument("--slug")
    ap.add_argument("--name")
    ap.add_argument("--alias", action="append", default=[])
    a = ap.parse_args(argv)
    try:
        if a.src:
            if not (a.slug and a.name):
                ap.error("--import needs --slug and --name")
            print(json.dumps(import_svg(a.src, a.slug, a.name, a.alias), indent=2))
            return 0
        icons = load_index()["icons"]
        if a.list:
            for i in icons:
                print(f"{i['slug']:<18} {i['name']}  ({', '.join(i.get('aliases', []))})")
            return 0
        if not a.query:
            ap.error("give a brand name, --list or --import")
        entry = find(icons, a.query)
        style = style_for(read_icon(entry), a.size)
        if a.json:
            print(json.dumps({"slug": entry["slug"], "name": entry["name"], "style": style,
                              "width": a.size, "height": a.size}))
        else:
            print(style)
        return 0
    except IconError as e:
        print(f"error: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
