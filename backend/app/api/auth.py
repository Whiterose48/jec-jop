"""
Authentication endpoints.

POST /api/auth/register  — สมัครสมาชิกด้วย email/password/ชื่อ/นามสกุล/สาขา
POST /api/auth/login     — เข้าสู่ระบบด้วย email/password
GET  /api/auth/me        — Get current user info
POST /api/auth/activity  — Log user activity
"""

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.schemas.auth import RegisterRequest, LoginRequest, ActivityRequest, AuthResponse, UserResponse
from app.services.auth_service import register_user, login_user, create_token
from app.middleware.auth import get_current_user
from app.models.user import User

router = APIRouter(prefix="/auth", tags=["Authentication"])


# ── POST /api/auth/register ───────────────────────────────────
@router.post("/register", response_model=AuthResponse)
async def register(body: RegisterRequest, db: AsyncSession = Depends(get_db)):
    """สมัครสมาชิกด้วย email / password / first_name / last_name / branch"""
    try:
        user = await register_user(db, body)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    token = create_token(user)
    return AuthResponse(
        success=True,
        token=token,
        user=UserResponse(
            id=user.id,
            email=user.email,
            name_prefix=user.name_prefix,
            name=user.name,
            first_name=user.first_name,
            last_name=user.last_name,
            student_id=user.student_id,
            branch=user.branch,
            role=user.role.value,
        ),
    )


# ── POST /api/auth/login ──────────────────────────────────────
@router.post("/login", response_model=AuthResponse)
async def login(body: LoginRequest, db: AsyncSession = Depends(get_db)):
    """เข้าสู่ระบบด้วย email / password"""
    try:
        user = await login_user(db, body)
    except ValueError as e:
        raise HTTPException(status_code=401, detail=str(e))

    token = create_token(user)
    return AuthResponse(
        success=True,
        token=token,
        user=UserResponse(
            id=user.id,
            email=user.email,
            name_prefix=user.name_prefix,
            name=user.name,
            first_name=user.first_name,
            last_name=user.last_name,
            student_id=user.student_id,
            branch=user.branch,
            role=user.role.value,
        ),
    )


# ── GET /api/auth/me ─────────────────────────────────────────
@router.get("/me")
async def get_me(user: User = Depends(get_current_user)):
    """Return the currently authenticated user."""
    return UserResponse(
        id=user.id,
        email=user.email,
        name_prefix=user.name_prefix,
        name=user.name,
        first_name=user.first_name,
        last_name=user.last_name,
        student_id=user.student_id,
        branch=user.branch,
        role=user.role.value,
    )


# ── POST /api/auth/activity ───────────────────────────────────
@router.post("/activity")
async def log_activity(
    body: ActivityRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
):
    """Log user activity events."""
    print(
        f"[activity] user={current_user.username} "
        f"event={body.event_type} page={body.page} "
        f"exercise={body.exercise_id} score={body.score}"
    )
    return {"success": True}