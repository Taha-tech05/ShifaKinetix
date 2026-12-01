"""Report builder. Draft, awaiting clinician review.

Two separate reports are built from one case. The patient report never
contains the ranking, a condition name or a score. The doctor report carries
the ranked differential and its write-up, and is returned to doctor accounts
only (enforced by the API).
"""

from typing import Any

from app.text_filter import safe_patient_payload
from app.writeup import LABEL, LLM, write_doctor_summary

BANNER = "Demo only, not for real patients."
GUIDANCE = (
    "These are muscles that may be involved, based on the movements you tried. "
    "This is not a diagnosis. Move only as far as comfortable. Stop if pain is sharp or severe."
)
NO_MUSCLES = "The movements did not point to a specific muscle. This is not a diagnosis."
REFERRAL = "Please talk to a doctor about your shoulder before trying any movements."
REFERRAL_GENERIC = "Please talk to a doctor about this area before trying any movements."
UNCLEAR = (
    "Some safety answers are still unclear, so we cannot continue to the movements. "
    "You can review your answers, or talk to a doctor about your shoulder."
)
UNCLEAR_GENERIC = (
    "Some safety answers are still unclear, so we cannot continue to the movements. "
    "You can review your answers, or talk to a doctor about this area."
)


def referral_for(region: str) -> str:
    """The fixed referral sentence. The shoulder keeps its own wording; every other region gets one that names no body part."""
    return REFERRAL if region == "shoulder" else REFERRAL_GENERIC


def unclear_for(region: str) -> str:
    return UNCLEAR if region == "shoulder" else UNCLEAR_GENERIC


def build_patient_report(narrowing: dict[str, Any]) -> dict[str, Any]:
    candidates = narrowing["candidates"]
    report = {
        "banner": BANNER,
        # by name, never in score order: a patient sees no ranking (docs/pending.md SD-12). The doctor's list keeps the order.
        "musclesThatMayBeInvolved": sorted(c["muscleId"] for c in candidates),
        "cluster": narrowing["cluster"],
        "guidance": GUIDANCE if candidates else NO_MUSCLES,
        "talkToDoctor": True,
    }
    return safe_patient_payload(report)


def build_doctor_report(
    ranking: list[dict[str, Any]], narrowing: dict[str, Any], llm: LLM | None = None
) -> dict[str, Any]:
    return {
        "banner": BANNER,
        "label": LABEL,
        "narrowing": narrowing,
        "differential": ranking,
        "writeUp": write_doctor_summary(ranking, narrowing, llm),
    }
