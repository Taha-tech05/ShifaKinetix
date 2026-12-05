"""Database schema. PostgreSQL in deployment, SQLite for local development and tests.

Set DATABASE_URL (for example postgresql+psycopg://user:password@host:5432/shifakinetix).
Without it the server uses a local SQLite file.

History tables are append-only: a database trigger rejects UPDATE and DELETE on
audit_log, answer_events, context_events and doctor_actions, so a bug or a
compromised application account cannot rewrite what a patient said or what the
gate decided.
"""

import os
from pathlib import Path

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Engine,
    Float,
    ForeignKey,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    UniqueConstraint,
    create_engine,
    func,
    inspect,
    select,
    text,
)

DEFAULT_URL = f"sqlite:///{Path(__file__).resolve().parents[1] / 'shifakinetix.db'}"
APPEND_ONLY = ("audit_log", "answer_events", "context_events", "doctor_actions", "chat_messages", "reply_drafts", "check_ins",
               "answer_matches", "answer_match_confirmations", "detector_hits")

metadata = MetaData()

users = Table(
    "users", metadata,
    Column("id", String(100), primary_key=True),
    Column("role", String(20), nullable=False),  # patient | doctor
    Column("display_name", String(200), nullable=False, default=""),
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
)

sessions = Table(
    "sessions", metadata,
    Column("token_hash", String(64), primary_key=True),  # sha256 of the bearer token; the token is never stored
    Column("user_id", String(100), ForeignKey("users.id"), nullable=False),
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
    Column("expires_at", DateTime(timezone=True), nullable=False),
)

# Email and password sign-in. The password is never stored, only a salted scrypt hash (app/accounts.py).
credentials = Table(
    "credentials", metadata,
    Column("user_id", String(100), ForeignKey("users.id"), primary_key=True),
    Column("email", String(254), nullable=False, unique=True),  # stored lower-case
    Column("password_hash", String(300), nullable=False),
    Column("failed_attempts", Integer, nullable=False, default=0, server_default="0"),
    Column("locked_until", DateTime(timezone=True), nullable=True),
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
)

intakes = Table(
    "intakes", metadata,
    Column("id", String(200), primary_key=True),
    Column("patient_id", String(100), ForeignKey("users.id"), nullable=False),
    Column("content_version", String(100), nullable=False),
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
    # The safety bank this intake is judged under (the `region` on the sync event). Set when the intake is created and never
    # changed; an old intake has the shoulder. Last in the table because a migration can only append a column.
    Column("region", String(40), nullable=False, default="shoulder", server_default="shoulder"),
)

