"""Registry of RAG data sources and what each one may be used for.

Demo only, not for real patients. All content is draft, awaiting clinician review.

Every corpus has a role:
  retrieval  - may be put in the vector store and shown to the model
  eval_only  - test set only, must never be retrieved or shown as evidence
  prior      - tie-breaking numbers only, never evidence for a diagnosis

A corpus whose licence is not confirmed is disabled until someone changes
`licence_confirmed` here, in a reviewed PR.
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

    @property
    def enabled(self) -> bool:
        return self.licence_confirmed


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
        licence="Unknown (MedRAG/textbooks has no licence field; books are commercial)",
        licence_confirmed=False,
        citation="MedRAG/textbooks (Xiong et al. 2024), 18 medical textbooks",
        notes="General medicine, not MSK-specific. Filter to MSK chapters if ever enabled.",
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
