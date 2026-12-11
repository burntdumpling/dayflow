from datetime import date, datetime

from sqlalchemy import Boolean, CheckConstraint, Column, Date, DateTime, ForeignKey, Index, String, Table, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, new_id, utcnow
from app.models.taxonomy import Category, Tag
from app.models.user import User

entry_tags = Table(
    "entry_tags",
    Base.metadata,
    Column("entry_id", ForeignKey("entries.id", ondelete="CASCADE"), primary_key=True),
    Column("tag_id", ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True),
)


class Entry(Base):
    """Заметка, задача или событие. Общие поля и поля каждого типа лежат в одной таблице."""

    __tablename__ = "entries"
    __table_args__ = (
        CheckConstraint("type IN ('note', 'task', 'event')", name="type_valid"),
        CheckConstraint("status IN ('active', 'archived', 'trashed')", name="status_valid"),
        Index("ix_entries_user_type_status", "user_id", "type", "status"),
        Index("ix_entries_user_event_date", "user_id", "event_date"),
        Index("ix_entries_user_due_date", "user_id", "due_date"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    type: Mapped[str] = mapped_column(String(8))
    title: Mapped[str] = mapped_column(String(200), default="")
    category_id: Mapped[str | None] = mapped_column(ForeignKey("categories.id", ondelete="SET NULL"), nullable=True, index=True)
    status: Mapped[str] = mapped_column(String(8), default="active")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    trashed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    public_link: Mapped[bool] = mapped_column(Boolean, default=False)

    # Заметка
    content: Mapped[str] = mapped_column(Text, default="")
    content_text: Mapped[str] = mapped_column(Text, default="")  # текст без разметки — для поиска и фрагмента
    pinned: Mapped[bool] = mapped_column(Boolean, default=False)

    # Задача
    done: Mapped[bool] = mapped_column(Boolean, default=False)
    due_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    priority: Mapped[str] = mapped_column(String(8), default="medium")
    note_id: Mapped[str | None] = mapped_column(ForeignKey("entries.id", ondelete="SET NULL"), nullable=True, index=True)

    # Событие
    event_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    start_time: Mapped[str | None] = mapped_column(String(5), nullable=True)
    end_time: Mapped[str | None] = mapped_column(String(5), nullable=True)
    place: Mapped[str] = mapped_column(String(200), default="")

    reminders: Mapped[list[datetime]] = mapped_column(ARRAY(DateTime(timezone=True)), server_default="{}")

    # Задача и событие
    description: Mapped[str] = mapped_column(Text, default="")

    owner: Mapped[User] = relationship(lazy="joined")
    category: Mapped[Category | None] = relationship()
    tags: Mapped[list[Tag]] = relationship(secondary=entry_tags, order_by=Tag.created_at, lazy="selectin")
    shares: Mapped[list["EntryShare"]] = relationship(
        back_populates="entry", cascade="all, delete-orphan", passive_deletes=True, order_by="EntryShare.created_at", lazy="selectin"
    )
    participants: Mapped[list["Participant"]] = relationship(
        cascade="all, delete-orphan", passive_deletes=True, order_by="Participant.created_at", lazy="selectin"
    )
    links_out: Mapped[list["EntryLink"]] = relationship(
        foreign_keys="EntryLink.entry_id", cascade="all, delete-orphan", passive_deletes=True, lazy="selectin"
    )


class EntryLink(Base):
    """Связь между двумя записями одного владельца (ненаправленная по смыслу)."""

    __tablename__ = "entry_links"

    entry_id: Mapped[str] = mapped_column(ForeignKey("entries.id", ondelete="CASCADE"), primary_key=True)
    linked_id: Mapped[str] = mapped_column(ForeignKey("entries.id", ondelete="CASCADE"), primary_key=True, index=True)


class EntryShare(Base):
    """Доступ зарегистрированного пользователя к чужой записи."""

    __tablename__ = "entry_shares"
    __table_args__ = (
        UniqueConstraint("entry_id", "user_id"),
        CheckConstraint("permission IN ('view', 'edit')", name="permission_valid"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    entry_id: Mapped[str] = mapped_column(ForeignKey("entries.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    permission: Mapped[str] = mapped_column(String(4), default="view")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    entry: Mapped[Entry] = relationship(back_populates="shares")
    user: Mapped[User] = relationship(lazy="joined")


class Participant(Base):
    """Приглашённый участник события. Организатор — владелец записи, отдельной строки для него нет."""

    __tablename__ = "event_participants"
    __table_args__ = (UniqueConstraint("entry_id", "email"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    entry_id: Mapped[str] = mapped_column(ForeignKey("entries.id", ondelete="CASCADE"), index=True)
    email: Mapped[str] = mapped_column(String(254))
    name: Mapped[str] = mapped_column(String(100))
    color: Mapped[str] = mapped_column(String(16), default="green")
    status: Mapped[str] = mapped_column(String(10), default="pending")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
