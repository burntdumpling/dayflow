from datetime import datetime, timedelta, timezone

import pytest

D = '2027-01-15'
E = dict(date=D, start='10:00', end='11:00')
T = dict(dueDate=D, priority='high')
N = dict(date=D, content='<p>Текст</p>')


def test_A01(client):
    data = dict(email='user@example.com', password='Пример01')
    post = lambda url: client.post('/api/auth/' + url, json=data)
    reg = post('register')
    assert reg.status_code == 201
    body = reg.json()
    assert body['user']['email'] == data['email']
    headers = {'Authorization': 'Bearer ' + body['token']}
    assert client.get('/api/auth/me', headers=headers).json() == body['user']
    duplicate = post('register')
    assert duplicate.status_code == 409
    assert duplicate.json()['detail'] == 'Пользователь с таким адресом уже существует'
    login = post('login')
    assert login.status_code == 200 and login.json()['token']
    data['password'] = 'Другой01'
    assert post('login').status_code == 401
    assert client.get('/api/auth/me').status_code == 401


@pytest.mark.parametrize('kind,fields', [
    ('tasks', T), ('events', E), ('notes', N)
], ids=['B01','B02','B03'])
def test_cycle(alice, bob, kind, fields):
    cat = alice.get('/categories').json()[0]['id']
    data = dict(fields, title='А', categoryId=cat)
    if kind != 'notes':
        data['description'] = 'Текст'
    item = alice.create('entries', type=kind[:-1], **data)
    path = '/' + kind + '/' + item['id']
    saved = alice.get(path).json()
    assert all(saved[k] == v for k, v in data.items())
    assert bob.get(path).status_code == 404
    assert bob.patch(path, {'title': 'Б'}).status_code == 404
    assert bob.delete(path).status_code == 404
    assert alice.patch(path, {'title': 'В'}).status_code == 200
    assert alice.get(path).json()['title'] == 'В'
    assert alice.delete(path).status_code == 204
    assert alice.get(path).status_code == 404


@pytest.mark.parametrize('kind,fields,code', [
    ('tasks', dict(T, title='   '), 422),
    ('tasks', dict(dueDate='2027-02-29'), 422),
    ('notes', dict(date='2027-02-29'), 422),
    ('events', dict(date=D), 201),
    ('events', dict(E, end='10:00'), 422),
    ('events', dict(E, end='09:59'), 422),
    ('tasks', dict(T, title='A'*200), 201),
    ('tasks', dict(T, title='A'*201), 422),
    ('tasks', dict(T, priority='urgent'), 422),
    ('events', dict(E, start='24:00'), 422),
    ('events', dict(start='10:00', end='11:00'), 201),
    ('notes', dict(N, title=''), 422)
], ids=[f'C{i:02}' for i in range(1, 13)])
def test_input(alice, kind, fields, code):
    path = '/' + kind
    r = alice.post(path, dict(title='А') | fields)
    assert r.status_code == code
    assert len(alice.get(path).json()) == int(code == 201)
    if code == 201 and kind == 'events':
        event = alice.get(path + '/' + r.json()['id']).json()
        assert event['date'] and event['start'] < event['end']
        assert all(event[k] == v for k, v in fields.items())


def test_D01(alice, bob):
    path = '/categories'
    data = dict(name='Спорт', color='blue')
    cat = alice.create('categories', **data)
    assert cat['color'] == 'blue'
    url = path + '/' + cat['id']
    assert alice.post(path, data).status_code == 409
    assert cat not in bob.get(path).json()
    assert bob.patch(url, data).status_code == 404
    assert bob.delete(url).status_code == 404
    change = dict(name='Бег', color='red')
    assert alice.patch(url, change).json() == dict(change, id=cat['id'])
    assert alice.delete(url).status_code == 204
    assert all(x['id'] != cat['id'] for x in alice.get(path).json())


@pytest.mark.parametrize('params', [
    dict(q='СЕССИЯ'), dict(q='экзамен'), dict(type='task'),
    dict(priority='high'), dict(done=False), dict(dateFrom=D, dateTo=D),
    dict(type='task', done=False, priority='high', dateTo=D),
    dict(categoryId='mine')
], ids=[f'F{i:02}' for i in range(1, 9)])
def test_filters(alice, params):
    cat = alice.get('/categories').json()[0]['id']
    a = alice.create('tasks', title='Сессия', description='Экзамен',
                     categoryId=cat, **T)
    alice.create('notes', title='Другое', date='2027-01-16')
    if 'type' not in params:
        alice.create('tasks', title='Б', dueDate='2027-01-14',
                     done=True, priority='low')
    if 'categoryId' in params:
        params = dict(categoryId=cat)
    result = alice.get('/entries', params=params).json()
    assert [x['id'] for x in result] == [a['id']]


