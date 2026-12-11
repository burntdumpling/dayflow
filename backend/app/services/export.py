"""Экспорт всех данных пользователя одним ZIP-архивом."""

import io
import json
import re
import zipfile

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Entry, User
from app.schemas.quick_note import QuickNoteOut
from app.schemas.taxonomy import CategoryOut, TagOut
from app.services import entries as entries_service
from app.services import quick_notes as quick_notes_service
from app.services import taxonomy as taxonomy_service


def _dump(items: list) -> str:
    return json.dumps([i.model_dump(mode="json", by_alias=True) for i in items], ensure_ascii=False, indent=2)


def build_archive(db: Session, user: User) -> bytes:
    entries = [entries_service.serialize(e) for e in db.scalars(select(Entry).where(Entry.user_id == user.id).order_by(Entry.created_at)).unique()]
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        for kind, name in (("note", "notes"), ("task", "tasks"), ("event", "events")):
            archive.writestr(f"{name}.json", _dump([e for e in entries if e.type == kind]))
        archive.writestr("categories.json", _dump([CategoryOut.model_validate(c) for c in taxonomy_service.list_categories(db, user)]))
        archive.writestr("tags.json", _dump([TagOut.model_validate(t) for t in taxonomy_service.list_tags(db, user)]))
        archive.writestr("quick-notes.json", _dump([QuickNoteOut.model_validate(q) for q in quick_notes_service.list_quick_notes(db, user)]))
        for note in (e for e in entries if e.type == "note"):
            title = note.title or "Untitled"
            safe = re.sub(r"[^\w\- ]+", "_", title).strip()[:60] or "note"
            page = f'<!doctype html><html lang="ru"><meta charset="utf-8"><title>{title}</title><h1>{title}</h1>{note.content}</html>'
            archive.writestr(f"notes/{safe}-{note.id[:6]}.html", page)
    return buffer.getvalue()
