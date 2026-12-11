from datetime import datetime

from sqlalchemy import Boolean, DateTime, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, new_id, utcnow


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    name: Mapped[str] = mapped_column(String(100))
    color: Mapped[str] = mapped_column(String(16), default="gray")
    email_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    calendar_view: Mapped[str] = mapped_column(String(8), default="week")
    # Увеличивается при смене пароля — все ранее выданные токены перестают действовать.
    token_version: Mapped[int] = mapped_column(Integer, default=0)
    failed_logins: Mapped[int] = mapped_column(Integer, default=0)
    locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    @property
    def initials(self) -> str:
        parts = self.name.split()
        letters = (parts[0][:1] + parts[1][:1]) if len(parts) > 1 else self.name[:2]
        return letters.upper() or "?"
