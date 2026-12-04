from .modules.settings import skills as _skills
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import JSONResponse
from pathlib import Path
from .config import get_settings
from .modules.agent.router import router as agent_router
from .modules.catalog.router import router as catalog_router
from .modules.catalog.images import router as catalog_images_router
from .modules.navigation.router import router as navigation_router
from .modules.placement.router import router as placement_router
from .modules.pricing.router import router as pricing_router
from .modules.recommendation.router import router as recommendation_router
from .modules.vision.router import router as vision_router
from .modules.agent.shopper_router import router as shopper_router
from .modules.settings.router import router as settings_router
from .modules.settings.service import effective_settings

from .modules.catalog import shelves as _shelves
from .modules.settings import capabilities as _capabilities

settings = get_settings()
app = FastAPI(title=settings.app_name, version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origin_list, allow_credentials=True, allow_methods=["*"], allow_headers=["*"], expose_headers=["ETag"])

@app.get("/health", tags=["system"])
def health():
    return {"status": "ok", "environment": settings.app_env, "mock_ai": effective_settings().mock_ai}

for router in (catalog_router, catalog_images_router, pricing_router, vision_router, placement_router, recommendation_router, agent_router, navigation_router, shopper_router, settings_router):
    app.include_router(router, prefix="/api")


@app.api_route('/api/{path:path}', methods=['GET', 'POST', 'PATCH', 'DELETE', 'PUT'], include_in_schema=False)
def missing_api(path: str):
    return JSONResponse(status_code=404, content={'detail': '接口不存在'})


_root = Path(__file__).resolve().parents[3]
_admin = _root / 'apps/supermarket-web/dist'
_customer = _root / 'apps/customer-web/dist'
if _admin.is_dir():
    app.mount('/admin', StaticFiles(directory=_admin, html=True), name='supermarket')
if _customer.is_dir():
    app.mount('/', StaticFiles(directory=_customer, html=True), name='customer')
