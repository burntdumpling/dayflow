"""Единый формат ошибок API: `{"detail": "текст"}` — его ждёт frontend."""

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError
from starlette.exceptions import HTTPException as StarletteHTTPException


class AppError(Exception):
    def __init__(self, status_code: int, detail: str) -> None:
        self.status_code = status_code
        self.detail = detail
        super().__init__(detail)


def not_found(what: str = "Запись не найдена") -> AppError:
    return AppError(404, what)


def forbidden(detail: str = "Недостаточно прав для этого действия") -> AppError:
    return AppError(403, detail)


def bad_request(detail: str) -> AppError:
    return AppError(422, detail)


def conflict(detail: str) -> AppError:
    return AppError(409, detail)


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def app_error_handler(_: Request, exc: AppError) -> JSONResponse:
        return JSONResponse({"detail": exc.detail}, status_code=exc.status_code)

    @app.exception_handler(StarletteHTTPException)
    async def http_error_handler(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        detail = exc.detail if isinstance(exc.detail, str) else "Ошибка запроса"
        if exc.status_code == 404 and detail == "Not Found":
            detail = "Ресурс не найден"
        return JSONResponse({"detail": detail}, status_code=exc.status_code, headers=exc.headers)

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
        errors = [
            {"field": ".".join(str(p) for p in e["loc"] if p != "body"), "message": e["msg"].removeprefix("Value error, ")}
            for e in exc.errors()
        ]
        first = errors[0] if errors else {"field": "", "message": "Некорректные данные"}
        # Сообщения собственных валидаторов уже написаны по-русски и понятны без имени поля.
        custom = any(e["type"] == "value_error" for e in exc.errors()[:1])
        detail = first["message"] if custom or not first["field"] else f"Поле «{first['field']}»: {first['message']}"
        return JSONResponse({"detail": detail, "errors": errors}, status_code=422)

    @app.exception_handler(IntegrityError)
    async def integrity_error_handler(_: Request, exc: IntegrityError) -> JSONResponse:
        return JSONResponse({"detail": "Запись с такими данными уже существует"}, status_code=409)
