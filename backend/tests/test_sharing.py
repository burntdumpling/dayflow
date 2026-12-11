import pytest
from app.core import mail
from app.core.config import settings


@pytest.fixture(autouse=True)
def enable_sharing(monkeypatch):
    monkeypatch.setattr(settings, "sharing_enabled", True)


def test_share_requires_registered_user(alice, bob):
    note = alice.create("notes", title="Общий конспект")
    path = f"/entries/{note['id']}/shares"
    assert alice.post(path, {"email": "ghost@example.com", "permission": "view"}).status_code == 404
    assert alice.post(path, {"email": alice.email, "permission": "view"}).status_code == 409
    assert alice.post(path, {"email": "not-email", "permission": "view"}).status_code == 422

    r = alice.post(path, {"email": "BOB@example.com", "permission": "view"})
    assert r.status_code == 201
    assert [(s["email"], s["permission"]) for s in r.json()] == [(bob.email, "view")]
    assert alice.post(path, {"email": bob.email, "permission": "edit"}).status_code == 409
    assert mail.outbox[-1].to == bob.email and "Общий конспект" in mail.outbox[-1].body


def test_view_permission(alice, bob):
    study = alice.get("/categories").json()[0]["id"]
    note = alice.create("notes", title="Только чтение", content="<p>Текст</p>", categoryId=study, pinned=True)
    alice.post(f"/entries/{note['id']}/shares", {"email": bob.email, "permission": "view"})

    seen = bob.get(f"/notes/{note['id']}")
    assert seen.status_code == 200
    body = seen.json()
    assert body["access"] == "view" and body["content"] == "<p>Текст</p>"
    # Личные данные владельца гостю не отдаются.
    assert body["categoryId"] is None and body["shares"] == [] and body["pinned"] is False

    assert bob.patch(f"/notes/{note['id']}", {"title": "Правка"}).status_code == 403
    assert bob.delete(f"/notes/{note['id']}").status_code == 403
    assert bob.post(f"/entries/{note['id']}/shares", {"email": "x@example.com", "permission": "view"}).status_code == 403
    assert bob.get("/notes").json() == []  # в собственные списки чужая запись не попадает

    shared = bob.get("/shared").json()
    assert len(shared) == 1
    assert shared[0]["id"] == note["id"] and shared[0]["permission"] == "view"
    assert shared[0]["ownerEmail"] == alice.email and shared[0]["categoryName"] == "Учёба"


def test_edit_permission(alice, bob):
    task = alice.create("tasks", title="Собрать материалы")
    path = f"/entries/{task['id']}/shares"
    alice.post(path, {"email": bob.email, "permission": "view"})
    assert alice.patch(f"{path}/{bob.email}", {"permission": "edit"}).json()[0]["permission"] == "edit"

    r = bob.patch(f"/tasks/{task['id']}", {"title": "Собрать всё", "done": True})
    assert r.status_code == 200 and r.json()["access"] == "edit" and r.json()["done"] is True
    assert alice.get(f"/tasks/{task['id']}").json()["title"] == "Собрать всё"

    # Статус, категория, теги и доступ остаются за владельцем.
    for patch in ({"status": "trashed"}, {"categoryId": None}, {"tagIds": []}, {"publicLink": True}):
        assert bob.patch(f"/tasks/{task['id']}", patch).status_code == 403
    assert bob.delete(f"/tasks/{task['id']}").status_code == 403

    assert alice.delete(f"{path}/{bob.email}").json() == []
    assert bob.get(f"/tasks/{task['id']}").status_code == 404
    assert bob.get("/shared").json() == []
    assert alice.delete(f"{path}/{bob.email}").status_code == 404


def test_shared_entry_hidden_when_not_active(alice, bob):
    event = alice.create("events", title="Демо")
    alice.post(f"/entries/{event['id']}/shares", {"email": bob.email, "permission": "edit"})
    assert bob.get(f"/events/{event['id']}").json()["participants"][0]["name"] != "Вы"

    alice.patch(f"/events/{event['id']}", {"status": "archived"})
    assert bob.get(f"/events/{event['id']}").status_code == 404
    assert bob.get("/shared").json() == []


def test_public_link(client, alice):
    note = alice.create("notes", title="Публичная", content="<p>Видно всем</p>")
    assert client.get(f"/api/public/{note['id']}").status_code == 404

    assert alice.patch(f"/notes/{note['id']}", {"publicLink": True}).json()["publicLink"] is True
    r = client.get(f"/api/public/{note['id']}")  # без токена
    assert r.status_code == 200 and r.json()["content"] == "<p>Видно всем</p>" and r.json()["access"] == "view"
    assert client.patch(f"/api/notes/{note['id']}", json={"title": "x"}).status_code == 401

    alice.patch(f"/notes/{note['id']}", {"status": "trashed"})
    assert client.get(f"/api/public/{note['id']}").status_code == 404
