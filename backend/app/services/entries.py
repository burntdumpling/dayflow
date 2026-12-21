"""Заметки, задачи и события: чтение, изменение, связи и совместный доступ."""

import datetime as dt
import html
import re
from datetime import timedelta
from typing import Any

from fastapi import BackgroundTasks
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import bad_request, conflict, forbidden, not_found
from app.core.mail import send_mail
from app.db.base import utcnow
from app.models import Category, Entry, EntryLink, EntryShare, Participant, Tag, User
from app.schemas.common import color_for
from app.schemas.entry import (
    EntryRef, EventOut, NoteOut, Overlap, ParticipantOut, SharedEntryOut, SharedTagOut, ShareOut, TaskOut,
)

EntryOutAny = NoteOut | TaskOut | EventOut

# Поля, которые может менять только владелец записи.
OWNER_ONLY = {"category_id", "tag_ids", "status", "public_link", "pinned", "note_id"}
FIELDS_BY_TYPE = {
    "note": {"date", "content", "pinned"},
    "task": {"reminders", "done", "due_date", "priority", "description", "note_id"},
    "event": {"reminders", "date", "start", "end", "place", "description", "participants"},
}
EXCERPT_LENGTH = 180

_BLOCK_END = re.compile(r"</(p|h[1-6]|li|blockquote|pre|div)>|<br\s*/?>", re.I)
_TAG = re.compile(r"<[^>]+>")
_SPACE = re.compile(r"\s+")


def html_to_text(markup: str) -> str:
    text = _TAG.sub("", _BLOCK_END.sub(" ", markup))
    return _SPACE.sub(" ", html.unescape(text)).strip()


def _initials(name: str) -> str:
    parts = name.split()
    return ((parts[0][:1] + parts[1][:1]) if len(parts) > 1 else name[:2]).upper() or "?"


# ---------- Права ----------


def access_of(entry: Entry, user: User | None) -> str | None:
    """owner / edit / view либо None, если доступа нет."""
    if user is None:
        return None
    if entry.user_id == user.id:
        return "owner"
    if not settings.sharing_enabled:
        return None
    for share in entry.shares:
        if share.user_id == user.id:
            return share.permission
    return None


def get_entry(db: Session, user: User, entry_id: str, *, type_: str | None = None, need: str = "view") -> tuple[Entry, str]:
    """Находит запись и проверяет права. Чужая запись без доступа неотличима от несуществующей."""
    entry = db.get(Entry, entry_id)
    access = access_of(entry, user) if entry else None
    if entry is None or access is None or (type_ and entry.type != type_):
        raise not_found()
    # Чужие записи видны только пока они активны у владельца.
    if access != "owner" and entry.status != "active":
        raise not_found()
    if need == "owner" and access != "owner":
        raise forbidden("Это действие доступно только владельцу записи")
    if need == "edit" and access == "view":
        raise forbidden("У вас есть доступ только на просмотр")
    return entry, access


# ---------- Сериализация ----------


def _ref(entry: Entry) -> EntryRef:
    if entry.type == "task":
        return EntryRef(id=entry.id, type="task", title=entry.title, date=entry.due_date, time=None)
    if entry.type == "event":
        return EntryRef(id=entry.id, type="event", title=entry.title, date=entry.event_date, time=entry.start_time)
    return EntryRef(id=entry.id, type="note", title=entry.title, date=None, time=None)


