
from datetime import date
from pydantic import BaseModel, Field


class SongCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    audio_path: str = Field(min_length=1, max_length=500)

    artists: list[str] = Field(min_length=1)
    album: str | None = None
    genres: list[str] = Field(default_factory=list)
    moods: list[str] = Field(default_factory=list)
    language: str | None = None

    duration: int | None = Field(default=None, ge=0)
    artwork_path: str | None = None
    release_date: date | None = None
    track_number: int | None = Field(default=None, ge=1)

    is_explicit: bool = False
    is_published: bool = False
    description: str | None = None


class SongOut(BaseModel):
    id: int
    title: str
    artists: list[str]
    album: str | None
    genres: list[str]
    moods: list[str]
    language: str | None
    duration: int | None
    audio_path: str
    artwork_path: str | None
    release_date: date | None
    track_number: int | None
    is_explicit: bool
    is_published: bool
    description: str | None
