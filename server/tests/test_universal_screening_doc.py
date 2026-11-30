"""docs/review/universal-screening.md (ZD-4 a) must match the banks. Draft, awaiting clinician review."""

import importlib.util
from pathlib import Path

_SPEC = importlib.util.spec_from_file_location(
    "build_universal_screening", Path(__file__).resolve().parents[2] / "scripts" / "build_universal_screening.py")
screening = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(screening)


def test_the_screening_comparison_is_up_to_date():
    assert screening.OUT.read_text(encoding="utf-8") == screening.build(), "run: python scripts/build_universal_screening.py"


def test_every_region_asks_both_shared_questions_in_the_comparison():
    for topic in ("Chest pressure (shared block)", "Breathing (shared block)"):
        assert set(screening.TOPICS[topic]) == set(screening.REGIONS)