def serialize(entry: Entry, access: str = "owner", links: list[EntryRef] | None = None) -> EntryOutAny:
    owner = access == "owner"
    base: dict[str, Any] = {
        "id": entry.id,
        "title": entry.title,
        # Категории, теги и список доступа — личные данные владельца, гостям не отдаются.
        "category_id": entry.category_id if owner else None,
        "tag_ids": [t.id for t in entry.tags] if owner else [],
        "status": entry.status,
        "created_at": entry.created_at,
        "updated_at": entry.updated_at,
        "archived_at": entry.archived_at,
        "trashed_at": entry.trashed_at,
        "shares": [
            ShareOut(email=s.user.email, name=s.user.name, initials=s.user.initials, color=s.user.color, permission=s.permission, since=s.created_at)
            for s in entry.shares
        ] if owner else [],
        "public_link": entry.public_link if owner else False,
        "linked_ids": [link.linked_id for link in entry.links_out] if owner else [],
        "links": links if owner else ([] if links is not None else None),
        "access": access,
    }
    if entry.type == "note":
        return NoteOut(**base, date=entry.event_date, content=entry.content, excerpt=entry.content_text[:EXCERPT_LENGTH], pinned=entry.pinned if owner else False)
    if entry.type == "task":
        return TaskOut(
            **base, reminders=entry.reminders, done=entry.done, due_date=entry.due_date, priority=entry.priority, description=entry.description,
            note_id=entry.note_id if owner else None,
        )
    organizer = ParticipantOut(
        email=entry.owner.email, name="Вы" if owner else entry.owner.name, initials=entry.owner.initials, color="gray", status="organizer",
    )
    guests = [ParticipantOut(email=p.email, name=p.name, initials=_initials(p.name), color=p.color, status=p.status) for p in entry.participants]
    return EventOut(
        **base, reminders=entry.reminders, date=entry.event_date, start=entry.start_time or "00:00", end=entry.end_time or "00:00", place=entry.place,
        description=entry.description, participants=[organizer, *guests],
    )


def links_of(db: Session, entry: Entry) -> list[EntryRef]:
    """Связанные записи: явные связи в обе стороны плюс пара «задача — заметка»."""
    ids = {link.linked_id for link in entry.links_out}
    ids.update(db.scalars(select(EntryLink.entry_id).where(EntryLink.linked_id == entry.id)))
    if entry.type == "note":
        ids.update(db.scalars(select(Entry.id).where(Entry.note_id == entry.id)))
    if entry.type == "task" and entry.note_id:
        ids.add(entry.note_id)
    ids.discard(entry.id)
    if not ids:
        return []
    related = db.scalars(
        select(Entry).where(Entry.id.in_(ids), Entry.user_id == entry.user_id, Entry.status == "active").order_by(Entry.created_at)
    )
    return [_ref(e) for e in related.unique()]


def detail(db: Session, entry: Entry, access: str) -> EntryOutAny:
    return serialize(entry, access, links_of(db, entry) if access == "owner" else [])


# ---------- Списки ----------


def purge_expired_trash(db: Session, user: User) -> None:
    """Корзина хранит записи ограниченный срок — просроченные удаляются при обращении к ней."""
    deadline = utcnow() - timedelta(days=settings.trash_retention_days)
    db.execute(delete(Entry).where(Entry.user_id == user.id, Entry.status == "trashed", Entry.trashed_at < deadline))
    db.commit()


def list_entries(
    db: Session, user: User, *, type_: str | None = None, status: str = "active", category_id: str | None = None,
    priority: str | None = None, done: bool | None = None,
    tag_ids: list[str] | None = None, q: str | None = None, date_from: dt.date | None = None, date_to: dt.date | None = None,
) -> list[EntryOutAny]:
    if status == "trashed":
        purge_expired_trash(db, user)
    query = select(Entry).where(Entry.user_id == user.id, Entry.status == status)
    if type_:
        query = query.where(Entry.type == type_)
    if priority:
        query = query.where(Entry.type == "task", Entry.priority == priority)
    if done is not None:
        query = query.where(Entry.type == "task", Entry.done == done)
    if category_id:
        query = query.where(Entry.category_id == category_id)
    for tag_id in tag_ids or []:
        query = query.where(Entry.tags.any(Tag.id == tag_id))
    if q and q.strip():
        pattern = "%" + q.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        query = query.where(
            or_(
                Entry.title.ilike(pattern), Entry.content_text.ilike(pattern), Entry.description.ilike(pattern),
                Entry.place.ilike(pattern), Entry.tags.any(Tag.name.ilike(pattern)),
            )
        )
    # Диапазон дат календаря: у события это дата проведения, у задачи — срок.
    day = func.coalesce(Entry.event_date, Entry.due_date)
    if date_from:
        query = query.where(day >= date_from)
    if date_to:
        query = query.where(day <= date_to)
    entries = db.scalars(query.order_by(Entry.updated_at.desc(), Entry.id)).unique()
    return [serialize(e) for e in entries]


