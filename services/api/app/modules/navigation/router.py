from fastapi import APIRouter, HTTPException
from ...data import ZONES
from ...schemas import RouteRequest, RouteResponse, Zone

router = APIRouter(tags=["D - navigation"])

@router.get("/navigation/map", response_model=list[Zone])
def get_map():
    return ZONES

@router.post("/navigation/route", response_model=RouteResponse)
def create_route(payload: RouteRequest):
    by_id = {z.id: z for z in ZONES}
    if payload.start_zone_id not in by_id:
        raise HTTPException(status_code=404, detail="Start zone not found")
    missing = [zone_id for zone_id in payload.target_zone_ids if zone_id not in by_id]
    if missing:
        raise HTTPException(status_code=404, detail=f"Unknown zones: {missing}")
    current = by_id[payload.start_zone_id]
    remaining = [by_id[z] for z in dict.fromkeys(payload.target_zone_ids)]
    stops = [current.id]
    while remaining:
        nearest = min(remaining, key=lambda z: abs(z.map_x-current.map_x) + abs(z.map_y-current.map_y))
        stops.append(nearest.id)
        remaining.remove(nearest)
        current = nearest
    names = [by_id[z].name for z in stops]
    return RouteResponse(stops=stops, description=" → ".join(names))