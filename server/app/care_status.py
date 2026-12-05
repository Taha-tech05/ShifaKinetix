"""One plain status per assessment for the patient's My Care list (decision by Taha, 2026-12-05). Presentation only: it reads
what the server already holds (follow-up, assignment, thread) and never changes or decides a safety result.

Order, first match wins:
  follow_up_due   a check-in the doctor scheduled for later (24, 48 or 72 hours) is due; the check-in a reply makes due at
                  once (0 hours) reads as doctor_replied, since the reply is what is new
  closed          the last scheduled check-in is done, the patient felt better and the gate said SAFE
  waiting_doctor  a done check-in that was not "better and SAFE" waits for the doctor
  doctor_replied  the doctor's reply is in the thread
  waiting_doctor  the case went to a doctor (chosen, assigned or escalated) and there is no reply yet
  not_sent        the assessment never went to a doctor
"""

from typing import Any

from sqlalchemy import Connection

from app import assignment, case_send, followup, threads

STATUSES = ("follow_up_due", "closed", "waiting_doctor", "doctor_replied", "not_sent")


def care_status(c: Connection, intake_id: str, thread_status: str | None) -> str:
    fu = followup.state(c, intake_id)
    if fu["due"] and (fu["hours"] or 0) > 0:
        return "follow_up_due"
    last = fu["lastCheckIn"]
    if fu["due"]:
        return "doctor_replied"
    if fu["scheduled"] and fu["completedAt"] and last is not None:
        return "closed" if last["status"] == "better" and last["gateVerdict"] == "SAFE" else "waiting_doctor"
    if thread_status == threads.DOCTOR_REPLIED:
        return "doctor_replied"
    if (thread_status == threads.ESCALATED or assignment.get_assignment(c, intake_id) is not None
            or case_send.get_send(c, intake_id) is not None):
        return "waiting_doctor"
    return "not_sent"


def with_care_status(c: Connection, rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [{**r, "careStatus": care_status(c, r["intakeId"], r.get("threadStatus"))} for r in rows]
