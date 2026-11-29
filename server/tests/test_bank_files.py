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
