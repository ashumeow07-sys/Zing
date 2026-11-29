
import os
from datetime import datetime, timedelta, timezone

import jwt
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, Field
from pwdlib import PasswordHash
from sqlalchemy.orm import Session

from database import get_db
from admin_models import AdminUser


load_dotenv()

SECRET_KEY = os.getenv("ZING_SECRET_KEY")
if not SECRET_KEY:
    raise RuntimeError("ZING_SECRET_KEY is missing from backend/.env")

ALGORITHM = "HS256"
TOKEN_EXPIRE_MINUTES = int(
    os.getenv("ZING_TOKEN_EXPIRE_MINUTES", "60")
)

password_hasher = PasswordHash.recommended()
security = HTTPBearer()

router = APIRouter(prefix="/admin", tags=["Admin Authentication"])


class AdminLogin(BaseModel):
    username: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=1, max_length=200)


def create_access_token(admin: AdminUser):
    expires = datetime.now(timezone.utc) + timedelta(
        minutes=TOKEN_EXPIRE_MINUTES
    )

    payload = {
        "sub": str(admin.id),
        "username": admin.username,
        "role": admin.role,
        "exp": expires,
    }

    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def get_current_admin(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db),
):
    token = credentials.credentials

    try:
        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM]
        )

        admin_id = int(payload.get("sub"))
    except (jwt.InvalidTokenError, TypeError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired admin token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    admin = db.query(AdminUser).filter(
        AdminUser.id == admin_id
    ).first()

    if not admin or not admin.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Admin account is unavailable",
        )

    return admin


def require_super_admin(
    admin: AdminUser = Depends(get_current_admin),
):
    if admin.role != "super_admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Super Admin permission required",
        )

    return admin


@router.post("/login")
def admin_login(
    data: AdminLogin,
    db: Session = Depends(get_db),
):
    admin = db.query(AdminUser).filter(
        AdminUser.username == data.username.strip()
    ).first()

    if (
        not admin
        or not admin.is_active
        or not password_hasher.verify(
            data.password,
            admin.password_hash
        )
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
        )

    return {
        "access_token": create_access_token(admin),
        "token_type": "bearer",
        "expires_in": TOKEN_EXPIRE_MINUTES * 60,
        "admin": {
            "id": admin.id,
            "username": admin.username,
            "role": admin.role,
        },
    }


@router.get("/me")
def get_admin_profile(
    admin: AdminUser = Depends(get_current_admin),
):
    return {
        "id": admin.id,
        "username": admin.username,
        "role": admin.role,
        "is_active": admin.is_active,
    }


@router.get("/super-admin-check")
def super_admin_check(
    admin: AdminUser = Depends(require_super_admin),
):
    return {
        "message": "Super Admin access verified",
        "username": admin.username,
        "role": admin.role,
    }
