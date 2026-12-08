"""Thin wrapper around the Groq-hosted model.

The model is used for: choosing the next tool from an allowed list (it is never given
the patient's words), proposing a listed option for a typed answer, answering in the patient AI chat, writing up a ranking that code already produced, and (off by default, SD-10) drafting wording for the doctor's reply to a case the
gate has already referred. It never makes a
safety decision. Without GROQ_API_KEY everything falls back to code.

MOCK MODE (SHIFA_LLM=mock): a deterministic stand-in for the model, for demos and for phone development with no key and no
network. It sits at the same seam as the real model, so every safety rule still runs around it: the planner's choice is still
checked against the allowed tools, the write-up is still checked and still cannot reorder, add or remove a condition, and the
matcher's reply still goes through the phrase detector, the instruction screen, the strict schema and the confirmation rules.
The mock never decides anything the real model could not. It is opt-in and never switches on by itself; a prompt it does not
know raises LLMUnavailableError, and the caller then falls back to code exactly as it does without a key.

Check your key and model from the server folder:   .venv\\Scripts\\python -m app.llm
"""

import json
import os
import re

from app import prompt_guard
from app.config import load_env

load_env()

DEFAULT_MODEL = "openai/gpt-oss-120b"  # override with GROQ_MODEL
MOCK_ENV = "SHIFA_LLM"  # set to "mock" for the deterministic stand-in
TIMEOUT_SECONDS = 20


class LLMUnavailableError(RuntimeError):
    pass


def mock_enabled() -> bool:
    return os.environ.get(MOCK_ENV, "").strip().lower() == "mock"


def available() -> bool:
    return mock_enabled() or bool(os.environ.get("GROQ_API_KEY"))


def model_name() -> str:
    return "mock" if mock_enabled() else os.environ.get("GROQ_MODEL", DEFAULT_MODEL)


# ---------------------------------------------------------------- the deterministic stand-in

_YES = {"yes", "yeah", "yep", "haan", "han", "ji"}
_NO = {"no", "nope", "nahi", "nahin", "nai"}


def _words(text: str) -> set[str]:
    return set(re.findall(r"\w+", text.casefold()))


def _mock_planner(user: str) -> str:
    allowed = json.loads(user).get("allowed") or []
    if not allowed:
        raise LLMUnavailableError("the mock planner has no allowed tool")
    return str(allowed[0])  # the first allowed tool: the same choice the code makes without a model


def _mock_match(user: str) -> str:
    """Pick an option only when the text plainly names it: a lone yes/no word, or exactly one of the question's own options."""
    data = json.loads(user)
    options = data.get("options") or []
    words = _words(str(data.get("patient_text", "")))
    ids = {str(o["id"]) for o in options}
    named = [str(o["id"]) for o in options if _words(str(o["id"]).replace("_", " ")) <= words or _words(str(o.get("label", ""))) <= words]
    if len(named) == 1 and len(words) <= 6:
        return json.dumps({"option_id": named[0], "confidence": 0.9})
    yes, no = bool(words & _YES), bool(words & _NO)
    if ids == {"yes", "no"} and yes != no:
        return json.dumps({"option_id": "yes" if yes else "no", "confidence": 0.9})
    return json.dumps({"option_id": "unclear", "confidence": 0.0})


def _mock_writeup(user: str) -> str:
    """One plain sentence per condition built only from the facts the request carries; the model never supplies an order."""
    request = json.loads(user)
    explanations = {item["conditionId"]: f"{item['name']}: {item['uncertainty']}. (Demo write-up; the order and the facts come from code.)"
                    for item in request.get("ranking", [])}
    return json.dumps({"explanations": explanations, "muscleNote": "Demo note: the movement results are listed above."})


def _mock_draft(user: str) -> str:
    """A plain demo suggestion built only from the facts the request carries (SD-10). It never diagnoses or reassures."""
    facts = json.loads(user).get("facts") or []
    return json.dumps({"doctorNote": f"Demo note: {len(facts)} facts were reported and the safety check has already referred this patient.",
                       "replyText": "A doctor will look at your answers."})


def _mock_reply(system: str, user: str) -> str:
    if system.startswith("You supervise a physiotherapy triage flow"):
        return _mock_planner(user)
    if system.startswith("You match a patient's own words"):
        return _mock_match(user)
    if system.startswith("You write short explanations for a doctor"):
        return _mock_writeup(user)
    if system.startswith("You help a doctor by drafting wording"):
        return _mock_draft(user)
    raise LLMUnavailableError("the mock model has no reply for this prompt")


def chat(system: str, user: str, json_mode: bool = False) -> str:
    if mock_enabled():
        return _mock_reply(system, user)
    if not available():
        raise LLMUnavailableError("GROQ_API_KEY is not set")
    from groq import Groq  # imported here so the server and tests run without a key

    if prompt_guard.TAG_OPEN in system:  # a prompt that carries patient words: delimit them
        user = prompt_guard.wrap(user)
    client = Groq(api_key=os.environ["GROQ_API_KEY"], timeout=TIMEOUT_SECONDS)
    extra = {"response_format": {"type": "json_object"}} if json_mode else {}
    response = client.chat.completions.create(
        model=model_name(),
        messages=[{"role": "system", "content": system}, {"role": "user", "content": user}],
        temperature=0,
        **extra,
    )
    return response.choices[0].message.content or ""


def check() -> int:
    """Make one tiny call and say plainly whether the key and model work."""
    if not available():
        print("No key found. Paste it after GROQ_API_KEY= in server/.env and save the file.")
        return 1
    print(f"Key found. Model: {model_name()}. Calling Groq...")
    try:
        reply = chat("Reply with the single word: ready", "Are you there?")
    except Exception as error:  # noqa: BLE001 - report any failure in plain words
        print(f"FAILED: {type(error).__name__}: {error}")
        print("If the model was not found, set GROQ_MODEL in server/.env to a current model name.")
        return 1
    print(f"OK. The model replied: {reply.strip()!r}")
    return 0


if __name__ == "__main__":
    raise SystemExit(check())
