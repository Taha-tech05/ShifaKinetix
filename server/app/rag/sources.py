"""Registry of RAG data sources and what each one may be used for.

Demo only, not for real patients. All content is draft, awaiting clinician review.

Every corpus has a role:
  retrieval  - may be put in the vector store and shown to the model
  eval_only  - test set only, must never be retrieved or shown as evidence
  prior      - tie-breaking numbers only, never evidence for a diagnosis

A corpus is disabled until it has EITHER a confirmed licence (`licence_confirmed`) OR a written team decision
(`team_approval`) naming who decided what it may be used for. Both are changed here, in a reviewed PR. A team
decision is not a licence: it never sets `licence_confirmed`.
"""

from dataclasses import dataclass
from typing import Literal

Role = Literal["retrieval", "eval_only", "prior"]


@dataclass(frozen=True)
class Source:
    key: str
    role: Role
    licence: str
    licence_confirmed: bool
    citation: str
    notes: str = ""
    team_approval: str = ""  # who decided, when, and the limits, for a source with no licence of its own

    @property
    def enabled(self) -> bool:
        return self.licence_confirmed or bool(self.team_approval.strip())


SOURCES: dict[str, Source] = {
    "statpearls": Source(
        key="statpearls",
        role="retrieval",
        licence="CC BY-NC-ND 4.0 (stated on the NCBI book page, NBK430685)",
        # Confirmed from the book page: Attribution, NonCommercial, NoDerivatives.
        #  - credit StatPearls and the authors wherever the text is shown (keep title + source)
        #  - non-commercial use only (demo/FYP; a commercial product needs permission)
        #  - do NOT publish altered versions: never commit the archive or the chunk files to
        #    the repo, and quote text verbatim with a citation instead of rewording it
        licence_confirmed=True,
        citation=(
            "StatPearls Publishing LLC and article authors, via NCBI Bookshelf NBK430685, "
            "CC BY-NC-ND 4.0. https://www.ncbi.nlm.nih.gov/books/NBK430685/"
        ),
        notes=(
            "MedRAG/statpearls on Hugging Face holds NO data: its authors say StatPearls "
            "may not be redistributed. Download the raw archive from the official NCBI FTP: "
            "https://ftp.ncbi.nlm.nih.gov/pub/litarch/3d/12/statpearls_NBK430685.tar.gz "
            "(book NBK430685) and chunk locally. Do not scrape the website."
        ),
    ),
    "textbooks": Source(
        key="textbooks",
        role="retrieval",
        licence="None stated (MedRAG/textbooks has no licence field; the books are copyrighted commercial texts)",
        licence_confirmed=False,
        team_approval=(
            "Team decision 2026-11-23 (Saud, for the team): used for the university FYP demo only, non-commercial, "
            "on local machines. The chunk files are never committed or redistributed. The dataset states no licence, "
            "so this is NOT a confirmed licence: ask the supervisor before any use beyond the demo."
        ),
        citation="MedRAG/textbooks (Xiong et al. 2024), 18 medical textbooks",
        notes="General medicine, not MSK-specific: always filtered to MSK and the region before use. Quote it verbatim with its citation.",
    ),
    "ddxplus": Source(
        key="ddxplus",
        role="eval_only",
        licence="CC-BY 4.0",
        licence_confirmed=True,
        citation="Tchango et al. 2022, DDXPlus. https://github.com/mila-iqia/ddxplus",
        notes="Synthetic, acute-care-biased. Test set only, never retrieval content.",
    ),
    "gbd_pakistan": Source(
        key="gbd_pakistan",
        role="prior",
        licence="IHME GBD terms of use (cite the source)",
        licence_confirmed=True,
        citation="Global Burden of Disease Study 2021, IHME, Pakistan",
        notes="Tie-breaking only. Never shown to patients as evidence.",
    ),
}


class SourceNotAllowed(Exception):
    """Raised when a corpus is used for something its role or licence forbids."""


def require(key: str, role: Role) -> Source:
    src = SOURCES[key]
    if src.role != role:
        raise SourceNotAllowed(f"{key} is '{src.role}', cannot be used as '{role}'")
    if not src.enabled:
        raise SourceNotAllowed(f"{key} licence not confirmed; disabled until reviewed")
    return src
