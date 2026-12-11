import datetime as dt

from pydantic import Field, field_validator

from app.schemas.common import EntryType, Schema


class QuickNoteOut(Schema):
    id: str
    text: str
    created_at: dt.datetime
    category_id: str | None
    tag_id: str | None
    date: dt.date | None


class QuickNoteCreate(Schema):
    text: str = Field(max_length=200)

    @field_validator("text")
    @classmethod
    def text_not_blank(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Введите текст заметки")
        return v


class QuickNoteUpdate(Schema):
    text: str | None = Field(None, min_length=1, max_length=200)
    category_id: str | None = None
    tag_id: str | None = None
    date: dt.date | None = None


class ConvertIn(Schema):
    type: EntryType
