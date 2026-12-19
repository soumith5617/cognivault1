import pytest
from fastapi.testclient import TestClient
from app import access
from app.database import database
from app.main import app


@pytest.fixture
def browser(tmp_path, monkeypatch):
    monkeypatch.setattr(database, "DB_PATH", tmp_path / "decisions.db")
    with TestClient(app, follow_redirects=False) as c:
        yield c


@pytest.mark.parametrize(
    "path",
    [
        "/api/health",
        "/api/dashboard",
        "/docs",
        "/openapi.json",
        "/api/decisions",
        "/api/admin/audit",
        "/static/js/app.js",
    ],
)
def test_private(browser, path):
    assert browser.get(path).status_code == 401


def test_home(browser):
    assert browser.get("/").headers["location"] == "/login"
    assert browser.get("/login").status_code == 200


@pytest.mark.parametrize("role", ["analyst", "manager", "admin"])
def test_roles(browser, signed_in, role):
    signed_in(browser, role)
    assert browser.get("/auth/me").json()["role"] == role
    assert browser.get("/api/decisions").status_code == 200
    assert browser.get("/api/admin/audit").status_code == (
        200 if role == "admin" else 403
    )
    assert browser.post("/api/analyze", json={}).status_code == (
        403 if role == "analyst" else 422
    )
    assert browser.post("/api/decisions/x/outcome", json={}).status_code == (
        403 if role == "analyst" else 422
    )
    assert browser.post("/api/learning/sync/x").status_code == (
        400 if role == "admin" else 403
    )


def test_logout(browser, signed_in):
    signed_in(browser)
    cookie = browser.cookies.get(access.COOKIE)
    assert browser.post("/auth/logout").status_code == 200
    browser.cookies.set(access.COOKIE, cookie)
    assert browser.get("/auth/me").status_code == 401


def test_password_reset(browser, signed_in):
    signed_in(browser)
    access.put_user("admin", "admin", "changed-local-test")
    assert browser.get("/auth/me").status_code == 401


def test_expire(browser, signed_in):
    signed_in(browser)
    with access.store() as c:
        c.execute("UPDATE sessions SET expires=0")
    assert browser.get("/auth/me").status_code == 401


def test_limit(browser):
    browser.headers.update({"X-CV-Request": "1"})
    for i in range(6):
        r = browser.post("/auth/login", json={"name": "unknown", "password": "example"})
        assert r.status_code == (429 if i == 5 else 401)


def test_origin(browser, signed_in):
    assert browser.post("/auth/login", json={}).status_code == 403
    signed_in(browser)
    assert (
        browser.post(
            "/auth/logout", headers={"Origin": "https://example.org"}
        ).status_code
        == 403
    )
    assert browser.get("/auth/me").status_code == 200
