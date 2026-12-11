from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import conflict, not_found
from app.models import Category, Tag, User
from app.schemas.common import color_for


def list_categories(db: Session, user: User) -> list[Category]:
    return list(db.scalars(select(Category).where(Category.user_id == user.id).order_by(Category.created_at, Category.name)))


def get_category(db: Session, user: User, category_id: str) -> Category:
    category = db.scalar(select(Category).where(Category.id == category_id, Category.user_id == user.id))
    if category is None:
        raise not_found("Категория не найдена")
    return category


def _category_name_taken(db: Session, user: User, name: str, except_id: str | None = None) -> bool:
    query = select(Category.id).where(Category.user_id == user.id, func.lower(Category.name) == name.lower())
    if except_id:
        query = query.where(Category.id != except_id)
    return db.scalar(query) is not None


def create_category(db: Session, user: User, name: str, color: str | None) -> Category:
    if _category_name_taken(db, user, name):
        raise conflict("Такая категория уже есть")
    category = Category(user_id=user.id, name=name, color=color or color_for(name))
    db.add(category)
    db.commit()
    return category


def update_category(db: Session, user: User, category_id: str, name: str | None, color: str | None) -> Category:
    category = get_category(db, user, category_id)
    if name is not None and name != category.name:
        if _category_name_taken(db, user, name, except_id=category.id):
            raise conflict("Такая категория уже есть")
        category.name = name
    if color is not None:
        category.color = color
    db.commit()
    return category


def delete_category(db: Session, user: User, category_id: str) -> None:
    # Записи остаются: внешний ключ entries.category_id объявлен с ON DELETE SET NULL.
    db.delete(get_category(db, user, category_id))
    db.commit()


def list_tags(db: Session, user: User) -> list[Tag]:
    return list(db.scalars(select(Tag).where(Tag.user_id == user.id).order_by(Tag.created_at, Tag.name)))


def create_tag(db: Session, user: User, name: str, color: str | None) -> Tag:
    if db.scalar(select(Tag.id).where(Tag.user_id == user.id, Tag.name == name)):
        raise conflict("Такой тег уже есть")
    tag = Tag(user_id=user.id, name=name, color=color or color_for(name))
    db.add(tag)
    db.commit()
    return tag


def delete_tag(db: Session, user: User, tag_id: str) -> None:
    tag = db.scalar(select(Tag).where(Tag.id == tag_id, Tag.user_id == user.id))
    if tag is None:
        raise not_found("Тег не найден")
    db.delete(tag)
    db.commit()