def list_shared(db: Session, user: User) -> list[SharedEntryOut]:
    if not settings.sharing_enabled:
        return []
    rows = db.scalars(
        select(EntryShare).join(EntryShare.entry).where(EntryShare.user_id == user.id, Entry.status == "active").order_by(EntryShare.created_at.desc())
    ).unique()
    out = []
    for share in rows:
        e = share.entry
        out.append(
            SharedEntryOut(
                id=e.id, type=e.type, title=e.title, owner_name=e.owner.name, owner_email=e.owner.email, permission=share.permission,
                shared_at=share.created_at, category_name=e.category.name if e.category else None,
                tags=[SharedTagOut(name=t.name, color=t.color) for t in e.tags],
                due_date=e.due_date if e.type == "task" else None, date=e.event_date, start=e.start_time, end=e.end_time,
            )
        )
    return out


def get_public(db: Session, entry_id: str) -> EntryOutAny:
    entry = db.get(Entry, entry_id)
    if not settings.sharing_enabled or entry is None or not entry.public_link or entry.status != "active":
        raise not_found("Запись не найдена или доступ по ссылке закрыт")
    return serialize(entry, "view", [])


# ---------- Изменение ----------


def _set_status(entry: Entry, status: str) -> None:
    if status == entry.status:
        return
    now = utcnow()
    entry.status = status
    entry.archived_at = now if status == "archived" else None
    entry.trashed_at = now if status == "trashed" else None


def _set_participants(entry: Entry, owner: User, incoming: list[dict[str, Any]]) -> list[str]:
    """Приводит список гостей к переданному. Возвращает адреса новых приглашённых."""
    wanted: dict[str, dict[str, Any]] = {}
    for p in incoming:
        if p.get("status") != "organizer" and p["email"] != owner.email:
            wanted.setdefault(p["email"], p)
    current = {p.email: p for p in entry.participants}
    entry.participants = [p for p in entry.participants if p.email in wanted]
    added = []
    for email, data in wanted.items():
        if email not in current:
            name = (data.get("name") or email.split("@")[0]).strip() or email
            entry.participants.append(Participant(email=email, name=name, color=color_for(email), status="pending"))
            added.append(email)
    return added


