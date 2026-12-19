import pytest
from app import access


@pytest.fixture
def signed_in(monkeypatch):
    monkeypatch.setattr(
        access,
        "HASH",
        access.PasswordHasher(memory_cost=8192, time_cost=1, parallelism=1),
    )

    def login(client, role="admin"):
        client.headers.update({"X-CV-Request": "1"})
        access.put_user(role, role, "local-demo-test")
        assert (
            client.post(
                "/auth/login", json={"name": role, "password": "local-demo-test"}
            ).status_code
            == 200
        )

    return login
