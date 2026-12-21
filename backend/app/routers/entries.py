import datetime as dt
from typing import Annotated, Literal

from pydantic import Field

from fastapi import APIRouter, BackgroundTasks, Query, Response

from app.deps import CurrentUser, DbSession
from app.schemas.common import EntryStatus, EntryType, Priority
from app.schemas.entry import (
    AnyEntryOut, CalendarOut, EntryIn, EntryRef, EventIn, EventOut, LinkIn, NoteIn, NoteOut, SharedEntryOut, ShareIn,
    ShareOut, SharePermissionIn, TaskIn, TaskOut,
)
from app.services import entries as service

router = APIRouter()

StatusQ = Annotated[EntryStatus, Query(description="Статус записей")]
CategoryQ = Annotated[str | None, Query(alias="categoryId")]
TagsQ = Annotated[str | None, Query(alias="tagIds", description="Идентификаторы тегов через запятую — запись должна иметь все")]
SearchQ = Annotated[str | None, Query(max_length=200, description="Поиск по названию, тексту, описанию, месту и тегам")]
FromQ = Annotated[dt.date | None, Query(alias="dateFrom", description="Начало диапазона: дата события или срок задачи")]
ToQ = Annotated[dt.date | None, Query(alias="dateTo", description="Конец диапазона (включительно)")]


def _split(value: str | None) -> list[str]:
    return [v for v in (value or "").split(",") if v]


def _typed_router(type_: str, path: str, tag: str, in_model: type[EntryIn], out_model: type) -> APIRouter:
    """CRUD одного вида записей: /notes, /tasks, /events."""
    r = APIRouter(prefix=path, tags=[tag])

    @r.get("", response_model=list[out_model], summary="Список своих записей с фильтрами")
    def list_(
        user: CurrentUser, db: DbSession, status: StatusQ = "active", category_id: CategoryQ = None, tag_ids: TagsQ = None,
        q: SearchQ = None, date_from: FromQ = None, date_to: ToQ = None,
    ):
        return service.list_entries(
            db, user, type_=type_, status=status, category_id=category_id, tag_ids=_split(tag_ids), q=q, date_from=date_from, date_to=date_to,
        )

    @r.post("", response_model=out_model, status_code=201, summary="Создать")
    def create(data: in_model, user: CurrentUser, db: DbSession, background: BackgroundTasks):  # type: ignore[valid-type]
        return service.create_entry(db, user, type_, data.model_dump(exclude_unset=True), background)

    @r.get("/{entry_id}", response_model=out_model, summary="Получить со связями (своя или доступная запись)")
    def get(entry_id: str, user: CurrentUser, db: DbSession):
        entry, access = service.get_entry(db, user, entry_id, type_=type_)
        return service.detail(db, entry, access)

    @r.patch("/{entry_id}", response_model=out_model, summary="Изменить переданные поля; status — архив, корзина, восстановление")
    def update(entry_id: str, data: in_model, user: CurrentUser, db: DbSession, background: BackgroundTasks):  # type: ignore[valid-type]
        return service.update_entry(db, user, type_, entry_id, data.model_dump(exclude_unset=True), background)

    @r.delete("/{entry_id}", status_code=204, summary="Удалить навсегда")
    def delete(entry_id: str, user: CurrentUser, db: DbSession) -> Response:
        service.delete_entry(db, user, type_, entry_id)
        return Response(status_code=204)

    return r


router.include_router(_typed_router("note", "/notes", "Заметки", NoteIn, NoteOut))
router.include_router(_typed_router("task", "/tasks", "Задачи", TaskIn, TaskOut))
router.include_router(_typed_router("event", "/events", "События", EventIn, EventOut))

common = APIRouter(tags=["Все записи: поиск, архив, корзина, связи, доступ"])


class NewNote(NoteIn):
    type: Literal["note"]


class NewTask(TaskIn):
    type: Literal["task"]


class NewEvent(EventIn):
    type: Literal["event"]


NewEntry = Annotated[NewNote | NewTask | NewEvent, Field(discriminator="type")]


