"""Демо-данные для знакомства с приложением: python -m app.seed

Создаёт пользователей demo@example.com и ivan@example.com (пароль demo12345) с заметками,
задачами и событиями вокруг сегодняшней даты. Повторный запуск ничего не меняет.
"""

import datetime as dt

from fastapi import BackgroundTasks

from app.db.session import SessionLocal
from app.models import Category, QuickNote, Tag
from app.services import auth, entries, taxonomy

PASSWORD = "demo12345"

CONSPECT = (
    "<p>Лекция 4. Тема — архитектура клиент-серверных приложений и распределение ответственности между звеньями системы.</p>"
    "<h2>Трёхзвенная архитектура</h2>"
    "<ul><li><p><strong>Клиент</strong> — одностраничное веб-приложение, выполняется в браузере</p></li>"
    "<li><p><strong>Сервер приложений</strong> — программный интерфейс REST, обмен данными в JSON</p></li>"
    "<li><p><strong>СУБД</strong> — хранение данных, транзакции, резервное копирование</p></li></ul>"
    "<blockquote><p>Сервер не хранит состояние клиента между запросами: каждый запрос содержит всё необходимое для <em>его обработки</em>.</p></blockquote>"
    "<h3>Порядок обработки запроса</h3>"
    "<ol><li><p>Клиент отправляет HTTP-запрос серверу приложений</p></li>"
    "<li><p>Сервер проверяет права и обращается к базе данных</p></li>"
    "<li><p>Ответ возвращается клиенту в формате JSON</p></li></ol>"
    "<h3>К семинару</h3>"
    '<ul data-type="taskList">'
    '<li data-type="taskItem" data-checked="true"><label><input type="checkbox" checked="checked"><span></span></label><div><p>Прочитать главу 3 учебника</p></div></li>'
    '<li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Нарисовать схему взаимодействия звеньев</p></div></li>'
    '<li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Подготовить вопросы по REST</p></div></li>'
    "</ul>"
    "<pre><code>GET /api/notes?tagIds=…&amp;q=лекция\nAuthorization: Bearer &lt;token&gt;\nAccept: application/json</code></pre>"
)