def _apply(db: Session, entry: Entry, data: dict[str, Any], access: str) -> list[str]:
    """Применяет переданные поля. Возвращает адреса новых участников события."""
    allowed = {"title", "category_id", "tag_ids", "status", "public_link"} | FIELDS_BY_TYPE[entry.type]
    data = {k: v for k, v in data.items() if k in allowed}
    if access != "owner" and OWNER_ONLY & data.keys():
        raise forbidden("Менять категорию, теги, статус и настройки доступа может только владелец")
    if data.get("public_link") and not settings.sharing_enabled:
        raise forbidden("Публичные ссылки отключены")
    owner = entry.owner
    invited: list[str] = []
    for key, value in data.items():
        if key == "title":
            title = (value or "").strip()
            if not title:
                raise bad_request("Укажите заголовок записи")
            entry.title = title
        elif key == "category_id":
            if value and not db.scalar(select(Category.id).where(Category.id == value, Category.user_id == owner.id)):
                raise bad_request("Категория не найдена")
            entry.category_id = value or None
        elif key == "tag_ids":
            ids = list(dict.fromkeys(value or []))
            tags = list(db.scalars(select(Tag).where(Tag.id.in_(ids), Tag.user_id == owner.id))) if ids else []
            if len(tags) != len(ids):
                raise bad_request("Один из тегов не найден")
            entry.tags = tags
        elif key == "status":
            if value:
                _set_status(entry, value)
        elif key == "content":
            entry.content = value or ""
            entry.content_text = html_to_text(entry.content)
        elif key in ("public_link", "pinned", "done", "priority"):
            if value is not None:
                setattr(entry, key, value)
        elif key == "reminders":
            # Уже сохранённые метки могут наступить между чтением и PATCH.
            previous = set(entry.reminders or [])
            now = utcnow()
            if any(time < now for time in set(value) - previous):
                raise bad_request("Время нового напоминания уже прошло")
            entry.reminders = sorted(set(value))
        elif key == "due_date":
            entry.due_date = value
        elif key in ("description", "place"):
            setattr(entry, key, value or "")
        elif key == "note_id":
            if value and not db.scalar(select(Entry.id).where(Entry.id == value, Entry.user_id == owner.id, Entry.type == "note")):
                raise bad_request("Заметка для связи не найдена")
            entry.note_id = value or None
        elif key == "date":
            if value is None and entry.type == "event":
                raise bad_request("Укажите дату события")
            entry.event_date = value
        elif key == "start" and value:
            entry.start_time = value
        elif key == "end" and value:
            entry.end_time = value
        elif key == "participants":
            invited = _set_participants(entry, owner, value or [])
    if entry.type == "event" and (entry.end_time or "") <= (entry.start_time or ""):
        raise bad_request("Время окончания должно быть позже времени начала")
    entry.updated_at = utcnow()
    return invited


def _notify_participants(entry: Entry, emails: list[str], background: BackgroundTasks) -> None:
    for email in emails:
        background.add_task(
            send_mail, email, f"Приглашение: {entry.title or 'событие'}",
            f"{entry.owner.name} приглашает вас на событие «{entry.title or 'Без названия'}».\n"
            f"Когда: {entry.event_date:%d.%m.%Y}, {entry.start_time}–{entry.end_time}\n"
            f"Где: {entry.place or 'место не указано'}",
        )


def saved_detail(db: Session, user: User, entry: Entry, access: str) -> EntryOutAny:
    result = detail(db, entry, access)
    # Не раскрывать расписание владельца гостю с правом редактирования.
    if not isinstance(result, EventOut) or entry.user_id != user.id or entry.status != "active":
        return result
    rows = db.execute(
        select(Entry.id, Entry.title, Entry.start_time, Entry.end_time)
        .where(
            Entry.user_id == user.id,
            Entry.type == "event",
            Entry.status == "active",
            Entry.id != entry.id,
            Entry.event_date == entry.event_date,
            Entry.start_time < entry.end_time,
            Entry.end_time > entry.start_time,
        )
        .order_by(Entry.start_time, Entry.end_time, Entry.id)
    )
    result.overlaps = [Overlap(id=i, title=t, start=s, end=e) for i, t, s, e in rows]
    return result


def create_entry(db: Session, user: User, type_: str, data: dict[str, Any], background: BackgroundTasks) -> EntryOutAny:
    # Создание без поля title используется для новой страницы редактора.
    defaults = {"note": "Новая заметка", "event": "Новое событие", "task": "Новая задача"}
    entry = Entry(user_id=user.id, type=type_, owner=user, title=defaults[type_])
    if type_ == "event":
        entry.event_date = dt.date.today()
        entry.start_time, entry.end_time = "10:00", "11:00"
    db.add(entry)
    invited = _apply(db, entry, data, "owner")
    db.commit()
    db.refresh(entry)
    _notify_participants(entry, invited, background)
    return saved_detail(db, user, entry, "owner")


def update_entry(db: Session, user: User, type_: str, entry_id: str, data: dict[str, Any], background: BackgroundTasks) -> EntryOutAny:
    entry, access = get_entry(db, user, entry_id, type_=type_, need="edit")
    invited = _apply(db, entry, data, access)
    db.commit()
    db.refresh(entry)
    _notify_participants(entry, invited, background)
    return saved_detail(db, user, entry, access)


