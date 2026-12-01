"""ZD-7: `source` holds one source; a question that also relies on another page lists it in `additionalSources`."""
import json

from app.gate import SHARED_DIR


def questions():
    for path in sorted(SHARED_DIR.glob("questions_*.json")):
        for q in json.loads(path.read_text(encoding="utf-8"))["questions"]:
            yield path.name, q


def test_additional_sources_are_new_https_links():
    seen = 0
    for name, q in questions():
        if "additionalSources" not in q:
            continue
        seen += 1
        extra = q["additionalSources"]
        assert isinstance(extra, list) and extra, (name, q["questionId"])
        assert all(isinstance(u, str) and u.startswith("https://") for u in extra), (name, q["questionId"])
        assert len(set(extra)) == len(extra) and q["source"] not in extra, (name, q["questionId"])
    assert seen
