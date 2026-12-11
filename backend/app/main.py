import asyncio
import logging

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.errors import register_error_handlers
from app.routers import auth, entries, quick_notes, taxonomy

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

app = FastAPI(
    title="Онлайн-блокнот — API личного органайзера",
    version="1.0.0",
    description="Заметки, задачи, события, категории, теги, поиск, корзина и совместный доступ.",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
)

# Keep a request's authentication and handler within the available database capacity.
database_slots = asyncio.Semaphore(12)

@app.middleware("http")
async def limit_database_concurrency(request, call_next):
    async with database_slots:
        return await call_next(request)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_methods=["*"],
    allow_headers=["*"],
)
register_error_handlers(app)

api = APIRouter(prefix="/api")
api.include_router(auth.router)
api.include_router(entries.router)
api.include_router(taxonomy.router)
api.include_router(quick_notes.router)


@api.get("/health", tags=["Служебное"])
def health() -> dict[str, str]:
    return {"status": "ok"}


app.include_router(api)
