"""Extract a story from the scanned anthology PDF into clean paragraphs.

Usage: python tools/extract_story.py <first_pdf_page> <last_pdf_page> [out.txt]

Pages are 1-based. The PDF has an OCR text layer whose word boxes are noisy:
words belonging to one visual line often sit on slightly different baselines.
We therefore rebuild lines by following the content-stream order and chaining
words that continue to the right, then split paragraphs on indentation and
vertical gaps.
"""
import re
import sys
import statistics
from collections import Counter

import pymupdf

PDF = r"C:\Users\gnatho\.t3\userdata\attachments\331e85f9-956e-47ed-9d6b-60b8644b5015-44d162f6-1ba2-49ea-b6f1-e0198450c9e6-pdf.pdf"

HEADER_Y = 32.0  # running head / page number live above this


def page_lines(page):
    words = [w for w in page.get_text("words") if w[3] > HEADER_Y and w[4].strip()]
    lines = []
    for w in words:
        if lines:
            line = lines[-1]
            last = line["words"][-1]
            same_line = (
                w[0] >= last[2] - 4.0
                and abs(w[1] - last[1]) < 16.0
                and w[0] > line["x0"] + 8.0
            )
            if same_line:
                line["words"].append(w)
                continue
        lines.append({"words": [w], "x0": w[0], "y": w[1]})
    out = []
    for line in lines:
        text = " ".join(w[4] for w in line["words"])
        text = re.sub(r"\s+", " ", text).strip()
        out.append({
            "text": text,
            "x0": line["x0"],
            "x1": line["words"][-1][2],
            "y": line["y"],
        })
    return out


def main():
    first, last = int(sys.argv[1]), int(sys.argv[2])
    out = sys.argv[3] if len(sys.argv) > 3 else "out.txt"
    doc = pymupdf.open(PDF)

    all_lines = []
    for pno in range(first - 1, last):
        for line in page_lines(doc[pno]):
            line["page"] = pno + 1
            all_lines.append(line)

    body = [l for l in all_lines if len(l["text"]) > 25]
    margin = statistics.median(l["x0"] for l in body)
    right = statistics.median(l["x1"] for l in body)
    gaps = [b["y"] - a["y"] for a, b in zip(all_lines, all_lines[1:]) if a["page"] == b["page"]]
    pitch = statistics.median(gaps)
    print(f"# margin={margin} right={right:.0f} pitch={pitch:.1f}")

    paragraphs, cur, prev = [], [], None
    for line in all_lines:
        text = line["text"]
        if re.fullmatch(r"[\dIVXl\s]+", text) or text.startswith("* from"):
            continue
        if re.fullmatch(r"(?:\d+\s+)?(?:KATHERINE MANSFIELD|The Garden Party)(?:\s+\d+)?", text):
            continue
        new_page = prev is not None and line["page"] != prev["page"]
        if prev is not None:
            indented = line["x0"] > margin + 7.0
            gap = line["y"] - prev["y"]
            big_gap = gap > pitch * 1.55 and not new_page and gap > 0
            short_prev = prev["x1"] < right - 20 and not prev["text"].endswith("-")
            if indented or big_gap or short_prev:
                if cur:
                    paragraphs.append(" ".join(cur))
                cur = []
        cur.append(text)
        prev = line
    if cur:
        paragraphs.append(" ".join(cur))

    def clean(p):
        p = re.sub(r"(\w)-\s+(\w)", lambda m: m.group(1) + m.group(2), p)
        p = re.sub(r"\s+", " ", p).strip()
        return p

    paragraphs = [clean(p) for p in paragraphs]
    with open(out, "w", encoding="utf-8") as f:
        for p in paragraphs:
            f.write(p + "\n\n")
    print(f"# paragraphs={len(paragraphs)} words={sum(len(p.split()) for p in paragraphs)}")


if __name__ == "__main__":
    main()
