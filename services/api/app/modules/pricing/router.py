from ..settings.capabilities import require_capability
from decimal import Decimal, ROUND_HALF_UP
from fastapi import APIRouter, HTTPException
from ...data import PRICE_HISTORY, PRODUCTS
from ...schemas import PriceSuggestion, PriceSuggestionRequest

router = APIRouter(tags=["A - pricing"])

@router.post("/pricing/suggest", response_model=PriceSuggestion, dependencies=[require_capability('pricing')])
def suggest_price(payload: PriceSuggestionRequest):
    if not payload.product_id and payload.product_name:
        matches = [p for p in PRODUCTS if p.name == payload.product_name.strip()]
        if len(matches) > 1:
            raise HTTPException(422, '存在多个同名商品，请从商品列表选择要编辑的商品')
        if matches:
            payload = payload.model_copy(update={'product_id': matches[0].id})
    product = None
    if payload.product_id:
        product = next((p for p in PRODUCTS if p.id == payload.product_id), None)
        if product is None:
            raise HTTPException(404, 'Product not found')
    history = payload.history_average
    if history is None and payload.product_id:
        values = [r.price for r in PRICE_HISTORY if r.product_id == payload.product_id and r.source == "history"]
        history = sum(Decimal(str(v)) for v in values) / len(values) if values else None
    if history is None and payload.product_id:
        product = next((p for p in PRODUCTS if p.id == payload.product_id), None)
        history = product.current_price if product else None

    candidates = {"history": history, "purchase": payload.purchase_price, "market": payload.market_price}
    base_weights = {"history": Decimal("0.4"), "purchase": Decimal("0.35"), "market": Decimal("0.25")}
    available = {k: v for k, v in candidates.items() if v is not None}
    if not available:
        raise HTTPException(status_code=422, detail="At least one price source is required")
    total_weight = sum(base_weights[k] for k in available)
    weights = {k: float(round(base_weights[k] / total_weight, 4)) for k in available}
    price = float(sum(Decimal(str(available[k])) * base_weights[k] / total_weight for k in available).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))
    return PriceSuggestion(suggested_price=price, weights=weights, explanation=f"建议价 {price} 元，基于 {', '.join(available.keys())} 加权计算；历史均价仅包含销售历史记录，采购及行情仅使用本次输入。")
