from fastapi import APIRouter, BackgroundTasks, Response

from app.deps import CurrentUser, DbSession
from app.schemas.auth import (
    AuthOut, ChangeEmailIn, ChangePasswordIn, DeleteAccountIn, EmailIn, LoginIn, ProfileIn, RegisterIn, ResetConfirmIn,
    SettingsIn, SettingsOut, TokenIn, UserOut,
)
from app.schemas.common import Schema
from app.core.config import settings
from app.services import auth as service
from app.services.export import build_archive

router = APIRouter(tags=["Пользователи"])


class RegisteredOut(Schema):
    email: str
    token: str | None = None
    user: UserOut | None = None


@router.post("/auth/register", response_model=RegisteredOut, status_code=201, summary="Регистрация")
def register(data: RegisterIn, db: DbSession, background: BackgroundTasks):
    user = service.register(db, data.email, data.password, background)
    if settings.require_email_verification and not user.email_verified:
        return RegisteredOut(email=user.email)
    auth = service.auth_out(user)
    return RegisteredOut(email=user.email, token=auth.token, user=auth.user)


@router.post("/auth/login", response_model=AuthOut, summary="Вход: выдаёт JWT")
def login(data: LoginIn, db: DbSession):
    return service.login(db, data.email, data.password, data.remember)


@router.post("/auth/logout", status_code=204, summary="Выход (токен удаляется на клиенте)")
def logout() -> Response:
    return Response(status_code=204)


@router.post("/auth/resend-confirmation", status_code=204, summary="Повторить письмо с подтверждением")
def resend_confirmation(data: EmailIn, db: DbSession, background: BackgroundTasks) -> Response:
    service.resend_confirmation(db, data.email, background)
    return Response(status_code=204)


@router.post("/auth/confirm-email", response_model=UserOut, summary="Подтвердить почту по токену из письма")
def confirm_email(data: TokenIn, db: DbSession):
    return service.confirm_email(db, data.token)


@router.post("/auth/password-reset", status_code=204, summary="Запросить ссылку для сброса пароля")
def request_password_reset(data: EmailIn, db: DbSession, background: BackgroundTasks) -> Response:
    service.request_password_reset(db, data.email, background)
    return Response(status_code=204)


@router.post("/auth/password-reset/confirm", status_code=204, summary="Задать новый пароль по токену из письма")
def reset_password(data: ResetConfirmIn, db: DbSession) -> Response:
    service.reset_password(db, data.token, data.new_password)
    return Response(status_code=204)


@router.get("/auth/me", response_model=UserOut, summary="Текущий пользователь")
def me(user: CurrentUser):
    return user


@router.patch("/auth/me", response_model=UserOut, summary="Изменить имя")
def update_profile(data: ProfileIn, user: CurrentUser, db: DbSession):
    user.name = data.name.strip()
    db.commit()
    return user


@router.post("/auth/change-password", response_model=AuthOut, summary="Сменить пароль (прежние токены отзываются)")
def change_password(data: ChangePasswordIn, user: CurrentUser, db: DbSession):
    return service.change_password(db, user, data.current_password, data.new_password)


@router.post("/auth/change-email", response_model=UserOut, summary="Сменить адрес почты")
def change_email(data: ChangeEmailIn, user: CurrentUser, db: DbSession, background: BackgroundTasks):
    return service.change_email(db, user, data.email, data.password, background)


@router.post("/auth/delete-account", status_code=204, summary="Удалить аккаунт со всеми данными")
def delete_account(data: DeleteAccountIn, user: CurrentUser, db: DbSession) -> Response:
    service.delete_account(db, user, data.password)
    return Response(status_code=204)


@router.get("/settings", response_model=SettingsOut, summary="Настройки интерфейса")
def get_settings(user: CurrentUser):
    return user


@router.patch("/settings", response_model=SettingsOut)
def update_settings(data: SettingsIn, user: CurrentUser, db: DbSession):
    if data.calendar_view:
        user.calendar_view = data.calendar_view
        db.commit()
    return user


@router.get("/export", summary="Все данные пользователя одним ZIP-архивом")
def export(user: CurrentUser, db: DbSession) -> Response:
    return Response(
        build_archive(db, user), media_type="application/zip",
        headers={"Content-Disposition": 'attachment; filename="organizer-export.zip"'},
    )
