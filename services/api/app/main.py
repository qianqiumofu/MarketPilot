from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .config import get_settings
from .modules.agent.router import router as agent_router
from .modules.catalog.router import router as catalog_router
from .modules.navigation.router import router as navigation_router
from .modules.placement.router import router as placement_router
from .modules.pricing.router import router as pricing_router
from .modules.recommendation.router import router as recommendation_router
from .modules.vision.router import router as vision_router

settings = get_settings()
app = FastAPI(title=settings.app_name, version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origin_list, allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

@app.get("/health", tags=["system"])
def health():
    return {"status": "ok", "environment": settings.app_env, "mock_ai": settings.mock_ai}

for router in (catalog_router, pricing_router, vision_router, placement_router, recommendation_router, agent_router, navigation_router):
    app.include_router(router, prefix="/api")