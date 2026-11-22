import dataclasses
import io
import tarfile

import pytest

from app.rag import sources
from app.rag.sources import SourceNotAllowed
from app.rag.statpearls_nxml import build_chunks, parse_nxml

SAMPLE = b"""<book-part><title>Rotator Cuff Injury</title>
<sec><title>Introduction</title>
<p>The rotator cuff has four muscles including the supraspinatus.</p>
<p>Short.</p><p>Also short.</p></sec>
<sec><title>Evaluation</title>
<p><bold>Physical exam</bold></p>
<p>A painful arc between 60 and 120 degrees suggests impingement and a subacromial problem in the shoulder.</p>
<list><list-item><p>Empty can test</p></list-item><list-item><p>Drop arm test</p></list-item></list>
</sec></book-part>"""

MALARIA = b"<book-part><title>Malaria</title><sec><title>Intro</title><p>Fever after mosquito bite.</p></sec></book-part>"


def _tar(tmp_path):
    path = tmp_path / "sp.tar.gz"
    with tarfile.open(path, "w:gz") as t:
        for name, data in (("a.nxml", SAMPLE), ("b.nxml", MALARIA), ("bad.nxml", b"<oops")):
            info = tarfile.TarInfo(name)
            info.size = len(data)
            t.addfile(info, io.BytesIO(data))
    return path


def test_parse_builds_titles_and_merges_short_paragraphs():
    snippets = parse_nxml(SAMPLE, "a")
    titles = {s["title"] for s in snippets}
    assert "Rotator Cuff Injury -- Introduction" in titles
    assert "Rotator Cuff Injury -- Evaluation -- Physical exam" in titles
    intro = [s for s in snippets if s["title"].endswith("Introduction")]
    assert len(intro) == 1  # the three short paragraphs were merged into one snippet
    assert intro[0]["content"].endswith("Short. Also short.")
    exam = [s for s in snippets if s["title"].endswith("Physical exam")]
    assert exam and "painful arc" in exam[0]["content"]


def test_parse_rejects_entity_tricks():
    with pytest.raises(ValueError):
        parse_nxml(b'<!DOCTYPE x [<!ENTITY a "b">]><x/>')


def test_build_chunks_blocked_if_licence_flag_is_turned_off(tmp_path, monkeypatch):
    monkeypatch.setitem(sources.SOURCES, "statpearls",
                        dataclasses.replace(sources.SOURCES["statpearls"], licence_confirmed=False))
    with pytest.raises(SourceNotAllowed):
        list(build_chunks(_tar(tmp_path)))


def test_build_chunks_keeps_shoulder_skips_malaria_and_bad_files(tmp_path):
    chunks = list(build_chunks(_tar(tmp_path)))
    assert chunks and all(c.source == "statpearls" and c.region == "shoulder" for c in chunks)
    assert not any("Malaria" in c.title for c in chunks)
