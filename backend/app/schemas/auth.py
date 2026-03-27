"""
app/schemas/auth.py — Pydantic schemas for authentication
"""
from pydantic import BaseModel, EmailStr, field_validator
from typing import Optional
from app.models.user import Role


# ── Request schemas ───────────────────────────────────────────
class RegisterRequest(BaseModel):
    email: EmailStr
    password: str
    name_prefix: str
    first_name: str
    last_name: str
    branch: str  # "dsba" | "it" | "ait"
    role: Role = Role.STUDENT

    @field_validator("email")
    @classmethod
    def email_must_be_kmitl(cls, v: str) -> str:
        v = v.strip().lower()
        if not v.endswith("@kmitl.ac.th"):
            raise ValueError("ใช้ได้เฉพาะอีเมล @kmitl.ac.th เท่านั้น")
        return v

    @field_validator("password")
    @classmethod
    def password_valid(cls, v: str) -> str:
        if len(v) < 6:
            raise ValueError("Password ต้องมีอย่างน้อย 6 ตัวอักษร")
        return v

    @field_validator("name_prefix")
    @classmethod
    def prefix_valid(cls, v: str) -> str:
        v = v.strip()
        if v not in ("นาย", "นางสาว"):
            raise ValueError("คำนำหน้าต้องเป็น นาย หรือ นางสาว")
        return v

    @field_validator("first_name")
    @classmethod
    def first_name_valid(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("กรุณากรอกชื่อ")
        return v

    @field_validator("last_name")
    @classmethod
    def last_name_valid(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("กรุณากรอกนามสกุล")
        return v

    @field_validator("branch")
    @classmethod
    def branch_valid(cls, v: str) -> str:
        v = v.strip().lower()
        if v not in ("dsba", "it", "ait"):
            raise ValueError("สาขาต้องเป็น dsba, it, หรือ ait")
        return v


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class ActivityRequest(BaseModel):
    event_type: str          # login | logout | page_view | exercise_submit | hint_used
    page: Optional[str] = None
    exercise_id: Optional[int] = None
    score: Optional[float] = None
    note: Optional[str] = None


# ── Response schemas ──────────────────────────────────────────
class UserResponse(BaseModel):
    id: int
    email: str
    name_prefix: str
    name: str
    first_name: str
    last_name: str
    student_id: Optional[str] = None
    branch: Optional[str] = None
    role: str

    model_config = {"from_attributes": True}


class AuthResponse(BaseModel):
    success: bool
    token: str
    user: UserResponse