def main() -> None:
    db = SessionLocal()
    if auth.find_user(db, "demo@example.com"):
        print("Демо-данные уже созданы: demo@example.com / " + PASSWORD)
        return
    bg = BackgroundTasks()  # письма при заполнении не отправляем
    today = dt.date.today()
    day = lambda n: today + dt.timedelta(days=n)  # noqa: E731

    demo = auth.create_user(db, "demo@example.com", PASSWORD, verified=True)
    ivan = auth.create_user(db, "ivan@example.com", PASSWORD, verified=True)
    ivan.name = "Иван Петров"
    db.add_all(Tag(user_id=demo.id, name=n, color=c) for n, c in [("лекция", "blue"), ("экзамен", "red")])
    db.commit()

    cat = {c.name: c.id for c in taxonomy.list_categories(db, demo)}
    tag = {t.name: t.id for t in taxonomy.list_tags(db, demo)}
    add = lambda kind, **data: entries.create_entry(db, demo, kind, data, bg)  # noqa: E731

    conspect = add("note", title="Конспект по архитектуре ПО", content=CONSPECT, category_id=cat["Учёба"], tag_ids=[tag["лекция"], tag["экзамен"]], pinned=True)
    exam = add("note", title="Подготовка к экзамену", content="<p>Нормальные формы, индексы, транзакции.</p>", category_id=cat["Учёба"], tag_ids=[tag["экзамен"]])
    add("note", title="Список дел на неделю", content="<p>Сделать практическую работу №1, подготовиться к семинару.</p>", category_id=cat["Личное"], tag_ids=[tag["todo"]])
    add("note", title="Идеи для курсового проекта", content="<p>Несколько вариантов темы, выбрать до конца месяца.</p>", category_id=cat["Работа"], tag_ids=[tag["идеи"]], pinned=True)
    add("note", title="Вопросы к семинару по сетям", content="<p>Модель OSI, адресация, маршрутизация.</p>", category_id=cat["Учёба"], tag_ids=[tag["лекция"]])
    add("note", title="Расписание весеннего семестра", content="<p>Пары, аудитории и преподаватели.</p>", category_id=cat["Учёба"], status="archived")
    add("note", title="Черновик доклада", content="<p>Тезисы выступления.</p>", category_id=cat["Учёба"], status="trashed")

    add("task", title="Сдать практическую работу №1", done=True, due_date=day(0), priority="high", category_id=cat["Учёба"], tag_ids=[tag["todo"]])
    questions = add("task", title="Подготовить вопросы к семинару", due_date=day(0), priority="high", category_id=cat["Учёба"], tag_ids=[tag["лекция"]],
                    description="Три вопроса по теме «Трёхзвенная архитектура». Свериться с конспектом лекции.", note_id=conspect.id)
    add("task", title="Оформить отчёт по лабораторной", due_date=day(-4), priority="high", category_id=cat["Учёба"])
    add("task", title="Записаться на консультацию", due_date=day(-2), priority="medium", category_id=cat["Учёба"], tag_ids=[tag["экзамен"]], note_id=exam.id)
    add("task", title="Ответить на письмо куратора", due_date=day(0), priority="medium", category_id=cat["Работа"])
    presentation = add("task", title="Подготовить презентацию проекта", due_date=day(4), priority="medium", category_id=cat["Работа"], tag_ids=[tag["идеи"]])
    add("task", title="Купить продукты", due_date=day(0), priority="low", category_id=cat["Личное"])
    add("task", title="Разобрать почту", priority="low", category_id=cat["Работа"])
    add("task", title="Прочитать главу 3 учебника", done=True, due_date=day(-1), priority="medium", category_id=cat["Учёба"], tag_ids=[tag["лекция"]])
    add("task", title="Распечатать методичку", due_date=day(2), priority="low", category_id=cat["Учёба"])
    add("task", title="Подготовка к коллоквиуму", due_date=day(8), priority="high", category_id=cat["Учёба"], tag_ids=[tag["экзамен"]])
    add("task", title="Сдать курсовую работу", done=True, due_date=day(-170), priority="high", category_id=cat["Учёба"], status="archived")

    guests = [{"email": "ivan@example.com", "name": "Иван Петров"}, {"email": "m.sokolova@example.com", "name": "Мария Соколова"}]
    events = [
        (-1, "09:50", "11:25", "Лекция: базы данных", "Учёба", "Ауд. Г-320", []),
        (-1, "14:00", "15:00", "Планёрка", "Работа", "Онлайн", guests),
        (0, "09:50", "11:25", "Лекция: архитектура ПО", "Учёба", "Ауд. Д-415", []),
        (0, "13:45", "15:20", "Семинар по базам данных", "Учёба", "Ауд. Г-320", []),
        (0, "18:00", "19:00", "Созвон по проекту", "Работа", "Онлайн", guests),
        (1, "11:30", "13:00", "Консультация", "Учёба", "Ауд. Д-410", guests[:1]),
        (1, "16:00", "17:30", "Тренировка", "Личное", "Спортзал", []),
        (2, "15:00", "16:00", "Встреча с куратором", "Работа", "Онлайн", guests[:1]),
        (3, "09:50", "11:25", "Лекция: компьютерные сети", "Учёба", "Ауд. И-201", []),
        (3, "18:30", "20:00", "Кино", "Личное", "Кинотеатр", guests[1:]),
        (4, "12:00", "14:00", "Встреча с друзьями", "Личное", "Кафе", guests),
        (8, "10:00", "12:00", "Коллоквиум", "Учёба", "Ауд. Г-320", []),
        (8, "13:00", "14:00", "Обсуждение структуры пояснительной записки к курсовому проекту", "Учёба", "Ауд. Д-410", guests),
        (10, "17:00", "18:00", "Демо проекта", "Работа", "Онлайн", guests),
        (17, "12:00", "13:00", "Обед с семьёй", "Личное", "Дом", []),
    ]
    for offset, start, end, title, category, place, people in events:
        add("event", title=title, date=day(offset), start=start, end=end, place=place, category_id=cat[category], participants=people)
    seminar = add("event", title="Семинар по архитектуре ПО", date=day(2), start="10:00", end="11:30", place="Ауд. Д-415", category_id=cat["Учёба"],
                  tag_ids=[tag["лекция"]], participants=guests, description="Разбор трёхзвенной архитектуры и вопросов по REST. Взять конспект лекции 4.")
    entries.add_link(db, demo, seminar.id, conspect.id)
    entries.add_link(db, demo, seminar.id, questions.id)

    db.add_all(QuickNote(user_id=demo.id, text=t) for t in [
        "Спросить про тему курсового", "Идея: общий конспект группы по сетям", "Продлить читательский билет", "Посмотреть запись лекции по REST",
    ])
    db.commit()

    from app.core.config import settings
    if not settings.sharing_enabled:
        db.close()
        return

    # Совместный доступ в обе стороны.
    entries.add_share(db, demo, conspect.id, ivan.email, "edit", bg)
    entries.add_share(db, demo, presentation.id, ivan.email, "view", bg)
    study = db.query(Category).filter_by(user_id=ivan.id, name="Учёба").one().id
    shared_note = entries.create_entry(db, ivan, "note", {"title": "Общий конспект: компьютерные сети", "category_id": study,
                                                          "content": "<h2>Модель OSI</h2><p>Семь уровней: от физического до прикладного.</p>"}, bg)
    shared_task = entries.create_entry(db, ivan, "task", {"title": "Собрать материалы для презентации", "due_date": day(4)}, bg)
    shared_event = entries.create_entry(db, ivan, "event", {"title": "Консультация перед экзаменом", "date": day(15), "start": "12:00", "end": "13:00", "place": "Ауд. Д-410"}, bg)
    entries.add_share(db, ivan, shared_note.id, demo.email, "edit", bg)
    entries.add_share(db, ivan, shared_task.id, demo.email, "edit", bg)
    entries.add_share(db, ivan, shared_event.id, demo.email, "view", bg)
    db.close()
    print(f"Готово. Вход: demo@example.com / {PASSWORD} (второй пользователь: ivan@example.com)")


if __name__ == "__main__":
    main()
