
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from database import engine, Base
import models
import admin_models

from catalog import router as catalog_router
from admin_auth import router as admin_auth_router
from uploads import router as uploads_router
from song_requests import router as song_requests_router


# Create all registered database tables
Base.metadata.create_all(bind=engine)


app = FastAPI(
    title="ZING Music API",
    description="Backend API for the ZING music streaming application",
    version="1.0.0"
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


MEDIA_DIR = "media"

app.mount(
    "/media",
    StaticFiles(directory=MEDIA_DIR, check_dir=False),
    name="media"
)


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
    return {
        "status": "healthy",
        "database": "SQLite connected"
    }


@app.get("/database-status")
def database_status():
    return {
        "database": "SQLite",
        "tables": list(Base.metadata.tables.keys()),
        "status": "connected"
    }
