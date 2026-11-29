
from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from mutagen import File as MutagenFile

from admin_auth import get_current_admin
from admin_models import AdminUser


router = APIRouter(prefix="/admin/uploads", tags=["Admin Media Uploads"])

BASE_DIR = Path(__file__).resolve().parent

AUDIO_DIR = BASE_DIR / "media" / "audio"
ARTWORK_DIR = BASE_DIR / "media" / "artwork"

AUDIO_DIR.mkdir(parents=True, exist_ok=True)
ARTWORK_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_AUDIO_EXTENSIONS = {".mp3", ".wav", ".flac"}
ALLOWED_ARTWORK_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}

MAX_AUDIO_SIZE = 50 * 1024 * 1024
MAX_ARTWORK_SIZE = 5 * 1024 * 1024


def get_tag(tags, key):
    if not tags:
        return None

    value = tags.get(key)

    if not value:
        return None

    if isinstance(value, list):
        value = value[0] if value else None

    if value is None:
        return None

    return str(value)


def is_valid_image_signature(file_path: Path, extension: str) -> bool:
    with file_path.open("rb") as image_file:
        header = image_file.read(12)

    if extension in {".jpg", ".jpeg"}:
        return header.startswith(b"\xff\xd8\xff")

    if extension == ".png":
        return header.startswith(b"\x89PNG\r\n\x1a\n")

    if extension == ".webp":
        return (
            len(header) >= 12
            and header.startswith(b"RIFF")
            and header[8:12] == b"WEBP"
        )

    return False


@router.post("/audio")
async def upload_audio(
    file: UploadFile = File(...),
    admin: AdminUser = Depends(get_current_admin),
):
    original_name = file.filename or "audio"
    extension = Path(original_name).suffix.lower()

    if extension not in ALLOWED_AUDIO_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Only MP3, WAV, and FLAC files are supported."
        )

    filename = f"{uuid4().hex}{extension}"
    destination = AUDIO_DIR / filename
    total_size = 0

    try:
        with destination.open("wb") as output:
            while True:
                chunk = await file.read(1024 * 1024)

                if not chunk:
                    break

                total_size += len(chunk)

                if total_size > MAX_AUDIO_SIZE:
                    raise HTTPException(
                        status_code=413,
                        detail="Audio file exceeds the 50 MB limit."
                    )

                output.write(chunk)

        if total_size == 0:
            raise HTTPException(
                status_code=400,
                detail="The uploaded file is empty."
            )

        audio = MutagenFile(str(destination), easy=True)

        if audio is None:
            raise HTTPException(
                status_code=400,
                detail="The uploaded file is not a supported or valid audio file."
            )

        tags = audio.tags

        duration = (
            round(audio.info.length)
            if audio.info and audio.info.length
            else None
        )

        metadata = {
            "title": get_tag(tags, "title"),
            "artists": (
                tags.get("artist", [])
                if tags and tags.get("artist")
                else []
            ),
            "album": get_tag(tags, "album"),
            "genres": (
                tags.get("genre", [])
                if tags and tags.get("genre")
                else []
            ),
            "release_date": get_tag(tags, "date"),
            "track_number": get_tag(tags, "tracknumber"),
        }

        return {
            "message": "Audio uploaded successfully.",
            "filename": filename,
            "original_filename": original_name,
            "audio_path": f"/media/audio/{filename}",
            "file_size": total_size,
            "format": extension.replace(".", "").upper(),
            "duration": duration,
            "metadata": metadata,
        }

    except HTTPException:
        destination.unlink(missing_ok=True)
        raise

    except Exception:
        destination.unlink(missing_ok=True)

        raise HTTPException(
            status_code=500,
            detail="Audio upload failed. Please try another file."
        )

    finally:
        await file.close()


@router.post("/artwork")
async def upload_artwork(
    file: UploadFile = File(...),
    admin: AdminUser = Depends(get_current_admin),
):
    original_name = file.filename or "artwork"
    extension = Path(original_name).suffix.lower()

    if extension not in ALLOWED_ARTWORK_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Only JPG, JPEG, PNG, and WEBP images are supported."
        )

    filename = f"{uuid4().hex}{extension}"
    destination = ARTWORK_DIR / filename
    total_size = 0

    try:
        with destination.open("wb") as output:
            while True:
                chunk = await file.read(1024 * 1024)

                if not chunk:
                    break

                total_size += len(chunk)

                if total_size > MAX_ARTWORK_SIZE:
                    raise HTTPException(
                        status_code=413,
                        detail="Artwork image exceeds the 5 MB limit."
                    )

                output.write(chunk)

        if total_size == 0:
            raise HTTPException(
                status_code=400,
                detail="The uploaded image is empty."
            )

        if not is_valid_image_signature(destination, extension):
            raise HTTPException(
                status_code=400,
                detail="The uploaded file is not a valid JPG, PNG, or WEBP image."
            )

        return {
            "message": "Artwork uploaded successfully.",
            "filename": filename,
            "original_filename": original_name,
            "artwork_path": f"/media/artwork/{filename}",
            "file_size": total_size,
            "format": extension.replace(".", "").upper(),
        }

    except HTTPException:
        destination.unlink(missing_ok=True)
        raise

    except Exception:
        destination.unlink(missing_ok=True)

        raise HTTPException(
            status_code=500,
            detail="Artwork upload failed. Please try another image."
        )

    finally:
        await file.close()
