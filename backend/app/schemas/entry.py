import datetime as dt
from typing import Annotated, Literal

from pydantic import AwareDatetime, Field

from app.schemas.common import Access, Email, EntryStatus, EntryType, ParticipantStatus, Permission, Priority, Schema, TagColor, TimeStr


class ShareOut(Schema):
    email: str
    name: str
    initials: str
    color: TagColor
    permission: Permission
    since: dt.datetime


class ParticipantOut(Schema):
    email: str
    name: str
    initials: str
    color: TagColor
    status: ParticipantStatus


class ParticipantIn(Schema):
    email: Email
    name: str | None = Field(None, max_length=100)
    status: ParticipantStatus = "pending"


class EntryRef(Schema):
    id: str
    type: EntryType
    title: str
    date: dt.date | None
    time: str | None


class EntryOut(Schema):
    id: str
    title: str
    category_id: str | None
    tag_ids: list[str]
    status: EntryStatus
    created_at: dt.datetime
    updated_at: dt.datetime
    archived_at: dt.datetime | None
    trashed_at: dt.datetime | None
    shares: list[ShareOut]
    public_link: bool
    linked_ids: list[str]
    links: list[EntryRef] | None = None
    # Права текущего пользователя: владелец либо уровень совместного доступа.
    access: Access


class NoteOut(EntryOut):
    date: dt.date | None = None
    type: Literal["note"] = "note"
    content: str
    excerpt: str
    pinned: bool


class TaskOut(EntryOut):
    reminders: list[AwareDatetime] = Field(default_factory=list, max_length=128)
    type: Literal["task"] = "task"
    done: bool
    due_date: dt.date | None
    priority: Priority
    description: str
    note_id: str | None


class Overlap(Schema):
    id: str
    title: str
    start: str
    end: str


class EventOut(EntryOut):
    overlaps: list[Overlap] = Field(default_factory=list)
    reminders: list[AwareDatetime] = Field(default_factory=list, max_length=128)
    type: Literal["event"] = "event"
    date: dt.date
    start: str
    end: str
    place: str
    description: str
    participants: list[ParticipantOut]


AnyEntryOut = Annotated[NoteOut | TaskOut | EventOut, Field(discriminator="type")]


class EntryIn(Schema):
    """Тело POST и PATCH: все поля необязательны, применяются только переданные."""

    title: str | None = Field(None, max_length=200)
    category_id: str | None = None
    tag_ids: list[str] | None = Field(None, max_length=20)
    status: EntryStatus | None = None
    public_link: bool | None = None


class NoteIn(EntryIn):
    date: dt.date | None = None
    content: str | None = Field(None, max_length=2_000_000)
    pinned: bool | None = None


class TaskIn(EntryIn):
    reminders: list[AwareDatetime] = Field(default_factory=list, max_length=128)
    done: bool | None = None
    due_date: dt.date | None = None
    priority: Priority | None = None
    description: str | None = Field(None, max_length=20_000)
    note_id: str | None = None


class EventIn(EntryIn):
    reminders: list[AwareDatetime] = Field(default_factory=list, max_length=128)
    date: dt.date | None = None
    start: TimeStr | None = None
    end: TimeStr | None = None
    place: str | None = Field(None, max_length=200)
    description: str | None = Field(None, max_length=20_000)
    participants: list[ParticipantIn] | None = Field(None, max_length=100)


class ShareIn(Schema):
    email: Email
    permission: Permission = "view"


class SharePermissionIn(Schema):
    permission: Permission


class LinkIn(Schema):
    target_id: str


class SharedTagOut(Schema):
    name: str
    color: TagColor


class SharedEntryOut(Schema):
    """Чужая запись, к которой открыт доступ текущему пользователю."""

    id: str
    type: EntryType
    title: str
    owner_name: str
    owner_email: str
    permission: Permission
    shared_at: dt.datetime
    category_name: str | None
    tags: list[SharedTagOut]
    due_date: dt.date | None
    date: dt.date | None
    start: str | None
    end: str | None


class CalendarOut(Schema):
    notes: list[NoteOut]
    events: list[EventOut]
    tasks: list[TaskOut]