# One row per synced safety answer. A changed answer or a clarification is a new row; nothing is overwritten.
answer_events = Table(
    "answer_events", metadata,
    Column("seq", Integer, primary_key=True, autoincrement=True),
    Column("idempotency_key", String(200), nullable=False, unique=True),
    Column("intake_id", String(200), ForeignKey("intakes.id"), nullable=False, index=True),
    Column("question_id", String(200), nullable=False),
    Column("answer_json", Text, nullable=False),
    Column("content_version", String(100), nullable=False),
    Column("request_hash", String(64), nullable=False),
    Column("received_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
)

# One row per synced context snapshot (tapped region, raw app answers, movement results).
context_events = Table(
    "context_events", metadata,
    Column("seq", Integer, primary_key=True, autoincrement=True),
    Column("idempotency_key", String(200), nullable=False, unique=True),
    Column("intake_id", String(200), ForeignKey("intakes.id"), nullable=False, index=True),
    Column("context_json", Text, nullable=False),
    # Highest answer_events.seq the server had stored when this snapshot arrived. An answer with a higher seq
    # was received after this evidence, which is how the server decides a follow-up was answered for it.
    Column("answer_seq_before", Integer, nullable=False, server_default="0"),
    Column("content_version", String(100), nullable=False),
    Column("request_hash", String(64), nullable=False),
    Column("received_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
)

# One row per gate run on the server, including SAFE.
audit_log = Table(
    "audit_log", metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("intake_id", String(200), nullable=False, index=True),
    Column("ts", DateTime(timezone=True), nullable=False, server_default=func.now()),
    Column("cause", String(50), nullable=False),  # what caused this gate run
    Column("verdict", String(20), nullable=False),
    Column("fired_rules_json", Text, nullable=False),
    Column("matched_answers_json", Text, nullable=False),
    Column("rule_version", String(100), nullable=False),
)

# One row each time a doctor opens a report or the audit trail.
doctor_actions = Table(
    "doctor_actions", metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("intake_id", String(200), nullable=False, index=True),
    Column("doctor_id", String(100), nullable=False),
    Column("action", String(50), nullable=False),
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
)


# One conversation per intake: open -> escalated -> doctor_replied; back to escalated only for a new danger sign after a reply.
threads = Table(
    "threads", metadata,
    Column("intake_id", String(200), ForeignKey("intakes.id"), primary_key=True),
    Column("patient_id", String(100), ForeignKey("users.id"), nullable=False),
    Column("status", String(20), nullable=False, default="open"),  # open | escalated | doctor_replied
    Column("escalated_at", DateTime(timezone=True), nullable=True),
    Column("escalation_json", Text, nullable=True),  # why: gate verdict, fired rule ids, triggering message
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
)

# A safe or unclear assessment the patient sent to a doctor (docs/pending.md SD-3). Not a thread status: see app/case_send.py.
case_sends = Table(
    "case_sends", metadata,
    Column("intake_id", String(200), ForeignKey("intakes.id"), primary_key=True),
    Column("patient_id", String(100), ForeignKey("users.id"), nullable=False),
    Column("sent_at", DateTime(timezone=True), nullable=False),
    Column("replied_at", DateTime(timezone=True), nullable=True),  # set once, with the doctor's one reply
    Column("replied_by", String(100), nullable=True),
)

# Which doctor a patient chose (docs/pending.md SD-4). `doctor_id` is null while the case waits for any available doctor.
case_assignments = Table(
    "case_assignments", metadata,
    Column("intake_id", String(200), ForeignKey("intakes.id"), primary_key=True),
    Column("patient_id", String(100), ForeignKey("users.id"), nullable=False),
    Column("choice", String(10), nullable=False),  # any | doctor: what the patient picked
    Column("doctor_id", String(100), ForeignKey("users.id"), nullable=True),
    Column("chosen_at", DateTime(timezone=True), nullable=False),
    Column("assigned_at", DateTime(timezone=True), nullable=True),
    # The clocks of a case with a danger sign (visibility.py). Empty for a case that never had one while assigned.
    Column("clock_from", DateTime(timezone=True), nullable=True),  # the later of the danger sign and the assignment
    Column("acknowledged_at", DateTime(timezone=True), nullable=True),  # cleared by a new danger sign
    Column("first_acknowledged_at", DateTime(timezone=True), nullable=True),  # the reply clock; cleared only after a reply
    Column("opened_to_all_at", DateTime(timezone=True), nullable=True),  # once set, every doctor sees the case
    Column("opened_reason", String(30), nullable=True),
)

# Only an assessment the phone STARTED for early upload has a row (progress.py, SD-6). No row means "not recorded": neither
# unfinished nor finished. `completed_at` is empty until the phone finalizes.
intake_progress = Table(
    "intake_progress", metadata,
    Column("intake_id", String(200), ForeignKey("intakes.id"), primary_key=True),
    Column("started_at", DateTime(timezone=True), nullable=False),
    Column("completed_at", DateTime(timezone=True), nullable=True),
)

# Patient authored description, separately erasable by its owner. Never append-only and never included in event history.
typed_descriptions = Table(
    "typed_descriptions", metadata,
    Column("intake_id", String(200), ForeignKey("intakes.id"), primary_key=True),
    Column("raw_text", Text, nullable=False),
    Column("language", String(10), nullable=False),
    Column("consent_version", String(100), nullable=False),
    Column("agreed_at", DateTime(timezone=True), nullable=False),
    Column("updated_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
)

# Each time a case got a danger sign, with the rules that had fired: how a NEW one is told from a recheck of old data.
case_flags = Table(
    "case_flags", metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("intake_id", String(200), ForeignKey("intakes.id"), nullable=False, index=True),
    Column("flagged_at", DateTime(timezone=True), nullable=False),
    Column("rules_json", Text, nullable=False),
)

# Every chat message, kept for good (append-only), so escalation never loses history.
# Everything here is visible to the patient and the doctor; the doctor's working notes live in reply_drafts.
chat_messages = Table(
    "chat_messages", metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("intake_id", String(200), ForeignKey("intakes.id"), nullable=False, index=True),
    Column("role", String(20), nullable=False),  # patient | assistant | doctor
    Column("kind", String(20), nullable=False),  # message | escalation | notice | reply
    Column("text", Text, nullable=False),  # the patient's raw words: personal data, see docs/server-api.md
    Column("meta_json", Text, nullable=False, server_default="{}"),
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
)

# The doctor-thread draft. A new row per version (AI draft, each doctor edit, the approval); nothing is overwritten.
reply_drafts = Table(
    "reply_drafts", metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("intake_id", String(200), ForeignKey("intakes.id"), nullable=False, index=True),
    Column("version", Integer, nullable=False),
    Column("author", String(100), nullable=False),  # "ai" or the doctor's user id
    Column("status", String(20), nullable=False),  # draft | edited | approved
    Column("soap_json", Text, nullable=False),
    Column("reply_text", Text, nullable=False),
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
    UniqueConstraint("intake_id", "version", name="reply_drafts_version"),
)


# One row per follow-up check-in ("how are you now?"). Its answers go to answer_events like any other answer.
check_ins = Table(
    "check_ins", metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("intake_id", String(200), ForeignKey("intakes.id"), nullable=False, index=True),
    Column("client_id", String(100), nullable=False),  # chosen by the app; makes a retry idempotent
    Column("status", String(10), nullable=False),  # better | same | worse
    Column("note", Text, nullable=False, server_default=""),  # the patient's raw words: personal data
    Column("request_hash", String(64), nullable=False),
    Column("gate_verdict", String(20), nullable=False),
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
    UniqueConstraint("intake_id", "client_id", name="check_ins_client_id"),
)


# When a doctor wants the patient to check in again (24, 48 or 72 hours), or a reply makes one due at once (hours=0).
# One row per intake: scheduling again replaces the time, and a check-in marks it done. The check-in itself is check_ins.
follow_ups = Table(
    "follow_ups", metadata,
    Column("intake_id", String(200), ForeignKey("intakes.id"), primary_key=True),
    Column("due_at", DateTime(timezone=True), nullable=False),
    Column("hours", Integer, nullable=False, default=0),  # 0 means "now, after a doctor's reply"
    Column("set_by", String(100), ForeignKey("users.id"), nullable=False),
    Column("set_at", DateTime(timezone=True), nullable=False),
    Column("completed_at", DateTime(timezone=True), nullable=True),
    Column("completed_check_in", String(100), nullable=True),  # the client id of the check-in that completed it
)


# One row per write-in the matcher read. Append-only. The patient's raw words are NOT here (only a hash and the
# length) and the server keeps no copy of them anywhere.
answer_matches = Table(
    "answer_matches", metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("intake_id", String(200), ForeignKey("intakes.id"), nullable=False, index=True),
    Column("question_id", String(200), nullable=False),
    Column("text_sha256", String(64), nullable=False),
    Column("text_length", Integer, nullable=False),
    Column("lang", String(10), nullable=False),
    Column("option_id", String(100), nullable=True),  # the matched option, or null for "unknown"
    Column("confidence", Float, nullable=False),
    Column("needs_confirm", Boolean, nullable=False),
    Column("red_flag_hit", Boolean, nullable=False),
    Column("result", String(10), nullable=False),  # matched | unknown
    Column("reason", String(60), nullable=False),  # why: phrase_detector, model, instruction_like_text, llm_error, ...
    Column("model", String(100), nullable=False),  # which model read it, or "none"
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
)

# The patient's answer to "did we understand you?". Append-only; at most one per match.
answer_match_confirmations = Table(
    "answer_match_confirmations", metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("match_id", Integer, ForeignKey("answer_matches.id"), nullable=False, unique=True),
    Column("intake_id", String(200), nullable=False, index=True),
    Column("confirmed", Boolean, nullable=False),
    Column("final_option_id", String(100), nullable=True),
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
)

# Every time the red-flag phrase detector found a danger in typed text (chat, write-in, check-in note). Append-only. A hit is
# NOT an answer (shared/formats.md, version 3): it only means "ask this fixed question". Until the patient answers it after the
# hit (an answer event with a larger seq than answer_seq_at_hit), the gate sees the question as "not sure". The row holds no
# text: only which question, which phrase entry, where it came from and the answer counter at that moment.
detector_hits = Table(
    "detector_hits", metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("intake_id", String(200), ForeignKey("intakes.id"), nullable=False, index=True),
    Column("question_id", String(200), nullable=False),
    Column("source", String(20), nullable=False),  # chat | match | check_in
    Column("source_ref", String(100), nullable=False),  # the message id, match id or check-in id it came from
    Column("entry_id", String(100), nullable=False),  # the phrase-list entry that matched
    Column("lang", String(10), nullable=False),
    Column("answer_seq_at_hit", Integer, nullable=False),
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
)


def _append_only_sql(dialect: str) -> list[str]:
    statements = []
    if dialect == "sqlite":
        for table in APPEND_ONLY:
            for operation in ("UPDATE", "DELETE"):
                statements.append(
                    f"CREATE TRIGGER IF NOT EXISTS {table}_no_{operation.lower()} BEFORE {operation} ON {table} "
                    f"BEGIN SELECT RAISE(ABORT, '{table} is append-only'); END"
                )
        return statements
    statements.append(
        "CREATE OR REPLACE FUNCTION shifa_append_only() RETURNS trigger AS $$ "
        "BEGIN RAISE EXCEPTION '% is append-only', TG_TABLE_NAME; END; $$ LANGUAGE plpgsql"
    )
    for table in APPEND_ONLY:
        statements.append(f"DROP TRIGGER IF EXISTS {table}_append_only ON {table}")
        statements.append(
            f"CREATE TRIGGER {table}_append_only BEFORE UPDATE OR DELETE ON {table} "
            "FOR EACH ROW EXECUTE FUNCTION shifa_append_only()"
        )
        statements.append(f"DROP TRIGGER IF EXISTS {table}_no_truncate ON {table}")
        statements.append(
            f"CREATE TRIGGER {table}_no_truncate BEFORE TRUNCATE ON {table} "
            "FOR EACH STATEMENT EXECUTE FUNCTION shifa_append_only()"
        )
    return statements


def make_engine(url: str | None = None) -> Engine:
    """Create the engine, the tables and the append-only triggers."""
    url = url or os.environ.get("DATABASE_URL") or DEFAULT_URL
    options = {"connect_args": {"check_same_thread": False}} if url.startswith("sqlite") else {"pool_pre_ping": True}
    engine = create_engine(url, **options)
    metadata.create_all(engine)
    with engine.begin() as connection:
        # Historical receive order is unknown. Require an answer newer than
        # every pre-migration answer, rather than reviving an old negative.
        # A constant ALTER default preserves append-only rows without UPDATE.
        if "answer_seq_before" not in {c["name"] for c in inspect(connection).get_columns("context_events")}:
            watermark = int(connection.execute(select(func.coalesce(func.max(answer_events.c.seq), 0))).scalar_one())
            connection.execute(text(
                f"ALTER TABLE context_events ADD COLUMN answer_seq_before INTEGER NOT NULL DEFAULT {watermark}"
            ))
        # A database created before intakes had a region: every old intake is a shoulder intake.
        if "region" not in {c["name"] for c in inspect(connection).get_columns("intakes")}:
            connection.execute(text("ALTER TABLE intakes ADD COLUMN region VARCHAR(40) NOT NULL DEFAULT 'shoulder'"))
        # The server no longer keeps a copy of a patient's write-in words: a database that still has the old table loses it
        # (and the words in it) here, whether or not it was ever migrated.
        connection.execute(text("DROP TABLE IF EXISTS free_text_store"))
        for statement in _append_only_sql(engine.dialect.name):
            connection.execute(text(statement))
    return engine
