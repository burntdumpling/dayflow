from typing import Any

from fastapi import BackgroundTasks
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import bad_request, not_found
from app.models import Category, QuickNote, Tag, User
from app.services import entries as entries_service


def list_quick_notes(db: Session, user: User) -> list[QuickNote]:
    return list(db.scalars(select(QuickNote).where(QuickNote.user_id == user.id).order_by(QuickNote.created_at.desc())))


def get_quick_note(db: Session, user: User, note_id: str) -> QuickNote:
    item = db.scalar(select(QuickNote).where(QuickNote.id == note_id, QuickNote.user_id == user.id))
    if item is None:
        raise not_found()
    return item


def create_quick_note(db: Session, user: User, text: str) -> QuickNote:
    item = QuickNote(user_id=user.id, text=text)
    db.add(item)
    db.commit()
    return item


def update_quick_note(db: Session, user: User, note_id: str, data: dict[str, Any]) -> QuickNote:
    item = get_quick_note(db, user, note_id)
    if data.get("category_id") and not db.scalar(select(Category.id).where(Category.id == data["category_id"], Category.user_id == user.id)):
        raise bad_request("Категория не найдена")
    if data.get("tag_id") and not db.scalar(select(Tag.id).where(Tag.id == data["tag_id"], Tag.user_id == user.id)):
        raise bad_request("Тег не найден")
    for key, value in data.items():
        if key == "text" and not value:
            continue
        setattr(item, key, value or None if key != "text" else value)
    db.commit()
    return item


def delete_quick_note(db: Session, user: User, note_id: str) -> None:
    db.delete(get_quick_note(db, user, note_id))
    db.commit()


def convert(db: Session, user: User, note_id: str, type_: str, background: BackgroundTasks) -> entries_service.EntryOutAny:
    """Превращает быструю заметку в задачу, заметку или событие и убирает её из «входящих»."""
    item = get_quick_note(db, user, note_id)
    if type_ == "event" and item.date is None:
        raise bad_request("Чтобы сделать событие, укажите дату")
    data: dict[str, Any] = {"title": item.text, "category_id": item.category_id, "tag_ids": [item.tag_id] if item.tag_id else []}
    if type_ == "task":
        data["due_date"] = item.date
    elif type_ == "event":
        data["date"] = item.date
    db.delete(item)
    # create_entry фиксирует транзакцию: удаление заметки и создание записи происходят атомарно.
    return entries_service.create_entry(db, user, type_, data, background)
