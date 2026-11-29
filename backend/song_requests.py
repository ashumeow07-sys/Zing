
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import Column, DateTime, Integer, String
from sqlalchemy.orm import Session

from database import Base, get_db
from admin_auth import get_current_admin
from admin_models import AdminUser

from datetime import datetime
from zoneinfo import ZoneInfo

IST = ZoneInfo("Asia/Kolkata")


class SongRequest(Base):
    __tablename__ = "song_requests"

    id = Column(Integer, primary_key=True, index=True)
    song_title = Column(String(200), nullable=False)
    artist_name = Column(String(200), nullable=False)
    status = Column(String(30), nullable=False, default="Pending")
    created_at = Column(
    DateTime(timezone=True),
    nullable=False,
    default=lambda: datetime.now(IST)
)


class SongRequestCreate(BaseModel):
    song_title: str = Field(min_length=1, max_length=200)
    artist_name: str = Field(min_length=1, max_length=200)


class SongRequestStatusUpdate(BaseModel):
    status: Literal["Pending", "Done"]


router = APIRouter(prefix="/song-requests", tags=["Song Requests"])


@router.post("/")
def create_song_request(data: SongRequestCreate, db: Session = Depends(get_db)):
    song_title = data.song_title.strip()
    artist_name = data.artist_name.strip()

    if not song_title or not artist_name:
        raise HTTPException(
            status_code=422,
            detail="Song title and artist name are required."
        )

    if len(song_title) > 200 or len(artist_name) > 200:
        raise HTTPException(
            status_code=422,
            detail="Song title and artist name must be 200 characters or less."
        )

    request = SongRequest(
        song_title=song_title,
        artist_name=artist_name,
        status="Pending"
    )

    try:
        db.add(request)
        db.commit()
        db.refresh(request)

        return {
            "message": "Song request submitted successfully.",
            "request": {
                "id": request.id,
                "song_title": request.song_title,
                "artist_name": request.artist_name,
                "status": request.status,
                "created_at": request.created_at.isoformat()
            }
        }
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not save your song request."
        )


@router.get("/admin")
def get_song_requests(
    db: Session = Depends(get_db),
    admin: AdminUser = Depends(get_current_admin)
):
    requests = (
        db.query(SongRequest)
        .order_by(SongRequest.created_at.desc())
        .all()
    )

    return [
        {
            "id": request.id,
            "song_title": request.song_title,
            "artist_name": request.artist_name,
            "status": request.status,
            "created_at": request.created_at.isoformat()
        }
        for request in requests
    ]


@router.patch("/{request_id}/status")
def update_song_request_status(
    request_id: int,
    data: SongRequestStatusUpdate,
    db: Session = Depends(get_db),
    admin: AdminUser = Depends(get_current_admin)
):
    request = (
        db.query(SongRequest)
        .filter(SongRequest.id == request_id)
        .first()
    )

    if not request:
        raise HTTPException(
            status_code=404,
            detail="Song request not found."
        )

    request.status = data.status

    try:
        db.commit()
        db.refresh(request)

        return {
            "message": "Song request status updated successfully.",
            "request": {
                "id": request.id,
                "song_title": request.song_title,
                "artist_name": request.artist_name,
                "status": request.status,
                "created_at": request.created_at.isoformat()
            }
        }
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not update song request status."
        )
