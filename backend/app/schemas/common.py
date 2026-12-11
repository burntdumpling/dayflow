from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, StringConstraints
from pydantic.alias_generators import to_camel


class Schema(BaseModel):
    """Базовая схема: snake_case в Python, camelCase в JSON — как в интерфейсах TypeScript frontend."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, from_attributes=True)


TagColor = Literal["gray", "brown", "orange", "yellow", "green", "blue", "purple", "pink", "red"]
EntryType = Literal["note", "task", "event"]
EntryStatus = Literal["active", "archived", "trashed"]
Permission = Literal["view", "edit"]
Priority = Literal["high", "medium", "low"]
ParticipantStatus = Literal["organizer", "accepted", "pending", "declined"]
CalendarView = Literal["day", "week", "month"]
Access = Literal["owner", "edit", "view"]

TimeStr = Annotated[str, StringConstraints(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")]
Email = Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, max_length=254, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")]

PALETTE: list[str] = ["blue", "green", "orange", "purple", "pink", "yellow", "brown", "red"]


def color_for(text: str) -> str:
    """Стабильный цвет по строке — тот же алгоритм, что был в прототипе."""
    h = 0
    for ch in text:
        h = (h * 31 + ord(ch)) & 0xFFFFFFFF
    return PALETTE[h % len(PALETTE)]
