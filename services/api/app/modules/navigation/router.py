from ..settings.capabilities import require_capability
from fastapi import APIRouter, HTTPException
from ...data import ZONES
from ...schemas import RouteRequest, RouteResponse, Zone
from .service import route

router = APIRouter(tags=["D - navigation"])

@router.get("/navigation/map", response_model=list[Zone])
def get_map():
    return ZONES

@router.post("/navigation/route", response_model=RouteResponse, dependencies=[require_capability('navigation')])
def create_route(payload: RouteRequest):
    by_id = {z.id: z for z in ZONES}
    if payload.start_zone_id not in by_id:
        raise HTTPException(status_code=404, detail="Start zone not found")
    missing = [zone_id for zone_id in payload.target_zone_ids if zone_id not in by_id]
    if missing:
        raise HTTPException(status_code=404, detail=f"Unknown zones: {missing}")
    if not payload.target_zone_ids:
        return RouteResponse(stops=[payload.start_zone_id], description=by_id[payload.start_zone_id].name)
    try:
        planned = route(payload.start_zone_id, payload.target_zone_ids)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error))
    stops = [payload.start_zone_id, *planned['zones']]
    names = [by_id[z].name for z in stops]
    return RouteResponse(stops=stops, description=" → ".join(names))
