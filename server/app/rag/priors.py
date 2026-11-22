"""GBD Pakistan priors. Used ONLY to break ties between equally scored conditions."""

import json
from pathlib import Path

from app.rag.keywords import SHARED_RAG
from app.rag.sources import require


def load_priors(path: Path | None = None) -> dict[str, float]:
    """Return {condition: prevalence per 100k}. Conditions with no number yet are left out."""
    require("gbd_pakistan", "prior")
    data = json.loads((path or SHARED_RAG / "gbd_pakistan_priors.json").read_text(encoding="utf-8"))
    return {p["condition"]: p["value"] for p in data["priors"] if p["value"] is not None}


def break_tie(candidates: list[str], priors: dict[str, float]) -> list[str]:
    """Order tied candidates by prior, highest first. Unknown priors go last, order kept."""
    return sorted(candidates, key=lambda c: -priors.get(c, float("-inf")))
