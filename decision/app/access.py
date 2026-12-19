"""Local workspace authentication and role enforcement."""

import argparse
import getpass
import hashlib
import re
import secrets
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path

from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import Request
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app.database import database

HASH = PasswordHasher(memory_cost=32768, time_cost=3, parallelism=1)
DUMMY = HASH.hash(secrets.token_urlsafe())
COOKIE = "cv_session"
TTL = 8 * 3600
ROLES = ("admin", "manager", "analyst")
NAME = r"[a-z0-9_.-]{2,48}"


@contextmanager
def store():
    c = sqlite3.connect(database.DB_PATH.with_name("access.sqlite3"), timeout=5)
    c.row_factory = sqlite3.Row
    try:
        with c:
            yield c
    finally:
        c.close()


def initialize():
    with store() as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS users(name TEXT PRIMARY KEY, role TEXT, password TEXT);
        CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,name TEXT,expires INTEGER);
        CREATE TABLE IF NOT EXISTS audit(at INTEGER,actor TEXT,event TEXT,status INTEGER);
        CREATE INDEX IF NOT EXISTS audit_time ON audit(at);
        CREATE TABLE IF NOT EXISTS attempts(at INTEGER,ip TEXT,name TEXT);
        CREATE INDEX IF NOT EXISTS cv_session_expiry ON sessions(expires);
        CREATE INDEX IF NOT EXISTS cv_session_name ON sessions(name);
        CREATE INDEX IF NOT EXISTS cv_attempt_time ON attempts(at);
        """)


def record(c, name, event, status):
    c.execute(
        "INSERT INTO audit VALUES(?,?,?,?)", (int(time.time()), name, event, status)
    )


def put_user(name, role, password):
    if (
        not re.fullmatch(NAME, name)
        or role not in ROLES
        or not 12 <= len(password) <= 256
    ):
        raise ValueError("Check username, role and password length")
    encoded = HASH.hash(password)
    with store() as c:
        c.execute("INSERT OR REPLACE INTO users VALUES(?,?,?)", (name, role, encoded))
        c.execute("DELETE FROM sessions WHERE name=?", (name,))
        record(c, name, "local_account_update", 200)


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def identify(token):
    with store() as c:
        return c.execute(
            "SELECT users.name,role,expires FROM sessions JOIN users USING(name) WHERE id=? AND expires>?",
            (digest(token), int(time.time())),
        ).fetchone()


class Credentials(BaseModel):
    name: str = Field(pattern="^" + NAME + "$")
    password: str = Field(max_length=256)


def authenticate(data, ip):
    now = int(time.time())
    with store() as c:
        c.execute("DELETE FROM attempts WHERE at<=?", (now - 300,))
        c.execute("DELETE FROM sessions WHERE expires<=?", (now,))
        if (
            c.execute(
                "SELECT count(*) FROM attempts WHERE name=? OR ip=?", (data.name, ip)
            ).fetchone()[0]
            >= 5
        ):
            record(c, data.name, "login", 429)
            return JSONResponse(
                {"detail": "Too many attempts. Try again in five minutes."}, 429
            )
        attempt = c.execute(
            "INSERT INTO attempts VALUES(?,?,?)", (now, ip, data.name)
        ).lastrowid
        row = c.execute(
            "SELECT password FROM users WHERE name=?", (data.name,)
        ).fetchone()
    try:
        valid = HASH.verify(row[0] if row else DUMMY, data.password)
    except VerificationError:
        valid = False
    with store() as c:
        c.execute("BEGIN IMMEDIATE")
        if (
            not valid
            or not row
            or not c.execute(
                "SELECT 1 FROM users WHERE name=? AND password=?", (data.name, row[0])
            ).fetchone()
        ):
            record(c, data.name, "login", 401)
            return JSONResponse({"detail": "Username or password incorrect."}, 401)
        c.execute("DELETE FROM attempts WHERE rowid=?", (attempt,))
        token = secrets.token_urlsafe(32)
        c.execute(
            "INSERT INTO sessions VALUES(?,?,?)", (digest(token), data.name, now + TTL)
        )
        record(c, data.name, "login", 200)
    res = JSONResponse({"ok": True})
    res.set_cookie(COOKIE, token, max_age=TTL, httponly=True, samesite="strict")
    return res


def allowed(role, path, method):
    if role == "admin":
        return True
    if method == "GET":
        return path in (
            "/",
            "/auth/me",
            "/api/health",
            "/api/dashboard",
            "/api/learning/stats",
            "/api/learning-lab/overview",
            "/api/risks",
            "/api/decisions",
        ) or path.startswith(("/static/", "/api/decisions/"))
    return method == "POST" and (
        path in ("/auth/logout", "/api/financial-analysis", "/api/memory/search")
        or role == "manager"
        and (
            path == "/api/analyze"
            or re.fullmatch(r"/api/learning-lab/(review|compare)/[^/]+", path)
            or re.fullmatch(r"/api/decisions/[^/]+/outcome", path)
        )
    )


def install(app):
    @app.middleware("http")
    async def guard(req, call_next):
        path = req.scope["path"]
        method = req.method
        write = method not in ("GET", "HEAD")
        if write and (
            req.headers.get("x-cv-request") != "1"
            or req.headers.get("origin", str(req.base_url).rstrip("/"))
            != str(req.base_url).rstrip("/")
        ):
            return JSONResponse(
                {"detail": "Invalid request origin or missing request header"}, 403
            )
        if path not in ("/login", "/auth/login"):
            user = identify(req.cookies.get(COOKIE, ""))
            if not user:
                return (
                    RedirectResponse("/login", 303)
                    if path == "/"
                    else JSONResponse({"detail": "Please sign in"}, 401)
                )
            req.state.user = dict(user)
            if not allowed(user["role"], path, method):
                with store() as c:
                    record(c, user["name"], "permission_denied", 403)
                return JSONResponse(
                    {"detail": "Your role cannot perform this action."}, 403
                )
        res = await call_next(req)
        if write and path != "/auth/login":
            with store() as c:
                record(
                    c,
                    req.state.user["name"],
                    getattr(req.scope.get("route"), "path", "unknown"),
                    res.status_code,
                )
        res.headers.update(
            {
                "Cache-Control": "no-store",
                "X-Frame-Options": "DENY",
                "X-Content-Type-Options": "nosniff",
            }
        )
        return res

    app.add_middleware(
        TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"]
    )

    @app.get("/login", include_in_schema=False)
    def page():
        return FileResponse(
            Path(__file__).resolve().parents[1] / "templates/login.html"
        )

    @app.post("/auth/login")
    async def login(data: Credentials, request: Request):
        return await run_in_threadpool(authenticate, data, request.client.host)

    @app.get("/auth/me")
    def me(request: Request):
        return request.state.user

    @app.post("/auth/logout")
    def logout(request: Request):
        with store() as c:
            c.execute(
                "DELETE FROM sessions WHERE id=?", (digest(request.cookies[COOKIE]),)
            )
        response = JSONResponse({"ok": True})
        response.delete_cookie(COOKIE)
        return response

    @app.get("/api/admin/audit")
    def audit():
        with store() as c:
            return [
                dict(row)
                for row in c.execute(
                    "SELECT * FROM audit ORDER BY rowid DESC LIMIT 100"
                )
            ]


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    parser.add_argument("role", choices=ROLES)
    args = parser.parse_args()
    initialize()
    password = getpass.getpass("New password (12-256 characters): ")
    if password != getpass.getpass("Repeat password: "):
        raise SystemExit("Passwords do not match")
    put_user(args.name, args.role, password)
    print("Account saved. Previous sessions revoked.")
