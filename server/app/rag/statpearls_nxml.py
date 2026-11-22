"""Turn the StatPearls NXML archive (from the NCBI FTP) into region-filtered JSONL chunks.

How to run (after you confirmed the licence and set licence_confirmed=True in sources.py):

    # 1. download (1.9 GB) from the official NCBI FTP, NOT from Hugging Face
    #    https://ftp.ncbi.nlm.nih.gov/pub/litarch/3d/12/statpearls_NBK430685.tar.gz
    # 2. python -m app.rag.statpearls_nxml statpearls_NBK430685.tar.gz out/statpearls_shoulder.jsonl

Demo only, not for real patients. Content is draft, awaiting clinician review.
"""

import json
import sys
import tarfile
import xml.etree.ElementTree as ET
from collections.abc import Iterator
from pathlib import Path

from app.rag.chunking import Chunk
from app.rag.loaders import filtered_chunks
from app.rag.msk_filter import MskClassifier
from app.rag.sources import require

MAX_CHARS = 1000  # merge short paragraphs up to about this size
SHORT_PARAGRAPH = 200
MAX_NXML_BYTES = 20_000_000  # skip absurd files


def _text(el: ET.Element) -> str:
    """All text inside an element, whitespace-normalised."""
    return " ".join("".join(el.itertext()).split())


def _is_subtitle(p: ET.Element) -> bool:
    """A <p> that holds only one <bold> run is a sub-heading in StatPearls."""
    kids = list(p)
    return (
        p.tag == "p"
        and len(kids) == 1
        and kids[0].tag == "bold"
        and not (kids[0].tail or "").strip()
        and not (p.text or "").strip()
    )


def parse_nxml(xml_bytes: bytes, fname: str = "article") -> list[dict]:
    """Return [{id, title, content}] snippets for one StatPearls article."""
    if b"<!ENTITY" in xml_bytes:  # downloaded files are untrusted: refuse entity tricks
        raise ValueError(f"{fname}: XML entity declarations are not allowed")
    root = ET.fromstring(xml_bytes)
    title_el = root.find(".//title")
    article = _text(title_el) if title_el is not None else fname

    out: list[dict] = []
    for sec in root.iter("sec"):
        t = sec.find("./title")
        sec_title = _text(t) if t is not None else ""
        heading = " -- ".join(x for x in (article, sec_title) if x)
        blocks: list[tuple[str, str]] = []  # (heading, text) in reading order
        for ch in sec:
            if _is_subtitle(ch):
                heading = " -- ".join(x for x in (article, sec_title, _text(ch)) if x)
                blocks.append((heading, ""))  # marker: never merge across a sub-heading
                continue
            if ch.tag == "p":
                pieces = [_text(ch)]
            elif ch.tag == "list":
                pieces = [_text(item) for item in ch]
            else:
                continue
            blocks.extend((heading, p) for p in pieces if p)

        pending_heading, pending = "", ""
        for block_heading, piece in blocks:
            if not piece:  # sub-heading marker
                if pending:
                    out.append({"id": f"{fname}_{len(out)}", "title": pending_heading, "content": pending})
                pending_heading, pending = block_heading, ""
                continue
            can_merge = (
                pending and block_heading == pending_heading
                and len(piece) < SHORT_PARAGRAPH and len(pending) + len(piece) < MAX_CHARS
            )
            if can_merge:
                pending = f"{pending} {piece}"
                continue
            if pending:
                out.append({"id": f"{fname}_{len(out)}", "title": pending_heading, "content": pending})
            pending_heading, pending = block_heading, piece
        if pending:
            out.append({"id": f"{fname}_{len(out)}", "title": pending_heading, "content": pending})
    return out


def iter_archive(archive: Path) -> Iterator[tuple[str, bytes]]:
    """Yield (name, bytes) for every .nxml in the tar.gz without extracting to disk."""
    with tarfile.open(archive, "r:gz") as tar:
        for member in tar:
            if member.isfile() and member.name.endswith(".nxml") and member.size < MAX_NXML_BYTES:
                f = tar.extractfile(member)
                if f:
                    yield Path(member.name).stem, f.read()


def build_chunks(
    archive: Path, region: str | None = "shoulder", only_region: bool = True
) -> Iterator[Chunk]:
    """Stream MSK chunks out of the archive. Needs the licence flag on.

    only_region=True keeps just `region` text; False keeps all MSK text, tagging `region` hits.
    """
    require("statpearls", "retrieval")
    classifier = MskClassifier(region, only_region)
    for fname, data in iter_archive(archive):
        try:
            snippets = parse_nxml(data, fname)
        except (ET.ParseError, ValueError):
            continue  # one bad file must not stop the run
        for s in snippets:
            yield from filtered_chunks("statpearls", s["id"], s["title"], s["content"], classifier)


def main(argv: list[str]) -> int:
    if len(argv) not in (3, 4) or (len(argv) == 4 and argv[3] != "all"):
        print("usage: python -m app.rag.statpearls_nxml <archive.tar.gz> <out.jsonl> [all]")
        print("  default keeps shoulder text only; 'all' keeps all bone/muscle text, shoulder tagged")
        return 2
    n = 0
    out = Path(argv[2])
    out.parent.mkdir(parents=True, exist_ok=True)
    with out.open("w", encoding="utf-8") as f:
        for c in build_chunks(Path(argv[1]), only_region=len(argv) == 3):
            f.write(json.dumps({"id": c.chunk_id, "title": c.title, "content": c.text,
                                "source": c.source, "region": c.region}) + "\n")
            n += 1
    print(f"wrote {n} shoulder chunks to {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
