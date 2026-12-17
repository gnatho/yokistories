"""Build the static site data files from content/.

Run after editing anything in content/:

    python tools/build.py

Outputs:
    data/library.js              index of all stories
    data/story-<id>.js           one file per story (text + glossary)
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTENT = ROOT / "content"
DATA = ROOT / "data"
WORD_RE = re.compile(r"[A-Za-z0-9]+(?:[’'\-][A-Za-z0-9]+)*")


def normalize(token):
    return token.lower().replace("\u2019", "'")


def parse_story(path):
    raw = path.read_text(encoding="utf-8").strip()
    blocks = [b.strip() for b in re.split(r"\n\s*\n", raw) if b.strip()]
    return ["\n".join(line.strip() for line in b.splitlines()) for b in blocks]


def build_lookup(glossary):
    table = {}
    for key, entry in glossary.items():
        entry.setdefault("display", key)
        table[normalize(key)] = key
        for form in entry.get("forms", []):
            table[normalize(form)] = key
    return table


def main():
    DATA.mkdir(exist_ok=True)
    library = json.loads((CONTENT / "library.json").read_text(encoding="utf-8"))
    index = []

    for item in library:
        sid = item["id"]
        blocks = parse_story(CONTENT / f"{sid}.txt")
        glossary = json.loads((CONTENT / f"{sid}.glossary.json").read_text(encoding="utf-8"))
        lookup = build_lookup(glossary)

        words = 0
        matched = set()
        unmatched = {}
        for block in blocks:
            tokens = WORD_RE.findall(block)
            words += len(tokens)
            for i in range(len(tokens)):
                hit = None
                for n in range(min(6, len(tokens) - i), 0, -1):
                    phrase = " ".join(tokens[i:i + n]).lower()
                    if phrase in lookup:
                        hit = lookup[phrase]
                        break
                if hit:
                    matched.add(hit)
                else:
                    t = normalize(tokens[i])
                    if t.endswith("'s"):
                        t = t[:-2]
                    if t not in lookup:
                        unmatched[t] = unmatched.get(t, 0) + 1

        payload = {
            "id": sid,
            "number": item.get("number", len(index) + 1),
            "title": item["title"],
            "author": item["author"],
            "year": item.get("year"),
            "setting": item.get("setting", ""),
            "blurb": item.get("blurb", ""),
            "accent": item.get("accent", "#1f4b3f"),
            "tags": item.get("tags", []),
            "paragraphs": blocks,
            "glossary": glossary,
        }
        out = DATA / f"story-{sid}.js"
        out.write_text(
            "(window.STORY_DATA = window.STORY_DATA || {})[" + json.dumps(sid) + "] = "
            + json.dumps(payload, ensure_ascii=False, indent=1)
            + ";\n",
            encoding="utf-8",
        )

        meta = {k: v for k, v in payload.items() if k not in ("paragraphs", "glossary")}
        meta["wordCount"] = words
        meta["glossaryCount"] = len(glossary)
        index.append(meta)
        print(f"{sid}: {words} words, {len(blocks)} blocks, {len(glossary)} glossary entries")
        missed = sorted(k for k in glossary if k not in matched)
        if missed:
            print(f"  glossary entries never matched in text: {missed}")
        if "--unmatched" in __import__("sys").argv:
            common = sorted(((c, w) for w, c in unmatched.items() if c >= 2 and len(w) > 4), reverse=True)
            print("  common unmatched:", ", ".join(f"{w}({c})" for c, w in common[:120]))

    (DATA / "library.js").write_text(
        "window.LIBRARY_INDEX = " + json.dumps(index, ensure_ascii=False, indent=1) + ";\n",
        encoding="utf-8",
    )
    print("wrote data/library.js")


if __name__ == "__main__":
    main()
