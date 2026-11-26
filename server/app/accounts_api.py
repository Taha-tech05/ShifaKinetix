# ruff: noqa: B008 - Depends() and Body() in argument defaults are how FastAPI declares inputs
"""HTTP routes for email and password sign-in. Draft, awaiting clinician review. Contract: docs/server-api.md.

POST /auth/register   sign-up (email, password, optional displayName, optional inviteCode) -> a session token.
                      No code: a patient. A valid secret code: a doctor or a physiotherapist (the code decides, never the request).
POST /auth/login      email and password (any role) -> a session token
POST /auth/logout     ends the session of the bearer token

A doctor or physiotherapist is made here only with a secret invite code, or with `python -m app.accounts create-doctor|create-physio`.
"""

from collections.abc import Callable
from typing import Any

from fastapi import Body, FastAPI, Header
from sqlalchemy import Engine

from app import accounts, store


def add_routes(app: FastAPI, engine: Engine, *, error: Callable) -> None:
    def issued(c, user: dict[str, Any]) -> dict[str, Any]:
        token, expires = store.create_session(c, user["id"])
        return {"token": token, "tokenType": "Bearer", "expiresAt": expires.isoformat(), "user": user}

    invites = accounts.InviteGuard()  # wrong codes are counted and locked for this server process

    @app.post("/auth/register")
    def register(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
        """No `inviteCode` (or null): a patient. A code that matches DOCTOR_INVITE_CODE or PHYSIO_INVITE_CODE: that role. Any other
        code: 403 INVITE_CODE_INVALID, the same answer whatever the role, and nothing is created. The request never names a role.
        The code is never logged, echoed or stored."""
        role = "patient"
        try:
            if body.get("inviteCode") is not None:
                invites.check()  # locked after too many wrong codes (a correct code does not unlock it early)
                role = accounts.role_for_invite_code(body.get("inviteCode"))
                if role is None:
                    invites.wrong()
                    raise accounts.AccountError(403, "INVITE_CODE_INVALID", "This invite code is not valid.")
                invites.right()
            with engine.begin() as c:
                user = accounts.create_account(c, body.get("email"), body.get("password"), body.get("displayName", ""), role)
                return issued(c, user)
        except accounts.AccountError as problem:
            raise error(problem.status, problem.code, problem.message) from None

    @app.post("/auth/login")
    def login(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
        with engine.begin() as c:
            user, problem = accounts.sign_in(c, body.get("email"), body.get("password"))
            reply = issued(c, user) if user is not None else None
        # raised only AFTER the transaction committed, so a wrong password is counted towards the lockout
        if problem is not None or reply is None:
            problem = problem or accounts.AccountError(401, "BAD_CREDENTIALS", "Email or password is wrong.")
            raise error(problem.status, problem.code, problem.message)
        return reply

    @app.post("/auth/logout")
    def logout(authorization: str | None = Header(default=None)) -> dict[str, str]:
        scheme, _, token = (authorization or "").partition(" ")
        if scheme.lower() != "bearer" or not token.strip():
            raise error(401, "NOT_AUTHENTICATED", "Send 'Authorization: Bearer <token>'.")
        with engine.begin() as c:
            accounts.sign_out(c, token.strip())
        return {"status": "signed_out"}
