"""Builds docs/api-examples.md: one real request and response per endpoint the phone uses.

Draft, awaiting clinician review. Demo only. Nothing is written by hand: this runs a small scenario against the real server (a
throw-away SQLite file, the deterministic mock model, a fixed demo patient and doctor) and records what the server really sent.
Tokens, times and generated ids are replaced by placeholders so the file is stable; long lists are shortened and say so.

    python scripts/build_api_examples.py            writes docs/api-examples.md
    python scripts/build_api_examples.py --check    exits 1 if the file on disk is out of date (the test uses this)

Run it again after ANY change to an endpoint's request or response; `server/tests/test_api_examples.py` fails if you forget.
"""

import json
import os
import re
import sys
import tempfile
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "server"))

from fastapi.testclient import TestClient  # noqa: E402

from app import accounts  # noqa: E402
from app.api import create_app  # noqa: E402
from app.gate import SHARED_DIR  # noqa: E402
from app.narrowing import SPECS  # noqa: E402

OUT = ROOT / "docs" / "api-examples.md"
PATIENT = {"email": "ana@example.org", "password": "correct horse 42", "displayName": "Ana"}
DOCTOR = {"email": "dr.khan@example.org", "password": "doctor password 1", "displayName": "Dr Khan"}
# Fake codes, set only while the examples are built and never written to the document (the recorded request shows a placeholder).
FAKE_DOCTOR_CODE, FAKE_PHYSIO_CODE = "example-doctor-code-0001", "example-physio-code-0002"
CODE_ENV = ("DOCTOR_INVITE_CODE", "PHYSIO_INVITE_CODE")
SHORTEN_AFTER = 3

_TIME = re.compile(r"^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}")
_USER = re.compile(r"^u_[0-9a-f]{16}$")
_UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")


def redact(body: Any) -> Any:
    """The request as it is shown in the document: an invite code is always a placeholder, so no code (even a fake one) is written."""
    if isinstance(body, dict) and "inviteCode" in body:
        return {**body, "inviteCode": "<invite-code>"}
    return body


def normalise(value: Any, key: str = "") -> Any:
    """Replace what changes on every run (tokens, times, generated ids) and shorten long lists, so the file is stable."""
    if isinstance(value, dict):
        return {k: normalise(v, k) for k, v in value.items()}
    if isinstance(value, list):
        items = [normalise(v, key) for v in value]
        if key == "threads" and all(isinstance(i, dict) and "intakeId" in i for i in items):
            # The server lists newest first, but two threads made in the same second tie on the time and swap places when a second
            # boundary falls between them: the document would differ from run to run. Listed by intake id here so it never does.
            items = sorted(items, key=lambda i: i["intakeId"])
        if len(items) > SHORTEN_AFTER:
            return [*items[:2], f"<... {len(items) - 2} more items, shortened in this document>"]
        return items
    if isinstance(value, str):
        if key == "token":
            return "<bearer-token>"
        if _TIME.match(value):
            return "<time>"
        if _USER.match(value):
            return "<user-id>"
        if _UUID.match(value):
            return "<uuid>"
    return value


class Recorder:
    def __init__(self, client: TestClient) -> None:
        self.client, self.items = client, []
        self.headers: dict[str, dict[str, str]] = {}

    def call(self, title: str, who: str | None, method: str, path: str, body: Any = None, note: str = "", show: bool = True,
             label: str | None = None):
        headers = self.headers.get(who or "", {})
        reply = self.client.request(method, path, json=body, headers=headers)
        if show:
            self.items.append({"title": title, "who": who or "anyone", "method": method, "path": label or path, "request": redact(body),
                               "status": reply.status_code, "response": normalise(reply.json()) if reply.content else None, "note": note})
        return reply


def shoulder_answers() -> list[dict[str, Any]]:
    cases = json.loads((SHARED_DIR / "gate_test_cases.json").read_text(encoding="utf-8"))["cases"]
    return next(c for c in cases if c["caseId"] == "routine_low_risk")["answers"]