def test_G01(alice):
    for kind, fields in [('events', E), ('tasks', T), ('notes', N)]:
        alice.create(kind, title=kind, **fields)
    alice.create('notes', title='Вне', date='2027-01-16')
    r = alice.get('/calendar', params=dict(dateFrom=D, dateTo=D))
    for k in ('events', 'tasks', 'notes'):
        assert [x['title'] for x in r.json()[k]] == [k]


@pytest.mark.parametrize('kind,n', [
    ('tasks', 1), ('tasks', 2), ('events', 1), ('events', 2)
], ids=['M01','M02','M03','M04'])
def test_schedule(alice, bob, kind, n):
    now = datetime.now(timezone.utc)
    times = [now + timedelta(hours=i+1) for i in range(n)]
    data = dict(T if kind == 'tasks' else E)
    item = alice.create(kind, title='А', **data,
                        reminders=[t.isoformat() for t in times])
    path = '/' + kind + '/' + item['id']
    assert bob.get('/reminders').json() == []
    assert bob.patch(path, {'reminders': []}).status_code == 404
    rows = alice.get('/reminders').json()
    assert [r['id'] for r in rows] == [item['id']]
    assert list(map(datetime.fromisoformat, rows[0]['reminders'])) == times
    assert alice.patch(path, {'reminders': []}).status_code == 200
    assert alice.get('/reminders').json() == []


def test_M05(alice):
    past = datetime.now(timezone.utc) - timedelta(hours=1)
    data = dict(T, title='А', reminders=[past.isoformat()])
    assert alice.post('/tasks', data).status_code == 422
    assert alice.get('/reminders').json() == []


def test_K01(alice):
    future = datetime.now(timezone.utc) + timedelta(hours=1)
    task = alice.create('tasks', **T, title='А',
                        reminders=[future.isoformat()])
    path = '/tasks/' + task['id']
    for state in [True, False]:
        assert alice.patch(path, {'done': state}).json()['done'] is state
        assert alice.get(path).json()['done'] is state
        rows = alice.get('/reminders').json()
        assert len(rows) == int(not state)


@pytest.mark.parametrize('edit,start,end,expected', [
    ('new', '09:00', '10:00', False),
    ('new', '11:00', '12:00', False),
    ('new', '09:59', '10:01', True),
    ('other', '10:50', '12:00', True),
    ('self', '10:00', '11:00', False),
    ('other', '10:15', '10:45', True),
    ('new', '09:00', '12:00', True),
], ids=[f'O{i:02}' for i in range(1, 8)])
def test_overlaps(alice, edit, start, end, expected):
    first = alice.create('entries', type='event', title='Семинар', **E)
    assert first['overlaps'] == []
    times = dict(start=start, end=end)
    if edit == 'new':
        saved = alice.create('entries', type='event', title='Б',
                             date=D, **times)
    else:
        target = first if edit == 'self' else alice.create(
            'events', title='Б', date=D, start='15:00', end='16:00')
        saved = alice.patch('/events/' + target['id'], times).json()
        assert saved['id'] == target['id']
    hit = dict(id=first['id'], title='Семинар', start='10:00', end='11:00')
    assert saved['overlaps'] == ([hit] if expected else [])
    stored = alice.get('/events/' + saved['id']).json()
    assert (stored['start'], stored['end']) == (start, end)


def test_O08(alice, bob):
    bob.create('events', title='Чужое', **E)
    alice.create('events', title='Вчера', **dict(E, date='2027-01-14'))
    alice.create('events', title='Архив', status='archived', **E)
    alice.create('events', title='Корзина', status='trashed', **E)
    alice.create('events', title='Доклад', **dict(E, start='10:20'))
    alice.create('events', title='Семинар', **E)
    stamp = (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat()
    saved = alice.create('entries', type='event', title='Консультация',
                         date=D, start='10:30', end='11:30', reminders=[stamp])
    assert [v['title'] for v in saved['overlaps']] == ['Семинар', 'Доклад']
    path = '/events/' + saved['id']
    assert alice.get(path).json()['reminders'] == saved['reminders']
    assert datetime.fromisoformat(saved['reminders'][0]) == datetime.fromisoformat(stamp)
    moved = alice.patch(path, dict(start='12:00', end='13:00')).json()
    assert moved['id'] == saved['id'] and moved['overlaps'] == []
    assert moved['reminders'] == saved['reminders']
