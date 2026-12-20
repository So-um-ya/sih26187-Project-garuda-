import time
import uuid
from fastapi import APIRouter, HTTPException, Depends, Request
from pydantic import BaseModel
from app.database import users_col, organizations_col
from app.auth import (
    hash_password,
    verify_password,
    create_access_token,
    require_role,
    check_login_rate_limit,
    record_failed_login,
    reset_login_attempts,
)
from app.models.schemas import UserCreate, UserLogin, Token, UserRole

router = APIRouter(prefix="/api/auth", tags=["auth"])


class SaasSignupIn(BaseModel):
    organization_name: str
    username: str
    password: str
    plan: str = "STARTER"


@router.post("/signup", response_model=Token)
async def saas_signup(payload: SaasSignupIn):
    """Self-serve SaaS onboarding: creates a new tenant organization + its Admin user."""
    from app.api.saas_routes import PLAN_CATALOG
    existing = await users_col.find_one({"username": payload.username})
    if existing:
        raise HTTPException(status_code=400, detail="Username already exists")

    plan_key = payload.plan.strip().upper()
    if plan_key not in PLAN_CATALOG:
        plan_key = "STARTER"

    org_id = f"org_{uuid.uuid4().hex[:8]}"
    await organizations_col.insert_one({
        "org_id": org_id,
        "name": payload.organization_name.strip() or f"{payload.username}'s Workspace",
        "plan": plan_key,
        "created_at": time.time(),
    })
    await users_col.insert_one({
        "username": payload.username.strip(),
        "password_hash": hash_password(payload.password),
        "role": UserRole.ADMIN.value,
        "org_id": org_id,
    })
    token = create_access_token(payload.username.strip(), UserRole.ADMIN.value, org_id=org_id)
    return Token(access_token=token, role=UserRole.ADMIN)


@router.post("/register", response_model=Token)
async def register(user: UserCreate, admin=Depends(require_role(UserRole.ADMIN))):
    """Only an existing admin can create new users (scoped to admin's organization)."""
    existing = await users_col.find_one({"username": user.username})
    if existing:
        raise HTTPException(status_code=400, detail="Username already exists")
    org_id = admin.get("org_id", "org_default")
    doc = {
        "username": user.username,
        "password_hash": hash_password(user.password),
        "role": user.role.value,
        "org_id": org_id,
    }
    await users_col.insert_one(doc)
    token = create_access_token(user.username, user.role.value, org_id=org_id)
    return Token(access_token=token, role=user.role)


@router.post("/login", response_model=Token)
async def login(credentials: UserLogin, request: Request):
    client_ip = request.client.host if request.client else "unknown"
    rate_key = f"{client_ip}:{credentials.username}"

    # Check rate limit before executing password verification
    check_login_rate_limit(rate_key)

    user = await users_col.find_one({"username": credentials.username})
    if not user or not verify_password(credentials.password, user["password_hash"]):
        failed_count = record_failed_login(rate_key)
        remaining = max(5 - failed_count, 0)
        raise HTTPException(
            status_code=401,
            detail=f"Invalid username or password. {remaining} attempt(s) remaining before temporary lockout.",
        )

    # Successful login: reset failed attempts
    reset_login_attempts(rate_key)
    org_id = user.get("org_id", "org_default")
    token = create_access_token(user["username"], user["role"], org_id=org_id)
    return Token(access_token=token, role=UserRole(user["role"]))

