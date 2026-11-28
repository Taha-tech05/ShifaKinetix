"""Email and password accounts. Draft, awaiting clinician review. Demo only, not for real patients.

  * passwords are stored only as a salted scrypt hash (Python standard library, no extra dependency);
  * a patient can sign up on their own; a doctor or a physiotherapist needs a SECRET invite code (DOCTOR_INVITE_CODE or
    PHYSIO_INVITE_CODE, two separate codes) or the command line (`python -m app.accounts create-doctor|create-physio <email>`).
    The code decides the role; the request never carries one;
  * the same error answers "no such email" and "wrong password", and a wrong guess for an unknown email costs the
    same time as a real one, so accounts cannot be probed;
  * five wrong passwords in a row lock the account for 15 minutes (a correct password does not unlock it early);
  * sign-in only issues a session token, exactly like /auth/dev-login: the rest of the API is unchanged.

Not done (demo scope): email verification and password reset.
"""

import hashlib
import hmac
import os
import re
import secrets
import sys
import threading
import time
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import Connection, delete, insert, select, update
from sqlalchemy.exc import IntegrityError

from app import db, store

SCRYPT_N, SCRYPT_R, SCRYPT_P, KEY_BYTES = 2**14, 8, 1, 32
MAX_MEMORY = 64 * 1024 * 1024
MIN_PASSWORD, MAX_PASSWORD = 8, 128
MAX_FAILS = 5
LOCK_MINUTES = 15
_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class AccountError(Exception):
    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status, self.code, self.message = status, code, message


