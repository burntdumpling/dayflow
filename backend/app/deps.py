from typing import Annotated

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.security import decode_token
from app.db.session import get_db
from app.models import User

_bearer = HTTPBearer(auto_error=False)

DbSession = Annotated[Session, Depends(get_db, scope="function")]


def get_current_user(db: DbSession, credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)]) -> User:
    unauthorized = AppError(401, "Требуется вход в систему")
    if credentials is None:
        raise unauthorized
    payload = decode_token(credentials.credentials, "access")
    if payload is None:
        raise unauthorized
    user = db.get(User, payload.get("sub"))
    if user is None or user.token_version != payload.get("ver"):
        raise unauthorized
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]