def delete_entry(db: Session, user: User, type_: str, entry_id: str) -> None:
    entry, _ = get_entry(db, user, entry_id, type_=type_, need="owner")
    db.delete(entry)
    db.commit()


def empty_trash(db: Session, user: User) -> None:
    db.execute(delete(Entry).where(Entry.user_id == user.id, Entry.status == "trashed"))
    db.commit()


# ---------- Связи ----------


def add_link(db: Session, user: User, entry_id: str, target_id: str) -> list[EntryRef]:
    entry, _ = get_entry(db, user, entry_id, need="owner")
    target, _ = get_entry(db, user, target_id, need="owner")
    if entry.id == target.id:
        raise bad_request("Нельзя связать запись с самой собой")
    if any(ref.id == target.id for ref in links_of(db, entry)):
        raise conflict("Эти записи уже связаны")
    db.add(EntryLink(entry_id=entry.id, linked_id=target.id))
    db.commit()
    db.refresh(entry)
    return links_of(db, entry)


def remove_link(db: Session, user: User, entry_id: str, target_id: str) -> list[EntryRef]:
    entry, _ = get_entry(db, user, entry_id, need="owner")
    target, _ = get_entry(db, user, target_id, need="owner")
    db.execute(
        delete(EntryLink).where(
            or_(
                (EntryLink.entry_id == entry.id) & (EntryLink.linked_id == target.id),
                (EntryLink.entry_id == target.id) & (EntryLink.linked_id == entry.id),
            )
        )
    )
    # Пара «задача — заметка» хранится полем note_id у задачи.
    for task, note in ((entry, target), (target, entry)):
        if task.type == "task" and task.note_id == note.id:
            task.note_id = None
    db.commit()
    db.refresh(entry)
    return links_of(db, entry)


# ---------- Совместный доступ ----------


def _shares_out(entry: Entry) -> list[ShareOut]:
    return serialize(entry).shares


def add_share(db: Session, user: User, entry_id: str, email: str, permission: str, background: BackgroundTasks) -> list[ShareOut]:
    if not settings.sharing_enabled:
        raise forbidden("Совместный доступ отключён")
    entry, _ = get_entry(db, user, entry_id, need="owner")
    if email == user.email:
        raise conflict("Это ваш адрес — вы уже владелец записи")
    target = db.scalar(select(User).where(User.email == email))
    if target is None:
        raise not_found("Пользователь с таким адресом не зарегистрирован")
    if any(s.user_id == target.id for s in entry.shares):
        raise conflict("У этого пользователя уже есть доступ")
    entry.shares.append(EntryShare(user=target, permission=permission))
    db.commit()
    db.refresh(entry)
    rights = "редактирование" if permission == "edit" else "просмотр"
    background.add_task(
        send_mail, target.email, "Вам открыли доступ — Онлайн-блокнот",
        f"{user.name} ({user.email}) открыл(а) вам доступ к записи «{entry.title or 'Untitled'}» ({rights}).\n"
        f"Она появилась в разделе «Доступные мне»: {settings.frontend_url}/shared",
    )
    return _shares_out(entry)


def _find_share(entry: Entry, email: str) -> EntryShare:
    if not settings.sharing_enabled:
        return None
    for share in entry.shares:
        if share.user.email == email.strip().lower():
            return share
    raise not_found("У этого пользователя нет доступа к записи")


def update_share(db: Session, user: User, entry_id: str, email: str, permission: str) -> list[ShareOut]:
    entry, _ = get_entry(db, user, entry_id, need="owner")
    _find_share(entry, email).permission = permission
    db.commit()
    return _shares_out(entry)


def remove_share(db: Session, user: User, entry_id: str, email: str) -> list[ShareOut]:
    entry, _ = get_entry(db, user, entry_id, need="owner")
    entry.shares.remove(_find_share(entry, email))
    db.commit()
    return _shares_out(entry)
