
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import func, or_

from database import get_db
from models import Song, Artist, Album, Genre, Mood, Language
from schemas import SongCreate, SongOut
from admin_auth import get_current_admin
from admin_models import AdminUser


router = APIRouter(prefix="/catalog", tags=["Music Catalog"])


def get_or_create(db, model, name):
    name = name.strip()

    if not name:
        return None

    item = db.query(model).filter(
        func.lower(model.name) == name.lower()
    ).first()

    if not item:
        item = model(name=name)
        db.add(item)
        db.flush()

    return item


def get_or_create_album(db, title, release_date=None, artwork_path=None):
    if not title or not title.strip():
        return None

    title = title.strip()

    album = db.query(Album).filter(
        func.lower(Album.title) == title.lower()
    ).first()

    if not album:
        album = Album(
            title=title,
            release_date=release_date,
            artwork_path=artwork_path,
        )
        db.add(album)
        db.flush()

    return album


def song_to_dict(song):
    return {
        "id": song.id,
        "title": song.title,
        "artists": [artist.name for artist in song.artists],
        "album": song.album.title if song.album else None,
        "genres": [genre.name for genre in song.genres],
        "moods": [mood.name for mood in song.moods],
        "language": song.language.name if song.language else None,
        "duration": song.duration,
        "audio_path": song.audio_path,
        "artwork_path": song.artwork_path,
        "release_date": song.release_date,
        "track_number": song.track_number,
        "is_explicit": song.is_explicit,
        "is_published": song.is_published,
        "description": song.description,
    }


def apply_song_metadata(db, song, data):
    song.title = data.title.strip()
    song.audio_path = data.audio_path
    song.duration = data.duration
    song.artwork_path = data.artwork_path
    song.release_date = data.release_date
    song.track_number = data.track_number
    song.is_explicit = data.is_explicit
    song.is_published = data.is_published
    song.description = data.description

    song.artists.clear()
    song.genres.clear()
    song.moods.clear()

    for name in data.artists:
        artist = get_or_create(db, Artist, name)
        if artist and artist not in song.artists:
            song.artists.append(artist)

    for name in data.genres:
        genre = get_or_create(db, Genre, name)
        if genre and genre not in song.genres:
            song.genres.append(genre)

    for name in data.moods:
        mood = get_or_create(db, Mood, name)
        if mood and mood not in song.moods:
            song.moods.append(mood)

    song.language = (
        get_or_create(db, Language, data.language)
        if data.language else None
    )

    song.album = get_or_create_album(
        db,
        data.album,
        data.release_date,
        data.artwork_path,
    )


# --------------------------------------------------
# ADMIN: ADD SONG
# --------------------------------------------------

@router.post("/songs", response_model=SongOut)
def add_song(
    data: SongCreate,
    db: Session = Depends(get_db),
    admin: AdminUser = Depends(get_current_admin),
):
    try:
        song = Song(
            title=data.title.strip(),
            audio_path=data.audio_path,
            duration=data.duration,
            artwork_path=data.artwork_path,
            release_date=data.release_date,
            track_number=data.track_number,
            is_explicit=data.is_explicit,
            is_published=data.is_published,
            description=data.description,
        )

        for name in data.artists:
            artist = get_or_create(db, Artist, name)
            if artist and artist not in song.artists:
                song.artists.append(artist)

        for name in data.genres:
            genre = get_or_create(db, Genre, name)
            if genre and genre not in song.genres:
                song.genres.append(genre)

        for name in data.moods:
            mood = get_or_create(db, Mood, name)
            if mood and mood not in song.moods:
                song.moods.append(mood)

        if data.language:
            song.language = get_or_create(db, Language, data.language)

        song.album = get_or_create_album(
            db,
            data.album,
            data.release_date,
            data.artwork_path,
        )

        db.add(song)
        db.commit()
        db.refresh(song)

        return song_to_dict(song)

    except Exception:
        db.rollback()
        raise


# --------------------------------------------------
# ADMIN: VIEW ALL SONGS, INCLUDING UNPUBLISHED
# --------------------------------------------------

