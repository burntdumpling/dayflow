def test_note_on_calendar_and_filters(alice):
    note = alice.create("notes", title="План", date="2026-12-11")
    calendar = alice.get("/calendar", params={"dateFrom": "2026-12-11", "dateTo": "2026-12-11"}).json()
    assert [n["id"] for n in calendar["notes"]] == [note["id"]]
    high = alice.create("tasks", priority="high", done=False)
    alice.create("tasks", priority="low")
    alice.create("tasks", priority="high", done=True)
    assert [e["id"] for e in alice.get("/entries", params={"priority":"high", "done":"false"}).json()] == [high["id"]]


def test_personal_schedule(alice, bob, client):
    from datetime import datetime, timedelta, timezone

    now = datetime.now(timezone.utc)
    schedule = [(now + timedelta(minutes=m)).isoformat() for m in (15, 30)]
    task = alice.create("tasks", reminders=schedule)
    actual = alice.get("/reminders").json()[0]["reminders"]
    assert list(map(datetime.fromisoformat, actual)) == list(map(datetime.fromisoformat, schedule))
    assert bob.get("/reminders").json() == []
    path = "/tasks/" + task["id"]
    assert bob.patch(path, {"reminders":[]}).status_code == 404
    assert alice.patch(path, {"publicLink":True}).status_code == 403
    assert client.get("/api/public/" + task["id"]).status_code == 404
    assert alice.post("/entries/" + task["id"] + "/shares", {"email":bob.email}).status_code == 403
    assert alice.patch(path, {"done":True}).status_code == 200
    assert alice.get("/reminders").json() == []
