
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from database import engine, Base

import models
import admin_models

from catalog import router as catalog_router
from admin_auth import router as admin_auth_router
from uploads import router as uploads_router
from song_requests import router as song_requests_router


# Register all database models before creating tables
Base.metadata.create_all(bind=engine)


app = FastAPI(
    title="ZING Music API",
    description="Backend API for the ZING music streaming application",
    version="1.0.0"
)


# Frontend origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
        "https://ashumeow07-sys.github.io",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Local media directory
BASE_DIR = Path(__file__).resolve().parent
MEDIA_DIR = BASE_DIR / "media"

MEDIA_DIR.mkdir(parents=True, exist_ok=True)

app.mount(
    "/media",
    StaticFiles(directory=str(MEDIA_DIR), check_dir=False),
    name="media"
)


# API routers
app.include_router(catalog_router)
app.include_router(admin_auth_router)
app.include_router(uploads_router)
app.include_router(song_requests_router)


@app.get("/")
def home():
    return {
        "app": "ZING Music API",
        "status": "running",
        "message": "Welcome to the ZING backend!"
    }


@app.get("/health")
def health():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))

        return {
            "status": "healthy",
            "database": engine.dialect.name,
            "database_status": "connected"
        }

    except SQLAlchemyError:
        return {
            "status": "unhealthy",
            "database": engine.dialect.name,
            "database_status": "disconnected"
        }


@app.get("/database-status")
def database_status():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))

        return {
            "database": engine.dialect.name,
            "tables": list(Base.metadata.tables.keys()),
            "status": "connected"
        }

    except SQLAlchemyError:
        return {
            "database": engine.dialect.name,
            "tables": list(Base.metadata.tables.keys()),
            "status": "disconnected"
        }
