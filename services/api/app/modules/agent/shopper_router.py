from ..settings.capabilities import require_capability
"""Presentation adapters. All business logic stays in the shared services."""
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field
from .service import Filters, matching, product_view
from .model_guide import model_guide, ChatTurn
from ..navigation.service import config, route

router = APIRouter(prefix='/shopper', tags=['integrated shopper'])


class ShopperChat(BaseModel):
    message: str = Field(min_length=1, max_length=1500)
    filters: Filters = Field(default_factory=Filters)
    history: list[ChatTurn] = Field(default_factory=list, max_length=20)


@router.get('/config')
def get_config():
    from ..settings.service import effective_settings
    from ..settings.capabilities import capabilities
    result = config()
    result['capabilities'] = capabilities()
    settings = effective_settings()
    result['visionMode'] = 'mock' if settings.mock_ai else 'api'
    result['aiConfigured'] = not settings.mock_ai and bool(settings.vision_base_url and settings.vision_api_key and settings.vision_model)
    return result


@router.get('/products')
def products(category: str | None = None, query: str | None = None,
             minPrice: float | None = Query(None, ge=0), maxPrice: float | None = Query(None, ge=0),
             unit: str | None = None, sort: str = 'recommended', count: int | None = Query(None, ge=1, le=100),
             include_unavailable: bool = False):
    filters = Filters(category=category, query=query, minPrice=minPrice, maxPrice=maxPrice, unit=unit, sort=sort, count=count)
    found = matching(filters.model_dump(exclude_none=True), in_stock=not include_unavailable)
    return dict(products=[product_view(p) for p in found], total=len(found))


@router.post('/chat', dependencies=[require_capability('chat'), require_capability('recommendations')])
async def chat(payload: ShopperChat):
    return await model_guide(payload.message, payload.filters.model_dump(exclude_none=True), payload.history)


def checked_route(start, targets):
    try:
        return route(start, targets)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error))


@router.get('/route', dependencies=[require_capability('navigation')])
def single_route(zone: str, start: str = Query('entrance', alias='from')):
    return checked_route(start, [zone])


@router.get('/route-multi', dependencies=[require_capability('navigation')])
def multi_route(zones: str, start: str = Query('entrance', alias='from')):
    return checked_route(start, [z.strip() for z in zones.split(',') if z.strip()])


@router.get('/zone-detail', summary='查看区域货架、实时商品分布及入口到目标货架的路线', dependencies=[require_capability('navigation')])
def zone_detail(zone: str, shelves: str = Query('', max_length=500), product: str | None = Query(None,max_length=100)):
    from ..navigation.zone_detail import details
    try:
        return details(zone, [sid.strip() for sid in shelves.split(',') if sid.strip()], product)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error))
