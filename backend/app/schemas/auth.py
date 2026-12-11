import re

from pydantic import Field, field_validator

from app.schemas.common import CalendarView, Email, Schema, TagColor


def validate_password(value: str) -> str:
    if not 8 <= len(value) <= 64:
        raise ValueError("Пароль должен содержать от 8 до 64 символов")
    if not re.search(r"[A-Za-zА-Яа-яЁё]", value):
        raise ValueError("Пароль должен содержать хотя бы одну букву")
    if not re.search(r"\d", value):
        raise ValueError("Пароль должен содержать хотя бы одну цифру")
    return value


class UserOut(Schema):
    id: str
    email: str
    name: str
    initials: str
    color: TagColor
    email_verified: bool


class LoginIn(Schema):
    email: str
    password: str
    remember: bool = False


class AuthOut(Schema):
    token: str
    user: UserOut


class RegisterIn(Schema):
    email: Email
    password: str

    _password = field_validator("password")(validate_password)


class EmailIn(Schema):
    email: str


class TokenIn(Schema):
    token: str


class ResetConfirmIn(Schema):
    token: str
    new_password: str

    _password = field_validator("new_password")(validate_password)


class ChangePasswordIn(Schema):
    current_password: str
    new_password: str

    _password = field_validator("new_password")(validate_password)


class ChangeEmailIn(Schema):
    email: Email
    password: str


class DeleteAccountIn(Schema):
    password: str


class ProfileIn(Schema):
    name: str = Field(min_length=1, max_length=100)


class SettingsOut(Schema):
    calendar_view: CalendarView


class SettingsIn(Schema):
    calendar_view: CalendarView | None = None
