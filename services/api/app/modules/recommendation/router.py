from ..settings.capabilities import require_capability
from fastapi import APIRouter
from ...data import PRODUCTS
from ...schemas import RecommendationItem, RecommendationRequest, VisionRecommendationRequest

router = APIRouter(tags=["C - recommendation"])

def recommend(payload: RecommendationRequest) -> list[RecommendationItem]:
    products = [p for p in PRODUCTS if p.stock > 0]
    if payload.category_id:
        products = [p for p in products if p.category_id == payload.category_id]
    if payload.max_price is not None:
        products = [p for p in products if p.current_price <= payload.max_price]
    products = sorted(products, key=lambda p: (p.current_price, -p.stock))[: payload.limit]
    return [RecommendationItem(product=p, reason=f"价格 {p.current_price}{p.unit}，当前库存 {p.stock}") for p in products]

@router.post("/recommendations", response_model=list[RecommendationItem], dependencies=[require_capability('recommendations')])
def create_recommendations(payload: RecommendationRequest):
    return recommend(payload)

@router.post("/recommendations/by-vision", response_model=list[RecommendationItem], dependencies=[require_capability('recommendations'), require_capability('vision')])
def recommend_from_vision(payload: VisionRecommendationRequest):
    """C consumes B's structured result. This endpoint never receives or reprocesses images."""
    if payload.vision.category_id == "unknown":
        return []
    items = recommend(RecommendationRequest(category_id=payload.vision.category_id, max_price=payload.max_price, limit=20))
    if payload.vision.confidence >= .7:
        items.sort(key=lambda item: payload.vision.product_name not in item.product.name)
    return items[:payload.limit]