@router.get("/admin/songs", response_model=list[SongOut])
def get_all_songs_for_admin(
    db: Session = Depends(get_db),
    admin: AdminUser = Depends(get_current_admin),
):
    songs = db.query(Song).order_by(Song.id.desc()).all()
    return [song_to_dict(song) for song in songs]


# --------------------------------------------------
# ADMIN: EDIT SONG METADATA
# --------------------------------------------------

@router.put("/songs/{song_id}", response_model=SongOut)
def update_song(
    song_id: int,
    data: SongCreate,
    db: Session = Depends(get_db),
    admin: AdminUser = Depends(get_current_admin),
):
    song = db.query(Song).filter(Song.id == song_id).first()

    if not song:
        raise HTTPException(status_code=404, detail="Song not found")

    try:
        apply_song_metadata(db, song, data)
        db.commit()
        db.refresh(song)

        return song_to_dict(song)

    except Exception:
        db.rollback()
        raise


# --------------------------------------------------
# ADMIN: DELETE SONG
# --------------------------------------------------

@router.delete("/songs/{song_id}")
def delete_song(
    song_id: int,
    db: Session = Depends(get_db),
    admin: AdminUser = Depends(get_current_admin),
):
    song = db.query(Song).filter(Song.id == song_id).first()

    if not song:
        raise HTTPException(status_code=404, detail="Song not found")

    try:
        song.artists.clear()
        song.genres.clear()
        song.moods.clear()

        db.delete(song)
        db.commit()

        return {
            "message": "Song deleted successfully",
            "song_id": song_id,
        }

    except Exception:
        db.rollback()
        raise


# --------------------------------------------------
# PUBLIC: VIEW PUBLISHED SONGS ONLY
# --------------------------------------------------

@router.get("/songs", response_model=list[SongOut])
def get_songs(
    search: str | None = None,
    artist: str | None = None,
    genre: str | None = None,
    mood: str | None = None,
    language: str | None = None,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    query = db.query(Song).filter(
        Song.is_published.is_(True)
    )

    if search:
        pattern = f"%{search.strip()}%"
        query = query.outerjoin(Song.artists).filter(
            or_(
                Song.title.ilike(pattern),
                Artist.name.ilike(pattern)
            )
        )

    if artist:
        query = query.join(Song.artists).filter(
            Artist.name.ilike(f"%{artist.strip()}%")
        )

    if genre:
        query = query.join(Song.genres).filter(
            Genre.name.ilike(f"%{genre.strip()}%")
        )

    if mood:
        query = query.join(Song.moods).filter(
            Mood.name.ilike(f"%{mood.strip()}%")
        )

    if language:
        query = query.join(Song.language).filter(
            Language.name.ilike(f"%{language.strip()}%")
        )

    songs = query.distinct().order_by(
        Song.id.desc()
    ).offset(offset).limit(limit).all()

    return [song_to_dict(song) for song in songs]


# --------------------------------------------------
# PUBLIC: VIEW ONE PUBLISHED SONG
# --------------------------------------------------

@router.get("/songs/{song_id}", response_model=SongOut)
def get_song(
    song_id: int,
    db: Session = Depends(get_db),
):
    song = db.query(Song).filter(
        Song.id == song_id,
        Song.is_published.is_(True)
    ).first()

    if not song:
        raise HTTPException(
            status_code=404,
            detail="Song not found"
        )

    return song_to_dict(song)


# --------------------------------------------------
# PUBLIC: CATALOG FILTER OPTIONS
# --------------------------------------------------

@router.get("/options")
def get_catalog_options(db: Session = Depends(get_db)):
    return {
        "artists": [
            item.name for item in db.query(Artist).order_by(Artist.name).all()
        ],
        "genres": [
            item.name for item in db.query(Genre).order_by(Genre.name).all()
        ],
        "moods": [
            item.name for item in db.query(Mood).order_by(Mood.name).all()
        ],
        "languages": [
            item.name for item in db.query(Language).order_by(Language.name).all()
        ],
        "albums": [
            item.title for item in db.query(Album).order_by(Album.title).all()
        ],
    }
