"""Presentation adapters. All business logic stays in the shared services."""
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field
from .service import Filters, guide, matching, product_view
from ..navigation.service import config, route

router = APIRouter(prefix='/shopper', tags=['integrated shopper'])


class ShopperChat(BaseModel):
    message: str = Field(min_length=1, max_length=1500)
    filters: Filters = Field(default_factory=Filters)


@router.get('/config')
def get_config():
    from ...config import get_settings
    result = config()
    settings = get_settings()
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


@router.post('/chat')
def chat(payload: ShopperChat):
    return guide(payload.message, payload.filters.model_dump(exclude_none=True))


def checked_route(start, targets):
    try:
        return route(start, targets)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error))


@router.get('/route')
def single_route(zone: str, start: str = Query('entrance', alias='from')):
    return checked_route(start, [zone])


@router.get('/route-multi')
def multi_route(zones: str, start: str = Query('entrance', alias='from')):
    return checked_route(start, [z.strip() for z in zones.split(',') if z.strip()])
