"""Тесты работают с настоящим PostgreSQL: отдельная база organizer_test, схема создаётся миграциями Alembic."""

import os

BASE_URL = os.environ.get("DATABASE_URL", "postgresql+psycopg://organizer:organizer@localhost:5432/organizer")
TEST_URL = BASE_URL.rsplit("/", 1)[0] + "/organizer_test"
os.environ.update(
    DATABASE_URL=TEST_URL,
    MAIL_BACKEND="memory",
    SECRET_KEY="test-secret-key-0123456789-0123456789-0123456789",
    REQUIRE_EMAIL_VERIFICATION="false",
    FRONTEND_URL="http://test.local",
)

import pytest  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, text  # noqa: E402

from app.core import mail  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.session import engine  # noqa: E402
from app.main import app  # noqa: E402

PASSWORD = "secret123"


@pytest.fixture(scope="session", autouse=True)
def database():
    admin = create_engine(BASE_URL.rsplit("/", 1)[0] + "/postgres", isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        conn.execute(text("DROP DATABASE IF EXISTS organizer_test WITH (FORCE)"))
        conn.execute(text("CREATE DATABASE organizer_test"))
    config = Config("alembic.ini")
    config.set_main_option("sqlalchemy.url", TEST_URL)
    command.upgrade(config, "head")
    yield
    engine.dispose()
    with admin.connect() as conn:
        conn.execute(text("DROP DATABASE IF EXISTS organizer_test WITH (FORCE)"))
    admin.dispose()


@pytest.fixture(autouse=True)
def clean_state():
    tables = ", ".join(t.name for t in Base.metadata.sorted_tables)
    with engine.begin() as conn:
        conn.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))
    mail.outbox.clear()


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


class Api:
    """Клиент, действующий от имени одного пользователя."""

    def __init__(self, client: TestClient, email: str):
        self.client = client
        self.email = email
        r = client.post("/api/auth/register", json={"email": email, "password": PASSWORD})
        assert r.status_code == 201, r.text
        r = client.post("/api/auth/login", json={"email": email, "password": PASSWORD})
        assert r.status_code == 200, r.text
        self.headers = {"Authorization": f"Bearer {r.json()['token']}"}

    def request(self, method: str, path: str, **kwargs):
        return self.client.request(method, f"/api{path}", headers=self.headers, **kwargs)

    def get(self, path, **kw):
        return self.request("GET", path, **kw)

    def post(self, path, json=None, **kw):
        return self.request("POST", path, json=json if json is not None else {}, **kw)

    def patch(self, path, json, **kw):
        return self.request("PATCH", path, json=json, **kw)

    def delete(self, path, **kw):
        return self.request("DELETE", path, **kw)

    def create(self, kind: str, **fields) -> dict:
        r = self.post(f"/{kind}", fields)
        assert r.status_code == 201, r.text
        return r.json()


@pytest.fixture
def alice(client) -> Api:
    return Api(client, "alice@example.com")


@pytest.fixture
def bob(client) -> Api:
    return Api(client, "bob@example.com")
