from fastapi import APIRouter, HTTPException
from ...data import CATEGORY_PLACEMENT
from ...schemas import PlacementRequest, PlacementSuggestion

router = APIRouter(tags=["B - placement"])

@router.post("/placement/suggest", response_model=PlacementSuggestion)
def suggest_placement(payload: PlacementRequest):
    placement = CATEGORY_PLACEMENT.get(payload.category_id)
    if not placement:
        raise HTTPException(status_code=422, detail="Category requires manual placement")
    return PlacementSuggestion(zone_id=placement[0], shelf_id=placement[1], reason="根据商品类别与货架映射规则推荐。")