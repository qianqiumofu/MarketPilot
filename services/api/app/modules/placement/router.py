from ..settings.capabilities import require_capability
from fastapi import APIRouter, HTTPException
from ...data import CATEGORY_PLACEMENT, SHELVES
from ...schemas import PlacementRequest, PlacementSuggestion

router = APIRouter(tags=["B - placement"])

@router.post("/placement/suggest", response_model=PlacementSuggestion, dependencies=[require_capability('placement')])
def suggest_placement(payload: PlacementRequest):
    placement = CATEGORY_PLACEMENT.get(payload.category_id)
    if placement:
        shelf = next((s for s in SHELVES if s.active and s.id == placement[1] and s.zone_id == placement[0]), None)
        shelf = shelf or next((s for s in SHELVES if s.active and s.zone_id == placement[0]), None)
        placement = (shelf.zone_id, shelf.id) if shelf else None
    if not placement:
        raise HTTPException(status_code=422, detail="Category requires manual placement")
    return PlacementSuggestion(zone_id=placement[0], shelf_id=placement[1], reason="根据商品类别与货架映射规则推荐。")
