from fastapi import APIRouter
from ...data import PRODUCTS
from ...schemas import RecommendationItem, RecommendationRequest

router = APIRouter(tags=["C - recommendation"])

def recommend(payload: RecommendationRequest) -> list[RecommendationItem]:
    products = [p for p in PRODUCTS if p.stock > 0]
    if payload.category_id:
        products = [p for p in products if p.category_id == payload.category_id]
    if payload.max_price is not None:
        products = [p for p in products if p.current_price <= payload.max_price]
    products = sorted(products, key=lambda p: (p.current_price, -p.stock))[: payload.limit]
    return [RecommendationItem(product=p, reason=f"价格 {p.current_price}{p.unit}，当前库存 {p.stock}") for p in products]

@router.post("/recommendations", response_model=list[RecommendationItem])
def create_recommendations(payload: RecommendationRequest):
    return recommend(payload)