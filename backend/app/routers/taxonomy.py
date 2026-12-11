from fastapi import APIRouter, Response

from app.deps import CurrentUser, DbSession
from app.schemas.taxonomy import CategoryCreate, CategoryOut, CategoryUpdate, TagCreate, TagOut
from app.services import taxonomy as service

router = APIRouter(tags=["Категории и теги"])


@router.get("/categories", response_model=list[CategoryOut])
def list_categories(user: CurrentUser, db: DbSession):
    return service.list_categories(db, user)


@router.post("/categories", response_model=CategoryOut, status_code=201)
def create_category(data: CategoryCreate, user: CurrentUser, db: DbSession):
    return service.create_category(db, user, data.name, data.color)


@router.patch("/categories/{category_id}", response_model=CategoryOut)
def update_category(category_id: str, data: CategoryUpdate, user: CurrentUser, db: DbSession):
    return service.update_category(db, user, category_id, data.name, data.color)


@router.delete("/categories/{category_id}", status_code=204, summary="Удалить категорию (записи остаются без категории)")
def delete_category(category_id: str, user: CurrentUser, db: DbSession) -> Response:
    service.delete_category(db, user, category_id)
    return Response(status_code=204)


@router.get("/tags", response_model=list[TagOut])
def list_tags(user: CurrentUser, db: DbSession):
    return service.list_tags(db, user)


@router.post("/tags", response_model=TagOut, status_code=201)
def create_tag(data: TagCreate, user: CurrentUser, db: DbSession):
    return service.create_tag(db, user, data.name, data.color)


@router.delete("/tags/{tag_id}", status_code=204, summary="Удалить тег (метка снимается с записей)")
def delete_tag(tag_id: str, user: CurrentUser, db: DbSession) -> Response:
    service.delete_tag(db, user, tag_id)
    return Response(status_code=204)
