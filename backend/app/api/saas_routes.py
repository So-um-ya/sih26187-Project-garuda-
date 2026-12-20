"""
SaaS Multi-Tenant Workspace, Plan Tiers, and Quota Management Routes.
"""

import time
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.auth import get_current_user, require_role
from app.database import cameras_col, organizations_col
from app.models.schemas import UserRole

router = APIRouter(prefix="/api/saas", tags=["saas"])

PLAN_CATALOG = {
    "STARTER": {
        "name": "Starter",
        "price_monthly_usd": 49,
        "max_cameras": 4,
        "max_ai_cameras": 2,
        "retention_days": 7,
        "webhook_dispatch": False,
    },
    "PRO": {
        "name": "Pro",
        "price_monthly_usd": 199,
        "max_cameras": 16,
        "max_ai_cameras": 8,
        "retention_days": 30,
        "webhook_dispatch": True,
    },
    "ENTERPRISE": {
        "name": "Enterprise",
        "price_monthly_usd": 799,
        "max_cameras": 100,
        "max_ai_cameras": 32,
        "retention_days": 90,
        "webhook_dispatch": True,
    },
}


class PlanUpdateIn(BaseModel):
    plan: str


def org_camera_query(org_id: str) -> dict:
    """Matches cameras owned by org_id, including legacy docs without org_id for org_default."""
    if org_id == "org_default":
        return {"$or": [{"org_id": "org_default"}, {"org_id": {"$exists": False}}]}
    return {"org_id": org_id}


async def get_or_create_org(org_id: str) -> dict:
    org = await organizations_col.find_one({"org_id": org_id})
    if org:
        return org
    default_org = {
        "org_id": org_id,
        "name": "Garuda Command Workspace" if org_id == "org_default" else f"Organization {org_id}",
        "plan": "PRO" if org_id == "org_default" else "STARTER",
        "created_at": time.time(),
    }
    await organizations_col.insert_one(dict(default_org))
    return default_org


@router.get("/workspace")
async def get_workspace(user=Depends(get_current_user)):
    org_id = user.get("org_id", "org_default")
    org = await get_or_create_org(org_id)
    plan_key = org.get("plan", "STARTER").upper()
    plan_info = PLAN_CATALOG.get(plan_key, PLAN_CATALOG["STARTER"])
    cam_count = await cameras_col.count_documents(org_camera_query(org_id))
    return {
        "org_id": org_id,
        "name": org.get("name", "Garuda Workspace"),
        "plan": plan_key,
        "limits": plan_info,
        "usage": {
            "cameras": cam_count,
            "max_cameras": plan_info["max_cameras"],
        },
        "available_plans": PLAN_CATALOG,
    }


@router.patch("/plan")
async def update_plan(payload: PlanUpdateIn, user=Depends(require_role(UserRole.ADMIN))):
    plan_key = payload.plan.strip().upper()
    if plan_key not in PLAN_CATALOG:
        raise HTTPException(status_code=400, detail=f"Invalid plan '{payload.plan}'. Choose STARTER, PRO, or ENTERPRISE.")
    org_id = user.get("org_id", "org_default")
    await get_or_create_org(org_id)
    await organizations_col.update_one({"org_id": org_id}, {"$set": {"plan": plan_key}})
    return {
        "status": "updated",
        "org_id": org_id,
        "plan": plan_key,
        "limits": PLAN_CATALOG[plan_key],
    }
