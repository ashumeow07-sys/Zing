
import os
import ssl
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./zing.db")

engine_options = {
    "pool_pre_ping": True,
}

if DATABASE_URL.startswith("sqlite"):
    engine_options["connect_args"] = {
        "check_same_thread": False
    }

elif DATABASE_URL.startswith("postgresql"):
    CERT_PATH = BASE_DIR / "supabase-ca.crt"

    if not CERT_PATH.exists():
        raise FileNotFoundError(
            f"Supabase certificate not found: {CERT_PATH}"
        )

    ssl_context = ssl.create_default_context(
        cafile=str(CERT_PATH)
    )

    engine_options["connect_args"] = {
        "ssl_context": ssl_context
    }

engine = create_engine(
    DATABASE_URL,
    **engine_options,
)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
)

Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
