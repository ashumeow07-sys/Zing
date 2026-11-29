
from sqlalchemy import (
    Column,
    Integer,
    String,
    Boolean,
    ForeignKey,
    Table,
    Date,
    Text
)
from sqlalchemy.orm import relationship

from database import Base


# Many-to-many relationships
song_artists = Table(
    "song_artists",
    Base.metadata,
    Column("song_id", Integer, ForeignKey("songs.id")),
    Column("artist_id", Integer, ForeignKey("artists.id"))
)

song_genres = Table(
    "song_genres",
    Base.metadata,
    Column("song_id", Integer, ForeignKey("songs.id")),
    Column("genre_id", Integer, ForeignKey("genres.id"))
)

song_moods = Table(
    "song_moods",
    Base.metadata,
    Column("song_id", Integer, ForeignKey("songs.id")),
    Column("mood_id", Integer, ForeignKey("moods.id"))
)


class Artist(Base):
    __tablename__ = "artists"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), unique=True, nullable=False)

    songs = relationship(
        "Song",
        secondary=song_artists,
        back_populates="artists"
    )


class Album(Base):
    __tablename__ = "albums"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    release_date = Column(Date, nullable=True)
    artwork_path = Column(String(500), nullable=True)

    songs = relationship("Song", back_populates="album")


class Genre(Base):
    __tablename__ = "genres"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, nullable=False)

    songs = relationship(
        "Song",
        secondary=song_genres,
        back_populates="genres"
    )


class Mood(Base):
    __tablename__ = "moods"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, nullable=False)

    songs = relationship(
        "Song",
        secondary=song_moods,
        back_populates="moods"
    )


class Language(Base):
    __tablename__ = "languages"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, nullable=False)


class Song(Base):
    __tablename__ = "songs"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)

    album_id = Column(Integer, ForeignKey("albums.id"), nullable=True)
    language_id = Column(Integer, ForeignKey("languages.id"), nullable=True)

    duration = Column(Integer, nullable=True)
    audio_path = Column(String(500), nullable=False)
    artwork_path = Column(String(500), nullable=True)

    release_date = Column(Date, nullable=True)
    track_number = Column(Integer, nullable=True)

    is_explicit = Column(Boolean, default=False)
    is_published = Column(Boolean, default=False)

    description = Column(Text, nullable=True)

    album = relationship("Album", back_populates="songs")
    language = relationship("Language")

    artists = relationship(
        "Artist",
        secondary=song_artists,
        back_populates="songs"
    )

    genres = relationship(
        "Genre",
        secondary=song_genres,
        back_populates="songs"
    )

    moods = relationship(
        "Mood",
        secondary=song_moods,
        back_populates="songs"
    )
