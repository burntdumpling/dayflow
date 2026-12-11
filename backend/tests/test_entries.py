import datetime as dt

from sqlalchemy import text

from app.db.session import engine

TODAY = dt.date.today()


def day(offset: int) -> str:
    return (TODAY + dt.timedelta(days=offset)).isoformat()


def test_note_crud(alice):
    note = alice.create("notes", title="Конспект", content="<h2>Тема</h2><p>Первый &amp; второй</p>")
    assert note["type"] == "note" and note["access"] == "owner" and note["status"] == "active"
    assert note["excerpt"] == "Тема Первый & второй" and note["pinned"] is False and note["links"] == []

    r = alice.patch(f"/notes/{note['id']}", {"title": "Новое имя", "pinned": True})
    assert r.status_code == 200 and r.json()["title"] == "Новое имя" and r.json()["pinned"] is True
    assert r.json()["content"] == note["content"]  # непереданные поля не трогаются

    assert [n["id"] for n in alice.get("/notes").json()] == [note["id"]]
    assert alice.get(f"/notes/{note['id']}").json()["title"] == "Новое имя"
    assert alice.get(f"/tasks/{note['id']}").status_code == 404  # не тот тип
    assert alice.delete(f"/notes/{note['id']}").status_code == 204
    assert alice.get(f"/notes/{note['id']}").status_code == 404


def test_task_fields_and_validation(alice):
    task = alice.create("tasks", title="Сдать отчёт", dueDate=day(1), priority="high")
    assert task["done"] is False and task["dueDate"] == day(1) and task["priority"] == "high"
    r = alice.patch(f"/tasks/{task['id']}", {"done": True, "dueDate": None})
    assert r.json()["done"] is True and r.json()["dueDate"] is None
    assert alice.patch(f"/tasks/{task['id']}", {"priority": "urgent"}).status_code == 422
    assert alice.post("/tasks", {"title": "x" * 201}).status_code == 422
    assert alice.patch(f"/tasks/{task['id']}", {"noteId": "missing"}).status_code == 422


def test_event_validation_and_participants(alice):
    bad = alice.post("/events", {"title": "Встреча", "date": day(0), "start": "12:00", "end": "11:00"})
    assert bad.status_code == 422 and "позже" in bad.json()["detail"]
    assert alice.post("/events", {"title": "Встреча", "start": "25:00"}).status_code == 422

    event = alice.create("events", title="Семинар", date=day(2), start="10:00", end="11:30", place="Ауд. 1",
                         participants=[{"email": "Guest@Example.com"}])
    people = event["participants"]
    assert [p["status"] for p in people] == ["organizer", "pending"]
    assert people[0]["email"] == alice.email and people[1]["email"] == "guest@example.com"

    # Клиент присылает список целиком, включая организатора, — он не дублируется.
    r = alice.patch(f"/events/{event['id']}", {"participants": people + [{"email": "second@example.com", "status": "pending"}]})
    assert [p["email"] for p in r.json()["participants"]] == [alice.email, "guest@example.com", "second@example.com"]
    r = alice.patch(f"/events/{event['id']}", {"participants": []})
    assert len(r.json()["participants"]) == 1
    assert alice.patch(f"/events/{event['id']}", {"end": "09:00"}).status_code == 422


def test_users_are_isolated(alice, bob):
    note = alice.create("notes", title="Личное")
    assert bob.get("/notes").json() == []
    assert bob.get(f"/notes/{note['id']}").status_code == 404
    assert bob.patch(f"/notes/{note['id']}", {"title": "взлом"}).status_code == 404
    assert bob.delete(f"/notes/{note['id']}").status_code == 404
    assert bob.get("/entries", params={"q": "Личное"}).json() == []


