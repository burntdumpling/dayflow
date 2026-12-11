from fastapi import APIRouter, BackgroundTasks, Response

from app.deps import CurrentUser, DbSession
from app.schemas.entry import AnyEntryOut
from app.schemas.quick_note import ConvertIn, QuickNoteCreate, QuickNoteOut, QuickNoteUpdate
from app.services import quick_notes as service

router = APIRouter(prefix="/quick-notes", tags=["Быстрые заметки"])


@router.get("", response_model=list[QuickNoteOut])
def list_quick_notes(user: CurrentUser, db: DbSession):
    return service.list_quick_notes(db, user)


@router.post("", response_model=QuickNoteOut, status_code=201)
def create_quick_note(data: QuickNoteCreate, user: CurrentUser, db: DbSession):
    return service.create_quick_note(db, user, data.text)


@router.patch("/{note_id}", response_model=QuickNoteOut)
def update_quick_note(note_id: str, data: QuickNoteUpdate, user: CurrentUser, db: DbSession):
    return service.update_quick_note(db, user, note_id, data.model_dump(exclude_unset=True))


@router.delete("/{note_id}", status_code=204)
def delete_quick_note(note_id: str, user: CurrentUser, db: DbSession) -> Response:
    service.delete_quick_note(db, user, note_id)
    return Response(status_code=204)


@router.post("/{note_id}/convert", response_model=AnyEntryOut, status_code=201, summary="Превратить в задачу, заметку или событие")
def convert(note_id: str, data: ConvertIn, user: CurrentUser, db: DbSession, background: BackgroundTasks):
    return service.convert(db, user, note_id, data.type, background)
