"""
app/services/auth_service.py — Auth business logic
"""
import json
from datetime import datetime, timezone

import bcrypt
from jose import jwt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.models.user import User, Role
from app.schemas.auth import RegisterRequest, LoginRequest

settings = get_settings()


# ── Password helpers ──────────────────────────────────────────
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode(), hashed.encode())


# ── JWT helpers ───────────────────────────────────────────────
def create_token(user: User) -> str:
    payload = {
        "sub": str(user.id),
        "username": user.username,
        "role": user.role.value,
        "iat": datetime.now(timezone.utc).timestamp(),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm="HS256")


def decode_token(token: str) -> dict:
    return jwt.decode(token, settings.SECRET_KEY, algorithms=["HS256"])


# ── Register ──────────────────────────────────────────────────
async def register_user(db: AsyncSession, body: RegisterRequest) -> User:
    email = body.email.strip().lower()

    # Derive student_id and username from email prefix (e.g. "66070126@kmitl.ac.th" → "66070126")
    student_id = email.split("@")[0]
    username = student_id

    # Check duplicate email
    existing_email = await db.scalar(select(User).where(User.email == email))
    if existing_email:
        raise ValueError("อีเมลนี้ถูกใช้ลงทะเบียนแล้ว")

    # Check duplicate username/student_id
    existing_username = await db.scalar(select(User).where(User.username == username))
    if existing_username:
        raise ValueError("รหัสนักศึกษานี้ถูกใช้ลงทะเบียนแล้ว")

    # Combine name for display
    full_name = f"{body.name_prefix.strip()}{body.first_name.strip()} {body.last_name.strip()}"

    user = User(
        username=username,
        password_hash=hash_password(body.password),
        email=email,
        name_prefix=body.name_prefix.strip(),
        name=full_name,
        first_name=body.first_name.strip(),
        last_name=body.last_name.strip(),
        student_id=student_id,
        branch=body.branch.strip().lower(),
        role=body.role,
        modules=json.dumps([], ensure_ascii=False),
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user


# ── Login ─────────────────────────────────────────────────────
async def login_user(db: AsyncSession, body: LoginRequest) -> User:
    email = body.email.strip().lower()
    user = await db.scalar(select(User).where(User.email == email))

    if not user or not verify_password(body.password, user.password_hash):
        raise ValueError("Email หรือ Password ไม่ถูกต้อง")

    if not user.is_active:
        raise ValueError("บัญชีนี้ถูกระงับการใช้งาน")

    # Update last_login
    user.last_login = datetime.now(timezone.utc)
    await db.commit()

    return user