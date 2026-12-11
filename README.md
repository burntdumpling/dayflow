# Онлайн-блокнот — личный органайзер

Заметки, задачи, события и календарь с категориями, тегами, поиском, корзиной и совместным доступом.

| Часть | Стек |
| --- | --- |
| `frontend/` | React 19, TypeScript, Vite, Tailwind CSS, TanStack Query, Tiptap |
| `backend/` | Python 3.13, FastAPI, SQLAlchemy 2, Alembic, Pydantic v2, JWT + Argon2, pytest |
| Хранение | PostgreSQL 17 |

## Быстрый запуск (Docker Compose)

```bash
docker compose up --build
```

| Адрес | Что там |
| --- | --- |
| http://localhost:8080 | приложение |
| http://localhost:8000/api/docs | документация API (Swagger) |
| http://localhost:8025 | Mailpit — письма подтверждения почты, сброса пароля и приглашений |

Миграции применяются автоматически при старте контейнера `backend`. Данные PostgreSQL лежат в томе `pgdata`
и переживают перезапуск; `docker compose down -v` удаляет их.

Демо-данные (необязательно):

```bash
docker compose exec backend python -m app.seed
```

Создаёт `demo@example.com` и `ivan@example.com` с паролем `demo12345`. Либо просто зарегистрируйтесь в приложении.

## Разработка

Backend и базу удобно держать в Docker, frontend — запускать локально с горячей перезагрузкой:

```bash
docker compose up -d db mailpit backend
```

```bash
cd frontend && npm install && npm run dev
```

Приложение откроется на http://localhost:5173, запросы `/api` Vite проксирует на `localhost:8000`.
Чтобы ссылки в письмах вели на dev-сервер, запустите backend с `FRONTEND_URL=http://localhost:5173`.

Backend без Docker (нужны Python 3.13 и PostgreSQL):

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env          # поправьте DATABASE_URL и SECRET_KEY
alembic upgrade head
uvicorn app.main:app --reload
```

## Тесты

Тесты идут на настоящем PostgreSQL: создаётся отдельная база `organizer_test`, схема накатывается миграциями.

```bash
docker compose run --rm backend pytest
```

## Миграции

```bash
docker compose run --rm -v "$PWD/backend:/app" backend alembic revision --autogenerate -m "описание"
```

```bash
docker compose run --rm backend alembic upgrade head
```

## Структура backend

```
backend/
  app/
    core/      config.py (настройки из окружения), security.py (Argon2, JWT), mail.py, errors.py
    db/        base.py (декларативная база), session.py (движок и сессии)
    models/    User, Category, Tag, Entry (+ связи, доступ, участники), QuickNote
    schemas/   схемы Pydantic: camelCase в JSON, совпадают с frontend/src/api/types.ts
    services/  бизнес-логика: auth, entries, taxonomy, quick_notes, export
    routers/   маршруты FastAPI
    deps.py    зависимости: сессия БД, текущий пользователь
    seed.py    демо-данные
  alembic/     миграции
  tests/       pytest + HTTPX (TestClient)
```

## API

Все маршруты — под `/api`, авторизация — заголовок `Authorization: Bearer <JWT>`.
Ошибки приходят в виде `{"detail": "текст"}`.

| Раздел | Маршруты |
| --- | --- |
| Пользователи | `POST /auth/register · /auth/login · /auth/logout · /auth/confirm-email · /auth/resend-confirmation`, `POST /auth/password-reset · /auth/password-reset/confirm`, `GET/PATCH /auth/me`, `POST /auth/change-password · /auth/change-email · /auth/delete-account`, `GET/PATCH /settings`, `GET /export` |
| Заметки, задачи, события | `GET/POST /notes · /tasks · /events`, `GET/PATCH/DELETE /{тип}/{id}` |
| Фильтры списков | `status`, `categoryId`, `tagIds` (через запятую), `q`, `dateFrom`, `dateTo` |
| Поиск, архив, корзина | `GET /entries?q&type&status&…`, `PATCH /{тип}/{id} {"status": "archived" \| "trashed" \| "active"}`, `DELETE /entries/trash` |
| Календарь | `GET /calendar?dateFrom&dateTo` — события и задачи за диапазон |
| Связи | `POST /entries/{id}/links`, `DELETE /entries/{id}/links/{targetId}` |
| Совместный доступ | `POST /entries/{id}/shares`, `PATCH/DELETE /entries/{id}/shares/{email}`, `GET /shared`, `GET /public/{id}` |
| Категории и теги | `GET/POST /categories · /tags`, `PATCH/DELETE /categories/{id}`, `DELETE /tags/{id}` |
| Быстрые заметки | `GET/POST /quick-notes`, `PATCH/DELETE /quick-notes/{id}`, `POST /quick-notes/{id}/convert` |

### Права доступа

- Свои записи пользователь видит и меняет полностью; чужие без приглашения неотличимы от несуществующих (404).
- Доступ открывается только зарегистрированному пользователю: `view` — чтение, `edit` — правка содержимого.
- Категорию, теги, статус (архив, корзина), закрепление, связи и настройки доступа меняет только владелец (403 для остальных).
- Публичная ссылка `/p/{id}` даёт чтение без входа, пока владелец её не выключит и запись активна.

### Безопасность

- Пароли хранятся как хеши Argon2id; после 5 неудачных попыток вход блокируется на 15 минут.
- Смена или сброс пароля отзывает все ранее выданные токены.
- Корзина хранит записи 30 дней, затем они удаляются безвозвратно.

Настройки backend описаны в `backend/.env.example`.