# ---------------------------------------------------------------- passwords


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=SCRYPT_N, r=SCRYPT_R, p=SCRYPT_P, dklen=KEY_BYTES,
                            maxmem=MAX_MEMORY)
    return f"scrypt${SCRYPT_N}${SCRYPT_R}${SCRYPT_P}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    """Constant-time comparison. A malformed stored value is simply "no"."""
    try:
        scheme, n, r, p, salt, expected = stored.split("$")
        if scheme != "scrypt":
            return False
        digest = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=int(n), r=int(r), p=int(p),
                                dklen=len(bytes.fromhex(expected)), maxmem=MAX_MEMORY)
        return hmac.compare_digest(digest, bytes.fromhex(expected))
    except (ValueError, TypeError, AttributeError):
        return False


_DUMMY_HASH = hash_password("not-a-real-password")  # spent on unknown emails so they cost the same time


def normalise_email(raw: Any) -> str:
    email = raw.strip().lower() if isinstance(raw, str) else ""
    if not email or len(email) > 254 or not _EMAIL.match(email):
        raise AccountError(422, "EMAIL_INVALID", "Enter a valid email address.")
    return email


def check_password_rules(password: Any, email: str) -> str:
    if not isinstance(password, str) or not MIN_PASSWORD <= len(password) <= MAX_PASSWORD:
        raise AccountError(422, "PASSWORD_INVALID", f"The password must be {MIN_PASSWORD} to {MAX_PASSWORD} characters.")
    if password.strip().lower() == email:
        raise AccountError(422, "PASSWORD_INVALID", "The password must not be your email address.")
    return password


# ---------------------------------------------------------------- accounts


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=UTC)


def create_account(c: Connection, email: Any, password: Any, display_name: Any, role: str) -> dict[str, Any]:
    email = normalise_email(email)
    password = check_password_rules(password, email)
    user_id = f"u_{secrets.token_hex(8)}"
    try:
        user = store.upsert_user(c, user_id, role, str(display_name or "")[:200])
        c.execute(insert(db.credentials).values(user_id=user_id, email=email, password_hash=hash_password(password)))
    except IntegrityError:
        raise AccountError(409, "EMAIL_TAKEN", "An account with this email already exists.") from None
    return user


def sign_in(c: Connection, email: Any, password: Any) -> tuple[dict[str, Any] | None, AccountError | None]:
    """(user, None) for a correct email and password, else (None, the error).

    The error is RETURNED, not raised, so the caller can commit the failed-attempt counter before answering.
    Every failure is the same 401, except a locked account (429).
    """
    generic = AccountError(401, "BAD_CREDENTIALS", "Email or password is wrong.")
    try:
        email = normalise_email(email)
    except AccountError:
        return None, generic
    row = c.execute(select(db.credentials).where(db.credentials.c.email == email)).mappings().first()
    candidate = password if isinstance(password, str) and len(password) <= MAX_PASSWORD else ""
    if row is None:
        verify_password(candidate, _DUMMY_HASH)
        return None, generic
    now = datetime.now(UTC)
    if row["locked_until"] is not None and _aware(row["locked_until"]) > now:
        return None, AccountError(429, "ACCOUNT_LOCKED", f"Too many wrong passwords. Try again in {LOCK_MINUTES} minutes.")
    mine = db.credentials.c.user_id == row["user_id"]
    if not verify_password(candidate, row["password_hash"]):
        fails = row["failed_attempts"] + 1
        locked = fails >= MAX_FAILS
        c.execute(update(db.credentials).where(mine).values(
            failed_attempts=0 if locked else fails,
            locked_until=now + timedelta(minutes=LOCK_MINUTES) if locked else None))
        return None, generic
    c.execute(update(db.credentials).where(mine).values(failed_attempts=0, locked_until=None))
    user = c.execute(select(db.users).where(db.users.c.id == row["user_id"])).mappings().one()
    return {"id": user["id"], "role": user["role"], "displayName": user["display_name"]}, None


def sign_out(c: Connection, token: str) -> None:
    c.execute(delete(db.sessions).where(db.sessions.c.token_hash == hashlib.sha256(token.encode()).hexdigest()))


# ---------------------------------------------------------------- invite codes: a secret decides the role, the request never does

DOCTOR_CODE_ENV = "DOCTOR_INVITE_CODE"
PHYSIO_CODE_ENV = "PHYSIO_INVITE_CODE"
#: Software policy, not a medical number: a configured code shorter than this counts as NOT configured, so a weak code cannot be set by accident.
MIN_INVITE_CODE = 12


def _configured(name: str) -> str | None:
    value = os.environ.get(name, "")
    return value if len(value) >= MIN_INVITE_CODE else None


def _digest(value: str | bytes) -> bytes:
    """Both sides are hashed first, so the comparison always runs on two values of the same length."""
    return hashlib.sha256(value.encode() if isinstance(value, str) else value).digest()


def role_for_invite_code(raw: Any) -> str | None:
    """The role a code unlocks ("doctor" or "physiotherapist"), or None if it unlocks nothing.

    Both codes are always compared (no early exit), in constant time, so the time taken does not say which role was close. An unset
    or too short code never matches anything; if both are set to the SAME value the setting is ambiguous, so neither works (a leaked
    physiotherapist code must never be able to make a doctor). A value that is not a non-empty string never matches.
    """
    doctor, physio = _configured(DOCTOR_CODE_ENV), _configured(PHYSIO_CODE_ENV)
    if doctor is not None and doctor == physio:
        doctor = physio = None  # ambiguous setting: fail closed
    given = _digest(raw) if isinstance(raw, str) and raw else None
    # a code that is not set is compared against fresh random bytes, so it can never be matched and still costs the same time
    is_doctor = hmac.compare_digest(given or b"", _digest(doctor if doctor is not None else secrets.token_bytes(32)))
    is_physio = hmac.compare_digest(given or b"", _digest(physio if physio is not None else secrets.token_bytes(32)))
    if given is None:
        return None
    return "doctor" if (is_doctor and doctor is not None) else "physiotherapist" if (is_physio and physio is not None) else None


class InviteGuard:
    """Locks code sign-ups after too many wrong codes, like the password lockout: 5 wrong in a row lock them for 15 minutes.

    One lock for all callers (a code is a rare, deliberate step; patients who send no code are never affected). A correct code
    does not unlock early. It lives in this process: with several server processes each keeps its own count.
    """

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._fails = 0
        self._locked_until = 0.0

    @staticmethod
    def _now() -> float:
        return time.monotonic()

    def check(self) -> None:
        with self._lock:
            if self._locked_until > self._now():
                raise AccountError(429, "INVITE_LOCKED", f"Too many wrong codes. Try again in {LOCK_MINUTES} minutes.")

    def wrong(self) -> None:
        with self._lock:
            self._fails += 1
            if self._fails >= MAX_FAILS:
                self._fails = 0
                self._locked_until = self._now() + LOCK_MINUTES * 60

    def right(self) -> None:
        with self._lock:
            self._fails = 0


# ---------------------------------------------------------------- command line: the safest way to make a doctor or a physiotherapist

_ROLE_COMMANDS = {"create-doctor": "doctor", "create-physio": "physiotherapist"}


def main(argv: list[str] | None = None) -> int:
    """python -m app.accounts create-doctor <email> [display name]
    python -m app.accounts create-physio <email> [display name]   (each asks for the password; it is never echoed)"""
    import getpass

    args = list(sys.argv[1:] if argv is None else argv)
    if len(args) < 2 or args[0] not in _ROLE_COMMANDS:
        print(main.__doc__)
        return 2
    role = _ROLE_COMMANDS[args[0]]
    password = getpass.getpass("Password: ")
    if password != getpass.getpass("Repeat: "):
        print("The two passwords differ.")
        return 1
    engine = db.make_engine()
    try:
        with engine.begin() as c:
            user = create_account(c, args[1], password, " ".join(args[2:]), role)
    except AccountError as problem:
        print(f"{problem.code}: {problem.message}")
        return 1
    finally:
        engine.dispose()
    print(f"{role.capitalize()} account created: {user['id']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