def knee_answer() -> tuple[dict[str, Any], str]:
    cases = json.loads((SHARED_DIR / "gate_test_cases_knee.json").read_text(encoding="utf-8"))["cases"]
    return next(c for c in cases if c["expectedOutput"]["verdict"] == "SAFE")["answers"][0], json.loads((SHARED_DIR / "questions_knee.json").read_text(encoding="utf-8"))["contentVersion"]


def event(intake: str, key: str, answer: dict[str, Any], version: str = "shoulder-3", **extra: Any) -> dict[str, Any]:
    return {"idempotencyKey": key, "intakeId": intake, "contentVersion": version, "answer": answer, **extra}


def scenario(rec: Recorder, engine) -> None:
    # ---------------------------------------------------------------- sign-in
    rec.call("Health check", None, "GET", "/health")
    reply = rec.call("Patient sign-up", None, "POST", "/auth/register", PATIENT, "A patient account. The role is never read from the request.")
    rec.headers["patient"] = {"Authorization": f"Bearer {reply.json()['token']}"}
    rec.call("Sign in", None, "POST", "/auth/login", {"email": PATIENT["email"], "password": PATIENT["password"]})
    with engine.begin() as c:
        accounts.create_account(c, DOCTOR["email"], DOCTOR["password"], DOCTOR["displayName"], "doctor")  # a doctor is made by command only
    reply = rec.call("Doctor sign-in", None, "POST", "/auth/login", {"email": DOCTOR["email"], "password": DOCTOR["password"]},
                     "Doctor accounts are created with `python -m app.accounts create-doctor`, never through the API.")
    rec.headers["doctor"] = {"Authorization": f"Bearer {reply.json()['token']}"}
    rec.call("Who am I", "patient", "GET", "/auth/me")
    # ---------------------------------------------------------------- invite codes and roles (the codes are fake, set only while this runs)
    rec.call("Sign up as a doctor with an invite code", None, "POST", "/auth/register",
             {"email": "dr.new@example.org", "password": DOCTOR["password"], "displayName": "Dr New", "inviteCode": FAKE_DOCTOR_CODE},
             "The code decides the role; the request never names one. DOCTOR_INVITE_CODE gives a doctor, PHYSIO_INVITE_CODE a physiotherapist, "
             "no code a patient. The code is shown as a placeholder here and is never stored, logged or echoed.")
    rec.call("A wrong invite code", None, "POST", "/auth/register",
             {"email": "nobody@example.org", "password": DOCTOR["password"], "inviteCode": "not-the-real-code-123"},
             "The same plain 403 for any wrong code, whatever the role it was meant for. Nothing is created. Five wrong codes in a row lock "
             "code sign-up for 15 minutes (429 `INVITE_LOCKED`); a patient who sends no code is never affected.")
    with engine.begin() as c:
        accounts.create_account(c, "pt.demo@example.org", PATIENT["password"], "Pat Physio", "physiotherapist")
    reply = rec.call("Physiotherapist sign-in", None, "POST", "/auth/login", {"email": "pt.demo@example.org", "password": PATIENT["password"]},
                     "A physiotherapist can sign in, but has no access to any intake or doctor route until the doctor and Zaid decide what that role may see.",
                     show=False)
    rec.headers["physio"] = {"Authorization": f"Bearer {reply.json()['token']}"}
    rec.call("A physiotherapist is refused on an intake", "physio", "GET", "/intakes/demo-1/gate",
             note="Refused before the intake is looked up, so it cannot be used to find out which intake ids exist.")
    rec.call("A physiotherapist is refused on a doctor route", "physio", "GET", "/doctor/threads")
    rec.call("Development sign-in (off unless SHIFA_DEV_LOGIN=1)", None, "POST", "/auth/dev-login", {"userId": "demo-patient", "role": "patient"},
             "Disabled by default: 404 unless the server is started with SHIFA_DEV_LOGIN=1.")

    # ---------------------------------------------------------------- sync
    answers = shoulder_answers()
    for number, answer in enumerate(answers, 1):
        rec.call("Sync one answer (the last one completes the screen)", "patient", "POST", "/sync/answers",
                 event("demo-1", f"ex-a-{number}", answer), show=number in (1, len(answers)),
                 note="No `region`: the shoulder. The reply is the gate result for everything stored so far.", label="/sync/answers")
    knee, version = knee_answer()
    rec.call("Sync an answer for another region", "patient", "POST", "/sync/answers",
             event("demo-knee", "ex-k-1", knee, version, region="knee"),
             "`region` is the registry key of the bank; the first event of an intake sets it. `contentVersion` is that region's bank version.")
    moves = [{"movementId": m, "painful": index == 0, "weak": False, "unableToDo": False, "measuredAngle": None, "state": "done"}
             for index, m in enumerate(list(SPECS["shoulder"].movements)[:4])]
    rec.call("Sync the app context (tapped region and movements)", "patient", "POST", "/sync/context",
             {"idempotencyKey": "ex-c-1", "intakeId": "demo-1", "contentVersion": "shoulder-3",
              "context": {"regionId": "shoulder_right_front", "appAnswers": [], "movements": moves}})

    # ---------------------------------------------------------------- reads
    rec.call("The gate result", "patient", "GET", "/intakes/demo-1/gate")
    rec.call("The patient report (never a ranking, a condition or a score)", "patient", "GET", "/intakes/demo-1/report")
    rec.call("The doctor report (doctor accounts only)", "doctor", "GET", "/intakes/demo-1/doctor-report",
             "The ranked differential is doctor-only. `writeUpBy` is `mock` here because the examples are made with the mock model.")
    rec.call("The audit history (doctor accounts only)", "doctor", "GET", "/intakes/demo-1/audit")

    # ---------------------------------------------------------------- chat
    rec.call("A patient chat message", "patient", "POST", "/intakes/demo-chat-1/chat", {"text": "my shoulder hurts at night", "lang": "en"},
             "Every reply carries `aiLabel`. The reply is a fixed sentence or the question bank's own wording.")
    rec.call("The chat so far", "patient", "GET", "/intakes/demo-chat-1/chat",
             note="`lastId` is the newest message id: keep it as the next `since`. `doctorReplied` tells the patient a doctor answered.")
    rec.call("Only what is new since a message id (polling)", "patient", "GET", "/intakes/demo-chat-1/chat?since=1&limit=50",
             note="`since` returns only newer messages, `limit` (1 to 500) caps them, and `moreAvailable` says the list was cut short.",
             label="/intakes/demo-chat-1/chat?since=<last id>&limit=<n>")
    rec.call("A message that states a danger (opens the fixed question)", "patient", "POST", "/intakes/demo-chat-2/chat",
             {"text": "I have chest pain"},
             "A phrase in the text is NOT an answer: it opens the fixed question, which counts as not sure until the patient answers. "
             "`detected` lists the opened questions; nothing is escalated yet.")
    rec.call("The patient taps Yes on the opened question", "patient", "POST", "/sync/answers",
             event("demo-chat-2", "ex-chat-2-chest", {"questionId": "chest", "type": "yesno", "value": True, "state": "answered"}),
             "Only the patient's own answer decides. The gate now says RED_FLAG.", label="/sync/answers")
    rec.call("The next message after a danger answer (escalates)", "patient", "POST", "/intakes/demo-chat-2/chat", {"text": "it is getting worse"},
             "The gate runs, the thread is escalated, and the reply is the fixed referral text.")
    rec.call("The doctor's thread list", "doctor", "GET", "/doctor/threads",
             note="Newest first, with the patient's display name (never the email). Page with `?limit=` (1 to 200) and `?offset=`; `total` counts all. "
                  "(This document lists the threads by intake id so it is the same on every run.)")
    rec.call("One thread: history, why it escalated, the drafts", "doctor", "GET", "/doctor/threads/demo-chat-2")
    rec.call("A fresh AI draft", "doctor", "POST", "/doctor/threads/demo-chat-2/draft", None, "A new version; earlier versions stay.")
    rec.call("Save the doctor's edit", "doctor", "PUT", "/doctor/threads/demo-chat-2/draft",
             {"baseVersion": 2, "replyText": "Please come to the clinic today so we can examine you. If you feel worse, call 1122 now."},
             "`baseVersion` must be the latest version, so two edits never overwrite each other.")
    rec.call("Approve the draft", "doctor", "POST", "/doctor/threads/demo-chat-2/approve", {"version": 3},
             "The approved reply text becomes a doctor message the patient can read.")
    rec.call("The patient reads the doctor's reply", "patient", "GET", "/intakes/demo-chat-2/chat")

    # ---------------------------------------------------------------- check-in and matcher
    rec.call("A follow-up check-in", "patient", "POST", "/intakes/demo-1/check-in",
             {"checkInId": "ci-1", "status": "same", "note": "about the same", "answers": []})
    rec.call("The check-ins so far", "patient", "GET", "/intakes/demo-1/check-ins")
    match = rec.call("Match a write-in to an option (nothing is answered yet)", "patient", "POST", "/answers/match",
                     {"intake_id": "demo-1", "question_id": "fever", "text": "no", "lang": "en"},
                     "Needs the patient's tap before it becomes an answer. A low-risk answer to a danger question always needs the tap.")
    rec.call("The patient confirms the match", "patient", "POST", f"/answers/match/{match.json()['match_id']}/confirm",
             {"confirmed": True}, "Only this step turns a matched option into a real answer, through the normal gate.",
             label="/answers/match/{match_id}/confirm")


