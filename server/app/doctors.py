# ruff: noqa: B008 - Depends() in argument defaults is how FastAPI declares inputs
"""The demo doctor directory (docs/pending.md SD-5; fields: docs/review/zd-r8-doctor-list.md). Draft, awaiting clinician review.

Only clearly fake demo doctors are listed, and only the ones named in the server's settings:

    SHIFA_DEMO_DOCTORS=A=<doctor user id>,B=<doctor user id>
    SHIFA_UNAVAILABLE_DOCTORS=B

`available` is a demo setting. It does not say a doctor is online or will reply. No name, contact, specialty or anything else
about an account is ever sent, and the list takes nothing about the patient: everyone gets the same list in the same order.

A setting that cannot be read is never guessed: a bad directory lists nobody, and a bad "unavailable" list makes everybody
unavailable. For a case with a danger sign both of these show it to every doctor (visibility.py).
"""

import os
import re
from collections.abc import Callable
from typing import Any

from fastapi import Depends, FastAPI
from sqlalchemy import Connection, Engine, select

from app import db

_ENTRY = re.compile(r"([A-Z])=([^\s,=]{1,100})")


def _configured() -> dict[str, str]:
    """doctor user id -> letter. Empty when the setting is missing or any part of it is unreadable."""
    parts = [p.strip() for p in os.environ.get("SHIFA_DEMO_DOCTORS", "").split(",") if p.strip()]
    found = [_ENTRY.fullmatch(p) for p in parts]
    if not parts or not all(found):
        return {}
    letters, ids = [m[1] for m in found], [m[2] for m in found]
    if len(set(letters)) != len(letters) or len(set(ids)) != len(ids):
        return {}
    return dict(zip(ids, letters, strict=True))


def directory(c: Connection) -> list[dict[str, Any]]:
    """The listed doctors, by letter. An id that is not a doctor account on this server is left out."""
    configured = _configured()
    if not configured:
        return []
    off = {p.strip() for p in os.environ.get("SHIFA_UNAVAILABLE_DOCTORS", "").split(",") if p.strip()}
    understood = off <= set(configured.values())
    real = set(c.execute(select(db.users.c.id).where(db.users.c.id.in_(list(configured)), db.users.c.role == "doctor")).scalars())
    return [{"id": doctor_id, "letter": letter, "demo": True, "available": understood and letter not in off}
            for doctor_id, letter in sorted(configured.items(), key=lambda item: item[1]) if doctor_id in real]


def entry(c: Connection, doctor_id: str) -> dict[str, Any] | None:
    return next((d for d in directory(c) if d["id"] == doctor_id), None)


def is_available(c: Connection, doctor_id: str) -> bool:
    found = entry(c, doctor_id)
    return found is not None and found["available"]


def add_routes(app: FastAPI, engine: Engine, *, current_user: Callable, error: Callable) -> None:
    @app.get("/doctors")
    def list_doctors(user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
        if user["role"] not in ("patient", "doctor"):
            raise error(403, "ROLE_NOT_ALLOWED", "This account type cannot read the doctor list.")
        with engine.connect() as c:
            return {"doctors": directory(c)}
