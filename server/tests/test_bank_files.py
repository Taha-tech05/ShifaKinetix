"""scripts/bank_files.py (used by the content scripts) gives the same questions and rules as the server loads. Draft."""

import importlib.util
from pathlib import Path

import pytest

from app.gate import BANKS

_SPEC = importlib.util.spec_from_file_location("bank_files", Path(__file__).resolve().parents[2] / "scripts" / "bank_files.py")
bank_files = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(bank_files)


@pytest.mark.parametrize("region", sorted(BANKS))
def test_the_script_merge_matches_the_loaded_bank(region):
    questions, rules = bank_files.merged(region)
    assert questions["questions"] == BANKS[region].questions
    assert rules["rules"] == BANKS[region].rules


def test_the_source_check_script_collects_every_bank_without_the_network():
    """It is not run in the suite (it downloads pages), so a missing import went unseen: build its list of checks here."""
    for module in ("bs4", "pypdf"):
        pytest.importorskip(module)  # needed by the script only; not a server requirement
    spec = importlib.util.spec_from_file_location("verify_sources", Path(__file__).resolve().parents[2] / "scripts" / "verify_sources.py")
    verify_sources = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(verify_sources)
    assert {check[0] for check in verify_sources.collect()} == set(verify_sources.REGIONS) == set(BANKS)