def test_categories_tags_and_filters(alice, bob):
    study = alice.get("/categories").json()[0]["id"]
    lecture = alice.post("/tags", {"name": "Лекция"}).json()
    exam = alice.post("/tags", {"name": "экзамен", "color": "red"}).json()
    assert lecture["name"] == "лекция" and exam["color"] == "red"
    assert alice.post("/tags", {"name": "лекция"}).status_code == 409
    assert alice.post("/tags", {"name": "два слова"}).status_code == 422

    a = alice.create("notes", title="A", categoryId=study, tagIds=[lecture["id"], exam["id"]])
    alice.create("notes", title="B", tagIds=[lecture["id"]])
    alice.create("tasks", title="C", categoryId=study)

    assert {n["title"] for n in alice.get("/notes", params={"tagIds": lecture["id"]}).json()} == {"A", "B"}
    assert [n["title"] for n in alice.get("/notes", params={"tagIds": f"{lecture['id']},{exam['id']}"}).json()] == ["A"]
    assert {e["title"] for e in alice.get("/entries", params={"categoryId": study}).json()} == {"A", "C"}
    assert [e["title"] for e in alice.get("/entries", params={"categoryId": study, "type": "task"}).json()] == ["C"]

    # Чужие категории и теги назначить нельзя.
    assert bob.post("/notes", {"title": "x", "categoryId": study}).status_code == 422
    assert bob.post("/notes", {"title": "x", "tagIds": [lecture["id"]]}).status_code == 422

    # Удаление категории и тега снимает метки, записи остаются.
    assert alice.delete(f"/categories/{study}").status_code == 204
    assert alice.delete(f"/tags/{exam['id']}").status_code == 204
    fresh = alice.get(f"/notes/{a['id']}").json()
    assert fresh["categoryId"] is None and fresh["tagIds"] == [lecture["id"]]


def test_category_rename_and_duplicates(alice):
    cats = alice.get("/categories").json()
    assert alice.post("/categories", {"name": "учёба"}).status_code == 409  # без учёта регистра
    assert alice.post("/categories", {"name": "   "}).status_code == 422
    created = alice.post("/categories", {"name": "Спорт"})
    assert created.status_code == 201 and created.json()["color"]
    r = alice.patch(f"/categories/{cats[0]['id']}", {"name": "Университет"})
    assert r.status_code == 200 and r.json()["name"] == "Университет"
    assert alice.patch(f"/categories/{cats[0]['id']}", {"name": "Спорт"}).status_code == 409
    assert alice.patch("/categories/unknown", {"name": "x"}).status_code == 404


def test_search(alice):
    tag = alice.post("/tags", {"name": "сети"}).json()
    alice.create("notes", title="Конспект", content="<p>Модель OSI и <strong>маршрутизация</strong></p>")
    alice.create("tasks", title="Купить продукты", description="Молоко и хлеб")
    alice.create("events", title="Встреча", place="Кафе «Маршрут»", date=day(0))
    alice.create("notes", title="Помеченная", tagIds=[tag["id"]])

    titles = lambda **p: {e["title"] for e in alice.get("/entries", params=p).json()}  # noqa: E731
    assert titles(q="маршрут") == {"Конспект", "Встреча"}
    assert titles(q="МОЛОКО") == {"Купить продукты"}
    assert titles(q="сети") == {"Помеченная"}
    assert titles(q="маршрут", type="note") == {"Конспект"}
    assert titles(q="100%") == set()  # спецсимволы LIKE экранируются


def test_calendar_date_range(alice):
    alice.create("events", title="Вчера", date=day(-1))
    alice.create("events", title="Сегодня", date=day(0))
    alice.create("events", title="Через неделю", date=day(7))
    alice.create("tasks", title="Срок завтра", dueDate=day(1))
    alice.create("tasks", title="Без срока")

    r = alice.get("/events", params={"dateFrom": day(0), "dateTo": day(6)})
    assert [e["title"] for e in r.json()] == ["Сегодня"]
    r = alice.get("/tasks", params={"dateFrom": day(0), "dateTo": day(6)})
    assert [t["title"] for t in r.json()] == ["Срок завтра"]

    cal = alice.get("/calendar", params={"dateFrom": day(-1), "dateTo": day(1)}).json()
    assert {e["title"] for e in cal["events"]} == {"Вчера", "Сегодня"} and [t["title"] for t in cal["tasks"]] == ["Срок завтра"]
    assert alice.get("/calendar").status_code == 422


def test_archive_trash_restore(alice):
    note = alice.create("notes", title="В архив")
    task = alice.create("tasks", title="В корзину")

    archived = alice.patch(f"/notes/{note['id']}", {"status": "archived"}).json()
    assert archived["status"] == "archived" and archived["archivedAt"] and archived["trashedAt"] is None
    trashed = alice.patch(f"/tasks/{task['id']}", {"status": "trashed"}).json()
    assert trashed["trashedAt"] and trashed["archivedAt"] is None

    assert alice.get("/entries").json() == []
    assert [e["id"] for e in alice.get("/entries", params={"status": "archived"}).json()] == [note["id"]]
    assert [e["id"] for e in alice.get("/entries", params={"status": "trashed"}).json()] == [task["id"]]

    restored = alice.patch(f"/tasks/{task['id']}", {"status": "active"}).json()
    assert restored["status"] == "active" and restored["trashedAt"] is None
    assert [e["id"] for e in alice.get("/tasks").json()] == [task["id"]]

    alice.patch(f"/notes/{note['id']}", {"status": "trashed"})
    assert alice.delete("/entries/trash").status_code == 204
    assert alice.get("/entries", params={"status": "trashed"}).json() == []
    assert alice.get(f"/notes/{note['id']}").status_code == 404
    assert alice.get(f"/tasks/{task['id']}").status_code == 200


