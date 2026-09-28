from fastapi import APIRouter, HTTPException
from ...data import PRICE_HISTORY, PRODUCTS
from ...schemas import PriceSuggestion, PriceSuggestionRequest

router = APIRouter(tags=["A - pricing"])

@router.post("/pricing/suggest", response_model=PriceSuggestion)
def suggest_price(payload: PriceSuggestionRequest):
    history = payload.history_average
    if history is None and payload.product_id:
        values = [r.price for r in PRICE_HISTORY if r.product_id == payload.product_id]
        history = sum(values) / len(values) if values else None
    if history is None and payload.product_id:
        product = next((p for p in PRODUCTS if p.id == payload.product_id), None)
        history = product.current_price if product else None

    candidates = {"history": history, "purchase": payload.purchase_price, "market": payload.market_price}
    base_weights = {"history": 0.4, "purchase": 0.35, "market": 0.25}
    available = {k: v for k, v in candidates.items() if v is not None}
    if not available:
        raise HTTPException(status_code=422, detail="At least one price source is required")
    total_weight = sum(base_weights[k] for k in available)
    weights = {k: round(base_weights[k] / total_weight, 4) for k in available}
    price = round(sum(available[k] * weights[k] for k in available), 2)
    return PriceSuggestion(suggested_price=price, weights=weights, explanation=f"建议价 {price} 元，基于 {', '.join(available.keys())} 加权计算。")