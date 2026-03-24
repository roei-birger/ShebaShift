from fastapi import APIRouter

from app.api.routes import health, scheduling, setup

api_router = APIRouter()
api_router.include_router(health.router, prefix="/health", tags=["health"])
api_router.include_router(setup.router, prefix="/setup", tags=["setup"])
api_router.include_router(scheduling.router, prefix="/schedule", tags=["schedule"])
