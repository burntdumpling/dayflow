from datetime import datetime, timedelta, timezone

import pytest


@pytest.mark.parametrize('kind', ['notes', 'events', 'tasks'])
def test_empty_update(alice, kind):
    item = alice.create(kind)
    assert item['title'].strip()
    path = '/' + kind + '/' + item['id']
    for value in [None, '', '   ']:
        assert alice.patch(path, {'title': value}).status_code == 422
        assert alice.get(path).json()['title'] == item['title']
    assert alice.patch(path, {'title': ' Тема '}).json()['title'] == 'Тема'


@pytest.mark.parametrize('kind', ['events', 'tasks'])
def test_reminder_update(alice, kind, monkeypatch):
    from app.services import entries

    now = datetime.now(timezone.utc)
    past = (now - timedelta(hours=1)).isoformat()
    future = (now + timedelta(hours=1)).isoformat()
    assert alice.post('/'+kind, {'reminders': [past]}).status_code == 422
    item = alice.create(kind, reminders=[future])
    path = '/' + kind + '/' + item['id']
    assert alice.patch(path, {'reminders': [future, past]}).status_code == 422
    assert alice.get(path).json()['reminders'] == item['reminders']
    monkeypatch.setattr(entries, 'utcnow', lambda: now + timedelta(hours=2))
    assert alice.patch(path, {'reminders': [future]}).status_code == 200
    assert alice.patch(path, {'reminders': []}).status_code == 200
    assert alice.get('/reminders').json() == []


def test_verification_mode(client, monkeypatch):
    from app.core.config import settings

    monkeypatch.setattr(settings, 'require_email_verification', True)
    data = dict(email='verify@example.com', password='Пример01')
    response = client.post('/api/auth/register', json=data)
    assert response.status_code == 201
    assert response.json()['token'] is None
    assert response.json()['user'] is None
    assert client.post('/api/auth/login', json=data).status_code == 403
