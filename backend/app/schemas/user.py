"""
app/schemas/user.py — Pydantic schemas for User
"""
from pydantic import BaseModel
from typing import Optional


class GoogleTokenPayload(BaseModel):
    access_token: str
    role: str = "student"


class UserOut(BaseModel):
    id: int
    email: str
    name: str
    first_name: str
    last_name: str
    student_id: Optional[str] = None
    branch: Optional[str] = None
    role: str

    model_config = {"from_attributes": True}


class UserUpdate(BaseModel):
    role: Optional[str] = None
    name: Optional[str] = None
    is_active: Optional[bool] = None


class UserRoleAssign(BaseModel):
    email: str
    role: str