"""A doctor's 3D annotation on a reply (Taha's decisions, 2026-12-05).

The doctor pins structures, or marks spots, on the 3D body and writes a short note. The note is the reply text itself, so the reply
filter still decides what the patient sees; the pins travel beside it as `annotation` and are stored in the doctor message's meta.
Accepted on the sent-case reply routes (case_send.py) and on the thread approve route (chat_api.py).

Same rules as `isValidAnnotation` in mobile/src/chat/annotation.ts:
- exactly {pins, layer}; layer is "muscle" or "bone"
- pins: 1 to 8, each exactly one of
  {kind: "structure", id, tag}: id is a 3D mesh name
  {kind: "spot", point: [x, y, z], regionId, tag}: a point on or near the body (metres, body 1.7 high)
- tag is a plain anatomy word from PIN_TAGS (never ranked, scored or diagnosed); no two structure pins share an id
- an annotated reply is at most NOTE_MAX characters
"""

import math
import re
from collections.abc import Callable
from typing import Any

MAX_PINS, NOTE_MAX = 8, 280
PIN_TAGS = ("muscle", "bone", "joint", "tendon", "ligament", "nerve", "area")
_ID = re.compile(r"[A-Za-z0-9_. ()-]{1,80}")
_REGION = re.compile(r"[a-z][a-z_]{1,39}")


def _number(x: Any) -> bool:
    return isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x)


def _in_body(p: Any) -> bool:
    return (isinstance(p, list) and len(p) == 3 and all(_number(n) for n in p)
            and abs(p[0]) <= 1 and 0 <= p[1] <= 2 and abs(p[2]) <= 1)


def _pin(p: Any) -> dict[str, Any] | None:
    """A normalized copy of one pin, or None when it is malformed."""
    if not isinstance(p, dict) or p.get("tag") not in PIN_TAGS:
        return None
    if p.get("kind") == "structure" and set(p) == {"kind", "id", "tag"} \
            and isinstance(p["id"], str) and _ID.fullmatch(p["id"]):
        return {"kind": "structure", "id": p["id"], "tag": p["tag"]}
    if p.get("kind") == "spot" and set(p) == {"kind", "point", "regionId", "tag"} and _in_body(p["point"]) \
            and isinstance(p["regionId"], str) and _REGION.fullmatch(p["regionId"]):
        return {"kind": "spot", "point": [float(n) for n in p["point"]], "regionId": p["regionId"], "tag": p["tag"]}
    return None


def normalize(a: Any) -> dict[str, Any] | None:
    """A normalized copy of an annotation, or None when it is malformed."""
    if not isinstance(a, dict) or set(a) != {"pins", "layer"} or a["layer"] not in ("muscle", "bone"):
        return None
    pins = a["pins"]
    if not isinstance(pins, list) or not 1 <= len(pins) <= MAX_PINS:
        return None
    clean = [_pin(p) for p in pins]
    if any(p is None for p in clean):
        return None
    ids = [p["id"] for p in clean if p["kind"] == "structure"]  # type: ignore[index]
    if len(set(ids)) != len(ids):
        return None
    return {"pins": clean, "layer": a["layer"]}


def parse_annotation(body: dict[str, Any], text: Any, error: Callable) -> dict[str, Any] | None:
    """The optional `annotation` of a reply body, as a normalized copy; None when the key is absent.
    A wrong shape, or a note (the reply text) longer than NOTE_MAX, is `422 ANNOTATION_MALFORMED`."""
    if "annotation" not in body:
        return None
    clean = normalize(body["annotation"])
    if clean is None or not isinstance(text, str) or len(text) > NOTE_MAX:
        raise error(422, "ANNOTATION_MALFORMED",
                    f"annotation needs layer (muscle or bone) and 1 to {MAX_PINS} pins (a structure or a spot, each with a tag); "
                    f"an annotated reply is at most {NOTE_MAX} characters.")
    return clean
