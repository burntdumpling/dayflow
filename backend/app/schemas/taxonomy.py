from pydantic import Field, field_validator

from app.schemas.common import Schema, TagColor


class CategoryOut(Schema):
    id: str
    name: str
    color: TagColor


class CategoryCreate(Schema):
    name: str = Field(max_length=50)
    color: TagColor | None = None

    @field_validator("name")
    @classmethod
    def name_not_blank(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Название категории: от 1 до 50 символов")
        return v


class CategoryUpdate(Schema):
    name: str | None = Field(None, max_length=50)
    color: TagColor | None = None

    @field_validator("name")
    @classmethod
    def name_not_blank(cls, v: str | None) -> str | None:
        if v is not None and not v.strip():
            raise ValueError("Название не может быть пустым")
        return v.strip() if v else v


class TagOut(Schema):
    id: str
    name: str
    color: TagColor


class TagCreate(Schema):
    name: str
    color: TagColor | None = None

    @field_validator("name")
    @classmethod
    def name_valid(cls, v: str) -> str:
        import re

        v = v.strip().lower()
        if not re.fullmatch(r"[a-zа-яё0-9_-]{1,30}", v):
            raise ValueError("Тег: 1–30 символов — буквы, цифры, «_» и «-»")
        return v
