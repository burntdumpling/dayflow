from datetime import timedelta

from fastapi import BackgroundTasks
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import AppError, bad_request, conflict
from app.core.mail import send_mail
from app.core.security import create_token, decode_token, hash_password, needs_rehash, verify_password
from app.db.base import utcnow
from app.models import Category, Tag, User
from app.schemas.auth import AuthOut, UserOut
from app.schemas.common import color_for

DEFAULT_CATEGORIES = [("Учёба", "blue"), ("Работа", "purple"), ("Личное", "green")]
DEFAULT_TAGS = [("идеи", "yellow"), ("todo", "green")]


def find_user(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(User.email == email.strip().lower()))


def issue_token(user: User, remember: bool = False) -> str:
    lifetime = timedelta(days=settings.remember_token_days) if remember else timedelta(minutes=settings.access_token_minutes)
    return create_token(user.id, "access", lifetime, ver=user.token_version)


def auth_out(user: User, remember: bool = False) -> AuthOut:
    return AuthOut(token=issue_token(user, remember), user=UserOut.model_validate(user))


def _send_confirmation(user: User, background: BackgroundTasks) -> None:
    token = create_token(user.id, "confirm", timedelta(hours=24), email=user.email)
    link = f"{settings.frontend_url}/confirm-email?token={token}"
    background.add_task(
        send_mail,
        user.email,
        "Подтвердите почту — Онлайн-блокнот",
        f"Здравствуйте!\n\nЧтобы подтвердить адрес {user.email}, перейдите по ссылке:\n{link}\n\nСсылка действует 24 часа.",
    )


def create_user(db: Session, email: str, password: str, *, verified: bool = False) -> User:
    """Создаёт пользователя со стартовым набором категорий и тегов."""
    name = email.split("@")[0]
    user = User(email=email, password_hash=hash_password(password), name=name, color=color_for(email), email_verified=verified)
    db.add(user)
    db.flush()
    db.add_all(Category(user_id=user.id, name=n, color=c) for n, c in DEFAULT_CATEGORIES)
    db.add_all(Tag(user_id=user.id, name=n, color=c) for n, c in DEFAULT_TAGS)
    return user


def register(db: Session, email: str, password: str, background: BackgroundTasks) -> User:
    if find_user(db, email):
        raise conflict("Пользователь с таким адресом уже зарегистрирован")
    user = create_user(db, email, password)
    db.commit()
    _send_confirmation(user, background)
    return user


def resend_confirmation(db: Session, email: str, background: BackgroundTasks) -> None:
    user = find_user(db, email)
    if user and not user.email_verified:
        _send_confirmation(user, background)


def confirm_email(db: Session, token: str) -> User:
    payload = decode_token(token, "confirm")
    user = db.get(User, payload["sub"]) if payload else None
    if user is None or payload is None or payload.get("email") != user.email:
        raise bad_request("Ссылка подтверждения недействительна или устарела")
    user.email_verified = True
    db.commit()
    return user


def login(db: Session, email: str, password: str, remember: bool) -> AuthOut:
    invalid = AppError(401, "Неверный адрес почты или пароль")
    user = find_user(db, email)
    if user is None:
        # Выравниваем время ответа, чтобы по нему нельзя было узнать, есть ли такой адрес.
        hash_password(password)
        raise invalid
    now = utcnow()
    if user.locked_until and user.locked_until > now:
        minutes = max(1, round((user.locked_until - now).total_seconds() / 60))
        raise AppError(423, f"Слишком много неудачных попыток. Вход заблокирован, повторите через {minutes} мин.")
    if not verify_password(password, user.password_hash):
        user.failed_logins += 1
        if user.failed_logins >= settings.max_failed_logins:
            user.failed_logins = 0
            user.locked_until = now + timedelta(minutes=settings.lockout_minutes)
        db.commit()
        raise invalid
    if settings.require_email_verification and not user.email_verified:
        raise AppError(403, "Подтвердите адрес электронной почты — ссылка отправлена в письме")
    user.failed_logins = 0
    user.locked_until = None
    if needs_rehash(user.password_hash):
        user.password_hash = hash_password(password)
    db.commit()
    return auth_out(user, remember)


def request_password_reset(db: Session, email: str, background: BackgroundTasks) -> None:
    user = find_user(db, email)
    if user is None:
        return  # не раскрываем, зарегистрирован ли адрес
    token = create_token(user.id, "reset", timedelta(hours=1), ver=user.token_version)
    link = f"{settings.frontend_url}/reset-password?token={token}"
    background.add_task(
        send_mail,
        user.email,
        "Сброс пароля — Онлайн-блокнот",
        f"Здравствуйте!\n\nЧтобы задать новый пароль, перейдите по ссылке:\n{link}\n\nСсылка действует 1 час. Если вы не запрашивали сброс, просто проигнорируйте письмо.",
    )


def _set_password(user: User, password: str) -> None:
    user.password_hash = hash_password(password)
    user.token_version += 1
    user.failed_logins = 0
    user.locked_until = None


def reset_password(db: Session, token: str, new_password: str) -> None:
    payload = decode_token(token, "reset")
    user = db.get(User, payload["sub"]) if payload else None
    if user is None or payload is None or payload.get("ver") != user.token_version:
        raise bad_request("Ссылка для сброса пароля недействительна или устарела")
    _set_password(user, new_password)
    db.commit()


def _require_password(user: User, password: str) -> None:
    if not verify_password(password, user.password_hash):
        raise AppError(403, "Неверный текущий пароль")


def change_password(db: Session, user: User, current: str, new_password: str) -> AuthOut:
    _require_password(user, current)
    _set_password(user, new_password)
    db.commit()
    return auth_out(user, remember=True)


def change_email(db: Session, user: User, email: str, password: str, background: BackgroundTasks) -> User:
    _require_password(user, password)
    if email == user.email:
        return user
    if find_user(db, email):
        raise conflict("Пользователь с таким адресом уже зарегистрирован")
    user.email = email
    user.email_verified = False
    db.commit()
    _send_confirmation(user, background)
    return user


def delete_account(db: Session, user: User, password: str) -> None:
    _require_password(user, password)
    db.delete(user)
    db.commit()
