import re

from app.core import mail
from tests.conftest import PASSWORD


def token_from_mail(index: int = -1) -> str:
    return re.search(r"token=([\w.\-]+)", mail.outbox[index].body).group(1)


def test_register_login_me(client):
    r = client.post("/api/auth/register", json={"email": "  New@Example.com ", "password": PASSWORD})
    assert r.status_code == 201 and r.json()["email"] == "new@example.com"
    assert r.json()["user"]["email"] == "new@example.com"
    headers = {"Authorization": f"Bearer {r.json()['token']}"}
    assert client.get("/api/auth/me", headers=headers).json() == r.json()["user"]
    assert mail.outbox[0].to == "new@example.com" and "confirm-email?token=" in mail.outbox[0].body

    r = client.post("/api/auth/login", json={"email": "NEW@example.com", "password": PASSWORD, "remember": True})
    assert r.status_code == 200
    body = r.json()
    assert body["user"]["email"] == "new@example.com" and body["user"]["emailVerified"] is False

    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {body['token']}"})
    assert me.status_code == 200 and me.json()["initials"] == "NE"


def test_register_validation_and_duplicates(client):
    assert client.post("/api/auth/register", json={"email": "not-an-email", "password": PASSWORD}).status_code == 422
    weak = client.post("/api/auth/register", json={"email": "a@example.com", "password": "short1"})
    assert weak.status_code == 422 and "от 8 до 64" in weak.json()["detail"]
    assert client.post("/api/auth/register", json={"email": "a@example.com", "password": "onlyletters"}).status_code == 422
    assert client.post("/api/auth/register", json={"email": "a@example.com", "password": PASSWORD}).status_code == 201
    dup = client.post("/api/auth/register", json={"email": "A@example.com", "password": PASSWORD})
    assert dup.status_code == 409


def test_new_user_gets_default_categories(alice):
    assert [c["name"] for c in alice.get("/categories").json()] == ["Учёба", "Работа", "Личное"]


def test_protected_routes_require_valid_token(client):
    assert client.get("/api/notes").status_code == 401
    assert client.get("/api/notes", headers={"Authorization": "Bearer garbage"}).status_code == 401
    assert client.get("/api/auth/me").json() == {"detail": "Требуется вход в систему"}


def test_wrong_password_and_lockout(client, alice):
    for _ in range(5):
        r = client.post("/api/auth/login", json={"email": alice.email, "password": "wrong-pass1"})
        assert r.status_code == 401
    locked = client.post("/api/auth/login", json={"email": alice.email, "password": PASSWORD})
    assert locked.status_code == 423 and "заблокирован" in locked.json()["detail"]
    assert client.post("/api/auth/login", json={"email": "ghost@example.com", "password": PASSWORD}).status_code == 401


def test_confirm_email(client, alice):
    r = client.post("/api/auth/confirm-email", json={"token": token_from_mail(0)})
    assert r.status_code == 200 and r.json()["emailVerified"] is True
    assert client.post("/api/auth/confirm-email", json={"token": "bad"}).status_code == 422


def test_password_reset_flow(client, alice):
    assert client.post("/api/auth/password-reset", json={"email": "nobody@example.com"}).status_code == 204
    assert len(mail.outbox) == 1  # только письмо о регистрации: чужой адрес не раскрывается

    assert client.post("/api/auth/password-reset", json={"email": alice.email}).status_code == 204
    token = token_from_mail()
    assert client.post("/api/auth/password-reset/confirm", json={"token": token, "newPassword": "weak"}).status_code == 422
    assert client.post("/api/auth/password-reset/confirm", json={"token": token, "newPassword": "brandnew42"}).status_code == 204

    assert alice.get("/auth/me").status_code == 401  # старые токены отозваны
    assert client.post("/api/auth/password-reset/confirm", json={"token": token, "newPassword": "another42x"}).status_code == 422  # одноразовая
    assert client.post("/api/auth/login", json={"email": alice.email, "password": PASSWORD}).status_code == 401
    assert client.post("/api/auth/login", json={"email": alice.email, "password": "brandnew42"}).status_code == 200


def test_change_password_email_and_delete_account(client, alice):
    assert alice.post("/auth/change-password", {"currentPassword": "nope", "newPassword": "brandnew42"}).status_code == 403
    r = alice.post("/auth/change-password", {"currentPassword": PASSWORD, "newPassword": "brandnew42"})
    assert r.status_code == 200
    assert alice.get("/auth/me").status_code == 401
    alice.headers = {"Authorization": f"Bearer {r.json()['token']}"}

    r = alice.post("/auth/change-email", {"email": "alice2@example.com", "password": "brandnew42"})
    assert r.status_code == 200 and r.json()["email"] == "alice2@example.com"

    alice.create("notes", title="Останется ли?")
    assert alice.post("/auth/delete-account", {"password": "wrong"}).status_code == 403
    assert alice.post("/auth/delete-account", {"password": "brandnew42"}).status_code == 204
    assert alice.get("/auth/me").status_code == 401
    assert client.post("/api/auth/login", json={"email": "alice2@example.com", "password": "brandnew42"}).status_code == 401


def test_settings_and_export(alice):
    assert alice.get("/settings").json() == {"calendarView": "week"}
    assert alice.patch("/settings", {"calendarView": "month"}).json() == {"calendarView": "month"}
    assert alice.patch("/settings", {"calendarView": "year"}).status_code == 422

    alice.create("notes", title="Конспект", content="<p>Текст</p>")
    r = alice.get("/export")
    assert r.status_code == 200 and r.headers["content-type"] == "application/zip" and r.content[:2] == b"PK"