def build() -> str:
    # The examples are made with the mock model and no key. The environment is put back afterwards, so calling this from a test
    # (or any other program) never leaves the mock switched on.
    saved = {name: os.environ.get(name) for name in ("GROQ_API_KEY", "SHIFA_LLM", *CODE_ENV)}
    os.environ.pop("GROQ_API_KEY", None)
    os.environ["SHIFA_LLM"] = "mock"
    os.environ["DOCTOR_INVITE_CODE"], os.environ["PHYSIO_INVITE_CODE"] = FAKE_DOCTOR_CODE, FAKE_PHYSIO_CODE
    try:
        with tempfile.TemporaryDirectory() as folder:
            app = create_app(f"sqlite:///{Path(folder) / 'examples.db'}", dev_login=False)
            with TestClient(app) as client:
                recorder = Recorder(client)
                scenario(recorder, app.state.engine)
            app.state.engine.dispose()
    finally:
        for name, value in saved.items():
            if value is None:
                os.environ.pop(name, None)
            else:
                os.environ[name] = value
    lines = [
        "# API examples (generated)", "",
        "> Draft, awaiting clinician review. Demo only, not for real patients. **Generated by `python scripts/build_api_examples.py`; do not edit by hand.**",
        "> Each example is a real request and the real response from the server, made with the deterministic mock model (`SHIFA_LLM=mock`).",
        "> Tokens, times and generated ids are shown as placeholders, and lists longer than three items are shortened. All routes except",
        "> `/health`, sign-in and sign-up need `Authorization: Bearer <token>`. Details and rules: `docs/server-api.md`.", "",
    ]
    for item in recorder.items:
        lines += [f"## {item['title']}", "", f"`{item['method']} {item['path']}`: allowed for **{item['who']}**.", ""]
        if item["note"]:
            lines += [item["note"], ""]
        if item["request"] is not None:
            lines += ["Request:", "", "```json", json.dumps(item["request"], indent=2, ensure_ascii=False), "```", ""]
        lines += [f"Response ({item['status']}):", "", "```json", json.dumps(item["response"], indent=2, ensure_ascii=False), "```", ""]
    return "\n".join(lines).rstrip() + "\n"


def main(argv: list[str]) -> int:
    text = build()
    if argv[:1] == ["--check"]:
        current = OUT.read_text(encoding="utf-8").replace("\r\n", "\n") if OUT.exists() else ""
        if current != text:
            print("docs/api-examples.md is out of date. Run: python scripts/build_api_examples.py")
            return 1
        print("docs/api-examples.md is up to date.")
        return 0
    OUT.write_text(text, encoding="utf-8", newline="\n")
    print(f"wrote {OUT} ({text.count(chr(10))} lines)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