@common.post("/entries", response_model=AnyEntryOut, status_code=201, summary="Создать запись")
def create_any(data: NewEntry, user: CurrentUser, db: DbSession, background: BackgroundTasks):
    fields = data.model_dump(exclude_unset=True, exclude={"type"})
    return service.create_entry(db, user, data.type, fields, background)


@common.get("/entries", response_model=list[AnyEntryOut], summary="Записи всех типов: поиск и фильтры")
def list_all(
    user: CurrentUser, db: DbSession, status: StatusQ = "active", type_: Annotated[EntryType | None, Query(alias="type")] = None,
    priority: Priority | None = None, done: bool | None = None,
    category_id: CategoryQ = None, tag_ids: TagsQ = None, q: SearchQ = None, date_from: FromQ = None, date_to: ToQ = None,
):
    return service.list_entries(
        db, user, priority=priority, done=done, type_=type_, status=status, category_id=category_id, tag_ids=_split(tag_ids), q=q, date_from=date_from, date_to=date_to,
    )


@common.delete("/entries/trash", status_code=204, summary="Очистить корзину")
def empty_trash(user: CurrentUser, db: DbSession) -> Response:
    service.empty_trash(db, user)
    return Response(status_code=204)


@common.get("/reminders", summary="Расписание напоминаний владельца")
def reminders(user: CurrentUser, db: DbSession):
    from sqlalchemy import func, select
    from app.models import Entry
    query = select(Entry.id, Entry.title, Entry.reminders).where(
        Entry.user_id == user.id, Entry.status == "active", Entry.done.is_(False),
        func.cardinality(Entry.reminders) > 0,
    )
    return [dict(row) for row in db.execute(query).mappings()]


@common.get("/calendar", response_model=CalendarOut, summary="События и задачи за диапазон дат")
def calendar(user: CurrentUser, db: DbSession, date_from: Annotated[dt.date, Query(alias="dateFrom")], date_to: Annotated[dt.date, Query(alias="dateTo")]):
    entries = service.list_entries(db, user, date_from=date_from, date_to=date_to)
    return CalendarOut(
        events=[e for e in entries if isinstance(e, EventOut)],
        tasks=[e for e in entries if isinstance(e, TaskOut)],
        notes=[e for e in entries if isinstance(e, NoteOut)],
    )


@common.post("/entries/{entry_id}/links", response_model=list[EntryRef], status_code=201, summary="Связать две свои записи")
def add_link(entry_id: str, data: LinkIn, user: CurrentUser, db: DbSession):
    return service.add_link(db, user, entry_id, data.target_id)


@common.delete("/entries/{entry_id}/links/{target_id}", response_model=list[EntryRef], summary="Убрать связь")
def remove_link(entry_id: str, target_id: str, user: CurrentUser, db: DbSession):
    return service.remove_link(db, user, entry_id, target_id)


@common.post("/entries/{entry_id}/shares", response_model=list[ShareOut], status_code=201, summary="Открыть доступ зарегистрированному пользователю")
def add_share(entry_id: str, data: ShareIn, user: CurrentUser, db: DbSession, background: BackgroundTasks):
    return service.add_share(db, user, entry_id, data.email, data.permission, background)


@common.patch("/entries/{entry_id}/shares/{email}", response_model=list[ShareOut], summary="Изменить права")
def update_share(entry_id: str, email: str, data: SharePermissionIn, user: CurrentUser, db: DbSession):
    return service.update_share(db, user, entry_id, email, data.permission)


@common.delete("/entries/{entry_id}/shares/{email}", response_model=list[ShareOut], summary="Закрыть доступ")
def remove_share(entry_id: str, email: str, user: CurrentUser, db: DbSession):
    return service.remove_share(db, user, entry_id, email)


@common.get("/shared", response_model=list[SharedEntryOut], summary="Чужие записи, доступные мне")
def shared(user: CurrentUser, db: DbSession):
    return service.list_shared(db, user)


@common.get("/public/{entry_id}", response_model=AnyEntryOut, summary="Запись по публичной ссылке — без авторизации, только чтение")
def public(entry_id: str, db: DbSession):
    return service.get_public(db, entry_id)


router.include_router(common)