def test_trash_is_purged_after_retention(alice):
    old = alice.create("notes", title="Старая")
    new = alice.create("notes", title="Свежая")
    for n in (old, new):
        alice.patch(f"/notes/{n['id']}", {"status": "trashed"})
    with engine.begin() as conn:
        conn.execute(text("UPDATE entries SET trashed_at = now() - interval '31 days' WHERE id = :id"), {"id": old["id"]})
    assert [e["id"] for e in alice.get("/entries", params={"status": "trashed"}).json()] == [new["id"]]


def test_links_between_entries(alice, bob):
    note = alice.create("notes", title="Конспект")
    event = alice.create("events", title="Семинар", date=day(1))
    task = alice.create("tasks", title="Вопросы", noteId=note["id"])  # связь через поле задачи

    r = alice.post(f"/entries/{note['id']}/links", {"targetId": event["id"]})
    assert r.status_code == 201 and {l["id"] for l in r.json()} == {event["id"], task["id"]}
    assert alice.post(f"/entries/{event['id']}/links", {"targetId": note["id"]}).status_code == 409
    assert alice.post(f"/entries/{note['id']}/links", {"targetId": note["id"]}).status_code == 422

    # Связь видна с обеих сторон.
    assert [l["id"] for l in alice.get(f"/events/{event['id']}").json()["links"]] == [note["id"]]
    assert [l["id"] for l in alice.get(f"/tasks/{task['id']}").json()["links"]] == [note["id"]]

    # Чужую запись привязать нельзя.
    foreign = bob.create("notes", title="Чужая")
    assert alice.post(f"/entries/{note['id']}/links", {"targetId": foreign["id"]}).status_code == 404

    assert [l["id"] for l in alice.delete(f"/entries/{event['id']}/links/{note['id']}").json()] == []
    assert alice.delete(f"/entries/{note['id']}/links/{task['id']}").json() == []
    assert alice.get(f"/tasks/{task['id']}").json()["noteId"] is None

    # Удалённые в корзину записи не показываются в связях.
    alice.post(f"/entries/{note['id']}/links", {"targetId": event["id"]})
    alice.patch(f"/events/{event['id']}", {"status": "trashed"})
    assert alice.get(f"/notes/{note['id']}").json()["links"] == []


def test_quick_notes_and_convert(alice):
    study = alice.get("/categories").json()[0]["id"]
    tag = alice.get("/tags").json()[0]["id"]
    assert alice.post("/quick-notes", {"text": "   "}).status_code == 422
    first = alice.post("/quick-notes", {"text": "Продлить билет"}).json()
    second = alice.post("/quick-notes", {"text": "Идея для курсовой"}).json()
    assert [q["id"] for q in alice.get("/quick-notes").json()] == [second["id"], first["id"]]

    assert alice.post(f"/quick-notes/{first['id']}/convert", {"type": "event"}).status_code == 422  # нет даты
    r = alice.patch(f"/quick-notes/{first['id']}", {"categoryId": study, "tagId": tag, "date": day(3)})
    assert r.json()["categoryId"] == study and r.json()["date"] == day(3)

    event = alice.post(f"/quick-notes/{first['id']}/convert", {"type": "event"})
    assert event.status_code == 201
    body = event.json()
    assert body["type"] == "event" and body["title"] == "Продлить билет" and body["date"] == day(3)
    assert body["categoryId"] == study and body["tagIds"] == [tag]

    task = alice.post(f"/quick-notes/{second['id']}/convert", {"type": "task"}).json()
    assert task["type"] == "task" and task["dueDate"] is None
    assert alice.get("/quick-notes").json() == []

    third = alice.post("/quick-notes", {"text": "Удалить"}).json()
    assert alice.delete(f"/quick-notes/{third['id']}").status_code == 204
    assert alice.post(f"/quick-notes/{third['id']}/convert", {"type": "note"}).status_code == 404
